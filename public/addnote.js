(() => {
  const dlg = document.createElement('dialog');
  dlg.className = 'nota';
  const css = document.createElement('style');
  css.textContent = `
    dialog.nota{width:min(94vw,520px);max-height:90vh;overflow:auto;padding:22px;border:1px solid var(--line);border-radius:18px;background:var(--card);color:var(--ink)}
    .nota :is(input,select,textarea){width:100%;min-width:0;padding:10px 14px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink);font:inherit}
    .nota textarea{resize:vertical}
    .nota .btn{margin:0}
    .nota a:not(.btn,.ghost){color:var(--accent)}
    .nota :is(a.btn,a.ghost){text-align:center;text-decoration:none}
    .nota h3{margin:0}
    .nota #cbot:not([hidden]){display:grid;gap:8px}
    .nota #cbot[hidden]{display:none!important}
    .nota p{margin:0}
    .nota #nerr{color:#B3261E}
    .nota #nerr:empty,.nota #npend:empty{display:none}
  `;
  document.head.append(css);
  dlg.innerHTML = `<form method="dialog" id="nf" style="display:grid;gap:10px">
    <h3 style="margin:0">Nueva nota</h3>
    <select name="book"><option value="">Sin versículo</option>${BOOKS.map((b, i) => `<option value="${i + 1}">${b}</option>`).join('')}</select>
    <div style="display:flex;gap:8px"><input name="chapter" inputmode="numeric" placeholder="Capítulo" style="width:50%"><input name="verse" inputmode="numeric" placeholder="Versículo" style="width:50%"></div>
    <a id="nopen" target="_blank" rel="noopener" hidden>Abrir en JW Library</a>
    <input name="title" placeholder="Título">
    <textarea name="content" rows="7" placeholder="Tu nota"></textarea>
    <input name="tags" placeholder="Etiquetas, separadas por comas">
    <p id="nerr" role="alert"></p>
    <div id="npend"></div>
    <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="ghost" id="ncancel">Cancelar</button><button class="btn" id="nsave">Guardar nota</button></div>
  </form>`;
  document.body.append(dlg);
  const f = dlg.querySelector('form'), link = dlg.querySelector('#nopen'), err = dlg.querySelector('#nerr');
  const open = document.createElement('button');
  open.className = 'ghost';
  open.textContent = 'Añadir nota';
  document.querySelector('.acts').prepend(open);
  // notas creadas en la web que aún no vienen en ninguna copia importada (id negativo)
  const pend = dlg.querySelector('#npend');
  const list = () => {
    const web = (D.notes || []).filter((n) => n.id < 0);
    pend.innerHTML = web.length ? '<p>Pendientes de restaurar:</p>' + web.map((n) => `<div>${esc(n.title || n.content.slice(0, 40))} <button type="button" class="ghost" data-id="${-n.id}">Borrar</button></div>`).join('') : '';
  };
  pend.onclick = async (e) => {
    const id = e.target.dataset.id;
    if (!id || !confirm('¿Borrar esta nota?')) return;
    const r = await fetch('/api/notes/' + id, { method: 'DELETE' });
    if (!r.ok) { err.textContent = 'No se pudo borrar.'; return; }
    await boot();
    list();
  };
  const heading = dlg.querySelector('h3'), save = dlg.querySelector('#nsave');
  let editing = null; // id de la nota web que se está editando
  const mode = (id) => {
    editing = id;
    heading.textContent = id ? 'Editar nota' : 'Nueva nota';
    save.textContent = id ? 'Guardar cambios' : 'Guardar nota';
    pend.hidden = !!id;
    err.textContent = '';
  };
  const clear = () => { f.reset(); link.hidden = true; mode(null); };
  window.editNote = (n) => {
    clear();
    mode(-n.id);
    f.book.value = n.b || '';
    f.chapter.value = n.c || '';
    f.verse.value = n.verse || '';
    f.title.value = n.title || '';
    f.content.value = n.content || '';
    f.tags.value = n.tags.map((t) => t.name).join(', ');
    f.dispatchEvent(new Event('input'));
    dlg.showModal();
  };
  dlg.addEventListener('close', () => { if (editing) clear(); });
  open.onclick = () => { list(); dlg.showModal(); };
  dlg.querySelector('#ncancel').onclick = () => dlg.close();
  f.addEventListener('input', () => {
    const b = +f.book.value, c = +f.chapter.value, v = +f.verse.value;
    link.hidden = !(b && c);
    const code = String(b).padStart(2, '0') + String(c).padStart(3, '0') + String(v || 1).padStart(3, '0');
    link.href = `https://www.jw.org/finder?wtlocale=S&pub=nwtsty&bible=${code}`;
  });
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = dlg.querySelector('#nsave');
    btn.disabled = true;
    err.textContent = '';
    try {
      const r = await fetch(editing ? '/api/notes/' + editing : '/api/notes', { method: editing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
      clear();
      dlg.close();
      await boot();
    } catch (x) {
      err.textContent = x.message; // el texto escrito se conserva
    }
    btn.disabled = false;
  });
})();
