/**
 * QuimiBot Widgets
 * Representações visuais renderizadas em SVG/HTML puro: gráficos de funções,
 * gráficos de barras/linha/pizza, cartão de elemento, modelo de Bohr e tabela periódica.
 */
import { parse, compile, evaluate, fmt } from './math.js';
import { ELEMENTS, CATEGORIES, findElement, configString, shells } from './chemistry.js';
import { renderImages } from './images.js';
import { inline } from './formatting.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rich = value => String(value ?? '').split('\n').map(line => inline(line)).join('<br>');
const PALETTE = ['#3b9bf9', '#ff5c9d', '#ffb020', '#35d6a4', '#a78bfa', '#ff7a45'];
let uid = 0;

function el(html, cls = '') {
  const d = document.createElement('div');
  d.className = ('widget-card ' + cls).trim();
  d.innerHTML = html;
  return d;
}
function errorCard(msg) { return el(`<div class="w-error">⚠️ ${esc(msg)}</div>`); }

function niceStep(range, target = 6) {
  const raw = range / target, pow = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / pow;
  return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * pow;
}
function ticks(min, max, target = 6) {
  const step = niceStep(max - min, target), out = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}
const tickLabel = v => fmt(v, 6);

// ================================================================== PLOT
function parseRange(txt) {
  const nums = txt.replace(/[\[\]()]/g, '').split(/\.\.|,|;|até|a(?=\s*-?\d)/).map(s => s.trim()).filter(Boolean);
  if (nums.length !== 2) return null;
  const a = evaluate(nums[0]), b = evaluate(nums[1]);
  return Number.isFinite(a) && Number.isFinite(b) && a < b ? [a, b] : null;
}

export function renderPlot(arg) {
  let xr = [-10, 10], yr = null, title = ''; const defs = [];
  for (const rawLine of String(arg).split('\n')) {
    const line = rawLine.trim(); if (!line) continue;
    let m;
    if ((m = line.match(/^(?:titulo|título|title)\s*:\s*(.+)$/i))) { title = m[1]; continue; }
    if ((m = line.match(/^x\s*:\s*(.+)$/i))) { const r = parseRange(m[1]); if (r) xr = r; continue; }
    if ((m = line.match(/^y\s*:\s*(.+)$/i)) && /\.\.|\[|,/.test(m[1])) { const r = parseRange(m[1]); if (r) yr = r; continue; }
    for (const piece of line.split(';')) { if (piece.trim()) defs.push(piece.trim()); }
  }
  if (!defs.length) return errorCard('Me diga uma função para desenhar, por exemplo: sin(x)');
  const series = [];
  try {
    for (const d of defs) {
      const body = d.replace(/^\s*(?:y|f\s*\(\s*x\s*\)|g\s*\(\s*x\s*\)|h\s*\(\s*x\s*\))\s*=\s*/i, '');
      const fn = compile(parse(body));
      series.push({ label: d.includes('=') ? d : `y = ${d}`, fn: x => { try { return fn({ x }); } catch { return NaN; } } });
    }
  } catch (e) { return errorCard(e.message); }

  const W = 360, H = 250, pl = 40, pr = 12, pt = title ? 30 : 14, pb = 28;
  const N = 600, xs = Array.from({ length: N + 1 }, (_, i) => xr[0] + (xr[1] - xr[0]) * i / N);
  series.forEach(s => { s.ys = xs.map(s.fn); });
  if (!yr) {
    const all = series.flatMap(s => s.ys.filter(v => Number.isFinite(v) && Math.abs(v) < 1e8)).sort((a, b) => a - b);
    if (!all.length) return errorCard('Não consegui calcular valores nesse intervalo.');
    let lo = all[Math.floor(all.length * 0.01)], hi = all[Math.ceil(all.length * 0.99) - 1];
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.12; yr = [lo - pad, hi + pad];
    if (yr[0] > 0 && yr[0] < (yr[1] - yr[0]) * 0.5) yr[0] = Math.min(0, yr[0]) - pad * 0.3; // inclui o eixo quando está perto
    if (yr[1] < 0 && -yr[1] < (yr[1] - yr[0]) * 0.5) yr[1] = pad * 0.3;
  }
  const X = x => pl + (x - xr[0]) / (xr[1] - xr[0]) * (W - pl - pr);
  const Y = y => pt + (1 - (y - yr[0]) / (yr[1] - yr[0])) * (H - pt - pb);
  const id = 'p' + (++uid);
  let svg = `<svg viewBox="0 0 ${W} ${H}" class="plot-svg" role="img" aria-label="Gráfico">
    <defs><clipPath id="${id}c"><rect x="${pl}" y="${pt}" width="${W - pl - pr}" height="${H - pt - pb}"/></clipPath>
    ${series.map((_, i) => `<linearGradient id="${id}g${i}" x1="0" x2="1"><stop offset="0" stop-color="${PALETTE[i % 6]}"/><stop offset="1" stop-color="${PALETTE[(i + 1) % 6]}"/></linearGradient>`).join('')}</defs>`;
  if (title) svg += `<text x="${W / 2}" y="18" class="plot-title" text-anchor="middle">${esc(title)}</text>`;
  for (const t of ticks(xr[0], xr[1], 7)) svg += `<line x1="${X(t)}" x2="${X(t)}" y1="${pt}" y2="${H - pb}" class="grid"/><text x="${X(t)}" y="${H - pb + 14}" text-anchor="middle" class="tick">${tickLabel(t)}</text>`;
  for (const t of ticks(yr[0], yr[1], 5)) svg += `<line y1="${Y(t)}" y2="${Y(t)}" x1="${pl}" x2="${W - pr}" class="grid"/><text y="${Y(t) + 3}" x="${pl - 5}" text-anchor="end" class="tick">${tickLabel(t)}</text>`;
  if (xr[0] <= 0 && xr[1] >= 0) svg += `<line x1="${X(0)}" x2="${X(0)}" y1="${pt}" y2="${H - pb}" class="axis"/>`;
  if (yr[0] <= 0 && yr[1] >= 0) svg += `<line y1="${Y(0)}" y2="${Y(0)}" x1="${pl}" x2="${W - pr}" class="axis"/>`;
  const span = yr[1] - yr[0];
  series.forEach((s, i) => {
    let d = '', pen = false, prev = NaN;
    for (let k = 0; k <= N; k++) {
      const y = s.ys[k];
      if (!Number.isFinite(y) || Math.abs(y) > 1e8) { pen = false; prev = NaN; continue; }
      if (pen && Math.abs(y - prev) > span * 1.6) pen = false;
      const py = Math.max(-5000, Math.min(5000, Y(y)));
      d += `${pen ? 'L' : 'M'}${X(xs[k]).toFixed(1)} ${py.toFixed(1)}`; pen = true; prev = y;
    }
    svg += `<path d="${d}" clip-path="url(#${id}c)" fill="none" stroke="url(#${id}g${i})" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" class="plot-line"/>`;
  });
  svg += `<g class="probe" style="display:none"><line class="probe-line" y1="${pt}" y2="${H - pb}"/>${series.map((_, i) => `<circle r="4" fill="${PALETTE[i % 6]}" stroke="#000" stroke-width="1.5"/>`).join('')}</g></svg>`;
  const legend = series.length > 1 || true ? `<div class="legend">${series.map((s, i) => `<span class="chip"><i style="background:${PALETTE[i % 6]}"></i>${esc(s.label)}</span>`).join('')}</div>` : '';
  const card = el(`<div class="plot-wrap">${svg}<div class="probe-tip" hidden></div></div>${legend}`, 'w-plot');

  // sonda: toque/arraste mostra os valores
  const svgEl = card.querySelector('svg'), probe = card.querySelector('.probe'), tip = card.querySelector('.probe-tip');
  const move = ev => {
    const r = svgEl.getBoundingClientRect(); const cx = ((ev.clientX - r.left) / r.width) * W;
    if (cx < pl || cx > W - pr) return;
    const x = xr[0] + (cx - pl) / (W - pl - pr) * (xr[1] - xr[0]);
    probe.style.display = ''; probe.querySelector('.probe-line').setAttribute('x1', cx); probe.querySelector('.probe-line').setAttribute('x2', cx);
    const dots = probe.querySelectorAll('circle'); const vals = [];
    series.forEach((s, i) => { const y = s.fn(x); if (Number.isFinite(y) && y >= yr[0] && y <= yr[1]) { dots[i].setAttribute('cx', cx); dots[i].setAttribute('cy', Y(y)); dots[i].style.display = ''; } else dots[i].style.display = 'none'; vals.push(Number.isFinite(y) ? fmt(y, 5) : '—'); });
    tip.hidden = false; tip.textContent = `x = ${fmt(x, 4)}  ·  ${vals.map((v, i) => (series.length > 1 ? `f${i + 1}=` : 'y=') + v).join('  ')}`;
  };
  svgEl.addEventListener('pointerdown', ev => { move(ev); svgEl.setPointerCapture?.(ev.pointerId); });
  svgEl.addEventListener('pointermove', ev => { if (ev.buttons || ev.pointerType === 'mouse') move(ev); });
  svgEl.addEventListener('pointerleave', () => { if (!svgEl.hasPointerCapture?.(0)) { /* mantém a sonda no toque */ } });
  return card;
}

// ================================================================== CHARTS (bar | line | pie)
export function renderChart(kind, arg) {
  kind = (kind || 'bar').toLowerCase();
  let title = '', unit = ''; const rows = [];
  for (const raw of String(arg).split('\n')) {
    const line = raw.trim(); if (!line) continue; let m;
    if ((m = line.match(/^(?:titulo|título|title)\s*:\s*(.+)$/i))) { title = m[1]; continue; }
    if ((m = line.match(/^(?:unidade|unit)\s*:\s*(.+)$/i))) { unit = m[1]; continue; }
    if ((m = line.match(/^(.+?)\s*[:=|]\s*(-?[\d.,]+(?:e-?\d+)?)\s*%?$/i))) rows.push({ label: m[1].trim(), value: parseFloat(m[2].replace(',', '.')) });
  }
  if (!rows.length) return errorCard('Use linhas no formato  Nome: valor  para montar o gráfico.');
  const id = 'c' + (++uid), W = 360;
  let svg = '';
  if (kind === 'pie' || kind === 'donut') {
    const total = rows.reduce((s, r) => s + Math.max(0, r.value), 0) || 1, cx = 100, cy = 100, R = 82, r0 = 50; let a0 = -Math.PI / 2;
    svg = `<svg viewBox="0 0 ${W} 200" class="plot-svg">${title ? '' : ''}`;
    rows.forEach((r, i) => {
      const frac = Math.max(0, r.value) / total, a1 = a0 + frac * Math.PI * 2, large = frac > 0.5 ? 1 : 0;
      const p = (a, rad) => `${(cx + Math.cos(a) * rad).toFixed(2)} ${(cy + Math.sin(a) * rad).toFixed(2)}`;
      if (frac > 0.9999) svg += `<circle cx="${cx}" cy="${cy}" r="${(R + r0) / 2}" fill="none" stroke="${PALETTE[i % 6]}" stroke-width="${R - r0}"/>`;
      else if (frac > 0) svg += `<path d="M${p(a0, R)} A${R} ${R} 0 ${large} 1 ${p(a1, R)} L${p(a1, r0)} A${r0} ${r0} 0 ${large} 0 ${p(a0, r0)}Z" fill="${PALETTE[i % 6]}" stroke="#0b0b10" stroke-width="2"/>`;
      a0 = a1;
    });
    svg += `<text x="${cx}" y="${cy + 4}" text-anchor="middle" class="pie-total">${fmt(total, 6)}${unit ? ' ' + esc(unit) : ''}</text>`;
    rows.forEach((r, i) => { const y = 24 + i * 22; svg += `<circle cx="224" cy="${y - 4}" r="5" fill="${PALETTE[i % 6]}"/><text x="236" y="${y}" class="legend-t">${esc(r.label.slice(0, 16))}</text><text x="350" y="${y}" text-anchor="end" class="legend-v">${(Math.max(0, r.value) / total * 100).toFixed(1).replace('.', ',')}%</text>`; });
    svg += '</svg>';
    const h = Math.max(200, 24 + rows.length * 22 + 10);
    svg = svg.replace('viewBox="0 0 360 200"', `viewBox="0 0 360 ${h}"`);
  } else {
    const H = 230, pl = 38, pr = 10, pt = 22, pb = 40;
    const vmax = Math.max(...rows.map(r => r.value), 0), vmin = Math.min(...rows.map(r => r.value), 0);
    const tk = ticks(vmin, vmax * 1.08 || 1, 5), lo = Math.min(vmin, tk[0]), hi = Math.max(tk[tk.length - 1], vmax);
    const Y = v => pt + (1 - (v - lo) / (hi - lo || 1)) * (H - pt - pb), bw = (W - pl - pr) / rows.length;
    svg = `<svg viewBox="0 0 ${W} ${H}" class="plot-svg"><defs>${rows.map((_, i) => `<linearGradient id="${id}g${i}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${PALETTE[i % 6]}"/><stop offset="1" stop-color="${PALETTE[(i + 2) % 6]}" stop-opacity=".75"/></linearGradient>`).join('')}
      <linearGradient id="${id}a" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3b9bf9" stop-opacity=".45"/><stop offset="1" stop-color="#3b9bf9" stop-opacity="0"/></linearGradient></defs>`;
    for (const t of tk) svg += `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${pl - 5}" y="${Y(t) + 3}" text-anchor="end" class="tick">${tickLabel(t)}</text>`;
    if (kind === 'line') {
      const pts = rows.map((r, i) => [pl + bw * (i + 0.5), Y(r.value)]);
      svg += `<path d="M${pts.map(p => p.join(' ')).join('L')}L${pts[pts.length - 1][0]} ${Y(0)}L${pts[0][0]} ${Y(0)}Z" fill="url(#${id}a)"/><path d="M${pts.map(p => p.join(' ')).join('L')}" fill="none" stroke="#3b9bf9" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
      pts.forEach((p, i) => { svg += `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#fff" stroke="#3b9bf9" stroke-width="2"/><text x="${p[0]}" y="${p[1] - 9}" text-anchor="middle" class="val">${fmt(rows[i].value, 5)}</text>`; });
    } else {
      rows.forEach((r, i) => {
        const x = pl + bw * i + bw * 0.14, w = bw * 0.72, y0 = Y(0), y1 = Y(r.value);
        svg += `<rect x="${x}" y="${Math.min(y0, y1)}" width="${w}" height="${Math.max(1, Math.abs(y1 - y0))}" rx="${Math.min(7, w / 2)}" fill="url(#${id}g${i})"/><text x="${x + w / 2}" y="${Math.min(y0, y1) - 5}" text-anchor="middle" class="val">${fmt(r.value, 5)}</text>`;
      });
    }
    rows.forEach((r, i) => { svg += `<text x="${pl + bw * (i + 0.5)}" y="${H - pb + 15}" text-anchor="middle" class="tick">${esc(r.label.length > 9 ? r.label.slice(0, 8) + '…' : r.label)}</text>`; });
    if (unit) svg += `<text x="${pl}" y="12" class="tick">${esc(unit)}</text>`;
    svg += '</svg>';
  }
  return el(`${title ? `<div class="w-title">${esc(title)}</div>` : ''}<div class="plot-wrap">${svg}</div>`, 'w-chart');
}

// ================================================================== BOHR
export function bohrSVG(z, size = 220) {
  const e = ELEMENTS[z - 1], sh = shells(z), n = sh.length, C = size / 2;
  const r0 = size * 0.16, r1 = size * 0.46, step = n > 1 ? (r1 - r0) / (n - 1) : 0;
  const color = CATEGORIES[e.category].color; const id = 'b' + (++uid);
  let s = `<svg viewBox="0 0 ${size} ${size}" class="bohr-svg" role="img" aria-label="Modelo atômico de Bohr do ${esc(e.name)}">
    <defs><radialGradient id="${id}n"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity=".25"/></radialGradient></defs>
    <circle cx="${C}" cy="${C}" r="${r0 - 7}" fill="url(#${id}n)" opacity=".95"/>
    <text x="${C}" y="${C + 4}" text-anchor="middle" class="bohr-z" fill="#000">${e.symbol}</text>`;
  sh.forEach((count, k) => {
    const r = n > 1 ? r0 + step * k : (r0 + r1) / 2, dur = 8 + k * 5, dir = k % 2 ? -1 : 1;
    s += `<circle cx="${C}" cy="${C}" r="${r}" fill="none" class="orbit"/><g>
      <animateTransform attributeName="transform" type="rotate" from="0 ${C} ${C}" to="${360 * dir} ${C} ${C}" dur="${dur}s" repeatCount="indefinite"/>`;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      s += `<circle cx="${(C + Math.cos(a) * r).toFixed(2)}" cy="${(C + Math.sin(a) * r).toFixed(2)}" r="${n > 5 ? 2.4 : 3.1}" fill="#8ec5ff" class="electron"/>`;
    }
    s += '</g>';
  });
  return s + '</svg>';
}

export function renderAtom(arg) {
  const e = findElement(arg); if (!e) return errorCard(`Não achei o elemento "${arg}".`);
  return el(`<div class="w-title">Modelo de Bohr · ${esc(e.name)}</div><div class="bohr-wrap">${bohrSVG(e.z)}</div><div class="shell-line">${shells(e.z).map((n, i) => `<span class="chip">${'KLMNOPQ'[i]} · ${n}</span>`).join('')}</div>`, 'w-atom');
}

// ================================================================== ELEMENT CARD
export function renderElement(arg) {
  const e = findElement(arg);
  if (!e) return errorCard(`Não achei o elemento "${String(arg).trim()}". Tente o símbolo (Fe), o nome (ferro) ou o número atômico (26).`);
  const cat = CATEGORIES[e.category];
  const info = [
    ['Categoria', cat.label], ['Período', e.period], ['Grupo', e.group ?? '—'],
    ['Estado (25 °C)', e.state], ['Massa atômica', fmt(e.mass, 6) + ' u'],
    ['Config.', `<span class="cfg">${configString(e.z, true)}</span>`],
    ['Camadas', shells(e.z).join(' · ')]
  ].map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  const card = el(`<div class="el-top">
      <div class="el-tile" style="--cat:${cat.color}"><span class="el-z">${e.z}</span><span class="el-sym">${e.symbol}</span><span class="el-name">${esc(e.name)}</span><span class="el-mass">${fmt(e.mass, 6)}</span></div>
      <div class="el-info">${info}</div></div>
    <div class="bohr-wrap">${bohrSVG(e.z, 210)}</div>`, 'w-element');
  card.style.setProperty('--cat', cat.color);
  return card;
}

// ================================================================== PERIODIC TABLE
export function renderPeriodic() {
  const cells = ELEMENTS.map(e => {
    const c = CATEGORIES[e.category].color;
    return `<button class="pt-cell fx" style="grid-row:${e.row};grid-column:${e.col};--cat:${c}" data-sym="${e.symbol}" title="${esc(e.name)}"><small>${e.z}</small><b>${e.symbol}</b></button>`;
  }).join('');
  const legend = Object.values(CATEGORIES).map(c => `<span class="chip"><i style="background:${c.color}"></i>${c.label}</span>`).join('');
  const card = el(`<div class="w-title">Tabela periódica · toque num elemento</div><div class="pt-scroll"><div class="ptable">${cells}</div></div><div class="legend">${legend}</div>`, 'w-periodic');
  card.addEventListener('click', ev => {
    const b = ev.target.closest('.pt-cell'); if (!b) return;
    window.dispatchEvent(new CustomEvent('quimi:send', { detail: `/elemento ${b.dataset.sym}` }));
  });
  return card;
}

// ================================================================== INTERACTIVE PANELS
function parseFields(arg) {
  const fields = new Map();
  for (const raw of String(arg || '').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const at = line.indexOf(':');
    if (at < 1) continue;
    const key = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    if (!fields.has(key)) fields.set(key, []);
    fields.get(key).push(value);
  }
  return {
    get(...keys) { for (const key of keys) { const values = fields.get(key.toLowerCase()); if (values?.length) return values[0]; } return ''; },
    all(...keys) { for (const key of keys) { const values = fields.get(key.toLowerCase()); if (values?.length) return values; } return []; }
  };
}
const numField = (fields, keys, fallback) => {
  const raw = fields.get(...keys);
  if (raw === '') return fallback;
  const n = Number(String(raw).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
};
const rangeField = raw => {
  const m = String(raw || '').match(/^\s*(-?\d+(?:[.,]\d+)?)\s*\.\.\s*(-?\d+(?:[.,]\d+)?)\s*$/);
  if (!m) return null;
  const a = Number(m[1].replace(',', '.')), b = Number(m[2].replace(',', '.'));
  return Number.isFinite(a) && Number.isFinite(b) && a <= b ? [a, b] : null;
};
const fmtCompact = value => Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 5 });

export function renderSlider(arg) {
  const f = parseFields(arg);
  const title = f.get('titulo', 'title') || 'Simulador interativo';
  const description = f.get('descricao', 'description');
  const min = numField(f, ['min', 'mínimo'], 0);
  const max = numField(f, ['max', 'máximo'], 100);
  const step = Math.max(Number.EPSILON, numField(f, ['passo', 'step'], 1));
  if (!(max > min)) return errorCard('O slider precisa ter max maior que min.');
  const initial = Math.min(max, Math.max(min, numField(f, ['valor', 'value'], min)));
  const unit = f.get('unidade', 'unit');
  const formula = f.get('formula');
  const outputLabel = f.get('saida', 'output') || 'Valor';
  let calculate = null;
  if (formula) {
    try { const compiled = compile(parse(formula)); calculate = x => compiled({ x }); }
    catch { return errorCard('Não consegui interpretar a fórmula do slider. Use x como variável.'); }
  }
  const card = el(`<div class="w-title">${esc(title)}</div>${description ? `<div class="w-description">${esc(description)}</div>` : ''}
    <div class="w-slider-readout"><span class="w-slider-label">${esc(outputLabel)}</span><output class="w-slider-value">—</output></div>
    <input class="w-range" type="range" min="${min}" max="${max}" step="${step}" value="${initial}" aria-label="${esc(title)}">
    <div class="w-slider-limits"><span>${fmtCompact(min)}${unit ? ' ' + esc(unit) : ''}</span><span class="w-slider-current">${fmtCompact(initial)}${unit ? ' ' + esc(unit) : ''}</span><span>${fmtCompact(max)}${unit ? ' ' + esc(unit) : ''}</span></div>
    ${formula ? `<div class="w-formula">f(x) = <code>${esc(formula)}</code></div>` : ''}`, 'w-slider-card');
  const input = card.querySelector('.w-range'), output = card.querySelector('.w-slider-value'), current = card.querySelector('.w-slider-current');
  const update = () => {
    const x = Number(input.value), pct = (x - min) / (max - min) * 100;
    input.style.setProperty('--range-pct', `${pct}%`);
    current.textContent = `${fmtCompact(x)}${unit ? ' ' + unit : ''}`;
    if (calculate) {
      let result;
      try { result = calculate(x); } catch { result = NaN; }
      output.textContent = Number.isFinite(result) ? `${fmtCompact(result)}${unit ? ' ' + unit : ''}` : 'Não definido';
    } else output.textContent = `${fmtCompact(x)}${unit ? ' ' + unit : ''}`;
  };
  input.addEventListener('input', update); update();
  return card;
}

export function renderProbability(arg) {
  const f = parseFields(arg);
  const title = f.get('titulo', 'title') || 'Escala estimada';
  const desc = f.get('descricao', 'description');
  const min = numField(f, ['min', 'mínimo'], 0), max = numField(f, ['max', 'máximo'], 100);
  if (!(max > min)) return errorCard('A escala precisa ter max maior que min.');
  const value = Math.min(max, Math.max(min, numField(f, ['valor', 'value'], min)));
  const interval = rangeField(f.get('intervalo', 'faixa', 'range'));
  const unit = f.get('unidade', 'unit') || '%';
  const pct = v => Math.max(0, Math.min(100, (v - min) / (max - min) * 100));
  const band = interval ? `<div class="w-prob-band" style="left:${pct(Math.max(min, interval[0]))}%;width:${Math.max(0, pct(Math.min(max, interval[1])) - pct(Math.max(min, interval[0])))}%"></div>` : '';
  return el(`<div class="w-title">${esc(title)}</div>${desc ? `<div class="w-description">${esc(desc)}</div>` : ''}
    <div class="w-prob-head"><strong>${fmtCompact(value)}${esc(unit)}</strong><span>${interval ? `Faixa: ${fmtCompact(interval[0])}–${fmtCompact(interval[1])}${esc(unit)}` : 'Valor indicado'}</span></div>
    <div class="w-prob-track">${band}<div class="w-prob-marker" style="left:${pct(value)}%"></div></div>
    <div class="w-prob-limits"><span>${fmtCompact(min)}${esc(unit)}</span><span>${fmtCompact(max)}${esc(unit)}</span></div>`, 'w-probability');
}

export function renderFunnel(arg) {
  const f = parseFields(arg);
  const title = f.get('titulo', 'title') || 'Funil de etapas';
  const rows = f.all('etapa', 'stage');
  const data = rows.length ? rows.map(row => { const m = row.match(/^(.+?)\s*[:=|]\s*(-?\d+(?:[.,]\d+)?)$/); return m ? {label:m[1].trim(), value:Number(m[2].replace(',', '.'))} : null; }).filter(Boolean) : String(arg).split('\n').map(line => {
    const m = line.trim().match(/^(.+?)\s*[:=|]\s*(-?\d+(?:[.,]\d+)?)$/); return m && !/^(titulo|title)\s*:/i.test(line.trim()) ? {label:m[1].trim(), value:Number(m[2].replace(',', '.'))} : null;
  }).filter(Boolean);
  if (!data.length) return errorCard('Inclua etapas no formato Nome: valor.');
  const max = Math.max(...data.map(d => Math.max(0, d.value)), 1);
  const steps = data.map((d, i) => {
    const width = Math.max(14, Math.sqrt(Math.max(0, d.value) / max) * 100);
    return `<div class="w-funnel-stage"><div class="w-funnel-shape" style="width:${width}%;--stage:${i}"><span>${esc(d.label)}</span><b>${fmtCompact(d.value)}</b></div></div>`;
  }).join('');
  return el(`<div class="w-title">${esc(title)}</div><div class="w-funnel">${steps}</div>`, 'w-funnel-card');
}

export function renderFlow(arg) {
  const f = parseFields(arg);
  const title = f.get('titulo', 'title') || 'Sequência';
  const steps = String(arg).split('\n').map(s => s.trim()).filter(Boolean).filter(s => !/^(titulo|title)\s*:/i.test(s));
  const labels = steps.map(s => s.replace(/^\d+[.)]\s*/, '').replace(/^[-*•]\s*/, '')).filter(Boolean);
  if (!labels.length) return errorCard('Adicione uma etapa por linha.');
  return el(`<div class="w-title">${esc(title)}</div><div class="w-flow">${labels.map((label, i) => `${i ? '<div class="w-flow-arrow" aria-hidden="true">↓</div>' : ''}<div class="w-flow-step"><span>${String(i + 1).padStart(2, '0')}</span><b>${esc(label)}</b></div>`).join('')}</div>`, 'w-flow-card');
}

export function renderPanel(arg) {
  const f = parseFields(arg);
  const title = f.get('titulo', 'title') || 'Destaque';
  const subtitle = f.get('subtitulo', 'subtitle');
  const accent = /^#[0-9a-f]{6}$/i.test(f.get('cor', 'color')) ? f.get('cor', 'color') : '#5ab0ff';
  const highlight = f.get('destaque', 'highlight');
  const text = f.get('texto', 'text');
  const metric = f.get('metrica', 'metric');
  const caption = f.get('legenda', 'caption');
  return el(`<div class="w-panel-accent" style="background:${accent}"></div><div class="w-panel-head"><div><div class="w-title">${rich(title)}</div>${subtitle ? `<div class="w-description">${rich(subtitle)}</div>` : ''}</div></div>
    ${highlight ? `<div class="w-panel-highlight" style="border-left-color:${accent}">${rich(highlight)}</div>` : ''}
    ${text ? `<div class="w-panel-copy">${rich(text)}</div>` : ''}
    ${metric ? `<div class="w-panel-metric"><strong>${rich(metric)}</strong>${caption ? `<span>${rich(caption)}</span>` : ''}</div>` : ''}`, 'w-panel');
}

export function renderWindow(arg) {
  const f = parseFields(arg);
  const title = f.get('titulo', 'title') || 'Janela do Kiro';
  const appName = f.get('aplicativo', 'app') || 'QUIMIBOT LAB';
  const subtitle = f.get('subtitulo', 'subtitle');
  const status = f.get('status') || 'Painel informativo';
  const body = f.get('conteudo', 'texto', 'body');
  const items = f.all('item', 'linha');
  const footer = f.get('rodape', 'footer', 'nota');
  const accent = /^#[0-9a-f]{6}$/i.test(f.get('cor', 'color')) ? f.get('cor', 'color') : '#5ab0ff';
  return el(`<div class="w-window" style="--window-accent:${accent}">
    <div class="w-window-bar"><div class="w-window-dots"><i></i><i></i><i></i></div><span>${esc(appName)}</span><small>${esc(status)}</small></div>
    <div class="w-window-body"><div class="w-title">${rich(title)}</div>${subtitle ? `<div class="w-description">${rich(subtitle)}</div>` : ''}
      ${body ? `<div class="w-window-copy">${rich(body)}</div>` : ''}
      ${items.length ? `<div class="w-window-items">${items.map((item, i) => `<div><span>${String(i + 1).padStart(2, '0')}</span>${rich(item)}</div>`).join('')}</div>` : ''}
      ${footer ? `<div class="w-window-footer">${rich(footer)}</div>` : ''}
    </div>
  </div>`, 'w-window-card');
}

export function renderDiagram(arg) {
  const lines = String(arg).split('\n').map(s => s.trim()).filter(Boolean);
  let title = 'Diagrama';
  const nodes = new Map(), links = [];
  for (const line of lines) {
    let m;
    if ((m = line.match(/^(?:titulo|title)\s*:\s*(.+)$/i))) { title = m[1]; continue; }
    if ((m = line.match(/^([A-Za-z0-9_-]+)\s*->\s*([A-Za-z0-9_-]+)$/))) { links.push([m[1],m[2]]); continue; }
    if ((m = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.+)$/))) nodes.set(m[1], m[2]);
  }
  if (!nodes.size || !links.length) return errorCard('Defina nós (A: rótulo) e ligações (A -> B).');
  const rows = links.map(([a,b]) => `<div class="w-diagram-edge"><div class="w-diagram-node"><small>${esc(a)}</small><b>${esc(nodes.get(a) || a)}</b></div><span aria-hidden="true">→</span><div class="w-diagram-node"><small>${esc(b)}</small><b>${esc(nodes.get(b) || b)}</b></div></div>`);
  return el(`<div class="w-title">${esc(title)}</div><div class="w-diagram">${rows.join('')}</div>`, 'w-diagram-card');
}

// ================================================================== MINI HTML WINDOW (JavaScript ativo em origem opaca e sandbox isolado)
const HTML_TAGS = new Set([
  'article','section','main','header','footer','nav','aside','figure','figcaption','div','span','h1','h2','h3','h4','h5','h6','p','strong','b','em','i','small',
  'label','ul','ol','li','br','hr','table','thead','tbody','tr','th','td','code','pre','blockquote',
  'button','input','output','meter','progress','details','summary','select','option','fieldset','legend','canvas','svg','g','rect','circle','ellipse',
  'line','path','polygon','polyline','text','title','defs','lineargradient','stop','style','script'
]);
const DROP_HTML_TAGS = new Set(['iframe','object','embed','link','meta','base','form','video','audio','img','source','track']);

// A origem do iframe é opaca. Só aceitamos mensagens de resize da WindowProxy
// exata que registramos e com um token imprevisível por mini-janela.
const miniHtmlResizeRegistry = new WeakMap();
if (typeof window !== 'undefined') {
  window.addEventListener('message', event => {
    const entry = miniHtmlResizeRegistry.get(event.source);
    if (!entry || event.data?.type !== 'quimibot-minihtml-size' || event.data.token !== entry.token) return;
    const height = Number(event.data.height);
    if (!Number.isFinite(height)) return;
    entry.frame.style.height = `${Math.max(1, Math.ceil(height))}px`;
  });
}
function createMiniHtmlToken() {
  const values = new Uint32Array(4);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(values);
  else for (let i = 0; i < values.length; i++) values[i] = Math.floor(Math.random() * 0xffffffff);
  return Array.from(values, value => value.toString(16).padStart(8, '0')).join('');
}
const HTML_ATTRS = new Set([
  'class','id','style','title','role','aria-label','aria-hidden','viewbox','xmlns','width','height','x','y',
  'cx','cy','r','rx','ry','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','points','d',
  'transform','opacity','font-size','text-anchor','dominant-baseline','offset','stop-color','stop-opacity',
  'type','min','max','step','value','checked','disabled','open','rows','cols','for','scope','colspan','rowspan',
  'align','dir','class','id'
]);
const CSS_PROPS = new Set([
  'color','background','background-color','background-image','background-size','background-position','background-repeat',
  'border','border-color','border-width','border-style','border-radius','box-shadow','text-shadow',
  'display','position','top','right','bottom','left','inset','flex','flex-direction','flex-wrap','align-items',
  'justify-content','gap','grid-template-columns','grid-template-rows','place-items','width','min-width','max-width',
  'height','min-height','max-height','padding','padding-top','padding-right','padding-bottom','padding-left',
  'margin','margin-top','margin-right','margin-bottom','margin-left','font-family','font-size','font-weight',
  'line-height','letter-spacing','text-align','text-transform','white-space','overflow','overflow-x','overflow-y',
  'transform','transform-origin','transition','animation','animation-duration','animation-timing-function',
  'opacity','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin'
]);
function cleanCssDeclaration(styleText) {
  return String(styleText || '').split(';').map(rule => {
    const at = rule.indexOf(':');
    if (at < 1) return '';
    const property = rule.slice(0, at).trim().toLowerCase();
    const value = rule.slice(at + 1).trim();
    if (!CSS_PROPS.has(property) || !value || /url\s*\(|expression\s*\(|javascript:|@import|behavior\s*:|-moz-binding/i.test(value)) return '';
    return `${property}:${value}`;
  }).filter(Boolean).join(';');
}
function sanitizeMiniHtml(source, resizeToken = '') {
  const parsed = new DOMParser().parseFromString(String(source || ''), 'text/html');
  const styles = [];
  const visit = node => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.COMMENT_NODE) { child.remove(); continue; }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName.toLowerCase();
      if (DROP_HTML_TAGS.has(tag)) { child.remove(); continue; }
      if (tag === 'style') {
        const css = child.textContent.replace(/@import[^;]+;?/gi, '').replace(/url\s*\([^)]*\)/gi, '').replace(/expression\s*\([^)]*\)/gi, '').replace(/-moz-binding\s*:[^;]+;?/gi, '');
        if (css.trim()) styles.push(css);
        child.remove(); continue;
      }
      // JavaScript só pode ser inline: sem src, módulos externos ou atributos executáveis.
      if (tag === 'script') {
        for (const attr of [...child.attributes]) child.removeAttribute(attr.name);
        continue;
      }
      if (!HTML_TAGS.has(tag)) {
        visit(child);
        child.replaceWith(...child.childNodes);
        continue;
      }
      for (const attr of [...child.attributes]) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || !HTML_ATTRS.has(name) || ['href','src','srcdoc','action','formaction','target','xlink:href'].includes(name)) {
          child.removeAttribute(attr.name); continue;
        }
        if (name === 'style') {
          const safe = cleanCssDeclaration(attr.value);
          if (safe) child.setAttribute('style', safe); else child.removeAttribute('style');
        }
      }
      if (tag === 'input') {
        const type = (child.getAttribute('type') || 'text').toLowerCase();
        if (!['range','number','checkbox','radio','text'].includes(type)) child.remove();
        else { child.setAttribute('type', type); child.setAttribute('autocomplete', 'off'); }
      }
      if (tag === 'button') child.setAttribute('type', 'button');
      visit(child);
    }
  };
  visit(parsed.body);
  const stylesText = styles.join('\n').replace(/<\/style/gi, '<\\/style');
  // O bridge mede o conteúdo dentro do sandbox e informa somente a altura necessária.
  // Não há leitura do DOM interno pelo app nem acesso do iframe ao DOM externo.
  const resizeBridge = resizeToken ? `<script>(()=>{const token=${JSON.stringify(resizeToken)};let raf=0,ro=null;const measure=()=>{const b=document.body,d=document.documentElement,rect=b.getBoundingClientRect();let bottom=Math.max(b.scrollHeight,b.offsetHeight,d.scrollHeight,d.offsetHeight);b.querySelectorAll('*').forEach(node=>{const r=node.getBoundingClientRect();if(r.width||r.height)bottom=Math.max(bottom,Math.ceil(r.bottom-rect.top+b.scrollTop))});return Math.ceil(bottom+parseFloat(getComputedStyle(b).paddingBottom||0))};const report=()=>{raf=0;parent.postMessage({type:'quimibot-minihtml-size',token,height:measure()},'*')};const schedule=()=>{if(raf)return;raf=requestAnimationFrame(report)};const observe=()=>{if(typeof ResizeObserver!=='undefined'){ro=new ResizeObserver(schedule);ro.observe(document.documentElement);ro.observe(document.body);document.querySelectorAll('canvas,svg').forEach(node=>ro.observe(node))}if(typeof MutationObserver!=='undefined'){const mo=new MutationObserver(records=>{records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1){if(node.matches?.('canvas,svg'))ro?.observe?.(node);node.querySelectorAll?.('canvas,svg').forEach(el=>ro?.observe?.(el))}}));schedule()});mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style','width','height']})}schedule()};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',observe,{once:true});else observe();window.addEventListener('load',schedule);window.addEventListener('resize',schedule);if(document.fonts?.ready)document.fonts.ready.then(schedule);setTimeout(schedule,80);setTimeout(schedule,240);setTimeout(schedule,700)})();</script>` : '';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; navigate-to 'none'"><style>
    *{box-sizing:border-box}html,body{margin:0;min-height:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#eef3ff;background:#10131c;font-size:14px;line-height:1.45}body{padding:14px;overflow-wrap:anywhere}button,input,summary{font:inherit}button{cursor:pointer}input{max-width:100%}svg,canvas{display:block;max-width:100%}canvas{height:auto}table{border-collapse:collapse;max-width:100%}th,td{padding:6px 8px;border:1px solid #465064}pre,code{white-space:pre-wrap;overflow-wrap:anywhere} ${stylesText}
    </style></head><body>${parsed.body.innerHTML}${resizeBridge}</body></html>`;
}
export function renderMiniHtml(arg) {
  const source = String(arg || '').trim();
  if (!source) return errorCard('Inclua um fragmento HTML para criar a mini-janela.');

  // Primeiro revela o código como se Kiro estivesse digitando; só depois monta a prévia.
  // O JavaScript da prévia continua restrito ao iframe de origem opaca.
  const card = el(`
    <div class="w-html-head">
      <div class="w-title">🧪 Mini laboratório do Kiro</div>
      <div class="w-html-actions">
        <button class="w-html-action w-html-toggle" type="button" disabled>Ver código</button>
        <button class="w-html-icon w-html-copy" type="button" aria-label="Copiar código" title="Copiar código" disabled><img src="./static/assets/images/copy.png" alt=""></button>
      </div>
    </div>
    <div class="w-html-code-wrap" aria-label="Kiro está escrevendo o código"><div class="w-html-code-label"><span class="w-html-live-dot"></span> Kiro está montando o HTML…</div><pre class="w-html-code"><code></code><span class="w-html-caret" aria-hidden="true"></span></pre></div>
    <div class="w-html-frame-wrap" hidden><iframe class="w-html-frame" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="lazy" title="Mini-janela interativa isolada do Kiro"></iframe></div>
    <div class="w-html-caption">Prévia interativa · JavaScript local isolado do aplicativo</div>`, 'w-html-card');

  const codeWrap = card.querySelector('.w-html-code-wrap');
  const code = card.querySelector('.w-html-code code');
  const frameWrap = card.querySelector('.w-html-frame-wrap');
  const frame = card.querySelector('iframe');
  const toggle = card.querySelector('.w-html-toggle');
  const copy = card.querySelector('.w-html-copy');
  const codeViewport = card.querySelector('.w-html-code');
  const resizeToken = createMiniHtmlToken();
  if (frame.contentWindow) miniHtmlResizeRegistry.set(frame.contentWindow, { token: resizeToken, frame });
  let ready = false;
  let showingCode = false;

  const revealPreview = () => {
    frame.style.height = '1px';
    frame.srcdoc = sanitizeMiniHtml(source, resizeToken);
    codeWrap.hidden = true;
    frameWrap.hidden = false;
    toggle.disabled = false;
    copy.disabled = false;
    toggle.textContent = 'Ver código';
    ready = true;
  };

  // Revelação curta e em blocos para parecer digitação sem atrasar a conversa.
  let offset = 0;
  const chunk = Math.max(2, Math.ceil(source.length / 22));
  const typeFrame = () => {
    offset = Math.min(source.length, offset + chunk);
    const heldScroll = codeViewport.scrollTop;
    code.textContent = source.slice(0, offset);
    // A janela de código não acompanha automaticamente a última linha.
    // O scroll fica exatamente onde o estudante o deixou.
    codeViewport.scrollTop = heldScroll;
    if (offset < source.length) requestAnimationFrame(typeFrame);
    else revealPreview();
  };
  requestAnimationFrame(typeFrame);

  toggle.addEventListener('click', () => {
    if (!ready) return;
    showingCode = !showingCode;
    codeWrap.hidden = !showingCode;
    frameWrap.hidden = showingCode;
    toggle.textContent = showingCode ? 'Ver prévia' : 'Ver código';
  });
  copy.addEventListener('click', async () => {
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(source);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = source; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch { /* clipboard indisponível */ }
      ta.remove();
    }
    copy.classList.add('copied');
    copy.setAttribute('aria-label', 'Código copiado');
    setTimeout(() => { copy.classList.remove('copied'); copy.setAttribute('aria-label', 'Copiar código'); }, 1100);
  });
  return card;
}

// ================================================================== dispatcher
export function renderWidget(type, arg, sub) {
  try {
    switch (type) {
      case 'plot': case 'grafico': case 'gráfico': return renderPlot(arg);
      case 'chart': return renderChart(sub, arg);
      case 'element': case 'elemento': return renderElement(String(arg).trim().split('\n')[0]);
      case 'atom': case 'atomo': case 'átomo': return renderAtom(String(arg).trim().split('\n')[0]);
      case 'periodic': case 'tabela': return renderPeriodic();
      case 'slider': case 'range': return renderSlider(arg);
      case 'probability': case 'probabilidade': case 'scale': return renderProbability(arg);
      case 'funnel': case 'funil': return renderFunnel(arg);
      case 'flow': case 'fluxo': return renderFlow(arg);
      case 'panel': case 'painel': return renderPanel(arg);
      case 'window': case 'janela': return renderWindow(arg);
      case 'diagram': case 'diagrama': return renderDiagram(arg);
      case 'minihtml': case 'janela-html': return renderMiniHtml(arg);
      case 'img': case 'imagem': case 'imagens': return renderImages(arg);
    }
  } catch (e) { return errorCard(e.message); }
  return errorCard('Widget desconhecido');
}
export const WIDGET_TYPES = new Set(['plot', 'grafico', 'gráfico', 'chart', 'element', 'elemento', 'atom', 'atomo', 'átomo', 'periodic', 'tabela', 'slider', 'range', 'probability', 'probabilidade', 'scale', 'funnel', 'funil', 'flow', 'fluxo', 'panel', 'painel', 'window', 'janela', 'diagram', 'diagrama', 'minihtml', 'janela-html', 'img', 'imagem', 'imagens']);
