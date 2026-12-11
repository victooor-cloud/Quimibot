/**
 * Roteador de cálculos automáticos.
 * Detecta conteúdo matemático/químico já estruturado e delega a execução
 * exclusivamente aos motores determinísticos existentes no QuimiBot.
 */
import * as M from './math.js';
import * as Chem from './chemistry.js';
import { runCommand } from './calculators.js';

const CHEM_WORDS = /\b(?:qu[ií]mica|mol(?:s|es)?|massa\s+molar|f[oó]rmula(?:s)?|mol[eé]cula(?:s)?|rea[cç][aã]o(?:es)?|balance(?:ar|amento)|elemento(?:s)?\s+qu[ií]mico(?:s)?)\b/i;
// Reconhece pedidos comuns de química mesmo sem fórmula molecular explícita.
const MOLAR_MASS_QUERY_RE = /\bmassa\s+molar\b/i;
const AMOUNT_OF_SUBSTANCE_QUERY_RE = /\b(?:(?:um|uma|1)\s+)?mol(?:s|es)?\s+(?:de|do|da|dos|das)\b/i;
const ARROW_RE = /(?:<[-=]+>|[⇌⇄↔⟷⇋]|[→⟶⟹⇒➔➜➝⇢↦➡]|[-=]+>|>)/;
const FORMULA_TOKEN_RE = /(?<![A-Za-z])(?:\d*)[A-Z][A-Za-z0-9₀-₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻()[\]{}·•.]*(?![A-Za-z])/g;
const MATH_START_WORDS = [...Object.keys(M.FUNCS), 'pi', 'tau', 'phi'];

function cleanFormulaToken(value) {
  return String(value).replace(/[.,;:!?]+$/, '').trim();
}

function isValidFormula(value) {
  const token = cleanFormulaToken(value);
  if (!token) return false;
  try { return Chem.parseFormula(token).size > 0; }
  catch { return false; }
}

function extractFormulaTokens(text, { allowSingle = false } = {}) {
  const matches = String(text).match(FORMULA_TOKEN_RE) || [];
  return matches
    .map(cleanFormulaToken)
    .filter((token, index, all) => {
      if (!isValidFormula(token)) return false;
      const hasDigit = /\d/.test(token);
      const hasMultipleElements = (token.match(/[A-Z]/g) || []).length > 1;
      const isWholeText = cleanFormulaToken(text) === token;
      return hasDigit || hasMultipleElements || (allowSingle && isWholeText) || (allowSingle && all.length > 1);
    });
}

function cleanMathSegment(line) {
  return String(line)
    .replace(/```[a-z]*|```/gi, '')
    .replace(/^\s*(?:\d+\s*[).]|[-*•])\s*/, '')
    .replace(/^\s*\$\$?|\$\$?\s*$/g, '')
    .replace(/^\\\(|\\\)$/g, '')
    .trim();
}

function startsMathAt(value, index) {
  const ch = value[index];
  if (/[0-9(π√]/.test(ch)) return true;
  if (!/[A-Za-z]/.test(ch)) return false;
  const before = value[index - 1] || '';
  if (/[A-Za-z_]/.test(before)) return false;
  const tail = value.slice(index).toLowerCase();
  const word = MATH_START_WORDS.find(name => tail.startsWith(name) && !/[a-z]/.test(tail[name.length] || ''));
  if (word) return true;
  // Uma variável isolada (x, y, z, a...) só inicia uma expressão se vier
  // acompanhada de operador, igualdade, número ou parêntese.
  return /^[a-z]\s*(?:[=+*/^()]|-|\d)/i.test(value.slice(index));
}

function isValidMath(value) {
  const candidate = String(value).trim().replace(/[?!.]+$/, '').trim();
  if (!candidate) return false;
  try {
    if (candidate.includes('=')) {
      const parts = candidate.split('=');
      if (parts.length !== 2) return false;
      M.parseEquation(candidate);
    } else M.parse(candidate);
    return true;
  } catch { return false; }
}

function stripTrailingHumanRequest(value) {
  // O parser matemático aceita letras como variáveis (por exemplo, x e y).
  // Sem esta separação, uma frase como "1+1 e explique o resultado" pode ser
  // interpretada como uma expressão algébrica gigante, contaminando o payload.
  const trailingRequest = /\s+(?:(?:[,;]\s*)?(?:e|depois|ent[aã]o)\s+)?(?:me\s+)?(?:explique|explica|explicar|interprete|interpreta|interpretar|analise|analisa|analisar|justifique|justifica|justificar|ensine|ensina|ensinar|mostre|mostra|mostrar|diga|diz|fale|fala|confira|confere|verifique|verifica|compare|compara|comentar|comente|comenta)\b[\s\S]*$/i;
  const trailingQuestion = /\s+(?:e\s+)?(?:por\s+que|porque|qual\s+(?:o\s+)?(?:significado|sentido)|o\s+que\s+significa|como\s+funciona)\b[\s\S]*$/i;
  return String(value).replace(trailingRequest, '').replace(trailingQuestion, '').trim();
}

function findMathCandidate(segment) {
  const line = cleanMathSegment(segment);
  if (!line) return null;

  // Prefixos explicativos terminados em dois-pontos não fazem parte da conta.
  const colon = line.lastIndexOf(':');
  const source = colon >= 0 ? line.slice(colon + 1).trim() : line;
  if (!source) return null;

  for (let start = 0; start < source.length; start++) {
    if (!startsMathAt(source, start)) continue;
    const raw = stripTrailingHumanRequest(source.slice(start).trim());
    let end = raw.length;
    while (end > 0) {
      const candidate = raw.slice(0, end).trim().replace(/[?!.]+$/, '').trim();
      if (isValidMath(candidate)) return candidate;
      const previousSpace = candidate.lastIndexOf(' ');
      if (previousSpace < 0) break;
      end = previousSpace;
    }
  }
  return null;
}

function extractMathCandidates(text) {
  const segments = String(text)
    .replace(/\?+/g, '\n')
    .replace(/:/g, '\n')
    .split(/[\r\n;]+/);
  const found = [];
  for (const segment of segments) {
    const candidate = findMathCandidate(segment);
    if (candidate) found.push(candidate);
  }
  return found;
}

function extractReaction(text) {
  for (const line of String(text).split(/[\r\n]+/)) {
    if (!ARROW_RE.test(line)) continue;
    const normalized = Chem.normalizeArrows(line);
    const halves = normalized.split(/\s*->\s*/);
    if (halves.length !== 2) continue;
    const left = halves[0].split(/\s*\+\s*/).flatMap(part => extractFormulaTokens(part, { allowSingle: true }));
    const right = halves[1].split(/\s*\+\s*/).flatMap(part => extractFormulaTokens(part, { allowSingle: true }));
    if (!left.length || !right.length) continue;
    const reaction = `${left.join(' + ')} -> ${right.join(' + ')}`;
    try { Chem.balance(reaction); return reaction; }
    catch { /* não é uma reação reconhecida pelo motor */ }
  }
  return null;
}

function exactElement(text) {
  const candidate = String(text)
    .replace(/```[a-z]*|```/gi, '')
    .replace(/^\s*(?:elemento|element|átomo|atomo)\s*[:\-]?\s*/i, '')
    .replace(/[.,;:!?]+$/, '')
    .trim();
  if (!candidate || /\s/.test(candidate)) return null;
  return Chem.findElement(candidate);
}

function detectChemistry(text) {
  const reaction = extractReaction(text);
  if (reaction) return { kind: 'chemistry', operation: 'balance', payload: reaction, candidates: [reaction] };

  const element = exactElement(text);
  if (element) return { kind: 'chemistry', operation: 'element', payload: element.symbol, candidates: [element.symbol] };

  const elementPhrase = String(text).match(/\b(?:elemento|element|[áa]tomo)\s+(?:qu[ií]mico\s+)?(?:de\s+)?([A-Z][a-z]?|[A-Za-zÀ-ÿ]+)\b/);
  if (elementPhrase) {
    const mentioned = Chem.findElement(elementPhrase[1]);
    if (mentioned) return { kind: 'chemistry', operation: 'element', payload: mentioned.symbol, candidates: [mentioned.symbol] };
  }

  const formulas = extractFormulaTokens(text);
  const asksMolarMass = MOLAR_MASS_QUERY_RE.test(text);
  const asksAmountOfSubstance = AMOUNT_OF_SUBSTANCE_QUERY_RE.test(text);

  // Massa molar com fórmula explícita é determinística e usa o motor local.
  // "mol de H2O" não define, sozinho, uma operação numérica: identifica
  // química, mas segue para interpretação em vez de presumir massa molar.
  if (asksAmountOfSubstance) {
    return {
      kind: 'chemistry', operation: 'unresolved', queryType: 'amount_of_substance',
      payload: '', candidates: formulas
    };
  }
  if (formulas.length === 1) {
    return {
      kind: 'chemistry', operation: 'molar',
      ...(asksMolarMass ? { queryType: 'molar_mass' } : {}),
      payload: formulas[0], candidates: formulas
    };
  }
  if (formulas.length > 1) {
    return {
      kind: 'chemistry', operation: 'unresolved',
      ...(asksMolarMass ? { queryType: 'molar_mass' } : {}),
      payload: '', candidates: formulas
    };
  }

  // Expressões como "massa molar de água" ou "mol de tal substância"
  // são reconhecidas como química, mas exigem interpretação de contexto.
  if (asksMolarMass || CHEM_WORDS.test(text)) {
    return {
      kind: 'chemistry', operation: 'unresolved',
      ...(asksMolarMass ? { queryType: 'molar_mass' } : {}),
      payload: '', candidates: formulas
    };
  }
  return null;
}

function buildMathTask(math, source) {
  if (!math.length) return null;
  const allEquations = math.every(item => item.includes('='));
  let coherentSystem = false;
  let underdefined = false;
  try {
    if (allEquations) {
      const variableSets = math.map(item => [...M.freeVars(M.parseEquation(item).ast)]);
      const union = new Set(variableSets.flat());
      if (math.length === 1) underdefined = variableSets[0].length > 1;
      else {
        coherentSystem = variableSets.every(vars => vars.length > 0) && union.size > 0 && union.size <= math.length;
        underdefined = !coherentSystem;
      }
    } else if (math.length === 1) {
      underdefined = M.freeVars(M.parse(math[0])).size > 0;
    }
  } catch { underdefined = true; }
  return {
    kind: 'math',
    operation: underdefined ? 'underdefined' : allEquations ? 'equations' : 'expression',
    payload: math.length === 1 ? math[0] : math,
    candidates: math,
    coherentSystem,
    source
  };
}

/** Identifica um problema matemático/químico sem confundir variáveis X/Y com elementos químicos. */
export function detectAutomaticPayload(text) {
  const source = String(text || '').trim();
  if (!source || /^\s*\//.test(source)) return null;

  // Reações químicas com seta têm prioridade. Já equações matemáticas com '='
  // precisam ser analisadas antes de fórmulas químicas: 7Y, 44Y etc. são
  // expressões com variáveis quando aparecem em uma equação algébrica.
  const reaction = extractReaction(source);
  if (reaction) return { kind: 'chemistry', operation: 'balance', payload: reaction, candidates: [reaction], source };

  const hasMathEquality = /=(?!=|>)/.test(source) && !ARROW_RE.test(source);
  if (hasMathEquality) {
    const math = extractMathCandidates(source);
    if (math.length && math.every(item => item.includes('='))) {
      const task = buildMathTask(math, source);
      if (task) return task;
    }
  }

  // Fórmulas moleculares e elementos só são procurados depois de dar chance
  // ao parser algébrico quando existe uma igualdade explícita.
  const chemistry = detectChemistry(source);
  if (chemistry) return { ...chemistry, source };

  const math = extractMathCandidates(source);
  return buildMathTask(math, source);
}

/**
 * Atalho sem JEV para matemática pura que os motores locais já conseguem
 * resolver com segurança. Frases com intenção humana, exercícios separados,
 * equações incompletas ou sistemas não coerentes continuam passando pelo JEV.
 */
export function isPureDirectMathInput(text, task) {
  if (!task || task.kind !== 'math' || !['expression', 'equations'].includes(task.operation)) return false;
  const source = String(text || '').trim();
  if (!source || /^\s*\//.test(source)) return false;
  // Uma lista numerada é ambígua: pode representar exercícios separados,
  // não necessariamente um sistema simultâneo. Deixe essa decisão ao JEV.
  const numberedItems = (source.match(/(?:^|\n)\s*\d+\s*[).]/g) || []).length;
  if (numberedItems > 1) return false;

  const parts = source
    .replace(/```[a-z]*|```/gi, '')
    .replace(/^\s*\$\$?|\$\$?\s*$/gm, '')
    .replace(/^\\\(|\\\)$/gm, '')
    .split(/[;\r\n]+/)
    .map(cleanMathSegment)
    .filter(Boolean);
  if (!parts.length || parts.length !== task.candidates.length) return false;

  try {
    const parsed = parts.map(part => part.includes('=') ? M.parseEquation(part) : M.parse(part));
    const allEquations = parts.every(part => part.includes('='));
    if (!allEquations) {
      return parts.length === 1 && M.freeVars(parsed[0].ast || parsed[0]).size === 0;
    }

    const variableSets = parsed.map(item => [...M.freeVars(item.ast)]);
    const variables = new Set(variableSets.flat());
    if (parts.length === 1) return variables.size <= 1;
    return Boolean(task.coherentSystem) && variables.size > 0 && variables.size <= parts.length;
  } catch {
    return false;
  }
}

/** Executa apenas payloads que o JEV liberou para cálculo direto. */
export function executeAutomaticPayload(task) {
  if (!task) return null;
  if (task.kind === 'math') {
    const items = Array.isArray(task.payload) ? task.payload : [task.payload];
    if (!items.length) return null;
    if (items.length > 1 && !items.every(item => item.includes('='))) return null;
    if (items.every(item => item.includes('='))) return { kind: 'math', text: runCommand(`/eq ${items.join('; ')}`) };
    if (items.length === 1) return { kind: 'math', text: runCommand(`/calc ${items[0]}`) };
    return null;
  }
  if (task.kind === 'chemistry') {
    if (task.operation === 'balance') return { kind: 'chemistry', text: runCommand(`/balance ${task.payload}`) };
    if (task.operation === 'molar') return { kind: 'chemistry', text: runCommand(`/molar ${task.payload}`) };
    if (task.operation === 'element') return { kind: 'chemistry', text: runCommand(`/elemento ${task.payload}`) };
  }
  return null;
}

const OPENERS = [
  'Claro!', 'Beleza.', 'Pode deixar!', 'Certo!', 'Fácil!', 'Na mão.', 'Pra já!',
  'Combinado!', 'Bora!', 'Tranquilo!', 'Partiu!', 'Fechou!', 'Sem mistério!',
  'Vamos nessa!', 'Já resolvo.', 'Deixa comigo!', 'Tá na mão!', 'Vamos lá!',
  'Rapidinho!', 'Perfeito!', 'É pra já!', 'Boa!', 'Demorou!', 'Vamos direto ao ponto!'
];

const MATH_INTROS = [
  'Segue o cálculo rápido abaixo:', 'Aqui tem um cálculo rápido:', 'Fiz uma solução rápida:',
  'Como é um cálculo bruto, posso resolver rapidamente para você:', 'Resolvi diretamente pelo mecanismo matemático:',
  'O resultado sai assim:', 'Vamos direto à conta:', 'A conta fica assim:', 'Aqui vai a resolução:',
  'Bora conferir o resultado:', 'Sem rodeios, olha só:', 'Resultado do cálculo:',
  'O mecanismo calculou isso:', 'A solução numérica ficou assim:', 'Segui pelo cálculo direto:',
  'Conta feita:', 'A resolução automática ficou assim:', 'Pronto, calculei:',
  'Vamos ao resultado:', 'Fiz a conta sem precisar de uma resposta de IA:',
  'Olha só o resultado dessa conta:', 'Cálculo concluído:', 'Aqui está a conta resolvida:',
  'Passei a expressão pelo cálculo local:'
];

const CHEM_INTROS = [
  'Segue o cálculo químico rápido abaixo:', 'Aqui está o resultado do mecanismo de química:',
  'Resolvi essa parte diretamente pela ferramenta de química:', 'Vamos ao resultado químico:',
  'O cálculo da fórmula ficou assim:', 'Aqui vai a análise química calculada:',
  'Fiz a conta química pelo mecanismo local:', 'Sem precisar de IA generativa, o resultado é:',
  'A ferramenta de química encontrou este resultado:', 'Pronto! Veja o cálculo químico:',
  'Aqui está a resolução da reação:', 'O resultado da fórmula é:',
  'Vamos conferir a composição:', 'A conta química ficou assim:',
  'Segue a resolução feita pelo motor químico:', 'Resultado calculado:',
  'Olha só o que o cálculo encontrou:', 'A resolução automática ficou assim:',
  'Fiz o cálculo da fórmula:', 'Bora conferir o resultado químico:',
  'A ferramenta local resolveu assim:', 'Cálculo químico concluído:',
  'Aqui está o resultado direto:', 'Sem rodeios, olha só:'
];

function pick(values) { return values[Math.floor(Math.random() * values.length)]; }

/** Acrescenta uma abertura local, sem chamar Gemini ou outra IA generativa. */
export function buildAutomaticReply(result) {
  if (!result?.text) return '';
  const intro = result.kind === 'chemistry' ? CHEM_INTROS : MATH_INTROS;
  return `${pick(OPENERS)}\n\n${pick(intro)}\n\n${result.text}`;
}
