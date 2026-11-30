// AL MURAFAQA live quiz — Player / Participant View Controller (Vanilla JS)
import confetti from 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.4/+esm';
import {
  createQuizStore,
  computeParticipantStanding,
  computeRoundAwards,
  computeFinaleRevealState,
  renderFinaleResultsListHtml,
  getShuffledOptionsForParticipant,
  getServerNow,
  escapeHtml,
  renderTimerRingHtml,
} from './quiz-store.js?v=10';
import { sortResponses } from './firebase-sync.js?v=10';
import { sounds } from './sound.js?v=10';

const USER_STORAGE_KEY = 'symposium_user_profile';
const store = createQuizStore({ isAdmin: false });

const ICONS = {
  gradCap: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>',
  book: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></svg>',
  volOn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
  volOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>',
  logout: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/></svg>',
  arrow: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>',
  lock: '<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  checkCircle: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  sparkles: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/></svg>',
  alert: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>',
};

const app = document.getElementById('app');

let currentUser = null;
let isEditingProfile = false;
let lastConfettiKey = '';
let lastLayoutSignature = '';
let hasReSyncedProfile = false;
let hasCompletedQuestionInSession = false;
let playerFinaleTimer = null;
let lastPlayerFinaleStarted = null;
let lastPlayerFinaleRevCount = 0;
let lastPlayerFinaleConfettiKey = '';
let focusWarningMessage = '';
let lastFocusRoundKey = '';
let lastFocusReportAt = 0;
let registrationNotice = '';

try {
  const saved = localStorage.getItem(USER_STORAGE_KEY);
  if (saved) {
    const parsed = JSON.parse(saved);
    if (parsed && parsed.name) {
      currentUser = parsed;
    }
  }
} catch (e) {
  console.warn('Failed to load user profile:', e);
}

function getActiveParticipant(state) {
  if (!currentUser) return null;
  return state.participants.find((p) => p.id === currentUser.id) || currentUser;
}

function renderRegistrationView(state) {
  const nameVal = escapeHtml(currentUser?.name || '');
  const teamVal = escapeHtml(currentUser?.team || '');
  const chestNoVal = escapeHtml(currentUser?.chestNo || '');
  const isAlreadyRegistered = Boolean(
    currentUser && state.participants.some((p) => p.id === currentUser.id)
  );
  const isSignUpBlocked = Boolean(state.roomLocked && !isAlreadyRegistered);

  app.innerHTML = `
    <div class="page-shell bg-academic-grid" style="padding:1rem 1.25rem;">
      <header style="display:flex;align-items:center;justify-content:space-between;max-width:36rem;margin:0 auto;width:100%;padding-top:0.5rem;">
        <div class="brand-group">
          <div class="brand-emblem-box">
            <img src="./assets/emblem.png" alt="AL MURAFAQA Emblem" />
          </div>
          <div>
            <span class="font-title-lg" style="display:block;color:var(--ink);">AL MURAFAQA live quiz</span>
            <span class="font-label-sm" style="display:block;color:var(--ink-muted);">Official Participant Portal</span>
          </div>
        </div>

        <div class="header-actions">
          <div class="academic-status-indicator" style="display:inline-flex;${isSignUpBlocked ? 'border-color:var(--crimson);background:var(--crimson-tint);' : ''}">
            ${isSignUpBlocked ? '' : '<span class="status-dot animate-pulse"></span>'}
            <span class="font-label-sm" style="color:var(--crimson);">${isSignUpBlocked ? '🔒 ROOM LOCKED' : 'PORTAL OPEN'}</span>
          </div>
          <button id="btn-sound-toggle" class="${state.soundEnabled ? 'btn-outline' : 'btn-soft'}" style="padding:0.55rem;" title="Toggle Sound">
            ${state.soundEnabled ? ICONS.volOn : ICONS.volOff}
          </button>
        </div>
      </header>

      <main style="flex:1;display:flex;align-items:center;justify-content:center;padding:1.75rem 0;">
        <div class="card fade-in-slide" style="width:100%;max-width:36rem;overflow:hidden;">
          <!-- Official AL MURAFAQA Full Logo Lockup Banner -->
          <div class="hero-dark-banner">
            <img src="./assets/logo-full.png" alt="AL MURAFAQA Quinta Edición" />
          </div>

          <div style="padding:1.75rem 2rem 2rem;">
            <div style="margin-bottom:1.35rem;">
              <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.65rem;">
                <span class="academic-chip">CANDIDATE REGISTRATION</span>
                <span style="font-size:11px;color:var(--ink-muted);font-weight:700;">&bull; LIVE QUIZ</span>
              </div>
              ${
                isSignUpBlocked
                  ? `
                    <div id="room-locked-notice" class="scholarly-callout" style="font-size:0.875rem;line-height:1.55;border-left-color:var(--crimson);background:var(--crimson-tint);color:#7a0014;">
                      <strong>🔒 Registration Locked by Moderator</strong>
                      <div style="margin-top:0.3rem;">New participant sign-ups are closed while the session is in progress. Please contact the quiz moderator if you need access.</div>
                    </div>
                  `
                  : `
                    <div class="scholarly-callout" style="font-size:0.875rem;line-height:1.5;">
                      &ldquo;Please enter your full name, team name, and chest no to join the live quiz arena.&rdquo;
                    </div>
                  `
              }
              ${
                registrationNotice
                  ? `<div id="registration-error-msg" style="margin-top:0.75rem;padding:0.65rem 0.85rem;border-radius:0.375rem;background:var(--crimson-tint);border:1px solid var(--crimson);color:#7a0014;font-size:12px;font-weight:700;">${escapeHtml(registrationNotice)}</div>`
                  : ''
              }
            </div>

            ${
              isSignUpBlocked
                ? `
                  <div style="display:flex;flex-direction:column;gap:0.75rem;">
                    <a href="./scores/" target="_blank" rel="noopener noreferrer" class="btn-outline" style="width:100%;padding:0.85rem 1.25rem;text-decoration:none;text-align:center;">
                      <span>Watch Public Scoreboard</span>
                    </a>
                    ${
                      currentUser && isEditingProfile
                        ? `<button type="button" id="btn-cancel-edit" style="background:none;border:none;color:var(--ink-muted);text-decoration:underline;font-size:12px;cursor:pointer;padding-top:0.25rem;">Cancel edits and return to quiz</button>`
                        : ''
                    }
                  </div>
                `
                : `
                  <form id="signin-form" style="display:flex;flex-direction:column;gap:1.15rem;">
                  <div>
                    <label class="font-label-md" style="display:block;color:var(--ink-muted);margin-bottom:0.4rem;">
                      Candidate Full Name <span style="color:var(--crimson);">*</span>
                    </label>
                    <input id="input-name" type="text" required autofocus value="${nameVal}" placeholder="e.g. Abdul Wahid" class="input-field" />
                  </div>

                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:1rem;">
                    <div>
                      <label class="font-label-md" style="display:block;color:var(--ink-muted);margin-bottom:0.4rem;">
                        TEAM NAME <span style="color:var(--crimson);">*</span>
                      </label>
                      <input id="input-team" type="text" required value="${teamVal}" placeholder="e.g. Team Alpha" class="input-field" />
                    </div>
                    <div>
                      <label class="font-label-md" style="display:block;color:var(--ink-muted);margin-bottom:0.4rem;">
                        CHEST NO <span style="color:var(--crimson);">*</span>
                      </label>
                      <input id="input-chest-no" type="text" required value="${chestNoVal}" placeholder="e.g. 05" class="input-field" />
                    </div>
                  </div>

                  <div style="padding-top:0.35rem;">
                    <button type="submit" class="btn-crimson" style="width:100%;padding:0.95rem 1.5rem;font-size:0.9rem;letter-spacing:0.06em;">
                      <span>ENTER QUIZ ARENA</span>
                      ${ICONS.arrow}
                    </button>
                  </div>

                  ${
                    currentUser && isEditingProfile
                      ? `<button type="button" id="btn-cancel-edit" style="background:none;border:none;color:var(--ink-muted);text-decoration:underline;font-size:12px;cursor:pointer;padding-top:0.25rem;">Cancel edits and return to quiz</button>`
                      : ''
                  }
                  </form>
                `
            }
          </div>
        </div>
      </main>

      <footer style="max-width:36rem;margin:0 auto;width:100%;padding:0.85rem 0;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--ink-muted);gap:0.5rem;flex-wrap:wrap;">
        <div style="display:flex;align-items:center;gap:0.5rem;">
          <span class="status-dot"></span>
          <span class="font-label-sm">Real-Time Quiz Sync</span>
        </div>
        <a href="./scores/" target="_blank" rel="noopener noreferrer" class="btn-outline" style="padding:0.3rem 0.7rem;font-size:11px;">
          <span>Public Scoreboard</span>
        </a>
      </footer>
    </div>
  `;

  document.getElementById('btn-sound-toggle')?.addEventListener('click', () => store.toggleSound());
  document.getElementById('btn-cancel-edit')?.addEventListener('click', () => {
    isEditingProfile = false;
    registrationNotice = '';
    lastLayoutSignature = '';
    render(store.getState(), store.getCurrentQuestion());
  });

  document.getElementById('signin-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const trimmedName = document.getElementById('input-name').value.trim();
    const trimmedTeam = document.getElementById('input-team').value.trim();
    const trimmedChestNo = document.getElementById('input-chest-no').value.trim();
    if (!trimmedName) return;

    const formattedTeam =
      trimmedTeam && trimmedChestNo
        ? `${trimmedTeam} (Chest No. ${trimmedChestNo})`
        : trimmedTeam || (trimmedChestNo ? `Chest No. ${trimmedChestNo}` : `Team ${trimmedName}`);

    const currentState = store.getState();
    const active = getActiveParticipant(currentState);
    const id = currentUser?.id || `user-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const cloudFloor = Math.max(
      currentState.clearedAt || 0,
      (currentState.kickedPlayers && currentState.kickedPlayers[id]) || 0
    );

    const newProfile = {
      id,
      name: trimmedName,
      team: trimmedTeam,
      chestNo: trimmedChestNo,
      teamName: formattedTeam,
      score: active?.score || 0,
      correctCount: active?.correctCount || 0,
      correctQuestions: active?.correctQuestions || {},
      joinedAt: Math.max(getServerNow(), cloudFloor + 1),
    };

    const regResult = store.registerParticipant(newProfile);
    if (regResult && regResult.ok === false) {
      registrationNotice = 'Room registration is currently locked by the moderator.';
      render(store.getState(), store.getCurrentQuestion());
      return;
    }

    registrationNotice = '';
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(newProfile));
    currentUser = newProfile;
    hasReSyncedProfile = true;
    isEditingProfile = false;
    lastLayoutSignature = '';
    render(store.getState(), store.getCurrentQuestion());
  });
}

function renderParticipantRankCardHtml(standing) {
  const isTopThree = standing.topScore > 0 && standing.rank <= 3;
  const medal =
    standing.topScore > 0
      ? standing.rank === 1
        ? '🥇'
        : standing.rank === 2
        ? '🥈'
        : standing.rank === 3
        ? '🥉'
        : `#${standing.rank}`
      : `#${standing.rank}`;

  const isLeader = standing.rank === 1 && standing.topScore > 0;
  const cardBg = isLeader
    ? 'linear-gradient(135deg,#fffbeb 0%,#FCF0D6 100%)'
    : 'var(--cream-soft)';
  const cardBorder = isLeader ? '#f59e0b' : 'var(--crimson)';
  const badgeBg = isLeader ? '#f59e0b' : isTopThree ? 'var(--ink)' : 'var(--crimson)';
  const badgeColor = isLeader ? '#000000' : '#ffffff';

  const tiedOthers = Math.max(0, standing.tiedCount - 1);
  let detailLine = '';
  if (standing.topScore === 0) {
    detailLine = `Score: ${standing.score} PTS &bull; No points awarded yet &bull; Next question coming up`;
  } else if (tiedOthers > 0) {
    detailLine = `Tied with ${tiedOthers} other ${tiedOthers === 1 ? 'contestant' : 'contestants'} at ${standing.score} PTS &bull; Waiting for next question`;
  } else if (standing.rank === 1) {
    detailLine = `Leading the scoreboard with ${standing.score} PTS! &bull; Waiting for next question`;
  } else {
    const gap = Math.max(0, standing.topScore - standing.score);
    detailLine = `Total: ${standing.score} PTS &bull; Leader: ${standing.topScore} PTS (${gap} ${gap === 1 ? 'pt' : 'pts'} behind)`;
  }

  return `
    <div id="player-rank-card" class="fade-in-slide" style="width:100%;padding:0.95rem 1.15rem;border-radius:0.65rem;border:1.5px solid ${cardBorder};background:${cardBg};display:flex;align-items:center;justify-content:space-between;gap:0.85rem;flex-wrap:wrap;text-align:left;box-shadow:0 6px 18px -6px rgba(180,0,35,0.12);">
      <div style="display:flex;align-items:center;gap:0.85rem;min-width:0;">
        <div class="font-serif" style="width:2.75rem;height:2.75rem;border-radius:0.5rem;background:${badgeBg};color:${badgeColor};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${standing.topScore > 0 && standing.rank <= 3 ? '1.35rem' : '1rem'};flex-shrink:0;">
          ${medal}
        </div>
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
            <span class="font-label-sm" style="color:var(--crimson);font-weight:800;">YOUR CURRENT RANK</span>
            ${
              tiedOthers > 0
                ? `<span style="font-size:10px;font-weight:700;padding:0.1rem 0.45rem;border-radius:9999px;background:var(--cream-chip);color:var(--crimson);border:1px solid #ebd0a2;">TIED</span>`
                : ''
            }
          </div>
          <div class="font-serif" style="font-size:1.15rem;font-weight:800;color:var(--ink);line-height:1.25;">
            Rank #${standing.rank} <span style="font-size:0.85rem;font-weight:600;color:var(--ink-muted);">of ${standing.total}</span>
          </div>
          <div style="font-size:12px;color:var(--ink-muted);margin-top:0.15rem;">
            ${detailLine}
          </div>
        </div>
      </div>

      <div style="text-align:right;padding:0.45rem 0.75rem;border-radius:0.45rem;background:#ffffff;border:1px solid var(--border);flex-shrink:0;">
        <div class="font-serif" style="font-size:1.15rem;font-weight:800;color:var(--crimson);line-height:1;">
          ${standing.score} PTS
        </div>
        <div class="font-label-sm" style="font-size:9px;color:var(--ink-light);margin-top:2px;">TOTAL SCORE</div>
      </div>
    </div>
  `;
}

function syncPlayerFinaleTimer(state) {
  const view = state.finale?.isPublished
    ? computeFinaleRevealState(state.finale, state.participants, Date.now(), { useLocalAnchor: true })
    : null;
  if (view && view.isPublished && !view.isComplete) {
    if (!playerFinaleTimer) {
      playerFinaleTimer = setInterval(() => {
        const s = store.getState();
        const v = s.finale?.isPublished
          ? computeFinaleRevealState(s.finale, s.participants, Date.now(), { useLocalAnchor: true })
          : null;
        if (!v || !v.isPublished || v.isComplete) {
          clearInterval(playerFinaleTimer);
          playerFinaleTimer = null;
        }
        render(s, store.getCurrentQuestion());
      }, 250);
    }
  } else if (playerFinaleTimer) {
    clearInterval(playerFinaleTimer);
    playerFinaleTimer = null;
  }
}

function renderArenaView(state, currentQuestion) {
  syncPlayerFinaleTimer(state);
  const activeParticipant = getActiveParticipant(state);
  const standing = computeParticipantStanding(state.participants, activeParticipant);
  const finaleView = state.finale?.isPublished
    ? computeFinaleRevealState(state.finale, state.participants, Date.now(), { useLocalAnchor: true })
    : null;
  const existingResponse = activeParticipant
    ? state.responses.find((r) => r.participantId === activeParticipant.id)
    : undefined;

  const selectedOptionId = existingResponse?.selectedOptionId || null;
  const isAnswered = selectedOptionId !== null;
  const isRevealed = state.status === 'REVEALED';
  const isCorrect = isRevealed && selectedOptionId === currentQuestion?.correctOptionId;
  const isWrong = isRevealed && isAnswered && selectedOptionId !== currentQuestion?.correctOptionId;

  if (isRevealed) {
    hasCompletedQuestionInSession = true;
  } else if (
    state.status === 'WAITING' &&
    state.currentQuestionIndex === 0 &&
    standing.topScore === 0 &&
    state.responses.length === 0
  ) {
    hasCompletedQuestionInSession = false;
  }

  const showStandbyRank =
    hasCompletedQuestionInSession || state.currentQuestionIndex > 0 || standing.topScore > 0;

  const confettiKey = isCorrect ? `${state.currentQuestionIndex}-${currentQuestion?.id}` : '';
  if (isCorrect && confettiKey && lastConfettiKey !== confettiKey) {
    lastConfettiKey = confettiKey;
    try {
      confetti({
        particleCount: 80,
        spread: 90,
        origin: { y: 0.6 },
        colors: ['#B40023', '#FCF0D6', '#15803d', '#f59e0b'],
      });
    } catch {}
  } else if (!isRevealed) {
    lastConfettiKey = '';
  }

  const isRoundConcealed =
    state.status === 'WAITING' ||
    (state.status === 'LOCKED' && !state.questionLaunchedAt) ||
    state.questions.length === 0;

  const isRoundActive =
    !isRoundConcealed &&
    (state.status === 'LIVE' ||
      (state.status === 'LOCKED' && state.questionLaunchedAt !== null) ||
      state.status === 'REVEALED') &&
    state.questions.length > 0;

  const currentFocusKey = `${state.currentQuestionIndex}-${state.questionLaunchedAt || 'none'}`;
  if (isRoundConcealed || currentFocusKey !== lastFocusRoundKey) {
    lastFocusRoundKey = currentFocusKey;
    focusWarningMessage = '';
  }

  // Fast partial update if only countdown seconds ticked while LIVE
  const layoutSignature = JSON.stringify({
    view: 'arena',
    uid: activeParticipant?.id,
    name: activeParticipant?.name,
    team: activeParticipant?.teamName,
    score: activeParticipant?.score || 0,
    rank: standing.rank,
    rankTotal: standing.total,
    rankTied: standing.tiedCount,
    topScore: standing.topScore,
    standbyRank: showStandbyRank,
    speedBonus: state.speedBonusEnabled !== false,
    shuffleOptions: Boolean(state.shuffleOptions),
    focusShield: state.focusShieldEnabled !== false,
    focusWarn: focusWarningMessage,
    tabSwitches: activeParticipant?.tabSwitchCount || 0,
    finalePub: Boolean(finaleView?.isPublished),
    finaleRev: finaleView?.revealedCount || 0,
    finaleDone: Boolean(finaleView?.isComplete),
    finaleStarted: state.finale?.startedAt || null,
    sound: state.soundEnabled,
    status: state.status,
    launchedAt: state.questionLaunchedAt,
    qIdx: state.currentQuestionIndex,
    qLen: state.questions.length,
    qId: currentQuestion?.id,
    qText: currentQuestion?.text,
    qOpts: currentQuestion?.options,
    qCorrect: isRevealed ? currentQuestion?.correctOptionId : null,
    selected: selectedOptionId,
    respLen: isRevealed ? state.responses.length : 0,
  });

  if (layoutSignature === lastLayoutSignature) {
    const timerSlot = document.getElementById('player-timer-slot');
    if (timerSlot) {
      timerSlot.innerHTML = renderTimerRingHtml(
        state.remainingSeconds,
        currentQuestion?.timerSeconds || 30,
        92,
        7
      );
    }
    return;
  }
  lastLayoutSignature = layoutSignature;

  let roundWinner = null;
  let roundAwards = [];
  if (isRevealed && currentQuestion) {
    roundAwards = computeRoundAwards(
      currentQuestion,
      state.responses,
      state.speedBonusEnabled !== false
    );
    roundWinner = roundAwards.find((r) => r.isCorrect) || null;
  }
  const myAward = activeParticipant
    ? roundAwards.find((r) => r.participantId === activeParticipant.id) || null
    : null;

  let mainBodyHtml = '';

  if (finaleView && finaleView.isPublished) {
    const startedKey = String(state.finale?.startedAt || '');
    if (lastPlayerFinaleStarted !== startedKey) {
      lastPlayerFinaleStarted = startedKey;
      lastPlayerFinaleRevCount = 0;
    }
    const latestAnimateId =
      finaleView.revealedCount > lastPlayerFinaleRevCount ? finaleView.latestRevealedId : null;
    if (finaleView.revealedCount > lastPlayerFinaleRevCount) {
      if (finaleView.isComplete) sounds.playAward();
      else sounds.playUnlock();
    }
    lastPlayerFinaleRevCount = finaleView.revealedCount;

    if (
      finaleView.isComplete &&
      standing.rank === 1 &&
      standing.topScore > 0 &&
      lastPlayerFinaleConfettiKey !== startedKey
    ) {
      lastPlayerFinaleConfettiKey = startedKey;
      try {
        confetti({
          particleCount: 100,
          spread: 100,
          origin: { y: 0.55 },
          colors: ['#B40023', '#FCF0D6', '#15803d', '#f59e0b'],
        });
      } catch {}
    }

    const totalQ = state.questions.length;
    const myCorrectCount = activeParticipant?.correctCount || 0;
    const isLegacyScore = myCorrectCount === 0 && standing.score > 0;
    const medal =
      standing.topScore > 0
        ? standing.rank === 1
          ? '🥇'
          : standing.rank === 2
          ? '🥈'
          : standing.rank === 3
          ? '🥉'
          : `#${standing.rank}`
        : `#${standing.rank}`;

    mainBodyHtml = `
      <div style="display:flex;flex-direction:column;gap:1.25rem;width:100%;">
        <div id="player-finale-summary" class="card" style="padding:1.35rem;border:2px solid ${standing.rank === 1 && standing.topScore > 0 ? '#f59e0b' : 'var(--crimson)'};background:linear-gradient(135deg,#fffaf0 0%,#ffffff 100%);display:flex;flex-direction:column;gap:0.9rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
            <span class="academic-chip">🏆 OFFICIAL QUIZ FINALE</span>
            <span class="font-label-sm" style="color:${finaleView.isComplete ? 'var(--success)' : 'var(--crimson)'};font-weight:800;">
              ${finaleView.isComplete ? 'ALL RESULTS REVEALED' : `REVEALING ${finaleView.revealedCount} / ${finaleView.total} (LAST → 1ST)`}
            </span>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:1rem;">
            <div style="display:flex;align-items:center;gap:0.85rem;">
              <div class="font-serif" style="width:3.25rem;height:3.25rem;border-radius:0.65rem;background:var(--crimson);color:#ffffff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.5rem;">
                ${medal}
              </div>
              <div>
                <div class="font-serif" style="font-size:1.3rem;font-weight:800;color:var(--ink);">
                  Final Rank #${standing.rank} <span style="font-size:0.9rem;color:var(--ink-muted);font-weight:600;">of ${standing.total}</span>
                </div>
                <div style="font-size:12px;color:var(--ink-muted);margin-top:2px;">
                  ${escapeHtml(activeParticipant?.name)} &bull; ${escapeHtml(activeParticipant?.teamName)}
                </div>
              </div>
            </div>

            <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
              ${
                isLegacyScore
                  ? `<div style="padding:0.55rem 0.9rem;border-radius:0.5rem;background:var(--cream-soft);border:1px solid var(--border);color:var(--ink-muted);text-align:center;">
                      <div class="font-serif" style="font-size:1.05rem;font-weight:800;">★ Verified</div>
                      <div style="font-size:10px;font-weight:700;text-transform:uppercase;">PRIOR ROUNDS</div>
                    </div>`
                  : `<div style="padding:0.55rem 0.9rem;border-radius:0.5rem;background:var(--success-bg);border:1px solid rgba(21,128,61,0.35);color:#14532d;text-align:center;">
                      <div class="font-serif" style="font-size:1.15rem;font-weight:800;">✓ ${myCorrectCount}${totalQ > 0 ? ` / ${totalQ}` : ''}</div>
                      <div style="font-size:10px;font-weight:700;text-transform:uppercase;">CORRECT ANSWERS</div>
                    </div>`
              }
              <div style="padding:0.55rem 0.9rem;border-radius:0.5rem;background:#ffffff;border:1px solid var(--border);text-align:center;">
                <div class="font-serif" style="font-size:1.15rem;font-weight:800;color:var(--crimson);">${standing.score} PTS</div>
                <div style="font-size:10px;font-weight:700;color:var(--ink-muted);text-transform:uppercase;">FINAL SCORE</div>
              </div>
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:0.65rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
            <span class="font-label-sm" style="color:var(--ink);font-weight:800;">
              ${finaleView.isComplete ? 'FINAL STANDINGS & CORRECT TOTALS' : 'ANNOUNCING FROM LAST PLACE TO 1ST...'}
            </span>
          </div>
          ${renderFinaleResultsListHtml(finaleView, totalQ, {
            highlightParticipantId: activeParticipant?.id,
            latestAnimateId,
          })}
        </div>
      </div>
    `;
  } else if (isRoundConcealed) {
    lastPlayerFinaleStarted = null;
    lastPlayerFinaleRevCount = 0;
    lastPlayerFinaleConfettiKey = '';
    mainBodyHtml = `
      <div class="fade-in-slide" style="display:flex;flex-direction:column;align-items:center;text-align:center;max-width:36rem;margin:0 auto;width:100%;gap:1.25rem;">
        <div class="academic-status-indicator">
          <span class="status-dot animate-ping"></span>
          <span class="font-label-md" style="color:var(--crimson);">ROUND STANDBY &bull; QUESTION CONCEALED</span>
        </div>

        ${showStandbyRank ? renderParticipantRankCardHtml(standing) : ''}

        <div class="card" style="width:100%;padding:0 1.75rem 2rem;display:flex;flex-direction:column;align-items:center;gap:1.25rem;overflow:hidden;">
          <div class="hanging-lamp-wrap">
            <img src="./assets/lamp.png" alt="Hanging Lantern" class="hanging-lamp-img" />
          </div>

          <div style="display:flex;flex-direction:column;gap:0.75rem;width:100%;">
            <div style="display:flex;align-items:center;justify-content:center;gap:0.6rem;flex-wrap:wrap;">
              <span class="academic-chip">Question #${state.currentQuestionIndex + 1} of ${Math.max(1, state.questions.length)}</span>
              <span class="font-label-sm" style="color:var(--ink-muted);">${escapeHtml(currentQuestion?.category || 'General')}</span>
              <span class="font-serif" style="color:var(--crimson);font-weight:700;font-size:12px;">+${currentQuestion?.points || 10} PTS</span>
            </div>

            <h2 class="font-headline-lg" style="color:var(--ink);">
              ${state.questions.length === 0 ? 'Awaiting Quiz Questions' : 'Get Ready &mdash; Question Hidden'}
            </h2>

            <div class="scholarly-callout" style="text-align:left;font-size:0.875rem;line-height:1.55;">
              ${
                state.questions.length === 0
                  ? 'The quiz moderator is currently preparing the questions. Your device is connected and will update automatically.'
                  : 'The question and options stay hidden until the quiz moderator starts the round. Stay ready to tap your answer!'
              }
            </div>
          </div>

          <div style="width:100%;padding:0.85rem 1rem;border-radius:0.375rem;background-color:var(--cream-card);border:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--ink-muted);flex-wrap:wrap;gap:0.5rem;">
            <div style="display:flex;align-items:center;gap:0.4rem;">
              <span class="font-label-sm" style="color:var(--ink-light);">CONTESTANT:</span>
              <strong style="color:var(--crimson);">${escapeHtml(activeParticipant?.name)}</strong>
              <span>(${escapeHtml(activeParticipant?.teamName)})</span>
            </div>
            <div class="font-serif" style="font-weight:700;color:var(--crimson);">
              SCORE: ${activeParticipant?.score || 0} PTS
            </div>
          </div>
        </div>

        <span class="font-label-sm" style="color:var(--ink-muted);display:flex;align-items:center;gap:0.5rem;">
          <span class="status-dot animate-pulse"></span>
          CONNECTED &bull; WAITING FOR MODERATOR
        </span>
      </div>
    `;
  } else if (isRoundActive) {
    const isShuffled = Boolean(state.shuffleOptions);
    const opts = getShuffledOptionsForParticipant(
      currentQuestion,
      activeParticipant?.id || currentUser?.id,
      isShuffled
    );
    const selectedOptObj = selectedOptionId
      ? (currentQuestion?.options || []).find((o) => o.id === selectedOptionId) || null
      : null;
    const correctOptObj = currentQuestion?.correctOptionId
      ? (currentQuestion?.options || []).find((o) => o.id === currentQuestion.correctOptionId) || null
      : null;
    const gridClass =
      opts.length === 1
        ? 'cols-1'
        : opts.length === 3
        ? 'cols-3'
        : opts.length >= 5
        ? 'cols-many'
        : 'cols-2';

    const optionsHtml = opts
      .map((opt, displayIdx) => {
        const isSelected = selectedOptionId === opt.id;
        const isCorrectOpt = isRevealed && opt.id === currentQuestion?.correctOptionId;
        const isWrongOpt = isRevealed && isSelected && opt.id !== currentQuestion?.correctOptionId;
        const isSelectedCorrect = !isRevealed && isSelected && opt.id === currentQuestion?.correctOptionId;
        const isSelectedWrong = !isRevealed && isSelected && opt.id !== currentQuestion?.correctOptionId;
        const isDisabled = state.status !== 'LIVE' || isAnswered;

        let classes = 'option-card';
        if (isRevealed) {
          classes += ' revealed';
          if (isCorrectOpt) classes += ' correct';
          else if (isWrongOpt) classes += ' wrong';
          else classes += ' dimmed';
        } else if (isSelectedCorrect) {
          classes += ' accepted-correct';
        } else if (isSelectedWrong) {
          classes += ' rejected-wrong';
        } else if (isDisabled) {
          classes += ' disabled';
        }

        let rightIcon = '';
        if (isRevealed && isCorrectOpt) {
          rightIcon = `<div class="option-status-icon" style="background:#ffffff;color:var(--success);">${ICONS.check}</div>`;
        } else if (isRevealed && isWrongOpt) {
          rightIcon = `<div class="option-status-icon" style="background:var(--crimson);color:#ffffff;">${ICONS.x}</div>`;
        } else if (isSelectedCorrect) {
          rightIcon = `<div class="option-status-icon" style="background:var(--success);color:#ffffff;">${ICONS.check}</div>`;
        } else if (isSelectedWrong) {
          rightIcon = `<div class="option-status-icon" style="background:var(--crimson);color:#ffffff;">${ICONS.x}</div>`;
        }

        const badgeLabel = isShuffled ? String(displayIdx + 1) : escapeHtml(opt.id);

        return `
          <button type="button" class="${classes}" data-option-id="${escapeHtml(opt.id)}" ${isDisabled ? 'disabled' : ''}>
            <div style="display:flex;align-items:center;gap:0.85rem;min-width:0;">
              <span class="option-badge">${badgeLabel}</span>
              <span dir="auto" style="font-size:0.98rem;font-weight:600;line-height:1.35;word-break:break-word;">${escapeHtml(opt.text)}</span>
            </div>
            ${rightIcon}
          </button>
        `;
      })
      .join('');

    let bannerHtml = '';
    if (isAnswered && !isRevealed) {
      const isSelectedCorrect = selectedOptionId === currentQuestion?.correctOptionId;
      const choiceText = isShuffled
        ? `&ldquo;${escapeHtml(selectedOptObj?.text || selectedOptionId)}&rdquo;`
        : `Option ${escapeHtml(selectedOptionId)}`;
      if (isSelectedCorrect) {
        bannerHtml = `
          <div class="fade-in-slide" style="padding:1rem 1.25rem;border-radius:0.65rem;border:1.5px solid var(--success);background:var(--success-bg);color:#14532d;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:0.65rem;">
              <span style="color:var(--success);display:flex;">${ICONS.checkCircle}</span>
              <div style="font-size:0.88rem;line-height:1.4;">
                <strong>Answer Accepted! ${choiceText} is Correct.</strong>
                <div style="font-size:0.78rem;opacity:0.9;">Locked in &mdash; ${state.speedBonusEnabled !== false ? 'base points + speed bonus (+10/+8/+6/+4/+3/+1)' : 'points and winner'} will finalize when the timer finishes.</div>
              </div>
            </div>
            <span class="font-label-sm" style="color:var(--success);font-weight:800;">
              +${((existingResponse?.deltaMs || 0) / 1000).toFixed(2)}s
            </span>
          </div>
        `;
      } else {
        bannerHtml = `
          <div class="fade-in-slide" style="padding:1rem 1.25rem;border-radius:0.65rem;border:1.5px solid var(--crimson);background:var(--crimson-tint);color:#7a0014;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:0.65rem;">
              <span style="color:var(--crimson);display:flex;">${ICONS.alert}</span>
              <div style="font-size:0.88rem;line-height:1.4;">
                <strong>Not the correct answer.</strong>
                <div style="font-size:0.78rem;opacity:0.92;">Your choice (${choiceText}) cannot be changed. The correct answer will be shown after the timer finishes.</div>
              </div>
            </div>
            <span class="font-label-sm" style="color:var(--crimson);font-weight:800;">
              LOCKED
            </span>
          </div>
        `;
      }
    } else if (isRevealed) {
      const boxBg = isCorrect ? 'var(--success-bg)' : isWrong ? 'var(--crimson-tint)' : '#ffffff';
      const boxBorder = isCorrect ? 'var(--success)' : isWrong ? 'var(--crimson)' : 'var(--border)';
      const boxText = isCorrect ? '#14532d' : isWrong ? '#7a0014' : 'var(--ink)';

      const earnedTotal = myAward?.pointsAwarded ?? (currentQuestion?.points ?? 10);
      const earnedBonus = myAward?.bonusPoints || 0;
      const speedDetail =
        isCorrect && myAward?.correctRank && earnedBonus > 0
          ? `<div style="font-size:0.8rem;font-weight:600;margin-top:0.25rem;opacity:0.92;">#${myAward.correctRank} Fastest Correct &bull; ${myAward.basePoints} base + ${earnedBonus} speed bonus</div>`
          : '';

      const verdictHeading = isCorrect
        ? `${ICONS.sparkles} <span>Correct! +${earnedTotal} Points Awarded</span>`
        : isWrong
        ? `${ICONS.alert} <span>Not the Correct Answer</span>`
        : `<span>Time&rsquo;s Up! Round Concluded</span>`;

      const winnerBanner = roundWinner
        ? `
          <div style="padding-top:0.75rem;border-top:1px solid rgba(0,0,0,0.1);display:flex;align-items:center;justify-content:space-between;font-size:12px;flex-wrap:wrap;gap:0.5rem;">
            <div style="display:flex;align-items:center;gap:0.5rem;font-weight:600;">
              <span style="padding:0.2rem 0.6rem;border-radius:9999px;background:#f59e0b;color:#000000;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;">
                🏆 1st Correct Winner (+${roundWinner.pointsAwarded ?? (currentQuestion?.points ?? 10)} PTS)
              </span>
              <strong>${escapeHtml(roundWinner.participantName)}</strong>
              <span style="opacity:0.8;font-size:11px;">(${escapeHtml(roundWinner.teamName)})</span>
            </div>
            <span class="font-mono" style="font-weight:700;background:rgba(255,255,255,0.85);color:var(--crimson);padding:0.2rem 0.5rem;border-radius:0.25rem;border:1px solid var(--border);">
              ⏱️ +${((roundWinner.deltaMs || 0) / 1000).toFixed(2)}s
            </span>
          </div>
        `
        : '';

      const correctRevealLabel = isShuffled
        ? `${escapeHtml(correctOptObj?.text || currentQuestion?.correctOptionId)}`
        : `Option ${escapeHtml(currentQuestion?.correctOptionId)}`;

      bannerHtml = `
        <div class="fade-in-slide" style="padding:1.35rem;border-radius:0.75rem;border:1.5px solid ${boxBorder};background:${boxBg};color:${boxText};display:flex;flex-direction:column;gap:0.85rem;">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1rem;">
            <div>
              <div class="font-serif" style="display:flex;align-items:center;gap:0.5rem;font-size:1.15rem;font-weight:700;">
                ${verdictHeading}
              </div>
              ${speedDetail}
              ${
                currentQuestion?.explanation
                  ? `<p class="font-serif" style="font-size:0.85rem;font-style:italic;opacity:0.88;margin:0.45rem 0 0;">&ldquo;${escapeHtml(currentQuestion.explanation)}&rdquo;</p>`
                  : ''
              }
            </div>
            <div style="font-size:12px;">
              Correct Answer: <strong class="font-serif" dir="auto" style="font-size:1rem;text-decoration:underline;">${correctRevealLabel}</strong>
            </div>
          </div>
          ${winnerBanner}
        </div>
      `;
    }

    const focusAlertHtml = focusWarningMessage
      ? `
        <div id="player-focus-warning" class="fade-in-slide" style="padding:0.8rem 1rem;border-radius:0.55rem;border:1.5px solid #dc2626;background:#fef2f2;color:#991b1b;font-size:0.82rem;font-weight:700;display:flex;align-items:center;gap:0.6rem;">
          <span>🛡</span>
          <span>${escapeHtml(focusWarningMessage)}</span>
        </div>
      `
      : '';

    const instructionText =
      state.status === 'LIVE' && !isAnswered
        ? `<span class="animate-pulse" style="color:var(--crimson);font-weight:700;">Tap your answer now &bull; Fastest correct response wins</span>`
        : state.status === 'LOCKED' && !isRevealed
        ? `<span>Round locked by moderator. Official answer revealing shortly...</span>`
        : '';

    mainBodyHtml = `
      <div class="fade-in-slide" style="width:100%;display:flex;flex-direction:column;gap:1.35rem;">
        <div class="card" style="padding:1.5rem 1.75rem;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1.25rem;">
          <div style="flex:1;min-width:220px;">
            <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;margin-bottom:0.65rem;">
              <span class="academic-chip">Question #${state.currentQuestionIndex + 1}</span>
              <span class="font-label-sm" style="color:var(--ink-muted);">${escapeHtml(currentQuestion?.category || 'General')}</span>
              <span class="font-serif" style="color:var(--crimson);font-weight:700;font-size:12px;">+${currentQuestion?.points || 10} PTS</span>
              ${isShuffled ? '<span style="font-size:10px;font-weight:700;padding:0.15rem 0.45rem;border-radius:0.25rem;background:var(--cream-soft);border:1px solid var(--border);color:var(--ink-muted);">🔀 Shuffled</span>' : ''}
              ${state.focusShieldEnabled !== false && state.status === 'LIVE' ? '<span style="font-size:10px;font-weight:700;padding:0.15rem 0.45rem;border-radius:0.25rem;background:var(--success-bg);border:1px solid rgba(21,128,61,0.28);color:#14532d;">🛡 Focus Monitored</span>' : ''}
            </div>
            <h1 class="font-headline-lg" dir="auto" style="color:var(--ink);">${escapeHtml(currentQuestion?.text)}</h1>
          </div>
          <div id="player-timer-slot">
            ${renderTimerRingHtml(state.remainingSeconds, currentQuestion?.timerSeconds || 30, 92, 7)}
          </div>
        </div>

        ${focusAlertHtml}

        ${bannerHtml}

        ${isRevealed ? renderParticipantRankCardHtml(standing) : ''}

        <div class="options-grid ${gridClass}">
          ${optionsHtml}
        </div>

        <div class="font-label-sm" style="text-align:center;color:var(--ink-muted);padding-top:0.25rem;">
          ${instructionText}
        </div>
      </div>
    `;
  }

  app.innerHTML = `
    <div class="page-shell bg-academic-grid">
      <header class="top-header">
        <div class="brand-group">
          <div class="brand-emblem-box">
            <img src="./assets/emblem.png" alt="AL MURAFAQA Emblem" />
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
              <span class="font-title-lg" style="color:var(--ink);">AL MURAFAQA live quiz</span>
              <span class="academic-chip">LIVE ARENA</span>
            </div>
            <span style="font-size:12px;color:var(--ink-muted);display:block;">Official Real-Time Competition Terminal</span>
          </div>
        </div>

        <div class="header-actions">
          <div style="display:flex;align-items:center;gap:0.6rem;background:#ffffff;border:1px solid var(--border);padding:0.35rem 0.75rem;border-radius:0.375rem;">
            <div style="width:1.5rem;height:1.5rem;border-radius:0.25rem;background:var(--crimson);color:var(--cream);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;">
              ${escapeHtml((activeParticipant?.name || 'C').charAt(0).toUpperCase())}
            </div>
            <div style="line-height:1.2;">
              <div style="font-size:12px;font-weight:700;color:var(--ink);">${escapeHtml(activeParticipant?.name)}</div>
              <div style="font-size:10px;color:var(--ink-muted);">${escapeHtml(activeParticipant?.teamName)}</div>
            </div>
            <span class="font-serif" style="font-weight:700;font-size:13px;color:var(--crimson);padding-left:0.65rem;border-left:1px solid var(--border);">
              ${activeParticipant?.score || 0} PTS
            </span>
          </div>

          <button id="btn-switch-user" class="btn-neutral" style="padding:0.45rem 0.7rem;font-size:11px;" title="Switch Participant Profile">
            ${ICONS.logout}
            <span>Switch</span>
          </button>

          <button id="btn-sound-toggle" class="${state.soundEnabled ? 'btn-outline' : 'btn-soft'}" style="padding:0.45rem;" title="Toggle Sound">
            ${state.soundEnabled ? ICONS.volOn : ICONS.volOff}
          </button>
        </div>
      </header>

      <main class="main-container">
        ${mainBodyHtml}
      </main>

      <footer class="footer-bar" style="flex-wrap:wrap;gap:0.75rem;">
        <div style="display:flex;align-items:center;gap:0.5rem;">
          <span class="status-dot animate-pulse"></span>
          <strong style="color:var(--ink);">${escapeHtml(activeParticipant?.name)}</strong>
          <span>&bull;</span>
          <span class="font-label-sm">${escapeHtml(activeParticipant?.teamName)}</span>
        </div>
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <a href="./scores/" target="_blank" rel="noopener noreferrer" class="btn-outline" style="padding:0.35rem 0.75rem;font-size:11px;">
            <span>Public Scoreboard</span>
          </a>
          <div class="wordmark-pill">
            <img src="./assets/wordmark.png" alt="AL MURAFAQA" style="height:1.85rem;" />
            <span class="font-label-sm" style="color:var(--cream);">LIVE QUIZ</span>
          </div>
        </div>
      </footer>
    </div>
  `;

  document.getElementById('btn-switch-user')?.addEventListener('click', () => {
    isEditingProfile = true;
    lastLayoutSignature = '';
    render(store.getState(), store.getCurrentQuestion());
  });

  document.getElementById('btn-sound-toggle')?.addEventListener('click', () => store.toggleSound());

  document.querySelectorAll('.option-card[data-option-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const optId = btn.getAttribute('data-option-id');
      const currentState = store.getState();
      const participant = getActiveParticipant(currentState);
      const alreadyAnswered = participant
        ? currentState.responses.some((r) => r.participantId === participant.id)
        : false;

      if (currentState.status === 'LIVE' && !alreadyAnswered && participant && optId) {
        store.submitResponse(
          participant.id,
          participant.name,
          participant.teamName,
          optId,
          participant.team,
          participant.chestNo
        );
      }
    });
  });
}

function render(state, currentQuestion) {
  if (currentUser) {
    const joinedAt = currentUser.joinedAt || 0;
    const kickedAt = state.kickedPlayers && state.kickedPlayers[currentUser.id];
    const wasCleared = Boolean(state.clearedAt && joinedAt < state.clearedAt);
    const wasKicked = Boolean(kickedAt && joinedAt < kickedAt);

    if (wasCleared || wasKicked) {
      try {
        localStorage.removeItem(USER_STORAGE_KEY);
      } catch {}
      currentUser = null;
      isEditingProfile = false;
      hasReSyncedProfile = false;
      hasCompletedQuestionInSession = false;
      lastLayoutSignature = '';
    } else if (store.isCloudSynced() && !hasReSyncedProfile) {
      hasReSyncedProfile = true;
      if (!state.participants.some((p) => p.id === currentUser.id)) {
        const res = store.registerParticipant(currentUser);
        if (res && res.ok === false) {
          try {
            localStorage.removeItem(USER_STORAGE_KEY);
          } catch {}
          currentUser = null;
          isEditingProfile = false;
          hasReSyncedProfile = false;
          registrationNotice = 'Room registration is locked by the moderator.';
          lastLayoutSignature = '';
        }
      }
    }
  }

  if (!currentUser || isEditingProfile) {
    lastLayoutSignature = '';
    renderRegistrationView(state);
  } else {
    renderArenaView(state, currentQuestion);
  }
}

function handleFocusLoss() {
  const st = store.getState();
  if (!currentUser || isEditingProfile) return;
  if (st.focusShieldEnabled === false || st.status !== 'LIVE') return;
  const participant = getActiveParticipant(st);
  if (!participant) return;
  if (st.responses.some((r) => r.participantId === participant.id)) return;

  const nowMs = Date.now();
  if (nowMs - lastFocusReportAt < 1500) return;
  lastFocusReportAt = nowMs;

  const q = store.getCurrentQuestion();
  store.reportTabSwitch(participant.id, q?.id || `idx-${st.currentQuestionIndex}`);
  focusWarningMessage =
    'Focus Shield Alert: Leaving the quiz tab while a question is live is reported to the moderator.';
  render(store.getState(), store.getCurrentQuestion());
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) handleFocusLoss();
});
window.addEventListener('blur', handleFocusLoss);

store.subscribe(render);
