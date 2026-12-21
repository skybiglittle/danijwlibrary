(() => {
  const dlg = document.createElement('dialog');
  dlg.style.cssText = 'width:min(94vw,520px);border:0;border-radius:12px;padding:18px';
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
      const r = await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
      f.reset();
      link.hidden = true;
      dlg.close();
      await boot();
    } catch (x) {
      err.textContent = x.message; // el texto escrito se conserva
    }
    btn.disabled = false;
  });
})();
