// Sube una copia mostrando una barra de progreso dentro de "caja".
// 0-40 % es la subida del archivo; 40-100 % es el trabajo del servidor.
const subirCopia = (file, caja, force) => new Promise((resolve, reject) => {
  const el = document.createElement('div');
  el.style.cssText = 'margin:14px 0;max-width:560px';
  el.innerHTML = '<progress max="100" value="0" aria-label="Progreso de la importación" style="width:100%;height:14px;accent-color:var(--accent)"></progress><div role="status" style="font-size:.9rem"></div>';
  caja.append(el);
  const bar = el.querySelector('progress'), txt = el.querySelector('div');
  const pid = Date.now().toString(36) + Math.random().toString(36).slice(2);
  let timer, fin = false;
  const pinta = (p, paso) => {
    p = Math.max(bar.value, Math.round(p)); // nunca retrocede
    bar.value = p;
    txt.textContent = p + ' % · ' + paso;
  };
  const consulta = async () => {
    try {
      const j = await (await fetch('/api/import/progress?id=' + pid, { cache: 'no-store' })).json();
      if (!fin && j.paso) pinta(j.pct, j.paso);
    } catch (e) {} // si falla una consulta, se reintenta
    if (!fin) timer = setTimeout(consulta, 500);
  };
  const acaba = () => { fin = true; clearTimeout(timer); el.remove(); };

  const x = new XMLHttpRequest(); // fetch no informa del avance de la subida
  x.open('POST', '/api/import?pid=' + pid + (force ? '&force=1' : ''));
  x.upload.onprogress = (e) => {
    if (e.lengthComputable) pinta(e.loaded / e.total * 40, 'Subiendo el archivo');
  };
  x.upload.onload = () => { pinta(40, 'Procesando la copia'); consulta(); };
  x.onload = () => {
    let j = {};
    try { j = JSON.parse(x.responseText); } catch (e) {}
    acaba();
    if (x.status >= 200 && x.status < 300) resolve(j);
    else reject(Object.assign(new Error(j.error || 'Error ' + x.status), j));
  };
  x.onerror = () => { acaba(); reject(new Error('Se ha perdido la conexión.')); };
  const fd = new FormData();
  fd.append('file', file);
  pinta(0, 'Subiendo el archivo');
  x.send(fd);
});

// Si la copia es más antigua que la guardada, pide confirmación.
window.importarCopia = async (file, caja) => {
  try {
    return await subirCopia(file, caja);
  } catch (e) {
    if (!e.older) throw e;
    const f = (d) => new Date(d).toLocaleString('es-ES', { dateStyle: 'long', timeStyle: 'short' });
    if (!confirm(`Esta copia (${f(e.nueva)}) es más antigua que la guardada (${f(e.guardada)}). Se quitará lo que no esté en ella. ¿Importarla de todos modos?`)) throw new Error('Importación cancelada.');
    return subirCopia(file, caja, true);
  }
};
