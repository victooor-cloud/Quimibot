/** Anexos: informações do arquivo, miniaturas e HTML dos cartões (bandeja e mensagens). */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const MAX_ATTACHMENTS = 10;
let seq = 0;

export function fileInfo(file) {
  const dot = file.name.lastIndexOf('.');
  const ext = dot > 0 ? file.name.slice(dot + 1).toLowerCase().slice(0, 6) : '';
  const kind = file.type.startsWith('image/') ? 'image' : 'file';
  return { id: 'a' + Date.now().toString(36) + (seq++), kind, name: file.name, ext, size: file.size, file };
}
export function fmtSize(n) { return n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1048576).toFixed(1).replace('.', ',')} MB`; }

/** Miniatura leve (dataURL jpeg) para exibir e guardar no histórico. */
export function makeThumb(file, max = 360) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', .72));
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

/** Versão guardável (sem o File), preservando a referência temporária já enviada ao Gemini. */
export const toStored = a => ({
  kind: a.kind,
  name: a.name,
  ext: a.ext,
  size: a.size,
  thumb: a.thumb || null,
  ...(a.geminiFile ? { geminiFile: { ...a.geminiFile } } : {})
});

/** Nome com a extensão sempre visível (só o começo do nome é cortado com "…"). */
const nameHtml = a => {
  const dot = a.name.lastIndexOf('.');
  const base = dot > 0 ? a.name.slice(0, dot) : a.name, ext = dot > 0 ? a.name.slice(dot) : '';
  return `<span class="fn-base">${esc(base)}</span><span class="fn-ext">${esc(ext)}</span>`;
};
const badge = a => `<span class="ext">${esc((a.ext || 'arq').toUpperCase())}</span>`;

/** Item da bandeja acima da barra de digitação. */
export function trayItem(a) {
  const x = `<button class="t-x" type="button" data-remove="${a.id}" aria-label="Remover"><img src="./static/assets/images/x.png" alt=""></button>`;
  return a.kind === 'image' && a.thumb
    ? `<div class="t-item img" data-id="${a.id}"><img src="${a.thumb}" alt="${esc(a.name)}">${x}</div>`
    : `<div class="t-item file" data-id="${a.id}">${badge(a)}<span class="fname" title="${esc(a.name)}">${nameHtml(a)}</span>${x}</div>`;
}

/** Anexos exibidos acima da mensagem enviada. */
export function sentAttachments(list) {
  if (!list || !list.length) return '';
  return `<div class="atts">${list.map(a => a.kind === 'image' && a.thumb
    ? `<img class="att-img" src="${a.thumb}" alt="${esc(a.name)}">`
    : `<div class="att-file">${badge(a)}<span class="att-meta"><b>${nameHtml(a)}</b><small>${esc((a.ext || 'arquivo').toUpperCase())} · ${fmtSize(a.size || 0)}</small></span></div>`).join('')}</div>`;
}
