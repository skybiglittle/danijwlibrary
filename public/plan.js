// Plan de lectura: eliges cuándo terminar y te dice qué leer cada día.
(() => {
  const DIA = 86400000;
  // número de día según la hora local (sin líos con el cambio de hora)
  const dia = (d) => { const x = new Date(d); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / DIA; };
  const iso = (n) => new Date(n * DIA).toISOString().slice(0, 10);
  const largo = (n) => new Date(n * DIA).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  // los siguientes n capítulos sin leer, a partir del último marcado
  function siguientes(n) {
    const total = R.off[66], { last } = nextUp(), out = [];
    const ini = last ? R.off[last.b - 1] + last.c : 0;
    for (let i = 0; i < total && out.length < n; i++) {
      const p = (ini + i) % total;
      let b = 1;
      while (R.off[b] <= p) b++;
      const c = p - R.off[b - 1] + 1;
      if (!R.read.has(rk(b, c))) out.push({ b, c });
    }
    return out;
  }
  // junta capítulos seguidos: "Génesis 4-7"
  function tramos(caps) {
    const t = [];
    for (const { b, c } of caps) {
      const u = t[t.length - 1];
      if (u && u.b === b && u.z === c - 1) u.z = c;
      else t.push({ b, a: c, z: c });
    }
    return t.map((x) => `<a class="jw" href="${jwUrl(x.b, x.a)}" target="_blank" rel="noopener">${esc(BOOKS[x.b - 1])} ${x.a}${x.z > x.a ? '-' + x.z : ''}</a>`).join(', ');
  }

  window.refreshPlan = () => {
    const el = $('#lplan');
    if (!el || !R) return;
    const hoy = dia(Date.now()), dias = [...R.read.values()].map(dia);
    const quedan = R.off[66] - R.read.size, hechos = dias.filter((d) => d === hoy).length;
    const fin = R.plan ? Date.parse(R.plan) / DIA : null;
    let cuerpo = '<span class="su">Elige una fecha y te diré qué leer cada día.</span>', boton = '', hoyCaps = [];

    if (!quedan) cuerpo = '<strong>¡Plan completado!</strong>';
    else if (fin !== null && fin < hoy) cuerpo = `<span class="su">La fecha del ${largo(fin)} ya pasó. Elige otra.</span>`;
    else if (fin !== null) {
      // la ración se calcula con lo que faltaba al empezar el día, para que no cambie mientras lees
      const restanDias = fin - hoy + 1, porDia = Math.ceil((quedan + hechos) / restanDias);
      const faltan = Math.max(0, Math.min(porDia - hechos, quedan));
      hoyCaps = siguientes(faltan);
      if (faltan) {
        cuerpo = `<strong>${tramos(hoyCaps)}</strong><span class="su">Hoy: ${faltan} ${faltan === 1 ? 'capítulo' : 'capítulos'}${hechos ? ` (llevas ${hechos})` : ''}.</span>`;
        boton = '<button class="nxb" id="pok" type="button">Marcar lo de hoy</button>';
      } else {
        const manana = siguientes(Math.ceil(quedan / Math.max(1, restanDias - 1)));
        cuerpo = `<strong>✓ Lo de hoy está hecho</strong><span class="su">Mañana: ${tramos(manana)}</span>`;
      }
      cuerpo += `<span class="su">Unos ${porDia} al día para terminar el ${largo(fin)}.</span>`;
    }

    // a tu ritmo: media de los últimos 14 días (hacen falta 3 días distintos de lectura)
    const rec = dias.filter((d) => d > hoy - 14);
    if (quedan && new Set(rec).size >= 3) {
      const media = rec.length / (hoy - Math.min(...rec) + 1);
      cuerpo += `<span class="su">A tu ritmo actual (${media.toFixed(1).replace('.', ',')} al día) terminarías el ${largo(hoy + Math.ceil(quedan / media))}.</span>`;
    }

    el.innerHTML = `<div class="nx"><div><span class="lb">Plan de lectura</span>${cuerpo}</div>
      <div class="nxa"><label class="su">Quiero terminar el <input type="date" id="pfin" min="${iso(hoy)}" value="${R.plan || ''}"></label>${boton}</div></div>`;

    $('#pfin').onchange = async (e) => {
      const nueva = e.target.value;
      $('#lerr').textContent = '';
      try {
        const r = await fetch('/api/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fin: nueva }) });
        if (!r.ok) throw new Error('El servidor respondió ' + r.status);
        R.plan = nueva;
        refreshPlan();
      } catch (x) {
        $('#lerr').textContent = 'No se pudo guardar la fecha: ' + x.message;
      }
    };
    if (boton) $('#pok').onclick = () => {
      const porLibro = {};
      hoyCaps.forEach(({ b, c }) => (porLibro[b] = porLibro[b] || []).push(c));
      Object.entries(porLibro).forEach(([b, caps]) => setRead(+b, caps, true));
    };
  };

  const css = document.createElement('style');
  css.textContent = '#pfin{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-left:6px}';
  document.head.append(css);
  if (R) refreshPlan();
})();
