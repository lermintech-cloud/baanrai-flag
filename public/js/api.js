// api.js : ฟังก์ชันเรียก API ทั้งหมด (แก้ที่เดียวถ้า URL เปลี่ยน)
const j = async (u, o) => {
  const r = await fetch(u, o);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'เชื่อมต่อไม่สำเร็จ (' + r.status + ')');
  return d;
};
const post = (u, b) => j(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
export const api = {
  boot: () => j('/api/bootstrap'),
  att: (date, cls) => j(`/api/attendance?date=${date}&class=${encodeURIComponent(cls)}`),
  saveAtt: (date, cls, records) => post('/api/attendance', { date, class: cls, records }),
  stats: (from, to) => j(`/api/stats?from=${from}&to=${to}`),
  register: (cls, from, to) => j(`/api/register?class=${encodeURIComponent(cls)}&from=${from}&to=${to}`),
  saveStudent: s => post('/api/students', s),
  delStudent: id => j('/api/students?id=' + encodeURIComponent(id), { method: 'DELETE' }),
  importStudents: (cls, list) => post('/api/students/import', { class: cls, list }),
  saveSettings: s => post('/api/settings', s),
  tg: (date, test) => post('/api/telegram', { date, test })
};
