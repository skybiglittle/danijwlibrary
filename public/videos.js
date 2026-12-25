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
  </style>
  <div class="hero"><h1>Vídeos</h1><p>Explora los vídeos de jw.org y abre su transcripción.</p></div>
  <div class="vd-f" id="vruta"></div>
  <div class="vd-f" id="vsec"></div>
  <div class="vd-f" id="vfil" hidden>
    <input id="vbus" type="search" placeholder="Buscar por título" aria-label="Buscar por título">
    <select id="vord" aria-label="Ordenar"><option value="nuevo">Más recientes</option><option value="viejo">Más antiguos</option><option value="titulo">Título (A-Z)</option><option value="corto">Más cortos</option><option value="largo">Más largos</option></select>
  </div>
  <p id="vest" aria-live="polite"></p>
  <div class="vd-g" id="vlista"></div>
  <p><button class="ghost" type="button" id="vmas" hidden>Mostrar más</button></p>`;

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
    pila.push({ ruta: [...ruta], todos, datos, visibles, busca: q('#vbus').value, y: window.scrollY });
    history.pushState({ vd: pila.length }, '');
  };
  const enlace = (v) => `https://www.jw.org/finder?srcid=share&wtlocale=S&lank=${encodeURIComponent(v.lank)}`;
  const fecha = (f) => (f ? new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

  function pintarLista() {
    const busco = limpio(q('#vbus').value.trim());
    const lista = datos.videos.filter((v) => limpio(v.titulo).includes(busco)).sort(orden[q('#vord').value]);
    q('#vfil').hidden = !datos.videos.length;
    q('#vlista').innerHTML = lista.slice(0, visibles).map((v) => `<article class="vd">
      ${v.foto ? `<img src="${esc(v.foto)}" alt="" loading="lazy">` : '<span class="sin"></span>'}
      <h3>${esc(v.titulo)}</h3><small>${[fecha(v.fecha), esc(v.duracion)].filter(Boolean).join(' · ')}</small>
      <div><button class="ghost" type="button" data-texto="${esc(v.lank)}">Ver texto</button><a href="${esc(enlace(v))}" target="_blank" rel="noopener">Ver vídeo</a></div></article>`).join('');
    q('#vmas').hidden = lista.length <= visibles;
    q('#vest').textContent = (datos.videos.length ? `${lista.length} vídeos` : '') + (datos.fallos ? ' · Faltan algunas secciones: vuelve a intentarlo.' : '');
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
    else if (d.texto) {
      avanzar();
      q('.sw button[data-s="trans"]').click();
      volver.hidden = false;
      window.scrollTo(0, 0);
      window.verTranscripcion(enlace({ lank: d.texto }));
    }
  });
  q('#vbus').oninput = q('#vord').onchange = () => { visibles = 60; pintarLista(); };

  const volver = document.createElement('button');
  volver.type = 'button';
  volver.className = 'ghost';
  volver.textContent = '← Volver a vídeos';
  volver.hidden = true;
  // fijo arriba: al abrir el texto la página baja sola y el botón tiene que seguir a la vista
  volver.style.cssText = 'position:sticky;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:20;margin-top:12px;background:var(--card);box-shadow:0 2px 8px rgba(0,0,0,.2)';
  volver.onclick = () => history.back();
  q('#trans').prepend(volver);

  window.addEventListener('popstate', (e) => {
    const n = e.state?.vd || 0;
    if (n >= pila.length) return;
    const paso = pila[n];
    pila.length = n;
    pedido++;
    ({ ruta, todos, datos, visibles } = paso);
    volver.hidden = true;
    q('.sw button[data-s="videos"]').click();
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
