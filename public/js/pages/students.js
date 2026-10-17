// pages/students.js : จัดการรายชื่อนักเรียน เพิ่ม/แก้ไข/ลบ/นำเข้ายกห้อง
import { ref, reactive, computed, watch } from 'vue';
import { store, classes, roster, guard, toast, reload } from '../store.js';
import { api } from '../api.js';

export default {
  template: `
<section>
  <div class="hero"><div><small>จัดการรายชื่อ</small><h1>นักเรียน</h1><p>ทั้งหมด {{store.students.length}} คน {{classes.length}} ห้อง</p></div></div>
  <div class="bar">
    <label class="f">ห้อง<select v-model="cls"><option v-for="c in classes" :key="c">{{c}}</option></select></label>
    <button class="btn" @click="open()">เพิ่มนักเรียน</button>
    <button class="btn soft" @click="bulk.show=true">นำเข้ายกห้อง</button>
  </div>
  <div class="card"><table><thead><tr><th>เลขที่</th><th>เลขประจำตัว</th><th>ชื่อ - สกุล</th><th>เพศ</th><th></th></tr></thead><tbody>
    <tr v-for="s in roster(cls)" :key="s.id"><td>{{s.number}}</td><td>{{s.studentId}}</td><td>{{s.name}}</td><td>{{s.gender}}</td>
      <td><button class="btn soft" @click="open(s)">แก้ไข</button> <button class="btn soft" @click="del(s)">ลบ</button></td></tr>
    <tr v-if="!roster(cls).length"><td colspan="5" class="empty">ยังไม่มีนักเรียน กด "เพิ่มนักเรียน" หรือ "นำเข้ายกห้อง"</td></tr>
  </tbody></table></div>

  <div class="modal" v-if="form" @click.self="form=null"><form class="card" @submit.prevent="save">
    <h3>{{form.id?'แก้ไขนักเรียน':'เพิ่มนักเรียน'}}</h3>
    <div class="grid2"><label class="f">ห้อง<input v-model="form.class" list="cl" required></label>
    <label class="f">เลขที่<input type="number" min="1" v-model.number="form.number" required></label></div>
    <datalist id="cl"><option v-for="c in classes" :key="c" :value="c"></option></datalist>
    <label class="f">เลขประจำตัว<input v-model="form.studentId" required></label>
    <label class="f">ชื่อ - สกุล (รวมคำนำหน้า)<input v-model="form.name" required></label>
    <label class="f">เพศ<select v-model="form.gender"><option>ชาย</option><option>หญิง</option></select></label>
    <div class="bar" style="justify-content:flex-end;margin:0"><button type="button" class="btn soft" @click="form=null">ยกเลิก</button><button class="btn" :disabled="store.busy">บันทึก</button></div>
  </form></div>

  <div class="modal" v-if="bulk.show" @click.self="bulk.show=false"><div class="card" style="max-width:580px">
    <h3>นำเข้ารายชื่อทีละมาก ๆ</h3>
    <p class="sub" style="margin:0">คัดลอก 4 คอลัมน์จาก Excel / Google Sheets มาวาง หรือเลือกไฟล์ CSV<br>คอลัมน์: <b>ห้อง · เลขที่ · เลขประจำตัว · ชื่อ-สกุล</b> (ได้ครั้งละ 400 คน ทุกห้องพร้อมกัน)</p>
    <input type="file" accept=".csv,.tsv,.txt" @change="readFile">
    <textarea rows="9" v-model="bulk.text" placeholder="อ.1/1&#9;1&#9;9001&#9;เด็กชายสมชาย ใจดี&#10;ป.1/1&#9;1&#9;10001&#9;เด็กหญิงวิภา รักเรียน"></textarea>
    <label class="f">แถวที่ไม่มีคอลัมน์ห้อง ให้ใช้ห้อง (เว้นว่างได้)<input v-model="bulk.cls" list="cl" placeholder="เช่น ป.1/1"></label>
    <p class="sub" style="margin:0" v-if="bulk.text">พบ {{preview}} รายการ</p>
    <div class="bar" style="justify-content:flex-end;margin:0"><button class="btn soft" @click="bulk.show=false">ยกเลิก</button><button class="btn" :disabled="store.busy||!preview" @click="doBulk">นำเข้า {{preview||''}} คน</button></div>
  </div></div>
</section>`,
  setup() {
    const cls = ref(''), form = ref(null), bulk = reactive({ show: false, cls: '', text: '' });
    watch(classes, c => { if (!c.includes(cls.value)) cls.value = c[0] || ''; }, { immediate: true });
    const open = s => form.value = s ? { ...s } : { id: '', class: cls.value, number: roster(cls.value).length + 1, studentId: '', name: '', gender: 'ชาย' };
    const save = () => guard(async () => { await api.saveStudent(form.value); form.value = null; await reload(); toast('บันทึกนักเรียนแล้ว'); });
    const del = s => { if (confirm('ลบ ' + s.name + ' ออกจากรายชื่อ? (ประวัติเช็คชื่อเดิมยังอยู่)')) guard(async () => { await api.delStudent(s.id); await reload(); }); };
    const parse = text => text.replace(/^\uFEFF/, '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
      const c = l.split(/\t|,/).map(x => x.trim());
      if (c.length >= 4) return { class: c[0], number: c[1], studentId: c[2], name: c.slice(3).join(' ') };
      const t = l.replace(/^\d{1,2}[.)]\s+/, ''), m = t.match(/^(\d{4,})\s+(.+)$/);
      return m ? { studentId: m[1], name: m[2] } : { studentId: '', name: t };
    }).filter(r => r.class !== 'ห้อง');
    const preview = computed(() => parse(bulk.text).length);
    const readFile = e => { const f = e.target.files[0]; if (f) f.text().then(t => bulk.text = t); };
    const doBulk = () => guard(async () => {
      const r = await api.importStudents(bulk.cls.trim(), parse(bulk.text));
      bulk.show = false; bulk.text = '';
      await reload(); toast('นำเข้า ' + r.count + ' คน (' + r.classes + ' ห้อง)');
    });
    return { store, classes, roster, cls, form, bulk, preview, readFile, open, save, del, doBulk };
  }
};
