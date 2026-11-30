// Shared client-side quiz state manager for AL MURAFAQA live quiz (Vanilla JS)
import { sounds } from './sound.js?v=8';
import {
  pushQuizStateToFirebase,
  subscribeToFirebaseQuizState,
  submitResponseToFirebase,
  registerParticipantInFirebase,
  clearAllParticipantsInFirebase,
  removeParticipantInFirebase,
  sortResponses,
} from './firebase-sync.js?v=8';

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
  const spotlightEntry = finaleView.latestEntry;
  const topHasPoints = (finaleView.sorted[0]?.score || 0) > 0;
  let spotlightHtml = '';
  if (spotlightEntry && !finaleView.revealAll) {
    const sp = spotlightEntry.participant;
    const isChamp = spotlightEntry.rank === 1 && topHasPoints;
    const spAnim = latestAnimateId === sp.id ? 'finale-spotlight-animate' : '';
    const spCorrectHtml =
      spotlightEntry.correctCount === 0 && spotlightEntry.score > 0
        ? `Prior rounds &bull; ${spotlightEntry.score} PTS`
        : `${spotlightEntry.correctCount}${safeTotalQ > 0 ? ` / ${safeTotalQ}` : ''} Correct &bull; ${spotlightEntry.score} PTS`;
    spotlightHtml = `
      <div id="finale-spotlight-banner" class="finale-spotlight-card ${spAnim}" style="margin-bottom:0.85rem;">
        <div style="display:flex;align-items:center;gap:0.85rem;min-width:0;">
          <div style="width:3rem;height:3rem;border-radius:0.6rem;background:rgba(251,191,36,0.22);border:1px solid #fbbf24;display:flex;align-items:center;justify-content:center;font-size:1.5rem;flex-shrink:0;">
            ${isChamp ? '🏆' : '📣'}
          </div>
          <div style="min-width:0;">
            <span style="font-size:10px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#fde68a;display:block;">
              ${isChamp ? 'CHAMPION CROWNED!' : `ANNOUNCING RANK #${spotlightEntry.rank} OF ${finaleView.total}`}
            </span>
            <div class="font-serif" style="font-size:1.25rem;font-weight:800;color:#ffffff;line-height:1.25;">
              ${escapeHtml(sp.name)}
            </div>
            <div style="font-size:11px;color:var(--cream);opacity:0.9;">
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

  return `
    ${spotlightHtml}
    <div class="finale-stage-list">
      ${finaleView.displayRows
        .map((entry) => {
          const p = entry.participant;
          const isFirst = entry.rank === 1 && topHasPoints;
          const isSecond = entry.rank === 2 && topHasPoints;
          const isThird = entry.rank === 3 && topHasPoints;
          const isSelf = highlightParticipantId && p.id === highlightParticipantId;
          const isNewlyRevealed = latestAnimateId && p.id === latestAnimateId;

          const rankClass = isFirst
            ? 'finale-rank-1'
            : isSecond
            ? 'finale-rank-2'
            : isThird
            ? 'finale-rank-3'
            : '';
          const selfClass = isSelf ? 'finale-is-self' : '';
          const animClass = isNewlyRevealed
            ? isFirst
              ? 'finale-champion-enter'
              : 'finale-row-enter'
            : '';

          const medalLabel = isFirst
            ? '🥇'
            : isSecond
            ? '🥈'
            : isThird
            ? '🥉'
            : `#${entry.rank}`;
          const badgeBg = isFirst
            ? 'linear-gradient(135deg,#f59e0b,#d97706)'
            : isSecond
            ? '#334155'
            : isThird
            ? '#92400e'
            : 'var(--cream)';
          const badgeColor = isFirst ? '#000000' : isSecond || isThird ? '#ffffff' : 'var(--crimson)';
          const accuracyPct =
            safeTotalQ > 0 ? Math.min(100, Math.round((entry.correctCount / safeTotalQ) * 100)) : 0;
          const isLegacyScoreOnly = entry.correctCount === 0 && entry.score > 0;
          const correctBadgeHtml = isLegacyScoreOnly
            ? `
                <div style="padding:0.35rem 0.7rem;border-radius:0.45rem;background:var(--cream-soft);border:1px solid var(--border);color:var(--ink-muted);text-align:center;">
                  <div style="font-size:11px;font-weight:700;">★ Score Verified</div>
                  <div style="font-size:10px;opacity:0.85;">Prior round points</div>
                </div>
              `
            : `
                <div style="padding:0.35rem 0.7rem;border-radius:0.45rem;background:var(--success-bg);border:1px solid rgba(21,128,61,0.3);color:#14532d;text-align:center;">
                  <div style="font-size:12px;font-weight:800;">
                    ✓ ${entry.correctCount}${safeTotalQ > 0 ? ` / ${safeTotalQ}` : ''} Correct
                  </div>
                  ${
                    safeTotalQ > 0
                      ? `<div style="font-size:10px;opacity:0.85;">${accuracyPct}% accuracy</div>`
                      : ''
                  }
                </div>
              `;

          return `
            <div class="finale-row ${rankClass} ${selfClass} ${animClass}" data-finale-pid="${escapeHtml(p.id)}">
              <div style="display:flex;align-items:center;gap:0.85rem;min-width:0;flex:1;">
                <div class="font-serif" style="width:2.75rem;height:2.75rem;border-radius:0.5rem;background:${badgeBg};color:${badgeColor};border:1px solid ${isFirst ? '#f59e0b' : 'var(--border)'};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${isFirst || isSecond || isThird ? '1.35rem' : '1rem'};flex-shrink:0;">
                  ${medalLabel}
                </div>
                <div style="min-width:0;">
                  <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
                    <span class="font-serif" style="font-size:${isFirst ? '1.2rem' : '1.02rem'};font-weight:800;color:var(--ink);">
                      ${escapeHtml(p.name)}
                    </span>
                    ${
                      isFirst
                        ? `<span style="font-size:10px;font-weight:800;padding:0.15rem 0.5rem;border-radius:9999px;background:#f59e0b;color:#000000;text-transform:uppercase;letter-spacing:0.05em;">CHAMPION</span>`
                        : ''
                    }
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
                  <div style="font-size:11px;color:var(--ink-muted);margin-top:2px;">
                    ${escapeHtml(p.teamName)}
                  </div>
                </div>
              </div>

              <div style="display:flex;align-items:center;gap:0.75rem;flex-wrap:wrap;">
                ${correctBadgeHtml}

                <div style="text-align:right;min-width:4.5rem;">
                  <div class="font-serif" style="font-size:${isFirst ? '1.5rem' : '1.25rem'};font-weight:800;color:var(--crimson);line-height:1;">
                    ${entry.score}
                  </div>
                  <div class="font-label-sm" style="font-size:9px;color:var(--ink-muted);margin-top:2px;">POINTS</div>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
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
        questionLaunchedAt: Date.now(),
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
      }));
      return {
        ...prev,
        participants: resetP,
        responses: [],
        status: 'WAITING',
        finale: null,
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
        clearedAt: action.payload?.clearedAt || Date.now(),
        kickedPlayers: {},
      };

    case 'REMOVE_PARTICIPANT':
      return {
        ...prev,
        participants: prev.participants.filter((p) => p.id !== action.payload.id),
        responses: prev.responses.filter((r) => r.participantId !== action.payload.id),
        kickedPlayers: {
          ...(prev.kickedPlayers || {}),
          [action.payload.id]: action.payload?.kickedAt || Date.now(),
        },
      };

    case 'REGISTER_PARTICIPANT': {
      const exists = prev.participants.some((p) => p.id === action.payload.id);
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
        payload: { questionIndex, timestamp: Date.now() },
      });
    },
    launchNextQuestion() {
      const nextIdx = Math.max(0, Math.min(state.currentQuestionIndex + 1, state.questions.length - 1));
      dispatch({
        type: 'LAUNCH_QUESTION',
        payload: { questionIndex: nextIdx, timestamp: Date.now() },
      });
    },
    unlockRound() {
      const q = getCurrentQuestion();
      const duration = q?.timerSeconds || 30;
      dispatch({
        type: 'UNLOCK_ROUND',
        payload: { timestamp: Date.now(), duration },
      });
    },
    lockRound() {
      dispatch({ type: 'LOCK_ROUND' });
    },
    revealAnswer() {
      dispatch({ type: 'REVEAL_ANSWER' });
    },
    passAndReopenRound() {
      dispatch({ type: 'PASS_REOPEN_ROUND' });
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

      const submittedAt = Date.now();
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
      const clearedAt = Math.max(Date.now(), (state.clearedAt || 0) + 1, maxJoinedAt + 1);
      dispatch({ type: 'CLEAR_ALL_PARTICIPANTS', payload: { clearedAt } });
      clearAllParticipantsInFirebase(clearedAt);
    },
    removeParticipant(participantId) {
      const target = state.participants.find((p) => p.id === participantId);
      const kickedAt = Math.max(
        Date.now(),
        (state.kickedPlayers?.[participantId] || 0) + 1,
        (target?.joinedAt || 0) + 1
      );
      dispatch({ type: 'REMOVE_PARTICIPANT', payload: { id: participantId, kickedAt } });
      removeParticipantInFirebase(participantId, kickedAt);
    },
    registerParticipant(participant) {
      dispatch({ type: 'REGISTER_PARTICIPANT', payload: participant });
      registerParticipantInFirebase(participant);
    },
  };
}
