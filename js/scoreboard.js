// AL MURAFAQA live quiz — Public Live Scoreboard & Stage Display (Read-Only)
import confetti from 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.4/+esm';
import {
  createQuizStore,
  computeRoundAwards,
  computeOptionBreakdown,
  computeFinaleRevealState,
  renderFinaleResultsListHtml,
  escapeHtml,
  renderTimerRingHtml,
} from './quiz-store.js?v=10';
import { sortResponses } from './firebase-sync.js?v=10';
import { sounds } from './sound.js?v=10';

const store = createQuizStore({ isAdmin: false });

const ICONS = {
  trophy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
  crown: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/></svg>',
  users: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  maximize: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
  minimize: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>',
  clock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  playPortal: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
};

const app = document.getElementById('scoreboard-app');
let lastRenderKey = '';
let finaleTimer = null;
let lastScoreboardFinaleStarted = null;
let lastScoreboardRevCount = 0;
let lastScoreboardConfettiKey = '';

function getRoundBadge(state) {
  if (state.questions.length === 0) {
    return { label: 'AWAITING QUESTIONS', bg: 'rgba(255,255,255,0.12)', color: '#FCF0D6', border: 'rgba(252,240,214,0.3)' };
  }
  if (state.status === 'LIVE') {
    return { label: `ROUND #${state.currentQuestionIndex + 1} LIVE`, bg: '#B40023', color: '#ffffff', border: '#fda4af', pulse: true };
  }
  if (state.status === 'REVEALED') {
    return { label: `ROUND #${state.currentQuestionIndex + 1} RESULT`, bg: '#15803d', color: '#ffffff', border: '#4ade80' };
  }
  if (state.status === 'LOCKED' && state.questionLaunchedAt) {
    return { label: `ROUND #${state.currentQuestionIndex + 1} LOCKED`, bg: '#7a0014', color: '#fde8ec', border: '#fda4af' };
  }
  return { label: `ROUND #${state.currentQuestionIndex + 1} STANDBY`, bg: 'rgba(255,255,255,0.12)', color: '#FCF0D6', border: 'rgba(252,240,214,0.3)' };
}

function getParticipantRoundStatus(participantId, state, currentQuestion, awardMap) {
  const resp = state.responses.find((r) => r.participantId === participantId);
  if (!resp) {
    return { label: 'Waiting', bg: 'var(--cream)', color: 'var(--ink-light)', border: 'var(--border)' };
  }
  if (state.status === 'REVEALED' && currentQuestion) {
    const isCorrect = resp.selectedOptionId === currentQuestion.correctOptionId;
    if (isCorrect) {
      const entry = awardMap?.get(participantId);
      const pts = entry?.pointsAwarded ?? (currentQuestion.points || 10);
      const rankPrefix = entry?.correctRank ? `#${entry.correctRank} ` : '';
      return {
        label: `✓ ${rankPrefix}(+${pts} PTS)`,
        bg: 'var(--success-bg)',
        color: 'var(--success)',
        border: 'var(--success)',
      };
    }
    return {
      label: '✗ Incorrect',
      bg: 'var(--crimson-tint)',
      color: 'var(--crimson)',
      border: 'rgba(180,0,35,0.35)',
    };
  }
  return {
    label: `✓ Answered (${((resp.deltaMs || 0) / 1000).toFixed(2)}s)`,
    bg: '#fffbeb',
    color: '#b45309',
    border: '#fcd34d',
  };
}

function renderPodiumCard(participant, rank, state, currentQuestion, awardMap) {
  const isFirst = rank === 1;
  const isSecond = rank === 2;

  const badgeTitle = isFirst ? '🥇 1ST PLACE' : isSecond ? '🥈 2ND PLACE' : '🥉 3RD PLACE';
  const barStyle = isFirst
    ? 'background:linear-gradient(90deg,#d97706,#f59e0b);color:#000000;'
    : isSecond
    ? 'background:#e2e8f0;color:#1e293b;'
    : 'background:#fef3c7;color:#92400e;';

  const avatarStyle = isFirst
    ? 'background:linear-gradient(135deg,#f59e0b,#d97706);color:#000000;width:4rem;height:4rem;font-size:1.5rem;box-shadow:0 6px 16px rgba(245,158,11,0.35);'
    : isSecond
    ? 'background:#334155;color:#ffffff;width:3.25rem;height:3.25rem;font-size:1.25rem;'
    : 'background:#92400e;color:#ffffff;width:3.25rem;height:3.25rem;font-size:1.25rem;';

  const roundBadge = getParticipantRoundStatus(participant.id, state, currentQuestion, awardMap);

  return `
    <div class="podium-card rank-${rank} podium-rank-${rank} fade-in-slide">
      <div class="podium-bar" style="${barStyle}">
        ${isFirst ? `<span style="display:inline-flex;align-items:center;gap:0.3rem;">${ICONS.crown} ${badgeTitle}</span>` : badgeTitle}
      </div>

      <div class="font-serif" style="border-radius:9999px;display:flex;align-items:center;justify-content:center;font-weight:800;margin-top:0.25rem;${avatarStyle}">
        ${escapeHtml((participant.name || 'C').charAt(0).toUpperCase())}
      </div>

      <div style="width:100%;">
        <h3 class="font-serif" style="margin:0;font-size:${isFirst ? '1.35rem' : '1.15rem'};font-weight:700;color:var(--ink);line-height:1.25;word-break:break-word;">
          ${escapeHtml(participant.name)}
        </h3>
        <div style="margin-top:0.35rem;">
          <span class="academic-chip" style="font-size:10px;padding:0.15rem 0.5rem;">
            ${escapeHtml(participant.teamName)}
          </span>
        </div>
      </div>

      <div style="width:100%;padding:0.75rem;border-radius:0.5rem;background:var(--cream-soft);border:1px solid var(--border);margin-top:0.25rem;">
        <div class="font-serif" style="font-size:${isFirst ? '2.25rem' : '1.75rem'};font-weight:800;color:var(--crimson);line-height:1;">
          ${participant.score || 0}
        </div>
        <div class="font-label-sm" style="color:var(--ink-muted);margin-top:0.25rem;">TOTAL POINTS</div>
      </div>

      <span style="font-size:11px;font-weight:700;padding:0.25rem 0.65rem;border-radius:9999px;background:${roundBadge.bg};color:${roundBadge.color};border:1px solid ${roundBadge.border};">
        ${escapeHtml(roundBadge.label)}
      </span>
    </div>
  `;
}

function syncScoreboardFinaleTimer(state) {
  const view = state.finale?.isPublished
    ? computeFinaleRevealState(state.finale, state.participants, Date.now(), { useLocalAnchor: true })
    : null;
  if (view && view.isPublished && !view.isComplete) {
    if (!finaleTimer) {
      finaleTimer = setInterval(() => {
        const s = store.getState();
        const v = s.finale?.isPublished
          ? computeFinaleRevealState(s.finale, s.participants, Date.now(), { useLocalAnchor: true })
          : null;
        if (!v || !v.isPublished || v.isComplete) {
          clearInterval(finaleTimer);
          finaleTimer = null;
        }
        render(s, store.getCurrentQuestion());
      }, 250);
    }
  } else if (finaleTimer) {
    clearInterval(finaleTimer);
    finaleTimer = null;
  }
}

function render(state, currentQuestion) {
  syncScoreboardFinaleTimer(state);
  const isFullscreen = Boolean(document.fullscreenElement);
  const finaleView = state.finale?.isPublished
    ? computeFinaleRevealState(state.finale, state.participants, Date.now(), { useLocalAnchor: true })
    : null;

  const renderKey = JSON.stringify({
    fs: isFullscreen,
    status: state.status,
    speedBonus: state.speedBonusEnabled !== false,
    finalePub: Boolean(finaleView?.isPublished),
    finaleRev: finaleView?.revealedCount || 0,
    finaleDone: Boolean(finaleView?.isComplete),
    finaleStarted: state.finale?.startedAt || null,
    launchedAt: state.questionLaunchedAt,
    qIdx: state.currentQuestionIndex,
    qLen: state.questions.length,
    qId: currentQuestion?.id,
    qText: currentQuestion?.text,
    qOpts: currentQuestion?.options,
    qPoints: currentQuestion?.points,
    qCat: currentQuestion?.category,
    qCorrect: state.status === 'REVEALED' ? currentQuestion?.correctOptionId : null,
    participants: state.participants,
    responses: state.responses,
  });

  if (renderKey === lastRenderKey) {
    const timerSlot = document.getElementById('scoreboard-timer-slot');
    if (timerSlot) {
      timerSlot.innerHTML = renderTimerRingHtml(
        state.remainingSeconds,
        currentQuestion?.timerSeconds || 30,
        74,
        6
      );
    }
    return;
  }
  lastRenderKey = renderKey;

  if (finaleView && finaleView.isPublished) {
    const startedKey = String(state.finale?.startedAt || '');
    if (lastScoreboardFinaleStarted !== startedKey) {
      lastScoreboardFinaleStarted = startedKey;
      lastScoreboardRevCount = 0;
    }
    const latestAnimateId =
      finaleView.revealedCount > lastScoreboardRevCount ? finaleView.latestRevealedId : null;
    if (finaleView.revealedCount > lastScoreboardRevCount) {
      if (finaleView.isComplete) sounds.playAward();
      else sounds.playUnlock();
    }
    lastScoreboardRevCount = finaleView.revealedCount;

    if (
      finaleView.isComplete &&
      finaleView.total > 0 &&
      lastScoreboardConfettiKey !== startedKey
    ) {
      lastScoreboardConfettiKey = startedKey;
      try {
        confetti({
          particleCount: 110,
          spread: 110,
          origin: { y: 0.55 },
          colors: ['#B40023', '#FCF0D6', '#15803d', '#f59e0b'],
        });
      } catch {}
    }

    const topFinalScore = finaleView.sorted[0]?.score || 0;
    const topCorrect = finaleView.sorted.reduce((max, r) => Math.max(max, r.correctCount || 0), 0);
    const finaleBadge = finaleView.isComplete
      ? { label: 'FINAL RESULTS COMPLETE', bg: '#15803d', color: '#ffffff', border: '#4ade80', pulse: false }
      : { label: `REVEALING ${finaleView.revealedCount} / ${finaleView.total}`, bg: '#B40023', color: '#ffffff', border: '#fda4af', pulse: true };

    app.innerHTML = `
      <div class="scoreboard-shell bg-academic-grid">
        <header class="scoreboard-hero">
          <div class="scoreboard-hero-inner">
            <div style="display:flex;align-items:center;gap:1.25rem;flex-wrap:wrap;">
              <img src="../assets/logo-full.png" alt="AL MURAFAQA Quinta Edición" style="height:4.25rem;width:auto;object-fit:contain;display:block;" />
              <div style="border-left:1px solid rgba(252,240,214,0.25);padding-left:1.15rem;">
                <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                  <span class="font-title-lg" style="color:#ffffff;">AL MURAFAQA live quiz</span>
                  <span style="font-size:10px;font-weight:800;padding:0.2rem 0.55rem;border-radius:0.25rem;background:#fbbf24;color:#000000;letter-spacing:0.06em;text-transform:uppercase;">
                    🏆 FINAL RESULTS CEREMONY
                  </span>
                </div>
                <p style="margin:0.25rem 0 0;font-size:12px;color:var(--cream);opacity:0.88;">
                  Official Final Standings &bull; Announced from Last to 1st Place
                </p>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
              <div class="${finaleBadge.pulse ? 'animate-pulse' : ''}" style="display:inline-flex;align-items:center;gap:0.5rem;padding:0.45rem 0.9rem;border-radius:9999px;background:${finaleBadge.bg};color:${finaleBadge.color};border:1px solid ${finaleBadge.border};font-size:11px;font-weight:800;letter-spacing:0.06em;">
                <span style="width:7px;height:7px;border-radius:9999px;background:currentColor;display:inline-block;"></span>
                <span>${finaleBadge.label}</span>
              </div>
              <button type="button" id="btn-toggle-fullscreen" style="padding:0.5rem 0.85rem;border-radius:0.375rem;background:rgba(255,255,255,0.12);border:1px solid rgba(252,240,214,0.3);color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:0.4rem;">
                ${isFullscreen ? ICONS.minimize : ICONS.maximize}
                <span>${isFullscreen ? 'Exit Fullscreen' : 'Stage Fullscreen'}</span>
              </button>
            </div>
          </div>
        </header>

        <main class="scoreboard-main">
          <div class="stats-strip">
            <div class="stat-tile">
              <span class="font-label-sm" style="color:var(--ink-muted);">Total Contestants</span>
              <div class="font-serif" style="font-size:1.65rem;font-weight:800;color:var(--ink);">${finaleView.total}</div>
            </div>
            <div class="stat-tile">
              <span class="font-label-sm" style="color:var(--ink-muted);">Total Questions</span>
              <div class="font-serif" style="font-size:1.65rem;font-weight:800;color:var(--crimson);">${state.questions.length}</div>
            </div>
            <div class="stat-tile">
              <span class="font-label-sm" style="color:var(--ink-muted);">Revealed (Last → 1st)</span>
              <div class="font-serif" style="font-size:1.65rem;font-weight:800;color:var(--ink);">${finaleView.revealedCount} / ${finaleView.total}</div>
            </div>
            <div class="stat-tile">
              <span class="font-label-sm" style="color:var(--ink-muted);">${topCorrect === 0 && topFinalScore > 0 ? 'Highest Score' : 'Best Score / Correct'}</span>
              <div class="font-serif" style="font-size:1.45rem;font-weight:800;color:var(--crimson);">
                ${
                  !finaleView.isComplete
                    ? 'Revealing...'
                    : topCorrect === 0 && topFinalScore > 0
                    ? `${topFinalScore} PTS`
                    : `${topFinalScore} PTS (${topCorrect}/${state.questions.length} ✓)`
                }
              </div>
            </div>
          </div>

          <section aria-label="Final Standings Reverse Reveal">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.95rem;flex-wrap:wrap;gap:0.5rem;">
              <h2 class="font-serif" style="margin:0;font-size:1.35rem;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:0.5rem;">
                <span style="color:var(--crimson);display:flex;">${ICONS.trophy}</span>
                <span>${finaleView.isComplete ? 'Official Championship Stage' : 'Announcing Results from Last Place to Champion...'}</span>
              </h2>
              <span class="academic-chip">${finaleView.isComplete ? 'COMPLETE' : 'REVERSE REVEAL LIVE'}</span>
            </div>

            ${renderFinaleResultsListHtml(finaleView, state.questions.length, { latestAnimateId })}
          </section>
        </main>

        <footer class="footer-bar">
          <div style="display:flex;align-items:center;gap:0.65rem;">
            <span class="status-dot animate-pulse"></span>
            <span class="font-label-sm" style="color:var(--ink);">OFFICIAL QUIZ FINALE &bull; REAL-TIME SYNC</span>
          </div>
          <div class="wordmark-pill">
            <img src="../assets/wordmark.png" alt="AL MURAFAQA" style="height:1.75rem;" />
            <span class="font-label-sm" style="color:var(--cream);">LIVE QUIZ</span>
          </div>
        </footer>
      </div>
    `;

    document.getElementById('btn-toggle-fullscreen')?.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
    return;
  }

  lastScoreboardFinaleStarted = null;
  lastScoreboardRevCount = 0;
  lastScoreboardConfettiKey = '';

  const sortedParticipants = [...state.participants].sort((a, b) => {
    const diff = (b.score || 0) - (a.score || 0);
    if (diff !== 0) return diff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  const topScore = sortedParticipants[0]?.score || 0;
  const roundBadge = getRoundBadge(state);
  const isRoundTimerVisible =
    state.questions.length > 0 &&
    (state.status === 'LIVE' || (state.status === 'LOCKED' && state.questionLaunchedAt !== null));

  const roundAwards = currentQuestion
    ? computeRoundAwards(currentQuestion, state.responses, state.speedBonusEnabled !== false)
    : [];
  const awardMap = new Map(roundAwards.map((r) => [r.participantId, r]));

  const isStageQuestionVisible =
    Boolean(currentQuestion) &&
    state.questions.length > 0 &&
    (state.status === 'LIVE' ||
      state.status === 'REVEALED' ||
      (state.status === 'LOCKED' && state.questionLaunchedAt !== null));

  let liveQuestionStageHtml = '';
  if (isStageQuestionVisible) {
    const isRevealed = state.status === 'REVEALED';
    const breakdown = computeOptionBreakdown(currentQuestion, state.responses);
    const gridClass =
      breakdown.length === 1
        ? 'cols-1'
        : breakdown.length === 3
        ? 'cols-3'
        : breakdown.length >= 5
        ? 'cols-many'
        : 'cols-2';

    const stageOptionsHtml = breakdown
      .map((item) => {
        const cardBg =
          isRevealed && item.isCorrect
            ? 'var(--success-bg)'
            : isRevealed
            ? '#fffaf0'
            : '#ffffff';
        const cardBorder =
          isRevealed && item.isCorrect ? '2px solid var(--success)' : '1.5px solid var(--border)';
        const badgeBg =
          isRevealed && item.isCorrect ? 'var(--success)' : 'var(--cream)';
        const badgeColor =
          isRevealed && item.isCorrect ? '#ffffff' : 'var(--crimson)';
        const fillBarColor = item.isCorrect ? 'var(--success)' : 'var(--crimson)';

        const voteRowHtml = isRevealed
          ? `
            <div style="margin-top:0.55rem;padding-top:0.5rem;border-top:1px solid rgba(0,0,0,0.08);display:flex;flex-direction:column;gap:0.35rem;width:100%;">
              <div style="display:flex;align-items:center;justify-content:space-between;font-size:12px;font-weight:700;color:${item.isCorrect ? '#14532d' : 'var(--ink-muted)'};">
                <span>${item.count} ${item.count === 1 ? 'player' : 'players'} chose</span>
                <span>${item.pct}%</span>
              </div>
              <div class="score-bar-track" style="height:6px;">
                <div style="height:100%;border-radius:9999px;background:${fillBarColor};width:${item.pct}%;transition:width 0.4s ease;"></div>
              </div>
            </div>
          `
          : '';

        return `
          <div style="padding:1rem 1.15rem;border-radius:0.65rem;border:${cardBorder};background:${cardBg};display:flex;flex-direction:column;gap:0.35rem;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;">
              <div style="display:flex;align-items:center;gap:0.75rem;min-width:0;">
                <span class="font-serif" style="width:2.2rem;height:2.2rem;border-radius:0.4rem;background:${badgeBg};color:${badgeColor};border:1px solid ${isRevealed && item.isCorrect ? 'var(--success)' : 'var(--border)'};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:0.95rem;flex-shrink:0;">
                  ${escapeHtml(item.id)}
                </span>
                <span dir="auto" style="font-size:1.05rem;font-weight:700;color:${isRevealed && item.isCorrect ? '#14532d' : 'var(--ink)'};line-height:1.35;word-break:break-word;">
                  ${escapeHtml(item.text)}
                </span>
              </div>
              ${
                isRevealed && item.isCorrect
                  ? `<span style="font-size:10px;font-weight:800;padding:0.2rem 0.55rem;border-radius:9999px;background:var(--success);color:#ffffff;flex-shrink:0;">✓ CORRECT</span>`
                  : ''
              }
            </div>
            ${voteRowHtml}
          </div>
        `;
      })
      .join('');

    liveQuestionStageHtml = `
      <section id="scoreboard-live-question" class="card fade-in-slide" style="padding:1.35rem 1.5rem;display:flex;flex-direction:column;gap:1rem;border:1.5px solid var(--crimson);">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.6rem;border-bottom:1px solid var(--border);padding-bottom:0.75rem;">
          <div style="display:flex;align-items:center;gap:0.55rem;flex-wrap:wrap;">
            <span class="academic-chip">Question #${state.currentQuestionIndex + 1} of ${state.questions.length}</span>
            <span class="font-label-sm" style="color:var(--ink-muted);">${escapeHtml(currentQuestion.category || 'General')}</span>
            <span class="font-serif" style="color:var(--crimson);font-weight:700;font-size:12px;">+${currentQuestion.points ?? 10} PTS</span>
          </div>
          <span class="font-label-sm" style="color:${isRevealed ? 'var(--success)' : 'var(--crimson)'};font-weight:800;">
            ${isRevealed ? `TOTAL RESPONSES: ${state.responses.length}` : `ANSWERED: ${state.responses.length} / ${state.participants.length}`}
          </span>
        </div>

        <h2 dir="auto" class="font-headline-lg" style="color:var(--ink);margin:0;">
          ${escapeHtml(currentQuestion.text)}
        </h2>

        <div class="options-grid ${gridClass}">
          ${stageOptionsHtml}
        </div>
      </section>
    `;
  }

  let winnerSpotlightHtml = '';
  if (state.status === 'REVEALED' && currentQuestion) {
    const winningResp = roundAwards.find((r) => r.isCorrect) || null;
    const correctOpt = currentQuestion.options.find((o) => o.id === currentQuestion.correctOptionId);

    winnerSpotlightHtml = `
      <div class="fade-in-slide" style="padding:1.25rem 1.5rem;border-radius:0.85rem;background:linear-gradient(135deg,#8c001b 0%,#B40023 100%);color:#ffffff;box-shadow:0 12px 32px -8px rgba(180,0,35,0.3);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1rem;">
        <div style="display:flex;align-items:center;gap:1rem;">
          <div style="width:3rem;height:3rem;border-radius:0.65rem;background:rgba(251,191,36,0.2);border:1px solid rgba(252,211,77,0.45);display:flex;align-items:center;justify-content:center;font-size:1.5rem;flex-shrink:0;">
            ${winningResp ? '🏆' : '📢'}
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
              <span style="font-size:10px;text-transform:uppercase;font-weight:800;padding:0.2rem 0.65rem;border-radius:9999px;background:#fbbf24;color:#000000;display:inline-flex;align-items:center;gap:0.25rem;">
                ${ICONS.crown} ${winningResp ? `Round #${state.currentQuestionIndex + 1} Winner (+${winningResp.pointsAwarded} PTS)` : `Round #${state.currentQuestionIndex + 1} Result`}
              </span>
              ${
                winningResp
                  ? `<span class="font-mono" style="font-size:11px;font-weight:700;background:rgba(255,255,255,0.16);padding:0.2rem 0.5rem;border-radius:0.25rem;color:#fde68a;display:inline-flex;align-items:center;gap:0.25rem;">${ICONS.clock} +${((winningResp.deltaMs || 0) / 1000).toFixed(2)}s</span>`
                  : ''
              }
            </div>
            <div style="margin-top:0.3rem;font-size:1.1rem;font-weight:700;">
              ${
                winningResp
                  ? `${escapeHtml(winningResp.participantName)} <span style="font-weight:500;font-size:0.85rem;color:var(--cream);opacity:0.9;">(${escapeHtml(winningResp.teamName)})</span>`
                  : 'No correct answers recorded this round'
              }
            </div>
          </div>
        </div>

        <div style="background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.25);padding:0.6rem 1rem;border-radius:0.5rem;text-align:right;">
          <span style="font-size:10px;text-transform:uppercase;color:var(--cream);font-weight:700;display:block;">Official Answer</span>
          <strong class="font-serif" style="font-size:1rem;color:#fcd34d;">
            Option ${escapeHtml(currentQuestion.correctOptionId)}${correctOpt ? `: ${escapeHtml(correctOpt.text)}` : ''}
          </strong>
        </div>
      </div>
    `;
  }

  let boardContentHtml = '';
  if (sortedParticipants.length === 0) {
    boardContentHtml = `
      <div class="card fade-in-slide" style="padding:0 1.5rem 2.5rem;text-align:center;display:flex;flex-direction:column;align-items:center;gap:1.1rem;overflow:hidden;">
        <div class="hanging-lamp-wrap">
          <img src="../assets/lamp.png" alt="Hanging Lantern" class="hanging-lamp-img" />
        </div>
        <div style="max-width:28rem;">
          <h2 class="font-headline-lg" style="color:var(--ink);margin-bottom:0.5rem;">Scoreboard Ready</h2>
          <p style="font-size:0.95rem;color:var(--ink-muted);line-height:1.55;margin:0;">
            No participants have registered yet. As soon as contestants join <strong>AL MURAFAQA live quiz</strong>, live rankings and podium standings will appear here automatically.
          </p>
        </div>
        <a href="../" class="btn-crimson" style="padding:0.7rem 1.35rem;font-size:13px;text-decoration:none;">
          <span>Open Candidate Registration</span> ${ICONS.playPortal}
        </a>
      </div>
    `;
  } else {
    const podiumCandidates = sortedParticipants.slice(0, 3);
    const remainingCandidates = sortedParticipants.slice(3);

    const podiumHtml = `
      <section aria-label="Top 3 Champions Podium">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.85rem;flex-wrap:wrap;gap:0.5rem;">
          <div style="display:flex;align-items:center;gap:0.5rem;">
            <span style="color:var(--crimson);display:flex;">${ICONS.trophy}</span>
            <h2 class="font-serif" style="margin:0;font-size:1.25rem;font-weight:700;color:var(--ink);">Top Standings Podium</h2>
          </div>
          <span class="font-label-sm" style="color:var(--ink-muted);">LIVE REAL-TIME RANKING</span>
        </div>

        <div class="podium-grid">
          ${podiumCandidates.map((p, idx) => renderPodiumCard(p, idx + 1, state, currentQuestion, awardMap)).join('')}
        </div>
      </section>
    `;

    // Full Leaderboard Table (Show all ranks #4+ when >3, or show full table below if desired; showing #4+ keeps podium clean and eliminates redundancy)
    const remainingTableHtml =
      remainingCandidates.length > 0
        ? `
          <section aria-label="Official Standings Table">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.75rem;">
              <h3 class="font-serif" style="margin:0;font-size:1.1rem;font-weight:700;color:var(--ink);">Full Contestant Standings (#4 &ndash; #${sortedParticipants.length})</h3>
              <span class="font-label-sm" style="color:var(--ink-muted);">${sortedParticipants.length} Total Registered</span>
            </div>

            <div class="standings-table-card">
              ${remainingCandidates
                .map((p, idx) => {
                  const rank = idx + 4;
                  const pct = topScore > 0 ? Math.max(4, Math.round(((p.score || 0) / topScore) * 100)) : 0;
                  const roundStatus = getParticipantRoundStatus(p.id, state, currentQuestion, awardMap);
                  return `
                    <div class="standings-row">
                      <div class="font-serif" style="width:2.35rem;height:2.35rem;border-radius:0.375rem;background:var(--cream);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;font-weight:700;color:var(--crimson);font-size:0.9rem;">
                        #${rank}
                      </div>

                      <div style="min-width:0;">
                        <div style="font-weight:700;font-size:0.95rem;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${escapeHtml(p.name)}
                        </div>
                        <div style="font-size:11px;color:var(--ink-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                          ${escapeHtml(p.teamName)}
                        </div>
                      </div>

                      <div style="display:flex;align-items:center;gap:0.6rem;">
                        <div class="score-bar-track">
                          <div class="score-bar-fill" style="width:${pct}%;"></div>
                        </div>
                      </div>

                      <div>
                        <span style="font-size:11px;font-weight:700;padding:0.2rem 0.55rem;border-radius:9999px;background:${roundStatus.bg};color:${roundStatus.color};border:1px solid ${roundStatus.border};white-space:nowrap;">
                          ${escapeHtml(roundStatus.label)}
                        </span>
                      </div>

                      <div style="text-align:right;white-space:nowrap;">
                        <span class="font-serif" style="font-size:1.35rem;font-weight:800;color:var(--crimson);">${p.score || 0}</span>
                        <span class="font-label-sm" style="color:var(--ink-muted);margin-left:3px;">PTS</span>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </section>
        `
        : '';

    boardContentHtml = podiumHtml + remainingTableHtml;
  }

  app.innerHTML = `
    <div class="scoreboard-shell bg-academic-grid">
      <!-- BROADCAST DARK HERO HEADER -->
      <header class="scoreboard-hero">
        <div class="scoreboard-hero-inner">
          <div style="display:flex;align-items:center;gap:1.25rem;flex-wrap:wrap;">
            <img src="../assets/logo-full.png" alt="AL MURAFAQA Quinta Edición" style="height:4.25rem;width:auto;object-fit:contain;display:block;" />
            <div style="border-left:1px solid rgba(252,240,214,0.25);padding-left:1.15rem;">
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <span class="font-title-lg" style="color:#ffffff;">AL MURAFAQA live quiz</span>
                <span style="font-size:10px;font-weight:800;padding:0.2rem 0.55rem;border-radius:0.25rem;background:var(--cream);color:var(--crimson);letter-spacing:0.06em;text-transform:uppercase;">
                  PUBLIC SCOREBOARD
                </span>
              </div>
              <p style="margin:0.25rem 0 0;font-size:12px;color:var(--cream);opacity:0.85;">
                Official Real-Time Standings &bull; Auto-Synchronized
              </p>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
            <div class="${roundBadge.pulse ? 'animate-pulse' : ''}" style="display:inline-flex;align-items:center;gap:0.5rem;padding:0.45rem 0.9rem;border-radius:9999px;background:${roundBadge.bg};color:${roundBadge.color};border:1px solid ${roundBadge.border};font-size:11px;font-weight:800;letter-spacing:0.06em;">
              <span style="width:7px;height:7px;border-radius:9999px;background:currentColor;display:inline-block;"></span>
              <span>${roundBadge.label}</span>
            </div>

            ${
              isRoundTimerVisible
                ? `<div id="scoreboard-timer-slot" style="background:#ffffff;border-radius:9999px;padding:3px;">${renderTimerRingHtml(state.remainingSeconds, currentQuestion?.timerSeconds || 30, 74, 6)}</div>`
                : ''
            }

            <button type="button" id="btn-toggle-fullscreen" style="padding:0.5rem 0.85rem;border-radius:0.375rem;background:rgba(255,255,255,0.12);border:1px solid rgba(252,240,214,0.3);color:#ffffff;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:0.4rem;">
              ${isFullscreen ? ICONS.minimize : ICONS.maximize}
              <span>${isFullscreen ? 'Exit Fullscreen' : 'Stage Fullscreen'}</span>
            </button>
          </div>
        </div>
      </header>

      <!-- MAIN SCOREBOARD CONTENT -->
      <main class="scoreboard-main">
        <!-- Quick Live Metrics -->
        <div class="stats-strip">
          <div class="stat-tile">
            <span class="font-label-sm" style="color:var(--ink-muted);">Registered Players</span>
            <div class="font-serif" style="font-size:1.65rem;font-weight:800;color:var(--ink);display:flex;align-items:center;gap:0.5rem;">
              <span style="color:var(--crimson);display:flex;">${ICONS.users}</span>
              <span>${state.participants.length}</span>
            </div>
          </div>
          <div class="stat-tile">
            <span class="font-label-sm" style="color:var(--ink-muted);">Active Round</span>
            <div class="font-serif" style="font-size:1.65rem;font-weight:800;color:var(--crimson);">
              ${state.questions.length > 0 ? `#${state.currentQuestionIndex + 1} / ${state.questions.length}` : '0 / 0'}
            </div>
          </div>
          <div class="stat-tile">
            <span class="font-label-sm" style="color:var(--ink-muted);">Round Submissions</span>
            <div class="font-serif" style="font-size:1.65rem;font-weight:800;color:var(--ink);">
              ${state.responses.length} <span style="font-size:0.85rem;color:var(--ink-muted);font-weight:600;">/ ${state.participants.length}</span>
            </div>
          </div>
          <div class="stat-tile">
            <span class="font-label-sm" style="color:var(--ink-muted);">Leading Score</span>
            <div class="font-serif" style="font-size:1.65rem;font-weight:800;color:var(--crimson);">
              ${topScore} <span style="font-size:0.85rem;font-weight:700;">PTS</span>
            </div>
          </div>
        </div>

        ${winnerSpotlightHtml}

        ${liveQuestionStageHtml}

        ${boardContentHtml}
      </main>

      <!-- FOOTER -->
      <footer class="footer-bar">
        <div style="display:flex;align-items:center;gap:0.65rem;">
          <span class="status-dot animate-pulse"></span>
          <span class="font-label-sm" style="color:var(--ink);">LIVE PUBLIC STANDINGS &bull; REAL-TIME SYNC</span>
        </div>
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <a href="../" class="btn-outline" style="padding:0.35rem 0.7rem;font-size:11px;">
            <span>Player Portal</span> ${ICONS.playPortal}
          </a>
          <div class="wordmark-pill">
            <img src="../assets/wordmark.png" alt="AL MURAFAQA" style="height:1.75rem;" />
            <span class="font-label-sm" style="color:var(--cream);">LIVE QUIZ</span>
          </div>
        </div>
      </footer>
    </div>
  `;

  document.getElementById('btn-toggle-fullscreen')?.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });
}

document.addEventListener('fullscreenchange', () => {
  lastRenderKey = '';
  render(store.getState(), store.getCurrentQuestion());
});

store.subscribe(render);
