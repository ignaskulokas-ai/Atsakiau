/* Atsakau – serveris: praleisti skambučiai -> SMS -> AI pokalbis -> administravimas */
const express = require('express'), crypto = require('crypto'), path = require('path'), fs = require('fs');
const { DatabaseSync } = require('node:sqlite'); // įmontuota Node, nereikia diegti
const E = process.env, PORT = E.PORT || 3000, DIR = E.DATA_DIR || '.';
const MODEL = E.MODEL || 'claude-haiku-5-5';
const BASE = (E.BASE_URL || '').replace(/\/$/, '');
const MODE_AI = 'Automatinis SMS + AI pokalbis', MODE_OWNER = 'Tik pranešti savininkui';

fs.mkdirSync(DIR, { recursive: true });
const db = new DatabaseSync(path.join(DIR, 'atsakau.db'));
db.exec(`
CREATE TABLE IF NOT EXISTS biz(id INTEGER PRIMARY KEY, name TEXT, number TEXT UNIQUE, owner TEXT, sim TEXT, sub TEXT, pay TEXT, descr TEXT, prices TEXT, mode TEXT, tpl TEXT);
CREATE TABLE IF NOT EXISTS msg(id INTEGER PRIMARY KEY, biz INTEGER, phone TEXT, dir TEXT, body TEXT, ts INTEGER);
CREATE TABLE IF NOT EXISTS contact(biz INTEGER, phone TEXT, carrier TEXT, stopped INTEGER DEFAULT 0, PRIMARY KEY(biz, phone));
CREATE INDEX IF NOT EXISTS msg_i ON msg(biz, phone, id);`);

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
async function sms(b, to, body, logIt = true) {
  const r = await tw(`https://api.twilio.com/2010-04-01/Accounts/${E.TWILIO_SID}/Messages.json`, { method: 'POST', body: new URLSearchParams({ To: to, From: b.number, Body: body }) });
  if (!r.ok) { console.error('SMS klaida', r.status, await r.text()); return; }
  if (logIt) log(b.id, to, 'out', body);
}
async function carrier(b, phone) { // operatorius nustatomas vieną kartą per numerį
  const c = db.prepare('SELECT * FROM contact WHERE biz=? AND phone=?').get(b.id, phone);
  if (c) return c;
  let name = 'Nežinomas';
  try {
    const r = await tw('https://lookups.twilio.com/v2/PhoneNumbers/' + encodeURIComponent(phone) + '?Fields=line_type_intelligence');
    const j = await r.json();
    name = (j.line_type_intelligence && j.line_type_intelligence.carrier_name) || name;
  } catch (e) { console.error('Lookup klaida', e.message); }
  db.prepare('INSERT OR IGNORE INTO contact(biz,phone,carrier) VALUES(?,?,?)').run(b.id, phone, name);
  return { biz: b.id, phone, carrier: name, stopped: 0 };
}
const bizByNum = n => db.prepare('SELECT * FROM biz WHERE number=?').get(n);


/* ---------- AI atsakymas (Gemini) ---------- */
async function ai(b, ms) {
  try {
    if (!E.GEMINI_API_KEY) {
      console.error('Trūksta GEMINI_API_KEY');
      return '';
    }

    const sys = `Esi įmonės „${b.name}“ SMS asistentas.
Rašyk TIK lietuviškai, trumpai (iki 300 simbolių), mandagiai.

Įmonės aprašymas:
${b.descr}

Paslaugos ir kainos:
${b.prices}

Taisyklės:
- Kainas ir paslaugas minėk tik iš pateikto sąrašo.
- Niekada nieko neišgalvok.
- Jei nežinai, sakyk, kad savininkas pasakys paskambinęs.
- Paeiliui išsiaiškink:
1. Kokios paslaugos reikia.
2. Kliento vardą.
3. Patogų laiką.
- Kai turi visus tris atsakymus, padėkok ir pasakyk, kad savininkas netrukus perskambins.
- Pačioje pabaigoje pridėk žymą [PERDUOTI].
- Žymos [PERDUOTI] klientui nerodyk kaip atskiro teksto.`;

    const contents = ms.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': E.GEMINI_API_KEY
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: sys }]
          },
          contents: contents,
          generationConfig: {
            maxOutputTokens: 300
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error('Gemini API klaida:', response.status, result);
      return '';
    }

    const reply = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || '')
      .join('')
      .trim();

    if (!reply) {
      console.error('Gemini negrąžino atsakymo:', result);
      return '';
    }

    return reply;

  } catch (error) {
    console.error('AI funkcijos klaida:', error);
    return '';
  }
}

/* ---------- Webhook: praleistas skambutis ---------- */
app.post('/twilio/voice', async (req, res) => {
  if (!twilioOk(req)) return res.sendStatus(403);
  res.type('text/xml').send(xml('<Reject reason="busy"/>'));
  try {
    const b = bizByNum(req.body.To), from = req.body.From;
    if (!b || !from) return;
    log(b.id, from, 'call', 'Praleistas skambutis');
    const c = await carrier(b, from);
    if (c.stopped) return;
    if (b.mode === MODE_OWNER) { if (b.owner) await sms(b, b.owner, 'Praleistas skambutis iš ' + from, false); return; }
    await sms(b, from, b.tpl.replace(/\{business_name\}/g, b.name));
  } catch (e) { console.error(e); }
});

/* ---------- Webhook: gauta žinutė ---------- */
app.post('/twilio/sms', async (req, res) => {
  if (!twilioOk(req)) return res.sendStatus(403);
  res.type('text/xml').send(xml());
  try {
    const b = bizByNum(req.body.To), from = req.body.From, text = (req.body.Body || '').trim();
    if (!b || !from || !text) return;
    log(b.id, from, 'in', text);
    const c = await carrier(b, from);
    if (/^(stop|atsisakau)\b/i.test(text)) { db.prepare('UPDATE contact SET stopped=1 WHERE biz=? AND phone=?').run(b.id, from); return; }
    if (c.stopped) return;
    if (b.mode !== MODE_AI) { if (b.owner) await sms(b, b.owner, `Žinutė iš ${from}: ${text}`, false); return; }
    const hist = db.prepare("SELECT dir,body FROM msg WHERE biz=? AND phone=? AND dir IN('in','out') ORDER BY id DESC LIMIT 14").all(b.id, from).reverse();
    const ms = [];
    for (const m of hist) { // Claude reikia kintančių user/assistant žinučių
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
  } catch (e) { console.error(e); }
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
    const i = db.prepare('INSERT INTO biz(name,number,owner,sim,sub,pay,descr,prices,mode,tpl) VALUES(@name,@number,@owner,@sim,@sub,@pay,@descr,@prices,@mode,@tpl)').run({ ...d, number: d.number || null });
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

app.listen(PORT, () => console.log('Atsakau veikia, prievadas ' + PORT));
