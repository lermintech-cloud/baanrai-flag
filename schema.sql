-- schema.sql : สร้างตารางฐานข้อมูล D1 (รันครั้งเดียวในหน้า Console ของ D1)
CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  class TEXT NOT NULL,
  number INTEGER NOT NULL DEFAULT 0,
  student_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'ชาย'
);
CREATE TABLE IF NOT EXISTS attendance (
  date TEXT NOT NULL,
  class TEXT NOT NULL,
  student_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('มา','สาย','ขาด','ลา')),
  note TEXT DEFAULT '',
  PRIMARY KEY (date, class, student_id)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE INDEX IF NOT EXISTS idx_att_date ON attendance(date);
INSERT OR IGNORE INTO settings(key,value) VALUES
 ('school','โรงเรียนบ้านไร่'),
 ('area','สำนักงานเขตพื้นที่การศึกษาประถมศึกษาเชียงใหม่ เขต 5'),
 ('year','2569'),('term','2'),('head',''),('tg_chat','');
