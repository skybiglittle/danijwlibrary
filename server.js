const express = require('express');
const multer = require('multer');
const AdmZip = require('adm-zip');
const initSqlJs = require('sql.js');
const { Pool } = require('pg');
const crypto = require('crypto');
const path = require('path');
const webnotes = require('./webnotes');

const { DATABASE_URL, APP_PASSWORD, PORT = 3000 } = process.env;
if (!DATABASE_URL || !APP_PASSWORD) {
  console.error('Faltan variables de entorno: DATABASE_URL y APP_PASSWORD.');
  process.exit(1);
}

const pool = new Pool({ connectionString: DATABASE_URL, max: 5 });
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 60 * 1024 * 1024 } });

app.get('/healthz', (req, res) => res.send('ok'));
// Icono y manifiesto sin contraseña: el móvil los pide al instalar la app y no contienen datos.
app.get(['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'],
  (req, res) => res.sendFile(path.join(__dirname, 'public', req.path)));

// Contraseña única (tus notas son privadas). Usuario: cualquiera.
const same = (a, b) => {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
};
// Al acertar la contraseña se deja una cookie para no volver a pedirla en ese dispositivo.
// El navegador la limita a 400 días, pero se renueva en cada visita. Cambiar APP_PASSWORD la anula.
const SESION = crypto.createHmac('sha256', APP_PASSWORD).update('sesion-cuaderno').digest('hex');
const recordar = (req, res) => res.cookie('sesion', SESION, {
  maxAge: 400 * 24 * 3600 * 1000,
  httpOnly: true,
  sameSite: 'lax',
  secure: req.secure || req.headers['x-forwarded-proto'] === 'https',
});
app.use((req, res, next) => {
  const cookie = /(?:^|;\s*)sesion=([0-9a-f]+)/.exec(req.headers.cookie || '');
  if (cookie && same(cookie[1], SESION)) { recordar(req, res); return next(); }
  const h = req.headers.authorization || '';
  const pass = h.startsWith('Basic ') ? Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':') : '';
  if (pass && same(pass, APP_PASSWORD)) { recordar(req, res); return next(); }
  res.set('WWW-Authenticate', 'Basic realm="Mi cuaderno", charset="UTF-8"').status(401).send('Necesitas la contraseña.');
});

const SCHEMA = `
create table if not exists info_edits (id int primary key, body text);
create table if not exists meta   (key text primary key, value jsonb not null);
create table if not exists media  (id serial primary key, mime text not null, name text, data bytea not null);
create table if not exists backups (id int primary key default 1, name text not null, size int, uploaded timestamptz default now(), data bytea not null);
create table if not exists notes  (id int primary key, title text, content text, created timestamptz, verse int, color int, book int, chapter int, loc_title text, key_symbol text);
create table if not exists tags   (id int primary key, name text not null);
create table if not exists note_tags (note_id int references notes(id) on delete cascade, tag_id int references tags(id) on delete cascade, primary key (note_id, tag_id));
create table if not exists marks  (id int primary key, color int, book int, chapter int, loc_title text, key_symbol text, v1 int, v2 int);
create table if not exists items  (id int primary key, label text, list_name text, pos int, thumb_media int references media(id), big_media int references media(id));
create table if not exists reading (book int not null, chapter int not null, read_at timestamptz not null default now(), primary key (book, chapter));
`;

// Crea las tablas una sola vez (evita carreras entre peticiones simultáneas).
let ready = null;
const ensure = () => ready || (ready = pool.query(SCHEMA + webnotes.TABLE).catch(e => { ready = null; throw e; }));

// Capítulos de cada uno de los 66 libros, en el orden de la Biblia (1.189 en total).
const CHAPTERS = [50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,
  28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];

function rows(db, sql) {
  const r = db.exec(sql)[0];
  return r ? r.values.map(v => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : [];
}

// Inserta en lotes. Las filas que ya existen y son iguales no se escriben.
async function upsert(client, table, cols, data) {
  const set = cols.map(c => `${c}=excluded.${c}`).join(',');
  const diff = `(${cols.map(c => 't.' + c)},null) is distinct from (${cols.map(c => 'excluded.' + c)},null)`;
  const total = { added: 0, updated: 0 };
  for (let i = 0; i < data.length; i += 1000) {
    const r = await client.query(
      `insert into ${table} as t (id,${cols}) select id,${cols} from jsonb_populate_recordset(null::${table}, $1::jsonb)
       on conflict (id) do update set ${set} where ${diff} returning (xmax = 0) as added`,
      [JSON.stringify(data.slice(i, i + 1000))]);
    for (const row of r.rows) total[row.added ? 'added' : 'updated']++;
  }
  return total;
}

// Avance de cada importación en curso, para la barra de progreso.
const progress = new Map();
app.get('/api/import/progress', (req, res) => res.set('Cache-Control', 'no-store').json(progress.get(req.query.id) || {}));

app.post('/api/import', upload.single('file'), async (req, res) => {
  const pid = String(req.query.pid || '');
  const step = (pct, paso) => { if (pid) progress.set(pid, { pct, paso }); };
  try {
    step(42, 'Leyendo la copia');
    if (!req.file) return res.status(400).json({ error: 'No llegó ningún archivo.' });
    const zip = new AdmZip(req.file.buffer);
    const dbEntry = zip.getEntry('userData.db');
    if (!dbEntry) return res.status(400).json({ error: 'El archivo no es una copia de JW Library (falta userData.db).' });
    const manEntry = zip.getEntry('manifest.json');
    const man = manEntry ? JSON.parse(manEntry.getData().toString('utf8')) : {};
    const SQL = await initSqlJs();
    const lite = new SQL.Database(new Uint8Array(dbEntry.getData()));

    const notes = rows(lite, `select n.NoteId id,n.Title title,n.Content content,n.Created cr,n.BlockIdentifier verse,u.ColorIndex col,l.BookNumber b,l.ChapterNumber c,l.Title lt,l.KeySymbol ks from Note n left join Location l on l.LocationId=n.LocationId left join UserMark u on u.UserMarkId=n.UserMarkId`);
    const tags = rows(lite, `select TagId id,Name name from Tag where Type=1`);
    const nt = rows(lite, `select NoteId nid,TagId tid from TagMap where NoteId is not null`);
    const marks = rows(lite, `select u.UserMarkId id,u.ColorIndex col,l.BookNumber b,l.ChapterNumber c,l.Title lt,l.KeySymbol ks,min(r.Identifier) v1,max(r.Identifier) v2 from UserMark u join Location l on l.LocationId=u.LocationId left join BlockRange r on r.UserMarkId=u.UserMarkId group by u.UserMarkId`);
    const items = rows(lite, `select p.PlaylistItemId id,p.Label label,p.ThumbnailFilePath th,i.FilePath fp,i.MimeType mt,(select t.Name from TagMap m join Tag t on t.TagId=m.TagId where m.PlaylistItemId=p.PlaylistItemId limit 1) lista,(select m.Position from TagMap m where m.PlaylistItemId=p.PlaylistItemId limit 1) pos from PlaylistItem p left join PlaylistItemIndependentMediaMap x on x.PlaylistItemId=p.PlaylistItemId left join IndependentMedia i on i.IndependentMediaId=x.IndependentMediaId`);
    const guids = rows(lite, 'select Guid g from Note').map(x => x.g);
    lite.close();

    const counts = { ok: true, notes: notes.length, marks: marks.length, images: items.length, newNotes: 0, updatedNotes: 0 };
    const client = await pool.connect();
    try {
      await client.query('begin');
      // una importación a la vez
      step(50, 'Preparando la base de datos');
      await client.query('select pg_advisory_xact_lock(727001)');
      await client.query(SCHEMA + webnotes.TABLE);

      // si es exactamente el mismo archivo que ya está guardado, no hay nada que hacer
      const md5 = crypto.createHash('md5').update(req.file.buffer).digest('hex');
      if ((await client.query('select 1 from backups where id=(select max(id) from backups) and md5(data)=$1', [md5])).rowCount) {
        await client.query('commit');
        return res.json({ ...counts, unchanged: true });
      }

      // si la copia es más antigua que la guardada, se pregunta antes de tocar nada
      if (req.query.force !== '1') {
        const prev = (await client.query(`select value from meta where key='backup'`)).rows[0]?.value.saved;
        const nueva = man.userDataBackup?.lastModifiedDate || man.creationDate;
        if (Date.parse(nueva) < Date.parse(prev)) {
          await client.query('rollback');
          return res.status(409).json({ error: 'Esta copia es más antigua que la guardada.', older: true, nueva, guardada: prev });
        }
      }

      step(55, `Guardando ${notes.length} notas`);
      // quita lo que ya no está en la copia (notas, etiquetas, subrayados, listas)
      const prune = (table, list) => client.query(`delete from ${table} where not (id = any($1::int[]))`, [list.map(x => x.id)]);
      await prune('notes', notes);
      await prune('tags', tags);
      await prune('marks', marks);

      const n = await upsert(client, 'notes', ['title', 'content', 'created', 'verse', 'color', 'book', 'chapter', 'loc_title', 'key_symbol'],
        notes.map(x => ({ id: x.id, title: x.title, content: x.content, created: x.cr, verse: x.verse, color: x.col, book: x.b, chapter: x.c, loc_title: x.lt, key_symbol: x.ks })));
      counts.newNotes = n.added;
      counts.updatedNotes = n.updated;
      step(68, 'Guardando etiquetas y subrayados');
      await upsert(client, 'tags', ['name'], tags);
      await upsert(client, 'marks', ['color', 'book', 'chapter', 'loc_title', 'key_symbol', 'v1', 'v2'],
        marks.map(x => ({ id: x.id, color: x.col, book: x.b, chapter: x.c, loc_title: x.lt, key_symbol: x.ks, v1: x.v1, v2: x.v2 })));

      // etiquetas de cada nota: solo se tocan las que cambian
      const links = JSON.stringify(nt);
      await client.query('delete from note_tags where (note_id, tag_id) not in (select nid, tid from jsonb_to_recordset($1::jsonb) as x(nid int, tid int) where nid is not null and tid is not null)', [links]);
      await client.query('insert into note_tags select x.nid, x.tid from jsonb_to_recordset($1::jsonb) as x(nid int, tid int) join notes n on n.id = x.nid join tags t on t.id = x.tid on conflict do nothing', [links]);

      // imágenes: las que ya están guardadas (mismo nombre y contenido) no se vuelven a subir
      const saved = new Map((await client.query('select id, name, md5(data) h from media')).rows.map(r => [r.name + ':' + r.h, r.id]));
      const cache = new Map();
      const saveMedia = async (p, mime) => {
        if (!p) return null;
        if (cache.has(p)) return cache.get(p);
        const e = zip.getEntry(p);
        if (!e) return null;
        const data = e.getData();
        let id = saved.get(p + ':' + crypto.createHash('md5').update(data).digest('hex'));
        if (!id) id = (await client.query('insert into media(mime,name,data) values($1,$2,$3) returning id', [mime || 'image/jpeg', p, data])).rows[0].id;
        cache.set(p, id);
        return id;
      };

      const list = [];
      for (const [i, it] of items.entries()) {
        step(75 + Math.round(i / items.length * 17), `Guardando imagen ${i + 1} de ${items.length}`);
        const big = await saveMedia(it.fp, it.mt);
        if (!big) continue;
        const thumb = (await saveMedia(it.th, 'image/jpeg')) || big;
        list.push({ id: it.id, label: it.label, list_name: it.lista, pos: it.pos, thumb_media: thumb, big_media: big });
      }
      await prune('items', list);
      await upsert(client, 'items', ['label', 'list_name', 'pos', 'thumb_media', 'big_media'], list);
      await client.query('delete from media m where not exists (select 1 from items i where i.thumb_media = m.id or i.big_media = m.id)');

      step(93, 'Guardando la copia');
      const fileName = Buffer.from(req.file.originalname || 'copia.jwlibrary', 'latin1').toString('utf8');
      await client.query('insert into backups(id,name,size,data) select coalesce(max(id),0)+1, $1::text, $2::int, $3::bytea from backups', [fileName, req.file.size, req.file.buffer]);
      // se conservan las 3 últimas
      await client.query('delete from backups where id not in (select id from backups order by id desc limit 3)');
      const um = man.userDataBackup || {};
      await client.query('insert into meta values($1,$2) on conflict (key) do update set value=excluded.value', ['backup', JSON.stringify({ device: um.deviceName || null, saved: um.lastModifiedDate || man.creationDate || null, importedAt: new Date().toISOString(), fileName, fileSize: req.file.size, hasBackup: true })]);
      // las notas web que ya vienen en la copia dejan de estar pendientes
      await client.query('delete from web_notes where guid = any($1::text[])', [guids]);
      step(98, 'Terminando');
      await client.query('commit');
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
    res.json(counts);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'No se pudo importar: ' + e.message });
  } finally {
    progress.delete(pid);
  }
});

app.get('/api/data', async (req, res) => {
  try {
    await ensure();
    const meta = (await pool.query(`select value from meta where key='backup'`)).rows[0];
    if (!meta) return res.json({ empty: true });
    const q = async (s) => (await pool.query(s)).rows;
    const notes = await q(`select id,title,content,created cr,verse,color col,book b,chapter c,loc_title lt,key_symbol ks from notes order by created desc`);
    const web = await q(`select id,guid,title,content,created cr,verse,book b,chapter c,tags from web_notes order by created desc`);
    const nt = await q(`select nt.note_id nid,t.id tid,t.name from note_tags nt join tags t on t.id=nt.tag_id`);
    notes.forEach(n => (n.tags = nt.filter(x => x.nid === n.id).map(x => ({ tid: x.tid, name: x.name }))));
    const tags = await q(`select t.id,t.name,count(*)::int n from tags t join note_tags nt on nt.tag_id=t.id group by t.id order by n desc,t.name`);
    const marks = await q(`select id,color col,book b,chapter c,loc_title lt,key_symbol ks,v1,v2 from marks order by book,chapter,v1`);
    const items = (await q(`select id,label,list_name lista,thumb_media th,big_media bg from items order by pos nulls last,id`))
      .map(i => ({ id: i.id, label: i.label, lista: i.lista, thumb: '/api/media/' + i.th, big: '/api/media/' + i.bg }));
    for (const w of [...web].reverse()) {
      const wt = w.tags.map(name => {
        let t = tags.find(x => x.name === name);
        if (t) t.n++; else tags.push((t = { id: -(tags.length + 1), name, n: 1 }));
        return { tid: t.id, name };
      });
      notes.unshift({ ...w, id: -w.id, tags: wt });
    }
    notes.sort((a, b) => new Date(b.cr || 0) - new Date(a.cr || 0));
    res.json({ meta: meta.value, notes, tags, marks, items });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/backups', async (req, res) => {
  try {
    await ensure();
    res.json((await pool.query('select id, name, size, uploaded from backups order by id desc')).rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/backup', async (req, res) => {
  try {
    await ensure();
    const r = await pool.query('select name,data from backups where $1::int = 0 or id = $1::int order by id desc limit 1', [parseInt(req.query.id, 10) || 0]);
    if (!r.rows[0]) return res.status(404).send('Todavía no hay ninguna copia guardada.');
    const web = req.query.original ? [] : (await pool.query('select * from web_notes order by id')).rows;
    res.set('Content-Type', 'application/octet-stream')
      .set('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(web.length ? r.rows[0].name.replace(/(\.jwlibrary)?$/i, '_con_notas.jwlibrary') : r.rows[0].name))
      .send(web.length ? await webnotes.addToBackup(r.rows[0].data, web) : r.rows[0].data);
  } catch (e) {
    console.error(e);
    res.sendStatus(500);
  }
});

app.get('/api/media/:id', async (req, res) => {
  try {
    const r = await pool.query('select mime,data from media where id=$1', [parseInt(req.params.id, 10) || 0]);
    if (!r.rows[0]) return res.sendStatus(404);
    res.set('Content-Type', r.rows[0].mime).set('Cache-Control', 'private, max-age=86400').send(r.rows[0].data);
  } catch (e) {
    res.sendStatus(500);
  }
});

webnotes.routes(app, pool, ensure, CHAPTERS);

// ---- Lectura de la Biblia ----
// Tabla "reading" aparte: la importación de copias NO la toca, así que tu progreso se conserva.
app.get('/api/reading', async (req, res) => {
  try {
    await ensure();
    const r = await pool.query('select book, chapter, read_at from reading order by book, chapter');
    const plan = (await pool.query(`select value from meta where key='plan'`)).rows[0]?.value.fin || null;
    res.json({ chapters: CHAPTERS, read: r.rows, plan });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// Fecha en la que quieres terminar la Biblia (vacía = sin plan).
app.post('/api/plan', express.json({ limit: '1kb' }), async (req, res) => {
  try {
    await ensure();
    const fin = String(req.body?.fin || '');
    if (fin && !/^\d{4}-\d{2}-\d{2}$/.test(fin)) return res.status(400).json({ error: 'Fecha no válida.' });
    await pool.query(`insert into meta values('plan',$1) on conflict (key) do update set value=excluded.value`, [JSON.stringify({ fin })]);
    res.json({ fin });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/reading', express.json({ limit: '100kb' }), async (req, res) => {
  try {
    await ensure();
    const { book, chapters, read } = req.body || {};
    const b = Number(book);
    if (!Number.isInteger(b) || b < 1 || b > 66) return res.status(400).json({ error: 'Libro no válido.' });
    const max = CHAPTERS[b - 1];
    const chs = [...new Set((Array.isArray(chapters) ? chapters : []).map(Number))].filter(c => Number.isInteger(c) && c >= 1 && c <= max);
    if (!chs.length) return res.status(400).json({ error: 'Capítulos no válidos.' });
    if (read) await pool.query('insert into reading(book, chapter) select $1::int, unnest($2::int[]) on conflict do nothing', [b, chs]);
    else await pool.query('delete from reading where book = $1::int and chapter = any($2::int[])', [b, chs]);
    const r = await pool.query('select chapter, read_at from reading where book = $1::int order by chapter', [b]);
    res.json({ book: b, read: r.rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// Referencia a un artículo ("it-1 “Arqueología” párrs. 36-37"): busca su número en la
// Biblioteca en línea y lleva al párrafo. Si no lo encuentra, abre la búsqueda normal.
const articulos = new Map();
const limpiar = (s) => s.replace(/<[^>]*>/g, '').replace(/&nbsp;|\s+/g, ' ').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
app.get('/api/ref', async (req, res) => {
  const titulo = String(req.query.t || '').slice(0, 100);
  const enciclopedia = /^it-[12]$/.test(req.query.libro);
  const wol = 'https://wol.jw.org/es/wol/';
  const clave = (enciclopedia ? 'it:' : '') + limpiar(titulo);
  let id = articulos.get(clave);
  if (!id) {
    try {
      const r = await fetch(wol + 's/r4/lp-s?p=par&q=' + encodeURIComponent(titulo) + (enciclopedia ? '&fc%5B%5D=it' : ''),
        { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'es' }, signal: AbortSignal.timeout(8000) });
      const html = await r.text();
      for (const m of html.matchAll(/<a\b[^>]*href="[^"]*\/wol\/d\/r4\/lp-s\/(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
        if (limpiar(m[2]) === limpiar(titulo)) { id = m[1]; articulos.set(clave, id); break; }
      }
      if (!id) console.warn('Referencia sin artículo:', titulo, r.status);
    } catch (e) {
      console.warn('No se pudo consultar la Biblioteca en línea:', e.message);
    }
  }
  if (!id) return res.redirect(wol + 'l/r4/lp-s?q=' + encodeURIComponent(titulo));
  const p = String(req.query.p || '').match(/^(\d{1,3})(?:-(\d{1,3}))?$/);
  // la web numera uno por delante (cuenta el título): el párrafo 36 es h=37
  const marca = p ? '#h=' + (p[2] ? `${+p[1] + 1}:0-${+p[2] + 1}:0` : +p[1] + 1) : '';
  res.redirect(wol + 'd/r4/lp-s/' + id + marca);
});

// Transcripción de un vídeo de jw.org: pide sus datos y devuelve el archivo de subtítulos.
app.get('/api/transcripcion', async (req, res) => {
  const fallo = (codigo, error) => res.status(codigo).json({ error });
  let enlace;
  try { enlace = new URL(String(req.query.url)); } catch (e) { return fallo(400, 'Eso no parece un enlace.'); }
  // vale el enlace de "Compartir" (?lank=) y el de la barra de direcciones (#es/mediaitems/…/pub-…_VIDEO)
  const barra = enlace.hash.match(/^#([a-z-]+)\/mediaitems\/(?:[^/]+\/)*((?:pub|docid)-[\w-]+)\/?$/i);
  const lank = enlace.searchParams.get('lank') || barra?.[2] || '';
  const idiomas = { es: 'S', en: 'E', pt: 'T', 'pt-pt': 'TPO', fr: 'F', it: 'I', de: 'X', ca: 'AN' };
  const idioma = enlace.searchParams.get('wtlocale') || (barra ? idiomas[barra[1].toLowerCase()] : 'S') || '';
  if (!/^[\w-]{3,80}$/.test(lank) || !/^[A-Z0-9]{1,5}$/.test(idioma)) return fallo(400, 'No reconozco ese enlace. Prueba con el del botón “Compartir” del vídeo.');
  try {
    const pedir = (u) => fetch(u, { signal: AbortSignal.timeout(10000) });
    const r = await pedir(`https://b.jw-cdn.org/apis/mediator/v1/media-items/${idioma}/${lank}?clientType=www`);
    const video = r.ok ? (await r.json()).media?.[0] : null;
    if (!video) return fallo(404, 'No encuentro ese vídeo.');
    const sub = video.files?.find((f) => f.subtitles?.url)?.subtitles.url;
    if (!sub) return fallo(404, 'Este vídeo no tiene subtítulos.');
    const host = new URL(sub).hostname;
    if (!/(^|\.)(jw-cdn\.org|jw\.org)$/.test(host)) return fallo(502, 'Los subtítulos vienen de una dirección inesperada.');
    const s = await pedir(sub);
    if (!s.ok) return fallo(502, 'No se pudieron descargar los subtítulos.');
    res.json({ titulo: video.title || lank, vtt: await s.text(), enlace: `https://www.jw.org/finder?srcid=share&wtlocale=${idioma}&lank=${lank}` });
  } catch (e) {
    console.warn('Transcripción:', e.message);
    fallo(502, 'No se pudo consultar jw.org. Inténtalo de nuevo.');
  }
});

// Lista de los vídeos de una sección (…#es/categories/VODPgmEvtMorningWorship).
app.get('/api/categoria', async (req, res) => {
  const fallo = (codigo, error) => res.status(codigo).json({ error });
  const m = String(req.query.url).match(/#([a-z-]+)\/categories\/([\w-]{2,80})\/?$/i);
  const idiomas = { es: 'S', en: 'E', pt: 'T', 'pt-pt': 'TPO', fr: 'F', it: 'I', de: 'X', ca: 'AN' };
  const idioma = m && idiomas[m[1].toLowerCase()];
  if (!idioma) return fallo(400, 'No reconozco el enlace de esa sección.');
  try {
    const videos = [], secciones = [];
    let nombre = m[2];
    for (let offset = 0; offset < 2000; offset += 100) {
      const r = await fetch(`https://b.jw-cdn.org/apis/mediator/v1/categories/${idioma}/${m[2]}?detailed=1&clientType=www&limit=100&offset=${offset}`, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) return fallo(404, 'No encuentro esa sección.');
      const j = await r.json();
      const c = j.category || {};
      nombre = c.name || nombre;
      if (!offset) (c.subcategories || []).forEach((s) => secciones.push({ titulo: s.name || s.key, url: `https://www.jw.org/es/biblioteca/videos/#${m[1]}/categories/${s.key}` }));
      (c.media || []).forEach((v) => videos.push({ titulo: v.title, enlace: `https://www.jw.org/finder?srcid=share&wtlocale=${idioma}&lank=${v.languageAgnosticNaturalKey}` }));
      if (!(c.media || []).length || videos.length >= (j.pagination?.totalCount || 0)) break;
    }
    res.json({ nombre, videos, secciones });
  } catch (e) {
    console.warn('Sección:', e.message);
    fallo(502, 'No se pudo consultar jw.org. Inténtalo de nuevo.');
  }
});

// Catálogo de vídeos (pestaña "Vídeos"). Solo títulos y miniaturas, pedidos cuando se abre una sección.
const cacheVideos = new Map(); // sección -> { hasta, datos }
async function seccionVideos(clave) {
  const guardada = cacheVideos.get(clave);
  if (guardada && guardada.hasta > Date.now()) return guardada.datos;
  const videos = [], secciones = [];
  let nombre = clave;
  for (let offset = 0; offset < 3000; offset += 100) {
    const r = await fetch(`https://b.jw-cdn.org/apis/mediator/v1/categories/S/${clave}?detailed=1&clientType=www&limit=100&offset=${offset}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('jw.org respondió ' + r.status);
    const j = await r.json();
    const c = j.category || {};
    nombre = c.name || nombre;
    if (!offset) (c.subcategories || []).forEach((s) => secciones.push({ clave: s.key, nombre: s.name || s.key }));
    const media = c.media || [];
    media.forEach((v) => {
      if (v.type === 'audio') return;
      const img = v.images || {};
      const foto = img.lss || img.wss || img.lsr || img.pnr || img.sqr || {};
      videos.push({
        lank: v.languageAgnosticNaturalKey, titulo: v.title, fecha: v.firstPublished || '',
        segundos: v.duration || 0, duracion: v.durationFormattedMinSec || '', foto: foto.md || foto.lg || foto.sm || '',
      });
    });
    if (!media.length || offset + media.length >= (j.pagination?.totalCount || 0)) break;
  }
  const datos = { nombre, secciones, videos };
  cacheVideos.set(clave, { hasta: Date.now() + 3600000, datos });
  return datos;
}

// Todos los vídeos de una sección y de sus subsecciones, sin repetidos
async function todosLosVideos(clave) {
  const vistos = new Set(), videos = new Map();
  let cola = [clave], fallos = 0, nombre = '';
  while (cola.length && vistos.size < 300) {
    const lote = cola.splice(0, 4).filter((k) => !vistos.has(k));
    lote.forEach((k) => vistos.add(k));
    const res = await Promise.allSettled(lote.map(seccionVideos));
    res.forEach((x, i) => {
      if (x.status === 'rejected') { fallos++; return; }
      if (lote[i] === clave) nombre = x.value.nombre;
      x.value.videos.forEach((v) => videos.set(v.lank, v));
      cola.push(...x.value.secciones.map((s) => s.clave));
    });
  }
  return { nombre, secciones: [], videos: [...videos.values()], fallos: fallos + (cola.length ? 1 : 0) };
}

app.get('/api/videos', async (req, res) => {
  const clave = String(req.query.cat || 'VideoOnDemand');
  if (!/^[\w-]{2,80}$/.test(clave)) return res.status(400).json({ error: 'Sección no válida.' });
  try {
    const d = req.query.todos === '1' ? await todosLosVideos(clave) : await seccionVideos(clave);
    if (req.query.todos === '1' && !d.videos.length) throw new Error('sin vídeos');
    res.json(d);
  } catch (e) {
    console.warn('Vídeos:', e.message);
    res.status(502).json({ error: 'No se pudo consultar jw.org. Inténtalo de nuevo.' });
  }
});

// Apartado Información: solo se guardan los textos que cambies (body null = borrado).
app.get('/api/info', async (req, res) => {
  try { await ensure(); res.set('Cache-Control', 'no-store').json((await pool.query('select id, body from info_edits')).rows); }
  catch (e) { console.error(e); res.status(500).json({ error: 'No se pudieron leer tus cambios.' }); }
});
app.post('/api/info', express.json({ limit: '2mb' }), async (req, res) => {
  const { id, body, reset } = req.body || {};
  if (!Number.isInteger(id) || id < 0 || id > 100000 || !(body === null || body === undefined || typeof body === 'string'))
    return res.status(400).json({ error: 'Datos no válidos.' });
  try {
    await ensure();
    if (reset) await pool.query('delete from info_edits where id=$1', [id]);
    else await pool.query('insert into info_edits values($1,$2) on conflict (id) do update set body=excluded.body', [id, body]);
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'No se pudo guardar.' }); }
});

// Página «Yo»: tabla y etiquetas propias, separadas de las de JW.
let yoLista;
const yoTabla = () => (yoLista ||= pool.query(`create table if not exists yo_items (
  id serial primary key, titulo text not null, texto text not null default '', enlace text not null default '',
  etiquetas text[] not null default '{}', creado timestamptz not null default now())`).catch(e => { yoLista = null; throw e; }));
const yo = fn => async (req, res) => {
  try { await yoTabla(); await fn(req, res); }
  catch (e) { console.error(e); res.status(500).json({ error: 'No se pudo completar. Inténtalo de nuevo.' }); }
};
app.get('/api/yo', yo(async (req, res) =>
  res.set('Cache-Control', 'no-store').json((await pool.query('select * from yo_items order by creado desc, id desc')).rows)));
app.post('/api/yo', express.json({ limit: '100kb' }), yo(async (req, res) => {
  const b = req.body || {}, txt = (v, n) => String(v || '').trim().slice(0, n);
  const tags = [...new Set((Array.isArray(b.etiquetas) ? b.etiquetas : []).map(t => txt(t, 40)).filter(Boolean))].slice(0, 20);
  const v = [txt(b.titulo, 200), txt(b.texto, 20000), txt(b.enlace, 1000), tags];
  if (!v[0]) return res.status(400).json({ error: 'Ponle un título.' });
  if (b.id) await pool.query('update yo_items set titulo=$1, texto=$2, enlace=$3, etiquetas=$4 where id=$5', [...v, Number(b.id) || 0]);
  else await pool.query('insert into yo_items(titulo, texto, enlace, etiquetas) values($1,$2,$3,$4)', v);
  res.json({ ok: true });
}));
app.delete('/api/yo/:id', yo(async (req, res) => {
  await pool.query('delete from yo_items where id=$1', [Number(req.params.id) || 0]);
  res.json({ ok: true });
}));

require('./yonotas')(app, { express, pool, yoTabla });
app.get('/yo.html', (req, res) => res.redirect('/#yo'));
app.use(express.static(path.join(__dirname, 'public')));
ensure().catch(e => console.error('No se pudo preparar la base de datos:', e.message));
app.listen(PORT, () => console.log('Escuchando en el puerto ' + PORT));
