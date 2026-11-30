// Real-time Firebase Realtime Database + Firestore synchronization module (Vanilla ESM)
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js';
import {
  getDatabase,
  ref,
  set,
  onValue,
  update,
  off,
} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-database.js';
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: 'AIzaSyBFqfpGYydk-DxntAXprtJPz9HG2gtUwBg',
  authDomain: 'symposium-quiz-b2761.firebaseapp.com',
  databaseURL: 'https://symposium-quiz-b2761-default-rtdb.firebaseio.com',
  projectId: 'symposium-quiz-b2761',
  storageBucket: 'symposium-quiz-b2761.firebasestorage.app',
  messagingSenderId: '83886023212',
  appId: '1:83886023212:web:8ba8d70ef8a5c44226a789',
  measurementId: 'G-50NV45BYF3',
};

const RTDB_ROOT = 'symposium_quiz/live_session';
const FIRESTORE_PATH = ['symposium_quiz', 'live_session'];

let serverTimeOffsetMs = 0;

export function getServerTimeOffsetMs() {
  return serverTimeOffsetMs;
}

export function getServerNow() {
  return Date.now() + serverTimeOffsetMs;
}

function subscribeToServerTimeOffset(rtdb) {
  if (!rtdb) return () => {};
  try {
    const offsetRef = ref(rtdb, '.info/serverTimeOffset');
    const unsub = onValue(
      offsetRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const offset = snapshot.val();
          if (typeof offset === 'number' && !Number.isNaN(offset)) {
            serverTimeOffsetMs = offset;
          }
        }
      },
      () => {}
    );
    return () => {
      try {
        unsub();
      } catch {}
    };
  } catch {
    return () => {};
  }
}

function getFirebaseApp() {
  try {
    return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  } catch (err) {
    console.warn('Firebase init notice:', err);
    return null;
  }
}

function getRtdb() {
  const app = getFirebaseApp();
  if (!app) return null;
  try {
    return getDatabase(app);
  } catch (err) {
    console.warn('Realtime Database init notice:', err);
    return null;
  }
}

function getFirestoreDb() {
  const app = getFirebaseApp();
  if (!app) return null;
  try {
    return getFirestore(app);
  } catch {
    return null;
  }
}

function sanitizePayload(data) {
  return JSON.parse(JSON.stringify(data));
}

function normalizeParticipants(raw) {
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw.filter(Boolean) : typeof raw === 'object' ? Object.values(raw).filter(Boolean) : [];
  return list.map((p) => {
    const cq = p.correctQuestions && typeof p.correctQuestions === 'object' ? p.correctQuestions : {};
    const derivedCount = Object.keys(cq).length;
    return {
      ...p,
      correctQuestions: cq,
      correctCount: typeof p.correctCount === 'number' ? Math.max(p.correctCount, derivedCount) : derivedCount,
    };
  });
}

export function sortResponses(responses) {
  return [...responses].sort((a, b) => {
    const timeA = typeof a.deltaMs === 'number' && !isNaN(a.deltaMs) && a.deltaMs >= 0
      ? a.deltaMs
      : Number.MAX_SAFE_INTEGER;
    const timeB = typeof b.deltaMs === 'number' && !isNaN(b.deltaMs) && b.deltaMs >= 0
      ? b.deltaMs
      : Number.MAX_SAFE_INTEGER;
    if (timeA !== timeB) return timeA - timeB;
    return (a.submittedAt || 0) - (b.submittedAt || 0);
  });
}

function normalizeResponses(raw) {
  if (!raw) return [];
  let list = [];
  if (Array.isArray(raw)) {
    list = raw.filter(Boolean);
  } else if (typeof raw === 'object') {
    list = Object.values(raw).filter(Boolean);
  }
  return sortResponses(list);
}

export async function pushQuizStateToFirebase(state, options = {}) {
  const cleanState = sanitizePayload({
    ...state,
    lastUpdated: getServerNow(),
  });

  const rtdb = getRtdb();
  if (rtdb) {
    try {
      const liveRef = ref(rtdb, RTDB_ROOT);
      const updates = {
        status: cleanState.status,
        currentQuestionIndex: cleanState.currentQuestionIndex,
        questionLaunchedAt: cleanState.questionLaunchedAt,
        remainingSeconds: cleanState.remainingSeconds,
        questions: cleanState.questions,
        soundEnabled: cleanState.soundEnabled,
        speedBonusEnabled: cleanState.speedBonusEnabled !== false,
        roomLocked: Boolean(cleanState.roomLocked),
        shuffleOptions: Boolean(cleanState.shuffleOptions),
        focusShieldEnabled: cleanState.focusShieldEnabled !== false,
        finale: cleanState.finale || null,
        clearedAt: cleanState.clearedAt || null,
        kickedPlayers: cleanState.kickedPlayers || null,
        lastUpdated: getServerNow(),
      };

      if (options.resetRound) {
        updates['responses'] = null;
      }

      if (options.clearParticipants) {
        updates['participants'] = null;
        updates['responses'] = null;
      }

      if ((cleanState.status === 'REVEALED' || options.syncScores) && Array.isArray(cleanState.participants)) {
        cleanState.participants.forEach((p) => {
          if (p && p.id) {
            updates[`participants/${p.id}/score`] = p.score;
            updates[`participants/${p.id}/correctCount`] = p.correctCount || 0;
            updates[`participants/${p.id}/correctQuestions`] =
              p.correctQuestions && Object.keys(p.correctQuestions).length > 0 ? p.correctQuestions : null;
            if (options.resetFlags) {
              updates[`participants/${p.id}/tabSwitchCount`] = 0;
              updates[`participants/${p.id}/lastTabSwitchAt`] = null;
              updates[`participants/${p.id}/tabSwitchQ`] = null;
            }
          }
        });
      }

      if (!options.resetRound && cleanState.status === 'REVEALED' && Array.isArray(cleanState.responses)) {
        cleanState.responses.forEach((r) => {
          if (r && r.participantId) {
            updates[`responses/${r.participantId}`] = r;
          }
        });
      }

      await update(liveRef, updates);
      return;
    } catch (err) {
      console.warn('RTDB push notice:', err);
    }
  }

  const firestore = getFirestoreDb();
  if (firestore) {
    try {
      const docRef = doc(firestore, ...FIRESTORE_PATH);
      await setDoc(docRef, cleanState);
    } catch (err) {
      console.warn('Firestore fallback sync notice:', err);
    }
  }
}

export async function clearAllParticipantsInFirebase(clearedAt = Date.now()) {
  const rtdb = getRtdb();
  if (rtdb) {
    try {
      await update(ref(rtdb, RTDB_ROOT), {
        participants: null,
        responses: null,
        status: 'WAITING',
        questionLaunchedAt: null,
        finale: null,
        clearedAt,
        kickedPlayers: null,
        lastUpdated: Date.now(),
      });
    } catch (err) {
      console.warn('RTDB clear participants notice:', err);
    }
  }

  const firestore = getFirestoreDb();
  if (firestore) {
    try {
      const docRef = doc(firestore, ...FIRESTORE_PATH);
      await setDoc(
        docRef,
        {
          participants: [],
          responses: [],
          status: 'WAITING',
          questionLaunchedAt: null,
          finale: null,
          clearedAt,
          kickedPlayers: {},
          lastUpdated: Date.now(),
        },
        { merge: true }
      );
    } catch (err) {
      console.warn('Firestore clear participants notice:', err);
    }
  }
}

export async function removeParticipantInFirebase(participantId, kickedAt = Date.now()) {
  if (!participantId) return;
  const rtdb = getRtdb();
  if (rtdb) {
    try {
      await update(ref(rtdb, RTDB_ROOT), {
        [`participants/${participantId}`]: null,
        [`responses/${participantId}`]: null,
        [`kickedPlayers/${participantId}`]: kickedAt,
        lastUpdated: Date.now(),
      });
    } catch (err) {
      console.warn('RTDB remove participant notice:', err);
    }
  }
}

export async function clearResponsesInFirebase() {
  const rtdb = getRtdb();
  if (rtdb) {
    try {
      await set(ref(rtdb, `${RTDB_ROOT}/responses`), null);
    } catch (err) {
      console.warn('RTDB clear responses notice:', err);
    }
  }
}

function normalizeCloudSnapshot(data) {
  return {
    ...data,
    participants: normalizeParticipants(data.participants),
    responses: normalizeResponses(data.responses),
    questions: Array.isArray(data.questions)
      ? data.questions
      : data.questions
      ? Object.values(data.questions)
      : [],
    clearedAt: data.clearedAt ?? null,
    finale: data.finale ?? null,
    speedBonusEnabled: data.speedBonusEnabled !== undefined ? data.speedBonusEnabled : true,
    roomLocked: Boolean(data.roomLocked),
    shuffleOptions: Boolean(data.shuffleOptions),
    focusShieldEnabled: data.focusShieldEnabled !== undefined ? Boolean(data.focusShieldEnabled) : true,
    kickedPlayers:
      data.kickedPlayers && typeof data.kickedPlayers === 'object' ? data.kickedPlayers : {},
  };
}

export function subscribeToFirebaseQuizState(onUpdate) {
  const rtdb = getRtdb();
  if (rtdb) {
    const unsubscribeOffset = subscribeToServerTimeOffset(rtdb);
    try {
      const liveRef = ref(rtdb, RTDB_ROOT);
      const unsubscribeRtdb = onValue(
        liveRef,
        (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.val();
            if (data) {
              onUpdate(normalizeCloudSnapshot(data));
              return;
            }
          }
          onUpdate(null);
        },
        (error) => {
          console.warn('RTDB subscription notice:', error);
        }
      );

      return () => {
        try {
          unsubscribeRtdb();
        } catch {}
        unsubscribeOffset();
        off(liveRef);
      };
    } catch (err) {
      console.warn('RTDB subscribe error:', err);
    }
  }

  const firestore = getFirestoreDb();
  if (firestore) {
    try {
      const docRef = doc(firestore, ...FIRESTORE_PATH);
      const unsubscribeFirestore = onSnapshot(
        docRef,
        (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data();
            if (data) {
              onUpdate(normalizeCloudSnapshot(data));
              return;
            }
          }
          onUpdate(null);
        },
        (error) => {
          console.warn('Firestore fallback notice:', error);
        }
      );
      return unsubscribeFirestore;
    } catch {
      return () => {};
    }
  }

  return () => {};
}

export async function submitResponseToFirebase(response) {
  const cleanResponse = sanitizePayload(response);
  const rtdb = getRtdb();
  if (rtdb) {
    try {
      const respRef = ref(rtdb, `${RTDB_ROOT}/responses/${cleanResponse.participantId}`);
      await set(respRef, cleanResponse);
    } catch (err) {
      console.warn('RTDB response submit notice:', err);
    }
  }
}

export async function registerParticipantInFirebase(participant) {
  const cleanParticipant = sanitizePayload(participant);
  const rtdb = getRtdb();
  if (rtdb) {
    try {
      const pRef = ref(rtdb, `${RTDB_ROOT}/participants/${cleanParticipant.id}`);
      await set(pRef, cleanParticipant);
    } catch (err) {
      console.warn('RTDB participant registration notice:', err);
    }
  }
}

export async function reportTabSwitchInFirebase(participantId, { tabSwitchCount, lastTabSwitchAt, tabSwitchQ }) {
  if (!participantId) return;
  const rtdb = getRtdb();
  if (rtdb) {
    try {
      const pRef = ref(rtdb, `${RTDB_ROOT}/participants/${participantId}`);
      await update(pRef, {
        tabSwitchCount: Number(tabSwitchCount) || 0,
        lastTabSwitchAt: lastTabSwitchAt || getServerNow(),
        tabSwitchQ: tabSwitchQ || null,
      });
    } catch (err) {
      console.warn('RTDB focus alert notice:', err);
    }
  }
}

export async function clearTabSwitchFlagInFirebase(participantId) {
  if (!participantId) return;
  const rtdb = getRtdb();
  if (rtdb) {
    try {
      const pRef = ref(rtdb, `${RTDB_ROOT}/participants/${participantId}`);
      await update(pRef, {
        tabSwitchCount: 0,
        lastTabSwitchAt: null,
        tabSwitchQ: null,
      });
    } catch (err) {
      console.warn('RTDB clear flag notice:', err);
    }
  }
}
