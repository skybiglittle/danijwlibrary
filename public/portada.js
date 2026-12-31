// Vista nueva (portada con estantería). Todo vive aquí: la vista clásica no cambia.
(() => {
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const btn = (txt, css, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.style.cssText = css; b.onclick = fn; document.body.append(b); return b; };
  const pill = 'position:fixed;right:10px;top:calc(8px + env(safe-area-inset-top,0px));z-index:70;font:inherit;font-size:.8rem;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer';
  document.querySelector('#carga')?.style.setProperty('display', 'none');

 const B = [
  ['Séneca', 'No es que tengamos poco tiempo, sino que perdemos mucho.'],
  ['Marco Aurelio', 'La felicidad de tu vida depende de la calidad de tus pensamientos.'],
  ['William James', 'El mayor descubrimiento de mi generación es que una persona puede cambiar su vida cambiando su actitud.'],
  ['Viktor Frankl', 'Cuando no podemos cambiar una situación, tenemos el desafío de cambiarnos a nosotros mismos.'],
  ['Epicteto', 'No nos afecta lo que sucede, sino lo que nos decimos sobre lo que sucede.'],
  ['Thich Nhat Hanh', 'El momento presente está lleno de alegría y felicidad.'],
  ['Henry David Thoreau', 'Simplifica, simplifica.'],
  ['Carl Jung', 'Quien mira hacia fuera, sueña; quien mira hacia dentro, despierta.'],
  ['Séneca', 'Sufrimos más a menudo en la imaginación que en la realidad.'],
  ['Aristóteles', 'La felicidad depende de nosotros mismos.'],
  ['John Lennon', 'La vida es aquello que te va sucediendo mientras estás ocupado haciendo otros planes.'],
  ['Charles Darwin', 'No es la especie más fuerte la que sobrevive, sino la que mejor se adapta al cambio.'],
  ['Ralph Waldo Emerson', 'La vida es un viaje, no un destino.'],
  ['Albert Einstein', 'Mira profundamente en la naturaleza y entonces comprenderás todo mejor.'],
  ['Dale Carnegie', 'La mayoría de las cosas que nos preocupan nunca llegan a suceder.'],
  ['Carl Rogers', 'La curiosa paradoja es que cuando me acepto tal como soy, entonces puedo cambiar.'],
  ['Mahatma Gandhi', 'Vive como si fueras a morir mañana. Aprende como si fueras a vivir siempre.'],
  ['Samuel Beckett', 'Lo intentaste. Fracasaste. Da igual. Inténtalo otra vez.'],
  ['Antoine de Saint-Exupéry', 'Lo esencial es invisible a los ojos.'],
  ['Sócrates', 'Una vida sin examen no merece ser vivida.'],
  ['Maya Angelou', 'He aprendido que la gente olvidará lo que dijiste, pero nunca cómo la hiciste sentir.'],
  ['Lao-Tsé', 'Un viaje de mil kilómetros comienza con un solo paso.'],
  ['William James', 'El arte de ser sabio consiste en saber qué pasar por alto.'],
  ['Heráclito', 'Nada es permanente, excepto el cambio.'],
  ['Aristóteles', 'El placer en el trabajo pone perfección en el resultado.'],
  ['Fred Rogers', 'Busca a las personas que ayudan. Siempre encontrarás a alguien que ayuda.'],
  ['Epicteto', 'La riqueza no consiste en tener grandes posesiones, sino en tener pocas necesidades.'],
  ['George Bernard Shaw', 'La vida no consiste en encontrarse a uno mismo, sino en crearse a uno mismo.'],
  ['Eleanor Roosevelt', 'El futuro pertenece a quienes creen en la belleza de sus sueños.'],
  ['Confucio', 'El hombre que mueve montañas comienza llevando pequeñas piedras.']
];
  const citas = [...B.map(([r, t]) => [t, r]), ...(window.CITAS || [])];

  const h = new Date().getHours();
  const [cielo, saludo, noche] = h < 6 ? ['#0d1330,#2b3566', 'Buenas noches', 1] : h < 12 ? ['#8ec5e8,#ffd9a8', 'Buenos días', 0] : h < 19 ? ['#5aa7e0,#cdeaf7', 'Buenas tardes', 0] : h < 21 ? ['#5b4a8a,#f29b65', 'Buenas tardes', 1] : ['#0d1330,#2b3566', 'Buenas noches', 1];
  const libros = [['cuaderno','Notas','#7a2e2e','✎',58,168],['lectura','Lectura','#1f5e57','✦',64,152],['textos','Textos','#8a6420','⌕',48,162],['trans','Transcripciones','#3d4f7c','≡',54,176],['videos','Vídeos','#5d3566','▶',56,160],['info','Información','#2f6b3a','ⓘ',62,170],['yo','Yo','#a3482a','★',46,148]];
  const ultimo = get('sec') || 'cuaderno';

  const P = document.createElement('div');
  P.id = 'portada';
  P.innerHTML = `<style>
  #portada{position:fixed;inset:0;z-index:100;overflow:auto;background:linear-gradient(#3b2a20,#241811);color:#f6ead8;padding:calc(16px + env(safe-area-inset-top,0px)) 14px calc(24px + env(safe-area-inset-bottom,0px));font-family:system-ui,sans-serif}
  #portada .in{max-width:620px;margin:auto}
  #portada h1{font:400 1.7rem "Young Serif",Georgia,serif;margin:0}
  #portada .arriba{display:flex;justify-content:space-between;align-items:flex-end;gap:12px}
  #portada .ventana{width:104px;height:120px;flex:none;border:6px solid #8b5e3c;border-radius:52px 52px 6px 6px;background:linear-gradient(${cielo});position:relative;overflow:hidden}
  #portada .ventana::before{content:"";position:absolute;width:22px;height:22px;border-radius:50%;right:16px;top:20px;background:${noche ? '#f4f1d0' : '#fff3b0'};box-shadow:0 0 18px #fff3b0}
  #portada .ventana::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent 47%,#8b5e3c 47% 53%,transparent 53%)${noche ? ',radial-gradient(1.5px 1.5px at 20% 25%,#fff 99%,transparent),radial-gradient(1px 1px at 35% 60%,#fff 99%,transparent),radial-gradient(1.5px 1.5px at 75% 70%,#fff 99%,transparent)' : ''}}
  #portada .libro{margin:18px 0;padding:8px;border-radius:12px;background:#6b2f24;box-shadow:0 14px 30px #0008,0 0 ${noche ? 70 : 30}px #ffcf7a55}
  #portada .hoja{background:linear-gradient(90deg,#fbf3e0,#fbf3e0 46%,#cdb994 50%,#fbf3e0 54%,#fbf3e0);color:#33261a;border-radius:6px;padding:20px 24px;min-height:150px;max-height:38vh;overflow:auto;font:1.05rem/1.6 Georgia,serif;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere}
  #portada cite{display:block;margin-top:8px;font-size:.85rem;color:#75604a}
  #portada .ctl{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
  #portada .ctl button{font:inherit;font-size:.85rem;color:inherit;background:none;border:1px solid #a9825c;border-radius:999px;padding:7px 14px;cursor:pointer}
  #portada .ctl [aria-pressed=true]{background:#f2c879;color:#2b1a0c}
  #portada .estante{display:flex;justify-content:center;align-items:flex-end;gap:7px;padding:22px 8px 0;border-bottom:14px solid #8b5e3c;border-radius:4px;box-shadow:0 8px 12px -6px #000a}
  #portada .lomo{width:54px;height:158px;border:0;border-radius:6px 6px 2px 2px;color:#fff6e4;font:600 .85rem Georgia,serif;writing-mode:vertical-rl;cursor:pointer;position:relative;box-shadow:inset 5px 0 8px #ffffff22,inset -6px 0 10px #0006;transition:transform .2s}
  #portada .lomo:nth-child(even){height:144px}
  #portada .lomo:hover,#portada .lomo:focus-visible{transform:translateY(-12px)}
  #portada .lomo.ult::after{content:"";position:absolute;top:-12px;left:20px;width:12px;height:22px;background:#f2c879;clip-path:polygon(0 0,100% 0,100% 100%,50% 70%,0 100%)}
  @media (prefers-reduced-motion:reduce){#portada .lomo{transition:none}}
  #portada{background:radial-gradient(ellipse at 50% 0,#ffdca322,transparent 60%),repeating-linear-gradient(90deg,#4a3327 0 22px,#452f24 22px 44px)}
  #portada .in{position:relative}
  #portada .pared{display:flex;justify-content:space-between;align-items:flex-end;padding:14px 8px 0}
  #portada .ventana{width:170px;height:150px;border-radius:85px 85px 6px 6px;box-shadow:0 8px 20px #0007}
  #portada .hojita{position:absolute;width:10px;height:7px;border-radius:10px 0;background:#c98a3c;top:20%;left:-12px;animation:phoja 14s linear infinite}
  #portada .lampara{width:74px;height:120px;position:relative}
  #portada .lampara::before{content:"";position:absolute;left:35px;top:44px;width:5px;height:70px;background:#b08d57}
  #portada .lampara::after{content:"";position:absolute;left:12px;bottom:0;width:50px;height:9px;border-radius:9px 9px 2px 2px;background:#b08d57}
  #portada .lampara b{position:absolute;left:4px;top:8px;width:66px;height:42px;border-radius:30px 30px 6px 6px;background:${noche ? '#ffd68a' : '#c9a36a'};box-shadow:${noche ? '0 24px 60px 24px #ffc86b66' : 'none'}}
  ${noche ? '' : '#portada .in::before{content:"";position:absolute;left:30px;top:70px;width:220px;height:330px;background:linear-gradient(160deg,#fff3c433,transparent 75%);clip-path:polygon(0 0,60% 0,100% 100%,30% 100%);pointer-events:none}'}
  ${noche ? '#portada .ventana::after{animation:pbrilla 5s ease-in-out infinite}' : ''}
  #portada .motas{position:absolute;inset:0;pointer-events:none}
  #portada .motas b{position:absolute;width:3px;height:3px;border-radius:50%;background:#ffe9b8;opacity:0;animation:pmota 18s linear infinite}
  #portada .mueble{padding:4px 10px 12px;border:10px solid #7a4f2e;border-radius:10px;background:#2a1b12 repeating-linear-gradient(90deg,transparent 0 30px,#ffffff08 30px 31px);box-shadow:0 18px 34px #000a,inset 0 0 30px #000a}
  #portada .estante{border-bottom:14px solid;border-image:repeating-linear-gradient(90deg,#8b5e3c 0 40px,#7a5033 40px 47px) 14;gap:5px}
  #portada .lomo{writing-mode:horizontal-tb;padding:0;flex:0 1 auto;background-image:linear-gradient(transparent 12%,#e8c77a 12% 14%,transparent 14% 17%,#e8c77a 17% 18%,transparent 18% 82%,#e8c77a 82% 84%,transparent 84%)}
  #portada .lomo span{writing-mode:vertical-rl;display:inline-block}
  #portada .lomo i{position:absolute;bottom:5px;left:0;right:0;font-style:normal;color:#f2d48f}
  #portada .adorno{font-size:2rem;line-height:1}
  #portada .hoja.pasa{animation:ppasa .6s ease}
  #portada .abierto{position:fixed;z-index:5;border-radius:4px 10px 10px 4px;background:#fbf3e0;transition:all .55s ease;perspective:900px}
  #portada .abierto b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#fff6e4;font:600 1.2rem Georgia,serif;transform-origin:left;transition:transform .45s ease .35s;backface-visibility:hidden;border-radius:inherit}
  @keyframes phoja{0%,60%{transform:translate(0,0)}100%{transform:translate(200px,90px) rotate(420deg)}}
  @keyframes pbrilla{50%{filter:brightness(.55)}}
  @keyframes pmota{15%,80%{opacity:.5}100%{transform:translate(30px,-90px)}}
  @keyframes ppasa{from{transform:perspective(900px) rotateY(-35deg);opacity:.2}}
  #portada .estante{padding-top:38px}
  #portada .lomo{animation:pentra .45s cubic-bezier(.3,1.5,.5,1) backwards;animation-delay:calc(var(--n)*60ms)}
  #portada .lomo.sel{translate:0 -8px;outline:3px solid #ffe08a;outline-offset:2px}
  #portada .lomo.sel::before{content:"▼";position:absolute;left:0;right:0;top:-36px;color:#ffe08a;font-size:1rem;animation:pcursor .6s steps(2) infinite}
  #portada .lomo.ult::after{animation:pmarca .35s .7s ease-out backwards}
  #portada .libro{border:3px solid #f2d48f;cursor:pointer}
  #portada .seguir{display:block;width:100%;margin:12px 0;padding:13px;font:700 1rem ui-monospace,monospace;text-transform:uppercase;letter-spacing:.06em;color:#2b1a0c;background:#f2c879;border:0;border-radius:8px;box-shadow:0 5px 0 #8a5a24;cursor:pointer;position:relative;overflow:hidden}
  #portada .seguir:active{translate:0 3px;box-shadow:0 2px 0 #8a5a24}
  #portada .seguir i{position:absolute;left:0;bottom:0;height:5px;width:100%;background:#a3482a;transform:scaleX(0);transform-origin:left}
  #portada .abierto{transition:transform .5s cubic-bezier(.3,1.2,.5,1);transform-origin:0 0}
  @keyframes pentra{from{opacity:0;translate:0 -40px}}
  @keyframes pcursor{50%{translate:0 5px}}
  @keyframes pmarca{from{opacity:0;translate:0 -18px}}
  @media (prefers-reduced-motion:reduce){#portada *,#portada *::before,#portada *::after{animation:none!important}#portada *{animation:none!important;transition:none!important}}
  </style><div class="in">
  <h1>${saludo}</h1><div class="pared" aria-hidden="true"><div class="ventana"><em class="hojita"></em></div><div class="lampara"><b></b></div></div><div class="motas" aria-hidden="true">${Array.from({length:14},(_,i)=>`<b style="left:${(i*37)%96}%;top:${(i*53)%70}%;animation-delay:-${i*1.3}s"></b>`).join("")}</div>
  <div class="libro"><div class="hoja"></div></div>
  <button class="seguir" data-seguir><span></span><i aria-hidden="true"></i></button>
  <div class="ctl"><button data-m="citas">Citas</button><button data-m="notas">Mis notas</button><button data-otra>Otra</button><button data-pausa>Quedarme aquí</button></div>
  <div class="mueble"><div class="estante">${libros.slice(0, 4).map(lomo).join("")}<span class="adorno" aria-hidden="true">🪴</span></div><div class="estante"><span class="adorno" aria-hidden="true">☕</span>${libros.slice(4).map(lomo).join("")}</div></div></div>`;
  function lomo([s, n, c, i, w, a]) { return `<button class="lomo${s === ultimo ? ' ult' : ''}" data-s="${s}" data-c="${c}" aria-label="${n}" style="background-color:${c};width:${w}px;height:${a}px"><span>${n}</span><i aria-hidden="true">${i}</i></button>`; }
  document.body.append(P);
  const quieto = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const lomos = [...P.querySelectorAll('.lomo')];
  lomos.forEach((b, i) => b.style.setProperty('--n', i));
  let sel = 0, teclea;
  function elige(i) {
    sel = (i + lomos.length) % lomos.length;
    lomos.forEach((b, j) => b.classList.toggle('sel', j === sel));
    P.querySelector('.seguir span').textContent = '▶ ' + (lomos[sel].classList.contains('ult') ? 'Continuar: ' : 'Entrar en ') + lomos[sel].getAttribute('aria-label');
  }
  function marca() {
    const s = get('sec') || 'cuaderno', i = Math.max(0, lomos.findIndex((b) => b.dataset.s === s));
    lomos.forEach((b, j) => b.classList.toggle('ult', j === i));
    elige(i);
  }
  marca();

  const hoja = P.querySelector('.hoja');
  let modo = get('portadaModo') === 'notas' ? 'notas' : 'citas', espera;
  let completa = () => {};
  const pon = (texto, pie) => {
    clearInterval(teclea);
    const ve = document.createElement('span'), resto = document.createElement('span'), c = document.createElement('cite');
    resto.style.visibility = 'hidden'; c.textContent = pie;
    hoja.replaceChildren(ve, resto, c); hoja.scrollTop = 0;
    const paso = Math.max(1, Math.ceil(texto.length / 60));
    let n = 0;
    completa = () => { clearInterval(teclea); ve.textContent = texto; resto.textContent = ''; };
    if (quieto()) return completa();
    resto.textContent = texto;
    teclea = setInterval(() => { n += paso; ve.textContent = texto.slice(0, n); resto.textContent = texto.slice(n); if (n >= texto.length) clearInterval(teclea); }, 22);
  };
  function muestra() {
    clearTimeout(espera);
    P.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.m === modo));
    if (modo === 'notas') {
      const todas = (typeof D !== 'undefined' && D.notes || []).filter((n) => plain(n.content || '').trim());
      if (todas.length) {
        const viejas = todas.filter((n) => Date.now() - new Date(n.created) > 90 * 864e5), l = viejas.length ? viejas : todas;
        const n = l[Math.random() * l.length | 0];
        return pon(plain(n.content), [n.title && plain(n.title), ref(n)].filter(Boolean).join(' · '));
      }
      pon('Buscando tus notas…', 'Si no aparecen, importa tu copia en Notas.');
      espera = setTimeout(muestra, 1500); return;
    }
    const [t, a] = citas[Math.random() * citas.length | 0];
    pon(t, a);
    espera = setTimeout(() => { if (!P.hidden && P.style.display !== 'none') muestra(); }, 9000);
  }
  let abriendo = false;
  function abre(b) {
    if (abriendo) return;
    parar();
    const entra = () => {
      document.querySelector(`.sw [data-s="${b.dataset.s}"]`).click();
      clearTimeout(espera); clearInterval(teclea); casa.focus();
      P.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(1.08)' }], { duration: quieto() ? 0 : 350, easing: 'ease-in' })
        .onfinish = () => { P.style.display = 'none'; P.querySelector('.abierto')?.remove(); abriendo = false; };
    };
    abriendo = true;
    if (quieto()) return entra();
    const r = b.getBoundingClientRect(), l = document.createElement('div'), t = document.createElement('b');
    const x = innerWidth / 2 - 110, y = innerHeight / 2 - 150;
    l.className = 'abierto'; t.textContent = b.getAttribute('aria-label'); t.style.background = b.dataset.c;
    l.style.cssText = `left:${x}px;top:${y}px;width:220px;height:300px;transform:translate(${r.left - x}px,${r.top - y}px) scale(${r.width / 220},${r.height / 300})`;
    l.append(t); P.append(l); void l.offsetWidth;
    l.style.transform = 'none';
    t.style.transform = 'rotateY(-150deg)';
    setTimeout(entra, 850);
  }
  const casa = btn('📚 Estantería', pill, () => { P.hidden = false; P.style.display = ''; marca(); muestra(); });
  P.addEventListener('click', (e) => {
    if (e.target.closest('.libro')) { parar(); clearTimeout(espera); completa(); return; }
    const b = e.target.closest('button'); if (!b) return;
    if ('seguir' in b.dataset) { parar(); return abre(lomos[sel]); }
    if ('pausa' in b.dataset) return parar();
    if (!b.dataset.s) parar();
    if (b.dataset.m) { modo = b.dataset.m; set('portadaModo', modo); muestra(); }
    else if ('otra' in b.dataset) muestra();
    else if (b.dataset.s) abre(b);
  });
  P.querySelector('.libro').addEventListener('pointerdown', () => { parar(); clearTimeout(espera); });
  document.addEventListener('keydown', (e) => {
    if (P.style.display === 'none') return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); parar(); elige(sel + (e.key === 'ArrowRight' ? 1 : -1)); }
    else if (e.key === 'Enter' && !e.target.closest?.('#portada button')) { e.preventDefault(); parar(); abre(lomos[sel]); }
  });

  // Portada completa solo la primera vez del día; después, directo a la última sección.
  const hoy = new Date().toDateString(), directo = get('portadaDia') === hoy;
  set('portadaDia', hoy);
  let auto = true, salida, barra;
  const inicio = Date.now(), botonPausa = P.querySelector('[data-pausa]');
  function parar() { auto = false; clearTimeout(salida); barra?.cancel(); botonPausa.hidden = true; }
  const fin = window.finCarga;
  window.finCarga = () => {
    fin?.();
    if (!auto) return;
    clearTimeout(salida);
    if (directo) { auto = false; document.querySelector(`.sw [data-s="${lomos[sel].dataset.s}"]`)?.click(); return; }
    const falta = Math.max(0, 2200 - (Date.now() - inicio)); // mínimo 2,2 s
    barra?.cancel();
    barra = P.querySelector('.seguir i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: falta, fill: 'forwards' });
    salida = setTimeout(() => { if (auto) { auto = false; botonPausa.hidden = true; abre(lomos[sel]); } }, falta);
  };
  if (directo) { P.style.display = 'none'; clearTimeout(espera); clearInterval(teclea); botonPausa.hidden = true; }
  if (window.cargaLista) window.finCarga();
})();
