/**
 * QuimiBot Math Engine
 * Parser de expressões, avaliador, derivada simbólica e conversão para LaTeX.
 * Sem dependências externas.
 */

const sec = x => 1 / Math.cos(x), csc = x => 1 / Math.sin(x), cot = x => 1 / Math.tan(x);
const fact = n => {
  if (n < 0 || !Number.isFinite(n)) return NaN;
  if (Number.isInteger(n)) { let r = 1; for (let i = 2; i <= n && i < 171; i++) r *= i; return n > 170 ? Infinity : r; }
  return gamma(n + 1);
};
function gamma(z) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1; let x = c[0]; const t = z + g + 0.5;
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}

export const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
  ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, exp: Math.exp,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, sec, csc, cot,
  min: Math.min, max: Math.max, pow: Math.pow, mod: (a, b) => ((a % b) + b) % b, atan2: Math.atan2,
  root: (n, x) => (x < 0 && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n)), fact
};
const CONSTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2 };
const FUNC_NAMES = Object.keys(FUNCS).sort((a, b) => b.length - a.length);
const CONST_NAMES = Object.keys(CONSTS).sort((a, b) => b.length - a.length);

// ---------------------------------------------------------------- tokenizer
function normalize(src) {
  // A entrada matemática não diferencia X de x nem SQRT de sqrt.
  return String(src).toLowerCase()
    .replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/π/g, 'pi')
    .replace(/²/g, '^2').replace(/³/g, '^3').replace(/√/g, 'sqrt').replace(/\*\*/g, '^')
    .replace(/(\d),(\d)/g, '$1.$2').replace(/\bx\b\s*(?=\d)/g, 'x*');
}

function tokenize(src) {
  const s = normalize(src), out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/);
      if (!m) throw new Error(`Número inválido perto de "${s.slice(i, i + 4)}"`);
      // evita confundir 2e (constante e) com notação científica
      let txt = m[0];
      if (m[2] && /[a-zA-Z]/.test(s[i + txt.length] || '')) txt = m[1];
      out.push({ t: 'num', v: parseFloat(txt) }); i += txt.length; continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      const rest = s.slice(i);
      const f = FUNC_NAMES.find(n => rest.startsWith(n) && !/[a-zA-Z]/.test(rest[n.length] || '') ) ||
                FUNC_NAMES.find(n => rest.startsWith(n) && out.length === 0 && n.length > 2);
      if (f) { out.push({ t: 'func', n: f }); i += f.length; continue; }
      const k = CONST_NAMES.find(n => rest.startsWith(n));
      if (k) { out.push({ t: 'const', n: k }); i += k.length; continue; }
      out.push({ t: 'var', n: c }); i++; continue;
    }
    if ('+-*/^(),!='.includes(c)) { out.push({ t: 'op', v: c }); i++; continue; }
    throw new Error(`Símbolo não reconhecido: "${c}"`);
  }
  return out;
}

// ---------------------------------------------------------------- parser -> AST
export function parse(src) {
  const toks = tokenize(src); let p = 0;
  const peek = () => toks[p], next = () => toks[p++];
  const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
  const startsPrimary = () => { const t = peek(); return t && (t.t === 'num' || t.t === 'var' || t.t === 'const' || t.t === 'func' || (t.t === 'op' && t.v === '(')); };

  function expr() {
    let l = term();
    while (isOp('+') || isOp('-')) { const op = next().v; l = { t: 'bin', op, l, r: term() }; }
    return l;
  }
  function term() {
    let l = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) { const op = next().v; l = { t: 'bin', op, l, r: unary() }; }
      else if (startsPrimary()) l = { t: 'bin', op: '*', l, r: unary() };
      else break;
    }
    return l;
  }
  function unary() {
    if (isOp('-')) { next(); return { t: 'neg', a: unary() }; }
    if (isOp('+')) { next(); return unary(); }
    return power();
  }
  function power() {
    const b = postfix();
    if (isOp('^')) { next(); const e = isOp('-') ? (next(), { t: 'neg', a: unaryPow() }) : unaryPow(); return { t: 'bin', op: '^', l: b, r: e }; }
    return b;
  }
  function unaryPow() { return isOp('-') ? (next(), { t: 'neg', a: unaryPow() }) : power(); }
  function postfix() {
    let n = primary();
    while (isOp('!')) { next(); n = { t: 'call', f: 'fact', args: [n] }; }
    return n;
  }
  function primary() {
    const t = next();
    if (!t) throw new Error('A expressão terminou antes da hora');
    if (t.t === 'num') return { t: 'num', v: t.v };
    if (t.t === 'const') return { t: 'const', n: t.n };
    if (t.t === 'var') return { t: 'var', n: t.n };
    if (t.t === 'func') {
      let exp = null;
      if (isOp('^')) { next(); exp = isOp('-') ? (next(), { t: 'neg', a: primary() }) : primary(); }
      let args;
      if (isOp('(')) {
        next(); args = [expr()];
        while (isOp(',')) { next(); args.push(expr()); }
        if (!isOp(')')) throw new Error('Faltou fechar um parêntese ")"');
        next();
      } else args = [power()];
      const call = { t: 'call', f: t.n, args };
      return exp ? { t: 'bin', op: '^', l: call, r: exp } : call;
    }
    if (t.t === 'op' && t.v === '(') {
      const e = expr();
      if (!isOp(')')) throw new Error('Faltou fechar um parêntese ")"');
      next(); return e;
    }
    throw new Error(`Não entendi "${t.v ?? t.n}" ali`);
  }

  const ast = expr();
  if (p < toks.length) throw new Error(`Sobrou algo no final: "${toks[p].v ?? toks[p].n}"`);
  return ast;
}

/** Divide "lhs = rhs" em AST f = lhs - rhs. */
export function parseEquation(src) {
  const parts = String(src).split('=');
  if (parts.length === 1) return { ast: parse(parts[0]), hasEq: false };
  if (parts.length !== 2) throw new Error('Use um único sinal de "=" por equação');
  return { ast: { t: 'bin', op: '-', l: parse(parts[0]), r: parse(parts[1]) }, hasEq: true, lhs: parse(parts[0]), rhs: parse(parts[1]) };
}

// ---------------------------------------------------------------- evaluate
export function compile(ast) {
  switch (ast.t) {
    case 'num': { const v = ast.v; return () => v; }
    case 'const': { const v = CONSTS[ast.n]; return () => v; }
    case 'var': { const n = ast.n; return (vars) => { const v = vars[n]; if (v === undefined) throw new Error(`A variável "${n}" não tem valor`); return v; }; }
    case 'neg': { const a = compile(ast.a); return v => -a(v); }
    case 'bin': {
      const l = compile(ast.l), r = compile(ast.r);
      switch (ast.op) {
        case '+': return v => l(v) + r(v);
        case '-': return v => l(v) - r(v);
        case '*': return v => l(v) * r(v);
        case '/': return v => l(v) / r(v);
        case '^': return v => { const b = l(v), e = r(v); if (b < 0 && !Number.isInteger(e)) { const inv = 1 / e; if (Number.isInteger(inv) && inv % 2 === 1) return -Math.pow(-b, e); } return Math.pow(b, e); };
      }
      break;
    }
    case 'call': { const f = FUNCS[ast.f], args = ast.args.map(compile); return v => f(...args.map(a => a(v))); }
  }
  throw new Error('Nó desconhecido');
}

export function evaluate(src, vars = {}) {
  const ast = typeof src === 'string' ? parse(src) : src;
  return compile(ast)(vars);
}

export function freeVars(ast, set = new Set()) {
  if (ast.t === 'var') set.add(ast.n);
  else if (ast.t === 'bin') { freeVars(ast.l, set); freeVars(ast.r, set); }
  else if (ast.t === 'neg') freeVars(ast.a, set);
  else if (ast.t === 'call') ast.args.forEach(a => freeVars(a, set));
  return set;
}
const has = (ast, v) => freeVars(ast).has(v);

// ---------------------------------------------------------------- simplify / derivative
const N = v => ({ t: 'num', v });
const isNum = (a, v) => a.t === 'num' && (v === undefined || a.v === v);

export function simplify(a) {
  switch (a.t) {
    case 'neg': {
      const x = simplify(a.a);
      if (x.t === 'num') return N(-x.v);
      if (x.t === 'neg') return x.a;
      return { t: 'neg', a: x };
    }
    case 'call': {
      const args = a.args.map(simplify);
      if (a.f === 'ln' && args[0].t === 'const' && args[0].n === 'e') return N(1);
      return { t: 'call', f: a.f, args };
    }
    case 'bin': {
      const l = simplify(a.l), r = simplify(a.r);
      if (l.t === 'num' && r.t === 'num') {
        const v = { '+': l.v + r.v, '-': l.v - r.v, '*': l.v * r.v, '/': l.v / r.v, '^': Math.pow(l.v, r.v) }[a.op];
        if (Number.isFinite(v) && (a.op !== '/' || Number.isInteger(v)) && (a.op !== '^' || Number.isInteger(v))) return N(v);
      }
      switch (a.op) {
        case '+': if (isNum(l, 0)) return r; if (isNum(r, 0)) return l; if (r.t === 'neg') return simplify({ t: 'bin', op: '-', l, r: r.a }); break;
        case '-': if (isNum(r, 0)) return l; if (isNum(l, 0)) return simplify({ t: 'neg', a: r }); if (r.t === 'neg') return { t: 'bin', op: '+', l, r: r.a }; break;
        case '*':
          if (isNum(l, 0) || isNum(r, 0)) return N(0);
          if (isNum(l, 1)) return r; if (isNum(r, 1)) return l;
          if (isNum(l, -1)) return simplify({ t: 'neg', a: r }); if (isNum(r, -1)) return simplify({ t: 'neg', a: l });
          if (l.t === 'neg') return simplify({ t: 'neg', a: { t: 'bin', op: '*', l: l.a, r } });
          if (r.t === 'neg') return simplify({ t: 'neg', a: { t: 'bin', op: '*', l, r: r.a } });
          if (r.t === 'num' && l.t !== 'num') return { t: 'bin', op: '*', l: r, r: l };
          if (l.t === 'num' && r.t === 'bin' && r.op === '*' && r.l.t === 'num') return { t: 'bin', op: '*', l: N(l.v * r.l.v), r: r.r };
          break;
        case '/': if (JSON.stringify(l) === JSON.stringify(r) && !isNum(l, 0)) return N(1); if (isNum(l, 0)) return N(0); if (isNum(r, 1)) return l; if (l.t === 'neg') return simplify({ t: 'neg', a: { t: 'bin', op: '/', l: l.a, r } }); break;
        case '^': if (isNum(r, 0)) return N(1); if (isNum(r, 1)) return l; if (isNum(l, 1)) return N(1); break;
      }
      return { t: 'bin', op: a.op, l, r };
    }
  }
  return a;
}
const simp = a => { let x = simplify(a), y = simplify(x); return JSON.stringify(x) === JSON.stringify(y) ? y : simplify(y); };

const B = (op, l, r) => ({ t: 'bin', op, l, r });
const C = (f, ...args) => ({ t: 'call', f, args });

export function derivative(a, v = 'x') {
  const d = n => derivative(n, v);
  switch (a.t) {
    case 'num': case 'const': return N(0);
    case 'var': return N(a.n === v ? 1 : 0);
    case 'neg': return { t: 'neg', a: d(a.a) };
    case 'bin': {
      const { l, r } = a;
      switch (a.op) {
        case '+': return B('+', d(l), d(r));
        case '-': return B('-', d(l), d(r));
        case '*': return B('+', B('*', d(l), r), B('*', l, d(r)));
        case '/': return B('/', B('-', B('*', d(l), r), B('*', l, d(r))), B('^', r, N(2)));
        case '^':
          if (!has(r, v)) return B('*', B('*', r, B('^', l, B('-', r, N(1)))), d(l));
          if (!has(l, v)) return B('*', B('*', a, C('ln', l)), d(r));
          return B('*', a, B('+', B('*', d(r), C('ln', l)), B('/', B('*', r, d(l)), l)));
      }
      break;
    }
    case 'call': {
      const u = a.args[0], du = d(u);
      const chain = f => B('*', f, du);
      switch (a.f) {
        case 'sin': return chain(C('cos', u));
        case 'cos': return chain({ t: 'neg', a: C('sin', u) });
        case 'tan': return chain(B('/', N(1), B('^', C('cos', u), N(2))));
        case 'asin': case 'arcsin': return chain(B('/', N(1), C('sqrt', B('-', N(1), B('^', u, N(2))))));
        case 'acos': case 'arccos': return chain({ t: 'neg', a: B('/', N(1), C('sqrt', B('-', N(1), B('^', u, N(2))))) });
        case 'atan': case 'arctan': return chain(B('/', N(1), B('+', N(1), B('^', u, N(2)))));
        case 'sinh': return chain(C('cosh', u));
        case 'cosh': return chain(C('sinh', u));
        case 'tanh': return chain(B('/', N(1), B('^', C('cosh', u), N(2))));
        case 'sqrt': return chain(B('/', N(1), B('*', N(2), C('sqrt', u))));
        case 'cbrt': return d(B('^', u, B('/', N(1), N(3))));
        case 'exp': return chain(a);
        case 'ln': return chain(B('/', N(1), u));
        case 'log': case 'log10': return chain(B('/', N(1), B('*', u, C('ln', N(10)))));
        case 'log2': return chain(B('/', N(1), B('*', u, C('ln', N(2)))));
        case 'abs': return chain(B('/', u, a));
        case 'sec': return chain(B('*', a, C('tan', u)));
        case 'csc': return chain({ t: 'neg', a: B('*', a, C('cot', u)) });
        case 'cot': return chain({ t: 'neg', a: B('/', N(1), B('^', C('sin', u), N(2))) });
      }
      throw new Error(`Não sei derivar "${a.f}" ainda`);
    }
  }
  throw new Error('Não consegui derivar isso');
}
export const derive = (ast, v = 'x') => simp(derivative(ast, v));

// ---------------------------------------------------------------- formatting
export function fmt(n, digits = 10) {
  if (Number.isNaN(n)) return 'indefinido';
  if (n === Infinity) return '∞'; if (n === -Infinity) return '-∞';
  if (Math.abs(n) < 1e-13) return '0';
  const r = parseFloat(n.toPrecision(digits));
  const s = String(r);
  if (/e/i.test(s)) { const [m, e] = s.split(/e/i); return `${m} × 10^${parseInt(e, 10)}`; }
  return s.replace('.', ',');
}
/** Número em LaTeX (usa vírgula decimal brasileira). */
export function fmtTex(n, digits = 10) {
  if (Number.isNaN(n)) return '\\text{indefinido}';
  if (n === Infinity) return '\\infty'; if (n === -Infinity) return '-\\infty';
  if (Math.abs(n) < 1e-13) return '0';
  const r = parseFloat(n.toPrecision(digits)), s = String(r);
  if (/e/i.test(s)) { const [m, e] = s.split(/e/i); return `${m.replace('.', '{,}')} \\times 10^{${parseInt(e, 10)}}`; }
  return s.replace('.', '{,}');
}

/** Tenta escrever n como fração p/q (q <= max). */
export function toFraction(n, max = 1000) {
  if (!Number.isFinite(n) || Number.isInteger(n)) return null;
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, x = Math.abs(n);
  for (let i = 0; i < 20; i++) {
    const a = Math.floor(x), h2 = a * h1 + h0, k2 = a * k1 + k0;
    h0 = h1; h1 = h2; k0 = k1; k1 = k2;
    if (k1 > max) return null;
    if (Math.abs(Math.abs(n) - h1 / k1) < 1e-12 * Math.max(1, Math.abs(n))) return { p: Math.sign(n) * h1, q: k1 };
    const f = x - a; if (f < 1e-14) break; x = 1 / f;
  }
  return null;
}
export const fracTex = f => (f.p < 0 ? '-' : '') + `\\frac{${Math.abs(f.p)}}{${f.q}}`;

// ---------------------------------------------------------------- AST -> LaTeX
const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 2.5, '^': 4 };
const prec = a => a.t === 'bin' ? PREC[a.op] : a.t === 'neg' ? PREC.neg : a.t === 'num' && a.v < 0 ? 2.5 : 5;
const FN_TEX = { sin: '\\sin', cos: '\\cos', tan: '\\tan', asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan', arcsin: '\\arcsin', arccos: '\\arccos', arctan: '\\arctan',
  sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', ln: '\\ln', log: '\\log', log10: '\\log', sec: '\\sec', csc: '\\csc', cot: '\\cot' };

export function toLatex(a) {
  const wrap = (n, min) => prec(n) < min ? `\\left(${toLatex(n)}\\right)` : toLatex(n);
  switch (a.t) {
    case 'num': return fmtTex(a.v);
    case 'const': return a.n === 'pi' ? '\\pi' : a.n === 'tau' ? '\\tau' : a.n === 'phi' ? '\\varphi' : 'e';
    case 'var': return a.n;
    case 'neg': return '-' + wrap(a.a, 2.5 + 0.1 > prec(a.a) ? 3 : 0);
    case 'bin': {
      const { l, r } = a;
      switch (a.op) {
        case '+': return `${toLatex(l)} + ${toLatex(r)}`;
        case '-': return `${toLatex(l)} - ${wrap(r, 2)}`;
        case '*': {
          const simpleRight = r.t === 'var' || r.t === 'const' || r.t === 'call' || (r.t === 'bin' && r.op === '^' && (r.l.t === 'var' || r.l.t === 'const')) || (r.t === 'bin' && r.op === '*' && (r.l.t === 'var' || r.l.t === 'call'));
          const sep = l.t === 'num' && simpleRight ? ' ' : ' \\cdot ';
          return `${wrap(l, 2)}${sep}${wrap(r, 2)}`;
        }
        case '/': return `\\frac{${toLatex(l)}}{${toLatex(r)}}`;
        case '^':
          if (l.t === 'call' && FN_TEX[l.f]) return `${FN_TEX[l.f]}^{${toLatex(r)}}\\left(${l.args.map(toLatex).join(', ')}\\right)`;
          return `${l.t === 'var' || l.t === 'const' || (l.t === 'num' && l.v >= 0) ? toLatex(l) : `\\left(${toLatex(l)}\\right)`}^{${toLatex(r)}}`;
      }
      break;
    }
    case 'call': {
      const x = a.args[0];
      switch (a.f) {
        case 'sqrt': return `\\sqrt{${toLatex(x)}}`;
        case 'cbrt': return `\\sqrt[3]{${toLatex(x)}}`;
        case 'abs': return `\\left|${toLatex(x)}\\right|`;
        case 'exp': return `e^{${toLatex(x)}}`;
        case 'log2': return `\\log_{2}\\left(${toLatex(x)}\\right)`;
        case 'fact': return `${wrap(x, 5)}!`;
        case 'pow': return `${wrap(x, 5)}^{${toLatex(a.args[1])}}`;
        case 'root': return `\\sqrt[${toLatex(x)}]{${toLatex(a.args[1])}}`;
      }
      const name = FN_TEX[a.f] || `\\operatorname{${a.f}}`;
      return `${name}\\left(${a.args.map(toLatex).join(', ')}\\right)`;
    }
  }
  return '?';
}

// ---------------------------------------------------------------- numeric tools
export function integrate(fn, a, b, n = 2000) {
  if (n % 2) n++;
  const h = (b - a) / n; let s = fn(a) + fn(b);
  for (let i = 1; i < n; i++) s += fn(a + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}

/** Raízes reais de f em [lo, hi] por varredura + bisseção. */
export function findRoots(f, lo = -100, hi = 100, steps = 12000) {
  const roots = [];
  const h = (hi - lo) / steps;
  const add = r => {
    if (Number.isFinite(r) && !roots.some(q => Math.abs(q - r) < 1e-7 * Math.max(1, Math.abs(r)))) roots.push(r);
  };
  let x0 = lo, y0;
  try { y0 = f(x0); } catch { y0 = NaN; }

  for (let i = 1; i <= steps; i++) {
    const x1 = lo + i * h;
    let y1;
    try { y1 = f(x1); } catch { y1 = NaN; }

    if (Number.isFinite(y0) && y0 === 0) add(x0);
    if (Number.isFinite(y0) && Number.isFinite(y1) &&
        (y0 < 0 && y1 > 0 || y0 > 0 && y1 < 0)) {
      let a = x0, b = x1, fa = y0;
      for (let k = 0; k < 120; k++) {
        const m = a + (b - a) / 2;
        const fm = f(m);
        if (!Number.isFinite(fm)) break;
        if (fm === 0) { a = b = m; break; }
        if (fa < 0 && fm > 0 || fa > 0 && fm < 0) b = m;
        else { a = m; fa = fm; }
        if (Math.abs(b - a) <= 1e-12 * Math.max(1, Math.abs(m))) break;
      }
      add(a + (b - a) / 2);
    }
    x0 = x1; y0 = y1;
  }
  if (Number.isFinite(y0) && y0 === 0) add(hi);

  // Procura raízes de multiplicidade par (a curva toca o eixo sem cruzá-lo).
  const g = x => {
    const y = f(x);
    return Number.isFinite(y) ? Math.abs(y) : Infinity;
  };
  for (let i = 1; i < steps; i++) {
    const xa = lo + (i - 1) * h, xb = lo + i * h, xc = lo + (i + 1) * h;
    const ga = g(xa), gb = g(xb), gc = g(xc);
    if (gb <= ga && gb <= gc && gb < 1e-5) {
      let a = xa, b = xc;
      for (let k = 0; k < 80; k++) {
        const m1 = a + (b - a) / 3, m2 = b - (b - a) / 3;
        if (g(m1) < g(m2)) b = m2; else a = m1;
      }
      const r = (a + b) / 2;
      if (g(r) < 1e-8) add(r);
    }
  }
  return roots.sort((p, q) => p - q);
}

/** Resolve sistema linear n x n. Retorna { vars, A, b, solution } ou lança erro. */
export function solveLinear(eqs) {
  const asts = eqs.map(e => parseEquation(e).ast);
  const set = new Set(); asts.forEach(a => freeVars(a, set));
  const order = ['x', 'y', 'z', 'w', 'a', 'b', 'c'];
  const vars = [...set].sort((p, q) => (order.indexOf(p) < 0 ? 99 : order.indexOf(p)) - (order.indexOf(q) < 0 ? 99 : order.indexOf(q)) || p.localeCompare(q));
  if (vars.length !== asts.length) throw new Error(`Preciso de ${vars.length} equações para ${vars.length} incógnitas (${vars.join(', ')}); recebi ${asts.length}.`);
  const fns = asts.map(compile), zero = Object.fromEntries(vars.map(v => [v, 0]));
  const A = [], b = [];
  fns.forEach(f => {
    const c0 = f(zero), row = vars.map(v => f({ ...zero, [v]: 1 }) - c0);
    const probe = Object.fromEntries(vars.map((v, i) => [v, 1.7 + i * 0.9]));
    const pred = c0 + row.reduce((s, c, i) => s + c * probe[vars[i]], 0);
    if (Math.abs(f(probe) - pred) > 1e-7 * Math.max(1, Math.abs(pred))) throw new Error('O sistema não é linear — consigo resolver só sistemas lineares por aqui.');
    A.push(row); b.push(-c0);
  });
  const n = vars.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-12) return { vars, A, b, solution: null };
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return { vars, A, b, solution: M.map((r, i) => r[n] / r[i]) };
}


/**
 * Resolve numericamente um sistema não linear quadrado.
 * Usa Newton com diferenças finitas, busca amortecida e várias tentativas iniciais.
 * Retorna soluções aproximadas; não promete encontrar todas as raízes.
 */
export function solveNonlinear(eqs, options = {}) {
  const asts = eqs.map(e => parseEquation(e).ast);
  const set = new Set(); asts.forEach(a => freeVars(a, set));
  const order = ['x', 'y', 'z', 'w', 'a', 'b', 'c'];
  const vars = [...set].sort((p, q) =>
    (order.indexOf(p) < 0 ? 99 : order.indexOf(p)) -
    (order.indexOf(q) < 0 ? 99 : order.indexOf(q)) || p.localeCompare(q)
  );
  const n = vars.length;
  if (!n || eqs.length !== n) {
    throw new Error(`Para resolver numericamente, preciso de ${n} equações para ${n} incógnitas; recebi ${eqs.length}.`);
  }
  const fns = asts.map(compile);
  const evaluateSystem = x => {
    const values = Object.fromEntries(vars.map((v, i) => [v, x[i]]));
    return fns.map(fn => fn(values));
  };
  const norm = values => Math.max(...values.map(Math.abs));
  const solveLinearSystem = (A, b) => {
    const m = A.map((row, i) => [...row, b[i]]);
    for (let c = 0; c < n; c++) {
      let pivot = c;
      for (let r = c + 1; r < n; r++)
        if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
      if (!Number.isFinite(m[pivot][c]) || Math.abs(m[pivot][c]) < 1e-14) return null;
      [m[c], m[pivot]] = [m[pivot], m[c]];
      const d = m[c][c];
      for (let k = c; k <= n; k++) m[c][k] /= d;
      for (let r = 0; r < n; r++) if (r !== c) {
        const factor = m[r][c];
        for (let k = 0; k <= n; k++) m[r][k] -= factor * m[c][k];
      }
    }
    return m.map(row => row[n]);
  };
  const roots = [];
  const addRoot = x => {
    if (!roots.some(root => root.every((v, i) =>
      Math.abs(v - x[i]) < 1e-6 * Math.max(1, Math.abs(v), Math.abs(x[i])))))
      roots.push(x.slice());
  };
  const seedValues = [0, 1, -1, 2, -2, 0.5, -0.5, 5, -5, 10, -10];
  let seeds = [[]];
  for (let i = 0; i < n; i++) {
    const next = [];
    for (const prefix of seeds) {
      for (const value of seedValues) {
        next.push([...prefix, value]);
        if (next.length >= 300) break;
      }
      if (next.length >= 300) break;
    }
    seeds = next;
  }
  const maxIterations = options.maxIterations || 100;
  const tolerance = options.tolerance || 1e-9;

  for (const initial of seeds) {
    let x = initial.slice(), converged = false;
    for (let iter = 0; iter < maxIterations; iter++) {
      let fx;
      try { fx = evaluateSystem(x); } catch { break; }
      if (fx.some(v => !Number.isFinite(v))) break;
      const currentNorm = norm(fx);
      if (currentNorm < tolerance) { converged = true; break; }

      const J = Array.from({ length: n }, () => Array(n).fill(0));
      let valid = true;
      for (let c = 0; c < n; c++) {
        const h = 1e-6 * Math.max(1, Math.abs(x[c]));
        const xp = x.slice(), xm = x.slice();
        xp[c] += h; xm[c] -= h;
        let fp, fm;
        try { fp = evaluateSystem(xp); fm = evaluateSystem(xm); } catch { valid = false; break; }
        for (let r = 0; r < n; r++) {
          J[r][c] = (fp[r] - fm[r]) / (2 * h);
          if (!Number.isFinite(J[r][c])) valid = false;
        }
      }
      if (!valid) break;
      const delta = solveLinearSystem(J, fx.map(v => -v));
      if (!delta || delta.some(v => !Number.isFinite(v))) break;

      // Busca amortecida para evitar passos que façam o erro explodir.
      let accepted = false;
      for (let step = 1; step >= 1 / 1024; step /= 2) {
        const candidate = x.map((v, i) => v + step * delta[i]);
        let fc;
        try { fc = evaluateSystem(candidate); } catch { continue; }
        if (fc.every(Number.isFinite) && norm(fc) < currentNorm) {
          x = candidate; accepted = true; break;
        }
      }
      if (!accepted) break;
    }
    if (!converged) {
      try {
        const fx = evaluateSystem(x);
        converged = fx.every(Number.isFinite) && norm(fx) < tolerance * 10;
      } catch { /* tentativa inválida */ }
    }
    if (converged) addRoot(x);
  }
  return { vars, solutions: roots };
}

/** Detecta polinômio de grau <= 2 em v. Retorna {a,b,c} ou null. */
export function quadraticCoeffs(ast, v) {
  const f = compile(ast); const g = x => f({ [v]: x });
  try {
    const y0 = g(0), y1 = g(1), ym1 = g(-1);
    if (![y0, y1, ym1].every(Number.isFinite)) return null;
    const c = y0, a = (y1 + ym1) / 2 - c, b = (y1 - ym1) / 2;
    for (const t of [2, -3, 0.5, 7.25]) {
      const y = g(t);
      if (!Number.isFinite(y) || Math.abs(y - (a * t * t + b * t + c)) > 1e-8 * Math.max(1, Math.abs(y))) return null;
    }
    return { a, b, c };
  } catch { return null; }
}
