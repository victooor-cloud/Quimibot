/**
 * QuimiBot · controlador principal (somente front end)
 */
import QuimiGreetings from './modulos/greetings.js';
import QuimiSuggestions from './modulos/suggestions.js';
import { renderMarkdown, escapeHtml, toPlain } from './modulos/parser.js';
import { renderWidget } from './modulos/widgets.js';
import { prepareReveal, playReveal } from './modulos/typewriter.js';
import { isCommand, runCommand, COMMANDS } from './modulos/calculators.js';
import { introMessage } from './modulos/intro.js';
import * as Store from './modulos/storage.js';
import { initFx } from './modulos/fx.js';
import { fileInfo, makeThumb, toStored, trayItem, sentAttachments, MAX_ATTACHMENTS } from './modulos/attachments.js';
import { classifyCalculationIntent, classifyThinkingLevel, mapThinkingLevelToGemini, shouldSearchWeb } from './modulos/jev.js';
import { detectAutomaticPayload, isPureDirectMathInput, executeAutomaticPayload, buildAutomaticReply } from './modulos/auto-calculator.js';
import { statusHtml } from './modulos/status.js';
import { analyze } from './modulos/suggest.js';
import { streamGemini, getCustomKey, setCustomKey } from './gemini-client.js';

const $ = s => document.querySelector(s);
const app = $('#app'), home = $('#home'), chatSec = $('#chat'), messages = $('#messages');
const input = $('#input'), mirror = $('#mirror'), ph = $('#ph');
const btnSend = $('#btn-send'), btnThink = $('#btn-think'), btnPlus = $('#btn-plus');
const IMG = new URL('../assets/images/', import.meta.url).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);

const state = { chat: null, answered: false, busy: false, thinking: Store.getPref('thinking', false), userScrolled: false, current: null, pending: [], web: false, edit: null, abortController: null, activeRequest: null, abortRequested: false };

/* ------------------------------------------------------------------ viewport / zoom */
(function configureViewport() {
  const desktopMode = document.documentElement.classList.contains('desktop-mode');
  const vv = window.visualViewport;

  // No celular, acompanha a área visível (inclusive quando o teclado abre).
  // No desktop, deixa o navegador controlar o zoom e a altura da página.
  const fitMobileViewport = () => {
    if (desktopMode) return;
    if (vv) {
      app.style.height = vv.height + 'px';
      app.style.transform = `translateY(${vv.offsetTop}px)`;
    }
    window.scrollTo(0, 0);
  };

  if (!desktopMode) {
    if (vv) {
      vv.addEventListener('resize', fitMobileViewport);
      vv.addEventListener('scroll', fitMobileViewport);
      fitMobileViewport();
    }

    // O zoom por gesto fica desativado apenas na experiência de celular.
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(type =>
      document.addEventListener(type, event => event.preventDefault(), { passive: false })
    );
    document.addEventListener('wheel', event => {
      if (event.ctrlKey) event.preventDefault();
    }, { passive: false });
    document.addEventListener('dblclick', event => event.preventDefault());
    document.addEventListener('touchmove', event => {
      if (event.touches.length > 1) event.preventDefault();
    }, { passive: false });
  }
})();
initFx();
const keySettingsButton = document.getElementById('btn-settings');
const keySettingsDialog = document.getElementById('key-settings');
const keySettingsInput = document.getElementById('gemini-api-key');
if (keySettingsButton && keySettingsDialog) {
  keySettingsButton.addEventListener('click', () => {
    keySettingsInput.value = getCustomKey();
    keySettingsDialog.showModal();
  });
  document.getElementById('key-settings-save').addEventListener('click', () => {
    try { setCustomKey(keySettingsInput.value); keySettingsDialog.close(); toast(keySettingsInput.value.trim() ? 'Chave pessoal salva' : 'Chave pessoal removida'); }
    catch (error) { toast(error.message); }
  });
  document.getElementById('key-settings-close').addEventListener('click', () => keySettingsDialog.close());
}

/* ------------------------------------------------------------------ toast / clipboard */
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1500); }
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { /* ignore */ } ta.remove(); }
  toast('Copiado ✓');
}

/* ------------------------------------------------------------------ home */
const EMOJI_RE = /(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)/gu;
function renderHome() {
  const g = QuimiGreetings.getGreeting().content;
  let delay = 0;
  const stops = [[255, 255, 255], [168, 212, 255], [185, 162, 255], [255, 154, 196]];
  const colorAt = t => { const x = Math.min(0.999, Math.max(0, t)) * (stops.length - 1), i = Math.floor(x), f = x - i; return stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * f)).join(','); };
  const words = escapeHtml(g).split(' ');
  $('#greeting').innerHTML = words.map((w, i) => `<span class="gw" style="animation-delay:${(delay += 55)}ms;background-image:linear-gradient(100deg,rgb(${colorAt(i / words.length)}),rgb(${colorAt((i + 1) / words.length)}))">${w.replace(EMOJI_RE, '<span class="emo">$1</span>')}</span>`).join(' ');
  const box = $('#suggestions'); box.innerHTML = '';
  QuimiSuggestions.pick(4).forEach((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sug fx'; b.style.animationDelay = `${350 + i * 90}ms`;
    b.innerHTML = `<span class="sug-emo">${s.icon}</span><span class="sug-t">${escapeHtml(s.title)}</span>`;
    b.addEventListener('click', () => send(`${s.icon} ${s.title}`, { source: b, prompt: s.prompt }));
    box.appendChild(b);
  });
  home.hidden = false; home.classList.remove('leaving'); chatSec.hidden = true;
}

/* ------------------------------------------------------------------ composer */
function mirrorHtml(v) {
  let h = escapeHtml(v);
  h = h.replace(/&lt;color[\s=:]+(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})\s*&gt;[\s\S]*?&lt;\/color\s*&gt;/g, (m, c) => `<span style="color:${c}">${m}</span>`);
  h = h.replace(/\beli5\b/gi, m => `<span class="eli5">${m}</span>`);
  return h + (v.endsWith('\n') ? ' ' : '');
}
function syncInput() {
  const v = input.value;
  mirror.innerHTML = mirrorHtml(v);
  ph.hidden = v.length > 0;
  input.style.height = 'auto';
  const h = Math.min(input.scrollHeight, 132); input.style.height = h + 'px';
  mirror.scrollTop = input.scrollTop;
  btnSend.classList.toggle('show', state.busy || v.trim().length > 0 || state.pending.length > 0);
  btnSend.disabled = false;
  if (state.busy) { btnSend.setAttribute('aria-label', 'Parar geração'); btnSend.innerHTML = '<img src="' + IMG + 'square.png" alt="" class="ic">'; btnSend.classList.add('stop-mode'); }
  else { btnSend.setAttribute('aria-label', 'Enviar'); btnSend.innerHTML = '<img src="' + IMG + 'send.png" alt="" class="ic">'; btnSend.classList.remove('stop-mode'); }
  refreshSuggestions();
}
function setPlaceholder() { ph.textContent = state.answered ? 'Responda o Kiro' : 'Pergunte ao Kiro'; }
function setThinking(on, persist = true) {
  state.thinking = on; btnThink.classList.toggle('on', on); btnThink.setAttribute('aria-pressed', on);
  btnThink.querySelector('img').src = IMG + (on ? 'thinking_on.png' : 'thinking_off.png');
  if (persist) Store.setPref('thinking', on);
}
input.addEventListener('input', syncInput);
input.addEventListener('scroll', () => { mirror.scrollTop = input.scrollTop; });
input.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer:coarse)').matches) { e.preventDefault(); submit(); }
});
btnSend.addEventListener('click', submit);
btnThink.addEventListener('click', () => setThinking(!state.thinking));
function submit() {
  if (state.busy) { if (state.abortController) state.abortController.abort(); else state.abortRequested = true; return; }
  const v = input.value.trim(); if ((!v && !state.pending.length)) return;
  if (state.edit) commitEdit();
  input.value = ''; syncInput(); send(v);
}

/* ------------------------------------------------------------------ messages */
const nearBottom = () => chatSec.scrollHeight - chatSec.scrollTop - chatSec.clientHeight < 140;
function scrollBottom(smooth = true) { chatSec.scrollTo({ top: chatSec.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); }
['touchmove', 'wheel'].forEach(t => chatSec.addEventListener(t, () => { if (!nearBottom()) state.userScrolled = true; }, { passive: true }));
function follow(el) {
  if (state.userScrolled || !el) return;
  const r = el.getBoundingClientRect(), c = chatSec.getBoundingClientRect(), over = r.bottom - (c.bottom - 28);
  if (over > 0) chatSec.scrollTop += over;
}

function visibleKiroText(raw) {
  const value = String(raw || '');
  const startsWithNameTag = /^\s*<chat(?:_?name)?/i.test(value);
  const hasClosedNameTag = /<chat_name>[\s\S]*?<\/chat_name>/i.test(value);
  if (startsWithNameTag && !hasClosedNameTag) return '';
  return value.replace(/^\s*<chat_name>[\s\S]*?<\/chat_name>\s*/i, '').replace(/<chat_name>[\s\S]*?<\/chat_name>/ig, '').trimStart();
}

function userMessage(msg, index) {
  const row = document.createElement('div'); row.className = 'msg user'; row.dataset.i = index;
  row.innerHTML = `<div class="ustack">${sentAttachments(msg.attachments)}${msg.text ? `<div class="bubble">${renderMarkdown(msg.text, { widgets: false })}</div>` : ''}</div>`;
  messages.appendChild(row); return row;
}

function hydrate(root) {
  root.querySelectorAll('.widget[data-w]').forEach(w => {
    if (w.dataset.hydrated === '1') return;
    const arg = decodeURIComponent(w.dataset.arg || '');
    w.replaceChildren(renderWidget(w.dataset.w, arg, w.dataset.sub));
    w.dataset.hydrated = '1';
  });
}

function updateStreamingRich(rich, markup) {
  // Reaproveita widgets já montados para não reiniciar o iframe/animation a cada token SSE.
  const oldWidgets = new Map();
  rich.querySelectorAll('.widget[data-w][data-hydrated="1"]').forEach(widget => {
    const key = `${widget.dataset.w || ''}\u0000${widget.dataset.sub || ''}\u0000${widget.dataset.arg || ''}`;
    const queue = oldWidgets.get(key) || [];
    queue.push(widget); oldWidgets.set(key, queue);
  });
  const oldMiniHtmlStreams = new Map();
  rich.querySelectorAll('.minihtml-stream-code[data-minihtml-stream="true"]').forEach(block => {
    oldMiniHtmlStreams.set(block.dataset.streamKey || '', block);
  });

  const next = document.createElement('div');
  next.innerHTML = markup;

  next.querySelectorAll('.minihtml-stream-code[data-minihtml-stream="true"]').forEach(placeholder => {
    const previous = oldMiniHtmlStreams.get(placeholder.dataset.streamKey || '');
    if (!previous) return;
    const oldCode = previous.querySelector('code');
    const newCode = placeholder.querySelector('code');
    const viewport = previous.querySelector('pre');
    const scrollTop = viewport?.scrollTop || 0;
    if (oldCode && newCode) oldCode.textContent = newCode.textContent;
    if (viewport) viewport.scrollTop = scrollTop;
    placeholder.replaceWith(previous);
  });

  next.querySelectorAll('.widget[data-w]').forEach(placeholder => {
    const key = `${placeholder.dataset.w || ''}\u0000${placeholder.dataset.sub || ''}\u0000${placeholder.dataset.arg || ''}`;
    const queue = oldWidgets.get(key);
    const previous = queue?.shift();
    if (previous) placeholder.replaceWith(previous);
  });

  rich.replaceChildren(...next.childNodes);
  hydrate(rich);
}

function botMessage(md, {
  animate = false, thought = null, web = false, index = 0, kind = null,
  aiPending = false, aiResponse = null, aiError = null, aiErrorTitle = null, requestId = null
} = {}) {
  const row = document.createElement('div'); row.className = 'msg bot'; row.dataset.i = index;
  if (requestId) row.dataset.requestId = requestId;
  const origin = kind === 'math' || kind === 'chemistry' ? kind : null;
  const originIcon = origin === 'math' ? 'math.png' : 'flask-conical.png';
  const originLabel = origin === 'math'
    ? 'Este resultado não é uma resposta gerada por IA. É um cálculo rápido executado localmente pelo mecanismo matemático do QuimiBot.'
    : 'Este resultado foi calculado pelo mecanismo local de química do QuimiBot; não é uma resposta gerada por IA.';
  const aiSection = `${aiResponse ? `<section class="ai-response"><div class="ai-response-rich">${renderMarkdown(visibleKiroText(aiResponse))}</div></section>` : ''}${aiError ? `<section class="ai-pending ai-pending-error"><div class="busy-orb" aria-hidden="true">···</div><div class="ai-pending-title">${escapeHtml(aiErrorTitle || 'Não foi possível responder')}</div><div class="ai-pending-copy">${escapeHtml(aiError)}</div><button class="retry-btn retry-large fx" type="button" data-retry><img src="${IMG}retry.png" alt=""> Tentar novamente</button></section>` : ''}${!aiResponse && !aiError && aiPending ? `<section class="ai-pending" data-ai-placeholder role="status">${statusHtml(IMG + 'thinking_on.png', 'Kiro está digitando')}</section>` : ''}`;
  row.innerHTML = `<div class="avatar"><img src="${IMG}flask-conical.png" alt="" class="ic"></div>
    <div class="body">${(thought || web) ? `<div class="chips">${thought ? `<div class="thought"><img src="${IMG}thinking_on.png" alt="">Pensou por ${thought} s</div>` : ''}${web ? `<div class="thought"><img src="${IMG}globe.png" alt="" class="inv">Pesquisou na web</div>` : ''}</div>` : ''}<div class="rich">${renderMarkdown(md)}${aiSection}</div>
    <div class="actions">${origin ? `<div class="origin-wrap"><button class="origin-seal" type="button" aria-expanded="false" aria-label="Sobre este cálculo"><img src="${IMG}${originIcon}" alt="" class="ic"></button><div class="origin-note" role="status">${originLabel}</div></div>` : ''}<button class="copy-btn circle-btn fx" type="button" data-copy="msg" aria-label="Copiar resposta"><img src="${IMG}copy.png" alt="" class="ic"></button></div></div>`;
  row._raw = md + (aiResponse ? `\n\n${visibleKiroText(aiResponse)}` : '');
  row.dataset.kind = origin || '';
  const badgeImg = row.querySelector('.origin-seal img');
  if (badgeImg) badgeImg.addEventListener('error', () => badgeImg.closest('.origin-wrap')?.remove(), { once: true });
  const rich = row.querySelector('.rich'); hydrate(rich);
  messages.appendChild(row);
  if (aiResponse && !row.querySelector('[data-retry]')) row.querySelector('.actions')?.insertAdjacentHTML('beforeend', `<button class="retry-btn circle-btn fx" type="button" data-retry aria-label="Regenerar resposta"><img src="${IMG}retry.png" alt="" class="ic"></button>`);
  if (!animate) { row.classList.add('done'); return { row, done: Promise.resolve() }; }
  const units = prepareReveal(rich);
  // A revelação não deve alterar a posição de rolagem enquanto o usuário lê.
  const ctl = playReveal(units);
  row.addEventListener('pointerdown', () => ctl.skip(), { once: true });
  const done = ctl.done.then(() => { row.classList.add('done'); });
  return { row, done };
}

function waitingRow() {
  const row = document.createElement('div'); row.className = 'msg bot waiting';
  row.innerHTML = `<div class="avatar"><img src="${IMG}flask-conical.png" alt="" class="ic"></div><div class="body"><div class="wait-slot"><div class="dots"><img src="${IMG}waiting_response.gif" alt="Kiro está respondendo"></div></div></div>`;
  messages.appendChild(row); return row;
}
function kiroErrorTitle(message) {
  const value = String(message || '').toLowerCase();
  if (/kiro está ocupado|temporariamente sobrecarregado/.test(value)) return 'Kiro está ocupado';
  if (/cota|quota|limite de uso|limite diário|faturamento|saldo do projeto|grounding|http 429|resource_exhausted/.test(value)) return 'Limite de uso do Gemini';
  if (/filtro de segurança|bloqueou a resposta|blocked|safety/.test(value)) return 'Resposta bloqueada';
  if (/sem texto|sem fornecer texto|nenhum dos modelos.*texto|finishreason/.test(value)) return 'Gemini não retornou texto';
  return 'Não foi possível responder';
}

/** Mostra os status cinza (Pensando → Pesquisando na web) um após o outro; sem status, ficam os três pontinhos. */
async function runWaiting(row, steps, total, onStepComplete = null) {
  const slot = row.querySelector('.wait-slot');
  if (!steps.length) { await sleep(total); return; }
  const each = total / steps.length;
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    slot.innerHTML = statusHtml(step.icon, step.text);
    await sleep(each);
    // A execução local acontece depois que o estado "Calculando" ficou visível,
    // e antes de a interface avançar para a etapa de interpretação.
    if (typeof onStepComplete === 'function') await onStepComplete(step, i);
  }
}

// A integração futura com Gemini pode responder sem conhecer elementos internos
// da interface: basta disparar quimi:response com { requestId, text }.
const pendingAiRequests = new Map();
window.addEventListener('quimi:response', event => {
  const detail = event.detail || {};
  const requestId = String(detail.requestId || '');
  const pending = pendingAiRequests.get(requestId);
  if (!requestId || !pending) return;

  const { row, chat, record } = pending;
  const placeholder = row.querySelector('[data-ai-placeholder]');
  if (!placeholder) { pendingAiRequests.delete(requestId); return; }

  const answer = String(detail.text || '').trim();
  const errorText = String(detail.error || '').trim();
  if (answer) {
    const section = document.createElement('section');
    section.className = 'ai-response';
    section.innerHTML = `<div class="ai-response-rich">${renderMarkdown(visibleKiroText(answer))}</div>`;
    placeholder.replaceWith(section);
    hydrate(section);
    if (!row.querySelector('[data-retry]')) row.querySelector('.actions')?.insertAdjacentHTML('beforeend', `<button class="retry-btn circle-btn fx" type="button" data-retry aria-label="Tentar novamente"><img src="${IMG}retry.png" alt="" class="ic"></button>`);
    row._raw = `${row._raw || ''}\n\nInterpretação da IA:\n${answer}`;
    record.aiResponse = answer;
    record.aiPending = false;
  } else if (errorText) {
    const section = document.createElement('section');
    section.className = 'ai-pending ai-pending-error';
    const title = kiroErrorTitle(errorText);
    section.innerHTML = `<div class="busy-orb" aria-hidden="true">···</div><div class="ai-pending-title">${escapeHtml(title)}</div><div class="ai-pending-copy">${escapeHtml(errorText)}</div><button class="retry-btn retry-large fx" type="button" data-retry><img src="${IMG}retry.png" alt=""> Tentar novamente</button>`;
    placeholder.replaceWith(section);
    record.aiPending = false;
    record.aiError = errorText;
    record.aiErrorTitle = title;
  } else {
    return;
  }

  if (Number.isFinite(Number(detail.thoughtSeconds)) && Number(detail.thoughtSeconds) > 0) {
    const chips = row.querySelector('.chips') || document.createElement('div');
    chips.className = 'chips';
    chips.insertAdjacentHTML('beforeend', `<div class="thought"><img src="${IMG}thinking_on.png" alt="">Pensou por ${Math.round(Number(detail.thoughtSeconds))} s</div>`);
    if (!chips.parentNode) row.querySelector('.body')?.prepend(chips);
  }
  if (detail.web === true && !row.querySelector('.chips .thought img[src*="globe.png"]')) {
    const chips = row.querySelector('.chips') || document.createElement('div');
    chips.className = 'chips';
    chips.insertAdjacentHTML('beforeend', `<div class="thought"><img src="${IMG}globe.png" alt="" class="inv">Pesquisou na web</div>`);
    if (!chips.parentNode) row.querySelector('.body')?.prepend(chips);
  }

  Store.saveChat(chat);
  pendingAiRequests.delete(requestId);
});

// Ponte Gemini: streaming real, cancelamento e persistência do trecho efetivamente recebido.
const streamControllers = new Map();
window.addEventListener('quimi:request', async event => {
  const detail = event.detail || {};
  if (!detail.aiRequired || !detail.requestId) return;
  const pending = pendingAiRequests.get(detail.requestId);
  if (!pending) return;
  const controller = new AbortController();
  state.abortController = controller; state.activeRequest = detail.requestId;
  if (state.abortRequested) controller.abort();
  streamControllers.set(detail.requestId, controller);
  const row = pending.row, record = pending.record;
  let accumulated = '';
  const showText = value => {
    let section = row.querySelector('.ai-response');
    if (!section) {
      section = document.createElement('section'); section.className = 'ai-response';
      section.innerHTML = '<div class="ai-response-rich"></div>';
      row.querySelector('[data-ai-placeholder]')?.replaceWith(section);
    }
    const visible = visibleKiroText(value);
    updateStreamingRich(section.querySelector('.ai-response-rich'), renderMarkdown(visible));
    row._raw = (row._raw || '') + (row._streamStarted ? '' : '\n\n') ; row._streamStarted = true;
    row._raw = (row._baseRaw || '') + '\n\n' + visible;
    // O streaming atualiza o conteúdo sem puxar a conversa para o fim.
  };
  row._baseRaw = row._raw || '';
  try {
    await streamGemini({
      ...detail,
      chatTitle: pending.chat?.title || null
    }, pending, controller,
    text => { accumulated = text; showText(accumulated); },
    meta => {
      if (Array.isArray(meta.attachments) && pending.userMessage) {
        for (const uploaded of meta.attachments) {
          const attachment = pending.userMessage.attachments?.[Number(uploaded.index)];
          if (!attachment || !uploaded.uri || !uploaded.mimeType) continue;
          attachment.geminiFile = {
            uri: uploaded.uri, mimeType: uploaded.mimeType,
            keyIndex: uploaded.keyIndex, expirationTime: uploaded.expirationTime || null
          };
        }
        Store.saveChat(pending.chat);
      }
    });
    if (!accumulated.trim()) throw new Error('O streaming terminou sem texto nem um motivo informado pelo Gemini. Confira o log do servidor para identificar a resposta vazia.');
    record.aiResponse = accumulated; record.aiPending = false; record.text = record.text || '';
    const title = accumulated.match(/^\s*<chat_name>([\s\S]*?)<\/chat_name>/i)?.[1]?.trim();
    if (title && pending.chat && !pending.chat.title) { pending.chat.title = title.replace(/[<>]/g, '').slice(0, 52); pending.chat.name = pending.chat.title; }
    Store.saveChat(pending.chat);
    row.querySelector('[data-ai-placeholder]')?.remove();
    if (!row.querySelector('[data-retry]')) row.querySelector('.actions')?.insertAdjacentHTML('beforeend', `<button class="retry-btn circle-btn fx" type="button" data-retry aria-label="Tentar novamente"><img src="${IMG}retry.png" alt="" class="ic"></button>`);
  } catch (error) {
    if (error.name === 'AbortError') {
      const stoppedTitle = accumulated.match(/^\s*<chat_name>([\s\S]*?)<\/chat_name>/i)?.[1]?.trim();
      if (stoppedTitle && pending.chat && !pending.chat.title) { pending.chat.title = stoppedTitle.replace(/[<>]/g, '').slice(0, 52); pending.chat.name = pending.chat.title; }
      record.aiResponse = accumulated; record.aiPending = false; record.aiStopped = true;
      if (accumulated) showText(accumulated); else row.querySelector('[data-ai-placeholder]')?.remove();
      if (!row.querySelector('[data-retry]')) row.querySelector('.actions')?.insertAdjacentHTML('beforeend', `<button class="retry-btn circle-btn fx" type="button" data-retry aria-label="Regenerar resposta"><img src="${IMG}retry.png" alt="" class="ic"></button>`);
      Store.saveChat(pending.chat);
    } else {
      const failedTitle = kiroErrorTitle(error.message || '');
      const failedTitleTag = accumulated.match(/^\s*<chat_name>([\s\S]*?)<\/chat_name>/i)?.[1]?.trim();
      if (failedTitleTag && pending.chat && !pending.chat.title) { pending.chat.title = failedTitleTag.replace(/[<>]/g, '').slice(0, 52); pending.chat.name = pending.chat.title; }
      row.querySelector('[data-ai-placeholder]')?.remove();
      const panel = document.createElement('section'); panel.className = 'ai-pending ai-pending-error';
      panel.innerHTML = `<div class="busy-orb" aria-hidden="true">···</div><div class="ai-pending-title">${escapeHtml(failedTitle)}</div><div class="ai-pending-copy">${escapeHtml(error.message || 'Tente novamente em instantes.')}</div><button class="retry-btn retry-large fx" type="button" data-retry><img src="${IMG}retry.png" alt=""> Tentar novamente</button>`;
      row.querySelector('.rich')?.append(panel); record.aiResponse = accumulated; record.aiPending = false; record.aiError = error.message; record.aiErrorTitle = failedTitle; Store.saveChat(pending.chat);
    }
  } finally {
    streamControllers.delete(detail.requestId); pendingAiRequests.delete(detail.requestId);
    if (state.activeRequest === detail.requestId) { state.abortController = null; state.activeRequest = null; state.abortRequested = false; state.busy = false; state.answered = true; setPlaceholder(); syncInput(); }
  }
});

messages.addEventListener('click', e => {
  const retry = e.target.closest('[data-retry]');
  if (retry) {
    const row = retry.closest('.msg'), index = Number(row?.dataset.i), chat = state.chat;
    const record = chat?.msgs?.[index]; if (!record) return;
    const requestId = `qretry_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,8)}`;
    record.aiResponse = ''; record.aiPending = true; record.aiError = null; record.aiErrorTitle = null; delete record.aiStopped; Store.saveChat(chat);
    row.querySelectorAll('.ai-response, .ai-pending-error').forEach(section => section.remove());
    const placeholder = document.createElement('section'); placeholder.className = 'ai-pending'; placeholder.dataset.aiPlaceholder = ''; placeholder.setAttribute('role', 'status'); placeholder.innerHTML = statusHtml(IMG + 'thinking_on.png', 'Kiro está digitando');
    row.querySelector('.rich')?.append(placeholder);
    retry.remove(); state.busy = true; syncInput();
    const history = chat.msgs.slice(0, index);
    const userMessage = history.slice().reverse().find(message => message.role === 'user') || null;
    pendingAiRequests.set(requestId, {row, chat, record, userMessage});
    state.abortRequested = false; state.abortController = null; state.activeRequest = null;
    window.dispatchEvent(new CustomEvent('quimi:request', {detail:{requestId,text:userMessage?.text || '',history,files:userMessage?._files || [],aiRequired:true,thinkingLevel:record.thinkingLevel || 'medium',web:Boolean(record.web),jev:{...(record.jev || {}),retry:true},calculationRoute:record.calculationRoute,detectedTask:record.detectedTask,geminiModel:record.geminiModel || null,calculation:record.calculationText ? {text:record.calculationText} : null,chatTitle:chat.title || null}}));
    return;
  }
  const b = e.target.closest('.copy-btn'); if (!b) return;
  if (b.dataset.copy === 'code') copyText(b.closest('.scriptbox').querySelector('code').textContent);
  else { const row = b.closest('.msg'); copyText(toPlain(row._raw || row.innerText)); }
  b.classList.add('copied'); setTimeout(() => b.classList.remove('copied'), 900);
});

// O selo abre uma nota curta; qualquer outro toque fecha a informação.
document.addEventListener('click', e => {
  const trigger = e.target.closest('.origin-seal');
  const targetWrap = trigger?.closest('.origin-wrap');
  const wasOpen = targetWrap?.classList.contains('open') || false;
  messages.querySelectorAll('.origin-wrap.open').forEach(wrap => {
    wrap.classList.remove('open');
    wrap.querySelector('.origin-seal')?.setAttribute('aria-expanded', 'false');
  });
  if (targetWrap && !wasOpen) {
    targetWrap.classList.add('open');
    trigger.setAttribute('aria-expanded', 'true');
  }
});

/* ------------------------------------------------------------------ send / reply */
function ensureChat() {
  if (!state.chat) state.chat = { id: 'c' + Date.now().toString(36), ts: Date.now(), msgs: [] };
  return state.chat;
}
function enterChatMode() { home.hidden = true; chatSec.hidden = false; }

function commandAnswerKind(text) {
  const command = String(text).trim().match(/^\/([a-zá-ú]+)/i)?.[1]?.toLowerCase();
  if (!command) return null;
  if (['calc', 'calcular', 'calculadora', 'eq', 'equacao', 'equação', 'resolver', 'sistema', 'bhaskara', 'plot', 'grafico', 'gráfico', 'deriv', 'derivada', 'integral'].includes(command)) return 'math';
  if (['molar', 'massa', 'balance', 'balancear', 'elemento', 'element', 'atomo', 'átomo', 'tabela', 'periodica', 'periódica'].includes(command)) return 'chemistry';
  return null;
}

async function send(text, { source = null, prompt = null } = {}) {
  text = text.trim(); if ((!text && !state.pending.length) || state.busy) return;
  closeOverlays();
  const fromRect = source ? source.getBoundingClientRect() : null;
  const first = chatSec.hidden; if (first) enterChatMode();
  state.userScrolled = false; state.busy = true; state.abortRequested = false; state.abortController = null; state.activeRequest = null;

  const files = state.pending.slice(), attachments = files.map(toStored);
  state.pending = []; renderTray();
  const webManual = state.web;
  const chat = ensureChat();
  const msg = { role: 'user', text, attachments, prompt, ts: Date.now(), web: webManual };
  // Mantém os objetos File apenas em memória para permitir retry sem persistir
  // binários enormes no localStorage. O histórico guarda só o URI do Gemini.
  Object.defineProperty(msg, '_files', {
    value: files.map((attachment, index) => ({ file: attachment.file, index })).filter(entry => entry.file),
    configurable: true
  });
  chat.msgs.push(msg); chat.ts = msg.ts; Store.saveChat(chat);
  const requestHistory = chat.msgs.slice();
  syncInput();

  const row = userMessage(msg, chat.msgs.length - 1);
  const bubble = row.querySelector('.bubble');
  if (fromRect && bubble) { // o label "vira" a mensagem do usuário
    const to = bubble.getBoundingClientRect();
    bubble.animate([{ transformOrigin: 'top left', transform: `translate(${fromRect.left - to.left}px, ${fromRect.top - to.top}px) scale(${fromRect.width / to.width}, ${fromRect.height / to.height})`, opacity: .55 }, { transformOrigin: 'top left', transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.2,.9,.25,1)' });
  } else row.querySelector('.ustack').classList.add('pop');
  scrollBottom(!first);

  // Comandos de barra seguem seu fluxo original e não passam pelo JEV.
  // Com anexos, até comandos e contas simples seguem para IA para que o Gemini
  // realmente receba e interprete os arquivos selecionados.
  const cmd = files.length ? false : isCommand(text);
  const automaticTask = files.length || cmd ? null : detectAutomaticPayload(text);
  // Expressões e sistemas matemáticos puros, já resolvíveis localmente,
  // não precisam da classificação JEV (nem da triagem de pesquisa na web).
  // Controles explícitos do usuário continuam podendo solicitar IA/pesquisa.
  const pureMathFastPath = !files.length && !cmd && !webManual && !state.thinking && isPureDirectMathInput(text, automaticTask);
  const wait = waitingRow(); scrollBottom();

  // Cada etapa JEV recebe os dois controles explícitos desta mensagem.
  const userPreferences = { thinking: state.thinking, web: webManual };
  const jevContext = {
    history: requestHistory,
    userPreferences,
    userRequestedThinking: state.thinking,
    userRequestedWeb: webManual
  };
  const webPromise = (cmd || pureMathFastPath) ? Promise.resolve(false) : shouldSearchWeb(text, {
    manual: webManual,
    context: jevContext,
    userRequestedThinking: state.thinking,
    userRequestedWeb: webManual
  });
  const jevPromise = pureMathFastPath
    ? Promise.resolve({ decision: 'direct_calculation', category: 'direct_calculation', source: 'local-math-fast-path', userPreferences })
    : automaticTask && !cmd
      ? classifyCalculationIntent(text, automaticTask, {
          userRequestedThinking: state.thinking,
          userRequestedWeb: webManual,
          userPreferences
        })
      : Promise.resolve(null);
  const [useWeb, jevDecision] = await Promise.all([webPromise, jevPromise]);

  // Só pedimos um nível de pensamento se a resposta realmente seguirá para IA.
  const calculationRoute = jevDecision?.decision || (automaticTask ? 'not_classified' : null);
  const needsAi = !cmd && (!automaticTask || ['calculate_then_ai', 'needs_ai_interpretation'].includes(calculationRoute));
  const thinkingDecision = needsAi
    ? await classifyThinkingLevel(text, {
        userRequestedThinking: state.thinking,
        userRequestedWeb: webManual,
        userPreferences,
        calculationDecision: calculationRoute
      })
    : { level: 'none', category: 'no_thinking', source: cmd ? 'slash-command-bypass' : 'local-calculation', userPreferences };
  const geminiModel = document.documentElement.dataset.geminiModel || (thinkingDecision.level === 'advanced' ? 'gemini-4-carbon' : thinkingDecision.level === 'medium' ? 'gemini-3.8-flash' : 'gemini-3.5-flash-lite');
  const geminiThinking = mapThinkingLevelToGemini(thinkingDecision.level, geminiModel, 'generateContent');

  const shouldRunLocalFirst = !cmd && automaticTask && ['direct_calculation', 'calculate_then_ai'].includes(calculationRoute);
  const directLocal = calculationRoute === 'direct_calculation';
  let localCalculation = null;
  const steps = [];
  if (shouldRunLocalFirst) {
    steps.push({ id: 'calculation', icon: IMG + (automaticTask.kind === 'chemistry' ? 'flask-conical.png' : 'thinking_on.png'), text: 'Calculando' });
  }
  // Este status descreve o funil de interpretação de um conteúdo matemático
  // ou químico identificado pelo detector automático. Em conversa geral, a IA
  // pode responder normalmente, mas não mostramos uma etapa que sugira cálculo.
  const hasMathOrChemistryTask = Boolean(automaticTask && ['math', 'chemistry'].includes(automaticTask.kind));
  const showCalculationInterpretationStep = needsAi && hasMathOrChemistryTask;
  if (showCalculationInterpretationStep) {
    steps.push({ id: 'ai', icon: IMG + 'thinking_on.png', text: 'Preparando interpretação' });
  }
  if (!cmd && useWeb) steps.push({ id: 'web', icon: IMG + 'globe.png', text: 'Preparando pesquisa na web' });

  await sleep(180);
  const ms = cmd ? rnd(900, 1700) : directLocal ? rnd(650, 1050) : rnd(1800, 3000);
  await runWaiting(wait, steps, ms, async step => {
    if (step.id === 'calculation') {
      try { localCalculation = executeAutomaticPayload(automaticTask); }
      catch (error) {
        localCalculation = { kind: automaticTask?.kind || 'math', text: `Não foi possível executar o cálculo local: ${String(error?.message || error)}` };
      }
    }
  });
  wait.remove();

  const hasLocalResult = Boolean(localCalculation?.text);
  const hybridPending = calculationRoute === 'calculate_then_ai' && hasLocalResult;
  const automaticResult = hasLocalResult && (directLocal || hybridPending) ? localCalculation : null;
  const eli5 = /\beli5\b/i.test(text);
  const md = cmd ? runCommand(text) : automaticResult ? buildAutomaticReply(automaticResult) : (needsAi ? '' : introMessage({ eli5 }));
  const answerKind = automaticResult?.kind || (cmd ? commandAnswerKind(text) : null);
  const requestId = `qreq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  const assistantRecord = {
    role: 'assistant', text: md, ts: Date.now(),
    ...(answerKind ? { kind: answerKind } : {}),
    ...(needsAi ? { aiPending: true, requestId, thinkingLevel: thinkingDecision.level, web: Boolean(useWeb),
      calculationRoute, detectedTask: automaticTask, geminiModel,
      jev: { calculation: jevDecision, thinking: thinkingDecision }, ...(hybridPending ? { calculationText: localCalculation.text } : {}) } : {})
  };
  chat.msgs.push(assistantRecord); Store.saveChat(chat);

  const { row: answerRow, done } = botMessage(md, {
    animate: true,
    index: chat.msgs.length - 1,
    kind: answerKind,
    web: !cmd && useWeb,
    aiPending: needsAi,
    requestId: needsAi ? requestId : null
  });
  if (needsAi) pendingAiRequests.set(requestId, { row: answerRow, chat, record: assistantRecord, userMessage: msg });

  // A API Gemini recebe todas as rotas encaminhadas pelo Jev.
  window.dispatchEvent(new CustomEvent('quimi:request', { detail: {
    requestId,
    text,
    files: msg._files,
    web: useWeb,
    thinking: thinkingDecision.level !== 'none',
    thinkingRequestedByUser: state.thinking,
    webRequestedByUser: webManual,
    userPreferences,
    jev: { calculation: jevDecision, thinking: thinkingDecision },
    calculationRoute,
    detectedTask: automaticTask,
    calculationIntent: automaticTask?.kind === 'chemistry' ? (automaticTask.queryType || automaticTask.operation || null) : null,
    promptFiles: [
      ...(Array.isArray(jevDecision?.promptFiles) ? jevDecision.promptFiles : []),
      ...(Array.isArray(jevDecision?.prompt_files) ? jevDecision.prompt_files : []),
      ...(Array.isArray(thinkingDecision?.promptFiles) ? thinkingDecision.promptFiles : []),
      ...(Array.isArray(thinkingDecision?.prompt_files) ? thinkingDecision.prompt_files : [])
    ],
    agentInstructions: [
      ...(Array.isArray(jevDecision?.agentInstructions) ? jevDecision.agentInstructions : []),
      ...(Array.isArray(jevDecision?.agent_instructions) ? jevDecision.agent_instructions : []),
      ...(Array.isArray(thinkingDecision?.agentInstructions) ? thinkingDecision.agentInstructions : []),
      ...(Array.isArray(thinkingDecision?.agent_instructions) ? thinkingDecision.agent_instructions : [])
    ],
    aiRequired: needsAi,
    aiPlaceholder: needsAi,
    thinkingLevel: thinkingDecision.level,
    geminiModel,
    geminiThinking,
    calculation: localCalculation,
    calculationResult: localCalculation?.text || null,
    history: requestHistory
  } }));

  await done;
  state.answered = true; setPlaceholder(); if (!needsAi) state.busy = false; syncInput();
}
window.addEventListener('quimi:send', e => send(String(e.detail)));

/* ------------------------------------------------------------------ chats / history */
function resetChatView() { dropEdit(); state.pending = []; renderTray(); messages.innerHTML = ''; state.chat = null; state.busy = false; state.answered = false; setPlaceholder(); }
function newChat() {
  if (state.busy) return;
  resetChatView(); renderHome(); closeOverlays(); input.value = ''; syncInput();
}
function openChat(id) {
  const c = Store.getChat(id); if (!c || state.busy) return;
  resetChatView(); state.chat = c; enterChatMode();
  c.msgs.forEach((m, i) => {
    if (m.role === 'user') userMessage(m, i);
    else {
      const rendered = botMessage(m.text, { index: i, web: Boolean(m.web), kind: m.kind || null, aiPending: Boolean(m.aiPending), aiResponse: m.aiResponse || null, aiError: m.aiError || null, aiErrorTitle: m.aiErrorTitle || null, requestId: m.requestId || null });
      if (m.aiPending && m.requestId) {
        const userMessage = c.msgs.slice(0, i).reverse().find(message => message.role === 'user') || null;
        pendingAiRequests.set(m.requestId, { row: rendered.row, chat: c, record: m, userMessage });
      }
    }
  });
  state.answered = c.msgs.some(m => m.role === 'assistant'); setPlaceholder();
  closeOverlays(); requestAnimationFrame(() => scrollBottom(false));
}
const dayLabel = ts => {
  const d = new Date(ts), n = new Date(), t = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const diff = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  return `${diff === 0 ? 'Hoje' : diff === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}, ${t}`;
};
function renderHistory() {
  const q = $('#hist-search').value.trim().toLowerCase(), list = $('#hist-list');
  const chats = Store.listChats().filter(c => !q || c.msgs.some(m => m.text.toLowerCase().includes(q)));
  if (!chats.length) { list.innerHTML = `<div class="hist-empty">${q ? 'Nada encontrado' : 'Suas conversas aparecem aqui'}</div>`; return; }
  list.innerHTML = chats.map(c => `<button class="hist-item fx${state.chat && state.chat.id === c.id ? ' active' : ''}" data-id="${c.id}" type="button"><span class="hi-dot"></span><span class="hi-main"><b>${escapeHtml(c.title || dayLabel(c.ts))}</b><small>${c.title ? dayLabel(c.ts) + ' · ' : ''}${c.msgs.length} mensage${c.msgs.length === 1 ? 'm' : 'ns'}</small></span></button>`).join('');
}
$('#hist-list').addEventListener('click', e => { const b = e.target.closest('.hist-item'); if (b) openChat(b.dataset.id); });
$('#hist-search').addEventListener('input', renderHistory);
$('#btn-new').addEventListener('click', newChat);

/* ------------------------------------------------------------------ drawer / sheet */
function openDrawer() { renderHistory(); app.classList.add('drawer-open'); $('#drawer').setAttribute('aria-hidden', 'false'); input.blur(); }
function closeOverlays() { closeMsgMenu(); app.classList.remove('drawer-open', 'sheet-open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#sheet').setAttribute('aria-hidden', 'true'); }
$('#btn-history').addEventListener('click', openDrawer);
$('#scrim').addEventListener('click', closeOverlays);
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeOverlays(); if (state.edit) cancelEdit(); } });

$('#tools').innerHTML = COMMANDS.map(c => `<button class="tool fx" type="button" data-cmd="${c.cmd}"><span class="tool-ic">${c.icon}</span><span class="tool-t"><b>${c.title}</b><small>${escapeHtml(c.hint)}</small></span></button>`).join('');
btnPlus.addEventListener('click', () => { const open = app.classList.toggle('sheet-open'); $('#sheet').setAttribute('aria-hidden', String(!open)); input.blur(); });
$('#tools').addEventListener('click', e => {
  const b = e.target.closest('.tool'); if (!b) return; const c = COMMANDS.find(x => x.cmd === b.dataset.cmd);
  closeOverlays();
  if (c.auto) { send(c.cmd); return; }
  input.value = c.cmd + ' '; syncInput(); input.focus(); input.setSelectionRange(input.value.length, input.value.length);
});


/* ------------------------------------------------------------------ anexos + bandeja */
function renderTray() {
  const tray = $('#tray'), box = $('#tray-scroll');
  const show = state.pending.length > 0 || state.web;
  tray.hidden = !show;
  box.innerHTML = state.pending.map(trayItem).join('')
    + (state.web ? `<button class="web-pill fx" type="button" data-web-off="1"><img src="${IMG}globe.png" alt="" class="ic">Web<img src="${IMG}X.png" alt="" class="ic x"></button>` : '')
    + (state.pending.length ? `<button id="tray-plus" class="circle-btn t-plus fx" type="button" aria-label="Adicionar mais"><img src="${IMG}plus.png" alt="" class="ic"></button>` : '');
  syncInput();
}
async function addFiles(list) {
  for (const f of [...list]) {
    if (state.pending.length >= MAX_ATTACHMENTS) { toast(`Máximo de ${MAX_ATTACHMENTS} anexos`); break; }
    const a = fileInfo(f);
    if (a.kind === 'image') { a.thumb = await makeThumb(f); if (!a.thumb) a.kind = 'file'; }
    state.pending.push(a);
  }
  renderTray(); const sc = $('#tray-scroll'); sc.scrollTo({ left: sc.scrollWidth, behavior: 'smooth' });
}
$('#btn-media').addEventListener('click', () => $('#file-media').click());
$('#btn-file').addEventListener('click', () => $('#file-any').click());
for (const id of ['#file-media', '#file-any']) $(id).addEventListener('change', e => { if (e.target.files.length) { addFiles(e.target.files); closeOverlays(); } e.target.value = ''; });
$('#tray-scroll').addEventListener('click', e => {
  const rm = e.target.closest('.t-x'); if (rm) { state.pending = state.pending.filter(a => a.id !== rm.dataset.remove); renderTray(); return; }
  if (e.target.closest('[data-web-off]')) { setWeb(false); return; }
  if (e.target.closest('#tray-plus')) $('#file-any').click();
});
function setWeb(on) { state.web = on; $('#web-switch').setAttribute('aria-checked', on); $('#web-row').classList.toggle('on', on); renderTray(); }
$('#web-row').addEventListener('click', () => setWeb(!state.web));
$('#web-row').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setWeb(!state.web); } });

/* ------------------------------------------------------------------ segurar mensagem → menu */
const fmtMsgDate = ts => {
  const d = new Date(ts), n = new Date(), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  const diff = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  return `${diff === 0 ? 'Hoje' : diff === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')}, ${t}`;
};
let lp = null;
const cancelLp = () => { if (lp) { clearTimeout(lp.t); lp.el.classList.remove('pressing'); lp = null; } };
messages.addEventListener('pointerdown', e => {
  const el = e.target.closest('.msg.user .ustack'); if (!el || state.busy || state.edit) return;
  el.classList.add('pressing');
  lp = { el, x: e.clientX, y: e.clientY, t: setTimeout(() => { const t = lp.el; cancelLp(); navigator.vibrate?.(10); openMsgMenu(t); }, 430) };
});
messages.addEventListener('pointermove', e => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) cancelLp(); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => messages.addEventListener(t, cancelLp));
messages.addEventListener('scroll', cancelLp, { passive: true });
messages.addEventListener('contextmenu', e => { const el = e.target.closest('.msg.user .ustack'); if (el) { e.preventDefault(); if (!state.busy && !state.edit) openMsgMenu(el); } });

let menuIndex = -1;
function openMsgMenu(el) {
  const row = el.closest('.msg'); menuIndex = +row.dataset.i; const msg = state.chat?.msgs[menuIndex]; if (!msg) return;
  const r = el.getBoundingClientRect(), menu = $('#msgmenu'), scrim = $('#menu-scrim');
  scrim.innerHTML = `<div class="ghost" style="left:${r.left}px;top:${r.top}px;width:${r.width}px">${el.innerHTML}</div>`;
  menu.innerHTML = `<div class="mm-date">${fmtMsgDate(msg.ts || state.chat.ts)}</div>
    <button class="mm-btn fx" data-act="edit" type="button"><span>Editar mensagem</span><img src="${IMG}pencil.png" alt="" class="ic"></button>
    <button class="mm-btn fx" data-act="copy" type="button"><span>Copiar mensagem</span><img src="${IMG}copy.png" alt="" class="ic"></button>`;
  const W = 244, vv = window.visualViewport, vh = vv ? vv.height : innerHeight, vw = innerWidth;
  const left = Math.min(Math.max(12, r.right - W), vw - W - 12);
  let top = r.bottom + 10; if (top + 150 > vh - 12) top = Math.max(12, r.top - 150 - 10);
  menu.style.cssText = `left:${left}px;top:${top}px;width:${W}px`;
  app.classList.add('menu-open'); input.blur();
}
function closeMsgMenu() { app.classList.remove('menu-open'); menuIndex = -1; }
$('#menu-scrim').addEventListener('click', closeMsgMenu);
$('#msgmenu').addEventListener('click', e => {
  const b = e.target.closest('.mm-btn'); if (!b) return; const i = menuIndex; const msg = state.chat?.msgs[i]; closeMsgMenu(); if (!msg) return;
  if (b.dataset.act === 'copy') copyText(msg.text || ''); else startEdit(i);
});

/* ------------------------------------------------------------------ editar mensagem */
function startEdit(i) {
  if (state.busy || !state.chat) return; const msg = state.chat.msgs[i]; if (!msg) return;
  state.edit = { i, draft: input.value, pending: state.pending.slice() };
  messages.querySelectorAll('.msg').forEach(r => { const k = +r.dataset.i; r.classList.toggle('edit-hidden', k > i); r.classList.toggle('editing', k === i); });
  state.pending = (msg.attachments || []).map((a, k) => ({ ...a, id: 'r' + Date.now().toString(36) + k, restored: true }));
  $('#edit-bar').hidden = false; app.classList.add('editing-mode');
  input.value = msg.text || ''; renderTray(); syncInput(); input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  scrollBottom(false);
}
function dropEdit() { // sai do modo edição sem restaurar nada (usado ao trocar de conversa)
  state.edit = null; $('#edit-bar').hidden = true; app.classList.remove('editing-mode');
  messages.querySelectorAll('.edit-hidden, .editing').forEach(r => r.classList.remove('edit-hidden', 'editing'));
}
function cancelEdit() { // X: volta exatamente ao estado anterior
  if (!state.edit) return; const { draft, pending } = state.edit;
  dropEdit(); state.pending = pending; input.value = draft; renderTray(); syncInput(); input.blur();
  scrollBottom(false);
}
function commitEdit() { // Enter: apaga esta mensagem e todas as seguintes; depois o Kiro é chamado de novo
  const { i } = state.edit, chat = state.chat;
  chat.msgs.length = i; Store.saveChat(chat);
  [...messages.children].forEach(r => { if (+r.dataset.i >= i) r.remove(); });
  dropEdit(); state.answered = chat.msgs.some(m => m.role === 'assistant'); setPlaceholder();
}
$('#btn-edit-x').addEventListener('click', cancelEdit);

// gestos: arrastar da borda esquerda abre; arrastar o menu para a esquerda fecha
let tx = 0, ty = 0, tracking = false;
document.addEventListener('touchstart', e => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; tracking = true; }, { passive: true });
document.addEventListener('touchend', e => {
  if (!tracking) return; tracking = false; const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty;
  if (Math.abs(dy) > 50 || Math.abs(dx) < 70) return;
  if (dx > 0 && tx < 26 && !app.classList.contains('drawer-open')) openDrawer();
  else if (dx < 0 && app.classList.contains('drawer-open')) closeOverlays();
}, { passive: true });


/* ------------------------------------------------------------------ sugestões contextuais (matemática / química) */
const sgBar = $('#suggest-bar'), sgRow = $('#sg-row'), sgMore = $('#sg-more');
const sg = { items: [], expanded: false, key: '' };
const CTX_LABEL = { quimica: '🧪 Química', matematica: '📐 Matemática' };
const chipHtml = (it, i) => `<button class="sg-chip fx tone-${it.tone || 'symbol'}" type="button" data-i="${i}"><span class="sg-l">${it.label}</span>${it.hint ? `<small>${it.hint}</small>` : ''}</button>`;

function refreshSuggestions() {
  const res = analyze(input.value);
  if (!res) { sg.items = []; sg.key = ''; sgBar.hidden = true; return; }
  const key = res.context + '|' + res.items.map(i => i.label + (i.insert || i.replaceWith || i.to || '')).join('¦');
  sgBar.hidden = false; if (key === sg.key) return; sg.key = key; sg.items = res.items;
  const visible = sg.expanded ? res.items : res.items.filter(i => !i.expandedOnly);
  let html = `<span class="sg-ctx">${CTX_LABEL[res.context]}</span>`, group = '';
  res.items.forEach((it, i) => {
    if (!sg.expanded && it.expandedOnly) return;
    if (sg.expanded && it.group !== group) { group = it.group; html += `<span class="sg-group">${group}</span>`; }
    html += chipHtml(it, i);
  });
  void visible; sgRow.innerHTML = html;
  sgMore.hidden = !res.items.some(i => i.expandedOnly);
}
function setExpanded(on) {
  sg.expanded = on; sg.key = ''; sgBar.classList.toggle('expanded', on); sgMore.setAttribute('aria-expanded', on); refreshSuggestions();
}
sgMore.addEventListener('click', () => setExpanded(!sg.expanded));
// não rouba o foco do teclado ao tocar numa sugestão
sgBar.addEventListener('pointerdown', e => { if (e.target.closest('.sg-chip, .sg-more')) e.preventDefault(); });
sgRow.addEventListener('click', e => {
  const b = e.target.closest('.sg-chip'); if (!b) return; const it = sg.items[+b.dataset.i]; if (!it) return;
  if (it.kind === 'insert') {
    const v = input.value, s0 = input.selectionStart ?? v.length, e0 = input.selectionEnd ?? s0;
    input.value = v.slice(0, s0) + it.insert + v.slice(e0);
    const pos = s0 + it.insert.length - (it.back || 0); input.setSelectionRange(pos, pos);
  } else if (it.kind === 'replace') {
    input.value = it.replaceWith; input.setSelectionRange(input.value.length, input.value.length);
  } else if (it.kind === 'fix') { // conserto opcional: só troca o trecho errado
    const re = new RegExp(`(?<![A-Za-z0-9])${it.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`, 'g');
    input.value = input.value.replace(re, it.to);
  }
  input.focus(); syncInput();
});

/* ------------------------------------------------------------------ start */
setThinking(state.thinking, false);
setPlaceholder(); syncInput(); renderHome();
