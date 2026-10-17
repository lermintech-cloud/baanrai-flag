// pages/report.js : รายงานรูปแบบเอกสารราชการ พิมพ์ได้ / บันทึกเป็น PDF ผ่านหน้าต่างพิมพ์ของเบราว์เซอร์
// รูปแบบฟอนต์และขอบกระดาษอยู่ที่ css/print.css
import { ref, computed, watch } from 'vue';
import { store, classes, roster, ST, Z, iso, fd, sum, pct, guard } from '../store.js';
import { api } from '../api.js';

export default {
  template: `
<section>
  <div class="noprint">
    <div class="hero"><div><small>รายงานและเอกสารราชการ</small><h1>พิมพ์ / บันทึก PDF</h1><p>ฟอนต์ TH Sarabun New ขนาด 16</p></div></div>
    <div class="bar">
      <label class="f">รายงาน<select v-model="type" @change="built=false"><option value="daily">รายวัน (รายห้อง)</option><option value="range">สรุปช่วงวันที่ (รายห้อง)</option><option value="school">สรุปทั้งโรงเรียน</option></select></label>
      <label class="f" v-if="type!=='school'">ห้อง<select v-model="cls" @change="built=false"><option v-for="c in classes" :key="c">{{c}}</option></select></label>
      <label class="f" v-if="type==='daily'">วันที่<input type="date" v-model="date" @change="built=false"></label>
      <template v-else><label class="f">ตั้งแต่<input type="date" v-model="from" @change="built=false"></label><label class="f">ถึง<input type="date" v-model="to" @change="built=false"></label></template>
      <button class="btn" :disabled="store.busy" @click="build">ดูตัวอย่าง</button>
      <button class="btn gold" v-if="built" @click="print">พิมพ์ / บันทึก PDF</button>
    </div>
    <p class="sub" v-if="built">กด "พิมพ์ / บันทึก PDF" แล้วเลือกปลายทางเป็น <b>Save as PDF</b> (ปิด Headers and footers เพื่อให้เอกสารสะอาด)</p>
  </div>

  <div class="doc" v-if="built">
    <img class="crest" src="assets/logo.png" alt="">
    <h2>{{store.cfg.school}}</h2>
    <p style="text-align:center">{{store.cfg.area}}</p>
    <p style="text-align:center"><b>รายงานการเข้าแถวเคารพธงชาติ{{type==='school'?' (สรุปทั้งโรงเรียน)':''}}</b></p>
    <p style="text-align:center" v-if="type!=='school'">ห้อง {{cls}}</p>
    <p style="text-align:center">{{type==='daily'?'วันที่ '+fd(date):'ตั้งแต่ '+fd(from)+' ถึง '+fd(to)}}</p>
    <p style="text-align:center">ปีการศึกษา {{store.cfg.year}} ภาคเรียนที่ {{store.cfg.term}}</p>

    <table v-if="type==='daily'"><thead><tr><th>เลขที่</th><th>เลขประจำตัว</th><th>ชื่อ - สกุล</th><th v-for="t in ST" :key="t.k">{{t.k}}</th><th>หมายเหตุ</th></tr></thead>
    <tbody><tr v-for="r in rows" :key="r.id"><td class="c">{{r.number}}</td><td class="c">{{r.studentId}}</td><td class="l">{{r.name}}</td>
      <td class="c" v-for="t in ST" :key="t.k">{{r.status===t.k?'✓':''}}</td><td class="l">{{r.note}}</td></tr>
    <tr><td colspan="3" class="c"><b>รวม</b></td><td class="c" v-for="t in ST" :key="t.k"><b>{{rc[t.k]}}</b></td><td></td></tr></tbody></table>

    <table v-else-if="type==='range'"><thead><tr><th>เลขที่</th><th>ชื่อ - สกุล</th><th v-for="t in ST" :key="t.k">{{t.k}} (วัน)</th><th>ร้อยละมาเรียน</th></tr></thead>
    <tbody><tr v-for="r in rows" :key="r.id"><td class="c">{{r.number}}</td><td class="l">{{r.name}}</td><td class="c" v-for="t in ST" :key="t.k">{{r[t.k]}}</td><td class="c">{{pct(r)}}</td></tr></tbody></table>

    <table v-else><thead><tr><th>ห้อง</th><th v-for="t in ST" :key="t.k">{{t.k}}</th><th>ร้อยละมาเรียน</th></tr></thead>
    <tbody><tr v-for="r in byClass" :key="r.class"><td class="c">{{r.class}}</td><td class="c" v-for="t in ST" :key="t.k">{{r[t.k]}}</td><td class="c">{{r.p}}</td></tr>
    <tr><td class="c"><b>รวม</b></td><td class="c" v-for="t in ST" :key="t.k"><b>{{all[t.k]}}</b></td><td class="c"><b>{{pct(all)}}</b></td></tr></tbody></table>

    <table class="sign"><tr>
      <td>ลงชื่อ ................................................ ครูผู้บันทึก<br>( ................................................ )</td>
      <td>ลงชื่อ ................................................ ผู้อำนวยการ<br>( {{store.cfg.head||'................................................'}} )</td></tr></table>
  </div>
</section>`,
  setup() {
    const today = iso(new Date());
    const type = ref('daily'), cls = ref(''), date = ref(today), from = ref(iso(new Date(Date.now() - 29 * 864e5))), to = ref(today);
    const rows = ref([]), st = ref({ days: [], per: {} }), built = ref(false);
    watch(classes, c => { if (!c.includes(cls.value)) cls.value = c[0] || ''; }, { immediate: true });
    const rc = computed(() => { const o = Z(); rows.value.forEach(r => { if (r.status) o[r.status]++; }); return o; });
    const byClass = computed(() => {
      const m = {}; st.value.days.forEach(d => (m[d.class] = m[d.class] || []).push(d));
      return Object.keys(m).sort().map(k => { const o = sum(m[k]); return { class: k, p: pct(o), ...o }; });
    });
    const all = computed(() => sum(st.value.days));
    const build = () => guard(async () => {
      if (type.value === 'daily') {
        const m = await api.att(date.value, cls.value);
        rows.value = roster(cls.value).map(s => ({ status: '', note: '', ...s, ...(m[s.studentId] || {}) }));
      } else {
        st.value = await api.stats(from.value, to.value);
        rows.value = type.value === 'range' ? roster(cls.value).map(s => ({ ...s, ...Z(), ...(st.value.per[s.studentId] || {}) })) : [];
      }
      built.value = true;
    });
    return { store, classes, ST, type, cls, date, from, to, rows, rc, byClass, all, built, build, fd, pct, print: () => window.print() };
  }
};
