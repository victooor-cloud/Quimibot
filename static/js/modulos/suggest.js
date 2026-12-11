/**
 * QuimiBot Suggest
 * Olha o que o usuário está digitando e oferece sugestões de contexto:
 *   · Matemática  → incógnitas (x, y, z), equações, funções: símbolos e atalhos (/eq, /plot…)
 *   · Química     → fórmulas, coeficientes, setas: índices, parênteses, símbolos dos elementos, atalhos (/balance, /molar…)
 *   · Autocorreção opcional → avisa de erros típicos (Fe203 → Fe2O3, H20 → H2O, NaCI → NaCl) sem mexer no texto sozinho.
 *
 * analyze(texto) devolve { context, items } ou null. Cada item:
 *   { kind: 'insert' | 'replace' | 'fix', group, label, hint?, expandedOnly?, ... }
 */
import { parseFormula, getElement, molarMass, balance, normalizeArrows, ELEMENTS } from './chemistry.js';

const SUB = '₀₁₂₃₄₅₆₇₈₉';
export const toSub = s => String(s).replace(/\d/g, d => SUB[d]);
export const prettyFormula = f => String(f).replace(/([A-Za-z)\]])(\d+)/g, (_, a, d) => a + toSub(d));
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ARROW_RE = /->|=>|→|⇌|⟶|⇒|⇄|<=>|<->|(?:^|\s)>(?:\s|$)/;

// ------------------------------------------------------------------ química
function formulaTokens(text, relaxed) {
  const out = []; const re = /[A-Za-z0-9₀-₉()[\]]+/g; let m;
  while ((m = re.exec(text))) {
    const raw = m[0], core = raw.replace(/^\d+/, '');
    if (!/^[A-Z(]/.test(core)) continue;
    let counts; try { counts = parseFormula(core); } catch { continue; }
    const hasDigit = /[0-9₀-₉]/.test(core), hasParen = /[()[\]]/.test(core), onlyLetters = /^[A-Za-z]+$/.test(core);
    const ok = relaxed ? true : (hasDigit || hasParen || (counts.size >= 2 && onlyLetters && core.length >= 3));
    if (ok) out.push({ raw, core, coeff: raw.slice(0, raw.length - core.length), counts, index: m.index });
  }
  return out;
}

/** Erros comuns de digitação em fórmulas. Nunca altera sozinho: só oferece o conserto. */
function formulaFixes(text, hasArrow) {
  const out = [], seen = new Set(); const re = /[A-Za-z0-9₀-₉()[\]]+/g; let m;
  while ((m = re.exec(text))) {
    const raw = m[0], lead = raw.match(/^\d+/)?.[0] || '', core = raw.slice(lead.length);
    if (!/^[A-Z(]/.test(core) || seen.has(raw)) continue;
    let fixed = core;
    // zero no lugar da letra O:  Fe203 → Fe2O3 · H2S04 → H2SO4 · N02 → NO2 · H20 → H2O
    fixed = fixed.replace(/(\d)0(?=\d)/g, '$1O')                              // 203 → 2O3
                 .replace(/([A-Z)])0(?=[1-9])/g, '$1O');                         // S04 → SO4
    if (/^[A-Z][a-z]?[1-9]0$/.test(core) && (core.length <= 4 || hasArrow)) fixed = core.replace(/0$/, 'O'); // H20 → H2O
    // I maiúsculo no lugar de l: NaCI → NaCl
    fixed = fixed.replace(/^(H|Na|K|Li|Ag|Ca|Mg|Ba|Zn|Al|Fe|Cu)(\d?)CI(\d*)$/, '$1$2Cl$3').replace(/^CI(\d*)$/, 'Cl$1');
    if (fixed === core) continue;
    try { parseFormula(fixed); } catch { continue; }
    seen.add(raw); out.push({ kind: 'fix', group: 'Corrigir', label: `${raw} → ${prettyFormula(lead + fixed)}`, hint: 'corrigir', from: raw, to: lead + fixed, tone: 'warn' });
  }
  return out;
}

const CHEM_WORDS = /\b(mol|molar|rea[cç][aã]o|reag|produto|[aá]cido|base|sal|[íi]on|el[eé]tron|elemento|[aá]tomo|atomo|oxida|combust|liga[cç][aã]o|mol[eé]cula|f[óo]rmula|qu[íi]mica|balance)/i;
const CHEM_COMMANDS = /^\s*\/(balance|balancear|molar|massa|elemento|element|atomo|átomo|tabela)\b/i;
const MATH_COMMANDS = /^\s*\/(calc|calcular|eq|equacao|equação|resolver|sistema|bhaskara|plot|grafico|gráfico|deriv|derivada|integral)\b/i;

const CHEM_SYMBOLS = [
  { label: '→', insert: ' → ' }, { label: '+', insert: ' + ' }, { label: '₂', insert: '₂' }, { label: '( )', insert: '()', back: 1 },
  { label: '⇌', insert: ' ⇌ ' }, { label: '₃', insert: '₃' }, { label: '₄', insert: '₄' },
  { label: '(aq)', insert: '(aq)' }, { label: '(s)', insert: '(s)' }, { label: '(l)', insert: '(l)' }, { label: '(g)', insert: '(g)' },
  { label: '⁺', insert: '⁺' }, { label: '⁻', insert: '⁻' }, { label: '↑', insert: '↑' }, { label: '↓', insert: '↓' }, { label: 'Δ', insert: 'Δ' }
];
const SYMBOLS_VISIBLE = 4;
const COMMON_ELEMENTS = 'H C N O F Na Mg Al Si P S Cl K Ca Fe Cu Zn Ag Au Hg Pb'.split(' ');

// ------------------------------------------------------------------ matemática
const MATH_SYMBOLS = [
  { label: 'x', insert: 'x' }, { label: 'x²', insert: 'x^2', hint: 'quadrado' }, { label: '√( )', insert: 'sqrt()', back: 1, hint: 'raiz' },
  { label: '=', insert: ' = ' }, { label: '( )', insert: '()', back: 1 }, { label: '^', insert: '^', hint: 'potência' }, { label: '/', insert: '/' },
  { label: 'π', insert: 'π' }, { label: '±', insert: '±' }, { label: '≤', insert: ' ≤ ' }, { label: '≥', insert: ' ≥ ' }, { label: '∞', insert: '∞' },
  { label: 'sen( )', insert: 'sin()', back: 1 }, { label: 'cos( )', insert: 'cos()', back: 1 }, { label: 'tan( )', insert: 'tan()', back: 1 },
  { label: 'log( )', insert: 'log()', back: 1 }, { label: 'ln( )', insert: 'ln()', back: 1 }, { label: '|x|', insert: 'abs()', back: 1 },
  { label: '∫', insert: '∫' }, { label: '∑', insert: '∑' }, { label: 'Δ', insert: 'Δ' }, { label: 'y', insert: 'y' }
];

function mathInfo(text) {
  const hasVar = /(?:^|[^A-Za-zÀ-ú0-9_])[xyz](?![A-Za-zÀ-ú])/.test(text) || /\d[xyz](?![A-Za-zÀ-ú])/.test(text);
  const opNearVar = /\d\s*[xyz](?![A-Za-zÀ-ú])|(?:^|[^A-Za-zÀ-ú])[xyz]\s*[\^+\-*/=²³(]|[\^+\-*/=(]\s*[xyz](?![A-Za-zÀ-ú])/.test(text);
  const hasFn = /\b(sen|sin|cos|tan|log|ln|sqrt|raiz)\s*\(|[√∫∑]|\d\s*\^|\^\s*\d/.test(text);
  const hasEq = /=/.test(text) && hasVar;
  const arith = /\d\s*[+*/^×÷]\s*[\d(]/.test(text);
  const isMath = (hasVar && opNearVar) || hasFn || hasEq || arith;
  // trecho que parece expressão (o maior pedaço com cara de matemática que contém x/y/z)
  let expr = text.trim();
  const pieces = text.match(/[0-9xyz+\-*/^=().,\s√π²³]{3,}/g);
  if (pieces) { const best = pieces.filter(p => /[xyz]/.test(p)).sort((a, b) => b.length - a.length)[0] || pieces.sort((a, b) => b.length - a.length)[0]; if (best) expr = best.trim(); }
  return { isMath, hasVar, hasEq, expr };
}

// ------------------------------------------------------------------ principal
export function analyze(text) {
  if (!text || !text.trim()) return null;
  const items = []; const push = it => items.push(it);
  const slashChem = CHEM_COMMANDS.test(text), slashMath = MATH_COMMANDS.test(text);
  const hasArrow = ARROW_RE.test(text) || /[-=]+>/.test(text);
  const relaxed = hasArrow || slashChem || /\s\+\s/.test(text);
  const fixes = formulaFixes(text, hasArrow);
  const typo = new Set(fixes.map(f => f.from));
  const formulas = formulaTokens(text, relaxed).filter(f => !typo.has(f.raw));
  const lone = /^\d*[A-Z][a-z]?$/.test(text.trim()) && !!getElement(text.trim().replace(/^\d+/, ''));
  const chem = lone || slashChem || formulas.length > 0 || hasArrow || CHEM_WORDS.test(text) || fixes.length > 0;
  const math = slashMath ? true : mathInfo(text).isMath;
  if (!chem && !math) return null;

  const mi = mathInfo(text);
  let context = chem && (!math || slashChem || formulas.length || hasArrow) ? 'quimica' : 'matematica';
  if (slashMath && !slashChem) context = 'matematica';

  // ---- correções (sempre primeiro, sempre opcionais)
  fixes.forEach(push);

  if (context === 'quimica') {
    const body = text.replace(/^\s*\/\w+\s*/, '').trim();
    // reação detectada → coeficientes + balancear
    if (hasArrow && body) {
      try {
        const r = balance(body);
        const pretty = prettyFormula(r.balanced.replace(/->/g, '→'));
        push({ kind: 'replace', group: 'Detectado', label: '🔁 Balancear', hint: `coef. ${r.coeffs.join('·')}`, replaceWith: `/balance ${body}`, tone: 'action' });
        const already = normalizeArrows(body).replace(/\s/g, '') === normalizeArrows(r.balanced).replace(/\s/g, '');
        if (!already) push({ kind: 'replace', group: 'Detectado', label: `✓ ${pretty}`, hint: 'usar coeficientes', replaceWith: pretty, tone: 'action' });
      } catch { /* reação incompleta: segue com símbolos */ }
    }
    // fórmula única → massa molar / elemento
    const uniq = [...new Map(formulas.map(f => [f.core, f])).values()];
    if (!hasArrow && uniq.length === 1 && !slashChem) {
      const f = uniq[0];
      try { const { total } = molarMass(f.core); push({ kind: 'replace', group: 'Detectado', label: `⚖️ ${prettyFormula(f.core)}`, hint: `${total.toFixed(3).replace('.', ',')} g/mol`, replaceWith: `/molar ${f.core}`, tone: 'action' }); } catch { /* ignora */ }
    }
    // completar o elemento que está sendo digitado: "H" → He, Hf, Hg… (nunca o que já está escrito; troca a letra, não duplica)
    const partial = text.match(/([A-Z][a-z]?)$/)?.[1];
    if (partial) {
      const all = ELEMENTS.map(e => e.symbol);
      const starts = all.filter(x => x !== partial && x.startsWith(partial));
      const holds = all.filter(x => x !== partial && !x.startsWith(partial) && x.includes(partial));
      [...starts, ...holds].slice(0, 6).forEach(sym => push({ kind: 'replace', group: 'Completar', label: sym, hint: getElement(sym)?.name, replaceWith: text.slice(0, text.length - partial.length) + sym, tone: 'element' }));
    }
    CHEM_SYMBOLS.forEach((s, i) => push({ kind: 'insert', group: 'Símbolos', tone: 'symbol', expandedOnly: i >= SYMBOLS_VISIBLE, ...s }));
    COMMON_ELEMENTS.forEach(sym => push({ kind: 'insert', group: 'Elementos', label: sym, hint: getElement(sym)?.name, insert: sym, tone: 'element', expandedOnly: true }));
  } else {
    const expr = mi.expr.replace(/^\s*\/\w+\s*/, '').trim();
    if (expr) {
      if (mi.hasEq || /=/.test(expr)) push({ kind: 'replace', group: 'Detectado', label: '📐 Resolver', hint: '/eq', replaceWith: `/eq ${expr}`, tone: 'action' });
      if (mi.hasVar && !/=/.test(expr)) {
        push({ kind: 'replace', group: 'Detectado', label: '📈 Gráfico', hint: '/plot', replaceWith: `/plot ${expr}`, tone: 'action' });
        push({ kind: 'replace', group: 'Detectado', label: '∂ Derivar', hint: '/deriv', replaceWith: `/deriv ${expr}`, tone: 'action' });
      }
      if (!mi.hasVar && !/=/.test(expr) && /[0-9]/.test(expr) && /[+\-*/^√]/.test(expr)) push({ kind: 'replace', group: 'Detectado', label: '🧮 Calcular', hint: '/calc', replaceWith: `/calc ${expr}`, tone: 'action' });
    }
    MATH_SYMBOLS.forEach((s, i) => push({ kind: 'insert', group: 'Símbolos', tone: 'symbol', expandedOnly: i >= 8, ...s }));
  }
  return { context, items };
}
