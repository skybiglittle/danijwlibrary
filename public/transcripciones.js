// Transcripciones: saca el texto de un vídeo de jw.org a partir de su enlace de "Compartir".
(function () {
  const q = (s) => document.querySelector(s);
  const sec = q('#trans');
  sec.innerHTML = `<div class="hero"><h1>Transcripciones</h1><p>Pega el enlace de un vídeo de jw.org para leer su texto.</p></div>
    <div class="tr-f"><textarea id="turl" rows="4" placeholder="Pega uno o varios enlaces de vídeos (uno por línea), o el de una sección" aria-label="Enlaces de vídeos o de una sección"></textarea><button class="ghost" id="tgo" type="button">Sacar</button></div>
    <p id="test" aria-live="polite"></p>
    <div id="tlista"></div>
    <div id="tres" hidden>
      <h2 id="ttit"></h2>
      <p><a id="tenl" target="_blank" rel="noopener">Abrir el vídeo en jw.org</a> <button class="ghost" id="tcenl" type="button">Copiar enlace</button></p>
      <div class="tr-f"><input id="tbus" type="search" placeholder="Buscar en la transcripción" aria-label="Buscar en la transcripción">
        <label><input type="checkbox" id="tmin"> Con minutos</label>
        <button class="ghost" id="tcop" type="button">Copiar</button><button class="ghost" id="tbaj" type="button">Descargar TXT</button></div>
      <p id="tcu" aria-live="polite"></p><div id="tcitas" class="tr-c"></div><div id="ttxt"></div>
    </div>`;

  let parrafos = [], titulo = '';
  const seg = (t) => t.split(':').reduce((a, x) => a * 60 + parseFloat(x.replace(',', '.')), 0);
  const reloj = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  // subtítulos (WebVTT) -> párrafos: cortan en una pausa larga o cada pocas frases
  function leer(vtt) {
    const res = [];
    let actual = null, fin = 0;
    for (const bloque of vtt.replace(/\r/g, '').split(/\n\n+/)) {
      const lineas = bloque.split('\n'), i = lineas.findIndex((l) => l.includes('-->'));
      if (i < 0) continue;
      const [a, b] = lineas[i].split('-->').map((x) => seg(x.trim().split(' ')[0]));
      const caja = document.createElement('textarea'); // convierte &amp; y similares
      caja.innerHTML = lineas.slice(i + 1).join(' ').replace(/<[^>]*>/g, '');
      const texto = caja.value.replace(/\s+/g, ' ').trim();
      if (!texto) continue;
      const cerrado = actual && /[.!?…]["”»)]?$/.test(actual.texto);
      if (!actual || (cerrado && (a - fin > 2 || actual.texto.length > 350))) res.push((actual = { t: a, texto }));
      else actual.texto += ' ' + texto;
      fin = b;
    }
    return res;
  }
  const todo = () => titulo + '\n\n' + parrafos.map((p) => (q('#tmin').checked ? '[' + reloj(p.t) + '] ' : '') + p.texto).join('\n\n');

  function pintar() {
    const busco = norm(q('#tbus').value.trim());
    let n = 0;
    q('#ttxt').innerHTML = parrafos.map((p) => {
      let html = '', desde = 0;
      if (busco) {
        const x = indice(p.texto);
        for (let i = x.limpio.indexOf(busco); i >= 0; i = x.limpio.indexOf(busco, i + busco.length)) {
          const a = x.ini[i], b = x.fin[i + busco.length - 1];
          html += esc(p.texto.slice(desde, a)) + '<mark class="hit">' + esc(p.texto.slice(a, b)) + '</mark>';
          desde = b;
          n++;
        }
      }
      return `<p>${q('#tmin').checked ? `<span class="tr-m">${reloj(p.t)}</span> ` : ''}${html}${esc(p.texto.slice(desde))}</p>`;
    }).join('');
    q('#tcu').textContent = busco ? n + (n === 1 ? ' coincidencia' : ' coincidencias') : '';
    q('#ttxt .hit')?.scrollIntoView({ block: 'center' });
  }

  async function pedir(ruta, url) {
    const r = await fetch(ruta + '?url=' + encodeURIComponent(url));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'No se pudo obtener.');
    return j;
  }
  let propia = null; // lo último abierto desde esta pestaña
  function ver(j) {
    titulo = j.titulo;
    parrafos = leer(j.vtt);
    q('#ttit').textContent = titulo;
    q('#tenl').href = j.enlace;
    q('#tbus').value = '';
    q('#tcitas').innerHTML = window.buscarTextos(parrafos.map((p) => p.texto).join('\n'))
      .map((x) => `<a class="chip" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.etiqueta)}</a>`).join('');
    q('#tres').hidden = false;
    pintar();
    if (!q('#tres').closest('#vpanel')) q('#tres').scrollIntoView(); // en Vídeos la página no se mueve
  }

  let lista = []; // { titulo, enlace, datos?, error? } o { titulo, url } si es una subsección
  const pintarLista = (nombre) => {
    const enlaces = lista.filter((v) => v.enlace).length;
    q('#tlista').innerHTML = (nombre ? `<h2>${esc(nombre)}</h2>` : '')
      + (enlaces > 1 ? `<p>${enlaces} vídeos <button class="ghost" type="button" data-todos>Copiar todos los enlaces</button></p>` : '')
      + lista.map((v, i) => `<div class="tr-v"><span>${esc(v.titulo)}${v.error ? `<small>${esc(v.error)}</small>` : ''}</span>`
        + (v.url ? `<button class="ghost" type="button" data-sec="${i}">Abrir sección</button>`
          : (v.enlace ? `<a href="${esc(v.enlace)}" target="_blank" rel="noopener">jw.org</a><button class="ghost" type="button" data-ver="${i}">Ver texto</button>` : ''))
        + '</div>').join('');
  };

  async function sacar() {
    const urls = [...new Set(q('#turl').value.match(/https?:\/\/\S+/g) || [])];
    if (!urls.length) { q('#test').textContent = 'Pega al menos un enlace.'; return; }
    q('#tgo').disabled = true;
    q('#tres').hidden = true;
    propia = null;
    q('#tlista').innerHTML = '';
    lista = [];
    let nombre = '', hechos = 0;
    for (const url of urls) {
      q('#test').textContent = `Buscando ${++hechos} de ${urls.length}…`;
      try {
        if (url.includes('/categories/')) {
          const c = await pedir('/api/categoria', url);
          nombre = urls.length === 1 ? c.nombre : '';
          lista.push(...c.secciones, ...c.videos);
        } else {
          const d = await pedir('/api/transcripcion', url);
          lista.push({ titulo: d.titulo, enlace: d.enlace, datos: d });
        }
      } catch (e) {
        lista.push({ titulo: url, error: e.message });
      }
      pintarLista(nombre);
    }
    q('#test').textContent = lista.length ? '' : 'No hay vídeos en esa sección.';
    q('#tgo').disabled = false;
    if (lista.length === 1 && lista[0].datos) ver((propia = lista[0].datos));
  }
  q('#tgo').onclick = sacar;
  // lo usa la pestaña Vídeos, que comparte la caja del texto
  window.pintarTranscripcion = ver;
  window.restaurarTranscripcion = () => { if (propia) ver(propia); else q('#tres').hidden = true; };
  // al pegar un enlace se busca solo, sin darle al botón
  q('#turl').addEventListener('paste', () => setTimeout(() => {
    if (!q('#tgo').disabled && /https?:\/\/[^\s]*jw\.org\//.test(q('#turl').value)) sacar();
  }));
  q('#tlista').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.sec) { q('#turl').value = lista[b.dataset.sec].url; return sacar(); }
    if ('todos' in b.dataset) {
      try { await navigator.clipboard.writeText(lista.filter((v) => v.enlace).map((v) => v.titulo + '\n' + v.enlace).join('\n\n')); b.textContent = 'Copiados'; }
      catch (x) { alert('No se pudo copiar.'); }
      return;
    }
    const v = lista[b.dataset.ver];
    b.disabled = true;
    q('#test').textContent = '';
    try { ver((propia = v.datos = v.datos || await pedir('/api/transcripcion', v.enlace))); }
    catch (x) { b.insertAdjacentHTML('afterend', `<small>${esc(x.message)}</small>`); }
    b.disabled = false;
  };
  q('#tbus').oninput = pintar;
  q('#tmin').onchange = pintar;
  q('#tcop').onclick = async () => {
    try { await navigator.clipboard.writeText(todo()); q('#tcop').textContent = 'Copiado'; setTimeout(() => (q('#tcop').textContent = 'Copiar'), 1500); }
    catch (e) { alert('No se pudo copiar.'); }
  };
  q('#tcenl').onclick = async () => {
    try { await navigator.clipboard.writeText(q('#tenl').href); q('#tcenl').textContent = 'Copiado'; setTimeout(() => (q('#tcenl').textContent = 'Copiar enlace'), 1500); }
    catch (e) { alert('No se pudo copiar.'); }
  };
  q('#tbaj').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([todo()], { type: 'text/plain;charset=utf-8' }));
    a.download = (titulo.replace(/[\\/:*?"<>|]/g, '').trim() || 'transcripcion') + '.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
})();
