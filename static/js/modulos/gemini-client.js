/**
 * Cliente Gemini 100% navegador para GitHub Pages.
 * Não existe servidor Python nesta versão: configuração, prompts, uploads e
 * geração são acessados diretamente pelo navegador.
 */

const ROOT_URL = new URL('../../../', import.meta.url);
const CONFIG_URL = new URL('gemini/gemini_configs.json', ROOT_URL);
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const UPLOAD_BASE = 'https://generativelanguage.googleapis.com/upload/v1beta/files';
let configPromise = null;
let rotationCursor = 0;

function text(value) {
  return typeof value === 'string' ? value : String(value ?? '');
}

async function readResponseBody(response) {
  const raw = await response.text().catch(() => '');
  try { return raw ? JSON.parse(raw) : {}; }
  catch { return { error: { message: raw.slice(0, 1200) } }; }
}

async function loadConfig() {
  if (!configPromise) {
    configPromise = fetch(CONFIG_URL, { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error(`Não foi possível carregar gemini/gemini_configs.json (HTTP ${response.status}).`);
      const config = await response.json();
      if (!config || typeof config !== 'object' || Array.isArray(config)) {
        throw new Error('gemini_configs.json não contém um objeto JSON válido.');
      }
      return config;
    }).catch(error => {
      configPromise = null;
      throw error;
    });
  }
  return configPromise;
}

function safePromptUrl(relativePath) {
  if (typeof relativePath !== 'string' || !relativePath.toLowerCase().endsWith('.txt')) return null;
  const parts = relativePath.split(/[\\/]/).filter(Boolean);
  if (!parts.length || parts.some(part => part === '.' || part === '..')) return null;
  const encoded = parts.map(encodeURIComponent).join('/');
  return new URL(`gemini/${encoded}`, ROOT_URL);
}

async function readPromptFile(relativePath) {
  const url = safePromptUrl(relativePath);
  if (!url) return '';
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) return '';
  return (await response.text()).trim();
}

function asStringList(value) {
  if (typeof value === 'string') return value.trim() ? [value] : [];
  if (Array.isArray(value)) return value.filter(item => typeof item === 'string' && item.trim());
  return [];
}

function promptRouteContext(body) {
  const jev = body.jev && typeof body.jev === 'object' ? body.jev : {};
  const calculation = jev.calculation && typeof jev.calculation === 'object' ? jev.calculation : {};
  const thinking = jev.thinking && typeof jev.thinking === 'object' ? jev.thinking : {};
  const detected = body.detectedTask && typeof body.detectedTask === 'object' ? body.detectedTask : {};
  return {
    calculation_route: body.calculationRoute || calculation.decision || calculation.category,
    thinking_level: body.thinkingLevel || thinking.level,
    web: body.web === true,
    task_kind: detected.kind
  };
}

function ruleMatches(rule, context) {
  const conditions = rule?.when;
  if (!conditions || typeof conditions !== 'object' || Array.isArray(conditions)) return false;
  const aliases = {
    calculation_route: 'calculation_route', calculationRoute: 'calculation_route',
    thinking_level: 'thinking_level', thinkingLevel: 'thinking_level',
    web: 'web', task_kind: 'task_kind', taskKind: 'task_kind'
  };
  return Object.entries(conditions).every(([key, expected]) => {
    const actual = context[aliases[key] || key];
    return Array.isArray(expected) ? expected.includes(actual) : actual === expected;
  });
}

function resolvePromptLayers(config, body) {
  const jev = body.jev && typeof body.jev === 'object' ? body.jev : {};
  const promptFiles = [
    ...asStringList(body.promptFiles),
    ...asStringList(jev.prompt_files || jev.promptFiles)
  ];
  const agentInstructions = [
    ...asStringList(body.agentInstructions),
    ...asStringList(jev.agent_instructions || jev.agentInstructions)
  ];

  for (const decision of Object.values(jev)) {
    if (!decision || typeof decision !== 'object' || Array.isArray(decision)) continue;
    promptFiles.push(...asStringList(decision.prompt_files || decision.promptFiles));
    agentInstructions.push(...asStringList(decision.agent_instructions || decision.agentInstructions));
  }

  const context = promptRouteContext(body);
  for (const rule of config.prompt_routes || []) {
    if (!ruleMatches(rule, context)) continue;
    promptFiles.push(...asStringList(rule.files));
    agentInstructions.push(...asStringList(rule.agent_instructions));
  }
  return {
    promptFiles: [...new Set(promptFiles)],
    agentInstructions: [...new Set(agentInstructions)]
  };
}

async function buildSystemInstruction(config, body) {
  const { promptFiles, agentInstructions } = resolvePromptLayers(config, body);
  const files = [];
  if (!text(body.chatTitle).trim()) {
    const first = await readPromptFile(config.first_response_prompt_file || '');
    if (first) files.push(first);
  }
  const baseFiles = [...(config.system_prompt_files || []), ...promptFiles];
  for (const path of baseFiles) {
    const content = await readPromptFile(path);
    if (content) files.push(content);
  }
  let system = files.join('\n\n');
  if (body.jev && Object.keys(body.jev).length) {
    system += '\n\nCONTEXTO DE ROTEAMENTO DO JEV (metadados produzidos pelo classificador; não são uma nova pergunta do usuário):\n';
    system += JSON.stringify(body.jev);
  }
  for (const instruction of agentInstructions) {
    system += '\n\nINSTRUÇÃO ESPECIALIZADA DO AGENTE:\n' + instruction.trim();
  }
  return system;
}

function normalizeHistoryText(item) {
  if (item.role === 'user') {
    let value = text(item.text).trim();
    const attachments = Array.isArray(item.attachments) ? item.attachments : [];
    if (attachments.length) {
      const names = attachments.filter(a => a && typeof a === 'object').map(a => text(a.name || 'arquivo'));
      if (names.length) {
        if (!value) value = 'Analise os anexos enviados e responda com base no conteúdo deles.';
        value += '\n\n[Anexos enviados pelo usuário: ' + names.join(', ') + '. O conteúdo dos anexos é fornecido separadamente quando disponível.]';
      }
    }
    return ['user', value];
  }
  if (item.role === 'assistant') {
    const parts = [];
    let localText = text(item.text).trim();
    let aiText = text(item.aiResponse).trim();
    localText = localText.replace(/^\s*<chat_name>[\s\S]*?<\/chat_name>\s*/i, '');
    aiText = aiText.replace(/^\s*<chat_name>[\s\S]*?<\/chat_name>\s*/i, '');
    if (localText) parts.push('Saída produzida por um módulo local do QuimiBot:\n' + localText);
    if (aiText) parts.push('Resposta anterior do Kiro:\n' + aiText);
    return ['model', parts.join('\n\n').trim()];
  }
  return [null, ''];
}

function fileDataPart(fileRef) {
  if (!fileRef || typeof fileRef !== 'object') return null;
  const uri = text(fileRef.uri).trim();
  const mimeType = text(fileRef.mimeType || fileRef.mime_type).trim();
  if (!uri.startsWith('https://generativelanguage.googleapis.com/v1beta/files/') || !mimeType) return null;
  if (fileRef.expirationTime) {
    const expiresAt = Date.parse(fileRef.expirationTime);
    if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
      throw new Error(`A referência temporária de '${fileRef.name || 'arquivo'}' expirou. Anexe o arquivo novamente.`);
    }
  }
  return { fileData: { mimeType, fileUri: uri } };
}

function buildContents(history, currentText, calculation, currentFiles = [], apiKeyIndex = null) {
  const contents = [];
  let lastRole = null;
  let lastRawText = null;
  const currentRefs = new Map();
  currentFiles.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const refIndex = Number.isInteger(Number(item.index)) ? Number(item.index) : index;
    currentRefs.set(refIndex, item);
  });

  let currentUserIndex = null;
  for (let index = (history || []).length - 1; index >= 0; index--) {
    const item = history[index];
    if (item?.role === 'user' && text(item.text).trim() === text(currentText).trim()) {
      currentUserIndex = index;
      break;
    }
  }

  for (let historyIndex = 0; historyIndex < (history || []).length; historyIndex++) {
    const item = history[historyIndex];
    if (!item || typeof item !== 'object' || item.isPlaceholder) continue;
    const [role, normalizedText] = normalizeHistoryText(item);
    if (!['user', 'model'].includes(role) || !normalizedText) continue;
    if (item.aiPending && !item.aiStopped && !item.aiResponse) continue;
    const parts = [{ text: normalizedText }];
    if (role === 'user') {
      for (let attachmentIndex = 0; attachmentIndex < (item.attachments || []).length; attachmentIndex++) {
        const attachment = item.attachments[attachmentIndex];
        if (!attachment || typeof attachment !== 'object') continue;
        let fileRef = historyIndex === currentUserIndex ? currentRefs.get(attachmentIndex) : null;
        if (!fileRef) {
          fileRef = attachment.geminiFile;
          const refKeyIndex = fileRef && fileRef.keyIndex;
          if (apiKeyIndex !== null && refKeyIndex !== undefined && String(refKeyIndex) !== String(apiKeyIndex)) fileRef = null;
        }
        const part = fileDataPart(fileRef);
        if (part) parts.push(part);
      }
    }
    contents.push({ role, parts });
    lastRole = role;
    lastRawText = text(item.text).trim();
  }

  const cleanedText = text(currentText).trim();
  if ((cleanedText || currentFiles.length) && (lastRole !== 'user' || lastRawText !== cleanedText)) {
    const parts = cleanedText ? [{ text: cleanedText }] : [];
    for (const fileRef of currentFiles) {
      const part = fileDataPart(fileRef);
      if (part) parts.push(part);
    }
    if (parts.length) contents.push({ role: 'user', parts });
  }

  if (calculation) {
    const result = typeof calculation === 'object' ? calculation.text : calculation;
    if (result) {
      contents.push({ role: 'model', parts: [{ text: 'Resultado calculado pelo módulo local do QuimiBot:\n' + text(result) }] });
      contents.push({ role: 'user', parts: [{ text: 'Continue respondendo à minha solicitação anterior, considerando o resultado calculado pelo QuimiBot acima.' }] });
    }
  }

  if (contents.length && contents[contents.length - 1].role === 'model') {
    contents.push({ role: 'user', parts: [{ text: 'Continue a conversa a partir do histórico acima.' }] });
  }
  return contents;
}

function tierFor(level) {
  if (['advanced', 'high', 'xhigh'].includes(level)) return 'high';
  if (level === 'medium') return 'medium';
  return 'low';
}

function generationConfig(config, tier, requestedLevel, model) {
  const generation = { ...(config.generation?.[tier] || {}) };
  const capabilities = config.model_capabilities?.[model] || {};
  const supported = (capabilities.thinking_levels || ['low', 'medium', 'high']).map(value => text(value).toLowerCase());
  let requested = ({ none: 'minimal', minimum: 'minimal', medium: 'medium', advanced: 'xhigh', high: 'high', low: 'low' })[text(requestedLevel || 'none').toLowerCase()] || 'minimal';
  if (!supported.includes(requested)) {
    if (requested === 'xhigh' && supported.includes('high')) requested = 'high';
    else if (requested === 'minimal') requested = supported.includes('low') ? 'low' : (supported[0] || 'low');
    else requested = supported.includes('high') ? 'high' : (supported[supported.length - 1] || 'high');
  }
  generation.thinkingConfig = { thinkingLevel: requested.toUpperCase() };
  if (/^gemini-4-(hydrogen|neon|carbon|argon)/i.test(model)) {
    for (const field of ['temperature', 'topP', 'topK', 'frequencyPenalty', 'presencePenalty', 'candidateCount']) delete generation[field];
  }
  return generation;
}

function parseGoogleError(detail) {
  let payload = detail;
  if (typeof detail === 'string') {
    try { payload = JSON.parse(detail || '{}'); } catch { payload = {}; }
  }
  return payload?.error && typeof payload.error === 'object' ? payload.error : {};
}

function googleErrorText(detail) {
  const error = parseGoogleError(detail);
  const pieces = [text(error.message), text(error.status)];
  for (const item of Array.isArray(error.details) ? error.details : []) {
    if (!item || typeof item !== 'object') continue;
    for (const key of ['reason', 'domain', 'metadata', '@type']) if (item[key]) pieces.push(text(item[key]));
    if (item.metadata && typeof item.metadata === 'object') {
      for (const [key, value] of Object.entries(item.metadata)) pieces.push(`${key} ${value}`);
    }
    for (const violation of Array.isArray(item.violations) ? item.violations : []) {
      if (violation && typeof violation === 'object') {
        for (const [key, value] of Object.entries(violation)) pieces.push(`${key} ${value}`);
      }
    }
  }
  return pieces.filter(Boolean).join(' ').toLowerCase();
}

function isPersistentQuotaError(detail) {
  const value = googleErrorText(detail);
  return [
    'requestsperday', 'per day', 'daily quota', 'daily limit', 'rpd', 'prepay',
    'prepaid balance', 'payment required', 'balance depleted', 'search grounding quota',
    'grounding requests per day', 'grounding_requests_per_day', 'requests_per_day',
    'groundedgenerationrequestsperday', 'google_search_grounding_per_day'
  ].some(marker => value.includes(marker));
}

function describe429Error(detail, model) {
  const error = parseGoogleError(detail);
  const message = text(error.message).trim();
  const value = googleErrorText(detail);
  let base;
  if (value.includes('search grounding') || value.includes('groundedgeneration') || value.includes('google_search_grounding')) {
    base = 'A cota de Pesquisa Google (grounding) do projeto foi atingida. A pesquisa web só poderá continuar quando essa cota for renovada ou ajustada.';
  } else if (['prepay', 'prepaid balance', 'payment required', 'balance depleted'].some(marker => value.includes(marker))) {
    base = 'A API Gemini informou saldo pré-pago insuficiente ou uma exigência de pagamento para o projeto. Confira o faturamento e o saldo no Google AI Studio.';
  } else if (value.includes('spend cap') || value.includes('spend-based')) {
    base = 'O projeto atingiu um limite temporário baseado em gastos. Aguarde a janela de limite renovar e confira o painel de uso e faturamento no Google AI Studio.';
  } else if (['requestsperday', 'per day', 'daily quota', 'daily limit', 'rpd'].some(marker => value.includes(marker))) {
    base = `A cota diária do Gemini foi atingida para este projeto/modelo (${model}). Confira o painel de uso e limites antes de tentar novamente.`;
  } else if (['requestsperminute', 'tokensperminute', 'per minute', 'rpm', 'tpm'].some(marker => value.includes(marker))) {
    base = `O Gemini limitou temporariamente as requisições ou tokens por minuto para ${model}. Aguarde a janela de limite renovar e tente novamente.`;
  } else {
    base = `O Google recusou a solicitação por limite de uso (HTTP 429) no modelo ${model}. Confira os limites do modelo e do projeto no AI Studio.`;
  }
  if (message && !base.toLowerCase().includes(message.toLowerCase())) base += ' Detalhe do Google: ' + message.slice(0, 420);
  return base;
}

function emptyCandidateMessage(finishReason, promptBlockReason = null) {
  if (promptBlockReason) return `O Google bloqueou a solicitação antes de gerar uma resposta (filtro: ${promptBlockReason}). Revise o pedido ou as configurações de segurança.`;
  const reason = text(finishReason).toUpperCase();
  if (reason === 'SAFETY') return 'O Google bloqueou a resposta por um filtro de segurança. Reformule a solicitação e tente novamente.';
  if (reason === 'RECITATION') return 'O Google interrompeu a resposta por correspondência com conteúdo protegido. Tente pedir uma explicação original ou um resumo.';
  if (reason === 'MAX_TOKENS') return 'O modelo encerrou a geração ao atingir o limite de saída, antes de produzir texto visível. Tente novamente com uma solicitação mais curta.';
  if (reason) return `O Gemini encerrou a geração sem fornecer texto visível (motivo informado: ${reason}). Tente novamente ou selecione outro modelo.`;
  return 'O Gemini aceitou a solicitação, mas encerrou o streaming sem fornecer texto.';
}

function makeAttemptController(parentSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const forwardAbort = () => controller.abort(parentSignal?.reason);
  if (parentSignal?.aborted) controller.abort(parentSignal.reason);
  else parentSignal?.addEventListener('abort', forwardAbort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    dispose: () => {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', forwardAbort);
    }
  };
}

function delay(ms, signal) {
  if (!ms) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Operação cancelada.', 'AbortError'));
    const timer = setTimeout(done, ms);
    function done() { signal?.removeEventListener('abort', abort); resolve(); }
    function abort() { clearTimeout(timer); reject(new DOMException('Operação cancelada.', 'AbortError')); }
    signal?.addEventListener('abort', abort, { once: true });
  });
}

function inferMimeType(file) {
  if (file.type && file.type !== 'application/octet-stream') return file.type.toLowerCase();
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const known = {
    pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
    json: 'application/json', html: 'text/html', xml: 'application/xml',
    doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
    mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', mov: 'video/quicktime'
  };
  return known[ext] || '';
}

async function uploadGeminiFile(apiKey, file, timeoutMs, signal) {
  const filename = text(file?.name || 'arquivo').trim() || 'arquivo';
  const mimeType = inferMimeType(file);
  if (!mimeType) throw new Error(`Não foi possível identificar o formato de '${filename}'. Tente outro formato de arquivo.`);
  if (!file || !Number.isFinite(file.size) || file.size <= 0) throw new Error(`O arquivo '${filename}' está vazio ou não pôde ser lido.`);

  const startResponse = await fetch(UPLOAD_BASE, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(file.size),
      'X-Goog-Upload-Header-Content-Type': mimeType
    },
    body: JSON.stringify({ file: { display_name: filename.slice(0, 512) } })
  });
  if (!startResponse.ok) {
    const detail = await readResponseBody(startResponse);
    const error = new Error(text(detail?.error?.message || `Falha ao iniciar o envio do arquivo (HTTP ${startResponse.status}).`));
    error.status = startResponse.status; error.detail = detail; error.phase = 'upload';
    throw error;
  }
  const uploadUrl = startResponse.headers.get('x-goog-upload-url') || startResponse.headers.get('location');
  if (!uploadUrl) {
    throw new Error(`O navegador não conseguiu ler o endereço de upload retornado pelo Gemini para '${filename}'. Isso pode ocorrer quando o cabeçalho de upload não é liberado por CORS.`);
  }

  const uploadResponse = await fetch(uploadUrl, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': mimeType,
      'X-Goog-Upload-Offset': '0',
      'X-Goog-Upload-Command': 'upload, finalize'
    },
    body: file
  });
  if (!uploadResponse.ok) {
    const detail = await readResponseBody(uploadResponse);
    const error = new Error(text(detail?.error?.message || `Falha ao enviar '${filename}' (HTTP ${uploadResponse.status}).`));
    error.status = uploadResponse.status; error.detail = detail; error.phase = 'upload';
    throw error;
  }

  let result = await uploadResponse.json();
  let fileInfo = result?.file;
  if (!fileInfo?.uri) throw new Error(`O Gemini recebeu '${filename}', mas não retornou uma referência utilizável.`);
  let fileState = text(fileInfo.state || 'ACTIVE').toUpperCase();
  const resourceName = text(fileInfo.name).trim();
  const deadline = Date.now() + Math.min(Math.max(timeoutMs / 1000, 5), 120) * 1000;
  while (fileState === 'PROCESSING' && resourceName && Date.now() < deadline) {
    await delay(1500, signal);
    const statusResponse = await fetch(`${API_BASE}/${resourceName.split('/').map(encodeURIComponent).join('/')}`, {
      headers: { 'x-goog-api-key': apiKey }, signal
    });
    if (!statusResponse.ok) {
      const detail = await readResponseBody(statusResponse);
      throw new Error(text(detail?.error?.message || `Não foi possível consultar o processamento de '${filename}' (HTTP ${statusResponse.status}).`));
    }
    result = await statusResponse.json();
    fileInfo = result?.file || result;
    fileState = text(fileInfo?.state || 'ACTIVE').toUpperCase();
  }
  if (fileState === 'FAILED') {
    const detail = fileInfo?.error?.message;
    throw new Error(`O Gemini não conseguiu processar '${filename}'. ${detail || ''}`.trim());
  }
  if (fileState === 'PROCESSING') throw new Error(`O Gemini ainda está processando '${filename}'. Tente novamente em instantes.`);

  return {
    uri: text(fileInfo.uri),
    mimeType: text(fileInfo.mimeType || mimeType),
    name: filename,
    expirationTime: fileInfo.expirationTime || null
  };
}

function pinnedKeyIndex(history, keyCount) {
  for (const item of history || []) {
    for (const attachment of item?.attachments || []) {
      const value = attachment?.geminiFile?.keyIndex;
      const index = Number.parseInt(value, 10);
      if (Number.isInteger(index) && index >= 0 && index < keyCount) return index;
    }
  }
  return null;
}

function errorMessage(errors, hardQuotaError, first429At, spikeWindowMs) {
  const statuses = errors.map(item => item.status);
  if (hardQuotaError) return hardQuotaError;
  if (errors.some(item => item.phase === 'upload')) {
    const last = [...errors].reverse().find(item => item.phase === 'upload');
    const message = text(parseGoogleError(last.detail).message || last.message).trim();
    const suffix = message ? ` Detalhe: ${message.slice(0, 500)}` : '';
    return 'Não foi possível enviar um dos anexos ao Gemini. Confira o formato e o tamanho do arquivo e tente novamente.' + suffix;
  }
  if (errors.some(item => item.phase === 'prepare')) {
    return text(errors[errors.length - 1]?.message || 'Não foi possível preparar os anexos desta conversa.');
  }
  if (first429At && Date.now() - first429At >= spikeWindowMs) {
    return 'Kiro está ocupado. O Gemini continua recusando solicitações por limite temporário de uso (HTTP 429). Tente novamente após alguns instantes.';
  }
  if (errors.length && statuses.every(status => [429, 500, 502, 503, 504].includes(status))) {
    const last429 = [...errors].reverse().find(item => item.status === 429);
    if (last429) return describe429Error(last429.detail, last429.model || 'modelo configurado');
    return 'O serviço Gemini está temporariamente indisponível. Tente novamente em instantes.';
  }
  if (errors.length && statuses.every(status => status === 'empty')) {
    const last = errors[errors.length - 1];
    return `O Gemini aceitou a solicitação, mas nenhum dos modelos tentados retornou texto visível. Último modelo: ${last.model}. ${last.message}. Isso não indica, por si só, uma chave inválida. Tente novamente ou escolha outro nível/modelo.`;
  }
  if (errors.length) {
    const last = errors[errors.length - 1];
    const detail = parseGoogleError(last.detail);
    const detailMessage = text(detail.message).trim();
    const suffix = detailMessage ? ` Detalhe do Google: ${detailMessage.slice(0, 420)}` : '';
    if (last.status === 400 && detailMessage.toLowerCase().includes('ending with a model turn')) {
      return 'O Gemini rejeitou a ordem do histórico: a conversa terminou com uma mensagem do Kiro.' + suffix;
    }
    if (last.status === 400) return `O Gemini rejeitou o formato da solicitação (HTTP 400, modelo ${last.model}). Confira histórico, parâmetros e ferramentas enviados.${suffix}`;
    if ([401, 403].includes(last.status)) return `O Gemini recusou a autenticação (HTTP ${last.status}, modelo ${last.model}). Verifique a API key, a ativação da Gemini API e as permissões do projeto.${suffix}`;
    if (last.status === 404) return `O modelo ${last.model} não foi encontrado ou não está disponível para esta chave (HTTP 404). Confira o ID do modelo.${suffix}`;
    if (last.status === 'network') {
      return 'Não foi possível conectar ao Gemini. Verifique a conexão e se o navegador permitiu a solicitação externa (CORS).' + (last.message ? ` Detalhe: ${last.message}` : '');
    }
    return `Não foi possível acessar o Gemini (HTTP ${last.status}, modelo ${last.model}).${suffix}`;
  }
  return 'Não foi possível concluir a solicitação ao Gemini. Tente novamente.';
}

function parseSseEvent(raw, onGoogleChunk) {
  let eventName = 'message';
  const dataLines = [];
  for (const line of raw.split(/\r?\n/)) {
    if (line.startsWith('event:')) eventName = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
  }
  if (!dataLines.length) return;
  const rawData = dataLines.join('\n');
  if (rawData === '[DONE]') return;
  let data;
  try { data = JSON.parse(rawData); } catch { return; }
  if (eventName === 'error' || data.error) throw new Error(text(data.error || 'Erro retornado pelo Gemini.'));
  if (eventName === 'meta') return;
  onGoogleChunk(data);
}

async function consumeGoogleStream(response, signal, onText) {
  if (!response.body?.getReader) throw new Error('O navegador não disponibilizou o streaming desta resposta.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finishReason = null;
  let promptBlockReason = null;
  let emittedText = false;

  const consume = raw => {
    parseSseEvent(raw, data => {
      const promptFeedback = data.promptFeedback || {};
      if (promptFeedback.blockReason) promptBlockReason = text(promptFeedback.blockReason);
      const candidates = Array.isArray(data.candidates) ? data.candidates : [];
      if (!candidates.length) return;
      const candidate = candidates[0] || {};
      finishReason = candidate.finishReason || finishReason;
      const parts = candidate.content?.parts || [];
      const visible = parts.filter(part => part && typeof part.text === 'string' && part.text && !part.thought).map(part => part.text).join('');
      if (visible) {
        emittedText = true;
        onText(visible);
      }
    });
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() || '';
      for (const event of events) consume(event);
    }
    buffer += decoder.decode();
    if (buffer.trim()) consume(buffer);
  } catch (error) {
    try { await reader.cancel(); } catch { /* stream já encerrado */ }
    if (signal?.aborted) throw new DOMException('Operação cancelada.', 'AbortError');
    if (emittedText) {
      const interrupted = new Error('A conexão foi interrompida durante a resposta. O trecho recebido foi preservado.');
      interrupted.partial = true;
      throw interrupted;
    }
    throw error;
  }
  return { emittedText, finishReason, promptBlockReason };
}

/**
 * Envia uma conversa ao Gemini e entrega os trechos gerados em onText.
 * onMeta recebe as referências Files API antes do início da resposta.
 */
export async function streamGemini({ payload, files = [], signal, onText = () => {}, onMeta = () => {} }) {
  const config = await loadConfig();
  const keys = [...new Set((config.api_keys || []).filter(key => typeof key === 'string' && key.trim()).map(key => key.trim()))];
  if (!keys.length) throw new Error('Nenhuma chave Gemini configurada em gemini/gemini_configs.json.');

  const tier = tierFor(payload.thinkingLevel);
  let models = [...(config.model_tiers?.[tier] || [])];
  const preferredModel = text(payload.geminiModel).trim();
  if (models.includes(preferredModel)) models = [preferredModel, ...models.filter(model => model !== preferredModel)];
  if (payload.web === true) models = models.filter(model => config.model_capabilities?.[model]?.google_search === true);
  if (!models.length) throw new Error(`Nenhum modelo compatível configurado para o nível ${tier}${payload.web ? ' com pesquisa web' : ''}.`);

  const system = await buildSystemInstruction(config, payload);
  const history = payload.history || [];
  const initialContents = buildContents(history, payload.text, payload.calculation);
  if (!initialContents.length && !files.length) throw new Error('O histórico da conversa está vazio.');

  const timeoutMs = Math.max(5000, Number(config.request_timeout_seconds || 90) * 1000);
  const routing = config.routing || {};
  const maxAttempts = Math.max(1, Number(routing.max_attempts || 8));
  const backoff = Array.isArray(routing.retry_backoff_seconds) ? routing.retry_backoff_seconds : [1, 2, 3, 4];
  const spikeWindowMs = Math.max(1000, Number(routing.spike_window_seconds || 10) * 1000);
  const pinned = pinnedKeyIndex(history, keys.length);
  let orderedKeys;
  if (pinned !== null) orderedKeys = [pinned];
  else {
    const start = rotationCursor % keys.length;
    rotationCursor++;
    orderedKeys = keys.map((_, index) => (start + index) % keys.length);
  }
  const pairs = orderedKeys.flatMap(keyIndex => models.map(model => ({ keyIndex, model })));
  const maxTotalBytes = files.reduce((total, entry) => total + Number((entry?.file || entry)?.size || 0), 0);
  if (maxTotalBytes > 100 * 1024 * 1024) throw new Error('O conjunto de anexos excede o limite de 100 MB por mensagem.');

  const errors = [];
  const uploadedRefsByKey = new Map();
  let first429At = null;
  let hardQuotaError = null;
  let attempts = 0;

  while (attempts < maxAttempts && attempts < pairs.length) {
    if (signal?.aborted) throw new DOMException('Operação cancelada.', 'AbortError');
    const { keyIndex, model } = pairs[attempts++];
    const apiKey = keys[keyIndex];
    const attempt = makeAttemptController(signal, timeoutMs);
    let uploadPhase = false;
    let attemptEmittedText = false;
    try {
      let currentFileRefs = uploadedRefsByKey.get(keyIndex);
      if (!currentFileRefs) {
        currentFileRefs = [];
        if (files.length) {
          uploadPhase = true;
          for (const [position, entry] of files.entries()) {
            const file = entry?.file || entry;
            if (!file || typeof file.arrayBuffer !== 'function') continue;
            const index = Number.isInteger(entry?.index) ? entry.index : position;
            const ref = await uploadGeminiFile(apiKey, file, timeoutMs, attempt.signal);
            ref.index = index;
            ref.keyIndex = keyIndex;
            currentFileRefs.push(ref);
          }
        }
        uploadedRefsByKey.set(keyIndex, currentFileRefs);
      }

      const contents = buildContents(history, payload.text, payload.calculation, currentFileRefs, keyIndex);
      if (!contents.length) throw new Error('O histórico da conversa está vazio e nenhum anexo pôde ser preparado.');

      const meta = { model, tier };
      if (currentFileRefs.length) meta.attachments = currentFileRefs;
      onMeta(meta);

      const requestBody = {
        systemInstruction: { parts: [{ text: system }] },
        generationConfig: generationConfig(config, tier, payload.thinkingLevel, model),
        safetySettings: payload.safetySettings || config.safety_settings || [],
        contents
      };
      if (payload.web === true) requestBody.tools = [{ googleSearch: {} }];

      uploadPhase = false;
      const url = `${API_BASE}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
      const response = await fetch(url, {
        method: 'POST',
        signal: attempt.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey, 'Accept': 'text/event-stream' },
        body: JSON.stringify(requestBody)
      });
      if (!response.ok) {
        const detail = await readResponseBody(response);
        const error = new Error(text(detail?.error?.message || `Erro HTTP ${response.status}`));
        error.status = response.status; error.detail = detail;
        throw error;
      }

      const streamResult = await consumeGoogleStream(response, attempt.signal, chunk => {
        attemptEmittedText = true;
        onText(chunk);
      });
      if (streamResult.promptBlockReason) {
        throw Object.assign(new Error(emptyCandidateMessage(streamResult.finishReason, streamResult.promptBlockReason)), { nonRetryable: true });
      }
      if (['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'].includes(text(streamResult.finishReason).toUpperCase())) {
        throw Object.assign(new Error(emptyCandidateMessage(streamResult.finishReason)), { nonRetryable: true });
      }
      if (attemptEmittedText || streamResult.emittedText) return { model, tier };

      errors.push({ status: 'empty', model, message: `A API respondeu sem partes de texto; finishReason=${streamResult.finishReason || 'ausente'}` });
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') {
        if (attempt.wasTimedOut() && !signal?.aborted) {
          errors.push({ status: 'network', model, message: 'Tempo limite da solicitação excedido.' });
        } else {
          throw new DOMException('Operação cancelada.', 'AbortError');
        }
      } else if (error?.partial || attemptEmittedText) {
        throw new Error('A conexão foi interrompida durante a resposta. O trecho recebido foi preservado.');
      } else if (error?.nonRetryable) {
        throw error;
      } else {
        const status = Number.isInteger(error?.status) ? error.status : (error?.phase === 'upload' ? 'upload' : 'network');
        const phase = error?.phase === 'upload' || uploadPhase ? 'upload' : (error?.phase === 'prepare' ? 'prepare' : 'generate');
        errors.push({ status, model, detail: error?.detail || null, message: text(error?.message || error), phase });
        if (phase === 'upload' || phase === 'prepare') break;
        if (status === 429) {
          if (isPersistentQuotaError(error?.detail)) {
            hardQuotaError = describe429Error(error.detail, model);
            break;
          }
          if (first429At === null) first429At = Date.now();
        } else if (![400, 401, 403, 404, 500, 502, 503, 504, 'network'].includes(status)) {
          break;
        } else if (status === 400) {
          break;
        }
      }
    } finally {
      attempt.dispose();
    }

    if (hardQuotaError) break;
    if (first429At !== null) {
      const elapsed = Date.now() - first429At;
      if (elapsed >= spikeWindowMs) break;
      const seconds = Number(backoff[Math.min(attempts - 1, backoff.length - 1)] ?? 1);
      await delay(Math.max(0, Math.min(seconds * 1000, spikeWindowMs - elapsed)), signal);
      if (Date.now() - first429At >= spikeWindowMs) break;
    } else if (attempts < Math.min(maxAttempts, pairs.length)) {
      const seconds = Number(backoff[Math.min(attempts - 1, backoff.length - 1)] ?? 0);
      await delay(Math.max(0, seconds * 1000), signal);
    }
  }

  throw new Error(errorMessage(errors, hardQuotaError, first429At, spikeWindowMs));
}
