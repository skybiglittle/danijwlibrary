// Vídeos: recorre las secciones de jw.org y abre la transcripción de cualquiera.
(function () {
  const q = (s) => document.querySelector(s);
  const sec = q('#videos');
  sec.innerHTML = `<style>
    #videos [hidden],#trans>[hidden]{display:none!important}
    .vd-f{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
    .vd-f input,.vd-f select{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:999px;padding:8px 14px;min-width:0}
    .vd-f input{flex:1 1 200px}
    .vd-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
    .vd{background:var(--card);border:1px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column}
    .vd img,.vd .sin{width:100%;aspect-ratio:16/9;object-fit:cover;background:var(--soft)}
    .vd h3{font:600 .95rem/1.35 "Instrument Sans",system-ui,sans-serif;margin:10px 12px 4px}
    .vd small{margin:0 12px;color:var(--mute)}
    .vd a{color:var(--accent)}
    .vd div{display:flex;gap:8px;align-items:center;margin-top:auto;padding:10px 12px}
    .vd.on{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}
    #vpanel{position:sticky;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:20;max-height:65vh;overflow:auto;overscroll-behavior:contain;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:0 14px 14px;margin-bottom:14px;box-shadow:0 4px 14px rgba(0,0,0,.18)}
    .vp-b{flex-wrap:wrap;position:sticky;top:0;z-index:1;background:var(--card);padding:12px 0 8px;display:flex;gap:8px;align-items:center}
    .vd-c.abierto.sin-menu>.vd-l{display:none}
    .vd-c.abierto.sin-menu>#vpanel{max-height:calc(100vh - 24px)}
    @media (min-width:860px){
      .vd-c.abierto{display:grid;grid-template-columns:280px minmax(0,1fr);gap:18px;align-items:start}
      .vd-c.abierto>.vd-l{grid-column:1;grid-row:1}
      .vd-c.abierto>#vpanel{grid-column:2;grid-row:1;max-height:calc(100vh - 24px);margin:0}
      .vd-c.abierto .vd-g{grid-template-columns:1fr}
      .vd-c.abierto.sin-menu{grid-template-columns:minmax(0,1fr)}
      .vd-c.abierto.sin-menu>#vpanel{grid-column:1}
    }
    @media (max-width:859px){
      #vpanel{position:fixed;inset:0;z-index:1000;max-height:none;margin:0;border:0;border-radius:0;padding:0 14px calc(env(safe-area-inset-bottom,0px) + 14px)}
      .vp-b{padding-top:calc(env(safe-area-inset-top,0px) + 12px)!important}
      .vp-b [data-menu]{display:none}
      .vd-c.abierto.sin-menu>.vd-l{display:block}
    }
  </style>
  <div class="hero"><h1>Vídeos</h1><p>Explora los vídeos de jw.org y abre su transcripción.</p></div>
  <div class="vd-f" id="vruta"></div>
  <div class="vd-f" id="vsec"></div>
  <div class="vd-f" id="vfil" hidden>
    <input id="vbus" type="search" placeholder="Buscar por título" aria-label="Buscar por título">
    <select id="vord" aria-label="Ordenar"><option value="nuevo">Más recientes</option><option value="viejo">Más antiguos</option><option value="titulo">Título (A-Z)</option><option value="corto">Más cortos</option><option value="largo">Más largos</option></select>
  </div>
  <div class="vd-c" id="vcuerpo">
    <div id="vpanel" hidden>
      <div class="vp-b"><button class="ghost" type="button" data-atras><b>← Atrás</b></button><button class="ghost" type="button" data-cerrar>Cerrar texto</button><button class="ghost" type="button" data-menu>Ocultar menú</button></div>
      <p id="vpest" aria-live="polite"></p>
    </div>
    <div class="vd-l">
      <p id="vest" aria-live="polite"></p>
      <div class="vd-g" id="vlista"></div>
      <p><button class="ghost" type="button" id="vmas" hidden>Mostrar más</button></p>
    </div>
  </div>`;

  const inicio = { clave: 'VideoOnDemand', nombre: 'Todas las secciones' };
  let ruta = [inicio], datos = null, visibles = 60, pedido = 0, todos = false;
  const limpio = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const orden = {
    nuevo: (a, b) => b.fecha.localeCompare(a.fecha),
    viejo: (a, b) => a.fecha.localeCompare(b.fecha),
    titulo: (a, b) => a.titulo.localeCompare(b.titulo, 'es'),
    corto: (a, b) => a.segundos - b.segundos,
    largo: (a, b) => b.segundos - a.segundos,
  };
  // Navegación: cada paso se guarda para que "Atrás" (el de la app o el del móvil) deje todo como estaba
  let pila = [];
  const avanzar = () => {
    pila.push({ abierto, ruta: [...ruta], todos, datos, visibles, busca: q('#vbus').value, y: window.scrollY });
    history.pushState({ vd: pila.length }, '');
  };
  const enlace = (v) => `https://www.jw.org/finder?srcid=share&wtlocale=S&lank=${encodeURIComponent(v.lank)}`;
  const fecha = (f) => (f ? new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  function pintarLista() {
    const busco = limpio(q('#vbus').value.trim());
    const lista = datos.videos.filter((v) => limpio(v.titulo).includes(busco)).sort(orden[q('#vord').value]);
    q('#vfil').hidden = !datos.videos.length;
    q('#vlista').innerHTML = lista.slice(0, visibles).map((v) => `<article class="vd${abierto?.lank === v.lank ? ' on' : ''}" data-lank="${esc(v.lank)}">
      ${v.foto ? `<img src="${esc(v.foto)}" alt="" loading="lazy">` : '<span class="sin"></span>'}
      <h3>${esc(v.titulo)}</h3><small>${[fecha(v.fecha), esc(v.duracion)].filter(Boolean).join(' · ')}</small>
      <div><button class="ghost" type="button" data-texto="${esc(v.lank)}">Ver texto</button><a href="${esc(enlace(v))}" target="_blank" rel="noopener">Ver vídeo</a></div></article>`).join('');
    q('#vmas').hidden = lista.length <= visibles;
    q('#vest').textContent = (datos.videos.length ? `${lista.length} vídeos` : '') + (datos.fallos ? ' · Faltan algunas secciones: vuelve a intentarlo.' : '');
  }

  // Texto abierto, sin salir de Vídeos
  let abierto = null; // { lank, datos?, error? }
  let alturaLista = 0;
  function pintarPanel() {
    const tres = q('#tres');
    q('#vpanel').hidden = !abierto;
    q('#vcuerpo').classList.toggle('abierto', !!abierto);
    q('#vlista').querySelectorAll('.vd').forEach((x) => x.classList.toggle('on', x.dataset.lank === abierto?.lank));
    if (abierto?.datos) {
      q('#vpanel').append(tres);
      window.pintarTranscripcion(abierto.datos);
      q('#vpest').textContent = '';
    } else {
      tres.hidden = true;
      q('#vpest').textContent = abierto ? abierto.error || 'Cargando el texto…' : '';
    }
    q('#vpanel').scrollTop = 0;
  }
  // Al abrir o cerrar el texto, la tarjeta se queda a la misma altura de la pantalla
  function sinMoverse(lank, cambio) {
    const carta = () => [...q('#vlista').querySelectorAll('.vd')].find((x) => x.dataset.lank === lank);
    const antes = carta()?.getBoundingClientRect().top;
    cambio();
    const despues = carta()?.getBoundingClientRect().top;
    if (antes !== undefined && despues) window.scrollBy({ top: despues - antes, behavior: 'instant' });
  }

  async function abrirTexto(lank) {
    const este = (abierto = { lank });
    sinMoverse(lank, pintarPanel);
    try {
      const r = await fetch('/api/transcripcion?url=' + encodeURIComponent(enlace({ lank })));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo obtener el texto.');
      este.datos = j;
    } catch (e) {
      este.error = e.message + ' Pulsa otra vez “Ver texto” para reintentar.';
    }
    if (abierto !== este || getComputedStyle(sec).display === 'none') return;
    sinMoverse(lank, pintarPanel);
  }

  function pintarRuta() {
    q('#vruta').innerHTML = ruta.map((r, i) => `<button class="ghost" type="button" data-ruta="${i}"${i === ruta.length - 1 ? ' aria-current="page"' : ''}>${i ? '› ' : ''}${esc(r.nombre)}</button>`).join('');
    const actual = ruta[ruta.length - 1].clave;
    const atras = pila.length ? '<button class="ghost" type="button" data-atras><b>← Atrás</b></button>' : '';
    q('#vsec').innerHTML = atras + (!datos || todos ? '' : (ruta.length === 1 ? '<button class="ghost" type="button" data-ir="LatestVideos" data-nombre="Últimos vídeos">★ Últimos vídeos</button>' : '')
      + datos.secciones.map((s) => `<button class="ghost" type="button" data-ir="${esc(s.clave)}" data-nombre="${esc(s.nombre)}">${esc(s.nombre)}</button>`).join('')
      + (datos.secciones.length && actual !== 'LatestVideos' ? `<button class="ghost" type="button" data-todos><b>${ruta.length === 1 ? 'Ver todos los vídeos' : 'Ver todos los de esta sección'}</b></button>` : ''));
  }

  async function cargar(verTodos = false) {
    const mio = ++pedido;
    todos = verTodos;
    datos = null; visibles = 60;
    pintarRuta();
    q('#vlista').innerHTML = '';
    q('#vfil').hidden = q('#vmas').hidden = true;
    q('#vbus').value = '';
    q('#vest').textContent = verTodos ? 'Reuniendo los vídeos, puede tardar un poco…' : 'Cargando…';
    try {
      const r = await fetch(`/api/videos?cat=${encodeURIComponent(ruta[ruta.length - 1].clave)}${verTodos ? '&todos=1' : ''}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo cargar.');
      if (mio !== pedido) return;
      datos = j;
      pintarRuta();
      pintarLista();
    } catch (e) {
      if (mio !== pedido) return;
      q('#vest').innerHTML = `${esc(e.message)} <button class="ghost" type="button" data-otra>Reintentar</button>`;
    }
  }

  sec.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('atras' in d) history.back();
    else if (d.ir) { avanzar(); ruta.push({ clave: d.ir, nombre: d.nombre }); cargar(); }
    else if (d.ruta) {
      const n = Number(d.ruta) + 1;
      if (n === ruta.length && !todos) return;
      avanzar(); ruta = ruta.slice(0, n); cargar();
    }
    else if ('todos' in d) { avanzar(); cargar(true); }
    else if ('otra' in d) cargar(todos);
    else if (b.id === 'vmas') { visibles += 60; pintarLista(); }
    else if ('menu' in d) {
      const oculto = !q('#vcuerpo').classList.contains('sin-menu');
      if (oculto) alturaLista = window.scrollY;
      q('#vcuerpo').classList.toggle('sin-menu', oculto);
      b.textContent = oculto ? 'Mostrar menú' : 'Ocultar menú';
      if (oculto) q('#vcuerpo').scrollIntoView();
      else window.scrollTo(0, alturaLista);
    }
    else if ('cerrar' in d) { avanzar(); sinMoverse(abierto?.lank, () => { abierto = null; pintarPanel(); }); }
    else if (d.texto) {
      if (abierto?.lank === d.texto && !abierto.error) return;
      avanzar();
      abrirTexto(d.texto);
    }
  });
  q('#vbus').oninput = q('#vord').onchange = () => { visibles = 60; pintarLista(); };

  // la caja del texto se comparte con la pestaña Transcripciones: va a la que esté a la vista
  q('.sw').addEventListener('click', (e) => {
    const s = e.target.closest('button')?.dataset.s;
    if (s === 'videos' && abierto) pintarPanel();
    else if (s === 'trans' && q('#vpanel').contains(q('#tres'))) {
      q('#trans').append(q('#tres'));
      window.restaurarTranscripcion();
    }
  });

  window.addEventListener('popstate', (e) => {
    const n = e.state?.vd || 0;
    if (n >= pila.length) return;
    const paso = pila[n];
    pila.length = n;
    pedido++;
    ({ abierto, ruta, todos, datos, visibles } = paso);
    q('.sw button[data-s="videos"]').click();
    pintarPanel();
    if (abierto && !abierto.datos) abrirTexto(abierto.lank);
    if (!datos) return cargar(todos);
    q('#vbus').value = paso.busca;
    pintarRuta();
    pintarLista();
    window.scrollTo(0, paso.y);
  });

  const abrir = () => { if (!datos && !pedido) cargar(); };
  q('.sw button[data-s="videos"]').addEventListener('click', abrir);
  if (getComputedStyle(sec).display !== 'none') abrir();
})();
