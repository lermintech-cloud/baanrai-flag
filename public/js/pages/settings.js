// pages/settings.js : ตั้งค่าโรงเรียน และ Telegram (Bot Token / Chat ID)
import { reactive, watch } from 'vue';
import { store, guard, toast, reload } from '../store.js';
import { api } from '../api.js';

export default {
  template: `
<section>
  <div class="hero"><div><small>ตั้งค่าระบบ</small><h1>ข้อมูลโรงเรียน</h1><p>แสดงบนหัวรายงานทุกฉบับ</p></div></div>
  <div class="card" style="max-width:560px;display:grid;gap:12px">
    <label class="f">ชื่อโรงเรียน<input v-model="f.school"></label>
    <label class="f">สังกัด<input v-model="f.area"></label>
    <div class="grid2"><label class="f">ปีการศึกษา (พ.ศ.)<input v-model="f.year" maxlength="4"></label>
    <label class="f">ภาคเรียนที่<select v-model="f.term"><option>1</option><option>2</option></select></label></div>
    <label class="f">ชื่อผู้อำนวยการ (ใช้ในช่องลงนาม)<input v-model="f.head"></label>
  </div>
  <div class="card" style="max-width:560px;display:grid;gap:12px">
    <h3>แจ้งเตือนผ่าน Telegram</h3>
    <label class="f">Bot Token (ได้จาก @BotFather)
      <input type="password" v-model="f.tg_token" autocomplete="off" :placeholder="store.cfg.tg_token_set?'ตั้งค่าแล้ว (เว้นว่างเพื่อใช้ค่าเดิม)':'123456789:AA...'"></label>
    <label class="f">Chat ID ของกลุ่ม (กลุ่มมักขึ้นต้นด้วย -100)<input v-model="f.tg_chat" placeholder="-1001234567890"></label>
    <p class="sub" style="margin:0">Token จะถูกเก็บในฐานข้อมูลและไม่ถูกส่งกลับมาแสดงบนหน้าเว็บ</p>
  </div>
  <div class="bar" style="max-width:560px">
    <button class="btn" :disabled="store.busy" @click="save">บันทึกการตั้งค่า</button>
    <button class="btn soft" :disabled="store.busy||!store.cfg.tg_token_set" @click="test">ทดสอบส่งข้อความ</button>
  </div>
</section>`,
  setup() {
    const f = reactive({ school: '', area: '', year: '', term: '1', head: '', tg_chat: '', tg_token: '' });
    watch(() => store.cfg, v => Object.assign(f, v), { immediate: true, deep: true });
    const save = () => guard(async () => { await api.saveSettings({ ...f }); f.tg_token = ''; await reload(); toast('บันทึกการตั้งค่าแล้ว'); });
    const test = () => guard(async () => { await api.tg('', true); toast('ส่งข้อความทดสอบแล้ว ตรวจสอบใน Telegram'); });
    return { store, f, save, test };
  }
};
