/**
 * Entrega de mensagem estilo diálogo de RPG: cada letra surge em fade, rápido,
 * com uma micro pausa em vírgulas, ponto e vírgula e pontos finais — como se Kiro estivesse falando.
 * Blocos visuais (fórmulas, tabelas, gráficos) surgem inteiros, na hora certa.
 */
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = t => (seg ? [...seg.segment(t)].map(s => s.segment) : [...t]);
const ATOMIC = '.widget, .math-block, .math-disp, .math-inl, hr';

export function prepareReveal(root) {
  const units = [];
  const walk = (node, code) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const text = child.nodeValue; if (!text) continue;
        const frag = document.createDocumentFragment();
        for (const g of graphemes(text)) {
          const s = document.createElement('span'); s.className = 'rv'; s.textContent = g; frag.appendChild(s);
          units.push({ el: s, ch: g, code });
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1) {
        if (child.matches(ATOMIC) || child.tagName === 'IMG') { child.classList.add('rv-a'); units.push({ el: child, atomic: true, big: child.classList.contains('widget') }); }
        else if (child.classList.contains('table-wrap')) {
          child.classList.add('rv-a'); units.push({ el: child, atomic: true });
          child.querySelectorAll('tr').forEach(tr => { tr.classList.add('rv-a'); units.push({ el: tr, atomic: true }); });
        }
        else if (child.classList.contains('scriptbox') || child.tagName === 'BLOCKQUOTE') {
          child.classList.add('rv-a'); units.push({ el: child, atomic: true }); walk(child, code);
        }
        else if (child.classList.contains('copy-btn') || child.classList.contains('actions')) continue;
        else walk(child, code || child.tagName === 'PRE');
      }
    }
  };
  walk(root, false);
  return units;
}

/** Revela as unidades. onTick(el) a cada lote; resolve ao terminar. Retorna { done, skip }. */
export function playReveal(units, { onTick } = {}) {
  const chars = units.filter(u => !u.atomic).length;
  const base = Math.max(2.5, Math.min(11, 6500 / Math.max(chars, 1)));
  let idx = 0, nextAt = performance.now(), raf = 0, finished = false, resolveFn;
  const done = new Promise(r => { resolveFn = r; });

  const delayFor = (u, k) => {
    if (u.atomic) return u.big ? 320 : 150;
    const speed = u.code ? base * 0.3 : base; const c = u.ch; const nxt = units[k + 1];
    const endsWord = !nxt || nxt.atomic || /^\s$/.test(nxt.ch || ' ');
    if (c === ',' && endsWord) return speed + 55;
    if ((c === ';' || c === ':') && endsWord) return speed + 110;
    if (/[.!?…]/.test(c) && endsWord) return speed + 140;
    return speed;
  };
  const finish = () => { if (finished) return; finished = true; cancelAnimationFrame(raf); for (; idx < units.length; idx++) units[idx].el.classList.add('on'); onTick?.(units[units.length - 1]?.el); resolveFn(); };
  const frame = now => {
    let last = null;
    while (idx < units.length && now >= nextAt) {
      const u = units[idx]; u.el.classList.add('on'); last = u.el; nextAt += delayFor(u, idx); idx++;
      if (nextAt < now - 200) nextAt = now; // não acumula atraso se a aba ficou em segundo plano
    }
    if (last) onTick?.(last);
    if (idx >= units.length) { finished = true; resolveFn(); return; }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { done, skip: finish };
}
