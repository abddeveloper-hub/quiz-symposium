// AL MURAFAQA live quiz — Admin Control Room Controller (Vanilla JS)
import {
  createQuizStore,
  computeRoundAwards,
  computeFinaleRevealState,
  escapeHtml,
  renderTimerRingHtml,
} from './quiz-store.js?v=10';
import { sortResponses } from './firebase-sync.js?v=10';

const store = createQuizStore({ isAdmin: true });
const PUBLIC_GITHUB_URL = 'https://abddeveloper-hub.github.io/quiz-symposium/';

const ICONS = {
  sliders: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/></svg>',
  play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
  lock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>',
  next: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  skip: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/></svg>',
  reset: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
  plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
  trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
  edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></svg>',
  users: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  ext: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  volOn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>',
  volOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>',
  qr: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/></svg>',
  shield: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
  save: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  clock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
  crown: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/></svg>',
  copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  gradCap: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>',
  phone: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>',
};

const app = document.getElementById('admin-app');

let activeTab = 'live'; // 'live' | 'questions'
let responseFilter = 'all'; // 'all' | 'correct'
let editingQuestionId = null;
let modalEditId = null;
let showQrModal = false;
let isPublicMode = true;
let customIp = '10.254.84.8';
let toastTimer = null;
let finaleTimer = null;
let lastRenderKey = '';

// Local editable draft state for Question Form so live sync ticks don't clear typed text
let formDraft = createBlankDraft();

function createBlankDraft(q = null) {
  return {
    text: q?.text || '',
    category: q?.category || 'General',
    timer: q?.timerSeconds || 30,
    points: q?.points || 10,
    explanation: q?.explanation || '',
    options: q?.options?.length
      ? q.options.map((o) => ({ ...o }))
      : [
          { id: 'A', text: '' },
          { id: 'B', text: '' },
          { id: 'C', text: '' },
          { id: 'D', text: '' },
        ],
    correctOption: q?.correctOptionId || 'A',
  };
}

let modalDraft = createBlankDraft();

function showToast(msg) {
  const existing = document.getElementById('admin-toast');
  if (existing) existing.remove();
  if (toastTimer) clearTimeout(toastTimer);

  const el = document.createElement('div');
  el.id = 'admin-toast';
  el.className = 'toast fade-in-slide';
  el.innerHTML = `<span style="color:var(--crimson);display:flex;">${ICONS.check}</span><span>${escapeHtml(msg)}</span>`;
  document.body.appendChild(el);

  toastTimer = setTimeout(() => el.remove(), 3000);
}

function renderQuestionFormHtml(prefix, draft, submitLabel, showCancel) {
  const optionsHtml = draft.options
    .map((opt, idx) => {
      const isCorr = draft.correctOption === opt.id;
      return `
        <div style="display:flex;align-items:center;gap:0.65rem;padding:0.55rem 0.7rem;border-radius:0.375rem;border:1px solid ${isCorr ? 'var(--success)' : 'var(--border)'};background:${isCorr ? 'var(--success-bg)' : '#ffffff'};">
          <button type="button" data-form-correct="${prefix}" data-opt-id="${escapeHtml(opt.id)}" style="width:2rem;height:2rem;border-radius:0.375rem;border:none;font-family:var(--font-serif);font-weight:700;font-size:12px;cursor:pointer;flex-shrink:0;background:${isCorr ? 'var(--success)' : 'var(--cream)'};color:${isCorr ? '#ffffff' : 'var(--ink-muted)'};" title="Set as correct answer">
            ${escapeHtml(opt.id)}
          </button>
          <input type="text" required data-form-opt-input="${prefix}" data-opt-idx="${idx}" value="${escapeHtml(opt.text)}" placeholder="Option ${escapeHtml(opt.id)}..." style="flex:1;border:none;background:transparent;color:var(--ink);font-size:0.88rem;outline:none;" />
          ${isCorr ? '<span style="font-size:10px;font-weight:700;padding:0.15rem 0.45rem;border-radius:0.25rem;background:var(--success);color:#ffffff;">CORRECT</span>' : ''}
          ${
            draft.options.length > 1
              ? `<button type="button" data-form-remove-opt="${prefix}" data-opt-idx="${idx}" style="border:none;background:transparent;color:var(--crimson);cursor:pointer;padding:0.25rem;display:flex;" title="Remove Option">${ICONS.trash}</button>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `
    <form id="${prefix}-question-form" style="display:flex;flex-direction:column;gap:1rem;">
      <div>
        <label class="font-label-sm" style="display:block;color:var(--ink-muted);margin-bottom:0.35rem;">Question Text *</label>
        <textarea id="${prefix}-q-text" required rows="3" placeholder="Type the quiz question here..." class="input-field">${escapeHtml(draft.text)}</textarea>
      </div>

      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.75rem;">
        <div>
          <label class="font-label-sm" style="display:block;color:var(--ink-muted);margin-bottom:0.3rem;">Category</label>
          <input id="${prefix}-q-cat" type="text" value="${escapeHtml(draft.category)}" class="input-field" style="padding:0.55rem 0.7rem;font-size:12px;" />
        </div>
        <div>
          <label class="font-label-sm" style="display:block;color:var(--ink-muted);margin-bottom:0.3rem;">Timer (Sec)</label>
          <input id="${prefix}-q-timer" type="number" min="5" max="180" value="${Number(draft.timer) || 30}" class="input-field" style="padding:0.55rem 0.7rem;font-size:12px;" />
        </div>
        <div>
          <label class="font-label-sm" style="display:block;color:var(--ink-muted);margin-bottom:0.3rem;">Points</label>
          <input id="${prefix}-q-points" type="number" min="1" max="100" value="${Number(draft.points) || 10}" class="input-field" style="padding:0.55rem 0.7rem;font-size:12px;" />
        </div>
      </div>

      <div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.5rem;">
          <label class="font-label-sm" style="color:var(--ink-muted);">Options (${draft.options.length}) &bull; Tap letter to set Correct Answer</label>
          <button type="button" data-form-add-opt="${prefix}" class="btn-soft" style="padding:0.3rem 0.65rem;font-size:11px;">
            ${ICONS.plus} <span>Add Option</span>
          </button>
        </div>
        <div style="display:flex;flex-direction:column;gap:0.5rem;">
          ${optionsHtml}
        </div>
      </div>

      <div>
        <label class="font-label-sm" style="display:block;color:var(--ink-muted);margin-bottom:0.3rem;">Explanation (Optional, shown after reveal)</label>
        <textarea id="${prefix}-q-exp" rows="2" placeholder="Brief explanation or reference..." class="input-field" style="padding:0.55rem 0.7rem;font-size:12px;">${escapeHtml(draft.explanation)}</textarea>
      </div>

      <div style="display:flex;align-items:center;justify-content:flex-end;gap:0.75rem;padding-top:0.25rem;">
        ${showCancel ? `<button type="button" data-form-cancel="${prefix}" class="btn-soft" style="padding:0.55rem 1rem;font-size:12px;">Cancel</button>` : ''}
        <button type="submit" class="btn-crimson" style="padding:0.6rem 1.25rem;font-size:12px;">
          ${ICONS.save} <span>${escapeHtml(submitLabel)}</span>
        </button>
      </div>
    </form>
  `;
}

function attachFormHandlers(prefix, getDraft, setDraft, onSubmitCallback, onCancelCallback) {
  const form = document.getElementById(`${prefix}-question-form`);
  if (!form) return;

  const syncTextFields = () => {
    const d = getDraft();
    d.text = document.getElementById(`${prefix}-q-text`)?.value || '';
    d.category = document.getElementById(`${prefix}-q-cat`)?.value || 'General';
    d.timer = Number(document.getElementById(`${prefix}-q-timer`)?.value) || 30;
    d.points = Number(document.getElementById(`${prefix}-q-points`)?.value) || 10;
    d.explanation = document.getElementById(`${prefix}-q-exp`)?.value || '';
  };

  form.querySelectorAll(`[data-form-opt-input="${prefix}"]`).forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.getAttribute('data-opt-idx'));
      const d = getDraft();
      d.options[idx].text = inp.value;
    });
  });

  form.querySelector(`#${prefix}-q-text`)?.addEventListener('input', syncTextFields);
  form.querySelector(`#${prefix}-q-cat`)?.addEventListener('input', syncTextFields);
  form.querySelector(`#${prefix}-q-timer`)?.addEventListener('input', syncTextFields);
  form.querySelector(`#${prefix}-q-points`)?.addEventListener('input', syncTextFields);
  form.querySelector(`#${prefix}-q-exp`)?.addEventListener('input', syncTextFields);

  form.querySelectorAll(`[data-form-correct="${prefix}"]`).forEach((btn) => {
    btn.addEventListener('click', () => {
      syncTextFields();
      const d = getDraft();
      d.correctOption = btn.getAttribute('data-opt-id');
      forceFullRender();
    });
  });

  form.querySelector(`[data-form-add-opt="${prefix}"]`)?.addEventListener('click', () => {
    syncTextFields();
    const d = getDraft();
    const nextLetter = String.fromCharCode(65 + d.options.length);
    d.options.push({ id: nextLetter, text: '' });
    forceFullRender();
  });

  form.querySelectorAll(`[data-form-remove-opt="${prefix}"]`).forEach((btn) => {
    btn.addEventListener('click', () => {
      syncTextFields();
      const d = getDraft();
      if (d.options.length <= 1) return;
      const idx = Number(btn.getAttribute('data-opt-idx'));
      const filtered = d.options.filter((_, i) => i !== idx);
      d.options = filtered.map((opt, i) => ({
        ...opt,
        id: String.fromCharCode(65 + i),
      }));
      if (!d.options.some((o) => o.id === d.correctOption)) {
        d.correctOption = d.options[0]?.id || 'A';
      }
      forceFullRender();
    });
  });

  form.querySelector(`[data-form-cancel="${prefix}"]`)?.addEventListener('click', () => {
    if (onCancelCallback) onCancelCallback();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    syncTextFields();
    const d = getDraft();
    if (!d.text.trim()) return;
    onSubmitCallback(d, setDraft);
  });
}

function forceFullRender() {
  lastRenderKey = '';
  render(store.getState(), store.getCurrentQuestion());
}

function renderLiveTabHtml(state, currentQuestion) {
  const sortedResponses = sortResponses(state.responses);
  const speedBonusEnabled = state.speedBonusEnabled !== false;
  const roomLocked = Boolean(state.roomLocked);
  const shuffleOptions = Boolean(state.shuffleOptions);
  const focusShieldEnabled = state.focusShieldEnabled !== false;
  const participantById = new Map(state.participants.map((p) => [p.id, p]));
  const flaggedCount = state.participants.filter((p) => (p.tabSwitchCount || 0) > 0).length;
  const roundAwards = currentQuestion
    ? computeRoundAwards(currentQuestion, sortedResponses, speedBonusEnabled)
    : [];
  const awardMap = new Map(roundAwards.map((r) => [r.participantId, r]));
  const winningResponse =
    state.status === 'REVEALED' && currentQuestion
      ? roundAwards.find((r) => r.isCorrect) || null
      : null;

  const sortedParticipants = [...state.participants].sort((a, b) => (b.score || 0) - (a.score || 0));
  const correctOptObj = currentQuestion
    ? currentQuestion.options.find((o) => o.id === currentQuestion.correctOptionId) || null
    : null;

  let statusChipStyle = 'background:var(--cream);color:var(--ink-muted);border:1px solid var(--border);';
  let statusText = 'HIDDEN FROM PLAYERS';
  if (state.status === 'LIVE') {
    statusChipStyle = 'background:var(--crimson);color:#ffffff;';
    statusText = 'LIVE ON PHONES';
  } else if (state.status === 'REVEALED') {
    statusChipStyle = 'background:var(--success);color:#ffffff;';
    statusText = 'ANSWER REVEALED';
  } else if (state.status === 'LOCKED' && state.questionLaunchedAt) {
    statusChipStyle = 'background:var(--crimson-tint);color:#7a0014;border:1px solid rgba(180,0,35,0.4);';
    statusText = 'LOCKED';
  }

  // Active Question + Admin-only Correct Answer Card
  let questionCardHtml = '';
  if (currentQuestion) {
    const optionsPreview = currentQuestion.options
      .map((opt) => {
        const isCorrect = opt.id === currentQuestion.correctOptionId;
        return `
          <div style="padding:0.65rem 0.75rem;border-radius:0.375rem;border:1px solid ${isCorrect ? 'var(--success)' : 'var(--border)'};background:${isCorrect ? 'var(--success-bg)' : 'var(--cream-soft)'};color:${isCorrect ? '#14532d' : 'var(--ink)'};font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:0.5rem;font-weight:${isCorrect ? '700' : '500'};min-width:0;">
            <div style="display:flex;align-items:center;gap:0.5rem;min-width:0;">
              <span style="width:1.5rem;height:1.5rem;border-radius:0.25rem;display:flex;align-items:center;justify-content:center;font-family:var(--font-serif);font-weight:700;flex-shrink:0;background:${isCorrect ? 'var(--success)' : 'var(--cream)'};color:${isCorrect ? '#ffffff' : 'var(--crimson)'};border:${isCorrect ? 'none' : '1px solid var(--border)'};">
                ${escapeHtml(opt.id)}
              </span>
              <span dir="auto" style="line-height:1.35;word-break:break-word;">${escapeHtml(opt.text)}</span>
            </div>
            ${isCorrect ? '<span style="font-size:10px;font-weight:800;padding:0.15rem 0.4rem;border-radius:0.25rem;background:var(--success);color:#ffffff;flex-shrink:0;">✓</span>' : ''}
          </div>
        `;
      })
      .join('');

    questionCardHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:0.75rem;flex-wrap:wrap;gap:0.5rem;">
        <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
          <span class="font-label-md" style="color:var(--crimson);">Question #${state.currentQuestionIndex + 1} of ${state.questions.length}</span>
          <span style="font-size:11px;font-weight:600;padding:0.15rem 0.5rem;border-radius:0.25rem;background:var(--cream);color:var(--ink-muted);border:1px solid var(--border);">
            ${escapeHtml(currentQuestion.category || 'General')} &bull; +${currentQuestion.points} pts
          </span>
        </div>

        <div style="display:flex;align-items:center;gap:0.5rem;">
          <span class="${state.status === 'LIVE' ? 'animate-pulse' : ''}" style="font-size:11px;font-weight:700;padding:0.3rem 0.65rem;border-radius:0.25rem;${statusChipStyle}">
            ${statusText}
          </span>
          <button type="button" id="btn-quick-edit-q" class="btn-neutral" style="padding:0.3rem 0.65rem;font-size:12px;color:var(--crimson);">
            ${ICONS.edit} <span>Edit</span>
          </button>
        </div>
      </div>

      <h2 class="font-serif" style="font-size:1.15rem;font-weight:600;line-height:1.5;color:var(--ink);margin:0;">
        ${escapeHtml(currentQuestion.text)}
      </h2>

      <!-- ADMIN ONLY CORRECT ANSWER SPOTLIGHT -->
      <div class="admin-answer-box">
        <div style="display:flex;align-items:center;gap:0.4rem;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:var(--success);">
          ${ICONS.shield}
          <span>ADMIN ONLY &mdash; OFFICIAL CORRECT ANSWER</span>
        </div>
        <div style="font-size:1rem;font-weight:700;color:#14532d;">
          Option ${escapeHtml(currentQuestion.correctOptionId)}${correctOptObj ? `: ${escapeHtml(correctOptObj.text)}` : ''}
        </div>
        ${currentQuestion.explanation ? `<p style="font-size:12px;color:#166534;font-style:italic;margin:0.2rem 0 0;">Note: ${escapeHtml(currentQuestion.explanation)}</p>` : ''}
      </div>

      <div class="admin-options-preview">
        ${optionsPreview}
      </div>
    `;
  } else {
    questionCardHtml = `
      <div style="padding:0 1rem 1.75rem;text-align:center;display:flex;flex-direction:column;align-items:center;gap:0.85rem;overflow:hidden;">
        <div class="hanging-lamp-wrap">
          <img src="../assets/lamp.png" alt="Hanging Lantern" class="hanging-lamp-img" />
        </div>
        <div>
          <h3 class="font-serif" style="margin:0;font-size:1rem;color:var(--ink);">No Questions Added Yet</h3>
          <p style="font-size:12px;color:var(--ink-muted);max-width:20rem;margin:0.35rem auto 0;">
            Add your quiz questions in the Questions tab to begin AL MURAFAQA live quiz.
          </p>
        </div>
        <button type="button" id="btn-go-add-q" class="btn-crimson" style="padding:0.55rem 1rem;font-size:12px;">
          ${ICONS.plus} <span>Add First Question</span>
        </button>
      </div>
    `;
  }

  // Live Player Answers section
  const filteredResponses =
    responseFilter === 'correct' && state.status === 'REVEALED'
      ? sortedResponses.filter((r) => r.selectedOptionId === currentQuestion?.correctOptionId)
      : sortedResponses;

  let winnerBannerHtml = '';
  if (state.status === 'REVEALED') {
    if (winningResponse) {
      winnerBannerHtml = `
        <div style="padding:1rem;border-radius:0.5rem;background:linear-gradient(to right,#8c001b,#B40023);color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:0.75rem;">
          <div style="display:flex;align-items:center;gap:0.75rem;">
            <div style="width:2.5rem;height:2.5rem;border-radius:0.5rem;background:rgba(251,191,36,0.2);border:1px solid rgba(252,211,77,0.4);display:flex;align-items:center;justify-content:center;font-size:1.25rem;flex-shrink:0;">🏆</div>
            <div>
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <span style="font-size:10px;text-transform:uppercase;font-weight:800;padding:0.15rem 0.55rem;border-radius:9999px;background:#fbbf24;color:#000000;display:inline-flex;align-items:center;gap:0.25rem;">
                  ${ICONS.crown} 1st Correct Winner
                </span>
                <span class="font-mono" style="font-size:11px;font-weight:700;background:rgba(255,255,255,0.16);padding:0.15rem 0.45rem;border-radius:0.25rem;color:#fde68a;display:inline-flex;align-items:center;gap:0.25rem;">
                  ${ICONS.clock} +${((winningResponse.deltaMs || 0) / 1000).toFixed(2)}s
                </span>
              </div>
              <div style="margin-top:0.25rem;">
                <strong style="font-size:0.95rem;">${escapeHtml(winningResponse.participantName)}</strong>
                <span style="font-size:12px;color:var(--cream);opacity:0.9;">(${escapeHtml(winningResponse.teamName)})</span>
              </div>
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <span style="font-size:10px;text-transform:uppercase;color:var(--cream);font-weight:700;display:block;">Option ${escapeHtml(winningResponse.selectedOptionId)}</span>
            <span class="font-serif" style="font-size:1rem;font-weight:900;color:#fcd34d;">+${winningResponse.pointsAwarded ?? (currentQuestion?.points ?? 10)} PTS</span>
            ${
              winningResponse.bonusPoints > 0
                ? `<span style="font-size:10px;color:#fde68a;display:block;">${winningResponse.basePoints} base + ${winningResponse.bonusPoints} speed bonus</span>`
                : ''
            }
          </div>
        </div>
      `;
    } else {
      winnerBannerHtml = `
        <div style="padding:0.75rem 1rem;border-radius:0.375rem;background:var(--crimson-tint);border:1px solid rgba(180,0,35,0.3);color:#7a0014;font-size:12px;font-weight:600;">
          No correct answers recorded in this round.
        </div>
      `;
    }
  }

  const responsesListHtml =
    sortedResponses.length === 0
      ? `<div style="padding:1.5rem 0;text-align:center;color:var(--ink-light);font-size:12px;">No answers submitted yet. Click <strong>Start / Unlock Question</strong> when ready.</div>`
      : `<div class="scroll-list">${filteredResponses
          .map((resp, i) => {
            const isCorrect = resp.selectedOptionId === currentQuestion?.correctOptionId;
            const isWinner = winningResponse?.participantId === resp.participantId && state.status === 'REVEALED';

            const rowStyle = isWinner
              ? 'background:var(--gold-bg);border:1.5px solid #fbbf24;'
              : state.status === 'REVEALED'
              ? isCorrect
                ? 'background:var(--success-bg);border:1px solid var(--success);color:#14532d;'
                : 'background:var(--crimson-tint);border:1px solid rgba(180,0,35,0.3);color:#7a0014;'
              : 'background:var(--cream-soft);border:1px solid var(--border);color:var(--ink);';

            return `
              <div style="padding:0.75rem;border-radius:0.375rem;display:flex;align-items:center;justify-content:space-between;font-size:12px;${rowStyle}">
                <div style="display:flex;align-items:center;gap:0.75rem;">
                  <span class="font-serif" style="width:1.6rem;height:1.6rem;border-radius:0.25rem;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;background:${isWinner ? '#fbbf24' : 'var(--cream)'};color:${isWinner ? '#000' : 'var(--crimson)'};">
                    #${i + 1}
                  </span>
                  <div>
                    <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
                      <strong>${escapeHtml(resp.participantName)}</strong>
                      ${isWinner ? `<span style="font-size:9px;font-weight:800;padding:0.1rem 0.35rem;border-radius:0.25rem;background:#fbbf24;color:#000;display:inline-flex;align-items:center;gap:0.2rem;">${ICONS.crown} WINNER</span>` : ''}
                      ${
                        (participantById.get(resp.participantId)?.tabSwitchCount || 0) > 0
                          ? `<span style="font-size:9px;font-weight:800;padding:0.1rem 0.4rem;border-radius:9999px;background:#fef2f2;border:1px solid #f87171;color:#b91c1c;">⚠ Left Tab ×${participantById.get(resp.participantId).tabSwitchCount}</span>`
                          : ''
                      }
                    </div>
                    <div style="display:flex;align-items:center;gap:0.5rem;margin-top:2px;">
                      <span style="font-size:10px;color:var(--ink-muted);">${escapeHtml(resp.teamName)}</span>
                      <span class="font-mono" style="font-size:10px;font-weight:700;color:var(--crimson);display:inline-flex;align-items:center;gap:2px;">
                        ${ICONS.clock} +${((resp.deltaMs || 0) / 1000).toFixed(2)}s
                      </span>
                    </div>
                  </div>
                </div>

                <div style="display:flex;align-items:center;gap:0.5rem;">
                  <span class="font-serif" style="padding:0.25rem 0.55rem;border-radius:0.25rem;background:#ffffff;border:1px solid var(--border);font-weight:700;font-size:12px;color:var(--ink);">
                    Option ${escapeHtml(resp.selectedOptionId)}
                  </span>
                  ${(() => {
                    const entry = awardMap.get(resp.participantId);
                    if (!isCorrect) {
                      return `<span style="font-size:10px;padding:0.25rem 0.5rem;border-radius:0.25rem;font-weight:800;background:rgba(180,0,35,0.14);color:var(--crimson);">NOT CORRECT</span>`;
                    }
                    const rankTag = entry?.correctRank ? `#${entry.correctRank}` : '';
                    const ptsText =
                      state.status === 'REVEALED' && entry
                        ? `+${entry.pointsAwarded} PTS${entry.bonusPoints > 0 ? ` (+${entry.bonusPoints} bonus)` : ''}`
                        : entry?.bonusPoints > 0
                        ? `+${entry.bonusPoints} speed bonus`
                        : 'ACCEPTED';
                    return `<span style="font-size:10px;padding:0.25rem 0.5rem;border-radius:0.25rem;font-weight:800;background:var(--success);color:#ffffff;">ACCEPTED ${rankTag} (${ptsText})</span>`;
                  })()}
                </div>
              </div>
            `;
          })
          .join('')}</div>`;

  // Leaderboard
  const leaderboardHtml =
    sortedParticipants.length === 0
      ? `<div style="padding:1.5rem 0.75rem;text-align:center;font-size:12px;color:var(--ink-light);">No players joined yet. Share the QR code or link so participants can register.</div>`
      : `<div class="scroll-list">${sortedParticipants
          .map((p, idx) => {
            const responded = state.responses.some((r) => r.participantId === p.id);
            const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
            return `
              <div style="padding:0.7rem 0.75rem;border-radius:0.375rem;border:1px solid ${idx === 0 ? 'var(--crimson)' : 'var(--border)'};background:${idx === 0 ? 'rgba(252,240,214,0.7)' : 'var(--cream-soft)'};display:flex;align-items:center;justify-content:space-between;font-size:12px;">
                <div style="display:flex;align-items:center;gap:0.6rem;">
                  <span class="font-serif" style="width:1.6rem;height:1.6rem;border-radius:0.25rem;background:#ffffff;border:1px solid var(--border);display:flex;align-items:center;justify-content:center;font-weight:700;color:var(--crimson);flex-shrink:0;">
                    ${medal}
                  </span>
                  <div>
                    <div style="display:flex;align-items:center;gap:0.4rem;font-weight:700;color:var(--ink);flex-wrap:wrap;">
                      <span>${escapeHtml(p.name)}</span>
                      ${responded ? '<span style="width:7px;height:7px;border-radius:9999px;background:var(--success);display:inline-block;" title="Answered"></span>' : ''}
                      ${
                        (p.tabSwitchCount || 0) > 0
                          ? `<button type="button" data-clear-flag="${escapeHtml(p.id)}" data-participant-name="${escapeHtml(p.name)}" title="Tab-switch detected while live — click to clear alert" style="font-size:9px;font-weight:800;padding:0.12rem 0.45rem;border-radius:9999px;background:#fef2f2;border:1px solid #f87171;color:#b91c1c;cursor:pointer;">⚠ Left Tab ×${p.tabSwitchCount}</button>`
                          : ''
                      }
                    </div>
                    <span style="font-size:10px;color:var(--ink-muted);">${escapeHtml(p.teamName)} &bull; <strong style="color:var(--success);">${p.correctCount || 0}/${state.questions.length} correct</strong></span>
                  </div>
                </div>
                <div style="display:flex;align-items:center;gap:0.65rem;flex-shrink:0;">
                  <div style="text-align:right;">
                    <span class="font-serif" style="font-size:1rem;font-weight:700;color:var(--crimson);">${p.score || 0}</span>
                    <span style="font-size:10px;color:var(--ink-muted);margin-left:2px;">PTS</span>
                  </div>
                  <button type="button" data-remove-participant="${escapeHtml(p.id)}" data-participant-name="${escapeHtml(p.name)}" style="border:none;background:transparent;color:var(--ink-light);cursor:pointer;padding:0.25rem;display:flex;border-radius:0.25rem;" title="Remove this student">
                    ${ICONS.trash}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}</div>`;

  // Question Queue
  const queueHtml =
    state.questions.length === 0
      ? `<div style="padding:1.5rem 0;text-align:center;font-size:12px;color:var(--ink-light);">Question list is empty.</div>`
      : `<div class="scroll-list">${state.questions
          .map((q, idx) => {
            const isCurr = idx === state.currentQuestionIndex;
            return `
              <div style="padding:0.65rem 0.75rem;border-radius:0.375rem;font-size:12px;display:flex;align-items:flex-start;justify-content:space-between;gap:0.65rem;border:1px solid ${isCurr ? 'var(--crimson)' : 'var(--border)'};background:${isCurr ? 'var(--crimson-tint)' : 'var(--cream-soft)'};color:${isCurr ? '#7a0014' : 'var(--ink)'};font-weight:${isCurr ? '700' : '500'};min-width:0;">
                <button type="button" data-broadcast-idx="${idx}" dir="auto" class="font-serif" style="flex:1;min-width:0;text-align:left;line-height:1.4;word-break:break-word;white-space:normal;border:none;background:transparent;color:inherit;font-weight:inherit;cursor:pointer;padding:0;" title="Switch to this question">
                  #${idx + 1}: ${escapeHtml(q.text)}
                </button>
                <div style="display:flex;align-items:center;gap:0.35rem;flex-shrink:0;">
                  <span style="font-size:10px;padding:0.15rem 0.4rem;border-radius:0.25rem;background:var(--success-bg);color:var(--success);border:1px solid rgba(21,128,61,0.3);font-weight:700;">
                    Ans: ${escapeHtml(q.correctOptionId)}
                  </span>
                  <span style="font-size:10px;padding:0.15rem 0.4rem;border-radius:0.25rem;background:#ffffff;color:var(--ink-muted);border:1px solid var(--border);font-weight:600;">
                    ${q.timerSeconds}s
                  </span>
                  <button type="button" data-launch-idx="${idx}" class="btn-crimson" style="padding:0.2rem 0.45rem;font-size:10px;" title="Show and start Question #${idx + 1} live">
                    Go Live
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}</div>`;

  const hasNextQuestion = state.currentQuestionIndex < state.questions.length - 1;
  const showNextLaunchPrimary = state.status === 'REVEALED' && hasNextQuestion;
  const isFinaleReady = !hasNextQuestion && state.status === 'REVEALED' && state.questions.length > 0;
  const finalePublished = Boolean(state.finale?.isPublished);
  const finaleView = finalePublished
    ? computeFinaleRevealState(state.finale, state.participants, Date.now(), { useLocalAnchor: true })
    : null;
  const nextQuestionNum = state.currentQuestionIndex + 2;

  const unlockLabel =
    state.questions.length === 0
      ? 'ADD A QUESTION FIRST'
      : state.status === 'LIVE'
      ? `QUIZ LIVE &bull; ${state.remainingSeconds}s LEFT`
      : showNextLaunchPrimary || isFinaleReady
      ? `REPLAY Q#${state.currentQuestionIndex + 1}`
      : '1. START / UNLOCK QUESTION';

  const finaleBannerHtml = finalePublished && finaleView
    ? `
      <div style="padding:0.9rem 1rem;border-radius:0.5rem;border:1.5px solid #f59e0b;background:linear-gradient(135deg,#fffbeb 0%,#FCF0D6 100%);display:flex;flex-direction:column;gap:0.65rem;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:0.5rem;">
            <span style="padding:0.2rem 0.55rem;border-radius:9999px;background:var(--crimson);color:#ffffff;font-size:10px;font-weight:800;letter-spacing:0.05em;">🏆 PUBLIC FINALE LIVE</span>
            <span style="font-size:12px;font-weight:700;color:var(--ink);">
              ${finaleView.isComplete ? `All ${finaleView.total} Results Revealed (Last → 1st)` : `Revealing Last → 1st: ${finaleView.revealedCount} / ${finaleView.total}`}
            </span>
          </div>
          <a href="../scores/" target="_blank" rel="noopener noreferrer" style="font-size:11px;font-weight:700;color:var(--crimson);text-decoration:underline;">Open Scoreboard</a>
        </div>
        <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
          <button type="button" id="admin-btn-finale-reveal-all" class="btn-success" style="padding:0.45rem 0.8rem;font-size:11px;" ${finaleView.isComplete ? 'disabled' : ''}>
            Reveal All Now
          </button>
          <button type="button" id="admin-btn-finale-replay" class="btn-outline" style="padding:0.45rem 0.8rem;font-size:11px;">
            Replay Animation (Last → 1st)
          </button>
          <button type="button" id="admin-btn-finale-hide" class="btn-neutral" style="padding:0.45rem 0.8rem;font-size:11px;">
            Hide Final Results
          </button>
        </div>
      </div>
    `
    : '';

  return `
    <div class="admin-grid">
      <div class="admin-col">
        <!-- 1. Active Question + Admin-Only Answer -->
        <div class="admin-panel ambient-shadow" style="display:flex;flex-direction:column;gap:1rem;">
          ${questionCardHtml}
        </div>

        <!-- 2. Simple Step-by-Step Controls -->
        <div class="admin-panel ambient-shadow" style="display:flex;flex-direction:column;gap:1rem;">
          ${finaleBannerHtml}
          <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;">
            ${
              isFinaleReady && !finalePublished
                ? `
                  <button type="button" id="admin-btn-show-finale" class="btn-crimson" style="flex:1;min-width:220px;padding:0.9rem 1.25rem;font-size:0.95rem;">
                    <span>🏆 SHOW FINAL RESULTS TO PUBLIC (LAST → 1ST)</span>
                  </button>
                  <button type="button" id="admin-btn-unlock" class="btn-outline" style="padding:0.85rem 0.9rem;font-size:12px;">
                    <span id="admin-unlock-label">${unlockLabel}</span>
                  </button>
                `
                : showNextLaunchPrimary
                ? `
                  <button type="button" id="admin-btn-next-launch" class="btn-crimson" style="flex:1;min-width:210px;padding:0.9rem 1.25rem;font-size:0.95rem;">
                    ${ICONS.play} <span>SHOW &amp; START QUESTION #${nextQuestionNum} LIVE</span>
                  </button>
                  <button type="button" id="admin-btn-unlock" class="btn-outline" style="padding:0.85rem 0.9rem;font-size:12px;">
                    <span id="admin-unlock-label">${unlockLabel}</span>
                  </button>
                `
                : `
                  <button type="button" id="admin-btn-unlock" class="btn-crimson ${state.status === 'LIVE' ? 'animate-pulse' : ''}" style="flex:1;padding:0.9rem 1.25rem;font-size:0.95rem;" ${state.status === 'LIVE' || state.questions.length === 0 ? 'disabled' : ''}>
                    ${ICONS.play} <span id="admin-unlock-label">${unlockLabel}</span>
                  </button>
                `
            }
            <div id="admin-timer-slot">
              ${renderTimerRingHtml(state.remainingSeconds, currentQuestion?.timerSeconds || 30, 64, 6)}
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:0.65rem;">
            <button type="button" id="admin-btn-lock" class="btn-neutral" style="padding:0.65rem 0.75rem;font-size:12px;" ${state.status === 'LOCKED' || state.questions.length === 0 ? 'disabled' : ''}>
              ${ICONS.lock} <span>2. Lock Answers</span>
            </button>
            <button type="button" id="admin-btn-reveal" class="btn-success" style="padding:0.65rem 0.75rem;font-size:12px;" ${state.status === 'REVEALED' || state.questions.length === 0 ? 'disabled' : ''}>
              ${ICONS.eye} <span>3. Reveal Answer</span>
            </button>
            <button type="button" id="admin-btn-next" class="btn-soft" style="padding:0.65rem 0.75rem;font-size:12px;" ${!hasNextQuestion ? 'disabled' : ''}>
              <span>4. Next Question</span> ${ICONS.next}
            </button>
          </div>

          <div style="font-size:11px;color:var(--ink-muted);text-align:center;">
            ${
              speedBonusEnabled
                ? 'Speed Bonus ON: 1st +10, 2nd +8, 3rd +6, 4th +4, 5th +3, 6th+ +1 extra pts for fastest correct answers.'
                : 'Speed Bonus OFF: All correct answers earn flat question points only.'
            }
          </div>

          <div style="padding-top:0.65rem;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--ink-muted);flex-wrap:wrap;gap:0.5rem;">
            <div style="display:flex;align-items:center;gap:0.65rem;flex-wrap:wrap;">
              <button type="button" id="admin-btn-reopen" style="border:none;background:none;color:var(--crimson);font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:0.25rem;padding:0;" ${state.questions.length === 0 ? 'disabled' : ''}>
                ${ICONS.skip} <span>Re-open Round</span>
              </button>
              <button type="button" id="admin-btn-reset-q" style="border:none;background:none;color:var(--ink-muted);cursor:pointer;display:inline-flex;align-items:center;gap:0.25rem;padding:0;">
                ${ICONS.reset} <span>Reset Question</span>
              </button>
              <button type="button" id="admin-btn-speed-bonus" style="border:1px solid ${speedBonusEnabled ? 'var(--success)' : 'var(--border)'};background:${speedBonusEnabled ? 'var(--success-bg)' : '#ffffff'};color:${speedBonusEnabled ? 'var(--success)' : 'var(--ink-muted)'};font-weight:700;cursor:pointer;border-radius:0.25rem;padding:0.2rem 0.5rem;">
                Speed Bonus: ${speedBonusEnabled ? 'ON' : 'OFF'}
              </button>
              <button type="button" id="admin-btn-room-lock" style="border:1px solid ${roomLocked ? 'var(--crimson)' : 'var(--border)'};background:${roomLocked ? 'var(--crimson-tint)' : '#ffffff'};color:${roomLocked ? 'var(--crimson)' : 'var(--ink-muted)'};font-weight:700;cursor:pointer;border-radius:0.25rem;padding:0.2rem 0.5rem;" title="Lock or open new student registrations">
                ${roomLocked ? '🔒 Room: LOCKED' : '🔓 Room: OPEN'}
              </button>
              <button type="button" id="admin-btn-shuffle-options" style="border:1px solid ${shuffleOptions ? 'var(--success)' : 'var(--border)'};background:${shuffleOptions ? 'var(--success-bg)' : '#ffffff'};color:${shuffleOptions ? 'var(--success)' : 'var(--ink-muted)'};font-weight:700;cursor:pointer;border-radius:0.25rem;padding:0.2rem 0.5rem;" title="Randomize A/B/C/D option order uniquely on each student phone">
                🔀 Shuffle Options: ${shuffleOptions ? 'ON' : 'OFF'}
              </button>
              <button type="button" id="admin-btn-focus-shield" style="border:1px solid ${focusShieldEnabled ? 'var(--success)' : 'var(--border)'};background:${focusShieldEnabled ? 'var(--success-bg)' : '#ffffff'};color:${focusShieldEnabled ? 'var(--success)' : 'var(--ink-muted)'};font-weight:700;cursor:pointer;border-radius:0.25rem;padding:0.2rem 0.5rem;" title="Alert moderator if a contestant leaves the quiz tab while live">
                🛡 Focus Shield: ${focusShieldEnabled ? 'ON' : 'OFF'}
              </button>
              ${
                state.questions.length > 0 && !finalePublished
                  ? `<button type="button" id="admin-btn-show-finale-footer" style="border:1px solid #f59e0b;background:var(--gold-bg);color:#92400e;font-weight:700;cursor:pointer;border-radius:0.25rem;padding:0.2rem 0.55rem;">🏆 Show Final Results</button>`
                  : ''
              }
            </div>

            <div style="display:flex;align-items:center;gap:0.9rem;">
              <button type="button" id="admin-btn-reset-scores" style="border:none;background:none;color:var(--ink-muted);cursor:pointer;padding:0;">Reset Scores</button>
              <button type="button" id="admin-btn-clear-players" style="border:none;background:none;color:var(--crimson);font-weight:700;cursor:pointer;padding:0;">Clear Players</button>
            </div>
          </div>
        </div>

        <!-- 3. Live Answers -->
        <div class="admin-panel ambient-shadow" style="display:flex;flex-direction:column;gap:0.85rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:0.55rem;flex-wrap:wrap;gap:0.5rem;">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span class="font-label-sm" style="color:var(--ink);font-weight:700;display:inline-flex;align-items:center;gap:0.4rem;">
                <span style="color:var(--crimson);display:flex;">${ICONS.users}</span>
                Live Answers (${sortedResponses.length})
              </span>
              <span class="academic-chip" style="font-size:10px;padding:0.15rem 0.45rem;">Fastest First</span>
            </div>

            ${
              state.status === 'REVEALED' && sortedResponses.length > 0
                ? `
                  <div class="tab-switcher" style="padding:2px;">
                    <button type="button" data-filter="all" class="tab-btn ${responseFilter === 'all' ? 'active' : ''}" style="padding:0.2rem 0.55rem;font-size:11px;">All (${sortedResponses.length})</button>
                    <button type="button" data-filter="correct" class="tab-btn ${responseFilter === 'correct' ? 'active' : ''}" style="padding:0.2rem 0.55rem;font-size:11px;">Correct (${sortedResponses.filter((r) => r.selectedOptionId === currentQuestion?.correctOptionId).length})</button>
                  </div>
                `
                : ''
            }
          </div>
          ${winnerBannerHtml}
          ${responsesListHtml}
        </div>
      </div>

      <!-- RIGHT SIDEBAR -->
      <div class="admin-col">
        <div class="admin-panel ambient-shadow" style="display:flex;flex-direction:column;gap:0.85rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:0.55rem;gap:0.5rem;">
            <span class="font-label-sm" style="color:var(--ink);font-weight:700;display:inline-flex;align-items:center;gap:0.4rem;">
              <span style="color:var(--crimson);display:flex;">${ICONS.users}</span>
              Players Leaderboard (${sortedParticipants.length})
            </span>
            <div style="display:flex;align-items:center;gap:0.6rem;flex-wrap:wrap;">
              ${
                flaggedCount > 0
                  ? `<span style="font-size:10px;font-weight:800;padding:0.15rem 0.5rem;border-radius:9999px;background:#fef2f2;border:1px solid #f87171;color:#b91c1c;">🛡 ${flaggedCount} Alert${flaggedCount === 1 ? '' : 's'}</span>`
                  : ''
              }
              ${
                sortedParticipants.length > 0
                  ? `<button type="button" id="admin-btn-clear-players-top" class="btn-soft" style="padding:0.2rem 0.55rem;font-size:10px;font-weight:700;color:var(--crimson);display:inline-flex;align-items:center;gap:0.25rem;" title="Remove all students">${ICONS.trash} <span>Clear All</span></button>`
                  : `<span style="font-size:11px;font-weight:700;color:var(--crimson);">Live Scores</span>`
              }
            </div>
          </div>
          ${leaderboardHtml}
        </div>

        <div class="admin-panel ambient-shadow" style="display:flex;flex-direction:column;gap:0.85rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:0.55rem;">
            <span class="font-label-sm" style="color:var(--ink);font-weight:700;">Questions Queue (${state.questions.length})</span>
            <button type="button" id="btn-queue-manage" style="border:none;background:none;color:var(--crimson);font-size:11px;font-weight:700;cursor:pointer;padding:0;">+ Add / Edit</button>
          </div>
          ${queueHtml}
        </div>
      </div>
    </div>
  `;
}

function renderQuestionsTabHtml(state) {
  const editingQ = editingQuestionId ? state.questions.find((q) => q.id === editingQuestionId) : null;
  const listHtml =
    state.questions.length === 0
      ? `<div style="padding:3rem 1rem;text-align:center;color:var(--ink-light);font-size:12px;">No questions added yet. Use the form on the left to add one.</div>`
      : `<div class="scroll-list scroll-list-tall">${state.questions
          .map((q, idx) => {
            const isEd = editingQuestionId === q.id;
            return `
              <div style="padding:1rem;border-radius:0.5rem;border:1px solid ${isEd ? 'var(--crimson)' : 'var(--border)'};background:${isEd ? 'var(--crimson-tint)' : 'var(--cream-soft)'};display:flex;flex-direction:column;gap:0.5rem;">
                <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:0.5rem;">
                  <span style="font-size:12px;color:var(--crimson);font-weight:700;">#${idx + 1} &bull; ${escapeHtml(q.category || 'General')}</span>
                  <div style="display:flex;align-items:center;gap:0.35rem;">
                    <button type="button" data-edit-q="${escapeHtml(q.id)}" class="btn-neutral" style="padding:0.25rem 0.55rem;font-size:11px;">
                      <span style="color:var(--crimson);display:flex;">${ICONS.edit}</span> <span>Edit</span>
                    </button>
                    <button type="button" data-delete-q="${escapeHtml(q.id)}" style="border:none;background:transparent;color:var(--ink-light);cursor:pointer;padding:0.3rem;display:flex;" title="Delete question">
                      ${ICONS.trash}
                    </button>
                  </div>
                </div>
                <p class="font-serif" style="margin:0;font-size:13px;color:var(--ink);font-weight:500;line-height:1.45;">${escapeHtml(q.text)}</p>
                <div style="display:flex;align-items:center;gap:0.5rem;font-size:11px;color:var(--ink-muted);flex-wrap:wrap;">
                  <span style="background:var(--success-bg);color:var(--success);border:1px solid rgba(21,128,61,0.3);padding:0.15rem 0.45rem;border-radius:0.25rem;font-weight:700;">
                    Correct: Option ${escapeHtml(q.correctOptionId)}
                  </span>
                  <span>&bull;</span>
                  <span>${q.options?.length || 0} options</span>
                  <span>&bull;</span>
                  <span>${q.timerSeconds}s</span>
                  <span>&bull;</span>
                  <span>+${q.points}pts</span>
                </div>
              </div>
            `;
          })
          .join('')}</div>`;

  return `
    <div class="admin-grid">
      <div class="admin-panel ambient-shadow" style="display:flex;flex-direction:column;gap:1.15rem;">
        <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:0.85rem;">
          <div>
            <h2 class="font-serif" style="margin:0;font-size:1.15rem;font-weight:700;color:var(--ink);display:flex;align-items:center;gap:0.5rem;">
              <span style="color:var(--crimson);display:flex;">${ICONS.edit}</span>
              <span>${editingQ ? 'Edit Question' : 'Add New Question'}</span>
            </h2>
            <p style="margin:0.2rem 0 0;font-size:12px;color:var(--ink-muted);">Create or modify questions for AL MURAFAQA live quiz</p>
          </div>
          ${editingQ ? `<button type="button" id="btn-new-q-mode" class="btn-soft" style="padding:0.4rem 0.75rem;font-size:12px;">New Question</button>` : ''}
        </div>
        ${renderQuestionFormHtml('mgr', formDraft, editingQ ? 'Update Question' : 'Add Question', Boolean(editingQ))}
      </div>

      <div class="admin-panel ambient-shadow" style="display:flex;flex-direction:column;gap:1rem;">
        <div style="border-bottom:1px solid var(--border);padding-bottom:0.65rem;">
          <span class="font-label-sm" style="color:var(--ink);font-weight:700;">Saved Questions (${state.questions.length})</span>
        </div>
        ${listHtml}
      </div>
    </div>
  `;
}

function renderModalsHtml() {
  let html = '';

  if (modalEditId) {
    html += `
      <div id="edit-modal-backdrop" class="modal-backdrop">
        <div class="modal-card" style="max-width:42rem;">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:0.75rem;margin-bottom:1rem;">
            <h3 class="font-serif" style="margin:0;font-size:1.05rem;font-weight:700;color:var(--ink);">Edit Question</h3>
            <button type="button" id="btn-close-edit-modal" style="border:none;background:transparent;color:var(--ink-muted);cursor:pointer;padding:0.25rem;">${ICONS.close}</button>
          </div>
          ${renderQuestionFormHtml('modal', modalDraft, 'Save & Update Live', true)}
        </div>
      </div>
    `;
  }

  if (showQrModal) {
    const activeUrl = isPublicMode ? PUBLIC_GITHUB_URL : `http://${customIp}:3000`;
    html += `
      <div id="qr-modal-backdrop" class="modal-backdrop">
        <div class="modal-card" style="max-width:28rem;text-align:center;padding:0;overflow:hidden;">
          <div class="hero-dark-banner" style="padding:1rem 1.25rem;position:relative;">
            <img src="../assets/logo-full.png" alt="AL MURAFAQA Quinta Edición" style="max-height:4.75rem;" />
            <button type="button" id="btn-close-qr-x" style="position:absolute;top:0.65rem;right:0.65rem;border:none;background:rgba(255,255,255,0.12);border-radius:0.25rem;color:#ffffff;cursor:pointer;padding:0.25rem;display:flex;">${ICONS.close}</button>
          </div>

          <div style="padding:1.25rem 1.5rem 1.5rem;display:flex;flex-direction:column;align-items:center;gap:1rem;">
            <div style="display:flex;align-items:center;gap:0.5rem;">
              <span class="font-label-sm" style="color:var(--crimson);">SCAN TO JOIN AL MURAFAQA LIVE QUIZ</span>
            </div>

            <div class="tab-switcher" style="width:100%;">
              <button type="button" id="qr-mode-public" class="tab-btn ${isPublicMode ? 'active' : ''}" style="flex:1;">Public Internet Link</button>
              <button type="button" id="qr-mode-local" class="tab-btn ${!isPublicMode ? 'active' : ''}" style="flex:1;">Local Wi-Fi IP</button>
            </div>

            <div style="padding:0.75rem;background:#ffffff;border-radius:0.625rem;border:2px solid var(--crimson);box-shadow:0 8px 20px rgba(180,0,35,0.12);">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(activeUrl)}" alt="Scan to join AL MURAFAQA live quiz" style="width:12rem;height:12rem;display:block;border-radius:0.25rem;" />
            </div>

            <div style="width:100%;display:flex;flex-direction:column;gap:0.5rem;">
              <div style="padding:0.55rem 0.7rem;border-radius:0.375rem;background:rgba(252,240,214,0.55);border:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
                <span class="font-mono" style="color:var(--crimson);font-weight:700;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;user-select:all;">
                  ${escapeHtml(activeUrl)}
                </span>
                <button type="button" id="btn-copy-qr-link" class="btn-crimson" style="padding:0.35rem 0.7rem;font-size:11px;flex-shrink:0;">
                  ${ICONS.copy} <span>Copy</span>
                </button>
              </div>

              ${
                !isPublicMode
                  ? `
                    <div style="display:flex;align-items:center;gap:0.5rem;font-size:11px;color:var(--ink-muted);">
                      <span style="font-weight:600;flex-shrink:0;">Host IP:</span>
                      <input id="input-custom-ip" type="text" value="${escapeHtml(customIp)}" class="input-field font-mono" style="padding:0.35rem 0.5rem;font-size:12px;" />
                    </div>
                  `
                  : ''
              }
            </div>

            <button type="button" id="btn-close-qr-bottom" class="btn-soft" style="width:100%;padding:0.65rem;font-size:12px;">Close</button>
          </div>
        </div>
      </div>
    `;
  }

  return html;
}

function syncAdminFinaleTimer(state) {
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
      }, 300);
    }
  } else if (finaleTimer) {
    clearInterval(finaleTimer);
    finaleTimer = null;
  }
}

function render(state, currentQuestion) {
  syncAdminFinaleTimer(state);
  const finaleView = state.finale?.isPublished
    ? computeFinaleRevealState(state.finale, state.participants, Date.now(), { useLocalAnchor: true })
    : null;

  const renderKey = JSON.stringify({
    tab: activeTab,
    filter: responseFilter,
    editId: editingQuestionId,
    modalId: modalEditId,
    qr: showQrModal,
    pub: isPublicMode,
    ip: customIp,
    sound: state.soundEnabled,
    speedBonus: state.speedBonusEnabled !== false,
    roomLocked: Boolean(state.roomLocked),
    shuffleOptions: Boolean(state.shuffleOptions),
    focusShield: state.focusShieldEnabled !== false,
    finalePub: Boolean(state.finale?.isPublished),
    finaleRev: finaleView?.revealedCount || 0,
    finaleDone: Boolean(finaleView?.isComplete),
    finaleStarted: state.finale?.startedAt || null,
    status: state.status,
    qIdx: state.currentQuestionIndex,
    questions: state.questions,
    participants: state.participants,
    responses: state.responses,
    launchedAt: state.questionLaunchedAt,
  });

  // Only update timer smoothly if only remainingSeconds changed
  if (renderKey === lastRenderKey) {
    const timerSlot = document.getElementById('admin-timer-slot');
    if (timerSlot) {
      timerSlot.innerHTML = renderTimerRingHtml(
        state.remainingSeconds,
        currentQuestion?.timerSeconds || 30,
        64,
        6
      );
    }
    const unlockLbl = document.getElementById('admin-unlock-label');
    if (unlockLbl && state.status === 'LIVE') {
      unlockLbl.textContent = `QUIZ LIVE • ${state.remainingSeconds}s LEFT`;
    }
    return;
  }
  lastRenderKey = renderKey;

  const mainContent = activeTab === 'live' ? renderLiveTabHtml(state, currentQuestion) : renderQuestionsTabHtml(state);

  app.innerHTML = `
    <div class="bg-academic-grid" style="min-height:100vh;">
      <div class="admin-container">
        <header class="admin-header-card ambient-shadow">
          <div class="brand-group">
            <div class="brand-emblem-box">
              <img src="../assets/emblem.png" alt="AL MURAFAQA Emblem" />
            </div>
            <div class="wordmark-pill" style="padding:0.35rem 0.65rem;">
              <img src="../assets/wordmark.png" alt="AL MURAFAQA" style="height:2.2rem;" />
            </div>
            <div>
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <h1 class="font-serif" style="margin:0;font-size:1.15rem;font-weight:700;color:var(--ink);">AL MURAFAQA live quiz</h1>
                <span class="academic-chip">ADMIN CONTROL</span>
              </div>
              <p style="margin:0.15rem 0 0;font-size:12px;color:var(--ink-muted);">Simple Live Quiz Host &bull; Correct answers shown here for Admins only</p>
            </div>
          </div>

          <div class="header-actions">
            <div class="tab-switcher">
              <button type="button" id="tab-live" class="tab-btn ${activeTab === 'live' ? 'active' : ''}">Live Control</button>
              <button type="button" id="tab-questions" class="tab-btn ${activeTab === 'questions' ? 'active' : ''}">Questions (${state.questions.length})</button>
            </div>

            <button type="button" id="admin-btn-sound" class="${state.soundEnabled ? 'btn-outline' : 'btn-soft'}" style="padding:0.5rem;" title="Toggle Sound">
              ${state.soundEnabled ? ICONS.volOn : ICONS.volOff}
            </button>

            <button type="button" id="admin-btn-qr" class="btn-crimson" style="padding:0.5rem 0.85rem;font-size:12px;">
              ${ICONS.qr} <span>QR Join Link</span>
            </button>

            <a href="../scores/" target="_blank" rel="noopener noreferrer" class="btn-soft" style="padding:0.45rem 0.85rem;font-size:12px;text-decoration:none;">
              <span>Public Scores</span> ${ICONS.ext}
            </a>

            <a href="../" target="_blank" rel="noopener noreferrer" class="btn-outline" style="padding:0.45rem 0.85rem;font-size:12px;">
              <span>Player View</span> ${ICONS.ext}
            </a>
          </div>
        </header>

        ${mainContent}
      </div>
      ${renderModalsHtml()}
    </div>
  `;

  // Header events
  document.getElementById('tab-live')?.addEventListener('click', () => {
    activeTab = 'live';
    forceFullRender();
  });
  document.getElementById('tab-questions')?.addEventListener('click', () => {
    activeTab = 'questions';
    forceFullRender();
  });
  document.getElementById('admin-btn-sound')?.addEventListener('click', () => store.toggleSound());
  document.getElementById('admin-btn-qr')?.addEventListener('click', () => {
    showQrModal = true;
    forceFullRender();
  });

  // Live Control events
  document.getElementById('btn-go-add-q')?.addEventListener('click', () => {
    activeTab = 'questions';
    forceFullRender();
  });
  document.getElementById('btn-queue-manage')?.addEventListener('click', () => {
    activeTab = 'questions';
    forceFullRender();
  });
  document.getElementById('btn-quick-edit-q')?.addEventListener('click', () => {
    if (!currentQuestion) return;
    modalEditId = currentQuestion.id;
    modalDraft = createBlankDraft(currentQuestion);
    forceFullRender();
  });

  document.getElementById('admin-btn-unlock')?.addEventListener('click', () => store.unlockRound());
  document.getElementById('admin-btn-next-launch')?.addEventListener('click', () => store.launchNextQuestion());
  document.getElementById('admin-btn-lock')?.addEventListener('click', () => store.lockRound());
  document.getElementById('admin-btn-reveal')?.addEventListener('click', () => store.revealAnswer());
  document.getElementById('admin-btn-next')?.addEventListener('click', () => store.nextQuestion());
  document.getElementById('admin-btn-reopen')?.addEventListener('click', () => store.passAndReopenRound());
  document.getElementById('admin-btn-reset-q')?.addEventListener('click', () => store.resetRound());
  document.getElementById('admin-btn-speed-bonus')?.addEventListener('click', () => store.toggleSpeedBonus());
  document.getElementById('admin-btn-room-lock')?.addEventListener('click', () => {
    store.toggleRoomLock();
    showToast(
      store.getState().roomLocked
        ? 'Room Locked: New student sign-ups are paused!'
        : 'Room Open: New participants can register.'
    );
  });
  document.getElementById('admin-btn-shuffle-options')?.addEventListener('click', () => {
    store.toggleShuffleOptions();
    showToast(
      store.getState().shuffleOptions
        ? 'Per-student option shuffling enabled!'
        : 'Option shuffling disabled (canonical A/B/C/D order).'
    );
  });
  document.getElementById('admin-btn-focus-shield')?.addEventListener('click', () => {
    store.toggleFocusShield();
    showToast(
      store.getState().focusShieldEnabled !== false
        ? 'Focus Shield active: Tab switches while live are monitored.'
        : 'Focus Shield paused.'
    );
  });
  document.getElementById('admin-btn-show-finale')?.addEventListener('click', () => {
    store.showFinaleToPublic();
    showToast('Final results published to Public Scoreboard & Players!');
  });
  document.getElementById('admin-btn-show-finale-footer')?.addEventListener('click', () => {
    store.showFinaleToPublic();
    showToast('Final results published to Public Scoreboard & Players!');
  });
  document.getElementById('admin-btn-finale-reveal-all')?.addEventListener('click', () => store.revealAllFinale());
  document.getElementById('admin-btn-finale-replay')?.addEventListener('click', () => store.showFinaleToPublic());
  document.getElementById('admin-btn-finale-hide')?.addEventListener('click', () => store.hideFinale());
  document.getElementById('admin-btn-reset-scores')?.addEventListener('click', () => {
    store.resetAllScores();
    showToast('All scores reset to 0!');
  });
  const handleClearAllPlayers = () => {
    if (confirm('Clear all registered students? This removes them from the leaderboard and database.')) {
      store.clearAllParticipants();
      showToast('All students cleared!');
    }
  };

  document.getElementById('admin-btn-clear-players')?.addEventListener('click', handleClearAllPlayers);
  document.getElementById('admin-btn-clear-players-top')?.addEventListener('click', handleClearAllPlayers);

  document.querySelectorAll('[data-remove-participant]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-remove-participant');
      const pname = btn.getAttribute('data-participant-name') || 'this student';
      if (confirm(`Remove ${pname} from the leaderboard?`)) {
        store.removeParticipant(pid);
        showToast(`Removed ${pname}`);
      }
    });
  });

  document.querySelectorAll('[data-clear-flag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-clear-flag');
      const pname = btn.getAttribute('data-participant-name') || 'contestant';
      store.clearTabSwitchFlag(pid);
      showToast(`Cleared tab-switch alert for ${pname}`);
    });
  });

  document.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      responseFilter = btn.getAttribute('data-filter');
      forceFullRender();
    });
  });

  document.querySelectorAll('[data-broadcast-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-broadcast-idx'));
      store.broadcastQuestion(idx);
    });
  });

  document.querySelectorAll('[data-launch-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-launch-idx'));
      store.launchQuestion(idx);
    });
  });

  // Questions Tab events
  document.getElementById('btn-new-q-mode')?.addEventListener('click', () => {
    editingQuestionId = null;
    formDraft = createBlankDraft();
    forceFullRender();
  });

  document.querySelectorAll('[data-edit-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-q');
      const q = store.getState().questions.find((item) => item.id === id);
      if (q) {
        editingQuestionId = q.id;
        formDraft = createBlankDraft(q);
        forceFullRender();
      }
    });
  });

  document.querySelectorAll('[data-delete-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-delete-q');
      if (editingQuestionId === id) {
        editingQuestionId = null;
        formDraft = createBlankDraft();
      }
      store.deleteQuestion(id);
      showToast('Question deleted!');
    });
  });

  attachFormHandlers(
    'mgr',
    () => formDraft,
    (d) => { formDraft = d; },
    (d) => {
      const qData = {
        id: editingQuestionId || `q-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        text: d.text.trim(),
        category: d.category.trim() || 'General',
        timerSeconds: Number(d.timer) || 30,
        points: Number(d.points) || 10,
        explanation: d.explanation.trim(),
        options: d.options.map((opt) => ({
          id: opt.id,
          text: opt.text.trim() || `Option ${opt.id}`,
        })),
        correctOptionId: d.correctOption || d.options[0]?.id || 'A',
      };

      if (editingQuestionId) {
        store.updateQuestion(qData);
        editingQuestionId = null;
        formDraft = createBlankDraft();
        showToast('Question updated!');
      } else {
        store.addQuestion(qData);
        formDraft = createBlankDraft();
        showToast('New question added!');
      }
    },
    () => {
      editingQuestionId = null;
      formDraft = createBlankDraft();
      forceFullRender();
    }
  );

  // Edit Modal events
  document.getElementById('btn-close-edit-modal')?.addEventListener('click', () => {
    modalEditId = null;
    forceFullRender();
  });

  attachFormHandlers(
    'modal',
    () => modalDraft,
    (d) => { modalDraft = d; },
    (d) => {
      const qData = {
        id: modalEditId,
        text: d.text.trim(),
        category: d.category.trim() || 'General',
        timerSeconds: Number(d.timer) || 30,
        points: Number(d.points) || 10,
        explanation: d.explanation.trim(),
        options: d.options.map((opt) => ({
          id: opt.id,
          text: opt.text.trim() || `Option ${opt.id}`,
        })),
        correctOptionId: d.correctOption || d.options[0]?.id || 'A',
      };
      store.updateQuestion(qData);
      modalEditId = null;
      showToast('Question updated live!');
    },
    () => {
      modalEditId = null;
      forceFullRender();
    }
  );

  // QR Modal events
  const closeQr = () => {
    showQrModal = false;
    forceFullRender();
  };
  document.getElementById('btn-close-qr-x')?.addEventListener('click', closeQr);
  document.getElementById('btn-close-qr-bottom')?.addEventListener('click', closeQr);
  document.getElementById('qr-mode-public')?.addEventListener('click', () => {
    isPublicMode = true;
    forceFullRender();
  });
  document.getElementById('qr-mode-local')?.addEventListener('click', () => {
    isPublicMode = false;
    forceFullRender();
  });
  document.getElementById('btn-copy-qr-link')?.addEventListener('click', () => {
    const activeUrl = isPublicMode ? PUBLIC_GITHUB_URL : `http://${customIp}:3000`;
    navigator.clipboard.writeText(activeUrl);
    showToast('Join link copied!');
  });
  document.getElementById('input-custom-ip')?.addEventListener('input', (e) => {
    customIp = e.target.value.trim();
    const img = document.querySelector('#qr-modal-backdrop img');
    const urlSpan = document.querySelector('#qr-modal-backdrop span.font-mono');
    const nextUrl = `http://${customIp}:3000`;
    if (img) img.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(nextUrl)}`;
    if (urlSpan) urlSpan.textContent = nextUrl;
  });
}

store.subscribe(render);
