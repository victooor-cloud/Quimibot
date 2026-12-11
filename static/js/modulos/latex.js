/**
 * QuimiBot LaTeX Engine
 * Converte LaTeX em MathML (renderizado nativamente pelo navegador com a fonte MathRegular).
 * Suporta frações, raízes, índices, somatórios, integrais, matrizes, sistemas, acentos,
 * letras gregas, símbolos e \ce{...} para fórmulas e reações químicas.
 */

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const GREEK = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', varpi: 'ϖ', rho: 'ρ', varrho: 'ϱ', sigma: 'σ',
  varsigma: 'ς', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω'
};
const GREEK_UP = {
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
};
const OPS = {
  cdot: '⋅', times: '×', div: '÷', pm: '±', mp: '∓', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈',
  equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃',
  supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖', forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨', wedge: '∧', vee: '∨',
  to: '→', rightarrow: '→', leftarrow: '←', gets: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔',
  implies: '⟹', iff: '⟺', mapsto: '↦', uparrow: '↑', downarrow: '↓', rightleftharpoons: '⇌', leftrightharpoons: '⇋',
  longrightarrow: '⟶', longleftarrow: '⟵', circ: '∘', bullet: '•', star: '⋆', ast: '∗', oplus: '⊕', otimes: '⊗', ominus: '⊖',
  perp: '⊥', parallel: '∥', angle: '∠', ll: '≪', gg: '≫', therefore: '∴', because: '∵', triangle: '△', square: '□',
  checkmark: '✓', langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋', mid: '∣', dagger: '†',
  degree: '°', prime: '′', cdots: '⋯', ldots: '…', dots: '…', vdots: '⋮', ddots: '⋱', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ',
  aleph: 'ℵ', emptyset: '∅', varnothing: '∅', infty: '∞', partial: '∂', nabla: '∇', surd: '√', mathrm: null
};
const IDENT_SYM = new Set(['infty', 'partial', 'nabla', 'hbar', 'ell', 'emptyset', 'varnothing', 'aleph', 'Re', 'Im', 'degree']);
const LARGE = { sum: '∑', prod: '∏', coprod: '∐', bigcup: '⋃', bigcap: '⋂', bigoplus: '⨁', bigotimes: '⨂', bigvee: '⋁', bigwedge: '⋀' };
const INTS = { int: '∫', iint: '∬', iiint: '∭', oint: '∮' };
const FUNCS = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'coth',
  'log', 'ln', 'lg', 'exp', 'det', 'gcd', 'arg', 'deg', 'dim', 'ker', 'hom', 'Pr', 'sup', 'inf', 'lim', 'liminf', 'limsup', 'max', 'min', 'mod']);
const LIMFUNCS = new Set(['lim', 'liminf', 'limsup', 'max', 'min', 'sup', 'inf', 'det', 'gcd', 'Pr']);
const DBL = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', H: 'ℍ', P: 'ℙ' };
const ACCENTS = { hat: 'ˆ', widehat: 'ˆ', check: 'ˇ', tilde: '˜', widetilde: '˜', bar: '¯', vec: '→', dot: '˙', ddot: '¨', acute: '´', grave: '`', overrightarrow: '→', overline: '‾', overbrace: '⏞' };
const SPACES = { ',': 0.17, ':': 0.22, ';': 0.28, '!': -0.17, ' ': 0.28, quad: 1, qquad: 2, enspace: 0.5, thinspace: 0.17 };
const VARIANTS = { mathbf: 'bold', boldsymbol: 'bold-italic', bm: 'bold-italic', mathit: 'italic', mathrm: 'normal', mathsf: 'sans-serif', mathtt: 'monospace', mathcal: 'script', mathscr: 'script', mathfrak: 'fraktur', mathbb: 'double-struck', textbf: 'bold', textit: 'italic', textrm: 'normal', text: 'text' };
const DELIM = { '(': '(', ')': ')', '[': '[', ']': ']', '|': '|', '.': '', '/': '/', '\\{': '{', '\\}': '}', '\\|': '‖', '\\langle': '⟨', '\\rangle': '⟩', '\\lfloor': '⌊', '\\rfloor': '⌋', '\\lceil': '⌈', '\\rceil': '⌉', '\\vert': '|', '\\Vert': '‖', '\\lbrace': '{', '\\rbrace': '}' };

const mo = (c, attrs = '') => `<mo${attrs}>${esc(c)}</mo>`;
const mi = (c, variant) => `<mi${variant ? ` mathvariant="${variant}"` : ''}>${esc(c)}</mi>`;
const mn = (c, variant) => `<mn${variant ? ` mathvariant="${variant}"` : ''}>${esc(c)}</mn>`;
const mrow = (inner) => `<mrow>${inner}</mrow>`;
const space = w => `<mspace width="${w}em"></mspace>`;

const BASIC_COLORS = new Set([
  'black','white','red','green','blue','yellow','cyan','magenta','gray','grey','silver','maroon',
  'olive','lime','teal','aqua','navy','purple','fuchsia','orange','aliceblue','antiquewhite',
  'coral','crimson','gold','indigo','ivory','khaki','lavender','orchid','pink','plum','salmon',
  'tan','tomato','turquoise','violet','rebeccapurple','transparent','currentcolor','darkred','darkgreen',
  'darkblue','darkgray','darkgrey','lightgray','lightgrey','lightblue','lightgreen','lightcoral',
  'royalblue','steelblue','firebrick','forestgreen','seagreen','dodgerblue','hotpink','deeppink',
  'lightpink','skyblue','slateblue','sienna','peru','chartreuse','crimson','indigo'
]);
function safeMathColor(value) {
  const color = String(value || '').trim();
  if (/^#[\da-f]{3,8}$/i.test(color)) return color;
  if (BASIC_COLORS.has(color.toLowerCase())) return color.toLowerCase();
  if (/^(?:rgb|rgba|hsl|hsla)\(\s*[\d.%+\-,\s]+\)$/i.test(color)) return color;
  return null;
}
function colorFromModel(value, model = '', definitions = {}) {
  const raw = String(value || '').trim();
  if (definitions[raw.toLowerCase()]) return definitions[raw.toLowerCase()];
  const rawMode = String(model || '').trim();
  const mode = rawMode.toLowerCase();
  if (mode === 'html') return safeMathColor('#' + raw.replace(/^#/, ''));
  if (mode === 'rgb' || rawMode === 'RGB' || mode === 'rgb255') {
    const values = raw.split(/[ ,]+/).filter(Boolean).map(Number);
    if (values.length === 3 && values.every(Number.isFinite)) {
      const scale = mode === 'rgb' && rawMode !== 'RGB' ? 255 : 1;
      const rgb = values.map(v => Math.max(0, Math.min(255, Math.round(v * scale))));
      return `rgb(${rgb.join(',')})`;
    }
  }
  if (mode === 'gray') {
    const gray = Number(raw);
    if (Number.isFinite(gray) && gray >= 0 && gray <= 1) {
      const channel = Math.round(gray * 255);
      return `rgb(${channel},${channel},${channel})`;
    }
  }
  if (mode === 'cmyk') {
    const values = raw.split(/[ ,]+/).filter(Boolean).map(Number);
    if (values.length === 4 && values.every(v => Number.isFinite(v) && v >= 0 && v <= 1)) {
      const [c, m, y, k] = values;
      const rgb = [c, m, y].map(v => Math.round(255 * (1 - v) * (1 - k)));
      return `rgb(${rgb.join(',')})`;
    }
  }
  return safeMathColor(raw);
}

class Parser {
  constructor(src) { this.s = src; this.i = 0; this.variant = null; this.color = null; this.colors = Object.create(null); }

  ws() { while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++; }
  peekCmd() { // devolve nome do comando na posição atual, sem consumir
    if (this.s[this.i] !== '\\') return null;
    const m = this.s.slice(this.i + 1).match(/^([a-zA-Z]+|.)/);
    return m ? m[1] : null;
  }

  // Lê uma sequência até encontrar um terminador ('}', '&', '\\\\', \right, \end, fim)
  seq() {
    const chunks = [];
    for (;;) {
      this.ws();
      if (this.i >= this.s.length) break;
      const c = this.s[this.i];
      if (c === '}' || c === '&') break;
      if (c === '\\') {
        const cmd = this.peekCmd();
        if (cmd === '\\' || cmd === 'right' || cmd === 'end') break;
      }
      const part = this.scripted();
      if (!part) continue;
      const color = this.color;
      const previous = chunks[chunks.length - 1];
      if (previous && previous.color === color) previous.ml += part;
      else chunks.push({ color, ml: part });
    }
    return chunks.map(({ color, ml }) => color
      ? `<mstyle mathcolor="${esc(color)}">${ml}</mstyle>`
      : ml).join('');
  }

  // átomo + ^ _ '
  scripted() {
    const atom = this.atom();
    let sub = null, sup = null;
    for (;;) {
      this.ws();
      const c = this.s[this.i];
      if (c === '^') { this.i++; sup = (sup ? sup : '') + this.arg(); }
      else if (c === '_') { this.i++; sub = this.arg(); }
      else if (c === "'") { this.i++; sup = (sup || '') + mo('′'); }
      else break;
    }
    if (sub === null && sup === null) return atom.ml;
    const subE = sub === null ? null : sub, supE = sup === null ? null : sup;
    if (atom.limits === 'under') {
      if (subE !== null && supE !== null) return `<munderover>${atom.ml}${subE}${supE}</munderover>`;
      if (subE !== null) return `<munder>${atom.ml}${subE}</munder>`;
      return `<mover>${atom.ml}${supE}</mover>`;
    }
    if (subE !== null && supE !== null) return `<msubsup>${atom.ml}${subE}${supE}</msubsup>`;
    if (subE !== null) return `<msub>${atom.ml}${subE}</msub>`;
    return `<msup>${atom.ml}${supE}</msup>`;
  }

  // argumento de ^ _ \frac etc: grupo {..} ou um único átomo
  arg() {
    this.ws();
    if (this.s[this.i] === '{') { const oldColor = this.color; this.i++; const inner = this.seq(); this.expect('}'); this.color = oldColor; return mrow(inner); }
    if (this.i >= this.s.length) return '<mrow></mrow>';
    const a = this.atom(); return a.ml;
  }
  rawArg() { // conteúdo cru de {…} (para \text, nomes de ambiente)
    this.ws();
    if (this.s[this.i] !== '{') { const ch = this.s[this.i++] || ''; return ch; }
    let depth = 0, j = this.i;
    for (; j < this.s.length; j++) {
      if (this.s[j] === '{') depth++;
      else if (this.s[j] === '}') { depth--; if (depth === 0) break; }
    }
    const raw = this.s.slice(this.i + 1, j); this.i = j + 1; return raw;
  }
  optArg() {
    this.ws();
    if (this.s[this.i] !== '[') return null;
    const j = this.s.indexOf(']', this.i); if (j < 0) return null;
    const raw = this.s.slice(this.i + 1, j); this.i = j + 1; return raw;
  }
  expect(ch) { this.ws(); if (this.s[this.i] === ch) this.i++; }

  withVariant(v, fn) { const old = this.variant; this.variant = v; try { return fn(); } finally { this.variant = old; } }

  atom() {
    this.ws();
    const c = this.s[this.i];
    if (c === '{') { const oldColor = this.color; this.i++; const inner = this.seq(); this.expect('}'); this.color = oldColor; return { ml: mrow(inner) }; }
    if (c === '\\') return this.command();
    this.i++;
    const v = this.variant;
    if (/[0-9]/.test(c)) {
      let num = c;
      while (this.i < this.s.length && /[0-9]/.test(this.s[this.i])) num += this.s[this.i++];
      if (this.s[this.i] === '.' && /[0-9]/.test(this.s[this.i + 1] || '')) { num += '.'; this.i++; while (/[0-9]/.test(this.s[this.i] || '')) num += this.s[this.i++]; }
      return { ml: mn(num, v) };
    }
    if (/[a-zA-Z]/.test(c)) return { ml: mi(c, v) };
    if (c === '-') return { ml: mo('−') };
    if (c === '*') return { ml: mo('∗') };
    if (c === '~') return { ml: space(0.28) };
    if (c === '|') return { ml: mo('|', ' fence="true" stretchy="false"') };
    if ('([{'.includes(c)) return { ml: mo(c, ' stretchy="false"') };
    if (')]}'.includes(c)) return { ml: mo(c, ' stretchy="false"') };
    if (c === ',' || c === ';') return { ml: mo(c, ' separator="true"') };
    if (/[+=<>!:\/.%?]/.test(c)) return { ml: mo(c) };
    if (/[\u0370-\u03FF]/.test(c)) return { ml: mi(c, v) };
    return { ml: /\S/.test(c) ? mi(c, v || 'normal') : '' };
  }

  command() {
    this.i++; // '\'
    const m = this.s.slice(this.i).match(/^([a-zA-Z]+|.)/s);
    let name = m ? m[1] : ''; this.i += name.length;
    const v = this.variant;

    if (GREEK[name]) return { ml: mi(GREEK[name], v) };
    if (GREEK_UP[name]) return { ml: mi(GREEK_UP[name], 'normal') };
    if (LARGE[name]) return { ml: mo(LARGE[name], ' largeop="true" movablelimits="true"'), limits: 'under' };
    if (INTS[name]) return { ml: mo(INTS[name], ' largeop="true"') };
    if (FUNCS.has(name)) {
      return { ml: `<mi>${name}</mi>` + (LIMFUNCS.has(name) ? '' : mo('\u2061')), limits: LIMFUNCS.has(name) ? 'under' : undefined, fn: true };
    }
    if (name in SPACES) return { ml: space(SPACES[name]) };
    if (name in OPS && OPS[name] !== null) return { ml: IDENT_SYM.has(name) ? mi(OPS[name], 'normal') : mo(OPS[name]) };
    if (name === '\\') return { ml: '<mspace linebreak="newline"></mspace>' };
    if ('{}%$&#_|'.includes(name) && name.length === 1) return { ml: name === '|' ? mo('‖') : mo(name) };
    if (name === 'lbrace') return { ml: mo('{') }; if (name === 'rbrace') return { ml: mo('}') };

    switch (name) {
      case 'color': {
        const model = this.optArg();
        const color = colorFromModel(this.rawArg(), model, this.colors);
        if (color) this.color = color;
        return { ml: '' };
      }
      case 'textcolor': {
        const model = this.optArg();
        const color = colorFromModel(this.rawArg(), model, this.colors);
        const content = this.arg();
        return { ml: color ? `<mstyle mathcolor="${esc(color)}">${content}</mstyle>` : content };
      }
      case 'colorbox': {
        const model = this.optArg();
        const color = colorFromModel(this.rawArg(), model, this.colors);
        const content = this.arg();
        return { ml: color ? `<mstyle mathbackground="${esc(color)}">${content}</mstyle>` : content };
      }
      case 'fcolorbox': {
        const frameColor = colorFromModel(this.rawArg(), '', this.colors);
        const background = colorFromModel(this.rawArg(), '', this.colors);
        const content = this.arg();
        return { ml: `<menclose notation="box" style="border:1px solid ${esc(frameColor || '#888888')};padding:0.15em"><mstyle${background ? ` mathbackground="${esc(background)}"` : ''}>${content}</mstyle></menclose>` };
      }
      case 'definecolor': {
        const colorName = this.rawArg().trim().toLowerCase();
        const model = this.rawArg();
        const color = colorFromModel(this.rawArg(), model, this.colors);
        if (/^[a-z][a-z0-9-]{0,30}$/.test(colorName) && color) this.colors[colorName] = color;
        return { ml: '' };
      }
      case 'bbox': {
        const options = this.optArg() || '';
        const content = this.arg();
        const colorMatch = options.match(/(?:background|bgcolor|backgroundcolor)\s*[:=]\s*([^;,]+)/i);
        const color = colorMatch ? colorFromModel(colorMatch[1], '', this.colors) : colorFromModel(options, '', this.colors);
        return { ml: color ? `<mstyle mathbackground="${esc(color)}">${content}</mstyle>` : content };
      }
      case 'frac': case 'dfrac': case 'tfrac': case 'cfrac': { const a = this.arg(), b = this.arg(); return { ml: `<mfrac>${a}${b}</mfrac>` }; }
      case 'binom': case 'dbinom': case 'tbinom': { const a = this.arg(), b = this.arg(); return { ml: mrow(mo('(') + `<mfrac linethickness="0">${a}${b}</mfrac>` + mo(')')) }; }
      case 'sqrt': { const idx = this.optArg(); const a = this.arg(); return { ml: idx !== null ? `<mroot>${a}${mrow(new Parser(idx).seq())}</mroot>` : `<msqrt>${a}</msqrt>` }; }
      case 'bmod': return { ml: mo('mod') }; case 'pmod': { const a = this.arg(); return { ml: mrow(space(0.28) + mo('(') + '<mi>mod</mi>' + space(0.28) + a + mo(')')) }; }
      case 'operatorname': case 'mathop': { const raw = this.rawArg(); return { ml: `<mi>${esc(raw)}</mi>` + mo('\u2061') }; }
      case 'text': case 'textrm': case 'textbf': case 'textit': case 'mbox': case 'hbox': {
        const raw = this.rawArg();
        const style = name === 'textbf' ? ' mathvariant="bold"' : name === 'textit' ? ' mathvariant="italic"' : '';
        return { ml: `<mtext${style}>${esc(raw).replace(/ /g, '\u00A0')}</mtext>` };
      }
      case 'mathrm': case 'mathbf': case 'mathit': case 'mathsf': case 'mathtt': case 'mathcal': case 'mathscr': case 'mathfrak': case 'mathbb': case 'boldsymbol': case 'bm': {
        const variant = VARIANTS[name];
        if (name === 'mathbb') {
          this.ws();
          const raw = this.s[this.i] === '{' ? this.s.slice(this.i + 1, this.s.indexOf('}', this.i)) : this.s[this.i];
          if (raw && raw.length === 1 && DBL[raw]) { this.i += this.s[this.i] === '{' ? raw.length + 2 : 1; return { ml: mi(DBL[raw], 'normal') }; }
        }
        return { ml: this.withVariant(variant, () => this.arg()) };
      }
      case 'ce': { const raw = this.rawArg(); return { ml: ce(raw) }; }
      case 'pu': { const raw = this.rawArg(); return { ml: `<mtext>${esc(raw)}</mtext>` }; }
      case 'left': {
        this.ws(); const d1 = this.delim(); const inner = this.seq();
        let d2 = ''; if (this.peekCmd() === 'right') { this.i += 6; d2 = this.delim(); }
        return { ml: mrow((d1 ? mo(d1, ' fence="true" stretchy="true"') : '') + inner + (d2 ? mo(d2, ' fence="true" stretchy="true"') : '')) };
      }
      case 'big': case 'Big': case 'bigg': case 'Bigg': case 'bigl': case 'bigr': case 'Bigl': case 'Bigr': { this.ws(); const d = this.delim(); return { ml: d ? mo(d) : '' }; }
      case 'begin': return { ml: this.environment() };
      case 'overset': case 'stackrel': { const a = this.arg(), b = this.arg(); return { ml: `<mover>${b}${a}</mover>` }; }
      case 'underset': { const a = this.arg(), b = this.arg(); return { ml: `<munder>${b}${a}</munder>` }; }
      case 'xrightarrow': case 'xleftarrow': case 'xrightleftharpoons': {
        const below = this.optArg(); const above = this.arg();
        const sym = name === 'xrightarrow' ? '→' : name === 'xleftarrow' ? '←' : '⇌';
        const arrow = mo(sym, ' stretchy="true" minsize="2.2em"');
        const bel = below !== null ? mrow(new Parser(below).seq()) : null;
        return { ml: bel ? `<munderover>${arrow}${bel}${above}</munderover>` : `<mover>${arrow}${above}</mover>` };
      }
      case 'boxed': { const a = this.arg(); return { ml: `<menclose notation="box">${a}</menclose>` }; }
      case 'cancel': { const a = this.arg(); return { ml: `<menclose notation="updiagonalstrike">${a}</menclose>` }; }
      case 'underline': { const a = this.arg(); return { ml: `<munder>${a}${mo('_')}</munder>` }; }
      case 'underbrace': { const a = this.arg(); return { ml: `<munder>${a}${mo('⏟')}</munder>` }; }
      case 'phantom': case 'hphantom': { const a = this.arg(); return { ml: `<mphantom>${a}</mphantom>` }; }
      case 'displaystyle': return { ml: '' };
      case 'textstyle': case 'scriptstyle': case 'limits': case 'nolimits': case 'nonumber': case 'notag': case 'label': return { ml: name === 'label' ? (this.rawArg(), '') : '' };
      case 'substack': { const raw = this.rawArg(); const rows = raw.split('\\\\').map(r => `<mtr><mtd>${new Parser(r).seq()}</mtd></mtr>`).join(''); return { ml: `<mtable>${rows}</mtable>` }; }
      case 'not': { this.ws(); const a = this.atom(); return { ml: `<menclose notation="updiagonalstrike">${a.ml}</menclose>` }; }
      case 'quad': case 'qquad': return { ml: space(SPACES[name]) };
    }
    if (ACCENTS[name]) {
      const a = this.arg();
      const wide = name.startsWith('wide') || name === 'overline' || name === 'overrightarrow' || name === 'overbrace';
      return { ml: `<mover accent="true">${a}${mo(ACCENTS[name], wide ? ' stretchy="true"' : '')}</mover>` };
    }
    // comando desconhecido: mostra o nome como texto discreto
    return { ml: `<mtext>\\${esc(name)}</mtext>` };
  }

  delim() {
    this.ws();
    if (this.s[this.i] === '\\') {
      const m = this.s.slice(this.i).match(/^\\([a-zA-Z]+|.)/); const key = '\\' + m[1]; this.i += m[0].length;
      return key in DELIM ? DELIM[key] : (OPS[m[1]] || '');
    }
    const c = this.s[this.i++] || '';
    return c in DELIM ? DELIM[c] : c;
  }

  environment() {
    const env = this.rawArg().trim();
    let colspec = null;
    if (env === 'array' || env === 'tabular') colspec = this.rawArg();
    const rows = []; let row = [], cell = '';
    for (;;) {
      cell = this.seq(); row.push(cell);
      this.ws();
      if (this.s[this.i] === '&') { this.i++; continue; }
      if (this.peekCmd() === '\\') { this.i += 2; this.optArg(); rows.push(row); row = []; continue; }
      if (this.peekCmd() === 'end') { this.i += 4; this.rawArg(); if (row.length > 1 || row[0] !== '') rows.push(row); break; }
      if (this.i >= this.s.length) { if (row.length > 1 || row[0] !== '') rows.push(row); break; }
      this.i++; // segurança
    }
    const aligned = /^(aligned|align\*?|split|eqnarray\*?|gather\*?|gathered)$/.test(env);
    const isCases = env === 'cases';
    let colAlign = '';
    if (aligned) colAlign = ' columnalign="right left right left right left" columnspacing="0em 1em"';
    else if (isCases) colAlign = ' columnalign="left left" columnspacing="1em"';
    else if (colspec) colAlign = ` columnalign="${[...colspec.replace(/[^lcr]/g, '')].map(x => ({ l: 'left', c: 'center', r: 'right' }[x])).join(' ')}"`;
    const table = `<mtable${colAlign} rowspacing="0.4em">${rows.map(r => `<mtr>${r.map(c => `<mtd>${c}</mtd>`).join('')}</mtr>`).join('')}</mtable>`;
    const fences = { pmatrix: ['(', ')'], bmatrix: ['[', ']'], Bmatrix: ['{', '}'], vmatrix: ['|', '|'], Vmatrix: ['‖', '‖'], cases: ['{', ''] };
    const f = fences[env];
    if (f) return mrow((f[0] ? mo(f[0], ' fence="true" stretchy="true"') : '') + table + (f[1] ? mo(f[1], ' fence="true" stretchy="true"') : ''));
    return table;
  }
}

/** LaTeX → string MathML. */
export function latexToMathML(src, display = false) {
  try {
    const p = new Parser(String(src).trim());
    let inner = ''; let guard = 0;
    while (p.i < p.s.length && guard++ < 50) { inner += p.seq(); if (p.i < p.s.length) p.i++; }
    return `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ''}>${inner}</math>`;
  } catch (e) {
    return `<code class="math-error">${esc(src)}</code>`;
  }
}

/* ============================================================== \ce */

/** Fórmulas e reações químicas (estilo mhchem simplificado) → MathML interno. */
export function ce(src) {
  const s = String(src).trim()
    .replace(/[→⟶➔➜➡]/g, ' -> ').replace(/[⇌⇄↔⟷]/g, ' <=> ').replace(/[⇒⟹]/g, ' => ')
    .replace(/(^|\s)>(?=\s|$)/g, '$1->')
    .replace(/\s+/g, ' ');
  let i = 0; const out = [];
  const items = []; // { base, sub, sup }
  const flushItems = () => {
    for (const it of items) {
      if (it.sub && it.sup) out.push(`<msubsup>${it.base}${it.sub}${it.sup}</msubsup>`);
      else if (it.sub) out.push(`<msub>${it.base}${it.sub}</msub>`);
      else if (it.sup) out.push(`<msup>${it.base}${it.sup}</msup>`);
      else out.push(it.base);
    }
    items.length = 0;
  };
  const last = () => items[items.length - 1];
  const push = (base) => { items.push({ base, sub: null, sup: null }); };
  const chargeML = txt => mo(txt.replace('-', '−'), ' form="postfix"').replace(' form="postfix"', '');
  let atSpeciesStart = true;

  while (i < s.length) {
    const c = s[i], rest = s.slice(i);
    if (/\s/.test(c)) { i++; atSpeciesStart = true; if (out.length || items.length) { flushItems(); } continue; }
    let m;
    if ((m = rest.match(/^(<=>|<->|<-|->|=>|<=)/))) {
      flushItems();
      const map = { '<=>': '⇌', '<->': '⟷', '<-': '←', '->': '→', '=>': '⇒', '<=': '⇐' };
      out.push(mo(map[m[1]], ' stretchy="true" minsize="2em"')); i += m[1].length; atSpeciesStart = true; continue;
    }
    if (c === '+') {
      const prev = s[i - 1] || ' ', next = s[i + 1] || ' ';
      const isCharge = !/\s/.test(prev) && /[A-Za-z0-9)\]]/.test(prev) && (/[\s)\]]/.test(next) || next === '' || /^(->|<=|<-|=>)/.test(s.slice(i + 1)));
      if (isCharge && last()) { last().sup = (last().sup || '') + mo('+'); i++; continue; }
      flushItems(); out.push(mo('+')); i++; atSpeciesStart = true; continue;
    }
    if (c === '-' && last() && !/\s/.test(s[i - 1] || ' ')) { last().sup = (last().sup || '') + mo('−'); i++; continue; }
    if (c === '^') {
      i++; let txt = '';
      if (s[i] === '{') { const j = s.indexOf('}', i); txt = s.slice(i + 1, j); i = j + 1; }
      else { const mm = s.slice(i).match(/^\d*[+-]?/); txt = mm[0]; i += txt.length; }
      const ml = txt.replace(/[+-]/g, ch => ch === '-' ? '−' : '+');
      const node = /^\d+$/.test(txt) ? mn(txt) : `<mrow>${[...ml].map(ch => /\d/.test(ch) ? mn(ch) : mo(ch)).join('')}</mrow>`;
      if (last()) last().sup = node; else push(mrow('')); continue;
    }
    if (c === '_') {
      i++; let txt = '';
      if (s[i] === '{') { const j = s.indexOf('}', i); txt = s.slice(i + 1, j); i = j + 1; } else { txt = s[i++] || ''; }
      if (last()) last().sub = `<mrow>${[...txt].map(ch => /\d/.test(ch) ? mn(ch) : mi(ch, 'normal')).join('')}</mrow>`; continue;
    }
    if ((m = rest.match(/^\((s|l|g|aq)\)/))) { push(`<mtext>(${m[1]})</mtext>`); i += m[0].length; continue; }
    if (/\d/.test(c)) {
      const mm = rest.match(/^\d+(?:[.,]\d+)?(?:\/\d+)?/)[0];
      const prevEnd = i === 0 || /\s/.test(s[i - 1]) || /[+]/.test(s[i - 1]) || atSpeciesStart;
      if (prevEnd && !last()) { out.push(mn(mm.replace(',', '.'))); out.push(space(0.12)); i += mm.length; atSpeciesStart = false; continue; }
      if (last()) { const d = rest.match(/^\d+/)[0]; last().sub = mn(d); i += d.length; continue; }
      out.push(mn(mm)); i += mm.length; continue;
    }
    if ((m = rest.match(/^[A-Z][a-z]?/))) {
      let sym = m[0];
      // evita pegar "Hg" quando é "H" seguido de "g" de "(g)" etc.: lowercase só entra se não for estado
      if (sym.length === 2 && /^\((?:s|l|g|aq)\)/.test(s.slice(i + 1))) sym = sym[0];
      push(mi(sym, 'normal')); i += sym.length; atSpeciesStart = false; continue;
    }
    if (/[()[\]]/.test(c)) { push(mo(c, ' stretchy="false"')); i++; atSpeciesStart = false; continue; }
    if (c === '.' || c === '·' || c === '*') { flushItems(); out.push(mo('·')); i++; continue; }
    if (c === '\\') { // permite \cdot, \text dentro do \ce
      const mm = rest.match(/^\\([a-zA-Z]+)/);
      if (mm) { flushItems(); out.push(latexToMathML(mm[0]).replace(/^<math[^>]*>|<\/math>$/g, '')); i += mm[0].length; continue; }
    }
    if (/[a-z]/.test(c)) { push(mi(c, 'normal')); i++; continue; }
    push(mo(c)); i++;
  }
  flushItems();
  return mrow(out.join(''));
}
