/**
 * QuimiBot Images · bloco ```img
 *
 *   ```img
 *   search: Tubo de ensaio com líquido verde
 *   qtd: 4
 *   ```
 *
 * - O texto do bloco (search/qtd) nunca aparece para o usuário.
 * - Enquanto nenhuma imagem carregou, o bloco ocupa 0 px: o texto fica exatamente onde está.
 * - A cada imagem que chega, a altura da fileira cresce até a imagem MAIS ALTA já carregada
 *   (animada), empurrando tudo o que vem abaixo.
 *
 * 100% front end (funciona em GitHub Pages sem proxy CORS): consulta diretamente
 * os servidores de thumbnail dinâmico do Bing (tse1..tse4.mm.bing.net/th), sorteando
 * sem reposição modificadores distintos para cada slot e bloqueando imagens idênticas.
 */
const CSS = `
.rich > .widget:has(> .qb-imgs) { margin-top: 0 !important; }
.rich > .widget.has:has(> .qb-imgs) { margin-top: 10px !important; transition: margin-top .6s cubic-bezier(.2, .9, .25, 1); }
.qb-imgs { height: 0; overflow: hidden; transition: height .6s cubic-bezier(.2, .9, .25, 1); }
.qb-img-row { display: grid; gap: 8px; align-items: start; }
.qb-slot { min-width: 0; }
.qb-slot img { display: block; width: 100%; object-fit: cover; border-radius: 16px; border: 1px solid rgba(255, 255, 255, .11); background: #111; box-shadow: 0 8px 26px rgba(0, 0, 0, .4); opacity: 0; transform: translateY(8px) scale(.97); transition: opacity .55s ease, transform .55s cubic-bezier(.2, .9, .25, 1); }
.qb-slot img.in { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) { .qb-imgs, .rich > .widget.has, .qb-slot img { transition: none; } }`;

if (typeof document !== 'undefined' && !document.getElementById('qb-img-css')) {
  const st = document.createElement('style');
  st.id = 'qb-img-css';
  st.textContent = CSS;
  document.head.appendChild(st);
}

const MAX_H = 240, MAX_H_SINGLE = 300, GAP = 8, LOAD_TIMEOUT = 9000;

// ------------------------------------------------------------------ bloco
export function parseImgBlock(arg) {
  const text = String(arg || '');
  const term = (text.match(/(?:search|busca|pesquisa)\s*:\s*(.+)/i)?.[1] || (/:/.test(text) ? '' : text.split('\n')[0]))
    .trim()
    .slice(0, 160);
  const q = text.match(/(?:qtd|quantidade)\s*:\s*(\d+)/i);
  const qtd = q ? Math.min(4, Math.max(1, parseInt(q[1], 10))) : 1;
  return { term, qtd };
}

// ------------------------------------------------------------------ busca direta tse.mm.bing.net
const QUERY_CONSTANTS = ["", "pinterest", "reddit", "stock images", "social", "on x", "ai"];

// Embaralha todo o baralho sem reposição (Fisher-Yates)
function shuffleDeck(pool) {
  const deck = [...pool];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function buildBingThumbUrl(query, idx = 0) {
  const shard = (idx % 4) + 1; // tse1 .. tse4
  const w = idx === 0 ? 720 : 600;
  return `https://tse${shard}.mm.bing.net/th?q=${encodeURIComponent(query)}&w=${w}&h=480&c=7&rs=1&p=0&dpr=2&pid=1.7`;
}

// Gera todas as 7 variações únicas embaralhadas (cada slot usa uma, e o restante fica na fila de reserva)
function getShuffledDeckItems(term) {
  const deck = shuffleDeck(QUERY_CONSTANTS);
  return deck.map((suffix, i) => {
    const query = suffix ? `${term} ${suffix}` : term;
    return {
      url: buildBingThumbUrl(query, i)
    };
  });
}

// ------------------------------------------------------------------ widget
export function renderImages(arg) {
  const { term, qtd } = parseImgBlock(arg);
  const wrap = document.createElement('div');
  wrap.className = 'qb-imgs';
  wrap.setAttribute('role', 'group');
  if (!term) return wrap;

  wrap.setAttribute('aria-label', `Imagens: ${term}`);
  const row = document.createElement('div');
  row.className = 'qb-img-row';
  row.style.gridTemplateColumns = `repeat(${qtd}, minmax(0, 1fr))`;
  wrap.appendChild(row);

  const slots = Array.from({ length: qtd }, () => {
    const el = document.createElement('div');
    el.className = 'qb-slot';
    row.appendChild(el);
    return { el, img: null };
  });
  let cols = qtd;

  // A fileira cresce suavemente até a imagem mais alta já carregada
  const layout = () => {
    const W = row.clientWidth;
    if (!W) return;
    const colW = (W - GAP * (cols - 1)) / cols;
    const cap = cols === 1 ? MAX_H_SINGLE : MAX_H;
    let tallest = 0;

    for (const s of slots) {
      if (!s.img) continue;
      const h = Math.round(Math.min(cap, s.img.naturalHeight * colW / s.img.naturalWidth));
      s.img.style.height = h + 'px';
      tallest = Math.max(tallest, h);
    }

    if (tallest > 0) {
      wrap.style.height = tallest + 'px';
      wrap.classList.add('on');
      wrap.closest('.widget')?.classList.add('has');
    }
  };

  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(layout).observe(row);

  const queue = [];
  const usedUrls = new Set();
  const seenShapes = new Set(); // Impede exibir duas imagens com dimensões idênticas (mesma foto vinda de constantes diferentes)

  function loadSlot(slot, initialItem) {
    return new Promise(resolve => {
      let currentItem = initialItem;

      const tryNext = () => {
        if (!currentItem) {
          currentItem = queue.shift();
          if (!currentItem) return resolve(false);
        }

        const url = currentItem.url;
        currentItem = null; // Consome este item; se falhar ou duplicar, puxa da fila na próxima tentativa

        if (!url || usedUrls.has(url)) return tryNext();

        const im = new Image();
        im.referrerPolicy = 'no-referrer';
        im.decoding = 'async';
        im.alt = term;
        let settled = false;

        function fail() {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          im.onload = im.onerror = null;
          tryNext();
        }

        const timer = setTimeout(fail, LOAD_TIMEOUT);
        im.onerror = fail;
        im.onload = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);

          // Ignora ícones minúsculos
          if (im.naturalWidth < 48 || im.naturalHeight < 48) {
            tryNext();
            return;
          }

          // Trava anti-duplicata: se o Bing devolveu a mesma imagem para duas constantes diferentes, descarta e tenta outra
          const shapeKey = `${im.naturalWidth}x${im.naturalHeight}`;
          if (seenShapes.has(shapeKey)) {
            usedUrls.add(url);
            tryNext();
            return;
          }

          usedUrls.add(url);
          seenShapes.add(shapeKey);
          slot.img = im;
          slot.el.appendChild(im);
          layout();
          requestAnimationFrame(() => requestAnimationFrame(() => im.classList.add('in')));
          resolve(true);
        };

        im.src = url;
      };

      tryNext();
    });
  }

  async function run() {
    // Cria o baralho completo com as 7 constantes únicas sorteadas sem reposição
    const deckItems = getShuffledDeckItems(term);
    // Os primeiros `qtd` itens vão direto para os slots; os que sobraram (até 6 reservas) ficam na fila
    queue.push(...deckItems.slice(qtd));

    await Promise.all(slots.map((s, i) => loadSlot(s, deckItems[i])));

    const ok = slots.filter(s => s.img).length;
    if (!ok) {
      wrap.remove();
      return;
    }
    slots.filter(s => !s.img).forEach(s => s.el.remove());
    cols = ok;
    row.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    layout();
  }

  run();
  return wrap;
}

