// pages/check.js : หน้าเช็คชื่อหน้าเสาธง
import { ref, reactive, computed, watch } from 'vue';
import { store, classes, roster, ST, Z, iso, fd, guard, toast } from '../store.js';
import { api } from '../api.js';

export default {
  template: `
<section>
  <div class="hero">
    <div><small>เช็คชื่อหน้าเสาธง</small><h1>{{cls||'ยังไม่มีห้องเรียน'}}</h1><p>{{fd(date)}}</p></div>
    <div class="big"><b>{{rate}}%</b><small>มาเรียน {{cnt['มา']+cnt['สาย']}} จาก {{list.length}} คน</small></div>
  </div>
  <div class="bar">
    <label class="f">วันที่<input type="date" v-model="date" @change="load"></label>
    <label class="f">ห้อง<select v-model="cls" @change="load"><option v-for="c in classes" :key="c">{{c}}</option></select></label>
    <span v-if="cls" class="tag" :class="{new:!saved}">{{saved?'บันทึกไว้แล้ว แก้ไขได้':'ยังไม่เคยบันทึก'}}</span>
  </div>
  <div class="chips"><span v-for="t in ST" :key="t.k" class="chip" :class="t.c"><b>{{cnt[t.k]}}</b>{{t.k}}</span></div>
  <div class="card" v-if="list.length">
    <template v-for="s in list" :key="s.id">
      <div class="row" v-if="recs[s.studentId]">
        <span class="av">{{s.number}}</span><span>{{s.name}}</span>
        <div class="seg"><button v-for="t in ST" :key="t.k" :class="[t.c,{on:recs[s.studentId].status===t.k}]" @click="recs[s.studentId].status=t.k">{{t.k}}</button></div>
        <input v-if="['ขาด','ลา'].includes(recs[s.studentId].status)" v-model="recs[s.studentId].note" placeholder="หมายเหตุ (ถ้ามี)" maxlength="100">
      </div>
    </template>
  </div>
  <div class="card empty" v-else>ยังไม่มีนักเรียนในห้องนี้ ไปที่เมนู "นักเรียน" เพื่อเพิ่มรายชื่อ</div>
  <div class="sticky" v-if="list.length">
    <button class="btn soft" @click="markAll">ตั้งทุกคนเป็นมา</button>
    <button class="btn" :disabled="store.busy" @click="save">บันทึกการเช็คชื่อ</button>
    <button class="btn gold" :disabled="store.busy||!store.cfg.tg_token_set" :title="store.cfg.tg_token_set?'':'ตั้งค่า Telegram ก่อน'" @click="send">ส่งสรุปเข้า Telegram</button>
  </div>
</section>`,
  setup() {
    const date = ref(iso(new Date())), cls = ref(''), recs = reactive({}), saved = ref(false);
    const list = computed(() => roster(cls.value));
    const cnt = computed(() => { const o = Z(); list.value.forEach(s => { const r = recs[s.studentId]; if (r) o[r.status]++; }); return o; });
    const rate = computed(() => list.value.length ? Math.round((cnt.value['มา'] + cnt.value['สาย']) * 100 / list.value.length) : 0);
    const load = () => guard(async () => {
      if (!cls.value) return;
      const m = await api.att(date.value, cls.value);
      saved.value = Object.keys(m).length > 0;
      Object.keys(recs).forEach(k => delete recs[k]);
      list.value.forEach(s => recs[s.studentId] = m[s.studentId] || { status: 'มา', note: '' });
    });
    watch(classes, c => { if (!c.includes(cls.value)) cls.value = c[0] || ''; load(); }, { immediate: true });
    const markAll = () => list.value.forEach(s => { recs[s.studentId].status = 'มา'; recs[s.studentId].note = ''; });
    const save = () => guard(async () => {
      const r = list.value.map(s => ({ studentId: s.studentId, status: recs[s.studentId].status, note: recs[s.studentId].note }));
      await api.saveAtt(date.value, cls.value, r);
      saved.value = true; toast('บันทึกแล้ว ' + r.length + ' คน');
    });
    const send = () => guard(async () => { await api.tg(date.value); toast('ส่งสรุปเข้า Telegram แล้ว'); });
    return { store, date, cls, classes, list, recs, saved, cnt, rate, ST, fd, load, markAll, save, send };
  }
};
