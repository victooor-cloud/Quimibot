/** Textos de status em cinza ("Pensando", "Pesquisando na web"…) com brilho branco que percorre cada letra. */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function shimmerHtml(text) {
  return `<span class="shimmer" role="status" aria-label="${esc(text)}">${[...text].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : esc(ch)}</span>`).join('')}</span>`;
}
export function statusHtml(iconSrc, text) {
  return `<div class="status">${iconSrc ? `<img src="${iconSrc}" alt="" class="st-ic">` : ''}${shimmerHtml(text)}</div>`;
}
