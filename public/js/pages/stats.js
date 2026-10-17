// pages/stats.js : สถิติการมาเรียน (ตารางรวมรายวัน + ช่วงวันที่) และส่ง Telegram
import { ref, computed, onMounted } from 'vue';
import { store, classes, ST, Z, iso, fd, sum, tot, pct, guard, toast } from '../store.js';
import { api } from '../api.js';

export default {
  template: `
<section>
  <div class="hero"><div><small>สถิติการมาเรียน</small><h1>ตารางรวมรายวัน</h1><p>{{fd(day)}}</p></div>
    <div class="big"><b>{{pct(dayTot)}}%</b><small>ทั้งโรงเรียน (นับรวมคนมาสาย)</small></div></div>
  <div class="card">
    <div class="bar">
      <label class="f">วันที่<input type="date" v-model="day" @change="loadDay"></label>
      <button class="btn gold" :disabled="store.busy||!store.cfg.tg_token_set" @click="send">ส่งตารางนี้เข้า Telegram</button>
      <small v-if="!store.cfg.tg_token_set" class="sub">ตั้งค่า Telegram ได้ที่เมนู "ตั้งค่า"</small>
    </div>
    <table><thead><tr><th>ห้อง</th><th class="c">มา</th><th class="c">สาย</th><th class="c">ขาด</th><th class="c">ลา</th><th>มาเรียน</th></tr></thead>
    <tbody>
      <tr v-for="r in dayRows" :key="r.class"><td>{{r.class}}</td>
        <template v-if="r.rec"><td class="c" v-for="t in ST" :key="t.k">{{r[t.k]}}</td><td><div class="meter"><i :style="{width:r.p+'%'}"></i></div>{{r.p}}%</td></template>
        <td v-else colspan="5" class="c" style="color:var(--mut)">ยังไม่เช็คชื่อ</td></tr>
      <tr v-if="dayRows.length"><td><b>รวม</b></td><td class="c" v-for="t in ST" :key="t.k"><b>{{dayTot[t.k]}}</b></td><td><b>{{pct(dayTot)}}%</b></td></tr>
      <tr v-if="!dayRows.length"><td colspan="6" class="empty">ยังไม่มีข้อมูลห้องเรียน</td></tr>
    </tbody></table>
  </div>

  <div class="card"><h3>สถิติตามช่วงวันที่</h3>
    <div class="bar">
      <label class="f">ตั้งแต่<input type="date" v-model="from" @change="loadRange"></label>
      <label class="f">ถึง<input type="date" v-model="to" @change="loadRange"></label>
      <button class="btn soft" @click="preset(7)">7 วัน</button><button class="btn soft" @click="preset(30)">30 วัน</button><button class="btn soft" @click="month">เดือนนี้</button>
    </div>
    <div class="kpis">
      <div class="kpi big"><b>{{pct(kpi)}}%</b>อัตราการมาเรียน</div>
      <div class="kpi" v-for="t in ST" :key="t.k" :class="t.c"><b>{{kpi[t.k]}}</b>{{t.k}}</div>
    </div>
    <h3>แนวโน้มรายวัน <small class="sub">(แท่งสีแดงคือต่ำกว่า 90%)</small></h3>
    <div class="trend" v-if="trend.length"><i v-for="d in trend" :key="d.date" :class="{lo:d.p<90}" :style="{height:d.p+'%'}" :title="fd(d.date)+' '+d.p+'%'"></i></div>
    <p class="empty" v-else>ไม่มีข้อมูลในช่วงนี้</p>
    <h3 style="margin-top:18px">นักเรียนที่ขาดหรือสายบ่อย (10 อันดับ)</h3>
    <table><thead><tr><th>ห้อง</th><th>ชื่อ</th><th class="c">ขาด</th><th class="c">สาย</th><th class="c">ลา</th></tr></thead>
    <tbody><tr v-for="s in top" :key="s.id"><td>{{s.class}}</td><td>{{s.name}}</td><td class="c">{{s['ขาด']}}</td><td class="c">{{s['สาย']}}</td><td class="c">{{s['ลา']}}</td></tr>
    <tr v-if="!top.length"><td colspan="5" class="empty">ไม่มีนักเรียนขาดหรือสายในช่วงนี้</td></tr></tbody></table>
  </div>
</section>`,
  setup() {
    const today = iso(new Date());
    const day = ref(today), dayRows = ref([]), from = ref(iso(new Date(Date.now() - 6 * 864e5))), to = ref(today), st = ref({ days: [], per: {} });
    const dayTot = computed(() => sum(dayRows.value.filter(r => r.rec)));
    const loadDay = () => guard(async () => {
      const r = await api.stats(day.value, day.value);
      dayRows.value = classes.value.map(c => {
        const o = Z(); let rec = false;
        r.days.filter(d => d.class === c).forEach(d => { rec = true; ST.forEach(s => o[s.k] += d[s.k]); });
        return { class: c, rec, ...o, p: pct(o) };
      });
    });
    const loadRange = () => guard(async () => { st.value = await api.stats(from.value, to.value); });
    const preset = n => { from.value = iso(new Date(Date.now() - (n - 1) * 864e5)); to.value = today; loadRange(); };
    const month = () => { const d = new Date(); from.value = iso(new Date(d.getFullYear(), d.getMonth(), 1)); to.value = today; loadRange(); };
    const kpi = computed(() => sum(st.value.days));
    const trend = computed(() => {
      const m = {}; st.value.days.forEach(d => (m[d.date] = m[d.date] || []).push(d));
      return Object.keys(m).sort().map(k => ({ date: k, p: pct(sum(m[k])) }));
    });
    const top = computed(() => store.students.map(s => ({ ...s, ...Z(), ...(st.value.per[s.studentId] || {}) }))
      .filter(s => s['ขาด'] > 0 || s['สาย'] > 0).sort((a, b) => b['ขาด'] - a['ขาด'] || b['สาย'] - a['สาย']).slice(0, 10));
    const send = () => guard(async () => { await api.tg(day.value); toast('ส่งตารางสรุปเข้า Telegram แล้ว'); });
    onMounted(() => { loadDay(); loadRange(); });
    return { store, ST, day, dayRows, dayTot, from, to, kpi, trend, top, fd, pct, loadDay, loadRange, preset, month, send };
  }
};
