(() => {
  const dlg = document.createElement('dialog');
  dlg.style.cssText = 'width:min(94vw,480px);border:0;border-radius:12px;padding:18px';
  dlg.innerHTML = `<h3 style="margin-top:0">Añadir mis notas a una copia</h3>
    <p>Haz la copia en JW Library justo antes y súbela aquí.</p>
    <input type="file" accept=".jwlibrary">
    <p role="status"></p>
    <div id="cbot" style="display:grid;gap:8px">
      <a class="btn" href="/api/backup" download>Descargar con mis notas</a>
      <a class="ghost" href="/api/backup?original=1" download>Descargar sin notas (original)</a>
    </div>
    <p style="text-align:right"><button type="button" class="ghost">Cerrar</button></p>`;
  document.body.append(dlg);
  const input = dlg.querySelector('input'), msg = dlg.querySelector('[role=status]'), bot = dlg.querySelector('#cbot');
  const info = () => {
    const m = D.meta || {};
    const n = (D.notes || []).filter((x) => x.id < 0).length;
    bot.hidden = !m.hasBackup;
    msg.textContent = m.hasBackup ? `Copia subida: ${fmt(m.saved, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Notas por añadir: ${n}.` : '';
  };
  input.onchange = async () => {
    if (!input.files[0]) return;
    bot.hidden = true; // no descargar la copia anterior mientras sube la nueva
    input.disabled = true;
    msg.textContent = 'Subiendo…';
    try {
      const fd = new FormData();
      fd.append('file', input.files[0]);
      const r = await fetch('/api/import', { method: 'POST', body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Error ' + r.status);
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
  open.textContent = 'Añadir mis notas a una copia';
  open.onclick = () => { info(); dlg.showModal(); };
  document.querySelector('#dl').style.display = 'none'; // lo sustituye esta ventana
  document.querySelector('.acts').prepend(open);
})();
