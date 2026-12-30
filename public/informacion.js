// Información: el TXT de los vídeos, editable, con colores y ajuste de letra.
(function () {
  const sec = document.querySelector('#info');
  const q = (s) => sec.querySelector(s);
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
  const COLORS = [['Amarillo', '#FFE066'], ['Verde', '#B5E48C'], ['Azul', '#A9D6F5'], ['Rosa', '#F7B8D0'], ['Naranja', '#FFC38A']];
  const PER = 25;
  let paged = store('infoVista') !== 'mas', page = 0, pages = 1;
  let data, edits, cur = -1, shown = 60, range = null, undo = [], timer, pending = null, chain = Promise.resolve(), loading;
  let size = +store('infoSize') || 18, serif = store('infoSerif') !== 'no';

  sec.innerHTML = `<style>
    #info [hidden]{display:none!important}
    #info input[type=search]{width:100%;box-sizing:border-box;font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:999px;padding:10px 16px}
    #info .it{display:block;width:100%;text-align:left;font:inherit;color:var(--ink);background:none;border:0;border-bottom:1px solid var(--line);padding:12px 4px;cursor:pointer}
    #info .bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
    #info #inum{width:130px;font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 12px}
    #info button.b[aria-pressed="true"]{background:var(--accent);border-color:var(--accent);color:var(--on)}
    #info button.b:disabled{opacity:.4;cursor:default}
    #info .row{display:flex;gap:8px;align-items:center}
    #info .row .it{flex:1;min-width:0}
    #info button.b{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:10px;min-width:40px;min-height:40px;padding:4px 10px;cursor:pointer}
    #info .tb{display:flex;gap:6px;flex-wrap:wrap;align-items:center;position:sticky;top:env(safe-area-inset-top,0px);z-index:5;background:var(--bg);padding:8px 0}
    #info .col{width:34px;min-width:34px!important}
    #info article{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;max-width:72ch;margin:0 auto;padding:18px;background:var(--card);border:1px solid var(--line);border-radius:14px}
    #info .nums{display:flex;gap:6px;overflow-x:auto;padding:8px 0;margin:6px 0}
    #info .nums button{flex:0 0 auto}
    #info mark{color:#1B2B2A;border-radius:3px}
    ${COLORS.map((c, i) => `#info mark.c${i}{background:${c[1]}}`).join('')}
    @media (max-width:700px){
      #info .tb{position:fixed;top:auto;left:0;right:0;bottom:0;flex-wrap:nowrap;overflow-x:auto;border-top:1px solid var(--line);padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px))}
      #info .tb>*{flex:0 0 auto}
    }
  </style>
  <div class="hero"><h1>Información</h1><p id="ist" aria-live="polite">Cargando…</p></div>
  <div id="ilist">
    <input type="search" id="isearch" placeholder="Buscar en títulos y textos" aria-label="Buscar">
    <p><label><input type="checkbox" id="idel"> Ver borrados</label> <button class="b" id="iexp">Descargar mi TXT</button></p>
    <form id="igo" class="bar" novalidate><input type="number" id="inum" min="1" inputmode="numeric" placeholder="Número" aria-label="Número del discurso"><button class="b">Ir</button></form>
    <div class="bar"><button class="b" data-v="pag">Por páginas</button><button class="b" data-v="mas">Ver más</button></div>
    <p id="imsg" role="alert"></p>
    <nav class="nums" data-n="pag" aria-label="Páginas"></nav>
    <div id="iitems"></div><button class="b" id="imore">Ver más</button>
    <nav class="bar" id="ipager" aria-label="Páginas"><button class="b" data-p="-1">‹ Anterior</button><span id="ipag"></span><button class="b" data-p="1">Siguiente ›</button></nav>
    <nav class="nums" data-n="pag" aria-label="Páginas"></nav>
  </div>
  <div id="iread" hidden>
    <div class="tb" role="toolbar" aria-label="Edición">
      <button class="b" data-a="back">‹ Lista</button>
      <button class="b" data-a="small" aria-label="Letra más pequeña">A−</button>
      <button class="b" data-a="big" aria-label="Letra más grande">A+</button>
      <button class="b" data-a="font">Tipo</button>
      ${COLORS.map((c, i) => `<button class="b col" data-c="${i}" style="background:${c[1]}" aria-label="Subrayar en ${c[0]}"></button>`).join('')}
      <button class="b" data-a="unmark">Quitar color</button>
      <button class="b" data-a="cut">Borrar selección</button>
      <button class="b" data-a="undo">Deshacer</button>
      <button class="b" data-a="orig">Original</button>
      <button class="b" data-a="drop">Borrar texto entero</button>
      <button class="b" data-a="prev" aria-label="Texto anterior">‹</button>
      <button class="b" data-a="next" aria-label="Texto siguiente">›</button>
    </div>
    <nav class="nums" data-n="txt" aria-label="Textos"></nav>
    <h2 id="ititle"></h2>
    <article id="itext" contenteditable="true" spellcheck="false"></article>
    <nav class="nums" data-n="txt" aria-label="Textos"></nav>
  </div>`;

  const art = q('#itext');
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Solo se conserva texto y subrayados: nada más puede colarse al pegar o editar.
  function clean(node) {
    let out = '';
    node.childNodes.forEach((n) => {
      if (n.nodeType === 3) out += esc(n.data);
      else if (n.nodeName === 'BR') out += '\n';
      else {
        const inner = clean(n), c = /^c[0-4]$/.test(n.className) && n.nodeName === 'MARK' ? n.className : '';
        if (/^(DIV|P)$/.test(n.nodeName) && out && !out.endsWith('\n')) out += '\n';
        out += c && inner ? `<mark class="${c}">${inner}</mark>` : inner;
      }
    });
    return out;
  }
  const html = (i) => (edits.has(i) ? edits.get(i) : esc(data[i][1]));
  const plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const gone = (i) => edits.get(i) === null;
  const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function send(payload) {
    q('#ist').textContent = 'Guardando…';
    chain = chain.then(async () => {
      const r = await fetch('/api/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!r.ok) throw new Error();
      q('#ist').textContent = 'Guardado';
    }).catch(() => { q('#ist').textContent = 'No se ha guardado. Revisa la conexión y vuelve a cambiar algo antes de cerrar.'; });
  }
  function flush() {
    clearTimeout(timer);
    if (pending === null) return;
    const id = pending; pending = null;
    send({ id, body: edits.get(id) });
  }
  function changed() {
    edits.set(cur, clean(art)); pending = cur;
    q('#ist').textContent = 'Sin guardar…';
    clearTimeout(timer); timer = setTimeout(flush, 900);
  }
  const remember = () => { undo.push(art.innerHTML); if (undo.length > 40) undo.shift(); };

  function list() {
    const s = norm(q('#isearch').value.trim()), del = q('#idel').checked;
    const found = data.map((_, i) => i).filter((i) => gone(i) === del && (!s || norm(data[i][0] + ' ' + plain(html(i) || '')).includes(s)));
    pages = Math.max(1, Math.ceil(found.length / PER));
    page = Math.min(page, pages - 1);
    q('#iitems').innerHTML = (paged ? found.slice(page * PER, (page + 1) * PER) : found.slice(0, shown)).map((i) => `<div class="row"><button class="it" data-i="${i}">${i + 1}. ${esc(data[i][0])}</button>${del ? '' : `<button class="b" data-x="${i}" aria-label="Borrar este texto">🗑</button>`}</div>`).join('') || '<p class="empty">No hay textos aquí.</p>';
    q('#imore').hidden = paged || found.length <= shown;
    q('#ipager').hidden = !paged || pages < 2;
    q('#ipag').textContent = `Página ${page + 1} de ${pages}`;
    q('[data-p="-1"]').disabled = page === 0;
    q('[data-p="1"]').disabled = page === pages - 1;
    sec.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.v === 'pag') === paged));
    q('#inum').max = data.length;
    sec.querySelectorAll('[data-n="pag"]').forEach((n) => { n.hidden = !paged || pages < 2; });
    nums('pag', [...Array(pages).keys()], page);
    q('#ist').textContent = `${found.length} textos`;
  }
  // Fila deslizable con todos los números; el actual queda centrado.
  function nums(kind, ids, now) {
    const h = ids.map((i) => `<button class="b" data-j="${i}" aria-pressed="${i === now}">${i + 1}</button>`).join('');
    sec.querySelectorAll(`[data-n="${kind}"]`).forEach((n) => {
      n.innerHTML = h;
      const c = n.querySelector('[aria-pressed="true"]');
      if (c) n.scrollLeft += c.getBoundingClientRect().left - n.getBoundingClientRect().left - n.clientWidth / 2 + c.offsetWidth / 2;
    });
  }
  function look() {
    art.style.fontSize = size + 'px';
    art.style.fontFamily = serif ? 'Georgia, serif' : 'system-ui, sans-serif';
  }
  function open(i) {
    flush(); cur = i; undo = []; range = null;
    q('#ilist').hidden = true; q('#iread').hidden = false;
    q('#ititle').textContent = `${i + 1}. ${data[i][0]}`;
    art.innerHTML = html(i) || ''; look();
    nums('txt', data.map((_, n) => n).filter((n) => !gone(n)), i); window.scrollTo(0, 0);
  }
  function back() { flush(); cur = -1; q('#iread').hidden = true; q('#ilist').hidden = false; list(); }

  // Subraya (c = 0..4) o quita el color (c = null) solo en lo seleccionado.
  function paint(c) {
    const r = range.cloneRange(), nodes = [], w = document.createTreeWalker(art, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (r.intersectsNode(w.currentNode)) nodes.push(w.currentNode);
    const parts = nodes.map((n) => [n, n === r.startContainer ? r.startOffset : 0, n === r.endContainer ? r.endOffset : n.length]);
    for (let [n, a, b] of parts) {
      if (a >= b) continue;
      if (b < n.length) n.splitText(b);
      if (a) n = n.splitText(a);
      const m = n.parentNode.closest('mark');
      if (m) { // separa el subrayado anterior alrededor del trozo
        const before = document.createRange(), after = document.createRange();
        before.setStart(m, 0); before.setEndBefore(n);
        after.setStartAfter(n); after.setEnd(m, m.childNodes.length);
        const x = m.cloneNode(), y = m.cloneNode();
        x.append(before.extractContents()); y.append(after.extractContents());
        if (x.textContent) m.before(x);
        if (y.textContent) m.after(y);
        m.replaceWith(n);
      }
      if (c !== null) { const k = document.createElement('mark'); k.className = 'c' + c; n.replaceWith(k); k.append(n); }
    }
    getSelection().removeAllRanges(); range = null;
  }

  document.addEventListener('selectionchange', () => {
    const s = getSelection();
    if (s.rangeCount && art.contains(s.anchorNode) && art.contains(s.focusNode)) range = s.isCollapsed ? null : s.getRangeAt(0).cloneRange();
  });
  q('.tb').addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') e.preventDefault(); });
  q('.tb').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a, c = b.dataset.c;
    if (c !== undefined || a === 'unmark' || a === 'cut') {
      if (!range) { q('#ist').textContent = 'Primero selecciona un trozo del texto.'; return; }
      remember();
      if (a === 'cut') { range.deleteContents(); range = null; } else paint(c === undefined ? null : +c);
      changed();
    } else if (a === 'small' || a === 'big') {
      size = Math.min(34, Math.max(13, size + (a === 'big' ? 2 : -2))); store('infoSize', size); look();
    } else if (a === 'font') { serif = !serif; store('infoSerif', serif ? 'si' : 'no'); look(); }
    else if (a === 'undo' && undo.length) { art.innerHTML = undo.pop(); range = null; changed(); }
    else if (a === 'orig' && confirm('¿Recuperar el texto original? Se pierden tus cambios y colores en este texto.')) {
      clearTimeout(timer); pending = null; edits.delete(cur); send({ id: cur, reset: true }); open(cur);
    } else if (a === 'drop' && confirm('¿Borrar este texto? Podrás recuperarlo desde «Ver borrados».')) {
      clearTimeout(timer); pending = null; edits.set(cur, null); send({ id: cur, body: null }); back();
    } else if (a === 'back') back();
    else if (a === 'prev' || a === 'next') {
      const d = a === 'next' ? 1 : -1;
      for (let i = cur + d; i >= 0 && i < data.length; i += d) if (!gone(i)) { open(i); break; }
    }
  });
  art.addEventListener('beforeinput', (e) => {
    remember();
    const enter = e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak';
    if (enter) { e.preventDefault(); document.execCommand('insertText', false, '\n'); }
    if (e.inputType.startsWith('format')) e.preventDefault();
  });
  art.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
  art.addEventListener('drop', (e) => e.preventDefault());
  art.addEventListener('input', changed);
  q('#iitems').addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]');
    if (x) {
      const n = +x.dataset.x;
      if (confirm(`¿Borrar «${data[n][0]}»? Podrás recuperarlo desde «Ver borrados».`)) { flush(); edits.set(n, null); send({ id: n, body: null }); list(); }
      return;
    }
    const b = e.target.closest('.it'); if (!b) return;
    const i = +b.dataset.i;
    if (gone(i)) { if (!confirm('¿Recuperar este texto?')) return; edits.delete(i); send({ id: i, reset: true }); list(); }
    else open(i);
  });
  let st; q('#isearch').addEventListener('input', () => { clearTimeout(st); st = setTimeout(() => { shown = 60; page = 0; list(); }, 350); });
  q('#idel').addEventListener('change', () => { shown = 60; page = 0; list(); });
  q('#igo').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!data) return;
    const n = +q('#inum').value;
    const msg = !Number.isInteger(n) || n < 1 || n > data.length ? `Escribe un número del 1 al ${data.length}.`
      : gone(n - 1) ? `El ${n} está borrado. Recupéralo desde «Ver borrados».` : '';
    q('#imsg').textContent = msg;
    if (!msg) open(n - 1);
  });
  sec.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => {
    paged = b.dataset.v === 'pag'; store('infoVista', b.dataset.v); page = 0; shown = 60; if (data) list();
  }));
  q('#ipager').addEventListener('click', (e) => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    page += +b.dataset.p; list(); q('#ilist').scrollIntoView();
  });
  sec.addEventListener('click', (e) => {
    const b = e.target.closest('[data-j]'); if (!b) return;
    const kind = b.closest('[data-n]').dataset.n, i = +b.dataset.j;
    if (kind === 'txt') open(i);
    else { page = i; list(); q('#ilist').scrollIntoView(); }
  });
  q('#imore').addEventListener('click', () => { shown += 60; list(); });
  q('#iexp').addEventListener('click', () => {
    const txt = data.map((d, i) => (gone(i) ? '' : `===== ${d[0]} =====\n\n${plain(html(i))}\n\n\n`)).join('');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff', txt], { type: 'text/plain;charset=utf-8' }));
    a.download = 'videos-jw-mio.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('beforeunload', (e) => { if (pending !== null) { flush(); e.preventDefault(); e.returnValue = ''; } });

  window.infoInit = () => loading || (loading = (async () => {
    try {
      const [f, r] = await Promise.all([fetch('info.json.gz'), fetch('/api/info')]);
      if (!f.ok || !r.ok) throw new Error();
      data = await new Response(f.body.pipeThrough(new DecompressionStream('gzip'))).json();
      edits = new Map((await r.json()).map((x) => [x.id, x.body === null ? null : (() => { const t = document.createElement('template'); t.innerHTML = x.body; return clean(t.content); })()]));
      list();
    } catch (e) { loading = null; q('#ist').textContent = 'No se ha podido cargar. Vuelve a pulsar «Información».'; }
  })());
  if (sec.style.display === 'block') window.infoInit();
})();
