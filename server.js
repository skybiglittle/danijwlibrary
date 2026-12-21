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

// Contraseña única (tus notas son privadas). Usuario: cualquiera.
const same = (a, b) => {
  const x = crypto.createHash('sha256').update(a).digest();
  const y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
};
app.use((req, res, next) => {
  const h = req.headers.authorization || '';
  const pass = h.startsWith('Basic ') ? Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':') : '';
  if (pass && same(pass, APP_PASSWORD)) return next();
  res.set('WWW-Authenticate', 'Basic realm="Mi cuaderno", charset="UTF-8"').status(401).send('Necesitas la contraseña.');
});

const SCHEMA = `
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

app.post('/api/import', upload.single('file'), async (req, res) => {
  try {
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

    const client = await pool.connect();
    try {
      await client.query('begin');
      await client.query(SCHEMA + webnotes.TABLE);
      await client.query('truncate items, marks, note_tags, tags, notes, media, meta, backups restart identity cascade');

      const cache = new Map();
      const saveMedia = async (p, mime) => {
        if (!p) return null;
        if (cache.has(p)) return cache.get(p);
        const e = zip.getEntry(p);
        if (!e) return null;
        const r = await client.query('insert into media(mime,name,data) values($1,$2,$3) returning id', [mime || 'image/jpeg', p, e.getData()]);
        cache.set(p, r.rows[0].id);
        return r.rows[0].id;
      };

      for (const n of notes)
        await client.query('insert into notes values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', [n.id, n.title, n.content, n.cr, n.verse, n.col, n.b, n.c, n.lt, n.ks]);
      for (const t of tags) await client.query('insert into tags values($1,$2)', [t.id, t.name]);
      for (const x of nt) await client.query('insert into note_tags values($1,$2) on conflict do nothing', [x.nid, x.tid]).catch(() => {});
      for (const m of marks)
        await client.query('insert into marks values($1,$2,$3,$4,$5,$6,$7,$8)', [m.id, m.col, m.b, m.c, m.lt, m.ks, m.v1, m.v2]);
      for (const it of items) {
        const big = await saveMedia(it.fp, it.mt);
        if (!big) continue;
        const thumb = (await saveMedia(it.th, 'image/jpeg')) || big;
        await client.query('insert into items values($1,$2,$3,$4,$5,$6)', [it.id, it.label, it.lista, it.pos, thumb, big]);
      }
      const fileName = Buffer.from(req.file.originalname || 'copia.jwlibrary', 'latin1').toString('utf8');
      await client.query('insert into backups(id,name,size,data) values(1,$1,$2,$3)', [fileName, req.file.size, req.file.buffer]);
      const um = man.userDataBackup || {};
      await client.query('insert into meta values($1,$2)', ['backup', JSON.stringify({ device: um.deviceName || null, saved: um.lastModifiedDate || man.creationDate || null, importedAt: new Date().toISOString(), fileName, fileSize: req.file.size, hasBackup: true })]);
      // las notas web que ya vienen en la copia dejan de estar pendientes
      await client.query('delete from web_notes where guid = any($1::text[])', [guids]);
      await client.query('commit');
    } catch (e) {
      await client.query('rollback');
      throw e;
    } finally {
      client.release();
    }
    res.json({ ok: true, notes: notes.length, marks: marks.length, images: items.length });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'No se pudo importar: ' + e.message });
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

app.get('/api/backup', async (req, res) => {
  try {
    await ensure();
    const r = await pool.query('select name,data from backups where id=1');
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
    res.json({ chapters: CHAPTERS, read: r.rows });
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

app.use(express.static(path.join(__dirname, 'public')));
ensure().catch(e => console.error('No se pudo preparar la base de datos:', e.message));
app.listen(PORT, () => console.log('Escuchando en el puerto ' + PORT));
