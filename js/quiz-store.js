// Shared client-side quiz state manager for AL MURAFAQA live quiz (Vanilla JS)
import { sounds } from './sound.js?v=10';
import {
  pushQuizStateToFirebase,
  subscribeToFirebaseQuizState,
  submitResponseToFirebase,
  registerParticipantInFirebase,
  clearAllParticipantsInFirebase,
  removeParticipantInFirebase,
  reportTabSwitchInFirebase,
  clearTabSwitchFlagInFirebase,
  getServerNow,
  getServerTimeOffsetMs,
  sortResponses,
} from './firebase-sync.js?v=10';

export { getServerNow, getServerTimeOffsetMs };

const STORAGE_KEY = 'symposium_quiz_state_v3';
const BROADCAST_CHANNEL = 'symposium_quiz_channel_v3';

export const SPEED_BONUS_TIERS = [10, 8, 6, 4, 3];

export function getSpeedBonusForRank(correctRank) {
  if (!correctRank || correctRank < 1) return 0;
  return correctRank <= SPEED_BONUS_TIERS.length ? SPEED_BONUS_TIERS[correctRank - 1] : 1;
}

/**
 * Computes points awarded per response (base points + speed bonus for fastest correct responders).
 */
export function computeRoundAwards(question, responses, speedBonusEnabled = true) {
  const sorted = sortResponses(Array.isArray(responses) ? responses : []);
  const correctOpt = question?.correctOptionId;
  const basePoints = typeof question?.points === 'number' && !isNaN(question.points) ? question.points : 10;
  let correctCount = 0;

  return sorted.map((r) => {
    const isCorrect = Boolean(correctOpt && r.selectedOptionId === correctOpt);
    if (!isCorrect) {
      return {
        ...r,
        isCorrect: false,
        correctRank: null,
        basePoints: 0,
        bonusPoints: 0,
        pointsAwarded: 0,
      };
    }

    correctCount += 1;
    const bonusPoints = speedBonusEnabled ? getSpeedBonusForRank(correctCount) : 0;
    return {
      ...r,
      isCorrect: true,
      correctRank: correctCount,
      basePoints,
      bonusPoints,
      pointsAwarded: basePoints + bonusPoints,
    };
  });
}

/**
 * Counts how many participants chose each option for a question (for post-reveal stage breakdown).
 */
export function computeOptionBreakdown(question, responses) {
  const opts = Array.isArray(question?.options) ? question.options : [];
  const respList = Array.isArray(responses) ? responses.filter(Boolean) : [];
  const totalResponses = respList.length;
  const counts = new Map();
  for (const opt of opts) {
    counts.set(opt.id, 0);
  }
  for (const r of respList) {
    if (r.selectedOptionId && counts.has(r.selectedOptionId)) {
      counts.set(r.selectedOptionId, counts.get(r.selectedOptionId) + 1);
    }
  }

  return opts.map((opt) => {
    const count = counts.get(opt.id) || 0;
    const pct = totalResponses > 0 ? Math.round((count / totalResponses) * 100) : 0;
    return {
      id: opt.id,
      text: opt.text,
      count,
      pct,
      isCorrect: Boolean(question?.correctOptionId && opt.id === question.correctOptionId),
    };
  });
}

function hashStringSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically shuffles options for a given participant & question when option shuffling is enabled.
 */
export function getShuffledOptionsForParticipant(question, participantId, shuffleEnabled) {
  const opts = Array.isArray(question?.options) ? question.options : [];
  if (!shuffleEnabled || opts.length < 2) return opts;
  let seed = hashStringSeed(`${participantId || 'anon'}::${question?.id || 'q'}`);
  if (seed === 0) seed = 1;
  const copy = [...opts];
  for (let i = copy.length - 1; i > 0; i--) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const j = (seed >>> 0) % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

const defaultState = {
  questions: [],
  currentQuestionIndex: 0,
  status: 'WAITING',
  questionLaunchedAt: null,
  remainingSeconds: 30,
  responses: [],
  participants: [],
  soundEnabled: true,
  speedBonusEnabled: true,
  roomLocked: false,
  shuffleOptions: false,
  focusShieldEnabled: true,
  finale: null,
  clearedAt: null,
  kickedPlayers: {},
};

const ADMIN_ACTIONS = new Set([
  'BROADCAST_QUESTION',
  'LAUNCH_QUESTION',
  'UNLOCK_ROUND',
  'LOCK_ROUND',
  'REVEAL_ANSWER',
  'PASS_REOPEN_ROUND',
  'NEXT_QUESTION',
  'RESET_ROUND',
  'ADD_QUESTION',
  'UPDATE_QUESTION',
  'DELETE_QUESTION',
  'TOGGLE_SPEED_BONUS',
  'TOGGLE_ROOM_LOCK',
  'TOGGLE_SHUFFLE_OPTIONS',
  'TOGGLE_FOCUS_SHIELD',
  'SHOW_FINALE',
  'REVEAL_ALL_FINALE',
  'HIDE_FINALE',
  'RESET_ALL_SCORES',
  'CLEAR_ALL_PARTICIPANTS',
  'REMOVE_PARTICIPANT',
  'SET_STATUS',
]);

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderTimerRingHtml(remainingSeconds, totalSeconds, size = 92, strokeWidth = 7) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTotal = Math.max(1, totalSeconds || 30);
  const progress = Math.max(0, Math.min(1, remainingSeconds / safeTotal));
  const strokeDashoffset = circumference - progress * circumference;

  const isUrgent = remainingSeconds <= 5 && remainingSeconds > 0;
  const isExpired = remainingSeconds === 0;

  const strokeColor = isExpired
    ? '#7a0014'
    : isUrgent
    ? '#dc2626'
    : remainingSeconds <= 10
    ? '#90001c'
    : '#B40023';

  const fontSize = size < 80 ? '1.1rem' : size < 120 ? '1.45rem' : '1.85rem';
  const pulseClass = isUrgent ? 'animate-pulse' : '';
  const digitColor = isUrgent ? '#B40023' : '#2b1216';

  return `
    <div class="timer-ring" style="width:${size}px;height:${size}px;">
      <svg viewBox="0 0 ${size} ${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" stroke="#ebd5b3" stroke-width="${strokeWidth}" fill="transparent"></circle>
        <circle class="timer-progress" cx="${size / 2}" cy="${size / 2}" r="${radius}" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-dasharray="${circumference}" stroke-dashoffset="${strokeDashoffset}" stroke-linecap="round" fill="transparent"></circle>
      </svg>
      <div class="timer-digits">
        <span class="font-serif ${pulseClass}" style="font-weight:700;font-size:${fontSize};line-height:1;color:${digitColor};">
          ${remainingSeconds}<span style="font-size:11px;color:#5c353b;font-family:var(--font-sans);font-weight:600;margin-left:2px;">s</span>
        </span>
        ${size >= 100 ? '<span style="font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#5c353b;margin-top:2px;">REMAINING</span>' : ''}
      </div>
    </div>
  `;
}

/**
 * Compute competition rank (1, 1, 3...) for a participant so ties share the top rank fairly.
 */
export function computeParticipantStanding(participants, participant) {
  const list = Array.isArray(participants) ? participants.filter(Boolean) : [];
  if (!participant) {
    return { rank: 1, total: list.length, score: 0, tiedCount: 0, topScore: 0 };
  }
  const inList = list.some((p) => p.id === participant.id);
  const roster = inList ? list : [...list, participant];
  const myScore = participant.score || 0;
  let strictlyAhead = 0;
  let sameScore = 0;
  let topScore = 0;

  for (const p of roster) {
    const s = p.score || 0;
    if (s > topScore) topScore = s;
    if (s > myScore) strictlyAhead += 1;
    else if (s === myScore) sameScore += 1;
  }

  return {
    rank: strictlyAhead + 1,
    total: roster.length,
    score: myScore,
    tiedCount: sameScore,
    topScore,
  };
}

const finaleAnchorMap = new Map();

export function computeFinaleStepMs(totalCount) {
  if (totalCount <= 6) return 1800;
  if (totalCount <= 12) return 1200;
  return Math.max(450, Math.floor(12000 / totalCount));
}

export function sortParticipantsForFinale(participants) {
  const list = Array.isArray(participants) ? participants.filter(Boolean) : [];
  const sorted = [...list].sort((a, b) => {
    const scoreDiff = (b.score || 0) - (a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const correctDiff = (b.correctCount || 0) - (a.correctCount || 0);
    if (correctDiff !== 0) return correctDiff;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  return sorted.map((p) => {
    const standing = computeParticipantStanding(sorted, p);
    return {
      participant: p,
      rank: standing.rank,
      tiedCount: standing.tiedCount,
      score: p.score || 0,
      correctCount: p.correctCount || 0,
    };
  });
}

/**
 * Computes progressive reverse-order (last -> 1st) Finale reveal state.
 * Pass { useLocalAnchor: true } in live browsers so client/server clock skew never skips animation.
 */
export function computeFinaleRevealState(
  finale,
  participants,
  nowMs = Date.now(),
  { useLocalAnchor = false } = {}
) {
  const sorted = sortParticipantsForFinale(participants);
  const total = sorted.length;
  if (!finale || !finale.isPublished) {
    finaleAnchorMap.clear();
    return {
      isPublished: false,
      sorted,
      displayRows: [],
      revealedCount: 0,
      total,
      isComplete: false,
      latestRevealedId: null,
      latestRevealedRank: null,
      latestEntry: null,
    };
  }

  if (total === 0) {
    return {
      isPublished: true,
      sorted: [],
      displayRows: [],
      revealedCount: 0,
      total: 0,
      isComplete: true,
      latestRevealedId: null,
      latestRevealedRank: null,
      latestEntry: null,
    };
  }

  const lastToFirst = [...sorted].reverse();
  const stepMs = finale.stepMs || computeFinaleStepMs(total);
  let anchorStart = finale.startedAt || nowMs;
  if (useLocalAnchor) {
    const key = String(finale.startedAt || 'default');
    if (!finaleAnchorMap.has(key)) {
      finaleAnchorMap.set(key, nowMs);
    }
    anchorStart = finaleAnchorMap.get(key);
  }
  const elapsed = Math.max(0, nowMs - anchorStart);
  const revealedCount = finale.revealAll
    ? total
    : Math.min(total, Math.floor(elapsed / stepMs) + 1);

  const revealedSlice = lastToFirst.slice(0, revealedCount);
  const displayRows = [...revealedSlice].reverse();
  const latestEntry = revealedCount > 0 ? lastToFirst[revealedCount - 1] : null;

  return {
    isPublished: true,
    sorted,
    displayRows,
    revealedCount,
    total,
    isComplete: revealedCount >= total,
    latestRevealedId: latestEntry ? latestEntry.participant.id : null,
    latestRevealedRank: latestEntry ? latestEntry.rank : null,
    latestEntry,
  };
}

function buildFinaleCorrectBadgeHtml(entry, safeTotalQ) {
  const isLegacyScoreOnly = entry.correctCount === 0 && entry.score > 0;
  if (isLegacyScoreOnly) {
    return `
      <div class="finale-badge-pill finale-badge-verified">
        <span>★ Score Verified</span>
        <span style="opacity:0.78;font-weight:600;">&bull; Prior round points</span>
      </div>
    `;
  }
  const accuracyPct =
    safeTotalQ > 0 ? Math.min(100, Math.round((entry.correctCount / safeTotalQ) * 100)) : 0;
  return `
    <div class="finale-badge-pill finale-badge-correct">
      <span>✓ ${entry.correctCount}${safeTotalQ > 0 ? ` / ${safeTotalQ}` : ''} Correct</span>
      ${
        safeTotalQ > 0 && entry.correctCount > 0
          ? `<span style="opacity:0.8;font-weight:600;">&bull; ${accuracyPct}%</span>`
          : ''
      }
    </div>
  `;
}

function renderFinaleStepperHtml(finaleView, topHasPoints) {
  if (finaleView.isComplete || finaleView.revealAll || finaleView.total <= 1) return '';
  const reversedSteps = [...finaleView.sorted].reverse();
  const revealedIds = new Set(finaleView.displayRows.map((d) => d.participant.id));
  const currentId = finaleView.latestRevealedId;
  const visibleSteps =
    reversedSteps.length <= 12
      ? reversedSteps
      : reversedSteps.slice(Math.max(0, finaleView.revealedCount - 5), finaleView.revealedCount + 7);

  return `
    <div class="finale-stepper" aria-label="Reverse Reveal Countdown Progress">
      <span class="font-label-sm" style="color:var(--crimson);margin-right:0.25rem;">COUNTDOWN</span>
      ${visibleSteps
        .map((step) => {
          const isCurrent = step.participant.id === currentId;
          const isDone = revealedIds.has(step.participant.id);
          const stateClass = isCurrent ? 'is-current' : isDone ? 'is-done' : '';
          const stepLabel = step.rank === 1 && topHasPoints ? '🏆 #1' : `#${step.rank}`;
          return `<span class="finale-step-pill ${stateClass}">${stepLabel}</span>`;
        })
        .join('<span style="color:var(--ink-muted);opacity:0.45;font-size:11px;">→</span>')}
    </div>
  `;
}

function renderFinalePodiumCardHtml(entry, safeTotalQ, { isSelf, isNewlyRevealed }) {
  const p = entry.participant;
  const rank = Math.min(3, Math.max(1, entry.rank));
  const isFirst = rank === 1;
  const isSecond = rank === 2;
  const medal = isFirst ? '🥇' : isSecond ? '🥈' : '🥉';

  const barBg = isFirst
    ? 'linear-gradient(135deg,#f59e0b 0%,#d97706 100%)'
    : isSecond
    ? '#334155'
    : '#92400e';
  const barColor = isFirst ? '#000000' : '#ffffff';
  const sealBg = isFirst
    ? 'linear-gradient(135deg,#f59e0b 0%,#b45309 100%)'
    : isSecond
    ? 'linear-gradient(135deg,#94a3b8 0%,#475569 100%)'
    : 'linear-gradient(135deg,#f59e0b 0%,#92400e 100%)';

  const titleLabel = isFirst ? '🏆 CHAMPION' : isSecond ? '🥈 2ND PLACE' : '🥉 3RD PLACE';
  const fullBarLabel = entry.tiedCount > 1 ? `${titleLabel} • TIED #${entry.rank}` : titleLabel;
  const animClass = isNewlyRevealed ? (isFirst ? 'finale-champion-enter' : 'finale-row-enter') : '';
  const selfClass = isSelf ? 'finale-podium-self' : '';

  return `
    <div
      class="podium-card rank-${rank} podium-rank-${rank} ${selfClass} ${animClass}"
      data-finale-pid="${escapeHtml(p.id)}"
    >
      <div class="podium-bar ${isFirst ? 'podium-bar-shimmer' : ''}" style="background:${barBg};color:${barColor};">
        ${fullBarLabel}
      </div>

      <div
        class="font-serif"
        style="width:${isFirst ? '3.9rem' : '3.15rem'};height:${isFirst ? '3.9rem' : '3.15rem'};border-radius:9999px;background:${sealBg};color:#ffffff;display:flex;align-items:center;justify-content:center;font-size:${isFirst ? '1.8rem' : '1.45rem'};font-weight:800;box-shadow:0 8px 20px -4px rgba(0,0,0,0.18);margin-top:0.2rem;"
      >
        ${medal}
      </div>

      <div style="width:100%;min-width:0;">
        <div style="display:flex;align-items:center;justify-content:center;gap:0.4rem;flex-wrap:wrap;">
          <h3
            class="font-serif"
            dir="auto"
            style="margin:0;font-size:${isFirst ? '1.3rem' : '1.08rem'};font-weight:800;color:var(--ink);line-height:1.25;word-break:break-word;"
          >
            ${escapeHtml(p.name)}
          </h3>
          ${
            isSelf
              ? `<span style="font-size:10px;font-weight:800;padding:0.12rem 0.45rem;border-radius:9999px;background:var(--crimson);color:#ffffff;">YOU</span>`
              : ''
          }
        </div>
        <div
          dir="auto"
          style="font-size:12px;color:var(--ink-muted);margin-top:0.25rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"
        >
          ${escapeHtml(p.teamName)}
        </div>
      </div>

      <div style="padding:0.25rem 0;">
        <div
          class="font-serif"
          style="font-size:${isFirst ? '2.45rem' : '1.9rem'};font-weight:800;color:var(--crimson);line-height:1;"
        >
          ${entry.score}
        </div>
        <div class="font-label-sm" style="color:var(--ink-muted);margin-top:0.25rem;">POINTS</div>
      </div>

      ${buildFinaleCorrectBadgeHtml(entry, safeTotalQ)}
    </div>
  `;
}

function renderFinaleTableRowHtml(entry, safeTotalQ, topScoreVal, { isSelf, isNewlyRevealed }) {
  const p = entry.participant;
  const animClass = isNewlyRevealed ? 'finale-row-enter' : '';
  const selfClass = isSelf ? 'finale-is-self' : '';
  const pct = topScoreVal > 0 ? Math.max(4, Math.round((entry.score / topScoreVal) * 100)) : 0;

  return `
    <div class="finale-table-row ${selfClass} ${animClass}" data-finale-pid="${escapeHtml(p.id)}">
      <div
        class="font-serif"
        style="width:2.55rem;height:2.55rem;border-radius:0.5rem;background:var(--cream);color:var(--crimson);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:0.95rem;"
      >
        #${entry.rank}
      </div>

      <div style="min-width:0;">
        <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
          <span class="font-serif" dir="auto" style="font-size:1.02rem;font-weight:800;color:var(--ink);">
            ${escapeHtml(p.name)}
          </span>
          ${
            entry.tiedCount > 1
              ? `<span style="font-size:10px;font-weight:700;padding:0.12rem 0.45rem;border-radius:9999px;background:var(--cream-chip);color:var(--crimson);border:1px solid #ebd0a2;">TIED #${entry.rank}</span>`
              : ''
          }
          ${
            isSelf
              ? `<span style="font-size:10px;font-weight:800;padding:0.12rem 0.45rem;border-radius:9999px;background:var(--crimson);color:#ffffff;">YOU</span>`
              : ''
          }
        </div>
        <div dir="auto" style="font-size:11px;color:var(--ink-muted);margin-top:2px;">
          ${escapeHtml(p.teamName)}
        </div>
      </div>

      <div class="finale-table-bar-cell">
        <div class="score-bar-track">
          <div class="score-bar-fill" style="width:${pct}%;"></div>
        </div>
      </div>

      <div class="finale-table-badge-cell">
        ${buildFinaleCorrectBadgeHtml(entry, safeTotalQ)}
      </div>

      <div style="text-align:right;white-space:nowrap;">
        <div class="font-serif" style="font-size:1.35rem;font-weight:800;color:var(--crimson);line-height:1;">
          ${entry.score}
        </div>
        <div class="font-label-sm" style="font-size:9px;color:var(--ink-muted);margin-top:2px;">POINTS</div>
      </div>
    </div>
  `;
}

export function renderFinaleResultsListHtml(
  finaleView,
  totalQuestions,
  { highlightParticipantId = null, latestAnimateId = null } = {}
) {
  if (!finaleView.isPublished) return '';
  if (finaleView.total === 0) {
    return `
      <div class="card" style="padding:2rem;text-align:center;color:var(--ink-muted);">
        No contestants registered in this session yet.
      </div>
    `;
  }

  const safeTotalQ = Math.max(0, Number(totalQuestions) || 0);
  const topScoreVal = finaleView.sorted[0]?.score || 0;
  const topHasPoints = topScoreVal > 0;
  const spotlightEntry = finaleView.latestEntry;

  // Show the live spotlight announcement card & countdown stepper ONLY while announcing countdown;
  // once Champion (#1) is complete, let the Gold Podium #1 stand cleanly without duplication.
  let spotlightHtml = '';
  if (spotlightEntry && !finaleView.revealAll && !finaleView.isComplete) {
    const sp = spotlightEntry.participant;
    const spAnim = latestAnimateId === sp.id ? 'finale-spotlight-animate' : '';
    const spCorrectHtml =
      spotlightEntry.correctCount === 0 && spotlightEntry.score > 0
        ? `Prior rounds &bull; ${spotlightEntry.score} PTS`
        : `${spotlightEntry.correctCount}${safeTotalQ > 0 ? ` / ${safeTotalQ}` : ''} Correct &bull; ${spotlightEntry.score} PTS`;
    spotlightHtml = `
      <div id="finale-spotlight-banner" class="finale-spotlight-card ${spAnim}" style="margin-bottom:0.85rem;">
        <div style="display:flex;align-items:center;gap:0.85rem;min-width:0;">
          <div style="width:3rem;height:3rem;border-radius:0.65rem;background:rgba(251,191,36,0.22);border:1px solid #fbbf24;display:flex;align-items:center;justify-content:center;font-size:1.5rem;flex-shrink:0;">
            📣
          </div>
          <div style="min-width:0;">
            <span style="font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#fde68a;display:block;">
              ANNOUNCING RANK #${spotlightEntry.rank} OF ${finaleView.total}
            </span>
            <div class="font-serif" dir="auto" style="font-size:1.25rem;font-weight:800;color:#ffffff;line-height:1.25;">
              ${escapeHtml(sp.name)}
            </div>
            <div dir="auto" style="font-size:11px;color:var(--cream);opacity:0.9;">
              ${escapeHtml(sp.teamName)}
            </div>
          </div>
        </div>
        <div style="padding:0.45rem 0.85rem;border-radius:0.5rem;background:rgba(255,255,255,0.14);border:1px solid rgba(252,240,214,0.35);font-size:12px;font-weight:800;color:#fde68a;">
          ${spCorrectHtml}
        </div>
      </div>
    `;
  }

  const stepperHtml = renderFinaleStepperHtml(finaleView, topHasPoints);
  const podiumEntries = topHasPoints
    ? finaleView.displayRows.filter((entry) => entry.rank >= 1 && entry.rank <= 3)
    : [];
  const tableEntries = topHasPoints
    ? finaleView.displayRows.filter((entry) => entry.rank > 3)
    : finaleView.displayRows;

  const distinctPodiumRanks = new Set(podiumEntries.map((e) => e.rank));
  const useStageColumns =
    podiumEntries.length > 0 &&
    podiumEntries.length <= 3 &&
    distinctPodiumRanks.size === podiumEntries.length;

  const podiumHtml =
    podiumEntries.length > 0
      ? `
        <div style="margin-bottom:${tableEntries.length > 0 ? '1.5rem' : '0'};">
          <div class="finale-section-label">
            <span class="font-label-sm" style="color:var(--crimson);font-weight:800;">
              🏆 CHAMPIONS PODIUM
            </span>
            <span class="font-label-sm" style="color:var(--ink-muted);">
              TOP ${podiumEntries.length} ${finaleView.isComplete ? 'FINALISTS' : 'REVEALED'}
            </span>
          </div>
          <div class="podium-grid ${useStageColumns ? 'podium-placed' : ''}">
            ${podiumEntries
              .map((entry) =>
                renderFinalePodiumCardHtml(entry, safeTotalQ, {
                  isSelf: Boolean(highlightParticipantId && entry.participant.id === highlightParticipantId),
                  isNewlyRevealed: Boolean(latestAnimateId && entry.participant.id === latestAnimateId),
                })
              )
              .join('')}
          </div>
        </div>
      `
      : '';

  const tableHtml =
    tableEntries.length > 0
      ? `
        <div>
          ${
            podiumEntries.length > 0
              ? `
                <div class="finale-section-label">
                  <span class="font-label-sm" style="color:var(--ink);font-weight:800;">
                    FINAL STANDINGS (#4 & ABOVE)
                  </span>
                  <span class="font-label-sm" style="color:var(--ink-muted);">
                    ${tableEntries.length} CONTESTANT${tableEntries.length === 1 ? '' : 'S'}
                  </span>
                </div>
              `
              : ''
          }
          <div class="standings-table-card">
            ${tableEntries
              .map((entry) =>
                renderFinaleTableRowHtml(entry, safeTotalQ, topScoreVal, {
                  isSelf: Boolean(highlightParticipantId && entry.participant.id === highlightParticipantId),
                  isNewlyRevealed: Boolean(latestAnimateId && entry.participant.id === latestAnimateId),
                })
              )
              .join('')}
          </div>
        </div>
      `
      : '';

  return `
    ${spotlightHtml}
    ${stepperHtml}
    <div class="finale-stage-list">
      ${podiumHtml}
      ${tableHtml}
    </div>
  `;
}

function deduplicateQuestions(questions) {
  if (!Array.isArray(questions)) return [];
  const map = new Map();
  questions.forEach((q) => {
    if (q && q.id) map.set(q.id, q);
  });
  return Array.from(map.values());
}

function loadInitialState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      const rawQ = Array.isArray(parsed.questions) ? parsed.questions : [];
      return {
        ...defaultState,
        ...parsed,
        questions: deduplicateQuestions(rawQ),
        participants: Array.isArray(parsed.participants) ? parsed.participants : [],
        responses: Array.isArray(parsed.responses) ? sortResponses(parsed.responses) : [],
      };
    }
  } catch (e) {
    console.warn('Failed to parse stored quiz state:', e);
  }
  return { ...defaultState };
}

function reduceQuizAction(prev, action) {
  switch (action.type) {
    case 'BROADCAST_QUESTION': {
      const idx = Math.max(0, Math.min(action.payload.questionIndex, prev.questions.length - 1));
      const q = prev.questions[idx];
      return {
        ...prev,
        currentQuestionIndex: idx,
        status: 'WAITING',
        questionLaunchedAt: null,
        remainingSeconds: q?.timerSeconds || 30,
        responses: [],
        finale: null,
      };
    }

    case 'LAUNCH_QUESTION': {
      if (prev.questions.length === 0) return prev;
      const idx = Math.max(0, Math.min(action.payload.questionIndex, prev.questions.length - 1));
      const q = prev.questions[idx];
      return {
        ...prev,
        currentQuestionIndex: idx,
        status: 'LIVE',
        questionLaunchedAt: action.payload.timestamp,
        remainingSeconds: q?.timerSeconds || 30,
        responses: [],
        finale: null,
      };
    }

    case 'UNLOCK_ROUND':
      return {
        ...prev,
        status: 'LIVE',
        questionLaunchedAt: action.payload.timestamp,
        remainingSeconds: action.payload.duration,
        responses: prev.status === 'REVEALED' ? [] : prev.responses,
        finale: null,
      };

    case 'LOCK_ROUND':
      return { ...prev, status: 'LOCKED' };

    case 'REVEAL_ANSWER': {
      if (prev.status === 'REVEALED') return prev;
      const currentQ = prev.questions[prev.currentQuestionIndex];
      const qKey = currentQ?.id || `idx-${prev.currentQuestionIndex}`;
      const useSpeedBonus = prev.speedBonusEnabled !== false;
      const updatedResponses = computeRoundAwards(currentQ, prev.responses, useSpeedBonus);
      const respByParticipant = new Map(updatedResponses.map((r) => [r.participantId, r]));
      const updatedParticipants = prev.participants.map((p) => {
        const resp = respByParticipant.get(p.id);
        const earned = resp?.pointsAwarded || 0;
        const nextCorrectQuestions = { ...(p.correctQuestions || {}) };
        if (resp) {
          if (resp.isCorrect) nextCorrectQuestions[qKey] = true;
          else delete nextCorrectQuestions[qKey];
        }
        return {
          ...p,
          score: (p.score || 0) + earned,
          correctQuestions: nextCorrectQuestions,
          correctCount: Object.keys(nextCorrectQuestions).length,
        };
      });
      return {
        ...prev,
        status: 'REVEALED',
        responses: updatedResponses,
        participants: updatedParticipants,
      };
    }

    case 'PASS_REOPEN_ROUND':
      return {
        ...prev,
        status: 'LIVE',
        questionLaunchedAt: action.payload?.timestamp || getServerNow(),
        remainingSeconds: prev.remainingSeconds > 0 ? prev.remainingSeconds : 15,
      };

    case 'NEXT_QUESTION': {
      const nextIdx = Math.max(0, Math.min(prev.currentQuestionIndex + 1, prev.questions.length - 1));
      const nextQ = prev.questions[nextIdx];
      return {
        ...prev,
        currentQuestionIndex: nextIdx,
        status: 'WAITING',
        questionLaunchedAt: null,
        remainingSeconds: nextQ?.timerSeconds || 30,
        responses: [],
        finale: null,
      };
    }

    case 'RESET_ROUND': {
      const q = prev.questions[prev.currentQuestionIndex];
      return {
        ...prev,
        status: 'WAITING',
        questionLaunchedAt: null,
        remainingSeconds: q?.timerSeconds || 30,
        responses: [],
      };
    }

    case 'SUBMIT_RESPONSE': {
      const exists = prev.responses.some((r) => r.participantId === action.payload.participantId);
      if (exists) return prev;
      return {
        ...prev,
        responses: sortResponses([...prev.responses, action.payload]),
      };
    }

    case 'ADD_QUESTION': {
      const exists = prev.questions.some((q) => q.id === action.payload.id);
      const updatedList = exists
        ? prev.questions.map((q) => (q.id === action.payload.id ? action.payload : q))
        : [...prev.questions, action.payload];
      return {
        ...prev,
        questions: deduplicateQuestions(updatedList),
      };
    }

    case 'UPDATE_QUESTION': {
      const updated = prev.questions.map((q) => (q.id === action.payload.id ? action.payload : q));
      const currentQ = updated[prev.currentQuestionIndex];
      return {
        ...prev,
        questions: deduplicateQuestions(updated),
        remainingSeconds: prev.status === 'WAITING' ? (currentQ?.timerSeconds || 30) : prev.remainingSeconds,
      };
    }

    case 'DELETE_QUESTION': {
      const filtered = prev.questions.filter((q) => q.id !== action.payload.id);
      const newIdx = Math.min(prev.currentQuestionIndex, Math.max(0, filtered.length - 1));
      return {
        ...prev,
        questions: filtered,
        currentQuestionIndex: newIdx,
      };
    }

    case 'TOGGLE_SOUND':
      return { ...prev, soundEnabled: !prev.soundEnabled };

    case 'TOGGLE_SPEED_BONUS':
      return { ...prev, speedBonusEnabled: !(prev.speedBonusEnabled ?? true) };

    case 'TOGGLE_ROOM_LOCK':
      return { ...prev, roomLocked: !prev.roomLocked };

    case 'TOGGLE_SHUFFLE_OPTIONS':
      return { ...prev, shuffleOptions: !prev.shuffleOptions };

    case 'TOGGLE_FOCUS_SHIELD':
      return { ...prev, focusShieldEnabled: !(prev.focusShieldEnabled ?? true) };

    case 'SHOW_FINALE':
      return {
        ...prev,
        finale: {
          isPublished: true,
          startedAt: action.payload?.startedAt || Date.now(),
          stepMs: action.payload?.stepMs || computeFinaleStepMs(prev.participants.length),
          revealAll: false,
        },
      };

    case 'REVEAL_ALL_FINALE':
      return {
        ...prev,
        finale: prev.finale
          ? { ...prev.finale, isPublished: true, revealAll: true }
          : {
              isPublished: true,
              startedAt: Date.now(),
              stepMs: computeFinaleStepMs(prev.participants.length),
              revealAll: true,
            },
      };

    case 'HIDE_FINALE':
      return {
        ...prev,
        finale: null,
      };

    case 'RESET_ALL_SCORES': {
      const resetP = prev.participants.map((p) => ({
        ...p,
        score: 0,
        correctCount: 0,
        correctQuestions: {},
        tabSwitchCount: 0,
        lastTabSwitchAt: null,
        tabSwitchQ: null,
      }));
      return {
        ...prev,
        participants: resetP,
        responses: [],
        status: 'WAITING',
        finale: null,
      };
    }

    case 'REPORT_TAB_SWITCH': {
      const { participantId, tabSwitchCount, lastTabSwitchAt, tabSwitchQ } = action.payload || {};
      if (!participantId) return prev;
      return {
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === participantId
            ? {
                ...p,
                tabSwitchCount: Math.max(p.tabSwitchCount || 0, Number(tabSwitchCount) || 0),
                lastTabSwitchAt: lastTabSwitchAt || p.lastTabSwitchAt || null,
                tabSwitchQ: tabSwitchQ || p.tabSwitchQ || null,
              }
            : p
        ),
      };
    }

    case 'CLEAR_TAB_FLAG': {
      const pid = action.payload?.id;
      if (!pid) return prev;
      return {
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === pid ? { ...p, tabSwitchCount: 0, lastTabSwitchAt: null, tabSwitchQ: null } : p
        ),
      };
    }

    case 'CLEAR_ALL_PARTICIPANTS':
      return {
        ...prev,
        participants: [],
        responses: [],
        status: 'WAITING',
        questionLaunchedAt: null,
        finale: null,
        clearedAt: action.payload?.clearedAt || getServerNow(),
        kickedPlayers: {},
      };

    case 'REMOVE_PARTICIPANT':
      return {
        ...prev,
        participants: prev.participants.filter((p) => p.id !== action.payload.id),
        responses: prev.responses.filter((r) => r.participantId !== action.payload.id),
        kickedPlayers: {
          ...(prev.kickedPlayers || {}),
          [action.payload.id]: action.payload?.kickedAt || getServerNow(),
        },
      };

    case 'REGISTER_PARTICIPANT': {
      const exists = prev.participants.some((p) => p.id === action.payload.id);
      if (!exists && prev.roomLocked) {
        return prev;
      }
      if (exists) {
        return {
          ...prev,
          participants: prev.participants.map((p) =>
            p.id === action.payload.id
              ? {
                  ...p,
                  name: action.payload.name,
                  team: action.payload.team,
                  chestNo: action.payload.chestNo,
                  teamName: action.payload.teamName,
                }
              : p
          ),
        };
      }
      return {
        ...prev,
        participants: [...prev.participants, action.payload],
      };
    }

    default:
      return prev;
  }
}

function playSoundForAction(action) {
  switch (action.type) {
    case 'BROADCAST_QUESTION':
    case 'NEXT_QUESTION':
    case 'RESET_ROUND':
      sounds.playClick();
      break;
    case 'UNLOCK_ROUND':
    case 'LAUNCH_QUESTION':
    case 'PASS_REOPEN_ROUND':
      sounds.playUnlock();
      break;
    case 'LOCK_ROUND':
      sounds.playPenalty();
      break;
    case 'REVEAL_ANSWER':
    case 'SHOW_FINALE':
    case 'REVEAL_ALL_FINALE':
      sounds.playAward();
      break;
    default:
      break;
  }
}

export function createQuizStore({ isAdmin = false } = {}) {
  let state = loadInitialState();
  sounds.enabled = state.soundEnabled;

  const listeners = new Set();
  let timerInterval = null;
  let channel = null;

  function notify() {
    sounds.enabled = state.soundEnabled;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {}
    listeners.forEach((fn) => {
      try {
        fn(state, getCurrentQuestion());
      } catch (e) {
        console.error('Subscriber error:', e);
      }
    });
  }

  function getCurrentQuestion() {
    return state.questions[state.currentQuestionIndex] || state.questions[0] || null;
  }

  function syncTimer() {
    if (state.status === 'LIVE') {
      if (!timerInterval) {
        timerInterval = setInterval(() => {
          if (state.status !== 'LIVE') {
            clearInterval(timerInterval);
            timerInterval = null;
            return;
          }
          if (state.remainingSeconds <= 1) {
            sounds.playAward();
            state = reduceQuizAction(
              { ...state, remainingSeconds: 0 },
              { type: 'REVEAL_ANSWER' }
            );
            clearInterval(timerInterval);
            timerInterval = null;
            notify();
            if (isAdmin) {
              pushQuizStateToFirebase(state, { syncScores: true });
            }
            return;
          }
          if (state.remainingSeconds <= 4) {
            sounds.playTick();
          }
          state = {
            ...state,
            remainingSeconds: state.remainingSeconds - 1,
          };
          notify();
        }, 1000);
      }
    } else if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  let cloudSynced = false;

  function applyAction(action) {
    const wasRevealed = state.status === 'REVEALED';
    playSoundForAction(action);
    state = reduceQuizAction(state, action);
    syncTimer();
    notify();

    if (
      isAdmin &&
      ADMIN_ACTIONS.has(action.type) &&
      action.type !== 'CLEAR_ALL_PARTICIPANTS' &&
      action.type !== 'REMOVE_PARTICIPANT'
    ) {
      pushQuizStateToFirebase(state, {
        syncScores: action.type === 'REVEAL_ANSWER' || action.type === 'RESET_ALL_SCORES',
        resetFlags: action.type === 'RESET_ALL_SCORES',
        resetRound:
          action.type === 'BROADCAST_QUESTION' ||
          action.type === 'LAUNCH_QUESTION' ||
          (action.type === 'UNLOCK_ROUND' && wasRevealed) ||
          action.type === 'NEXT_QUESTION' ||
          action.type === 'RESET_ROUND' ||
          action.type === 'RESET_ALL_SCORES',
        clearParticipants: false,
      });
    }
  }

  function dispatch(action) {
    applyAction(action);
    if (channel) {
      try {
        channel.postMessage(action);
      } catch {}
    }
  }

  // BroadcastChannel setup
  try {
    channel = new BroadcastChannel(BROADCAST_CHANNEL);
    channel.onmessage = (event) => {
      if (event.data) {
        applyAction(event.data);
      }
    };
  } catch (e) {
    console.warn('BroadcastChannel error:', e);
  }

  // Firebase live subscription
  subscribeToFirebaseQuizState((cloudState) => {
    cloudSynced = true;
    if (cloudState && typeof cloudState === 'object') {
      const isSameLiveRound =
        state.status === 'LIVE' &&
        cloudState.status === 'LIVE' &&
        cloudState.questionLaunchedAt === state.questionLaunchedAt;
      const justRevealed = state.status !== 'REVEALED' && cloudState.status === 'REVEALED';

      state = {
        ...state,
        ...cloudState,
        remainingSeconds: isSameLiveRound
          ? state.remainingSeconds
          : cloudState.remainingSeconds !== undefined
          ? cloudState.remainingSeconds
          : state.remainingSeconds,
        questions: Array.isArray(cloudState.questions)
          ? deduplicateQuestions(cloudState.questions)
          : state.questions,
        responses: cloudState.responses !== undefined ? sortResponses(cloudState.responses) : state.responses,
        participants: cloudState.participants !== undefined ? cloudState.participants : state.participants,
        clearedAt: cloudState.clearedAt !== undefined ? cloudState.clearedAt : state.clearedAt,
        finale: cloudState.finale !== undefined ? cloudState.finale : state.finale,
        speedBonusEnabled:
          cloudState.speedBonusEnabled !== undefined ? cloudState.speedBonusEnabled : state.speedBonusEnabled,
        roomLocked:
          cloudState.roomLocked !== undefined ? Boolean(cloudState.roomLocked) : state.roomLocked,
        shuffleOptions:
          cloudState.shuffleOptions !== undefined ? Boolean(cloudState.shuffleOptions) : state.shuffleOptions,
        focusShieldEnabled:
          cloudState.focusShieldEnabled !== undefined ? Boolean(cloudState.focusShieldEnabled) : state.focusShieldEnabled,
        kickedPlayers: cloudState.kickedPlayers !== undefined ? cloudState.kickedPlayers : state.kickedPlayers,
      };

      if (justRevealed) {
        sounds.playAward();
      }
      syncTimer();
      notify();
    } else {
      notify();
    }
  });

  syncTimer();

  return {
    getState: () => state,
    getCurrentQuestion,
    isCloudSynced: () => cloudSynced,
    subscribe(fn) {
      listeners.add(fn);
      fn(state, getCurrentQuestion());
      return () => listeners.delete(fn);
    },
    broadcastQuestion(questionIndex) {
      dispatch({ type: 'BROADCAST_QUESTION', payload: { questionIndex } });
    },
    launchQuestion(questionIndex) {
      dispatch({
        type: 'LAUNCH_QUESTION',
        payload: { questionIndex, timestamp: getServerNow() },
      });
    },
    launchNextQuestion() {
      const nextIdx = Math.max(0, Math.min(state.currentQuestionIndex + 1, state.questions.length - 1));
      dispatch({
        type: 'LAUNCH_QUESTION',
        payload: { questionIndex: nextIdx, timestamp: getServerNow() },
      });
    },
    unlockRound() {
      const q = getCurrentQuestion();
      const duration = q?.timerSeconds || 30;
      dispatch({
        type: 'UNLOCK_ROUND',
        payload: { timestamp: getServerNow(), duration },
      });
    },
    lockRound() {
      dispatch({ type: 'LOCK_ROUND' });
    },
    revealAnswer() {
      dispatch({ type: 'REVEAL_ANSWER' });
    },
    passAndReopenRound() {
      dispatch({ type: 'PASS_REOPEN_ROUND', payload: { timestamp: getServerNow() } });
    },
    nextQuestion() {
      dispatch({ type: 'NEXT_QUESTION' });
    },
    resetRound() {
      dispatch({ type: 'RESET_ROUND' });
    },
    submitResponse(participantId, participantName, teamName, optionId, team, chestNo) {
      if (state.status !== 'LIVE') return;
      if (state.responses.some((r) => r.participantId === participantId)) return;

      const currentQ = getCurrentQuestion();
      const isCorrectChoice = Boolean(currentQ && optionId === currentQ.correctOptionId);
      if (isCorrectChoice) {
        sounds.playClick();
      } else {
        sounds.playPenalty();
      }

      const submittedAt = getServerNow();
      const launched = state.questionLaunchedAt || submittedAt;
      const deltaMs = Math.max(0, submittedAt - launched);
      const responsePayload = {
        participantId,
        participantName,
        teamName,
        team,
        chestNo,
        selectedOptionId: optionId,
        isCorrect: isCorrectChoice,
        submittedAt,
        deltaMs,
      };
      dispatch({ type: 'SUBMIT_RESPONSE', payload: responsePayload });
      submitResponseToFirebase(responsePayload);
    },
    addQuestion(q) {
      dispatch({ type: 'ADD_QUESTION', payload: q });
    },
    updateQuestion(q) {
      dispatch({ type: 'UPDATE_QUESTION', payload: q });
    },
    deleteQuestion(id) {
      dispatch({ type: 'DELETE_QUESTION', payload: { id } });
    },
    toggleSound() {
      dispatch({ type: 'TOGGLE_SOUND' });
    },
    toggleSpeedBonus() {
      dispatch({ type: 'TOGGLE_SPEED_BONUS' });
    },
    toggleRoomLock() {
      dispatch({ type: 'TOGGLE_ROOM_LOCK' });
    },
    toggleShuffleOptions() {
      dispatch({ type: 'TOGGLE_SHUFFLE_OPTIONS' });
    },
    toggleFocusShield() {
      dispatch({ type: 'TOGGLE_FOCUS_SHIELD' });
    },
    reportTabSwitch(participantId, questionId) {
      if (state.focusShieldEnabled === false || state.status !== 'LIVE' || !participantId) return;
      const existing = state.participants.find((p) => p.id === participantId);
      const nextCount = (existing?.tabSwitchCount || 0) + 1;
      const now = getServerNow();
      dispatch({
        type: 'REPORT_TAB_SWITCH',
        payload: {
          participantId,
          tabSwitchCount: nextCount,
          lastTabSwitchAt: now,
          tabSwitchQ: questionId || null,
        },
      });
      reportTabSwitchInFirebase(participantId, {
        tabSwitchCount: nextCount,
        lastTabSwitchAt: now,
        tabSwitchQ: questionId || null,
      });
    },
    clearTabSwitchFlag(participantId) {
      if (!participantId) return;
      dispatch({ type: 'CLEAR_TAB_FLAG', payload: { id: participantId } });
      clearTabSwitchFlagInFirebase(participantId);
    },
    showFinaleToPublic() {
      dispatch({
        type: 'SHOW_FINALE',
        payload: {
          startedAt: Date.now(),
          stepMs: computeFinaleStepMs(state.participants.length),
        },
      });
    },
    revealAllFinale() {
      dispatch({ type: 'REVEAL_ALL_FINALE' });
    },
    hideFinale() {
      dispatch({ type: 'HIDE_FINALE' });
    },
    resetAllScores() {
      dispatch({ type: 'RESET_ALL_SCORES' });
    },
    clearAllParticipants() {
      const maxJoinedAt = state.participants.reduce((max, p) => Math.max(max, p?.joinedAt || 0), 0);
      const clearedAt = Math.max(getServerNow(), (state.clearedAt || 0) + 1, maxJoinedAt + 1);
      dispatch({ type: 'CLEAR_ALL_PARTICIPANTS', payload: { clearedAt } });
      clearAllParticipantsInFirebase(clearedAt);
    },
    removeParticipant(participantId) {
      const target = state.participants.find((p) => p.id === participantId);
      const kickedAt = Math.max(
        getServerNow(),
        (state.kickedPlayers?.[participantId] || 0) + 1,
        (target?.joinedAt || 0) + 1
      );
      dispatch({ type: 'REMOVE_PARTICIPANT', payload: { id: participantId, kickedAt } });
      removeParticipantInFirebase(participantId, kickedAt);
    },
    registerParticipant(participant) {
      const alreadyExists = state.participants.some((p) => p.id === participant.id);
      if (state.roomLocked && !alreadyExists) {
        return { ok: false, reason: 'room_locked' };
      }
      dispatch({ type: 'REGISTER_PARTICIPANT', payload: participant });
      registerParticipantInFirebase(participant);
      return { ok: true };
    },
  };
}
