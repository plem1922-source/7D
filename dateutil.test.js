'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const du = require('../js/dateutil');
const fmt = require('../js/format');

test('isValidDate: วันที่จริง/ไม่จริง', () => {
  assert.equal(du.isValidDate('2026-12-19'), true);
  assert.equal(du.isValidDate('2028-02-29'), true);   // ปีอธิกสุรทิน
  assert.equal(du.isValidDate('2027-02-29'), false);
  assert.equal(du.isValidDate('2026-13-01'), false);
  assert.equal(du.isValidDate('2026-04-31'), false);
  assert.equal(du.isValidDate('2026-1-5'), false);
  assert.equal(du.isValidDate(''), false);
  assert.equal(du.isValidDate(null), false);
  assert.equal(du.isValidDate(20261219), false);
});

test('addDays: ข้ามเดือน ข้ามปี ปีอธิกสุรทิน และย้อนหลัง', () => {
  assert.equal(du.addDays('2026-12-19', 6), '2026-12-25');
  assert.equal(du.addDays('2026-12-26', 7), '2027-01-02');
  assert.equal(du.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(du.addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(du.addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(du.addDays('2026-12-19', 0), '2026-12-19');
});

test('diffDays: นับถูกข้ามเดือน/ปี', () => {
  assert.equal(du.diffDays('2026-12-19', '2026-12-19'), 0);
  assert.equal(du.diffDays('2026-12-19', '2026-12-25'), 6);
  assert.equal(du.diffDays('2026-12-30', '2027-01-02'), 3);
  assert.equal(du.diffDays('2026-12-25', '2026-12-19'), -6);
});

test('weekday: 0=อาทิตย์ … 6=เสาร์', () => {
  assert.equal(du.weekday('2026-12-19'), 6);  // เสาร์
  assert.equal(du.weekday('2026-12-20'), 0);  // อาทิตย์
  assert.equal(du.weekday('2026-12-14'), 1);  // จันทร์
  assert.equal(du.weekday('1970-01-01'), 4);  // พฤหัส
  assert.equal(du.weekday('2000-01-01'), 6);  // เสาร์
  assert.equal(du.weekday('1999-12-31'), 5);  // ศุกร์
  assert.equal(du.weekday('1969-12-31'), 3);  // พุธ (ก่อน epoch ทดสอบ mod ของเลขลบ)
  assert.equal(du.weekday('1969-12-26'), 5);  // ศุกร์ (เลขวันติดลบมากพอจะให้ % ได้ค่าลบ)
});

test('nextWeekdayOnOrAfter', () => {
  assert.equal(du.nextWeekdayOnOrAfter('2026-12-26', 6), '2026-12-26'); // เสาร์ → ตัวเอง
  assert.equal(du.nextWeekdayOnOrAfter('2026-12-26', 1), '2026-12-28'); // เสาร์ → จันทร์
  assert.equal(du.nextWeekdayOnOrAfter('2026-12-26', 0), '2026-12-27');
  assert.equal(du.nextWeekdayOnOrAfter('2026-12-26', 5), '2027-01-01');
});

test('range: รวมวันต้น-ปลาย', () => {
  const r = du.range('2026-12-30', '2027-01-02');
  assert.deepEqual(r, ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(du.range('2026-12-19', '2026-12-19'), ['2026-12-19']);
});

test('todayStr: ใช้ปฏิทินท้องถิ่นของ Date ที่ส่งมา', () => {
  assert.equal(du.todayStr(new Date(2026, 11, 19, 23, 59, 59)), '2026-12-19');
  assert.equal(du.todayStr(new Date(2026, 0, 5, 0, 0, 1)), '2026-01-05');
});

test('toDayNum: โยน error เมื่อวันที่ไม่ถูกต้อง', () => {
  assert.throws(() => du.toDayNum('2026-02-30'));
});

test('format.number/baht: เลขกลมไม่มีทศนิยม เศษแสดง 2 ตำแหน่ง', () => {
  assert.equal(fmt.baht(1350), '฿1,350');
  assert.equal(fmt.baht(242.857), '฿242.86');
  assert.equal(fmt.baht(258.3333), '฿258.33');
  assert.equal(fmt.baht(225), '฿225');
  assert.equal(fmt.baht(0), '฿0');
  assert.equal(fmt.baht(1234567.5), '฿1,234,567.50');
  assert.equal(fmt.number(-107.14), '-107.14');
  assert.equal(fmt.number(0.004), '0');
  assert.equal(fmt.number(999.999), '1,000');
});

test('format.parseMoney: รับรูปแบบที่คนพิมพ์จริง ปฏิเสธขยะ', () => {
  const okv = (s) => { const r = fmt.parseMoney(s); assert.equal(r.ok, true, s); return r.value; };
  assert.equal(okv('120'), 120);
  assert.equal(okv(' 49.50 '), 49.5);
  assert.equal(okv('1,234.5'), 1234.5);
  assert.equal(okv('๑๐๐'), 100);
  assert.equal(okv('.5'), 0.5);
  assert.equal(okv('50.'), 50);
  assert.equal(okv('0'), 0);
  for (const s of ['', '   ', 'abc', '-5', '1e3', '12a', '1.2.3', '10.005', '--', '+5', '฿50']) {
    assert.equal(fmt.parseMoney(s).ok, false, 'ต้องปฏิเสธ: ' + JSON.stringify(s));
  }
  assert.equal(fmt.parseMoney(null).ok, false);
  assert.equal(fmt.parseMoney(undefined).ok, false);
  assert.match(fmt.parseMoney('10.005').error, /ทศนิยม/);
});

test('format.percent / วันที่ไทย', () => {
  assert.equal(fmt.percent(50), '50%');
  assert.equal(fmt.percent(20.588), '20.6%');
  assert.equal(fmt.dateShort('2026-12-19'), '19 ธ.ค.');
  assert.equal(fmt.dateWithYear('2026-12-19'), '19 ธ.ค. 2569');
  assert.equal(fmt.dateWithWeekday('2026-12-19'), 'ส. 19 ธ.ค.');
  assert.equal(fmt.weekdayName('2026-12-20'), 'วันอาทิตย์');
  assert.equal(fmt.weekRange('2026-12-14', '2026-12-20'), '14 ธ.ค. – 20 ธ.ค.');
});
