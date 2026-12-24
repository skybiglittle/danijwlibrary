// Buscador de textos: detecta citas bíblicas en un texto pegado y enlaza a la Biblioteca en línea.
(function () {
  const sinTildes = (s) => s.normalize('NFD').replace(/[\u0300\u0301\u0308]/g, '').normalize('NFC');
  // abreviaturas de cada libro, en orden (además del nombre completo de BOOKS)
  const ABR = 'Gé,Gén,Gn|Éx|Le,Lv|Nú,Núm,Nm|Dt,Deut|Jos|Jue,Jc|Rut,Rt|1Sa,1S|2Sa,2S|1Re,1R|2Re,2R|1Cr,1Cró|2Cr,2Cró|Esd|Ne,Neh|Est|Job|Sl,Sal,Salmos|Pr,Pro,Prov|Ec,Ecl|Can,Cnt|Is,Isa|Jer,Jr|Lam,Lm|Eze,Ez|Da,Dan,Dn|Os|Joe,Jl|Am|Abd|Jon|Miq,Mi|Na,Nah|Hab|Sof|Ag,Hag|Zac|Mal|Mt,Mat|Mr,Mc,Mar|Lu,Lc,Luc|Jn|Hch,Hech|Ro,Rom,Ro|1Co,1Cor|2Co,2Cor|Gál,Gá|Ef|Flp,Fil|Col|1Te,1Tes|2Te,2Tes|1Ti,1Tim|2Ti,2Tim|Tit|Flm,Film|Heb|Snt,Stg,Sant|1Pe,1P|2Pe,2P|1Jn|2Jn|3Jn|Jud,Jds|Ap,Apo,Rev,Re'.split('|');
  const CAPS = [50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];
  const UNO = [31, 57, 63, 64, 65]; // libros de un solo capítulo
  const clave = (s) => sinTildes(s).toLowerCase().replace(/[\s.]/g, '');
  const LIBRO = new Map();
  const formas = [];
  BOOKS.forEach((nombre, i) => {
    const largos = i === 18 ? [nombre, 'Salmos'] : [nombre];
    [...largos, ...ABR[i].split(',')].forEach((f) => {
      LIBRO.set(clave(f), { b: i + 1, largo: largos.includes(f) });
      formas.push(sinTildes(f).replace(/^([123]) ?/, '$1 ?').replace(/ (?!\?)/g, '\\s+'));
    });
  });
  formas.sort((a, b) => b.length - a.length);
  const RE_LIBRO = new RegExp('(?<![\\p{L}\\d])(' + formas.join('|') + ')(?!\\p{L})\\.?\\s*(?=\\d)', 'giu');
  const V = '\\d{1,3}(?:\\s*[-–—]\\s*\\d{1,3}(?::\\d{1,3})?)?';
  // capítulo:versículos (la coma no se come el número de "1 Juan")
  const RE_CITA = new RegExp('^(\\d{1,3}):(' + V + '(?:\\s*,\\s*' + V + '(?!\\s*\\p{L}))*)', 'u');

  // referencias de publicaciones: "w07 15/11 pág. 13", "w16.12 31", "it-2 353", "od 90"
  const NUM = '\\d{1,3}(?:\\s*[-–—]\\s*\\d{1,3}|\\s*,\\s*\\d{1,3}(?![\\d/]|\\s*\\p{L}))*';
  const PAG = '(?:pags?\\.|paginas?|pags?(?=\\s*\\d)|pp?\\.)';
  const PARR = '(?:\\s*,?\\s*(?:parrs?\\.|parrafos?)\\s*' + NUM + ')?';
  const REVISTA = '(?:(?:wp?|g)\\d{2}\\s+\\d{1,2}/\\d{1,2}|(?:wp?|ws|g|km|mwb)\\d{2}\\.\\d{1,2}|(?:g|km)\\s+\\d{1,2}/\\d{2})';
  // libros: las siglas que también son palabras solo valen con "pág."
  const LIBROS = '(?:it-[12]|od|kr|jv|rr|bhs|lff|lfb|jr|dp|gt|lr|yp[12]?|jy|sh|rs|bt|ia|yb\\d{2})';
  const DUDOSAS = '(?:si|re|cl|be|my|wt)';
  const RE_PUB = new RegExp('(?<![\\p{L}\\d/.-])(?:'
    + '(' + REVISTA + ')(?![\\d/])(?:\\s*,?\\s*(?:' + PAG + '\\s*)?(?!\\d{1,3}\\s+\\p{Lu})(' + NUM + '))?'
    + '|(' + LIBROS + ')\\s+(?:' + PAG + '\\s*)?(' + NUM + ')'
    + '|(' + DUDOSAS + ')\\s+' + PAG + '\\s*(' + NUM + '))' + PARR
    // libro y artículo entre comillas: it-1 “Arqueología” párrs. 36-37
    + '|(?<![\\p{L}\\d/.-])(?:' + LIBROS + '|' + DUDOSAS + ')\\s*,?\\s*[“"«]\\s*([^“”"«»\\n]{2,80}?)\\s*[”"»]' + PARR, 'gu');

  function publicaciones(texto) {
    const original = texto.normalize('NFC'), t = sinTildes(original);
    const res = [], vistos = new Set();
    for (const m of t.matchAll(RE_PUB)) {
      // con artículo se busca su título (tal como está escrito)
      const q = m[7] ? original.slice(m.index, m.index + m[0].length).match(/[“"«]\s*(.+?)\s*[”"»]/)[1]
        : [m[1] || m[3] || m[5], m[2] || m[4] || m[6]].filter(Boolean).join(' ').replace(/\s+/g, ' ');
      if (vistos.has(q)) continue;
      vistos.add(q);
      let url = 'https://wol.jw.org/es/wol/l/r4/lp-s?q=' + encodeURIComponent(q);
      if (m[7]) { // artículo: el servidor busca su dirección y salta al párrafo
        const p = m[0].match(/parr[a-z]*\.?\s*(\d+)(?:\s*[-–—,]\s*(\d+))?/);
        url = '/api/ref?libro=' + m[0].match(/^[a-z0-9-]+/)[0] + '&t=' + encodeURIComponent(q) + (p ? '&p=' + p[1] + (p[2] ? '-' + p[2] : '') : '');
      }
      res.push({ etiqueta: original.slice(m.index, m.index + m[0].length).replace(/\s+/g, ' '), url });
    }
    return res;
  }

  function buscar(texto) {
    const t = sinTildes(texto.normalize('NFC'));
    const res = [], vistos = new Set();
    const add = (b, c1, v1, c2, v2) => {
      if (c1 < 1 || c2 > CAPS[b - 1] || c2 < c1) return;
      const cap = UNO.includes(b) ? '' : c1 + (v1 ? ':' : '');
      let etiqueta = BOOKS[b - 1] + ' ' + cap + (v1 || '');
      if (c2 !== c1) etiqueta += '–' + c2 + ':' + v2;
      else if (v2 > v1) etiqueta += (v2 === v1 + 1 ? ', ' : '-') + v2;
      if (vistos.has(etiqueta)) return;
      vistos.add(etiqueta);
      let url = `https://wol.jw.org/es/wol/b/r4/lp-s/nwtsty/${b}/${c1}`;
      if (v1) url += `#study=discover&v=${b}:${c1}:${v1}` + (c2 !== c1 || v2 > v1 ? `-${b}:${c2}:${v2}` : '');
      res.push({ etiqueta, url });
    };
    const versos = (b, c, lista) => {
      const tramos = [];
      for (const parte of lista.split(',')) {
        const m = parte.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+)(?::(\d+))?)?$/);
        const v1 = +m[1], c2 = m[3] ? +m[2] : c, v2 = m[3] ? +m[3] : +(m[2] || m[1]);
        const ult = tramos[tramos.length - 1];
        if (ult && ult.c2 === c && c2 === c && v1 === ult.v2 + 1) ult.v2 = v2;
        else tramos.push({ v1, c2, v2 });
      }
      tramos.forEach((x) => add(b, c, x.v1, x.c2, x.v2));
    };
    for (const m of t.matchAll(RE_LIBRO)) {
      const libro = LIBRO.get(clave(m[1]));
      if (!libro || !/^[123\s]*\p{Lu}/u.test(m[1])) continue;
      const b = libro.b;
      let resto = t.slice(m.index + m[0].length);
      let cita = resto.match(RE_CITA);
      if (cita) {
        // sigue con "; 35:11" del mismo libro
        while (cita) {
          versos(b, +cita[1], cita[2]);
          resto = resto.slice(cita[0].length);
          const sep = resto.match(/^\s*;\s*(?=\d{1,3}:)/);
          if (!sep) break;
          resto = resto.slice(sep[0].length);
          cita = resto.match(RE_CITA);
        }
      } else if (UNO.includes(b)) {
        const u = resto.match(new RegExp('^' + V + '(?:\\s*,\\s*' + V + '(?!\\s*\\p{L}))*', 'u'));
        if (u) versos(b, 1, u[0]);
      } else if (libro.largo) {
        const u = resto.match(/^\d{1,3}(?![\d:])/);
        if (u) add(b, +u[0], 0, +u[0], 0);
      }
    }
    return res.concat(publicaciones(texto));
  }
  window.buscarTextos = buscar;

  const q = (s) => document.querySelector(s);
  function pintar() {
    const texto = q('#btexto').value, r = buscar(texto);
    q('#bcuenta').textContent = r.length ? r.length + (r.length === 1 ? ' referencia encontrada' : ' referencias encontradas')
      : texto.trim() ? 'No he encontrado ninguna cita ni referencia.' : '';
    q('#blista').innerHTML = r.map((x) => `<a class="ghost" href="${x.url}" target="_blank" rel="noopener">${x.etiqueta} ↗</a>`).join('');
  }
  q('#busc .hero p').textContent = 'Pega un texto y tendrás un enlace a cada cita bíblica y referencia de publicaciones en la Biblioteca en línea.';
  q('#btexto').addEventListener('input', pintar);
  q('#blimpiar').addEventListener('click', () => { q('#btexto').value = ''; pintar(); q('#btexto').focus(); });
})();
