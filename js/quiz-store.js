// Shared client-side quiz state manager for AL MURAFAQA live quiz (Vanilla JS)
import { sounds } from './sound.js?v=5';
import {
  pushQuizStateToFirebase,
  subscribeToFirebaseQuizState,
  submitResponseToFirebase,
  registerParticipantInFirebase,
  clearAllParticipantsInFirebase,
  removeParticipantInFirebase,
  sortResponses,
} from './firebase-sync.js?v=5';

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
      };
    }

    case 'UNLOCK_ROUND':
      return {
        ...prev,
        status: 'LIVE',
        questionLaunchedAt: action.payload.timestamp,
        remainingSeconds: action.payload.duration,
        responses: prev.status === 'REVEALED' ? [] : prev.responses,
      };

    case 'LOCK_ROUND':
      return { ...prev, status: 'LOCKED' };

    case 'REVEAL_ANSWER': {
      if (prev.status === 'REVEALED') return prev;
      const currentQ = prev.questions[prev.currentQuestionIndex];
      const useSpeedBonus = prev.speedBonusEnabled !== false;
      const updatedResponses = computeRoundAwards(currentQ, prev.responses, useSpeedBonus);
      const awardByParticipant = new Map(updatedResponses.map((r) => [r.participantId, r.pointsAwarded]));
      const updatedParticipants = prev.participants.map((p) => {
        const earned = awardByParticipant.get(p.id) || 0;
        return earned > 0 ? { ...p, score: (p.score || 0) + earned } : p;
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

    case 'RESET_ALL_SCORES': {
      const resetP = prev.participants.map((p) => ({ ...p, score: 0 }));
      return {
        ...prev,
        participants: resetP,
        responses: [],
        status: 'WAITING',
      };
    }

    case 'CLEAR_ALL_PARTICIPANTS':
      return {
        ...prev,
        participants: [],
        responses: [],
        status: 'WAITING',
        questionLaunchedAt: null,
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
