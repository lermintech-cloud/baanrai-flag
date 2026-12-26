// pages/report.js : รายงานที่เปิดดูบนเว็บได้ทันที (ทั้งโรงเรียน / รายห้อง / รายบุคคล)
// กราฟอยู่ที่ parts/charts.js  เอกสาร A4 อยู่ที่ parts/report-doc.js  หน้าตาอยู่ที่ css/report.css
import { ref, computed, watch } from 'vue';
import { store, classes, roster, ST, Z, iso, fd, sum, tot, pct, reload } from '../store.js';
import { api } from '../api.js';
import { StackBar, TrendLine } from '../parts/charts.js';
import ReportDoc from '../parts/report-doc.js';

const SCOPES = [{ k: 'school', t: 'ทั้งโรงเรียน' }, { k: 'class', t: 'รายห้อง' }, { k: 'person', t: 'รายบุคคล' }];
const SPANS = [{ k: 'day', t: 'รายวัน' }, { k: '7', t: '7 วัน' }, { k: '30', t: '30 วัน' }, { k: 'month', t: 'เดือนนี้' }, { k: 'custom', t: 'กำหนดเอง' }];
const DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const CLS = Object.fromEntries(ST.map(t => [t.k, t.c]));
const at = d => new Date(d + 'T00:00:00');
const add = (d, n) => { const x = at(d); x.setDate(x.getDate() + n); return iso(x); };
const short = d => at(d).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
const wday = d => at(d).toLocaleDateString('th-TH', { weekday: 'long' });
const level = c => (c.startsWith('อ') ? '0' : '1') + c; // เรียงอนุบาลก่อนประถม

export default {
  components: { StackBar, TrendLine, ReportDoc },
  template: `
<section>
  <div class="noprint">
    <div class="hero"><div><small>รายงานหน้าเสาธง</small><h1>{{title}}</h1><p>{{when}}</p></div>
      <div class="big" v-if="state==='ok'"><b>{{pct(all)}}%</b><small>มาเรียน</small></div></div>

    <div class="card filters">
      <div class="segm" role="group" aria-label="ขอบเขตรายงาน"><button v-for="s in SCOPES" :key="s.k" :class="{on:scope===s.k}" :aria-pressed="scope===s.k" @click="scope=s.k">{{s.t}}</button></div>
      <div class="pills" role="group" aria-label="ช่วงเวลา"><button v-for="s in SPANS" :key="s.k" :class="{on:span===s.k}" :aria-pressed="span===s.k" @click="setSpan(s.k)">{{s.t}}</button></div>
      <div class="fields">
        <label class="f" v-if="scope!=='school'">ห้อง<select v-model="cls"><option v-for="c in rooms" :key="c">{{c}}</option></select></label>
        <label class="f grow" v-if="scope==='person'">นักเรียน<select v-model="sid"><option v-for="s in people" :key="s.id" :value="s.studentId">{{s.no}}. {{s.name}}</option></select></label>
        <div class="daynav" v-if="span==='day'">
          <button class="btn soft sq" aria-label="วันก่อนหน้า" @click="from=to=add(from,-1)">‹</button>
          <label class="f">วันที่<input type="date" :value="from" :max="today" @change="pick"></label>
          <button class="btn soft sq" aria-label="วันถัดไป" :disabled="from>=today" @click="from=to=add(from,1)">›</button>
          <button class="btn soft" v-if="from!==today" @click="from=to=today">วันนี้</button>
        </div>
        <template v-if="span==='custom'">
          <label class="f">ตั้งแต่<input type="date" v-model="from" :max="today"></label><label class="f">ถึง<input type="date" v-model="to" :max="today"></label>
        </template>
      </div>
      <div class="tools">
        <div class="segm" role="group" aria-label="รูปแบบการแสดงผล"><button :class="{on:view==='web'}" :aria-pressed="view==='web'" @click="view='web'">ดูแบบกราฟ</button><button :class="{on:view==='doc'}" :aria-pressed="view==='doc'" @click="view='doc'">ดูเอกสาร A4</button></div>
        <button class="btn soft" :disabled="state!=='ok'" @click="csv">โหลด Excel (CSV)</button>
        <button class="btn gold" :disabled="state!=='ok'" @click="print">พิมพ์ / PDF</button>
      </div>
    </div>

    <div v-if="state==='loading'" role="status" aria-label="กำลังโหลดรายงาน"><div class="kpis"><div class="kpi sk big"></div><div class="kpi sk" v-for="i in 4" :key="i"></div></div><div class="card sk" style="height:240px"></div></div>
    <div v-else-if="state==='error'" class="card note"><h3>เปิดรายงานไม่สำเร็จ</h3><p>{{err}}</p><button class="btn" @click="retry">ลองใหม่</button></div>
    <div v-else-if="state==='nostu'" class="card note"><h3>ยังไม่มีรายชื่อนักเรียน</h3><p>เพิ่มรายชื่อที่เมนู "นักเรียน" ก่อน แล้วรายงานจะแสดงที่นี่</p></div>
    <div v-else-if="state==='empty'" class="card note"><h3>ยังไม่มีการเช็คชื่อในช่วงนี้</h3><p>{{when}}</p><button class="btn" v-if="span!=='30'" @click="setSpan('30')">ดู 30 วันล่าสุด</button></div>
  </div>

  <div class="noprint" v-if="state==='ok'&&view==='web'">
    <div class="kpis">
      <div class="kpi big"><b>{{pct(all)}}%</b>มาเรียน (รวมมาสาย)<small v-if="delta!==null">{{delta>0?'▲ เพิ่มขึ้น '+delta:delta<0?'▼ ลดลง '+(-delta):'เท่าเดิม'}}{{delta?' จุด':''}} เทียบช่วงก่อนหน้า</small></div>
      <div class="kpi" v-for="t in ST" :key="t.k" :class="t.c"><b>{{all[t.k]}}</b>{{t.k}} ({{unit}})</div>
    </div>

    <div class="card" v-if="scope==='school'&&one">
      <h3>เช็คชื่อแล้ว {{done}} จาก {{byClass.length}} ห้อง</h3>
      <div class="meter"><i :style="{width:done*100/byClass.length+'%'}"></i></div>
      <p class="sub" style="margin:8px 0 0">{{done===byClass.length?'ครบทุกห้องแล้ว':'ยังไม่เช็ค: '+byClass.filter(r=>!r.rec).map(r=>r.class).join(', ')}}</p>
    </div>

    <div class="card" v-if="trend.length>1&&scope!=='person'"><h3>อัตราการมาเรียนรายวัน</h3><div class="legend"><span><i class="dash"></i>เกณฑ์ 90%</span><span>แตะที่กราฟเพื่อดูตัวเลขแต่ละวัน</span></div><trend-line :data="trend" :long="fd" :short="short"></trend-line></div>

    <div class="card" v-if="scope==='school'">
      <h3>เปรียบเทียบรายห้อง</h3>
      <div class="legend"><span v-for="t in ST" :key="t.k"><i :class="'m-'+t.c"></i>{{t.k}}</span></div>
      <button class="crow" v-for="r in byClass" :key="r.class" @click="openClass(r.class)">
        <b>{{r.class}}</b>
        <span v-if="r.rec" class="cbar"><stack-bar :r="r"></stack-bar><small>{{others(r)}}</small></span><span v-else class="mut">{{one?'ยังไม่เช็คชื่อ':'ไม่มีข้อมูล'}}</span>
        <b class="num">{{r.rec?r.p+'%':'–'}}</b><span class="go" aria-hidden="true">›</span>
      </button>
      <p class="sub" style="margin:10px 0 0">แตะที่ห้องเพื่อดูรายชื่อ</p>
    </div>

    <div class="card" v-if="scope==='school'">
      <h3>นักเรียนที่ขาด ลา หรือสาย <small class="mut">{{watchlist.length}} คน{{one?'':' (เรียงจากขาดมากสุด)'}}</small></h3>
      <button class="prow" v-for="s in watchlist.slice(0,more?999:10)" :key="s.id" @click="openPerson(s)">
        <span class="nm">{{s.name}}<small>{{s.class}}</small></span>
        <span class="tags"><template v-for="t in ST.slice(1)" :key="t.k"><span v-if="s[t.k]" class="tag" :class="t.c">{{t.k}}{{one?'':' '+s[t.k]}}</span></template></span><span class="go" aria-hidden="true">›</span>
      </button>
      <p class="empty" v-if="!watchlist.length">ไม่มีนักเรียนขาด ลา หรือสาย</p>
      <button class="btn soft" v-if="watchlist.length>10" @click="more=!more">{{more?'ย่อรายชื่อ':'ดูทั้งหมด '+watchlist.length+' คน'}}</button>
    </div>

    <div class="card" v-if="scope==='class'">
      <h3>รายชื่อนักเรียน <small class="mut">{{shown.length}} จาก {{rows.length}} คน</small></h3>
      <div class="listbar">
        <label class="f grow">ค้นหา<input type="search" v-model="q" placeholder="ชื่อหรือเลขประจำตัว"></label>
        <label class="f">แสดง<select v-model="only"><option value="">ทุกคน</option><option v-for="t in ST" :key="t.k" :value="t.k">{{one?t.k:'เคย'+t.k}}</option></select></label>
        <label class="f" v-if="!one&&!grid">เรียงตาม<select v-model="sort"><option value="no">เลขที่</option><option value="low">มาเรียนน้อยสุด</option><option value="ขาด">ขาดมากสุด</option><option value="สาย">สายมากสุด</option></select></label>
        <div class="segm" v-if="!one" role="group" aria-label="แบบรายชื่อ"><button :class="{on:!grid}" :aria-pressed="!grid" @click="grid=false">สรุป</button><button :class="{on:grid}" :aria-pressed="grid" @click="grid=true">ตารางรายวัน</button></div>
      </div>

      <template v-if="!grid||one">
        <button class="prow" v-for="s in shown" :key="s.id" @click="openPerson(s)">
          <span class="av">{{s.no}}</span>
          <span class="nm">{{s.name}}<small v-if="one&&s.note">{{s.note}}</small><template v-if="!one&&s.n"><stack-bar :r="s" thin></stack-bar><small>{{others(s)}}</small></template></span>
          <span v-if="one" class="tag" :class="s.status?CLS[s.status]:'none'">{{s.status||'ไม่มีข้อมูล'}}</span>
          <b v-else class="num">{{s.n?s.p+'%':'–'}}</b><span class="go" aria-hidden="true">›</span>
        </button>
      </template>
      <template v-else>
        <div class="legend"><span><i class="cell p">✓</i>มา</span><span><i class="cell l">ส</i>สาย</span><span><i class="cell a">ข</i>ขาด</span><span><i class="cell x">ล</i>ลา</span></div>
        <div class="gridwrap" tabindex="0" role="region" aria-label="ตารางรายวัน เลื่อนซ้ายขวาได้"><table class="gridt">
          <thead><tr><th>ชื่อ</th><th v-for="d in dates" :key="d" :title="fd(d)">{{short(d)}}</th></tr></thead>
          <tbody><tr v-for="s in shown" :key="s.id"><th><button @click="openPerson(s)">{{s.no}}. {{s.name}}</button></th>
            <td v-for="d in dates" :key="d"><i v-if="s.by[d]" class="cell" :class="CLS[s.by[d].status]" :title="s.name+' '+fd(d)+' '+s.by[d].status+(s.by[d].note?' ('+s.by[d].note+')':'')">{{mark(s.by[d].status)}}</i><span v-else class="mut">·</span></td></tr></tbody>
        </table></div>
      </template>
      <p class="empty" v-if="!shown.length">ไม่พบนักเรียนตามที่เลือก</p>
    </div>

    <template v-if="scope==='person'">
      <div class="card" v-if="!one"><h3>ปฏิทินการมาเรียน</h3>
        <div class="legend"><span><i class="cell p">✓</i>มา</span><span><i class="cell l">ส</i>สาย</span><span><i class="cell a">ข</i>ขาด</span><span><i class="cell x">ล</i>ลา</span></div>
        <div class="months"><div v-for="m in months" :key="m.k"><h4>{{m.t}}</h4><div class="cal">
          <small v-for="d in DOW" :key="d">{{d}}</small><span v-for="i in m.pad" :key="'p'+i"></span>
          <span v-for="d in m.days" :key="d.d" class="day" :class="d.h&&CLS[d.h.status]" :title="fd(d.d)+(d.h?' '+d.h.status+(d.h.note?' ('+d.h.note+')':''):'')">{{d.n}}<b v-if="d.h">{{mark(d.h.status)}}</b></span>
        </div></div></div>
      </div>
      <div class="card"><h3>{{one?'ผลเช็คชื่อ':'วันที่สาย ขาด หรือลา'}}</h3>
        <div class="prow still" v-for="h in (one?history:away)" :key="h.date"><span class="nm">{{wday(h.date)}} {{fd(h.date)}}<small v-if="h.note">{{h.note}}</small></span><span class="tag" :class="CLS[h.status]">{{h.status}}</span></div>
        <p class="empty" v-if="!one&&!away.length">มาตรงเวลาทุกวันในช่วงนี้</p></div>
    </template>
  </div>

  <report-doc v-if="state==='ok'" v-show="view==='doc'" :scope="scope" :cls="cls" :from="from" :to="to" :one="one" :rows="rows" :by-class="byClass" :all="all" :person="person" :history="history"></report-doc>
</section>`,
  setup() {
    const today = iso(new Date());
    const scope = ref('school'), span = ref('day'), view = ref('web'), cls = ref(''), sid = ref(''), from = ref(today), to = ref(today);
    const q = ref(''), only = ref(''), sort = ref('no'), grid = ref(false), more = ref(false);
    const st = ref({ days: [], per: {} }), recs = ref([]), prev = ref(null), phase = ref('loading'), err = ref('');

    const rooms = computed(() => [...classes.value].sort((a, b) => level(a) < level(b) ? -1 : 1));
    // ถ้าเลขที่ในห้องซ้ำกัน ใช้ลำดับในรายชื่อแทน
    const people = computed(() => { const l = roster(cls.value), dup = new Set(l.map(s => s.number)).size < l.length; return l.map((s, i) => ({ ...s, no: dup ? i + 1 : s.number })); });
    const person = computed(() => people.value.find(s => s.studentId === sid.value));
    const one = computed(() => from.value === to.value);

    let run = 0;
    const load = async () => {
      const id = ++run, f = from.value, t = to.value, c = cls.value, sc = scope.value;
      if (!classes.value.length) return;
      if (sc !== 'school' && !c) return;
      const n = Math.round((at(t) - at(f)) / 864e5) + 1;
      if (!f || !t || n < 1 || n > 400) { err.value = 'เลือกวันเริ่มต้นให้มาก่อนวันสิ้นสุด และช่วงไม่เกิน 1 ปี'; phase.value = 'error'; return; }
      phase.value = 'loading';
      try {
        const old = sc === 'person' || n === 1 ? null : api.stats(add(f, -n), add(f, -1)).catch(() => null); // ใช้เทียบเท่านั้น ถ้าไม่ได้ก็ไม่แสดง
        const main = await (sc === 'school' ? api.stats(f, t) : api.register(c, f, t));
        const p = await old;
        if (id !== run) return; // มีการเลือกใหม่ระหว่างโหลด
        if (sc === 'school') { st.value = main; recs.value = []; } else recs.value = main.records;
        prev.value = p ? p.days.filter(d => sc === 'school' || d.class === c) : null;
        phase.value = 'ok';
      } catch (e) { if (id === run) { err.value = e.message; phase.value = 'error'; } }
    };
    const wide = computed(() => scope.value === 'school' ? '' : cls.value + (scope.value === 'person' ? '|p' : ''));
    watch(classes, () => { if (!rooms.value.includes(cls.value)) cls.value = rooms.value[0] || ''; }, { immediate: true });
    watch(people, l => { if (!l.some(s => s.studentId === sid.value)) sid.value = l.length ? l[0].studentId : ''; }, { immediate: true });
    watch([wide, from, to, () => store.students], load, { immediate: true });

    const rows = computed(() => {
      const by = {}; recs.value.forEach(r => (by[r.sid] = by[r.sid] || {})[r.date] = r);
      return people.value.map(s => {
        const b = by[s.studentId] || {}, o = Z(), h = Object.values(b); h.forEach(r => o[r.status]++);
        const d = b[from.value] || {};
        return { ...s, ...o, by: b, n: h.length, p: pct(o), status: one.value ? d.status || '' : '', note: one.value ? d.note || '' : '' };
      });
    });
    const history = computed(() => { const r = rows.value.find(s => s.studentId === sid.value); return r ? Object.values(r.by) : []; });
    const away = computed(() => history.value.filter(h => h.status !== 'มา').reverse());
    const all = computed(() => scope.value === 'school' ? sum(st.value.days) : scope.value === 'class' ? sum(rows.value) : sum(rows.value.filter(s => s.studentId === sid.value)));
    const state = computed(() => {
      if (store.boot === 'error') return 'error';
      if (store.boot === 'loading') return 'loading';
      if (!classes.value.length) return 'nostu';
      return phase.value === 'ok' && !tot(all.value) ? 'empty' : phase.value;
    });
    const byClass = computed(() => rooms.value.map(c => { const d = st.value.days.filter(x => x.class === c), o = sum(d); return { class: c, rec: d.length > 0, ...o, p: pct(o) }; }));
    const done = computed(() => byClass.value.filter(r => r.rec).length);
    const dates = computed(() => [...new Set(recs.value.map(r => r.date))].sort());
    const trend = computed(() => {
      const m = {};
      if (scope.value === 'school') st.value.days.forEach(d => { const o = m[d.date] = m[d.date] || Z(); ST.forEach(t => o[t.k] += d[t.k]); });
      else recs.value.forEach(r => { (m[r.date] = m[r.date] || Z())[r.status]++; });
      return Object.keys(m).sort().map(d => ({ date: d, ...m[d], p: pct(m[d]) }));
    });
    const delta = computed(() => { if (!prev.value || scope.value === 'person') return null; const o = sum(prev.value); return tot(o) ? Math.round((pct(all.value) - pct(o)) * 10) / 10 : null; });
    const watchlist = computed(() => store.students.map(s => ({ ...s, ...Z(), ...(st.value.per[s.studentId] || {}) }))
      .filter(s => s['ขาด'] || s['สาย'] || s['ลา']).sort((a, b) => b['ขาด'] - a['ขาด'] || b['สาย'] - a['สาย'] || b['ลา'] - a['ลา']));
    const shown = computed(() => {
      const k = q.value.trim(), l = rows.value.filter(s => (!k || s.name.includes(k) || s.studentId.includes(k)) && (!only.value || s[only.value] > 0));
      if (one.value || grid.value || sort.value === 'no') return l;
      return [...l].sort((a, b) => sort.value === 'low' ? (a.n ? a.p : 101) - (b.n ? b.p : 101) : b[sort.value] - a[sort.value]);
    });
    const months = computed(() => {
      const by = {}; history.value.forEach(h => by[h.date] = h);
      return [...new Set(history.value.map(h => h.date.slice(0, 7)))].sort().reverse().map(k => {
        const f = at(k + '-01'), n = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
        return { k, t: f.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' }), pad: f.getDay(), days: Array.from({ length: n }, (_, i) => { const d = k + '-' + String(i + 1).padStart(2, '0'); return { d, n: i + 1, h: by[d] }; }) };
      });
    });

    const setSpan = k => {
      span.value = k;
      if (k === 'custom') return;
      to.value = today;
      from.value = k === 'day' ? today : k === 'month' ? today.slice(0, 8) + '01' : add(today, 1 - Number(k));
    };
    const pick = e => { if (e.target.value) from.value = to.value = e.target.value; };
    const top = () => window.scrollTo({ top: 0 });
    const openClass = c => { cls.value = c; q.value = ''; only.value = ''; scope.value = 'class'; top(); };
    const openPerson = s => { cls.value = s.class; sid.value = s.studentId; scope.value = 'person'; if (span.value === 'day') setSpan('30'); top(); };
    const others = r => ST.slice(1).filter(t => r[t.k]).map(t => t.k + ' ' + r[t.k]).join(' · ') || 'มาครบ';
    const mark = s => s === 'มา' ? '✓' : s[0];
    const title = computed(() => scope.value === 'school' ? 'ทั้งโรงเรียน' : scope.value === 'class' ? 'ห้อง ' + cls.value : person.value ? person.value.name : 'รายบุคคล');
    const when = computed(() => !from.value || !to.value ? '' : one.value ? wday(from.value) + ' ' + fd(from.value) : fd(from.value) + ' – ' + fd(to.value));
    const unit = computed(() => one.value ? 'คน' : scope.value === 'person' ? 'วัน' : 'ครั้ง');
    const retry = async () => { if (store.boot === 'error') { store.boot = 'loading'; await reload(); } else load(); };

    const csv = () => {
      const K = ST.map(t => t.k), n = r => K.map(k => r[k]); let t;
      if (scope.value === 'school') t = [['ห้อง', ...K, 'ร้อยละมาเรียน'], ...byClass.value.map(r => r.rec ? [r.class, ...n(r), r.p] : [r.class, '', '', '', '', '']), ['รวม', ...n(all.value), pct(all.value)]];
      else if (scope.value === 'person') t = [['วันที่', 'สถานะ', 'หมายเหตุ'], ...history.value.map(h => [fd(h.date), h.status, h.note])];
      else if (one.value) t = [['เลขที่', 'เลขประจำตัว', 'ชื่อ-สกุล', 'สถานะ', 'หมายเหตุ'], ...rows.value.map(r => [r.no, r.studentId, r.name, r.status, r.note])];
      else t = [['เลขที่', 'เลขประจำตัว', 'ชื่อ-สกุล', ...K, 'ร้อยละมาเรียน', ...dates.value.map(fd)], ...rows.value.map(r => [r.no, r.studentId, r.name, ...n(r), r.n ? r.p : '', ...dates.value.map(d => r.by[d] ? r.by[d].status : '')])];
      const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\uFEFF' + [[title.value], [when.value], ...t].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      a.download = ('รายงานหน้าเสาธง ' + title.value + ' ' + from.value + (one.value ? '' : ' ถึง ' + to.value) + '.csv').replace(/[\\/:*?"<>|]/g, '-');
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    return { store, SCOPES, SPANS, DOW, CLS, ST, today, scope, span, view, cls, sid, from, to, q, only, sort, grid, more, rooms, people, person, one, rows, history, away, all, state, err, byClass, done, dates, trend, delta, watchlist, shown, months,
      title, when, unit, setSpan, pick, add, openClass, openPerson, others, mark, retry, csv, fd, short, wday, pct, print: () => window.print() };
  }
};
