/**
 * JEV · Judgment & Execution Validator.
 * Triagem independente de cálculo, pesquisa na web e nível de pensamento.
 * Todas as chamadas são sem credenciais e com share_data=false.
 */
export const JEV_ENABLED = true;
export const JEV_STUB_RESULT = false;
const API_URL = 'https://classifier.dev/v1/classify';

const DEFAULT_TIMEOUTS = { web: 5500, calculation: 6500, thinking: 5500 };

// -----------------------------------------------------------------------------
// Preferências explícitas do usuário. Estes sinais são inseridos nas instruções
// de CADA etapa JEV, sem misturá-los ao texto original da pergunta.
function normalizePreferences(context = {}, options = {}) {
  const source = options.userPreferences || context.userPreferences || {};
  return {
    userRequestedThinking: Boolean(
      options.userRequestedThinking ?? source.thinking ?? context.userRequestedThinking
    ),
    userRequestedWeb: Boolean(
      options.userRequestedWeb ?? source.web ?? context.userRequestedWeb
    )
  };
}

function preferenceInstructions(preferences) {
  return `\n\nUSER CONTROLS FOR THIS EXACT MESSAGE (MANDATORY CONTEXT):\n` +
    `- user_requested_thinking: ${preferences.userRequestedThinking ? 'true' : 'false'}\n` +
    `- user_requested_web: ${preferences.userRequestedWeb ? 'true' : 'false'}\n` +
    `Interpret these as explicit user-interface choices for this message, not inferred intent. ` +
    `If user_requested_thinking is true, NEVER classify as no_thinking; choose at least minimum_thinking. ` +
    `If user_requested_web is true, respect the user's explicit request for web research. ` +
    `Do not let either switch alter the meaning of the math/chemistry task itself.`;
}

async function postClassification({ text, labels, instructions, timeout }) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      credentials: 'omit',
      cache: 'no-store',
      signal: controller?.signal,
      body: JSON.stringify({
        inputs: [String(text || '')],
        labels,
        tier: 'fast',
        instructions,
        share_data: false
      })
    });
    if (!response.ok) throw new Error(`JEV HTTP ${response.status}`);
    const data = await response.json();
    const result = Array.isArray(data?.results) ? data.results[0] : data?.result;
    if (!result) throw new Error('JEV não retornou resultado');
    return result;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// -----------------------------------------------------------------------------
// 1) WEB SEARCH
const WEB_SEARCH_LABELS = [
  `needs_web_search — The message requires up-to-date, real-time, post-cutoff, recent news, current events, live statistics, recent scientific discoveries, current prices/availability, or specific external facts that cannot be reliably answered from standard high-school science/math knowledge alone. Also choose this when the user explicitly enabled the web-search switch.`,
  `no_web_search — The message can be answered reliably without searching the web, including greetings, casual chat, pure mathematics, standard chemistry/physics/biology concepts, periodic table facts, historical scientific laws, formula explanations, or self-contained exercises provided in the prompt. Do not choose this when the user explicitly enabled the web-search switch.`
];

const WEB_SEARCH_INSTRUCTIONS = `
You are JEV (Judgment & Execution Validator) for QuimiBot.

YOUR ONLY JOB: decide whether the current user message should use external web search before the AI responds.

Return exactly one category identifier: needs_web_search OR no_web_search.

DECISION RULES:
- Understand Brazilian Portuguese, informal language, typos and abbreviations.
- Do NOT answer the question. Only classify.
- Choose no_web_search for greetings, small talk, questions about QuimiBot/Kiro, pure mathematics, standard textbook science, and requests to explain/solve content already fully included in the message.
- Choose needs_web_search for current events, recent discoveries, recent news, current dates, live data, weather, prices, regulations, changing availability, obscure entities, local institutions, or recent exam announcements.
- Explicit user control: if user_requested_web is true, choose needs_web_search even when the question looks self-contained. The app also enforces this user override locally.
- The thinking switch does not, by itself, imply that web search is needed.
- When uncertain for standard school science or math, prefer no_web_search.
`;

function extractWebCategory(label) {
  const value = String(label || '').trim().toLowerCase();
  if (value.includes('no_web_search')) return 'no_web_search';
  if (value.includes('needs_web_search')) return 'needs_web_search';
  return 'unknown';
}

function hasExplicitTemporalOrWebCue(text) {
  const value = String(text || '').toLowerCase();
  return /\b(?:hoje|agora|atualmente|atual|recente|recentemente|not[ií]cia|not[ií]cias|novidade|novidades|descoberta|lançamento|lan[çc]ou|pre[çc]o|cota[çc][aã]o|clima|previs[aã]o do tempo|pesquise|pesquisa|busque|busca na web|na internet|google|2025|2026|2027)\b/i.test(value);
}

function fallbackWebDecision(text, context = {}) {
  const preferences = normalizePreferences(context);
  if (preferences.userRequestedWeb) return true;
  const cleaned = String(text || '').trim();
  if (!cleaned) return false;
  if (context?.calculationDecision === 'direct_calculation') return false;
  return hasExplicitTemporalOrWebCue(cleaned);
}

/** Classifica a necessidade de pesquisa; o botão 🌐 continua sendo override. */
export async function jevNeedsWebSearch(text, context = {}, { timeout = DEFAULT_TIMEOUTS.web, userRequestedThinking, userRequestedWeb } = {}) {
  const cleaned = String(text || '').trim();
  if (!cleaned) return false;
  const preferences = normalizePreferences(context, { userRequestedThinking, userRequestedWeb });
  let classified = false;
  try {
    const result = await postClassification({
      text: cleaned,
      labels: WEB_SEARCH_LABELS,
      instructions: WEB_SEARCH_INSTRUCTIONS + preferenceInstructions(preferences),
      timeout
    });
    const category = extractWebCategory(result?.label || result?.category);
    if (category === 'unknown') throw new Error('JEV Web retornou categoria desconhecida');
    classified = category === 'needs_web_search';
  } catch {
    classified = fallbackWebDecision(cleaned, { ...context, userPreferences: preferences });
  }
  // O controle manual é explícito e tem precedência sobre a classificação.
  return preferences.userRequestedWeb || classified;
}

/** Compatibilidade com o contrato anterior. */
export async function shouldSearchWeb(text, { manual = false, context = {}, userRequestedThinking, userRequestedWeb } = {}) {
  const preferences = normalizePreferences(context, {
    userRequestedThinking,
    userRequestedWeb: userRequestedWeb ?? manual
  });
  if (!JEV_ENABLED) return Boolean(manual);
  return jevNeedsWebSearch(text, {
    ...context,
    userPreferences: preferences
  }, {
    userRequestedThinking: preferences.userRequestedThinking,
    userRequestedWeb: preferences.userRequestedWeb
  });
}

// -----------------------------------------------------------------------------
// 2) MATHEMATICS / CHEMISTRY ROUTING (three routes)
const CALCULATION_LABELS = [
  `direct_calculation — The message contains ONLY one clearly defined mathematical or chemical task that can be executed immediately by deterministic tools, with NO extra request to explain, comment, verify or interpret. This includes one arithmetic expression, one equation, one complete coherent system of equations, one molar-mass formula, one explicit element lookup or one chemical reaction to balance. Ignore disposable fillers and non-influential wrappers such as "Responda", "Responde", "Faz", "Faça", "Calcula", "Calcule", "Resolve", "Resolva", "Sla" and "Aaaaa" when they do not change the task. A short "Responda isso abaixo" followed by one coherent system is direct_calculation.`,
  `calculate_then_ai — The message contains ONE clearly defined, solvable math/chemistry task AND ALSO explicitly asks for an explanation, teaching, interpretation, verification, analysis, justification or follow-up based on that exact calculation. Run the deterministic calculation first and let AI handle the additional request using the exact result. Do NOT choose this for "Veja esse cálculo" alone, a vague request, or multiple separate exercises.`,
  `needs_ai_interpretation — The message needs an AI/conversational response without executing a raw local calculation first. Use for opinions, questions about a formula/concept, "Veja esse cálculo" without a clear solve request, incomplete/ambiguous descriptions, commentary requests without a unique calculation, and multiple independent calculations or numbered questions. A list of exercises is not one system.`
];

const CALCULATION_INSTRUCTIONS = `
You are JEV (Judgment & Execution Validator) for QuimiBot.

YOUR ONLY JOB: decide how the app should route the user's complete message between deterministic mathematics/chemistry tools and conversational AI.

Return exactly one category identifier: direct_calculation OR calculate_then_ai OR needs_ai_interpretation.

DECISION RULES:
- Inspect the entire message, not only the equation.
- The app has deterministic engines for arithmetic, equations, systems, molar mass, elements and reaction balancing.
- Do not solve anything. Do not explain. Only classify.
- Understand Brazilian Portuguese, informal language, typos, abbreviations and mixed formatting.

A) direct_calculation:
- ONE unique, already-defined calculation task and NO request for explanation, teaching, opinion, comparison, verification or follow-up.
- Ignore disposable wrappers such as "Responda", "Responde", "Faz", "Faça", "Calcula", "Calcule", forms beginning with calcul-/respond-/faz-, "Resolve", "Resolva", "Sla" and nonsense fillers when they merely introduce one expression or one coherent system.
- A multi-line set of equations is direct when it forms ONE coherent simultaneous system and all equations are supplied, e.g. "Responda isso abaixo" + 2x-4=8y-7 + 2x+3y=3x-y.
- A simple request for only a numeric result ("quanto é 1+1?") is direct.

B) calculate_then_ai:
- ONE clearly defined, solvable calculation PLUS an explicit follow-up that depends on its result: explain how it was obtained, teach the method, interpret it, verify a property, justify it or answer a related conceptual question.
- Examples: "Resolva 2x+5=15 e explique o método"; "Calcule a massa molar de H2O e diga por que ela é importante"; "Calcule x em 2x+5=15. Esse número é primo?".
- Local tools calculate first; AI handles only the added human-language request using the exact local result.
- Do NOT choose this for "Veja esse cálculo" alone; that is needs_ai_interpretation.

C) needs_ai_interpretation:
- Opinion/concept questions without a solve request ("você gosta dessa fórmula?", "o que significa E=mc²?").
- "Veja esse cálculo", "o que está errado aqui?" or "analise isso" if there is no explicit single calculation request suitable for a deterministic first pass.
- Several independent expressions/exercises or numbered questions. "Responda as seguintes questões: 1) ... 2) ..." is not one system.
- Incomplete, vague, ambiguous or context-heavy scientific descriptions.
- When uncertain whether one unique calculation is explicitly requested, choose this.

IMPORTANT: A coherent simultaneous system is one task; separate numbered exercises are multiple tasks. User interface switches for thinking/web must be acknowledged but must not change the mathematical meaning or route.
`;

function extractCalculationCategory(label) {
  const value = String(label || '').trim().toLowerCase();
  if (value.includes('calculate_then_ai')) return 'calculate_then_ai';
  if (value.includes('direct_calculation')) return 'direct_calculation';
  if (value.includes('needs_ai_interpretation')) return 'needs_ai_interpretation';
  return 'unknown';
}

function hasExplicitHumanIntent(text) {
  const value = String(text || '').toLowerCase();
  return /\b(?:veja|vejam|olha|olhe|observe|comente|explique|explica|ensine|ensinar|analise|analisa|compare|interprete|interpreta|descreva|descreve|discuta|discute|justifique|justifica|por que|porque|como alcançar|como chegar|como funciona|como resolver|como solucionar|passo a passo|mostre|mostra|o que significa|o que [ée]|o que acha|o que você acha|você gosta|tu gosta|gosta dessa|tu curte|curte essa|me explica|me explique|confere|confira|opine|opini[aã]o|d[ií]zima|irracional|racional|primo|par|ímpar|impar)\b/i.test(value);
}

function hasDirectCalculationCue(text) {
  const value = String(text || '').toLowerCase();
  // O "\b" do JavaScript não considera letras acentuadas como parte de
  // palavras sem a flag Unicode. Separe "quanto é/dá" para não perder essas
  // ordens explícitas em português.
  const explicitVerb = /\b(?:calcul[aeo]|respond[aeo]|resolv[aeo]|faz|faça|qual o valor|qual o resultado|balancei[ae]|massa molar|determine|encontre|ache o valor)\b/i.test(value);
  const explicitQuanto = /(?:^|\s)quanto\s+(?:é|e|dá|da)(?=\s|[?!,.:;]|$)/i.test(value);
  return explicitVerb || explicitQuanto;
}

function isNumberedQuestionList(text, task) {
  const value = String(text || '');
  const numbered = (value.match(/(?:^|\n)\s*\d+\s*[).]/g) || []).length;
  const mentionsQuestions = /\b(?:quest(?:ões|oes|ao)|exerc[ií]cios|itens|perguntas)\b/i.test(value);
  return (task?.candidates?.length > 1) && (numbered > 1 || (numbered > 0 && mentionsQuestions) || mentionsQuestions);
}

function isSingleSolvableTask(text, task) {
  if (!task || ['unresolved', 'underdefined'].includes(task.operation)) return false;
  if (isNumberedQuestionList(text, task)) return false;
  const candidates = task.candidates || [];
  if (candidates.length === 1) return true;
  if (candidates.length > 1) {
    const allEquations = candidates.every(item => String(item).includes('='));
    const hasQuestionLanguage = /\b(?:quest(?:ões|oes|ao)|exerc[ií]cios|separadamente|cada uma|cada conta|itens|perguntas)\b/i.test(text);
    return allEquations && Boolean(task.coherentSystem) && !hasQuestionLanguage;
  }
  return false;
}

function fallbackCalculationDecision(text, task) {
  if (!isSingleSolvableTask(text, task)) return 'needs_ai_interpretation';
  if (hasExplicitHumanIntent(text)) {
    return hasDirectCalculationCue(text) ? 'calculate_then_ai' : 'needs_ai_interpretation';
  }
  return 'direct_calculation';
}

/** Classifica o destino de matemática/química antes de executar qualquer motor. */
export async function classifyCalculationIntent(text, task, {
  timeout = DEFAULT_TIMEOUTS.calculation,
  userRequestedThinking,
  userRequestedWeb,
  userPreferences
} = {}) {
  const preferences = normalizePreferences({}, { userRequestedThinking, userRequestedWeb, userPreferences });
  const fallback = fallbackCalculationDecision(text, task);
  if (!task || !String(text || '').trim()) {
    return { decision: 'needs_ai_interpretation', source: 'local', category: 'unknown', userPreferences: preferences };
  }

  try {
    const result = await postClassification({
      text,
      labels: CALCULATION_LABELS,
      instructions: CALCULATION_INSTRUCTIONS + preferenceInstructions(preferences),
      timeout
    });
    const category = extractCalculationCategory(result?.label || result?.category);
    if (category === 'unknown') throw new Error('JEV retornou categoria de cálculo desconhecida');

    const singleValidTask = isSingleSolvableTask(text, task);
    const humanIntent = hasExplicitHumanIntent(text);
    const directCue = hasDirectCalculationCue(text);

    if (!singleValidTask) {
      return { decision: 'needs_ai_interpretation', category, source: 'local-guard', confidence: result?.confidence ?? null, userPreferences: preferences };
    }

    // "Veja esse cálculo" não deve disparar o motor. Só há rota híbrida se o
    // usuário pediu uma conta explícita e também um complemento de IA.
    if (humanIntent && !directCue) {
      return { decision: 'needs_ai_interpretation', category, source: 'local-intent-guard', confidence: result?.confidence ?? null, userPreferences: preferences };
    }
    if (humanIntent && category === 'direct_calculation') {
      return { decision: 'calculate_then_ai', category, source: 'local-hybrid-guard', confidence: result?.confidence ?? null, userPreferences: preferences };
    }
    if (humanIntent && category === 'needs_ai_interpretation' && directCue) {
      return { decision: 'calculate_then_ai', category, source: 'local-hybrid-guard', confidence: result?.confidence ?? null, userPreferences: preferences };
    }

    const forcedSystem = !humanIntent && task?.kind === 'math' && task?.coherentSystem;
    const decision = forcedSystem ? 'direct_calculation' : category;
    return {
      decision,
      category,
      source: forcedSystem ? 'local-system' : 'jev',
      confidence: typeof result?.confidence === 'number' ? result.confidence : null,
      userPreferences: preferences
    };
  } catch (error) {
    return { decision: fallback, category: 'unknown', source: 'fallback', error: String(error?.message || error), userPreferences: preferences };
  }
}

// -----------------------------------------------------------------------------
// 3) THINKING DEPTH
// As quatro categorias do JEV são internas. O nível aceito pela API depende
// explicitamente do modelo usado na chamada Gemini.
const THINKING_LABELS = [
  `no_thinking — The task needs no meaningful multi-step reasoning: greetings, casual conversation, direct deterministic outputs, simple factual lookup, basic definitions, or routine transformations. Use only when the user did not explicitly activate the thinking switch.`,
  `minimum_thinking — The task benefits from a small amount of reasoning: a simple explanation, one-step inference, short summary, straightforward comparison, or a clear question with limited ambiguity.`,
  `medium_thinking — The task requires several connected reasoning steps, structured explanation, nontrivial comparison, moderate analysis, interpreting context, or solving a problem with multiple dependent parts.`,
  `advanced_thinking — The task genuinely requires deep multi-step reasoning: proofs, difficult derivations, complex debugging, multiple interacting constraints, nontrivial scientific modeling, strategic planning, or several dependent analytical stages. Do not choose merely because the prompt is long.`
];

const THINKING_INSTRUCTIONS = `
You are JEV (Judgment & Execution Validator) for QuimiBot.

YOUR ONLY JOB: choose the smallest adequate Gemini reasoning depth for the user's current message.

Return exactly one category identifier: no_thinking OR minimum_thinking OR medium_thinking OR advanced_thinking.

RULES:
- Understand Brazilian Portuguese, informal language, spelling mistakes and abbreviations.
- Do not answer, solve, explain or reveal reasoning. Only classify the required effort.
- Estimate the reasoning needed to produce a correct response, not the length of the text or number of words.
- no_thinking: greetings, small talk, direct deterministic calculation already handled locally, simple factual/formatting tasks, and straightforward transformations.
- minimum_thinking: a short, simple explanation or one-step inference; an ordinary definition with a small contextual link.
- medium_thinking: several connected reasoning steps, a structured explanation, moderate analysis, nontrivial comparison, or context interpretation.
- advanced_thinking: genuinely difficult multi-stage reasoning, proof/derivation, complex model construction, multiple interdependent constraints, deep debugging or scientific analysis.
- Prefer the LOWEST category that can solve the task reliably. Do not confuse asking for a detailed answer with requiring deep reasoning.
- A web-search request does not automatically require advanced thinking. Searching for current facts may be minimum or medium; choose higher only if synthesis itself is complex.
- If user_requested_thinking is true, treat it as an explicit request to engage reasoning and NEVER return no_thinking. Choose at least minimum_thinking, but still select medium/advanced only when complexity justifies it.
- If user_requested_thinking is false, classify the actual task normally; it may still need thinking if the problem requires it.
- user_requested_web only expresses search intent; it does not automatically raise the thinking level.
`;

function extractThinkingCategory(label) {
  const value = String(label || '').trim().toLowerCase();
  if (value.includes('advanced_thinking')) return 'advanced';
  if (value.includes('medium_thinking')) return 'medium';
  if (value.includes('minimum_thinking')) return 'minimum';
  if (value.includes('no_thinking')) return 'none';
  return 'unknown';
}

function fallbackThinkingLevel(text, context = {}) {
  const value = String(text || '').toLowerCase();
  const preferences = normalizePreferences(context);
  if (preferences.userRequestedThinking && /^(?:oi|olá|ola|e aí|eai|kk+|obrigad[oa])[!.?\s]*$/i.test(value.trim())) return 'minimum';
  if (/\b(?:prove|prova|demonstre|demonstra|derive|derivação|otimize|otimização|debug|depure|arquitetura|restrições interdependentes|modelo matemático|análise profunda|estratégia complexa|múltiplas etapas|múltiplas variáveis)\b/i.test(value)) return 'advanced';
  if (/\b(?:compare|analise|analisa|avalie|avalie criticamente|explique detalhadamente|passo a passo|justifique|interprete|relacione|investigue|por que|como funciona)\b/i.test(value) || (String(text).match(/[?]/g) || []).length > 1) return 'medium';
  if (preferences.userRequestedThinking) return 'minimum';
  return 'none';
}

/** Retorna a profundidade de raciocínio recomendada pelo JEV. */
export async function classifyThinkingLevel(text, {
  timeout = DEFAULT_TIMEOUTS.thinking,
  userRequestedThinking,
  userRequestedWeb,
  userPreferences,
  calculationDecision
} = {}) {
  const preferences = normalizePreferences({}, { userRequestedThinking, userRequestedWeb, userPreferences });
  if (!String(text || '').trim()) {
    return { level: preferences.userRequestedThinking ? 'minimum' : 'none', category: 'unknown', source: 'local', userPreferences: preferences };
  }
  try {
    const result = await postClassification({
      text,
      labels: THINKING_LABELS,
      instructions: THINKING_INSTRUCTIONS + preferenceInstructions(preferences) +
        `\n\nCALCULATION ROUTE FOR THIS MESSAGE: ${calculationDecision || 'not_applicable'}. ` +
        `If the task is being executed entirely by the local deterministic engine and no AI response is needed, choose no_thinking unless the user explicitly activated the thinking switch.`,
      timeout
    });
    const category = extractThinkingCategory(result?.label || result?.category);
    if (category === 'unknown') throw new Error('JEV retornou nível de pensamento desconhecido');
    const level = preferences.userRequestedThinking && category === 'none' ? 'minimum' : category;
    return {
      level,
      category,
      source: level !== category ? 'local-user-override' : 'jev',
      confidence: typeof result?.confidence === 'number' ? result.confidence : null,
      userPreferences: preferences
    };
  } catch (error) {
    const level = fallbackThinkingLevel(text, { userPreferences: preferences });
    return { level, category: 'unknown', source: 'fallback', error: String(error?.message || error), userPreferences: preferences };
  }
}

// -----------------------------------------------------------------------------
// 4) Modelo → configuração Gemini.
// Compatibilidade do nível JEV com os modelos Gemini 3 e 4 usados pelo QuimiBot.
// Hydrogen/Neon aceitam xhigh; Carbon e Gemini 3 usam high como teto.
export function mapThinkingLevelToGemini(level, model = 'gemini-3.8-flash', api = 'generateContent') {
  const normalized = ['none', 'minimum', 'medium', 'advanced'].includes(level) ? level : 'none';
  const modelId = String(model || '').toLowerCase();
  const isGemini25 = /gemini-2\.5/.test(modelId);
  const supportsMinimal = /gemini-(?:3\.6-flash|3\.5-flash(?:-lite)?|3\.1-flash-lite|3-flash-preview|robotics-er-2)/.test(modelId);
  const supportsXhigh = /gemini-4-(?:hydrogen|neon)/.test(modelId);

  if (isGemini25 && api === 'generateContent') {
    const thinkingBudget = normalized === 'none' ? 0 : normalized === 'minimum' ? 1024 : normalized === 'medium' ? 8192 : 16384;
    return { api, model: modelId, generationConfig: { thinkingConfig: { thinkingBudget } }, exactOffSupported: normalized === 'none', requestedLevel: normalized };
  }

  let thinkingLevel;
  let exactOffSupported = false;
  let fallback = null;
  if (normalized === 'none') {
    if (supportsMinimal) {
      thinkingLevel = 'minimal';
      fallback = 'minimal é quase desligado, não garante zero tokens de pensamento';
    } else {
      thinkingLevel = 'low';
      fallback = 'este modelo não oferece desligamento/minimal; low é o menor nível aceito';
    }
  } else if (normalized === 'minimum') {
    thinkingLevel = supportsMinimal ? 'minimal' : 'low';
  } else if (normalized === 'medium') {
    thinkingLevel = 'medium';
  } else {
    thinkingLevel = supportsXhigh ? 'xhigh' : 'high';
  }

  if (api === 'interactions') {
    return {
      api,
      model: modelId,
      generation_config: { thinking_level: thinkingLevel },
      requestedLevel: normalized,
      effectiveLevel: thinkingLevel,
      exactOffSupported,
      fallback
    };
  }
  return {
    api,
    model: modelId,
    generationConfig: { thinkingConfig: { thinkingLevel: thinkingLevel.toUpperCase() } },
    requestedLevel: normalized,
    effectiveLevel: thinkingLevel,
    exactOffSupported,
    fallback
  };
}
