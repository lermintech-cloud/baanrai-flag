// functions/api/[[path]].js : API ทั้งหมดของระบบ (Cloudflare Pages Functions + D1)
// ต้องผูกฐานข้อมูล D1 ชื่อตัวแปร (binding) ว่า DB
const ST = ['มา', 'สาย', 'ขาด', 'ลา'];
const json = (d, s = 200) => new Response(JSON.stringify(d), {
  status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});
const bad = (m, s = 400) => Object.assign(new Error(m), { status: s });
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const str = (v, n = 200) => String(v ?? '').trim().slice(0, n);
const zero = () => Object.fromEntries(ST.map(k => [k, 0]));
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export async function onRequest({ request, env, params }) {
  const db = env.DB, url = new URL(request.url), q = url.searchParams, m = request.method;
  const p = [].concat(params.path || []).join('/');
  try {
    if (!db) throw bad('ยังไม่ได้ผูกฐานข้อมูล D1 ชื่อ DB', 500);
    if (m !== 'GET') { // กันเว็บอื่นยิง API ข้ามโดเมน
      const o = request.headers.get('Origin');
      if (o && o !== url.origin) throw bad('ไม่อนุญาต', 403);
    }
    const body = (m === 'GET' || m === 'DELETE') ? {} : await request.json().catch(() => { throw bad('ข้อมูลไม่ถูกต้อง'); });
    switch (m + ' ' + p) {
      case 'GET bootstrap': return json(await bootstrap(db));
      case 'GET attendance': return json(await getAtt(db, q.get('date'), q.get('class')));
      case 'POST attendance': return json(await saveAtt(db, body));
      case 'GET stats': return json(await stats(db, q.get('from'), q.get('to')));
      case 'GET register': return json(await register(db, q.get('class'), q.get('from'), q.get('to')));
      case 'POST students': return json(await saveStu(db, body));
      case 'DELETE students':
        await db.prepare('DELETE FROM students WHERE id=?').bind(str(q.get('id'), 64)).run();
        return json({ ok: true });
      case 'POST students/import': return json(await importStu(db, body));
      case 'POST settings': return json(await saveSettings(db, body));
      case 'POST telegram': return json(await telegram(db, body));
    }
    throw bad('ไม่พบ API', 404);
  } catch (e) { return json({ error: e.message }, e.status || 500); }
}

async function bootstrap(db) {
  const [s, c] = await db.batch([
    db.prepare('SELECT id,class,number,student_id AS studentId,name,gender FROM students ORDER BY class,number'),
    db.prepare('SELECT key,value FROM settings')]);
  const settings = {};
  c.results.forEach(r => settings[r.key] = r.value);
  settings.tg_token_set = !!settings.tg_token; // ไม่ส่ง token กลับไปหน้าเว็บเด็ดขาด
  delete settings.tg_token;
  return { students: s.results, settings };
}

async function getAtt(db, date, cls) {
  if (!isDate(date) || !cls) throw bad('วันที่หรือห้องไม่ถูกต้อง');
  const r = await db.prepare('SELECT student_id,status,note FROM attendance WHERE date=? AND class=?').bind(date, cls).all();
  return Object.fromEntries(r.results.map(x => [x.student_id, { status: x.status, note: x.note || '' }]));
}

async function saveAtt(db, { date, class: cls, records }) {
  if (!isDate(date) || !cls || !Array.isArray(records) || records.length > 200) throw bad('ข้อมูลไม่ถูกต้อง');
  const ins = db.prepare('INSERT INTO attendance(date,class,student_id,status,note) VALUES(?,?,?,?,?)');
  const rows = records.filter(r => ST.includes(r.status))
    .map(r => ins.bind(date, str(cls, 30), str(r.studentId, 40), r.status, str(r.note, 100)));
  await db.batch([db.prepare('DELETE FROM attendance WHERE date=? AND class=?').bind(date, cls), ...rows]);
  return { saved: rows.length };
}

async function stats(db, from, to) {
  if (!isDate(from) || !isDate(to) || to < from || (new Date(to) - new Date(from)) > 3.5e10) throw bad('ช่วงวันที่ไม่ถูกต้อง');
  const [d, p] = await db.batch([
    db.prepare('SELECT date,class,status,COUNT(*) n FROM attendance WHERE date BETWEEN ? AND ? GROUP BY date,class,status').bind(from, to),
    db.prepare('SELECT student_id,status,COUNT(*) n FROM attendance WHERE date BETWEEN ? AND ? GROUP BY student_id,status').bind(from, to)]);
  const days = {}, per = {};
  d.results.forEach(r => { const k = r.date + '|' + r.class; (days[k] = days[k] || { date: r.date, class: r.class, ...zero() })[r.status] = r.n; });
  p.results.forEach(r => { (per[r.student_id] = per[r.student_id] || zero())[r.status] = r.n; });
  return { days: Object.values(days), per };
}

// ผลเช็คชื่อรายคนรายวันของนักเรียนที่อยู่ห้องนี้ตอนนี้ (หน้ารายงานใช้ทำตารางรายวันและรายงานรายบุคคล)
async function register(db, cls, from, to) {
  if (!cls || !isDate(from) || !isDate(to) || to < from || (new Date(to) - new Date(from)) > 3.5e10) throw bad('ห้องหรือช่วงวันที่ไม่ถูกต้อง');
  const r = await db.prepare('SELECT a.date,a.student_id AS sid,a.status,a.note FROM attendance a JOIN students s ON s.student_id=a.student_id WHERE s.class=? AND a.date BETWEEN ? AND ? ORDER BY a.date').bind(cls, from, to).all();
  return { records: r.results };
}

const STU_SQL = 'INSERT INTO students(id,class,number,student_id,name,gender) VALUES(?,?,?,?,?,?)';
async function saveStu(db, s) {
  const cls = str(s.class, 30), sid = str(s.studentId, 40), name = str(s.name, 120);
  if (!cls || !sid || !name) throw bad('กรอกห้อง เลขประจำตัว และชื่อให้ครบ');
  const id = str(s.id, 64) || crypto.randomUUID();
  try {
    await db.prepare(STU_SQL + ' ON CONFLICT(id) DO UPDATE SET class=excluded.class,number=excluded.number,student_id=excluded.student_id,name=excluded.name,gender=excluded.gender')
      .bind(id, cls, Number(s.number) || 0, sid, name, s.gender === 'หญิง' ? 'หญิง' : 'ชาย').run();
  } catch (e) { throw bad('เลขประจำตัวนี้มีอยู่ในระบบแล้ว'); }
  return { id };
}

async function importStu(db, { class: c, list }) {
  if (!Array.isArray(list) || !list.length || list.length > 400) throw bad('ไม่มีข้อมูลที่จะนำเข้า หรือเกิน 400 คนต่อครั้ง');
  const next = {}, rows = [];
  for (const x of list) {
    const cls = str(x.class || c, 30), name = str(x.name, 120);
    if (!cls || !name) throw bad('มีแถวที่ไม่มีห้องหรือไม่มีชื่อ: ' + (name || '(ว่าง)'));
    if (next[cls] === undefined) next[cls] = (await db.prepare('SELECT COALESCE(MAX(number),0) n FROM students WHERE class=?').bind(cls).first()).n;
    const n = Number(x.number) > 0 ? Number(x.number) : ++next[cls];
    rows.push([crypto.randomUUID(), cls, n, str(x.studentId, 40) || cls + '-' + n, name, /^(เด็กชาย|นาย|ด\.ช\.)/.test(name) ? 'ชาย' : 'หญิง']);
  }
  // รวมหลายแถวต่อ 1 คำสั่ง (ไม่เกิน 100 พารามิเตอร์ของ D1) และทำทั้งหมดเป็นชุดเดียว: ผิดแถวเดียวไม่นำเข้าเลย
  const stmts = [];
  for (let i = 0; i < rows.length; i += 15) {
    const ch = rows.slice(i, i + 15);
    stmts.push(db.prepare('INSERT INTO students(id,class,number,student_id,name,gender) VALUES ' + ch.map(() => '(?,?,?,?,?,?)').join(',')).bind(...ch.flat()));
  }
  try { await db.batch(stmts); } catch (e) { throw bad('เลขประจำตัวซ้ำกับที่มีอยู่แล้ว (หรือซ้ำกันในไฟล์) ไม่มีรายการใดถูกนำเข้า'); }
  return { count: rows.length, classes: Object.keys(next).length };
}

async function saveSettings(db, o) {
  const up = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  const rows = ['school', 'area', 'year', 'term', 'head', 'tg_chat'].filter(k => k in o).map(k => up.bind(k, str(o[k])));
  if (str(o.tg_token)) rows.push(up.bind('tg_token', str(o.tg_token))); // เว้นว่าง = ใช้ค่าเดิม
  if (rows.length) await db.batch(rows);
  return { ok: true };
}

/* ---------- Telegram ---------- */
async function summary(db, date, cfg) {
  const [s, a] = await db.batch([
    db.prepare('SELECT class,student_id,name FROM students ORDER BY class,number'),
    db.prepare('SELECT class,student_id,status FROM attendance WHERE date=?').bind(date)]);
  const names = {}, by = {};
  s.results.forEach(x => { names[x.class + '|' + x.student_id] = x.name; by[x.class] = by[x.class] || { c: zero(), rec: false, abs: [] }; });
  a.results.forEach(x => {
    const o = by[x.class]; if (!o) return;
    o.rec = true; o.c[x.status]++;
    if (x.status === 'ขาด') o.abs.push(names[x.class + '|' + x.student_id] || x.student_id);
  });
  const pad = (v, n) => String(v).padStart(n), rate = (c, n) => n ? Math.round((c['มา'] + c['สาย']) * 100 / n) : 0;
  const row = (k, c) => k.padEnd(8) + pad(c['มา'], 3) + pad(c['สาย'], 4) + pad(c['ขาด'], 4) + pad(c['ลา'], 3) + pad(rate(c, ST.reduce((z, x) => z + c[x], 0)), 5);
  const t = zero(), lines = [], miss = [], absl = [];
  Object.keys(by).sort().forEach(k => {
    const o = by[k];
    if (!o.rec) { miss.push(k); return; }
    ST.forEach(x => t[x] += o.c[x]);
    lines.push(row(k, o.c));
    if (o.abs.length) absl.push(k + ': ' + o.abs.join(', '));
  });
  const n = ST.reduce((z, x) => z + t[x], 0);
  const d = new Date(date + 'T00:00:00Z').toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const head = 'ห้อง'.padEnd(8) + pad('มา', 3) + pad('สาย', 4) + pad('ขาด', 4) + pad('ลา', 3) + pad('%', 5);
  return `📋 <b>สรุปการเข้าแถวเคารพธงชาติ</b>\n${esc(cfg.school || '')}\nวันที่ ${d}\n\n<pre>${head}\n${esc(lines.join('\n'))}\n${row('รวม', t)}</pre>` +
    (absl.length ? `\n❌ <b>ขาด</b>\n${esc(absl.join('\n'))}` : '') +
    (miss.length ? `\n⏳ ยังไม่เช็คชื่อ: ${esc(miss.join(', '))}` : '') +
    (n ? '' : '\n(ยังไม่มีข้อมูลการเช็คชื่อของวันนี้)');
}

async function telegram(db, { date, test }) {
  const cfg = {};
  (await db.prepare('SELECT key,value FROM settings').all()).results.forEach(r => cfg[r.key] = r.value);
  if (!cfg.tg_token || !cfg.tg_chat) throw bad('ยังไม่ได้ตั้งค่า Bot Token หรือ Chat ID ในเมนูตั้งค่า');
  if (!test && !isDate(date)) throw bad('วันที่ไม่ถูกต้อง');
  const text = test ? '✅ ทดสอบการเชื่อมต่อสำเร็จ\n' + esc(cfg.school || '') : await summary(db, date, cfg);
  const r = await fetch(`https://api.telegram.org/bot${cfg.tg_token}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: cfg.tg_chat, text, parse_mode: 'HTML' })
  });
  const d = await r.json().catch(() => ({}));
  if (!d.ok) throw bad('Telegram ตอบกลับ: ' + (d.description || r.status));
  return { ok: true };
}
