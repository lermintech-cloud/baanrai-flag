// parts/charts.js : กราฟที่ใช้ในหน้ารายงาน (วาดเองด้วย SVG/HTML ไม่ต้องโหลดไลบรารีเพิ่ม)
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { ST, tot } from '../store.js';

const share = (r, k) => Math.round(r[k] * 1000 / tot(r)) / 10;

// แถบสัดส่วน มา/สาย/ขาด/ลา ของ 1 รายการ
export const StackBar = {
  props: { r: Object, thin: Boolean },
  template: `<div class="stack" :class="{thin}" role="img" :aria-label="label" :title="label">
    <i v-for="t in parts" :key="t.k" :class="'m-'+t.c" :style="{flexGrow:r[t.k]}"></i></div>`,
  setup(p) {
    const parts = computed(() => ST.filter(t => p.r[t.k] > 0));
    const label = computed(() => parts.value.map(t => `${t.k} ${p.r[t.k]} (${share(p.r, t.k)}%)`).join(' · ') || 'ไม่มีข้อมูล');
    return { parts, label };
  }
};

// กราฟเส้นอัตราการมาเรียนรายวัน  data: [{date, p, มา, สาย, ขาด, ลา}]
export const TrendLine = {
  props: { data: Array, long: Function, short: Function },
  template: `
<div class="line" ref="box">
  <svg :width="w" :height="H" tabindex="0" role="img" :aria-label="aria"
    @pointermove="move" @pointerdown="move" @pointerleave="at=-1" @blur="at=-1" @focus="at=data.length-1"
    @keydown.left.prevent="at=Math.max(0,at-1)" @keydown.right.prevent="at=Math.min(data.length-1,at+1)">
    <g v-for="t in ticks" :key="t"><line :x1="L" :x2="w-R" :y1="y(t)" :y2="y(t)" class="grid"/><text :x="L-8" :y="y(t)+4" text-anchor="end">{{t}}%</text></g>
    <g v-if="min<90"><line :x1="L" :x2="w-R" :y1="y(90)" :y2="y(90)" class="goal"/></g>
    <path :d="area" class="area"/><path :d="path" class="path"/>
    <line v-if="at>=0" :x1="x(at)" :x2="x(at)" :y1="T" :y2="H-B" class="cross"/>
    <template v-for="(d,i) in data" :key="d.date"><circle v-if="data.length<=14||i===at||i===data.length-1" :cx="x(i)" :cy="y(d.p)" :r="i===at?6:4.5" class="dot"/></template>
    <text v-for="i in xt" :key="'x'+i" :x="x(i)" :y="H-6" :text-anchor="data.length===1?'middle':i===0?'start':i===data.length-1?'end':'middle'">{{short(data[i].date)}}</text>
  </svg>
  <div class="tip" v-if="at>=0&&data[at]" :style="{left:Math.min(Math.max(x(at),92),w-92)+'px'}">
    <b>{{data[at].p}}%</b> {{long(data[at].date)}}<br>
    <span v-for="t in ST" :key="t.k"><i :class="'m-'+t.c"></i>{{t.k}} {{data[at][t.k]}}</span></div>
</div>`,
  setup(p) {
    const box = ref(null), w = ref(320), at = ref(-1), H = 220, L = 44, R = 14, T = 14, B = 28;
    let ro;
    onMounted(() => { ro = new ResizeObserver(e => w.value = Math.max(240, Math.floor(e[0].contentRect.width))); ro.observe(box.value); });
    onUnmounted(() => ro && ro.disconnect());
    const min = computed(() => Math.min(80, Math.floor(Math.min(...p.data.map(d => d.p)) / 20) * 20));
    const ticks = computed(() => { const s = min.value >= 80 ? 5 : min.value >= 60 ? 10 : 20, o = []; for (let v = min.value; v <= 100; v += s) o.push(v); return o; });
    const x = i => p.data.length === 1 ? (L + w.value - R) / 2 : L + 6 + i * (w.value - L - R - 12) / (p.data.length - 1);
    const y = v => T + (100 - v) * (H - T - B) / (100 - min.value);
    const path = computed(() => p.data.map((d, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(d.p)).join(''));
    const area = computed(() => path.value + `L${x(p.data.length - 1)} ${H - B}L${x(0)} ${H - B}Z`);
    const xt = computed(() => {
      const n = p.data.length, k = Math.min(n, Math.max(2, Math.floor((w.value - L) / 95)));
      return n === 1 ? [0] : [...new Set(Array.from({ length: k }, (_, i) => Math.round(i * (n - 1) / (k - 1))))];
    });
    const move = e => {
      const px = e.clientX - box.value.getBoundingClientRect().left; let b = 0;
      p.data.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(b) - px)) b = i; });
      at.value = b;
    };
    const aria = computed(() => 'กราฟอัตราการมาเรียนรายวัน ' + p.data.map(d => p.short(d.date) + ' ' + d.p + '%').join(', '));
    return { box, w, at, H, L, R, T, B, min, ticks, x, y, path, area, xt, move, aria, ST };
  }
};
