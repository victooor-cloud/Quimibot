/** Brilho clássico ao tocar nos botões (.fx): mancha de luz que nasce no toque + pulso de glow. */
export function initFx() {
  const burst = (el, x, y) => {
    const r = el.getBoundingClientRect(), size = Math.max(r.width, r.height) * 1.7;
    const d = document.createElement('span');
    d.className = 'glow-dot';
    d.style.cssText = `left:${x - r.left}px;top:${y - r.top}px;width:${size}px;height:${size}px`;
    el.appendChild(d);
    d.addEventListener('animationend', () => d.remove());
    el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse');
  };
  document.addEventListener('pointerdown', e => { const b = e.target.closest('.fx'); if (b) burst(b, e.clientX, e.clientY); }, { passive: true });
  document.addEventListener('click', e => { // teclado / leitor de tela
    if (e.detail !== 0) return; const b = e.target.closest('.fx'); if (!b) return;
    const r = b.getBoundingClientRect(); burst(b, r.left + r.width / 2, r.top + r.height / 2);
  });
}
