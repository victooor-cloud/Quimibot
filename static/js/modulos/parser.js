/**
 * QuimiBot Rich Parser
 *
 * Sintaxe reconhecida:
 *   # texto            → título grande (## e ### menores)
 *   *texto* / **texto** / __texto__ → negrito (em título: black)
 *   _texto_            → itálico regular
 *   **_texto_**        → negrito itálico (em título: black italic)
 *   `mono` / ```       → mono / scriptbox com botão copiar
 *   <color #HEX>…</color> → cor hexadecimal (easter egg!)  ·  <grad #A #B>…</grad> → degradê
 *   $…$  $$…$$  \(…\)  \[…\] → LaTeX nativo (e \ce{H2O} para química)
 *   | tabelas |  - listas  1. listas  > citações  --- linhas
 *   ```plot / chart / element / atom / periodic / slider / probability / funnel / flow / panel / window / diagram / minihtml → widgets visuais; tags equivalentes também são aceitas
 */
import { latexToMathML } from './latex.js';
import { WIDGET_TYPES } from './widgets.js';
import { inline, escapeHtml } from './formatting.js';
export { escapeHtml } from './formatting.js';

// ------------------------------------------------------------------ code highlight
const KW = 'def|class|return|import|from|as|if|elif|else|for|while|in|not|and|or|is|None|True|False|const|let|var|function|new|this|print|lambda|with|try|except|raise|await|async|export|default|true|false|null|undefined|int|float|double|void|public|static|include|using|namespace';
export function highlight(code, lang = '') {
  const hashComment = /^(py|python|sh|bash|shell|yaml|yml|ruby|rb|r|toml|ini|txt|text|)$/i.test(lang);
  const re = new RegExp(
    `(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/${hashComment ? '|#[^\\n]*' : ''})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|\\b(\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?)\\b|\\b(${KW})\\b|(\\b[A-Za-z_]\\w*)(?=\\()`, 'g');
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += escapeHtml(code.slice(last, m.index));
    const cls = m[1] ? 'tk-c' : m[2] ? 'tk-s' : m[3] ? 'tk-n' : m[4] ? 'tk-k' : 'tk-f';
    out += `<span class="${cls}">${escapeHtml(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  return out + escapeHtml(code.slice(last));
}

// ------------------------------------------------------------------ normalização defensiva do formato de resposta
const WIDGET_TAG_NAMES = [...WIDGET_TYPES]
  .sort((a, b) => b.length - a.length);
const WIDGET_TAG_SET = new Set(WIDGET_TAG_NAMES);
const FORMAT_AND_HTML_TAGS = new Set([
  'color', 'grad', 'b', 'strong', 'i', 'em', 's', 'del', 'u', 'span', 'br', 'sup', 'sub',
  'small', 'p', 'div', 'section', 'article', 'main', 'header', 'footer', 'nav', 'aside',
  'figure', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'table',
  'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'code', 'pre', 'html', 'head', 'body',
  'style', 'script', 'svg', 'g', 'path', 'rect', 'circle', 'line', 'canvas', 'button', 'input',
  'label', 'output', 'select', 'option', 'details', 'summary', 'hr'
]);

function widgetTagToFence(segment) {
  const widgetRe = /<\s*([\p{L}][\p{L}\p{N}-]*)(?:\s+([^<>]*?))?\s*>([\s\S]*?)<\/\s*\1\s*>/giu;
  let text = segment.replace(widgetRe, (whole, rawName, rawAttrs = '', body) => {
    const name = rawName.toLowerCase();
    if (!WIDGET_TAG_SET.has(name)) return whole;
    let sub = '';
    if (name === 'chart') {
      const attr = String(rawAttrs).trim();
      const match = attr.match(/^(?:type|kind|mode)\s*=\s*["']?(bar|line|pie|donut)["']?$/i)
        || attr.match(/^(bar|line|pie|donut)$/i);
      if (match) sub = (match[1] || match[0]).toLowerCase();
    }
    return `\n\`\`\`${name}${sub ? ` ${sub}` : ''}\n${String(body).trim()}\n\`\`\`\n`;
  });

  // Durante o streaming, um widget iniciado mas ainda não fechado fica invisível.
  let cutAt = text.length;
  for (const name of WIDGET_TAG_NAMES) {
    const openRe = new RegExp(`<\\s*${name}(?=[\\s>])[^>]*>`, 'giu');
    const closeRe = new RegExp(`<\\/\\s*${name}\\s*>`, 'giu');
    let match, lastOpen = -1, lastClose = -1;
    while ((match = openRe.exec(text))) lastOpen = match.index;
    while ((match = closeRe.exec(text))) lastClose = match.index;
    if (lastOpen > lastClose) cutAt = Math.min(cutAt, lastOpen);
  }
  return text.slice(0, cutAt);
}

function matchingHtmlEnd(source, start, tag) {
  const tagRe = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi');
  tagRe.lastIndex = start;
  let depth = 0, match;
  while ((match = tagRe.exec(source))) {
    const token = match[0];
    if (/^<\//.test(token)) depth--;
    else if (!/\/\s*>$/.test(token)) depth++;
    if (depth <= 0) return tagRe.lastIndex;
  }
  return -1;
}

function convertRawHtmlApps(segment) {
  const rootRe = /<(html|body|main|section|article|div|svg)\b[^>]*>/gi;
  let result = '', cursor = 0, pendingAt = segment.length, match;
  while ((match = rootRe.exec(segment))) {
    const start = match.index;
    if (start < cursor) continue;
    const tag = match[1].toLowerCase();
    const end = matchingHtmlEnd(segment, start, tag);
    if (end < 0) {
      if (/<(?:script|style)\b/i.test(segment.slice(start))) pendingAt = Math.min(pendingAt, start);
      continue;
    }
    const snippet = segment.slice(start, end);
    if (!/<(?:script|style)\b/i.test(snippet)) continue;
    let snippetStart = start;
    const prefix = segment.slice(cursor, start);
    const doctype = prefix.match(/<!doctype\s+html\s*>\s*$/i);
    if (doctype) snippetStart = start - doctype[0].length;
    result += segment.slice(cursor, snippetStart) + `\n\`\`\`minihtml\n${segment.slice(snippetStart, end).trim()}\n\`\`\`\n`;
    cursor = end;
    rootRe.lastIndex = end;
  }
  if (!result && pendingAt < segment.length) return segment.slice(0, pendingAt);
  const tail = pendingAt < segment.length ? segment.slice(cursor, pendingAt) : segment.slice(cursor);
  if (result) return result + tail;
  if (/<(?:script|style)\b[^>]*>[\s\S]*?<\/\s*(?:script|style)\s*>/i.test(segment)) {
    return `\n\`\`\`minihtml\n${segment.trim()}\n\`\`\`\n`;
  }
  return segment;
}

function stripUnknownComponentMarkup(segment) {
  // Componentes inventados pelo modelo não viram elementos falsos no aplicativo.
  let text = segment;
  for (let pass = 0; pass < 3; pass++) {
    const before = text;
    text = text.replace(/<([\p{L}][\p{L}\p{N}-]*)(?=[\s>])[^>]*>([\s\S]*?)<\/\s*\1\s*>/giu, (whole, rawName) =>
      FORMAT_AND_HTML_TAGS.has(rawName.toLowerCase()) ? whole : '');
    if (text === before) break;
  }
  return text.replace(/<\/?([\p{L}][\p{L}\p{N}-]*)(?=[\s/>])[^>]*>/giu, (whole, rawName) =>
    FORMAT_AND_HTML_TAGS.has(rawName.toLowerCase()) ? whole : '');
}

function stripUnknownOutsideFences(source) {
  const lines = String(source).split('\n');
  const out = [], buffer = [];
  const flush = () => { if (buffer.length) out.push(stripUnknownComponentMarkup(buffer.splice(0).join('\n'))); };
  for (let i = 0; i < lines.length;) {
    if (!/^\s*```/.test(lines[i])) { buffer.push(lines[i++]); continue; }
    flush();
    const block = [lines[i++]];
    while (i < lines.length) {
      const line = lines[i++]; block.push(line);
      if (/^\s*```\s*$/.test(line)) break;
    }
    out.push(block.join('\n'));
  }
  flush();
  return out.join('\n');
}

function normalizeTextSegment(segment) {
  return stripUnknownOutsideFences(convertRawHtmlApps(widgetTagToFence(segment)));
}

function normalizeAssistantSource(raw) {
  const lines = String(raw ?? '').replace(/\r/g, '').split('\n');
  const out = [], textBuffer = [];
  const flushText = () => {
    if (textBuffer.length) out.push(normalizeTextSegment(textBuffer.splice(0).join('\n')));
  };
  for (let i = 0; i < lines.length;) {
    const opening = lines[i].match(/^\s*```\s*([^\s`]*)\s*(.*)$/);
    if (!opening) { textBuffer.push(lines[i++]); continue; }
    flushText();
    const start = i, language = (opening[1] || '').toLowerCase();
    const body = []; i++;
    let closed = false;
    while (i < lines.length) {
      if (/^\s*```\s*$/.test(lines[i])) { closed = true; i++; break; }
      body.push(lines[i++]);
    }
    const code = body.join('\n');
    const isHtmlApplication = ['html', 'htm', 'xhtml'].includes(language)
      && /<(?:html|body|main|section|article|div)\b/i.test(code)
      && /<(?:script|style)\b/i.test(code);
    if (closed && isHtmlApplication) {
      out.push(`\`\`\`minihtml\n${code}\n\`\`\``);
    } else {
      out.push(lines.slice(start, i).join('\n'));
    }
  }
  flushText();
  return out.join('\n');
}

// ------------------------------------------------------------------ blocks
const isTableSep = l => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(l) && (l.includes('|') || /-{3,}/.test(l));
const splitRow = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));

export function renderMarkdown(raw, { widgets = true } = {}) {
  const source = widgets ? normalizeAssistantSource(raw) : String(raw ?? '');
  const lines = source.replace(/\r/g, '').split('\n');
  const out = []; let para = []; let i = 0;
  const flush = () => { if (para.length) { out.push(`<p>${para.map(l => inline(l)).join('<br>')}</p>`); para = []; } };

  while (i < lines.length) {
    const line = lines[i];
    let m;

    // ``` fences
    if ((m = line.match(/^\s*```\s*([^\s`]*)\s*(.*)$/))) {
      flush();
      const fenceStart = i;
      const lang = (m[1] || '').toLowerCase(), subArg = (m[2] || '').trim(); const body = []; i++;
      let closed = false;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(lines[i++]);
      if (i < lines.length && /^\s*```\s*$/.test(lines[i])) { closed = true; i++; }
      const text = body.join('\n');
      const miniHtml = lang === 'minihtml' || lang === 'janela-html';
      if (widgets && !closed && /^(i|im|ima|imag|image|imagem|imagen|imagens|img)$/.test(lang)) {
        // bloco ```img ainda chegando (streaming): fica invisível, nem "search:" nem "qtd:" aparecem
      } else if (widgets && WIDGET_TYPES.has(lang) && !miniHtml && !closed) {
        // Widgets em streaming aguardam o fechamento, sem vazar a sintaxe para a conversa.
      } else if (widgets && miniHtml && !closed) {
        // Enquanto o Gemini ainda transmite o HTML, mantém um editor de altura fixa.
        // O widget real só nasce quando o delimitador de fechamento chega.
        out.push(`<div class="minihtml-stream-code" data-minihtml-stream="true" data-stream-key="${fenceStart}"><div class="w-html-code-label"><span class="w-html-live-dot"></span> Kiro está montando o HTML…</div><pre class="w-html-code"><code>${escapeHtml(text)}</code></pre></div>`);
      } else if (widgets && WIDGET_TYPES.has(lang) && closed) {
        out.push(`<div class="widget" data-w="${lang}" data-sub="${escapeHtml(subArg)}" data-arg="${encodeURIComponent(text || subArg)}"></div>`);
      } else {
        const label = lang || 'mono';
        out.push(`<div class="scriptbox"><div class="sb-head"><span class="sb-lang">${escapeHtml(label)}</span><button class="copy-btn circle-btn fx" type="button" data-copy="code" aria-label="Copiar código"><img src="./static/assets/images/copy.png" alt="" class="ic"></button></div><pre><code>${highlight(text, lang)}</code></pre></div>`);
      }
      continue;
    }

    // $$ bloco $$
    if (/^\s*\$\$/.test(line) || /^\s*\\\[/.test(line)) {
      const isBr = /^\s*\\\[/.test(line); const open = isBr ? '\\[' : '$$', close = isBr ? '\\]' : '$$';
      const first = line.trim().slice(2); let buf = [];
      if (first.includes(close) && first.trim().endsWith(close)) { buf = [first.slice(0, first.lastIndexOf(close))]; i++; }
      else { buf = [first]; i++; while (i < lines.length && !lines[i].includes(close)) buf.push(lines[i++]); if (i < lines.length) { buf.push(lines[i].slice(0, lines[i].indexOf(close))); i++; } }
      flush(); out.push(`<div class="math-block">${latexToMathML(buf.join('\n'), true)}</div>`); void open; continue;
    }

    if (/^\s*$/.test(line)) { flush(); i++; continue; }

    // título
    if ((m = line.match(/^(#{1,3})\s+(.+?)\s*#*\s*$/))) { flush(); out.push(`<div class="h h${m[1].length}">${inline(m[2], { heading: true })}</div>`); i++; continue; }

    // linha horizontal
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) { flush(); out.push('<hr>'); i++; continue; }

    // tabela
    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1]) && lines[i + 1].includes('-')) {
      flush();
      const head = splitRow(line), aligns = splitRow(lines[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : 'left');
      const rows = []; i += 2;
      while (i < lines.length && lines[i].includes('|') && !/^\s*$/.test(lines[i])) rows.push(splitRow(lines[i++]));
      const cell = (tag, c, k) => `<${tag} style="text-align:${aligns[k] || 'left'}">${inline(c)}</${tag}>`;
      out.push(`<div class="table-wrap"><table><thead><tr>${head.map((c, k) => cell('th', c, k)).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${head.map((_, k) => cell('td', r[k] ?? '', k)).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }

    // listas
    if (/^\s*([-*•])\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      flush(); const items = [];
      while (i < lines.length && (m = lines[i].match(/^(\s*)([-*•]|\d+[.)])\s+(.*)$/))) {
        items.push({ level: Math.min(2, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), ordered: /\d/.test(m[2]), num: parseInt(m[2], 10), text: m[3] }); i++;
      }
      out.push('<div class="list">' + items.map(it => `<div class="li lv${it.level}"><span class="bul">${it.ordered ? it.num + '.' : '•'}</span><span class="lt">${inline(it.text)}</span></div>`).join('') + '</div>');
      continue;
    }

    // citação
    if (/^\s*>\s?/.test(line)) {
      flush(); const q = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${q.map(l => inline(l)).join('<br>')}</blockquote>`); continue;
    }

    para.push(line); i++;
  }
  flush();
  return out.join('');
}

/** Versão em texto puro (para o botão copiar da mensagem inteira). */
export function toPlain(raw) {
  return String(raw)
    .replace(/<\/?(?:color|grad)[^>]*>/gi, '')
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, '$1')
    .replace(/___([^_\n]+)___/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/(^|[^\w])\*([^*\n]+)\*(?=$|[^\w])/g, '$1$2')
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,;:!?)]|$)/g, '$1$2')
    .replace(/^\s*```(?:img|imagem|imagens)\s*\n[\s\S]*?\n\s*```\s*$/gm, '') // blocos de imagem não vão para a área de transferência
    .replace(/^\s*```[a-zA-Z]*\s*$/gm, '')
    .trim();
}
