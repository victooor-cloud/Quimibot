/**
 * QuimiBot · formatação inline compartilhada por mensagens e widgets.
 * Mantém matemática protegida antes do Markdown para não confundir
 * subíndices LaTeX com os delimitadores de ênfase.
 */
import { latexToMathML } from './latex.js';

export const escapeHtml = s => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const PUA_OPEN = '\uE000', PUA_CLOSE = '\uE001';
const INLINE_TAGS = new Set([
  'color', 'grad', 'b', 'strong', 'i', 'em', 's', 'del', 'u', 'span', 'br', 'sup', 'sub',
  'small', 'code', 'p', 'div', 'blockquote', 'ul', 'ol', 'li', 'table', 'thead', 'tbody',
  'tr', 'th', 'td', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'
]);
function hideUnknownTags(source) {
  let text = String(source);
  for (let i = 0; i < 3; i++) {
    const before = text;
    text = text.replace(/<([a-z][a-z0-9-]*)\b[^>]*>([\s\S]*?)<\/\s*\1\s*>/gi, (whole, name) =>
      INLINE_TAGS.has(name.toLowerCase()) ? whole : '');
    if (text === before) break;
  }
  return text.replace(/<\/?([a-z][a-z0-9-]*)\b[^>]*>/gi, (whole, name) =>
    INLINE_TAGS.has(name.toLowerCase()) ? whole : '');
}
const validColor = value => {
  const color = String(value || '').trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(color)) return true;
  if (!/^[a-zA-Z]{3,24}$/.test(color)) return false;
  return typeof CSS === 'undefined' || !CSS.supports || CSS.supports('color', color);
};

export function inline(raw, { heading = false, math = true } = {}) {
  const stash = [];
  const keep = html => { stash.push(html); return `${PUA_OPEN}${stash.length - 1}${PUA_CLOSE}`; };
  let t = String(raw ?? '');

  // Código e matemática são isolados primeiro: seus caracteres nunca viram Markdown.
  t = t.replace(/`([^`\n]+)`/g, (_, code) => keep(`<code class="mono">${escapeHtml(code)}</code>`));
  t = hideUnknownTags(t);
  if (math) {
    t = t.replace(/\$\$([\s\S]+?)\$\$/g, (_, source) => keep(`<span class="math-disp">${latexToMathML(source, true)}</span>`));
    t = t.replace(/\\\[([\s\S]+?)\\\]/g, (_, source) => keep(`<span class="math-disp">${latexToMathML(source, true)}</span>`));
    t = t.replace(/\\\(([\s\S]+?)\\\)/g, (_, source) => keep(`<span class="math-inl">${latexToMathML(source, false)}</span>`));
    t = t.replace(/(^|[^\\$\w])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?!\d)/g, (all, prefix, source) => {
      if (!/\\/.test(source) && /[A-Za-zÀ-ú]{3,}\s+[A-Za-zÀ-ú]{3,}/.test(source)) return all;
      return prefix + keep(`<span class="math-inl">${latexToMathML(source, false)}</span>`);
    });
  }

  t = escapeHtml(t);

  // <color #hex>...</color> e <grad #a #b>...</grad>, inclusive aninhados.
  const colorRe = /&lt;color[\s=:]+(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24})\s*&gt;((?:(?!&lt;color)[\s\S])*?)&lt;\/color\s*&gt;/g;
  for (let i = 0; i < 6; i++) {
    const next = t.replace(colorRe, (all, color, body) => validColor(color) ? `<span style="color:${color}">${body}</span>` : all);
    if (next === t) break;
    t = next;
  }
  t = t.replace(/&lt;color[\s=:]+(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24})\s*&gt;([\s\S]*)$/, (all, color, body) =>
    validColor(color) ? `<span style="color:${color}">${body}</span>` : all);
  const gradRe = /&lt;grad[\s=:]+(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24})[\s,]+(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,24})\s*&gt;((?:(?!&lt;grad)[\s\S])*?)&lt;\/grad\s*&gt;/g;
  t = t.replace(gradRe, (all, first, second, body) => validColor(first) && validColor(second)
    ? `<span class="grad-text" style="background-image:linear-gradient(90deg,${first},${second})">${body}</span>`
    : all);

  const bold = heading ? 'bk' : 'hv';
  const boldItalic = value => `<b class="${bold}"><i>${value}</i></b>`;

  // Equivalências aceitas pelo Kiro: *texto* e **texto** são negrito;
  // _texto_ é itálico e __texto__ é negrito. Combinações continuam válidas.
  t = t.replace(/\*\*\*([^*\n]+)\*\*\*/g, (_, value) => boldItalic(value));
  t = t.replace(/___([^_\n]+)___/g, (_, value) => boldItalic(value));
  t = t.replace(/\*\*_([^_\n]+)_\*\*/g, (_, value) => boldItalic(value));
  t = t.replace(/__\*([^*\n]+)\*__/g, (_, value) => boldItalic(value));
  t = t.replace(/_\*\*([^*\n]+)\*\*_/g, (_, value) => boldItalic(value));
  t = t.replace(/\*__([^_\n]+)__\*/g, (_, value) => boldItalic(value));

  t = t.replace(/\*\*([^*\n]+)\*\*/g, `<b class="${bold}">$1</b>`);
  t = t.replace(/__([^_\n]+)__/g, `<b class="${bold}">$1</b>`);
  t = t.replace(/(^|[^\w])\*([^*\n]+)\*(?=$|[^\w])/g, `$1<b class="${bold}">$2</b>`);
  t = t.replace(/(^|[^\w\\])_([^_\n]+)_(?=$|[^\w])/g, '$1<i>$2</i>');
  t = t.replace(/~~([^~\n]+?)~~/g, '<s>$1</s>');
  t = t.replace(/(^|[^\w])\beli5\b/gi, (all, prefix) => prefix + '<span class="eli5">eli5</span>');

  let guard = 0;
  while (t.includes(PUA_OPEN) && guard++ < 8) {
    t = t.replace(/\uE000(\d+)\uE001/g, (_, index) => stash[Number(index)] ?? '');
  }
  return t;
}
