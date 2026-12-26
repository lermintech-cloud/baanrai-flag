// parts/report-doc.js : เอกสาร A4 แบบราชการ (ดูบนเว็บได้ ย่อให้พอดีจอ และใช้ตัวเดียวกันตอนพิมพ์)
// ฟอนต์และขอบกระดาษอยู่ที่ css/print.css
import { ref, onMounted, onUnmounted } from 'vue';
import { store, ST, fd, pct } from '../store.js';

export default {
  props: { scope: String, cls: String, from: String, to: String, one: Boolean, rows: Array, byClass: Array, all: Object, person: Object, history: Array },
  template: `
<div class="paper" ref="box"><div class="doc" :style="{zoom:z}">
  <img class="crest" src="assets/logo.png" alt="">
  <h2>{{store.cfg.school}}</h2>
  <p class="mid">{{store.cfg.area}}</p>
  <p class="mid"><b>รายงานการเข้าแถวเคารพธงชาติ{{scope==='school'?' (สรุปทั้งโรงเรียน)':scope==='person'?' (รายบุคคล)':''}}</b></p>
  <p class="mid" v-if="scope==='class'">ห้อง {{cls}}</p>
  <p class="mid" v-if="scope==='person'&&person">{{person.name}} เลขประจำตัว {{person.studentId}} ห้อง {{cls}}</p>
  <p class="mid">{{one?'วันที่ '+fd(from):'ตั้งแต่ '+fd(from)+' ถึง '+fd(to)}}</p>
  <p class="mid">ปีการศึกษา {{store.cfg.year}} ภาคเรียนที่ {{store.cfg.term}}</p>

  <table v-if="scope==='school'"><thead><tr><th>ห้อง</th><th v-for="t in ST" :key="t.k">{{t.k}}</th><th>ร้อยละมาเรียน</th></tr></thead>
  <tbody><tr v-for="r in byClass" :key="r.class"><td class="c">{{r.class}}</td>
    <template v-if="r.rec"><td class="c" v-for="t in ST" :key="t.k">{{r[t.k]}}</td><td class="c">{{r.p}}</td></template>
    <td v-else class="c" colspan="5">{{one?'ยังไม่เช็คชื่อ':'ไม่มีข้อมูล'}}</td></tr>
  <tr><td class="c"><b>รวม</b></td><td class="c" v-for="t in ST" :key="t.k"><b>{{all[t.k]}}</b></td><td class="c"><b>{{pct(all)}}</b></td></tr></tbody></table>

  <table v-else-if="scope==='class'&&one"><thead><tr><th>เลขที่</th><th>เลขประจำตัว</th><th>ชื่อ - สกุล</th><th v-for="t in ST" :key="t.k">{{t.k}}</th><th>หมายเหตุ</th></tr></thead>
  <tbody><tr v-for="r in rows" :key="r.id"><td class="c">{{r.no}}</td><td class="c">{{r.studentId}}</td><td class="l">{{r.name}}</td>
    <td class="c" v-for="t in ST" :key="t.k">{{r.status===t.k?'✓':''}}</td><td class="l">{{r.note}}</td></tr>
  <tr><td colspan="3" class="c"><b>รวม</b></td><td class="c" v-for="t in ST" :key="t.k"><b>{{all[t.k]}}</b></td><td></td></tr></tbody></table>

  <table v-else-if="scope==='class'"><thead><tr><th>เลขที่</th><th>ชื่อ - สกุล</th><th v-for="t in ST" :key="t.k">{{t.k}} (วัน)</th><th>ร้อยละมาเรียน</th></tr></thead>
  <tbody><tr v-for="r in rows" :key="r.id"><td class="c">{{r.no}}</td><td class="l">{{r.name}}</td><td class="c" v-for="t in ST" :key="t.k">{{r[t.k]}}</td><td class="c">{{r.n?r.p:'-'}}</td></tr></tbody></table>

  <template v-else>
    <table><thead><tr><th>วันที่เช็คชื่อ</th><th v-for="t in ST" :key="t.k">{{t.k}} (วัน)</th><th>ร้อยละมาเรียน</th></tr></thead>
    <tbody><tr><td class="c">{{history.length}} วัน</td><td class="c" v-for="t in ST" :key="t.k">{{all[t.k]}}</td><td class="c">{{pct(all)}}</td></tr></tbody></table>
    <table><thead><tr><th>ลำดับ</th><th>วันที่สาย ขาด หรือลา</th><th>สถานะ</th><th>หมายเหตุ</th></tr></thead>
    <tbody><tr v-for="(h,i) in history.filter(h=>h.status!=='มา')" :key="h.date"><td class="c">{{i+1}}</td><td class="l">{{fd(h.date)}}</td><td class="c">{{h.status}}</td><td class="l">{{h.note}}</td></tr>
    <tr v-if="!history.some(h=>h.status!=='มา')"><td colspan="4" class="c">ไม่มี</td></tr></tbody></table>
  </template>

  <table class="sign"><tr>
    <td>ลงชื่อ .................................... ครูผู้บันทึก<br>( .................................... )</td>
    <td>ลงชื่อ .................................... ผู้อำนวยการ<br>( {{store.cfg.head||'....................................'}} )</td></tr></table>
</div></div>`,
  setup() {
    const box = ref(null), z = ref(1); let ro;
    onMounted(() => { // ย่อกระดาษทั้งแผ่นให้พอดีความกว้างจอมือถือ
      ro = new ResizeObserver(e => { const w = e[0].contentRect.width; if (w) z.value = Math.min(1, w / 794); });
      ro.observe(box.value);
    });
    onUnmounted(() => ro && ro.disconnect());
    return { store, ST, fd, pct, box, z };
  }
};
