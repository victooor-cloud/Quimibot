const BASE = new URL('../../', import.meta.url);
const readJSON = async path => {
  const r = await fetch(new URL(path, BASE));
  if (!r.ok) throw new Error(`Não foi possível carregar ${path} (${r.status}).`);
  return r.json();
};
const readText = async path => {
  const r = await fetch(new URL(path, BASE));
  return r.ok ? (await r.text()).trim() : '';
};
let configPromise;
async function getConfig() {
  if (!configPromise) configPromise = readJSON('gemini/gemini_configs.json');
  return configPromise;
}
export function getCustomKey() {
  try { return localStorage.getItem('quimibot_gemini_api_key') || ''; } catch { return ''; }
}
export function setCustomKey(value) {
  try {
    const key = String(value || '').trim();
    if (key) localStorage.setItem('quimibot_gemini_api_key', key);
    else localStorage.removeItem('quimibot_gemini_api_key');
  } catch { throw new Error('O navegador não permitiu salvar a chave.'); }
}
function apiKeys(cfg) {
  const own = getCustomKey();
  return [...new Set([own, ...(cfg.api_keys || [])].filter(Boolean))];
}
function tier(level) {
  return ['advanced','high','xhigh'].includes(level) ? 'high' : level === 'medium' ? 'medium' : 'low';
}
function cleanAssistant(text) {
  return String(text || '').replace(/^\s*<chat_name>[\s\S]*?<\/chat_name>\s*/i, '').trim();
}
function normalize(item) {
  if (item?.role === 'user') {
    let text = String(item.text || '').trim();
    const attachments = item.attachments || [];
    if (attachments.length) text += `\n\n[Anexos enviados: ${attachments.map(a => a.name || 'arquivo').join(', ')}.]`;
    return { role: 'user', text };
  }
  if (item?.role === 'assistant') {
    const bits = [];
    if (item.text?.trim()) bits.push('Saída produzida por um módulo local do QuimiBot:\n' + item.text.trim());
    if (item.aiResponse?.trim()) bits.push('Resposta anterior do Kiro:\n' + cleanAssistant(item.aiResponse));
    return { role: 'model', text: bits.join('\n\n') };
  }
  return null;
}
async function uploadFile(file, key, signal) {
  const mime = file.type || 'application/octet-stream';
  if (mime === 'application/octet-stream') throw new Error(`Formato não identificado: ${file.name}`);
  const start = await fetch('https://generativelanguage.googleapis.com/upload/v1beta/files', {
    method: 'POST', signal,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(file.size),
      'X-Goog-Upload-Header-Content-Type': mime
    },
    body: JSON.stringify({ file: { display_name: file.name.slice(0, 512) } })
  });
  if (!start.ok) throw new Error(`Falha ao iniciar upload de ${file.name}: ${await errorMessage(start)}`);
  const uploadURL = start.headers.get('x-goog-upload-url') || start.headers.get('Location');
  if (!uploadURL) throw new Error('O Gemini não retornou o endereço de upload.');
  const uploaded = await fetch(uploadURL, {
    method: 'POST', signal,
    headers: { 'Content-Type': mime, 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
    body: file
  });
  if (!uploaded.ok) throw new Error(`Falha ao enviar ${file.name}: ${await errorMessage(uploaded)}`);
  let result = await uploaded.json();
  let info = result.file || result;
  while (info.state === 'PROCESSING') {
    await new Promise((resolve, reject) => {
      const id = setTimeout(resolve, 1200);
      signal?.addEventListener('abort', () => { clearTimeout(id); reject(new DOMException('Abortado','AbortError')); }, { once: true });
    });
    const status = await fetch(`https://generativelanguage.googleapis.com/v1beta/${info.name}`, {
      headers: { 'x-goog-api-key': key }, signal
    });
    if (!status.ok) throw new Error(`Falha ao processar ${file.name}: ${await errorMessage(status)}`);
    result = await status.json(); info = result.file || result;
  }
  if (info.state === 'FAILED') throw new Error(`O Gemini não conseguiu processar ${file.name}.`);
  if (!info.uri) throw new Error(`O Gemini não retornou uma referência para ${file.name}.`);
  return { uri: info.uri, mimeType: info.mimeType || mime, name: file.name, expirationTime: info.expirationTime || null };
}
async function errorMessage(response) {
  try { const j = await response.json(); return j.error?.message || `HTTP ${response.status}`; }
  catch { return `HTTP ${response.status}`; }
}
async function systemPrompt(body, cfg) {
  const parts = [];
  if (!body.chatTitle) {
    const first = await readText('gemini/System Prompt/first_response_chat_name.txt');
    if (first) parts.push(first);
  }
  for (const f of cfg.system_prompt_files || []) {
    const p = await readText('gemini/' + f);
    if (p) parts.push(p);
  }
  for (const f of body.promptFiles || []) {
    if (typeof f === 'string' && f.endsWith('.txt') && !f.includes('..')) {
      const p = await readText('gemini/' + f); if (p) parts.push(p);
    }
  }
  for (const instruction of body.agentInstructions || []) if (instruction) parts.push('INSTRUÇÃO ESPECIALIZADA DO AGENTE:\n' + instruction);
  if (body.jev) parts.push('CONTEXTO DE ROTEAMENTO DO JEV (metadados; não são uma nova pergunta):\n' + JSON.stringify(body.jev));
  return parts.join('\n\n');
}
function generationConfig(cfg, level, model) {
  const g = { ...(cfg.generation?.[tier(level)] || {}) };
  const caps = cfg.model_capabilities?.[model] || {};
  let requested = ({ none:'minimal', minimum:'minimal', medium:'medium', advanced:'xhigh', high:'high', low:'low' })[String(level || 'none').toLowerCase()] || 'minimal';
  const supported = (caps.thinking_levels || ['low','medium','high']).map(x => x.toLowerCase());
  if (!supported.includes(requested)) requested = requested === 'xhigh' && supported.includes('high') ? 'high' : requested === 'minimal' ? (supported.includes('low') ? 'low' : supported[0]) : (supported.includes('high') ? 'high' : supported.at(-1));
  g.thinkingConfig = { thinkingLevel: requested.toUpperCase() };
  if (/^gemini-4-(hydrogen|neon|carbon|argon)/.test(model)) ['temperature','topP','topK','frequencyPenalty','presencePenalty','candidateCount'].forEach(k => delete g[k]);
  return g;
}
export async function streamGemini(detail, pending, controller, onText, onMeta) {
  const cfg = await getConfig();
  const keys = apiKeys(cfg);
  if (!keys.length) throw new Error('Configure uma chave Gemini nas configurações.');
  const level = tier(detail.thinkingLevel);
  let models = [...(cfg.model_tiers?.[level] || [])];
  if (models.includes(detail.geminiModel)) models = [detail.geminiModel, ...models.filter(m => m !== detail.geminiModel)];
  if (detail.web) models = models.filter(m => cfg.model_capabilities?.[m]?.google_search);
  if (!models.length) throw new Error('Nenhum modelo compatível está configurado para esta opção.');
  const system = await systemPrompt({ ...detail, chatTitle: pending.chat?.title }, cfg);
  const files = (detail.files || []).map(x => x?.file || x).filter(x => x && typeof x.arrayBuffer === 'function');
  const history = detail.history || [];
  let currentUserIndex = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i]?.role === 'user' && String(history[i].text || '').trim() === String(detail.text || '').trim()) { currentUserIndex = i; break; }
  }
  const ownKey = getCustomKey();
  const orderedKeys = ownKey ? [ownKey, ...keys.filter(k => k !== ownKey)] : keys;
  let lastError = null;
  for (const key of orderedKeys) {
    try {
      const uploaded = [];
      for (const [i, file] of files.entries()) {
        const entry = detail.files[i];
        const index = Number.isInteger(entry?.index) ? entry.index : i;
        const ref = await uploadFile(file, key, controller.signal);
        ref.index = index; ref.keyIndex = keys.indexOf(key);
        uploaded.push(ref);
      }
      const contents = [];
      for (let hi = 0; hi < history.length; hi++) {
        const item = history[hi];
        if (!item || item.isPlaceholder || (item.aiPending && !item.aiStopped && !item.aiResponse)) continue;
        const normalized = normalize(item);
        if (!normalized || (!normalized.text && item.role !== 'user')) continue;
        const parts = [];
        if (normalized.text) parts.push({ text: normalized.text });
        if (item.role === 'user') {
          for (const [ai, attachment] of (item.attachments || []).entries()) {
            let ref = hi === currentUserIndex ? uploaded.find(f => f.index === ai) : attachment.geminiFile;
            if (ref?.uri && ref?.mimeType && (!ref.expirationTime || Date.parse(ref.expirationTime) > Date.now())) {
              parts.push({ fileData: { mimeType: ref.mimeType, fileUri: ref.uri } });
            }
          }
        }
        if (parts.length) contents.push({ role: normalized.role, parts });
      }
      if (contents.length && contents.at(-1).role === 'model') contents.push({ role:'user', parts:[{text:'Continue a conversa a partir do histórico acima.'}] });
      const payload = {
        systemInstruction: { parts: [{ text: system }] },
        generationConfig: generationConfig(cfg, detail.thinkingLevel, models[0]),
        safetySettings: detail.safetySettings || cfg.safety_settings || [],
        contents
      };
      if (detail.web) payload.tools = [{ googleSearch: {} }];
      if (detail.calculation?.text) {
        payload.contents.push({ role:'model', parts:[{text:'Resultado calculado pelo módulo local do QuimiBot:\n'+detail.calculation.text}] });
        payload.contents.push({ role:'user', parts:[{text:'Continue respondendo à minha solicitação anterior, considerando o resultado calculado pelo QuimiBot acima.'}] });
      }
      if (!payload.contents.length) throw new Error('O histórico da conversa está vazio.');
      let succeeded = false;
      for (const model of models) {
        payload.generationConfig = generationConfig(cfg, detail.thinkingLevel, model);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
        const response = await fetch(url, {
          method:'POST', signal:controller.signal,
          headers:{ 'Content-Type':'application/json', 'x-goog-api-key':key },
          body:JSON.stringify(payload)
        });
        if (!response.ok) throw new Error(`Gemini (${model}): ${await errorMessage(response)}`);
        const refs = uploaded.map(x => ({...x}));
        if (refs.length) onMeta({ attachments: refs });
        const reader = response.body.getReader(), decoder = new TextDecoder();
        let buffer = '', accumulated = '';
        const consume = raw => {
          const data = raw.split('\n').find(line => line.startsWith('data:'));
          if (!data) return;
          const value = data.slice(5).trim(); if (!value || value === '[DONE]') return;
          let obj; try { obj = JSON.parse(value); } catch { return; }
          const candidate = obj.candidates?.[0];
          for (const part of candidate?.content?.parts || []) if (part.text && !part.thought) accumulated += part.text;
          if (accumulated) onText(accumulated);
          if (obj.promptFeedback?.blockReason) throw new Error(`O Google bloqueou a solicitação: ${obj.promptFeedback.blockReason}`);
          if (['SAFETY','RECITATION','BLOCKLIST','PROHIBITED_CONTENT','SPII'].includes(candidate?.finishReason)) throw new Error(`Resposta bloqueada pelo filtro do Gemini (${candidate.finishReason}).`);
        };
        while (true) {
          const { value, done } = await reader.read(); if (done) break;
          buffer += decoder.decode(value,{stream:true});
          const events = buffer.split('\n\n'); buffer = events.pop() || '';
          for (const event of events) consume(event);
        }
        buffer += decoder.decode(); if (buffer.trim()) consume(buffer);
        if (!accumulated.trim()) throw new Error('O Gemini encerrou o streaming sem retornar texto.');
        succeeded = true; return { text: accumulated };
      }
      if (succeeded) return;
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      lastError = error;
      if (/HTTP 400|bloqueou|formato da solicitação/.test(error.message)) break;
    }
  }
  throw lastError || new Error('Não foi possível concluir a solicitação ao Gemini.');
}
