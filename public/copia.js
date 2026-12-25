(() => {
  const dlg = document.createElement('dialog');
  dlg.className = 'nota'; // los estilos están en addnote.js
  dlg.innerHTML = `<h3>Añadir mis notas a una copia</h3>
    <p>Haz la copia en JW Library justo antes y súbela aquí.</p>
    <input type="file" accept=".jwlibrary">
    <p role="status"></p>
    <div id="cbar"></div>
    <div id="cbot">
      <a class="btn" href="/api/backup" download>Descargar con mis notas</a>
    </div>
    <p style="text-align:right"><button type="button" class="ghost">Cerrar</button></p>`;
  document.body.append(dlg);
  const input = dlg.querySelector('input'), msg = dlg.querySelector('[role=status]'), bot = dlg.querySelector('#cbot');
  const info = () => {
    const m = D.meta || {};
    const n = (D.notes || []).filter((x) => x.id < 0).length;
    bot.hidden = !m.hasBackup || !n;
    msg.textContent = m.hasBackup ? `Copia subida: ${fmt(m.saved, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Notas por añadir: ${n}.` : '';
  };
  input.onchange = async () => {
    if (!input.files[0]) return;
    bot.hidden = true; // no descargar la copia anterior mientras sube la nueva
    input.disabled = true;
    msg.textContent = '';
    try {
      await importarCopia(input.files[0], dlg.querySelector('#cbar'));
      await boot();
      info();
    } catch (e) {
      msg.textContent = 'No se ha subido: ' + e.message;
    }
    input.disabled = false;
    input.value = '';
  };
  dlg.querySelector('button').onclick = () => dlg.close();
  const open = document.createElement('button');
  open.className = 'ghost';
  open.id = 'anadir';
  open.hidden = !(D.notes || []).some((x) => x.id < 0);
  open.textContent = 'Añadir mis notas a una copia';
  open.onclick = () => { info(); dlg.showModal(); };
  document.querySelector('.acts').prepend(open);
})();

// Las 3 últimas copias importadas, para recuperar una anterior.
(() => {
  const dlg = document.createElement('dialog');
  dlg.className = 'nota';
  document.body.append(dlg);
  const open = document.createElement('button');
  open.className = 'ghost';
  open.textContent = 'Copias anteriores';
  open.onclick = async () => {
    let filas = '<p>No se pudieron cargar las copias.</p>';
    try {
      const r = await fetch('/api/backups');
      if (r.ok) filas = (await r.json()).map((c) => `<p>${esc(c.name)}<br><small>Importada el ${fmt(c.uploaded, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</small><br><a href="/api/backup?original=1&id=${c.id}" download>Descargar</a></p>`).join('') || '<p>Todavía no hay copias.</p>';
    } catch (e) {}
    dlg.innerHTML = `<h3>Últimas copias</h3>${filas}<form method="dialog" style="text-align:right"><button class="ghost">Cerrar</button></form>`;
    dlg.showModal();
  };
  document.querySelector('.acts').append(open);
})();
