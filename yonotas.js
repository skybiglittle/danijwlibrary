// Notas y lienzo de la pestaña «Yo». Usa tablas propias; yo_items solo se LEE (para copiarlo).
const AdmZip = require('adm-zip');

module.exports = (app, { express, pool, yoTabla }) => {
  let lista;
  const preparar = () => (lista ||= (async () => {
    await yoTabla();
    await pool.query(`create table if not exists yo_notas (
      id serial primary key, titulo text not null, texto text not null default '', carpeta text not null default '',
      etiquetas text[] not null default '{}', rev int not null default 1, borrada boolean not null default false,
      creado timestamptz not null default now())`);
    await pool.query('create table if not exists yo_importadas (id int primary key)');
    await pool.query('create table if not exists yo_lienzo (id int primary key, data jsonb not null, rev int not null default 1)');
  })().catch(e => { lista = null; throw e; }));

  // Copia una sola vez cada elemento antiguo. Es una única sentencia: o se copia entero o nada.
  const importar = () => pool.query(`with n as (
      insert into yo_importadas(id) select id from yo_items on conflict do nothing returning id)
    insert into yo_notas(titulo, texto, etiquetas, creado)
    select y.titulo, y.texto || case when y.enlace <> '' then E'\\n\\n' || y.enlace else '' end, y.etiquetas, y.creado
    from yo_items y join n on n.id = y.id order by y.id`);

  const ruta = fn => async (req, res) => {
    try { await preparar(); res.set('Cache-Control', 'no-store'); await fn(req, res); }
    catch (e) { console.error(e); res.status(500).json({ error: 'No se pudo completar. Inténtalo de nuevo.' }); }
  };
  const json = express.json({ limit: '2mb' });
  const txt = (v, n) => String(v || '').slice(0, n);
  const vivas = async () => (await pool.query('select * from yo_notas where not borrada order by lower(titulo), id')).rows;
  const CHOQUE = { error: 'Se cambió en otro dispositivo. Copia lo que has escrito y recarga la página.' };

  app.get('/api/yo/notas', ruta(async (req, res) => { await importar(); res.json(await vivas()); }));

  app.post('/api/yo/notas', json, ruta(async (req, res) => {
    const b = req.body || {};
    const tags = [...new Set((Array.isArray(b.etiquetas) ? b.etiquetas : []).map(t => txt(t, 40).trim().replace(/^#/, '')).filter(Boolean))].slice(0, 20);
    const v = [txt(b.titulo, 200).trim() || 'Sin título', txt(b.texto, 200000), txt(b.carpeta, 100).trim(), tags];
    const r = b.id
      ? await pool.query('update yo_notas set titulo=$1, texto=$2, carpeta=$3, etiquetas=$4, rev=rev+1 where id=$5 and rev=$6 returning *', [...v, Number(b.id), Number(b.rev)])
      : await pool.query('insert into yo_notas(titulo, texto, carpeta, etiquetas) values($1,$2,$3,$4) returning *', v);
    if (!r.rows[0]) return res.status(409).json(CHOQUE);
    res.json(r.rows[0]);
  }));

  // Borrar solo oculta la nota: se puede recuperar.
  const marca = borrada => ruta(async (req, res) => {
    await pool.query('update yo_notas set borrada=$1 where id=$2', [borrada, Number(req.params.id) || 0]);
    res.json({ ok: true });
  });
  app.delete('/api/yo/notas/:id', marca(true));
  app.post('/api/yo/notas/:id/recuperar', json, marca(false));

  const lienzo = async () => (await pool.query('select data, rev from yo_lienzo where id=1')).rows[0] || { data: { cards: [], links: [] }, rev: 0 };
  app.get('/api/yo/lienzo', ruta(async (req, res) => res.json(await lienzo())));
  app.put('/api/yo/lienzo', json, ruta(async (req, res) => {
    const { data, rev } = req.body || {};
    if (!data || !Array.isArray(data.cards) || !Array.isArray(data.links)) return res.status(400).json({ error: 'Datos no válidos.' });
    const r = await pool.query(`insert into yo_lienzo values(1,$1,1) on conflict (id)
      do update set data=$1, rev=yo_lienzo.rev+1 where yo_lienzo.rev=$2 returning rev`, [JSON.stringify(data), Number(rev)]);
    if (!r.rows[0]) return res.status(409).json(CHOQUE);
    res.json(r.rows[0]);
  }));

  app.get('/api/yo/exportar.zip', ruta(async (req, res) => {
    await importar();
    const zip = new AdmZip(), usados = new Set();
    const limpio = s => s.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, '-').replace(/^\.+/, '').trim().slice(0, 100) || 'Sin título';
    const archivo = {};
    for (const n of await vivas()) {
      const base = (n.carpeta ? limpio(n.carpeta) + '/' : '') + limpio(n.titulo);
      let f = base + '.md';
      for (let i = 2; usados.has(f.toLowerCase()); i++) f = `${base} ${i}.md`;
      usados.add(f.toLowerCase()); archivo[n.id] = f;
      const cab = n.etiquetas.length ? `---\ntags:\n${n.etiquetas.map(t => '  - ' + JSON.stringify(t)).join('\n')}\n---\n\n` : '';
      zip.addFile(f, Buffer.from(cab + n.texto, 'utf8'));
    }
    const { data } = await lienzo();
    zip.addFile('Lienzo.canvas', Buffer.from(JSON.stringify({
      nodes: data.cards.map(c => ({ id: String(c.id), x: Math.round(c.x), y: Math.round(c.y), width: 200, height: 130,
        ...(archivo[c.note] ? { type: 'file', file: archivo[c.note] } : { type: 'text', text: String(c.t || '') }) })),
      edges: data.links.map(([a, b], i) => ({ id: 'e' + i, fromNode: String(a), toNode: String(b) })),
    })));
    res.attachment('mis-notas.zip').type('zip').send(zip.toBuffer());
  }));
};
