// main.js : จุดเริ่มต้นของแอป เพิ่มเมนูใหม่ได้ที่ menu + pages
import { createApp, ref, markRaw, onMounted } from 'vue';
import { store, reload } from './store.js';
import check from './pages/check.js';
import stats from './pages/stats.js';
import report from './pages/report.js';
import students from './pages/students.js';
import settings from './pages/settings.js';

const menu = [
  { id: 'check', t: 'เช็คชื่อ', icon: '<path d="M5 12l4 4 10-10"/>' },
  { id: 'stats', t: 'สถิติ', icon: '<path d="M5 20V10M12 20V4M19 20v-7"/>' },
  { id: 'report', t: 'รายงาน', icon: '<path d="M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6"/>' },
  { id: 'students', t: 'นักเรียน', icon: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 010 6M18 15c2 1 3 3 3 5"/>' },
  { id: 'settings', t: 'ตั้งค่า', icon: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>' }
];
const pages = markRaw({ check, stats, report, students, settings });

createApp({
  setup() {
    const page = ref('check');
    onMounted(reload);
    return { page, menu, pages, store };
  }
}).mount('#app');
