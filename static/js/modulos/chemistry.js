/**
 * QuimiBot Chemistry Engine
 * Dados dos 118 elementos, massa molar, balanceamento e configuração eletrônica.
 */

const RAW = `H|Hidrogênio|1.008
He|Hélio|4.0026
Li|Lítio|6.94
Be|Berílio|9.0122
B|Boro|10.81
C|Carbono|12.011
N|Nitrogênio|14.007
O|Oxigênio|15.999
F|Flúor|18.998
Ne|Neônio|20.180
Na|Sódio|22.990
Mg|Magnésio|24.305
Al|Alumínio|26.982
Si|Silício|28.085
P|Fósforo|30.974
S|Enxofre|32.06
Cl|Cloro|35.45
Ar|Argônio|39.948
K|Potássio|39.098
Ca|Cálcio|40.078
Sc|Escândio|44.956
Ti|Titânio|47.867
V|Vanádio|50.942
Cr|Cromo|51.996
Mn|Manganês|54.938
Fe|Ferro|55.845
Co|Cobalto|58.933
Ni|Níquel|58.693
Cu|Cobre|63.546
Zn|Zinco|65.38
Ga|Gálio|69.723
Ge|Germânio|72.630
As|Arsênio|74.922
Se|Selênio|78.971
Br|Bromo|79.904
Kr|Criptônio|83.798
Rb|Rubídio|85.468
Sr|Estrôncio|87.62
Y|Ítrio|88.906
Zr|Zircônio|91.224
Nb|Nióbio|92.906
Mo|Molibdênio|95.95
Tc|Tecnécio|98
Ru|Rutênio|101.07
Rh|Ródio|102.91
Pd|Paládio|106.42
Ag|Prata|107.87
Cd|Cádmio|112.41
In|Índio|114.82
Sn|Estanho|118.71
Sb|Antimônio|121.76
Te|Telúrio|127.60
I|Iodo|126.90
Xe|Xenônio|131.29
Cs|Césio|132.91
Ba|Bário|137.33
La|Lantânio|138.91
Ce|Cério|140.12
Pr|Praseodímio|140.91
Nd|Neodímio|144.24
Pm|Promécio|145
Sm|Samário|150.36
Eu|Európio|151.96
Gd|Gadolínio|157.25
Tb|Térbio|158.93
Dy|Disprósio|162.50
Ho|Hólmio|164.93
Er|Érbio|167.26
Tm|Túlio|168.93
Yb|Itérbio|173.05
Lu|Lutécio|174.97
Hf|Háfnio|178.49
Ta|Tântalo|180.95
W|Tungstênio|183.84
Re|Rênio|186.21
Os|Ósmio|190.23
Ir|Irídio|192.22
Pt|Platina|195.08
Au|Ouro|196.97
Hg|Mercúrio|200.59
Tl|Tálio|204.38
Pb|Chumbo|207.2
Bi|Bismuto|208.98
Po|Polônio|209
At|Astato|210
Rn|Radônio|222
Fr|Frâncio|223
Ra|Rádio|226
Ac|Actínio|227
Th|Tório|232.04
Pa|Protactínio|231.04
U|Urânio|238.03
Np|Netúnio|237
Pu|Plutônio|244
Am|Amerício|243
Cm|Cúrio|247
Bk|Berquélio|247
Cf|Califórnio|251
Es|Einstênio|252
Fm|Férmio|257
Md|Mendelévio|258
No|Nobélio|259
Lr|Laurêncio|266
Rf|Rutherfórdio|267
Db|Dúbnio|268
Sg|Seabórgio|269
Bh|Bóhrio|270
Hs|Hássio|277
Mt|Meitnério|278
Ds|Darmstádio|281
Rg|Roentgênio|282
Cn|Copernício|285
Nh|Nihônio|286
Fl|Fleróvio|289
Mc|Moscóvio|290
Lv|Livermório|293
Ts|Tenessino|294
Og|Oganessônio|294`;

const SETS = {
  alkali: 'Li Na K Rb Cs Fr', alkaline: 'Be Mg Ca Sr Ba Ra', metalloid: 'B Si Ge As Sb Te',
  nonmetal: 'H C N O P S Se', halogen: 'F Cl Br I At Ts', noble: 'He Ne Ar Kr Xe Rn Og',
  post: 'Al Ga In Sn Tl Pb Bi Po Nh Fl Mc Lv'
};
const GASES = new Set('H He N O F Ne Cl Ar Kr Xe Rn'.split(' ')), LIQUIDS = new Set(['Br', 'Hg']);

export const CATEGORIES = {
  alkali: { label: 'Metal alcalino', color: '#ff6b6b' },
  alkaline: { label: 'Alcalino-terroso', color: '#ff9f43' },
  transition: { label: 'Metal de transição', color: '#feca57' },
  post: { label: 'Metal representativo', color: '#48dbfb' },
  metalloid: { label: 'Semimetal', color: '#1dd1a1' },
  nonmetal: { label: 'Ametal', color: '#54a0ff' },
  halogen: { label: 'Halogênio', color: '#a29bfe' },
  noble: { label: 'Gás nobre', color: '#e084ff' },
  lanthanide: { label: 'Lantanídeo', color: '#ff7eb6' },
  actinide: { label: 'Actinídeo', color: '#fd79a8' }
};

function categoryOf(z, sym) {
  if (z >= 57 && z <= 71) return 'lanthanide';
  if (z >= 89 && z <= 103) return 'actinide';
  for (const [k, list] of Object.entries(SETS)) if (list.split(' ').includes(sym)) return k;
  return 'transition';
}

/** Posição na tabela periódica (linha 1-7 principal, 9-10 para La/Ac; coluna 1-18). */
function gridPos(z) {
  if (z === 1) return [1, 1]; if (z === 2) return [1, 18];
  if (z <= 4) return [2, z - 2]; if (z <= 10) return [2, z + 8];
  if (z <= 12) return [3, z - 10]; if (z <= 18) return [3, z];
  if (z <= 36) return [4, z - 18];
  if (z <= 54) return [5, z - 36];
  if (z <= 56) return [6, z - 54];
  if (z <= 70) return [9, z - 54];            // lantanídeos (La-Yb) na linha extra
  if (z <= 86) return [6, z - 68];            // Lu(71)->3 ... Rn(86)->18
  if (z <= 88) return [7, z - 86];
  if (z <= 102) return [10, z - 86];          // actinídeos (Ac-No)
  return [7, z - 100];                        // Lr(103)->3 ... Og(118)->18
}

export const ELEMENTS = RAW.split('\n').map((line, i) => {
  const [symbol, name, mass] = line.split('|'); const z = i + 1;
  const [row, col] = gridPos(z);
  const period = z <= 2 ? 1 : z <= 10 ? 2 : z <= 18 ? 3 : z <= 36 ? 4 : z <= 54 ? 5 : z <= 86 ? 6 : 7;
  const cat = categoryOf(z, symbol);
  const group = (cat === 'lanthanide' || cat === 'actinide') && !(z === 71 || z === 103) ? null : col;
  const state = z > 103 ? 'Sólido (previsto)' : GASES.has(symbol) ? 'Gás' : LIQUIDS.has(symbol) ? 'Líquido' : 'Sólido';
  return { z, symbol, name, mass: parseFloat(mass), period, group, row, col, category: cat, state };
});

const BY_SYMBOL = Object.fromEntries(ELEMENTS.map(e => [e.symbol, e]));
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const BY_NAME = Object.fromEntries(ELEMENTS.map(e => [norm(e.name), e]));
const ALIASES = { hidrogenio: 'H', helio: 'He', sodio: 'Na', potassio: 'K', hydrogen: 'H', oxygen: 'O', carbon: 'C', iron: 'Fe', gold: 'Au', silver: 'Ag', lead: 'Pb', copper: 'Cu', mercury: 'Hg', sulfur: 'S', sulfur_: 'S', nitrogen: 'N', 'enxofre': 'S', tin: 'Sn', zinc: 'Zn', helium: 'He', sodium: 'Na', potassium: 'K', calcium: 'Ca' };

export function findElement(q) {
  const t = String(q).trim(); if (!t) return null;
  if (/^\d+$/.test(t)) return ELEMENTS[parseInt(t, 10) - 1] || null;
  const cap = t[0].toUpperCase() + t.slice(1).toLowerCase();
  if (t.length <= 2 && BY_SYMBOL[cap]) return BY_SYMBOL[cap];
  const n = norm(t);
  return BY_NAME[n] || (ALIASES[n] && BY_SYMBOL[ALIASES[n]]) || null;
}
export const getElement = sym => BY_SYMBOL[sym] || null;

// ---------------------------------------------------------------- configuração eletrônica
const ORDER = ['1s', '2s', '2p', '3s', '3p', '4s', '3d', '4p', '5s', '4d', '5p', '6s', '4f', '5d', '6p', '7s', '5f', '6d', '7p'];
const CAP = { s: 2, p: 6, d: 10, f: 14 };
const EXC = { // exceções experimentais conhecidas (ajustes sobre a regra de Madelung)
  24: { '4s': 1, '3d': 5 }, 29: { '4s': 1, '3d': 10 }, 41: { '5s': 1, '4d': 4 }, 42: { '5s': 1, '4d': 5 }, 44: { '5s': 1, '4d': 7 },
  45: { '5s': 1, '4d': 8 }, 46: { '5s': 0, '4d': 10 }, 47: { '5s': 1, '4d': 10 }, 57: { '6s': 2, '4f': 0, '5d': 1 },
  58: { '4f': 1, '5d': 1 }, 64: { '4f': 7, '5d': 1 }, 78: { '6s': 1, '5d': 9 }, 79: { '6s': 1, '5d': 10 },
  89: { '7s': 2, '5f': 0, '6d': 1 }, 90: { '5f': 0, '6d': 2 }, 91: { '5f': 2, '6d': 1 }, 92: { '5f': 3, '6d': 1 },
  93: { '5f': 4, '6d': 1 }, 96: { '5f': 7, '6d': 1 }, 103: { '7p': 1, '6d': 0 }
};
export function electronConfig(z) {
  let left = z; const occ = {};
  for (const sub of ORDER) { const n = Math.min(left, CAP[sub[1]]); if (n > 0) occ[sub] = n; left -= n; if (left <= 0) break; }
  if (EXC[z]) Object.assign(occ, EXC[z]);
  const list = ORDER.filter(s => occ[s] > 0).map(s => ({ sub: s, n: occ[s] }));
  return list;
}
const sup = n => String(n).replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
const NOBLES = [[2, 'He'], [10, 'Ne'], [18, 'Ar'], [36, 'Kr'], [54, 'Xe'], [86, 'Rn']];
const byShell = (a, b) => (a.sub[0] - b.sub[0]) || ('spdf'.indexOf(a.sub[1]) - 'spdf'.indexOf(b.sub[1]));
export function configString(z, abbreviated = false) {
  const list = electronConfig(z).sort(byShell);
  if (!abbreviated) return list.map(x => x.sub + sup(x.n)).join(' ');
  const core = [...NOBLES].reverse().find(([zz]) => zz < z);
  if (!core) return list.map(x => x.sub + sup(x.n)).join(' ');
  const coreSubs = new Set(electronConfig(core[0]).map(x => x.sub));
  const coreCfg = electronConfig(core[0]);
  const rest = list.filter(x => !coreSubs.has(x.sub) || x.n !== coreCfg.find(c => c.sub === x.sub)?.n);
  return `[${core[1]}] ` + rest.map(x => x.sub + sup(x.n)).join(' ');
}
/** Elétrons por camada (K, L, M...). */
export function shells(z) {
  const byN = {};
  for (const { sub, n } of electronConfig(z)) byN[sub[0]] = (byN[sub[0]] || 0) + n;
  return Object.keys(byN).sort().map(k => byN[k]);
}

// ---------------------------------------------------------------- fórmulas
/** Converte "Ca(OH)2", "CuSO4·5H2O" → Map(símbolo → quantidade). */
export function parseFormula(formula) {
  let f = String(formula).trim().replace(/\s+/g, '').replace(/[₀-₉]/g, d => d.charCodeAt(0) - 0x2080);
  f = f.replace(/\^?\d*[+-]$/, '').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+$/, ''); // ignora carga
  const parts = f.split(/[·•*]|\.(?=\d*[A-Z(])/);
  const total = new Map();
  for (const part of parts) {
    const m = part.match(/^(\d+)(.+)$/);
    const mult = m ? parseInt(m[1], 10) : 1; const body = m ? m[2] : part;
    const counts = parseGroup(body);
    for (const [k, v] of counts) total.set(k, (total.get(k) || 0) + v * mult);
  }
  if (total.size === 0) throw new Error('Fórmula vazia');
  return total;
}
function parseGroup(s) {
  let i = 0;
  function group(close) {
    const map = new Map();
    while (i < s.length) {
      const c = s[i];
      if (c === '(' || c === '[' || c === '{') {
        i++; const inner = group(c === '(' ? ')' : c === '[' ? ']' : '}');
        const n = num(); for (const [k, v] of inner) map.set(k, (map.get(k) || 0) + v * n);
      } else if (c === ')' || c === ']' || c === '}') {
        if (close) { i++; return map; } throw new Error('Parêntese sobrando na fórmula');
      } else if (/[A-Z]/.test(c)) {
        let sym = c; i++;
        if (/[a-z]/.test(s[i] || '')) { sym += s[i]; i++; }
        if (!BY_SYMBOL[sym]) {
          if (sym.length === 2 && BY_SYMBOL[sym[0]]) { sym = sym[0]; i--; } else throw new Error(`"${sym}" não é um símbolo de elemento`);
        }
        const n = num(); map.set(sym, (map.get(sym) || 0) + n);
      } else throw new Error(`Caractere inesperado "${c}" na fórmula`);
    }
    if (close) throw new Error('Faltou fechar um parêntese na fórmula');
    return map;
  }
  function num() { const m = s.slice(i).match(/^\d+/); if (!m) return 1; i += m[0].length; return parseInt(m[0], 10); }
  return group(null);
}

export function molarMass(formula) {
  const counts = parseFormula(formula);
  let total = 0; const rows = [];
  for (const [sym, n] of counts) { const e = BY_SYMBOL[sym]; const sub = e.mass * n; total += sub; rows.push({ symbol: sym, name: e.name, n, mass: e.mass, sub }); }
  return { total, rows };
}
export function percentComposition(rows, total) { return rows.map(r => ({ ...r, pct: (r.sub / total) * 100 })); }

// ---------------------------------------------------------------- balanceamento
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);
class Fr { // fração simples
  constructor(n, d = 1) { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); this.n = n / g; this.d = d / g; }
  add(o) { return new Fr(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { return new Fr(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { return new Fr(this.n * o.n, this.d * o.d); }
  div(o) { return new Fr(this.n * o.d, this.d * o.n); }
  zero() { return this.n === 0; }
}

/** Padroniza qualquer seta de reação (→ ⟶ ⇒ ⇌ -> --> => > …) para "->". */
export function normalizeArrows(str) {
  return String(str)
    .replace(/<[-=]+>|[⇌⇄↔⟷⇋]|[→⟶⟹⇒➔➜➝⇢↦➡]|[-=]+>|>/g, ' -> ')
    .replace(/\s+/g, ' ').trim();
}
const cleanSpecies = sp => sp.replace(/\((?:s|l|g|aq)\)/gi, '').replace(/[↑↓]/g, '').trim();

export function balance(equation) {
  const sides = normalizeArrows(equation).split(/\s*(?:->|=)\s*/).map(s => s.trim()).filter(Boolean);
  if (sides.length !== 2) throw new Error('Escreva a reação com uma seta, por exemplo: H2 + O2 -> H2O');
  const split = side => side.split(/\s*\+\s*(?=[A-Z0-9(\[])/).map(x => cleanSpecies(x).replace(/^\d+\s*/, '')).filter(Boolean);
  const left = split(sides[0]), right = split(sides[1]);
  const species = [...left, ...right];
  const parsed = species.map(s => parseFormula(s));
  const elems = [...new Set(parsed.flatMap(m => [...m.keys()]))];
  const lset = new Set(parsed.slice(0, left.length).flatMap(m => [...m.keys()]));
  const rset = new Set(parsed.slice(left.length).flatMap(m => [...m.keys()]));
  for (const e of elems) if (!lset.has(e) || !rset.has(e)) throw new Error(`O elemento ${e} aparece só de um lado da reação — confira as fórmulas.`);
  // matriz elementos x espécies (produtos negativos)
  const rows = elems.map(e => parsed.map((m, j) => new Fr((m.get(e) || 0) * (j < left.length ? 1 : -1))));
  const cols = species.length; const pivots = []; let r = 0;
  for (let c = 0; c < cols && r < rows.length; c++) {
    let p = r; while (p < rows.length && rows[p][c].zero()) p++;
    if (p === rows.length) continue;
    [rows[r], rows[p]] = [rows[p], rows[r]];
    const pv = rows[r][c]; rows[r] = rows[r].map(x => x.div(pv));
    for (let k = 0; k < rows.length; k++) if (k !== r && !rows[k][c].zero()) { const f = rows[k][c]; rows[k] = rows[k].map((x, j) => x.sub(f.mul(rows[r][j]))); }
    pivots.push(c); r++;
  }
  const free = [...Array(cols).keys()].filter(c => !pivots.includes(c));
  if (free.length === 0) throw new Error('Não consegui balancear: essas fórmulas não fecham a conta.');
  if (free.length > 1) throw new Error('Essa reação pode ser balanceada de várias formas (talvez sejam reações misturadas). Tente separar em reações menores.');
  const fv = free[0]; const sol = new Array(cols).fill(null); sol[fv] = new Fr(1);
  pivots.forEach((pc, ri) => { sol[pc] = new Fr(0).sub(rows[ri][fv]); });
  let L = 1; sol.forEach(x => { L = lcm(L, x.d); });
  let ints = sol.map(x => (x.n * (L / x.d)));
  const G = ints.reduce((a, b) => gcd(a, b), 0) || 1; ints = ints.map(x => x / G);
  if (ints.some(x => x <= 0)) throw new Error('Não deu para encontrar coeficientes positivos — confira se a reação está correta.');
  const co = ints; const fmtSide = (names, offs) => names.map((s, i) => (co[offs + i] === 1 ? '' : co[offs + i]) + s).join(' + ');
  const unbalanced = `${left.join(' + ')} -> ${right.join(' + ')}`;
  const balanced = `${fmtSide(left, 0)} -> ${fmtSide(right, left.length)}`;
  const atoms = elems.map(e => ({
    el: e,
    left: left.reduce((s, _, i) => s + (parsed[i].get(e) || 0) * co[i], 0),
    right: right.reduce((s, _, i) => s + (parsed[left.length + i].get(e) || 0) * co[left.length + i], 0)
  }));
  return { left, right, coeffs: co, balanced, unbalanced, atoms };
}
