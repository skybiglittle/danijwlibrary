// Copiar y compartir notas, resaltar la búsqueda, ordenar y enlazar las citas a jw.org.

/* ---- citas a jw.org ---- */
const jwUrl = (b, c, v1, v2) => {
  const code = (v) => String(b).padStart(2, '0') + String(c).padStart(3, '0') + String(v).padStart(3, '0');
  return 'https://www.jw.org/finder?wtlocale=S&pub=nwtsty&bible=' + code(v1 || 1) + (v2 > v1 ? '-' + code(v2) : '');
};
const refLink = (n) => n.b && n.c
  ? `<a class="jw" href="${jwUrl(n.b, n.c, n.verse)}" target="_blank" rel="noopener" title="Abrir en jw.org">${esc(ref(n))}</a>`
  : esc(ref(n));

/* ---- ordenar ---- */
const ORDENES = [['nuevas', 'Más recientes'], ['antiguas', 'Más antiguas'], ['biblia', 'Orden de la Biblia']];
let orden = 'nuevas';
try { orden = localStorage.getItem('orden') || orden; } catch (x) {}
function ordenar(lista) {
  if (orden === 'antiguas') return [...lista].reverse(); // llegan de más reciente a más antigua
  if (orden === 'biblia') // las que no son de la Biblia, al final
    return [...lista].sort((a, b) => (a.b || 99) - (b.b || 99) || (a.c || 0) - (b.c || 0) || (a.verse || 0) - (b.verse || 0));
  return lista;
}

/* ---- resaltar la búsqueda ---- */
// texto normalizado y, para cada carácter, dónde empieza y acaba en el original
function indice(texto) {
  let limpio = '', pos = 0;
  const ini = [], fin = [];
  for (const ch of texto) {
    const k = norm(ch);
    for (let i = 0; i < k.length; i++) { ini.push(pos); fin.push(pos + ch.length); }
    if (!k && fin.length) fin[fin.length - 1] = pos + ch.length;
    limpio += k;
    pos += ch.length;
  }
  return { limpio, ini, fin };
}
// en la tarjeta pequeña, empieza el resumen cerca de la palabra buscada
function recorte(texto) {
  if (!busca) return texto;
  const x = indice(texto), i = x.limpio.indexOf(norm(busca));
  return i > 120 ? '…' + texto.slice(x.ini[i - 60]) : texto;
}
function resaltar(caja) {
  const s = norm(busca);
  if (!s.trim()) return;
  const zonas = '.note h3, .note blockquote, .note .body, .note .pv' + (buscaTags ? ', .note .tag' : '');
  caja.querySelectorAll(zonas).forEach((zona) => {
    const w = document.createTreeWalker(zona, NodeFilter.SHOW_TEXT), nodos = [];
    while (w.nextNode()) nodos.push(w.currentNode);
    nodos.forEach((nodo) => {
      const t = nodo.nodeValue, x = indice(t), trozos = [];
      for (let i = x.limpio.indexOf(s); i >= 0; i = x.limpio.indexOf(s, i + s.length)) trozos.push([x.ini[i], x.fin[i + s.length - 1]]);
      // de atrás hacia delante para que las posiciones sigan valiendo
      trozos.reverse().forEach(([a, b]) => {
        const r = document.createRange(), m = document.createElement('mark');
        m.className = 'hit';
        r.setStart(nodo, a);
        r.setEnd(nodo, b);
        r.surroundContents(m);
      });
    });
  });
}

/* ---- copiar y compartir ---- */
const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  copiar: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
  ok: svg('<path d="M5 13l4 4L19 7"/>'),
  compartir: svg('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6"/>'),
  chat: svg('<path d="M21 12a9 9 0 0 1-13.2 7.9L3 21l1.1-4.8A9 9 0 1 1 21 12z"/><path d="M8.5 10.5h7M8.5 14h4.5"/>'),
};
const boton = (accion, id, nombre, icono) => `<button type="button" class="ico ${accion}" data-${accion}="${id}" title="${nombre}" aria-label="${nombre}">${icono}</button>`;
const acciones = (n) => `<div class="share">${boton('copiar', n.id, 'Copiar', ICO.copiar)}${navigator.share ? boton('compartir', n.id, 'Compartir', ICO.compartir) : ''}${boton('wa', n.id, 'Enviar por WhatsApp', ICO.chat)}</div>`;

function textoNota(n, wa) {
  const cuerpo = String(n.content || '').split('\n').map((l) => l.trim().replace(/^#{1,4}\s+/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const titulo = n.title ? (n.id < 0 ? n.title : `«${n.title}…»`) : '';
  return [wa ? `*${ref(n)}*` : ref(n), titulo, cuerpo].filter(Boolean).join('\n\n');
}

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copiar],[data-compartir],[data-wa]');
  if (!b) return;
  const id = b.dataset.copiar || b.dataset.compartir || b.dataset.wa;
  const n = D.notes.find((x) => String(x.id) === id);
  if (!n) return;
  if (b.dataset.wa) {
    window.open('https://wa.me/?text=' + encodeURIComponent(textoNota(n, true)), '_blank', 'noopener');
  } else if (b.dataset.compartir) {
    try { await navigator.share({ text: textoNota(n) }); }
    catch (x) { if (x.name !== 'AbortError') alert('No se pudo compartir. Prueba con el botón de copiar.'); }
  } else {
    try {
      await navigator.clipboard.writeText(textoNota(n));
      b.innerHTML = ICO.ok;
      b.title = 'Copiado';
      b.setAttribute('aria-label', 'Copiado');
      setTimeout(() => { b.innerHTML = ICO.copiar; b.title = 'Copiar'; b.setAttribute('aria-label', 'Copiar'); }, 1500);
    } catch (x) { alert('No se pudo copiar la nota.'); }
  }
});

/* ---- mostrar u ocultar los botones (ocultos salvo que se marque) ---- */
let verBotones = false;
try { verBotones = localStorage.getItem('botones') === 'si'; } catch (x) {}
const pintarBotones = () => document.documentElement.classList.toggle('sinshare', !verBotones);
pintarBotones();
document.addEventListener('change', (e) => {
  if (e.target.id !== 'bshare') return;
  verBotones = e.target.checked;
  try { localStorage.setItem('botones', verBotones ? 'si' : 'no'); } catch (x) {}
  pintarBotones();
});

/* ---- tamaño de letra ---- */
let letra = 100;
try { letra = +localStorage.getItem('letra') || 100; } catch (x) {}
function ponerLetra(v) {
  letra = Math.min(160, Math.max(90, v));
  document.documentElement.style.setProperty('--fs', letra / 100);
  try { localStorage.setItem('letra', letra); } catch (x) {}
}
ponerLetra(letra);

/* ---- relacionadas (mismo capítulo) ---- */
let verRel = false;
try { verRel = localStorage.getItem('relacionadas') === 'si'; } catch (x) {}
function relacionadas(n) {
  const notas = D.notes.filter((x) => x.id !== n.id && x.b === n.b && x.c === n.c);
  const marcas = D.marks.filter((m) => m.b === n.b && m.c === n.c);
  const caja = document.createElement('section');
  caja.className = 'rel';
  const filas = notas.map((x) => `<details><summary>${esc(ref(x))}${x.title ? ' · ' + esc(x.title) : ''}</summary><p>${esc(textoNota(x))}</p></details>`).join('');
  const subr = marcas.map((m) => `<a class="chip" href="${jwUrl(m.b, m.c, m.v1, m.v2)}" target="_blank" rel="noopener" style="border-color:${(COL[m.col] || ['', '#999'])[1]}">${m.c}${m.v1 ? ':' + m.v1 + (m.v2 > m.v1 ? '-' + m.v2 : '') : ''}</a>`).join('');
  caja.innerHTML = '<h4>Relacionadas en este capítulo</h4>'
    + (filas ? '<h5>Notas</h5>' + filas : '')
    + (subr ? '<h5>Subrayados</h5><div class="relm">' + subr + '</div>' : '')
    + (filas || subr ? '' : '<p>No hay más notas ni subrayados de este capítulo.</p>');
  return caja;
}
function decorar(caja) {
  if (nview !== 'una') salirLectura();
  if (!verRel) return;
  caja.querySelectorAll('.note.open, .note.solo').forEach((card) => {
    const id = card.querySelector('[data-copiar]')?.dataset.copiar;
    const n = D.notes.find((x) => String(x.id) === id);
    if (n && n.b && n.c) card.querySelector('.foot').after(relacionadas(n));
  });
}

/* ---- modo lectura ---- */
const salir = document.createElement('button');
salir.type = 'button';
salir.id = 'salir';
salir.textContent = 'Salir de lectura';
document.addEventListener('DOMContentLoaded', () => document.body.append(salir));
function salirLectura() { document.documentElement.classList.remove('lectura'); }
salir.onclick = salirLectura;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') salirLectura(); });

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-letra]');
  if (t) ponerLetra(letra + +t.dataset.letra);
  if (e.target.closest('#blectura')) {
    if (nview !== 'una') document.querySelector('.vsw button:last-child').click();
    document.documentElement.classList.add('lectura');
  }
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'brel') return;
  verRel = e.target.checked;
  try { localStorage.setItem('relacionadas', verRel ? 'si' : 'no'); } catch (x) {}
  lista();
});
