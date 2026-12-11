/**
 * QuimiBot Calculators
 * Comandos "/" que o Kiro entende. Cada comando devolve texto formatado (a mesma sintaxe do parser),
 * então o resultado já aparece com LaTeX, tabelas, gráficos e cartões visuais.
 */
import * as M from './math.js';
import * as Chem from './chemistry.js';

export const COMMANDS = [
  { cmd: '/calc', icon: '🧮', title: 'Calculadora', hint: '/calc 2·sqrt(3) + 5!', usage: 'Expressões com funções, constantes e frações' },
  { cmd: '/eq', icon: '📐', title: 'Equações e sistemas', hint: '/eq x^2 - 5x + 6 = 0', usage: '1º/2º grau, qualquer equação em x ou sistemas lineares' },
  { cmd: '/plot', icon: '📈', title: 'Gráfico de função', hint: '/plot sin(x); cos(x)', usage: 'Várias funções separadas por ;' },
  { cmd: '/deriv', icon: '∂', title: 'Derivada', hint: '/deriv x^3 * sin(x)', usage: 'Derivada simbólica + gráfico' },
  { cmd: '/integral', icon: '∫', title: 'Integral definida', hint: '/integral x^2 0 3', usage: 'Valor numérico de a até b' },
  { cmd: '/molar', icon: '⚖️', title: 'Massa molar', hint: '/molar Ca(OH)2', usage: 'Massa molar e composição percentual' },
  { cmd: '/balance', icon: '🔁', title: 'Balancear reação', hint: '/balance Fe + O2 -> Fe2O3', usage: 'Encontra os coeficientes' },
  { cmd: '/elemento', icon: '🧬', title: 'Elemento químico', hint: '/elemento ferro', usage: 'Cartão + modelo de Bohr' },
  { cmd: '/tabela', icon: '🧪', title: 'Tabela periódica', hint: '/tabela', usage: 'Interativa: toque num elemento', auto: true }
];

const T = fmt => M.fmtTex(fmt);
const paren = n => (n < 0 ? `(${T(n)})` : T(n));

const friendly = (msg) => `# **Eita!** 😅\nTropecei aqui: ${msg}\n\nSe quiser, digite **/ajuda** que eu te mostro tudo o que sei calcular.`;

export function isCommand(text) { return /^\s*\/[a-zA-Zçã]+/.test(text); }

/** Executa um comando e devolve texto formatado. */
export function runCommand(text) {
  const m = text.trim().match(/^\/([a-zA-Zçãé]+)\s*([\s\S]*)$/);
  if (!m) return friendly('não reconheci esse comando.');
  const name = m[1].toLowerCase(), arg = m[2].trim();
  try {
    switch (name) {
      case 'calc': case 'calcular': case 'calculadora': return calc(arg);
      case 'eq': case 'equacao': case 'equação': case 'resolver': case 'sistema': case 'bhaskara': return equation(name === 'bhaskara' ? bhaskaraArgs(arg) : arg);
      case 'plot': case 'grafico': case 'gráfico': return plot(arg);
      case 'deriv': case 'derivada': return deriv(arg);
      case 'integral': return integral(arg);
      case 'molar': case 'massa': return molar(arg);
      case 'balance': case 'balancear': return balance(arg);
      case 'elemento': case 'element': case 'atomo': case 'átomo': return element(arg);
      case 'tabela': case 'periodica': case 'periódica': return '# **Tabela periódica** 🧪\nToque em qualquer elemento para eu abrir o cartão dele — com configuração eletrônica e modelo de Bohr!\n\n```periodic\n```';
      case 'ajuda': case 'help': case 'comandos': return help();
      default: return friendly(`não conheço o comando **/${name}**.`);
    }
  } catch (e) { return friendly(e.message || String(e)); }
}

function bhaskaraArgs(arg) {
  const n = arg.split(/[\s,;]+/).filter(Boolean).map(Number);
  if (n.length !== 3 || n.some(Number.isNaN)) throw new Error('use /bhaskara a b c — por exemplo /bhaskara 1 -5 6');
  return `${n[0]}x^2 + ${n[1]}x + ${n[2]} = 0`.replace(/\+ -/g, '- ');
}

// ------------------------------------------------------------------ /calc
function calc(arg) {
  if (!arg) throw new Error('me dê uma conta, por exemplo /calc 3·(2+5)^2');
  if (arg.includes('=') ) return equation(arg);
  const ast = M.parse(arg);
  const vars = [...M.freeVars(ast)];
  if (vars.length) return `# **Calculadora** 🧮\nTem incógnita (${vars.map(v => `$${v}$`).join(', ')}) nessa expressão, então não dá para virar um número só.\n\n- Para **desenhar** use **/plot ${arg}**\n- Para **derivar** use **/deriv ${arg}**\n- Para **resolver** escreva uma equação com "=" usando **/eq**`;
  const v = M.evaluate(ast);
  const fr = M.toFraction(v);
  const out = [`# **Calculadora** 🧮`, `$$${M.toLatex(ast)} = ${M.fmtTex(v)}$$`];
  if (fr) out.push(`Em fração: $${M.fracTex(fr)}$`);
  if (Number.isFinite(v) && Math.abs(v) >= 1e6) out.push(`Notação científica: $${sci(v)}$`);
  if (!Number.isFinite(v)) out.push('Isso deu algo **indefinido** — talvez uma divisão por zero ou uma raiz de número negativo. 🤔');
  return out.join('\n\n');
}
const sci = v => { const e = Math.floor(Math.log10(Math.abs(v))); return `${M.fmtTex(v / Math.pow(10, e), 6)} \\times 10^{${e}}`; };

// ------------------------------------------------------------------ /eq
function eqLatex(e) { const p = M.parseEquation(e); return p.hasEq ? `${M.toLatex(p.lhs)} = ${M.toLatex(p.rhs)}` : `${M.toLatex(p.ast)} = 0`; }

function equation(arg) {
  if (!arg) throw new Error('escreva a equação, por exemplo /eq x^2 - 5x + 6 = 0 — ou um sistema: /eq x+y=3; 2x-y=0');
  const parts = arg.split(/[;\n]/).map(s => s.trim()).filter(Boolean);
  if (parts.length > 1) return system(parts);
  const { ast, hasEq } = M.parseEquation(arg);
  const vars = [...M.freeVars(ast)];
  if (vars.length === 0) {
    const ok = Math.abs(M.evaluate(ast)) < 1e-9;
    return `# **Equação** 📐\n$$${eqLatex(arg)}$$\n${hasEq ? (ok ? 'Verdade! ✅ os dois lados são iguais.' : 'Falso ❌ — os lados não são iguais.') : 'Não há incógnita aqui.'}`;
  }
  if (vars.length > 1) throw new Error(`achei ${vars.length} incógnitas (${vars.join(', ')}). Para isso eu preciso de ${vars.length} equações — separe com ponto e vírgula.`);
  const v = vars[0], q = M.quadraticCoeffs(ast, v);
  const eqTex = `$$${eqLatex(arg)}$$`;
  const f = x => M.evaluate(ast, { [v]: x });
  const exprTex = hasEq ? (() => { const p = M.parseEquation(arg); return `(${arg.split('=')[0]})-(${arg.split('=')[1]})`; })() : arg;
  const plotFor = roots => {
    const c = roots.length ? roots.reduce((s, r) => s + r, 0) / roots.length : 0;
    let span = roots.length ? Math.max(4, (Math.max(...roots) - Math.min(...roots)) * 0.9 + 3) : 8;
    // Evita mandar ao renderizador um intervalo em que potências grandes gerem Infinity/NaN.
    for (let attempt = 0; attempt < 18; attempt++) {
      let safe = true;
      for (let i = 0; i <= 80; i++) {
        const x = c - span + (2 * span * i / 80);
        try {
          const y = f(x);
          if (!Number.isFinite(y) || Math.abs(y) > 1e12) { safe = false; break; }
        } catch { safe = false; break; }
      }
      if (safe) break;
      span /= 2;
    }
    const graphExpr = exprTex.replace(new RegExp(`(^|[^a-zA-Z_])${v}(?=[^a-zA-Z_]|$)`, 'gi'), '$1x');
    return `\`\`\`plot\ntitulo: ${hasEq ? 'lado esquerdo − lado direito' : 'f(' + v + ')'}\ny = ${graphExpr}\nx: ${(c - span).toFixed(2)}..${(c + span).toFixed(2)}\n\`\`\``;
  };

  if (q && Math.abs(q.a) > 1e-12) { // 2º grau
    const { a, b, c } = q, D = b * b - 4 * a * c;
    const out = [`# **Equação do 2º grau** 📐`, eqTex, `Na forma $ax^2+bx+c=0$ temos $a=${T(a)}$, $b=${T(b)}$ e $c=${T(c)}$.`,
      `**Passo 1 · Discriminante**`, `$$\\Delta = b^2 - 4ac = ${paren(b)}^2 - 4\\cdot ${paren(a)}\\cdot ${paren(c)} = ${T(D)}$$`];
    if (D > 1e-12) {
      const s = Math.sqrt(D), x1 = (-b + s) / (2 * a), x2 = (-b - s) / (2 * a);
      out.push(`**Passo 2 · Fórmula de Bhaskara**`, `$$${v} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a} = \\frac{${paren(-b)} \\pm ${M.fmtTex(s, 8)}}{${T(2 * a)}}$$`,
        `**Resultado**`, `$$${v}_1 = ${T(x1)} \\qquad ${v}_2 = ${T(x2)}$$`,
        `Como $\\Delta > 0$, a parábola corta o eixo em **dois pontos**. 🎯`, plotFor([x1, x2]));
    } else if (Math.abs(D) <= 1e-12) {
      const x = -b / (2 * a);
      out.push(`**Passo 2 · Raiz dupla**`, `$$${v} = \\frac{-b}{2a} = ${T(x)}$$`, `Como $\\Delta = 0$, a parábola só **encosta** no eixo. ✨`, plotFor([x]));
    } else {
      const re = -b / (2 * a), im = Math.sqrt(-D) / (2 * Math.abs(a));
      out.push(`**Resultado**`, `Como $\\Delta < 0$, **não existem raízes reais** (a parábola não toca o eixo). Em números complexos:`,
        `$$${v} = ${T(re)} \\pm ${T(im)}\\,i$$`, plotFor([re]));
    }
    return out.join('\n\n');
  }
  if (q && Math.abs(q.b) > 1e-12) { // 1º grau
    const x = -q.c / q.b;
    return [`# **Equação do 1º grau** 📐`, eqTex, `Isolando a incógnita: $ax + b = 0$ com $a=${T(q.b)}$ e $b=${T(q.c)}$`,
      `$$${v} = -\\frac{b}{a} = -\\frac{${paren(q.c)}}{${paren(q.b)}} = ${T(x)}$$`, M.toFraction(x) ? `Em fração: $${M.fracTex(M.toFraction(x))}$` : '', plotFor([x])].filter(Boolean).join('\n\n');
  }
  if (q) return `# **Equação** 📐\n${eqTex}\n${Math.abs(q.c) < 1e-12 ? 'Isso vale para **qualquer** valor — uma identidade! ♾️' : '**Sem solução**: a equação se contradiz. 🚫'}`;

  const roots = M.findRoots(f);
  if (!roots.length) return `# **Equação** 📐\n${eqTex}\nNão encontrei soluções reais entre $-100$ e $100$. Pode ser que não existam — ou estejam bem longe. Dá uma olhada no gráfico:\n\n${plotFor([])}`;
  return [`# **Equação** 📐`, eqTex, `Resolvi **numericamente** (bisseção) no intervalo $[-100, 100]$:`,
    `$$${roots.map((r, i) => `${v}_{${i + 1}} \\approx ${M.fmtTex(r, 8)}`).join(' \\qquad ')}$$`, plotFor(roots)].join('\n\n');
}

function system(parts) {
  let res;
  try {
    res = M.solveLinear(parts);
  } catch (error) {
    if (!String(error.message || error).includes('não é linear')) throw error;
    const nonlinear = M.solveNonlinear(parts);
    const n = nonlinear.vars.length;
    const lines = parts.map(eqLatex);
    const out = [
      `# **Sistema não linear** 🧩`,
      `$$\\begin{cases} ${lines.join(' \\\\ ')} \\end{cases}$$`,
      `Tentei resolver numericamente usando o método de Newton com diferentes aproximações iniciais.`
    ];
    if (!nonlinear.solutions.length) {
      out.push(`Não encontrei uma solução real nas tentativas numéricas. Isso não prova que ela não exista: o sistema pode ter raízes difíceis de alcançar ou exigir outro método.`);
      return out.join('\n\n');
    }
    out.push(`**Soluções reais aproximadas encontradas**`);
    nonlinear.solutions.forEach((solution, index) => {
      out.push(`**Solução ${index + 1}**`,
        `$$${nonlinear.vars.map((v, i) => `${v} \\approx ${M.fmtTex(solution[i], 10)}`).join(' \\qquad ')}$$`);
    });
    out.push(`As soluções são aproximações numéricas; sistemas não lineares podem ter outras soluções que este método não encontrou.`);
    return out.join('\n\n');
  }

  const n = res.vars.length;
  const lines = parts.map(eqLatex);
  const out = [`# **Sistema linear** 🧩`, `$$\\begin{cases} ${lines.join(' \\\\ ')} \\end{cases}$$`];
  const mat = res.A.map((r, i) => r.map(c => T(c)).join(' & ') + ' & ' + T(res.b[i])).join(' \\\\ ');
  out.push(`**Matriz ampliada**`, `$$\\left[\\begin{array}{${'c'.repeat(n)}|c} ${mat} \\end{array}\\right]$$`);
  if (!res.solution) { out.push('O determinante é zero: o sistema é **indeterminado** (infinitas soluções) ou **impossível**. 🤷'); return out.join('\n\n'); }
  out.push(`**Solução** (eliminação de Gauss-Jordan)`, `$$${res.vars.map((v, i) => `${v} = ${T(res.solution[i])}`).join(' \\qquad ')}$$`);
  const fr = res.solution.map(M.toFraction);
  if (fr.some(Boolean)) out.push(`Em frações: $${res.vars.map((v, i) => `${v}=${fr[i] ? M.fracTex(fr[i]) : T(res.solution[i])}`).join(',\\; ')}$`);
  out.push('Confira substituindo nas equações — eu já conferi! ✅');
  return out.join('\n\n');
}

// ------------------------------------------------------------------ /plot /deriv /integral
function plot(arg) {
  if (!arg) throw new Error('diga qual função desenhar, por exemplo /plot x^2 - 4; sin(x)');
  M.parse(arg.split(';')[0].replace(/^\s*(?:y|f\(x\))\s*=\s*/i, '')); // valida cedo
  return `# **Gráfico** 📈\nToque ou arraste sobre o gráfico para ler os valores.\n\n\`\`\`plot\n${arg}\n\`\`\``;
}

function deriv(arg) {
  if (!arg) throw new Error('escreva a função, por exemplo /deriv x^3 * sin(x)');
  const at = arg.match(/^(.*?)\s+(?:em|@|at)\s*x?\s*=?\s*(-?[\d.,]+)\s*$/i);
  const src = at ? at[1] : arg, ast = M.parse(src.replace(/^\s*(?:y|f\(x\))\s*=\s*/i, '')), d = M.derive(ast, 'x');
  const out = [`# **Derivada** ∂`, `$$f(x) = ${M.toLatex(ast)}$$`, `$$f'(x) = ${M.toLatex(d)}$$`];
  if (at) { const x0 = parseFloat(at[2].replace(',', '.')); const y = M.evaluate(d, { x: x0 }); out.push(`Em $x = ${T(x0)}$: $$f'(${T(x0)}) = ${M.fmtTex(y)}$$ É a inclinação da reta tangente ali. 📏`); }
  out.push('```plot\ntitulo: f(x) e f\'(x)\n' + `${src.replace(/^\s*(?:y|f\(x\))\s*=\s*/i, '')}; ${toPlain(d)}\n` + '```');
  return out.join('\n\n');
}
const toPlain = d => { // reconstrói string avaliável da derivada
  const w = (n, min) => (prec(n) < min ? `(${toPlain(n)})` : toPlain(n));
  const prec = n => n.t === 'bin' ? ({ '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 })[n.op] : n.t === 'neg' ? 2.5 : 5;
  switch (d.t) {
    case 'num': return d.v < 0 ? `(${d.v})` : String(d.v);
    case 'const': return d.n; case 'var': return d.n;
    case 'neg': return `-${w(d.a, 3)}`;
    case 'bin': return d.op === '+' ? `${toPlain(d.l)}+${toPlain(d.r)}` : d.op === '-' ? `${toPlain(d.l)}-${w(d.r, 2)}` : d.op === '*' ? `${w(d.l, 2)}*${w(d.r, 2.1)}` : d.op === '/' ? `${w(d.l, 2)}/${w(d.r, 3)}` : `${w(d.l, 5)}^${w(d.r, 5)}`;
    case 'call': return `${d.f}(${d.args.map(toPlain).join(',')})`;
  }
  return '0';
};

function integral(arg) {
  const m = arg.match(/^(.*?)\s+(-?[\d.,]+(?:pi)?)\s+(-?[\d.,]+(?:pi)?)\s*$/i);
  if (!m) throw new Error('use /integral função a b — por exemplo /integral x^2 0 3');
  const src = m[1].replace(/^\s*(?:y|f\(x\))\s*=\s*/i, ''), ast = M.parse(src);
  const a = M.evaluate(m[2].replace(',', '.')), b = M.evaluate(m[3].replace(',', '.'));
  const fn = x => M.evaluate(ast, { x }), val = M.integrate(fn, a, b);
  const lo = Math.min(a, b), hi = Math.max(a, b), pad = (hi - lo) * 0.4 + 0.5;
  return [`# **Integral definida** ∫`, `$$\\int_{${M.fmtTex(a)}}^{${M.fmtTex(b)}} ${M.toLatex(ast)}\\,dx \\approx ${M.fmtTex(val, 8)}$$`,
    M.toFraction(val, 500) ? `Provavelmente o valor exato é $${M.fracTex(M.toFraction(val, 500))}$.` : '',
    'Calculei pela **regra de Simpson** (2000 subdivisões) — é a área sob a curva entre os limites. 📊',
    `\`\`\`plot\n${src}\nx: ${(lo - pad).toFixed(2)}..${(hi + pad).toFixed(2)}\n\`\`\``].filter(Boolean).join('\n\n');
}

// ------------------------------------------------------------------ química
function molar(arg) {
  if (!arg) throw new Error('escreva a fórmula, por exemplo /molar H2SO4');
  const { total, rows } = Chem.molarMass(arg);
  const comp = Chem.percentComposition(rows, total);
  const fmt2 = n => M.fmt(n, 6);
  return [`# **Massa molar** ⚖️`, `$$M(\\ce{${arg.replace(/\s/g, '')}}) = ${M.fmtTex(total, 8)}\\ \\text{g/mol}$$`,
    '| Elemento | Átomos | Massa atômica | Subtotal | % em massa |\n|:--|:-:|:-:|:-:|:-:|\n' +
    comp.map(r => `| **${r.symbol}** · ${r.name} | ${r.n} | ${fmt2(r.mass)} | ${fmt2(r.sub)} | ${M.fmt(r.pct, 4)}% |`).join('\n'),
    '```chart pie\ntitulo: Composição em massa\n' + comp.map(r => `${r.symbol}: ${r.pct.toFixed(2)}`).join('\n') + '\n```',
    `Ou seja: **1 mol** de ${'`' + arg + '`'} pesa cerca de **${M.fmt(total, 5)} g**. 🧪`].join('\n\n');
}

function balance(arg) {
  if (!arg) throw new Error('escreva a reação, por exemplo /balance Fe + O2 -> Fe2O3');
  const r = Chem.balance(arg);
  const sum = r.coeffs.reduce((a, b) => a + b, 0);
  return [`# **Balanceamento** 🔁`, `Antes:\n$$\\ce{${r.unbalanced}}$$`, `Depois (lei de Lavoisier em ação):\n$$\\ce{${r.balanced}}$$`,
    '| Átomo | Reagentes | Produtos |\n|:--|:-:|:-:|\n' + r.atoms.map(a => `| **${a.el}** | ${a.left} | ${a.right} ✅ |`).join('\n'),
    `Coeficientes: **${r.coeffs.join(' : ')}** (soma = ${sum}). Nada se perde, tudo se transforma! ✨`].join('\n\n');
}

function element(arg) {
  if (!arg) throw new Error('diga o elemento: símbolo, nome ou número — por exemplo /elemento Fe');
  const e = Chem.findElement(arg);
  if (!e) throw new Error(`não achei o elemento "${arg}". Tente o símbolo (Fe), o nome (ferro) ou o número atômico (26).`);
  return `# **${e.name}** · ${e.symbol}\nNúmero atômico **${e.z}** — ${Chem.CATEGORIES[e.category].label.toLowerCase()} do período ${e.period}.\n\n\`\`\`element\n${e.symbol}\n\`\`\`\nConfiguração completa: $\\ce{${e.symbol}}$ → \`${Chem.configString(e.z)}\``;
}

function help() {
  return [`# **Minhas ferramentas** 🛠️`, 'Digite um destes comandos na conversa (ou toque no **+** para atalhos):',
    '| Comando | O que faz | Exemplo |\n|:--|:--|:--|\n' + COMMANDS.map(c => `| ${c.icon} **${c.cmd}** | ${c.usage} | \`${c.hint}\` |`).join('\n'),
    'E claro, também aceito LaTeX direto no papo, tipo $\\int_0^1 x^2\\,dx = \\frac{1}{3}$ ou \\(\\ce{2H2 + O2 -> 2H2O}\\). 😉'].join('\n\n');
}
