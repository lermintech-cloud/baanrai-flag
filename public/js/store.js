// store.js : ข้อมูลและฟังก์ชันที่ทุกหน้าใช้ร่วมกัน
import { reactive, computed } from 'vue';
import { api } from './api.js';

export const ST = [{ k: 'มา', c: 'p' }, { k: 'สาย', c: 'l' }, { k: 'ขาด', c: 'a' }, { k: 'ลา', c: 'x' }];
export const Z = () => ({ 'มา': 0, 'สาย': 0, 'ขาด': 0, 'ลา': 0 });
export const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const fd = d => new Date(d + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' });
export const sum = a => a.reduce((o, d) => { ST.forEach(s => o[s.k] += d[s.k] || 0); return o; }, Z());
export const tot = o => o['มา'] + o['สาย'] + o['ขาด'] + o['ลา'];
export const pct = o => tot(o) ? Math.round((o['มา'] + o['สาย']) * 1000 / tot(o)) / 10 : 0; // นับคนมาสายเป็นมาเรียน

export const store = reactive({
  students: [], msg: '', busy: false, boot: 'loading', // boot: loading | ok | error
  cfg: { school: 'โรงเรียนบ้านไร่', area: 'สำนักงานเขตพื้นที่การศึกษาประถมศึกษาเชียงใหม่ เขต 5', year: '', term: '1', head: '', tg_chat: '', tg_token_set: false }
});
export const classes = computed(() => [...new Set(store.students.map(s => s.class))].sort());
export const roster = c => store.students.filter(s => s.class === c).sort((a, b) => a.number - b.number);
export const toast = t => { store.msg = t; clearTimeout(toast.t); toast.t = setTimeout(() => store.msg = '', 3500); };
export const guard = async f => {
  store.busy = true;
  try { return await f(); } catch (e) { toast('ผิดพลาด: ' + e.message); } finally { store.busy = false; }
};
export const reload = () => guard(async () => {
  let b;
  try { b = await api.boot(); } catch (e) { if (store.boot !== 'ok') store.boot = 'error'; throw e; }
  store.boot = 'ok';
  store.students = b.students;
  Object.assign(store.cfg, b.settings);
});
