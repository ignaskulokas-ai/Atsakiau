/* Atsakau – serveris: praleisti skambučiai -> SMS -> AI pokalbis -> administravimas */
const express = require('express'), crypto = require('crypto'), path = require('path'), fs = require('fs');
const { DatabaseSync } = require('node:sqlite'); // įmontuota Node, nereikia diegti
const E = process.env, PORT = E.PORT || 3000, DIR = E.DATA_DIR || '.';
const GEMINI_MODEL = E.GEMINI_MODEL || 'gemini-2.5-flash';
const BASE = (E.BASE_URL || '').replace(/\/$/, '');
const CARRIERS = ['Bitė', 'Tele2', 'Telia'];
const MODE_AI = 'Automatinis SMS + AI pokalbis', MODE_OWNER = 'Tik pranešti savininkui';

fs.mkdirSync(DIR, { recursive: true });
const db = new DatabaseSync(path.join(DIR, 'atsakau.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS biz(id INTEGER PRIMARY KEY, name TEXT, number TEXT UNIQUE, owner TEXT, sim TEXT, sub TEXT, pay TEXT, descr TEXT, prices TEXT, mode TEXT, tpl TEXT);
CREATE TABLE IF NOT EXISTS msg(id INTEGER PRIMARY KEY, biz INTEGER, phone TEXT, dir TEXT, body TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS contact(biz INTEGER, phone TEXT, carrier TEXT, stopped INTEGER DEFAULT 0, PRIMARY KEY(biz, phone));
CREATE INDEX IF NOT EXISTS msg_i ON msg(biz, phone, id);`);

for (const q of ["ALTER TABLE biz ADD COLUMN token TEXT", "ALTER TABLE contact ADD COLUMN status TEXT DEFAULT 'Naujas'"]) { try { db.exec(q); } catch (e) { /* stulpelis jau yra */ } }
const newToken = () => crypto.randomBytes(12).toString('hex');
db.prepare('SELECT id FROM biz WHERE token IS NULL').all().forEach(r => db.prepare('UPDATE biz SET token=? WHERE id=?').run(newToken(), r.id));

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
const xml = (s = '') => `<?xml version="1.0" encoding="UTF-8"?><Response>${s}</Response>`;

/* ---------- Twilio pagalbinės funkcijos ---------- */
function twilioOk(req) { // patikrina, kad užklausa tikrai iš Twilio
  if (!E.TWILIO_TOKEN || !BASE) return false;
  const s = BASE + req.originalUrl + Object.keys(req.body).sort().map(k => k + req.body[k]).join('');
  const h = crypto.createHmac('sha1', E.TWILIO_TOKEN).update(s).digest('base64');
  const g = req.get('X-Twilio-Signature') || '';
  return g.length === h.length && crypto.timingSafeEqual(Buffer.from(g), Buffer.from(h));
}
const tw = (u, o = {}) => fetch(u, { ...o, headers: { Authorization: 'Basic ' + Buffer.from(E.TWILIO_SID + ':' + E.TWILIO_TOKEN).toString('base64') } });
const log = (b, phone, dir, body) => db.prepare('INSERT INTO msg(biz,phone,dir,body,ts) VALUES(?,?,?,?,?)').run(b, phone, dir, body, Date.now());
const DRY = E.DRY_RUN === '1'; // testavimo režimas: SMS nesiunčiami, Twilio nereikalingas, nieko nekainuoja
async function sms(b, to, body, logIt = true) {
  if (DRY) { if (logIt) log(b.id, to, 'out', body); return; }
  const r = await tw(`https://api.twilio.com/2010-04-01/Accounts/${E.TWILIO_SID}/Messages.json`, { method: 'POST', body: new URLSearchParams({ To: to, From: b.number, Body: body }) });
  if (!r.ok) { console.error('SMS klaida', r.status, await r.text()); return; }
  if (logIt) log(b.id, to, 'out', body);
}
async function carrier(b, phone) { // operatorius nustatomas vieną kartą per numerį
  const c = db.prepare('SELECT * FROM contact WHERE biz=? AND phone=?').get(b.id, phone);
  if (c) return c;
  let name = 'Nežinomas';
  if (!DRY) {
    try {
      const r = await tw('https://lookups.twilio.com/v2/PhoneNumbers/' + encodeURIComponent(phone) + '?Fields=line_type_intelligence');
      const j = await r.json();
      name = (j.line_type_intelligence && j.line_type_intelligence.carrier_name) || name;
    } catch (e) { console.error('Lookup klaida', e.message); }
  }
  db.prepare('INSERT OR IGNORE INTO contact(biz,phone,carrier) VALUES(?,?,?)').run(b.id, phone, name);
  return { biz: b.id, phone, carrier: name, stopped: 0 };
}
const bizByNum = n => db.prepare('SELECT * FROM biz WHERE number=?').get(n);

/* ---------- AI atsakymas (Google Gemini) ---------- */
async function ai(b, ms) {
  const sys = `Esi įmonės „${b.name}“ SMS asistentas. Rašyk TIK lietuviškai, trumpai (iki 300 simbolių), mandagiai.
Įmonės aprašymas:\n${b.descr}\nPaslaugos ir kainos:\n${b.prices}\n
Taisyklės: kainas ir paslaugas minėk tik iš šio sąrašo ir niekada nieko neišsigalvok; jei nežinai, sakyk, kad savininkas pasakys paskambinęs. Paeiliui išsiaiškink: kokios paslaugos reikia, kliento vardą, patogų laiką. Kai turi visus tris, padėkok, pasakyk, kad savininkas netrukus perskambins, ir pačioje pabaigoje pridėk žymą [PERDUOTI].`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': E.GEMINI_API_KEY || '', 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: sys }] },
      contents: ms.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: 1000 }
    })
  });
  const j = await r.json();
  const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
  if (!parts) console.error('AI klaida', JSON.stringify(j));
  return parts ? parts.map(p => p.text || '').join('') : '';
}

/* ---------- Pagrindinė logika (naudoja ir Twilio, ir testavimas) ---------- */
async function onMissed(b, from) {
  log(b.id, from, 'call', 'Praleistas skambutis');
  const c = await carrier(b, from);
  if (c.stopped) return;
  if (b.mode === MODE_OWNER) { if (b.owner) await sms(b, b.owner, 'Praleistas skambutis iš ' + from, false); return; }
  await sms(b, from, b.tpl.replace(/\{business_name\}/g, b.name));
}
async function onSms(b, from, text) {
  log(b.id, from, 'in', text);
  const c = await carrier(b, from);
  if (/^(stop|atsisakau)\b/i.test(text)) { db.prepare('UPDATE contact SET stopped=1 WHERE biz=? AND phone=?').run(b.id, from); return; }
  if (c.stopped) return;
  if (b.mode !== MODE_AI) { if (b.owner) await sms(b, b.owner, `Žinutė iš ${from}: ${text}`, false); return; }
  const hist = db.prepare("SELECT dir,body FROM msg WHERE biz=? AND phone=? AND dir IN('in','out') ORDER BY id DESC LIMIT 14").all(b.id, from).reverse();
  const ms = [];
  for (const m of hist) { // reikia kintančių user/assistant žinučių
    const role = m.dir === 'in' ? 'user' : 'assistant';
    if (ms.length && ms[ms.length - 1].role === role) ms[ms.length - 1].content += '\n' + m.body; else ms.push({ role, content: m.body });
  }
  if (ms[0].role !== 'user') ms.unshift({ role: 'user', content: '(klientas skambino ir nesulaukė atsakymo)' });
  let reply = (await ai(b, ms)).trim();
  if (!reply) return;
  const done = reply.includes('[PERDUOTI]');
  reply = reply.replace('[PERDUOTI]', '').trim();
  await sms(b, from, reply);
  if (done && b.owner) {
    const said = hist.filter(m => m.dir === 'in').map(m => m.body).join(' | ');
    await sms(b, b.owner, `Naujas klientas ${from}: ${said}`.slice(0, 450), false);
  }
}

/* ---------- Twilio webhooks ---------- */
app.post('/twilio/voice', async (req, res) => {
  if (!twilioOk(req)) return res.sendStatus(403);
  res.type('text/xml').send(xml('<Reject reason="busy"/>'));
  try { const b = bizByNum(req.body.To); if (b && req.body.From) await onMissed(b, req.body.From); } catch (e) { console.error(e); }
});
app.post('/twilio/sms', async (req, res) => {
  if (!twilioOk(req)) return res.sendStatus(403);
  res.type('text/xml').send(xml());
  try { const b = bizByNum(req.body.To), t = (req.body.Body || '').trim(); if (b && req.body.From && t) await onSms(b, req.body.From, t); } catch (e) { console.error(e); }
});

/* ---------- Įmonės (savininko) peržiūra pagal slaptą nuorodą ---------- */
const bizByToken = t => /^[a-f0-9]{24}$/.test(t) ? db.prepare('SELECT id,name FROM biz WHERE token=?').get(t) : null;
app.get('/b/:token', (q, r) => {
  if (!bizByToken(q.params.token)) return r.sendStatus(404);
  r.set('X-Robots-Tag', 'noindex').sendFile(path.join(__dirname, 'portal.html'));
});
app.get('/api/portal/:token', (q, r) => {
  const b = bizByToken(q.params.token); if (!b) return r.sendStatus(404);
  const rows = db.prepare('SELECT phone,dir,body,ts FROM msg WHERE biz=? ORDER BY id').all(b.id);
  const cs = db.prepare('SELECT phone,carrier,stopped,status FROM contact WHERE biz=?').all(b.id);
  const by = {};
  rows.forEach(m => { (by[m.phone] = by[m.phone] || []).push(m); });
  const convs = Object.keys(by).map(p => {
    const c = cs.find(x => x.phone === p) || {}, ms = by[p];
    return { phone: p, carrier: c.carrier || '', stopped: !!c.stopped, status: c.status || 'Naujas', last: ms[ms.length - 1].ts, calls: ms.filter(m => m.dir === 'call').length, msgs: ms };
  }).sort((a, b) => b.last - a.last);
  r.json({ name: b.name, convs });
});
app.post('/api/portal/:token/status', (q, r) => {
  const b = bizByToken(q.params.token); if (!b) return r.sendStatus(404);
  const st = String(q.body.status || '');
  if (!['Naujas', 'Susisiekta', 'Užsakyta', 'Prarasta'].includes(st)) return r.sendStatus(400);
  db.prepare('UPDATE contact SET status=? WHERE biz=? AND phone=?').run(st, b.id, String(q.body.phone || ''));
  r.json({ ok: 1 });
});

/* ---------- Administravimas (slaptažodis) ---------- */
const auth = (req, res, next) => {
  const h = req.get('Authorization') || '';
  const p = h.startsWith('Basic ') ? Buffer.from(h.slice(6), 'base64').toString().split(':').slice(1).join(':') : '';
  if (E.ADMIN_PASSWORD && p.length === E.ADMIN_PASSWORD.length && crypto.timingSafeEqual(Buffer.from(p), Buffer.from(E.ADMIN_PASSWORD))) return next();
  res.set('WWW-Authenticate', 'Basic realm="Atsakau"').sendStatus(401);
};
app.use(auth);
app.use(express.static(path.join(__dirname, 'public')));

const F = ['name', 'number', 'owner', 'sim', 'sub', 'pay', 'descr', 'prices', 'mode', 'tpl'];
const pick = b => Object.fromEntries(F.map(k => [k, String(b[k] == null ? '' : b[k]).trim()]));
const TPL = 'Sveiki! Čia {business_name}. Praleidome jūsų skambutį – parašykite, ko jums reikia, ir mes netrukus atsakysime.';

app.get('/api/biz', (q, r) => r.json(db.prepare("SELECT b.*,(SELECT COUNT(*) FROM msg WHERE biz=b.id AND dir='out') sent FROM biz b ORDER BY id DESC").all()));
app.post('/api/biz', (q, r) => {
  try {
    const d = pick({ name: 'Nauja įmonė', sim: 'Bitė', sub: 'Nėra', pay: 'Laukiama', mode: MODE_AI, tpl: TPL, ...q.body });
    const i = db.prepare('INSERT INTO biz(name,number,owner,sim,sub,pay,descr,prices,mode,tpl,token) VALUES(@name,@number,@owner,@sim,@sub,@pay,@descr,@prices,@mode,@tpl,@token)').run({ ...d, number: d.number || null, token: newToken() });
    r.json({ id: i.lastInsertRowid });
  } catch (e) { r.status(400).json({ error: e.message }); }
});
app.put('/api/biz/:id', (q, r) => {
  try {
    const d = pick(q.body);
    db.prepare('UPDATE biz SET name=@name,number=@number,owner=@owner,sim=@sim,sub=@sub,pay=@pay,descr=@descr,prices=@prices,mode=@mode,tpl=@tpl WHERE id=@id').run({ ...d, number: d.number || null, id: +q.params.id });
    r.json({ ok: 1 });
  } catch (e) { r.status(400).json({ error: e.message }); }
});
app.delete('/api/biz/:id', (q, r) => {
  const id = +q.params.id;
  ['msg', 'contact'].forEach(t => db.prepare(`DELETE FROM ${t} WHERE biz=?`).run(id));
  db.prepare('DELETE FROM biz WHERE id=?').run(id);
  r.json({ ok: 1 });
});
app.get('/api/stats/:id', (q, r) => r.json(db.prepare("SELECT COALESCE(c.carrier,'Nežinomas') carrier, COUNT(*) n FROM msg m LEFT JOIN contact c ON c.biz=m.biz AND c.phone=m.phone WHERE m.biz=? AND m.dir IN('in','out') GROUP BY 1 ORDER BY n DESC").all(+q.params.id)));
app.get('/api/conv/:id', (q, r) => r.json(db.prepare("SELECT m.phone,m.dir,m.body,m.ts,c.carrier FROM msg m LEFT JOIN contact c ON c.biz=m.biz AND c.phone=m.phone WHERE m.biz=? ORDER BY m.id DESC LIMIT 300").all(+q.params.id)));

/* ---------- Testavimas be Twilio (veikia tik su DRY_RUN=1) ---------- */
function simPrep(q) {
  if (!DRY) throw new Error('Testavimui Render nustatykite DRY_RUN=1');
  const b = db.prepare('SELECT * FROM biz WHERE id=?').get(+q.body.biz), from = String(q.body.phone || '').trim();
  if (!b || !from) throw new Error('Trūksta įmonės ar telefono');
  const car = CARRIERS.includes(q.body.carrier) ? q.body.carrier : 'Nežinomas';
  db.prepare('INSERT INTO contact(biz,phone,carrier) VALUES(?,?,?) ON CONFLICT(biz,phone) DO UPDATE SET carrier=excluded.carrier').run(b.id, from, car);
  return { b, from };
}
app.post('/api/sim/call', async (q, r) => { try { const s = simPrep(q); await onMissed(s.b, s.from); r.json({ ok: 1 }); } catch (e) { r.status(400).json({ error: e.message }); } });
app.post('/api/sim/sms', async (q, r) => { try { const s = simPrep(q), t = String(q.body.text || '').trim(); if (!t) throw new Error('Tuščia žinutė'); await onSms(s.b, s.from, t); r.json({ ok: 1 }); } catch (e) { r.status(400).json({ error: e.message }); } });

app.listen(PORT, () => console.log('Atsakau veikia, prievadas ' + PORT));
