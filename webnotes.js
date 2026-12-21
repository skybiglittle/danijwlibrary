// Notas escritas desde la web: se guardan aparte y se añaden a la copia al descargarla.
const express = require('express');
const AdmZip = require('adm-zip');
const initSqlJs = require('sql.js');
const crypto = require('crypto');

const TABLE = `create table if not exists web_notes (id serial primary key, guid text unique not null, title text, content text, book int, chapter int, verse int, tags jsonb not null default '[]', created timestamptz not null default now())`;
const iso = (d) => new Date(d).toISOString().replace(/\.\d+Z$/, 'Z');

async function addToBackup(buffer, notes) {
  const zip = new AdmZip(buffer);
  const SQL = await initSqlJs();
  const db = new SQL.Database(new Uint8Array(zip.getEntry('userData.db').getData()));
  const one = (sql, p) => db.exec(sql, p)[0]?.values[0][0];
  for (const n of notes) {
    if (one('select 1 from Note where Guid=?', [n.guid])) continue;
    let loc = null;
    if (n.book) {
      // 'nwtsty' y MepsLanguage 1 = Biblia de estudio en español, como en tu copia
      const find = () => one(`select LocationId from Location where BookNumber=? and ChapterNumber=? and KeySymbol='nwtsty' and MepsLanguage=1 and Type=0`, [n.book, n.chapter]);
      loc = find();
      if (!loc) {
        db.run(`insert into Location(BookNumber,ChapterNumber,KeySymbol,MepsLanguage,Type,Title) values(?,?,'nwtsty',1,0,'')`, [n.book, n.chapter]);
        loc = find();
      }
    }
    const t = iso(n.created);
    db.run('insert into Note(Guid,LocationId,Title,Content,LastModified,Created,BlockType,BlockIdentifier) values(?,?,?,?,?,?,?,?)',
      [n.guid, loc ?? null, n.title, n.content, t, t, n.verse ? 2 : 0, n.verse || null]);
    const noteId = one('select NoteId from Note where Guid=?', [n.guid]);
    for (const name of n.tags) {
      db.run('insert or ignore into Tag(Type,Name) values(1,?)', [name]);
      const tag = one('select TagId from Tag where Type=1 and Name=?', [name]);
      db.run('insert or ignore into TagMap(NoteId,TagId,Position) values(?,?,(select coalesce(max(Position),-1)+1 from TagMap where TagId=?))', [noteId, tag, tag]);
    }
  }
  const now = iso(Date.now());
  db.run('update LastModified set LastModified=?', [now]);
  const data = Buffer.from(db.export());
  db.close();
  const man = JSON.parse(zip.getEntry('manifest.json').getData().toString('utf8'));
  man.userDataBackup.hash = crypto.createHash('sha256').update(data).digest('hex');
  man.userDataBackup.lastModifiedDate = now.replace('Z', '+00:00');
  zip.updateFile('userData.db', data);
  zip.updateFile('manifest.json', Buffer.from(JSON.stringify(man)));
  return zip.toBuffer();
}

function routes(app, pool, ensure) {
  const wrap = (fn) => async (req, res) => {
    try { await ensure(); await fn(req, res); } catch (e) { console.error(e); res.status(500).json({ error: e.message }); }
  };
  app.post('/api/notes', express.json({ limit: '200kb' }), wrap(async (req, res) => {
    const b = req.body || {};
    const title = String(b.title || '').trim().slice(0, 300);
    const content = String(b.content || '').trim();
    const [book, chapter, verse] = [b.book, b.chapter, b.verse].map((x) => parseInt(x, 10) || null);
    if (!title && !content) return res.status(400).json({ error: 'La nota está vacía.' });
    if (book && (book < 1 || book > 66 || !chapter || chapter < 1 || chapter > 150)) return res.status(400).json({ error: 'Indica un capítulo válido.' });
    const tags = [...new Set(String(b.tags || '').split(',').map((t) => t.trim()).filter(Boolean))];
    await pool.query('insert into web_notes(guid,title,content,book,chapter,verse,tags) values($1,$2,$3,$4,$5,$6,$7)',
      [crypto.randomUUID(), title, content, book, book && chapter, book && verse, JSON.stringify(tags)]);
    res.json({ ok: true });
  }));
  app.delete('/api/notes/:id', wrap(async (req, res) => {
    await pool.query('delete from web_notes where id=$1', [parseInt(req.params.id, 10) || 0]);
    res.json({ ok: true });
  }));
}

module.exports = { TABLE, addToBackup, routes };
