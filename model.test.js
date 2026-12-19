'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const du = require('../js/dateutil');
const calc = require('../js/calc');
const model = require('../js/model');

let seq = 0;
const makeId = () => 'id' + (++seq);

const SAT = '2026-12-19'; // วันเสาร์ — วันที่เปิดใช้ครั้งแรกในเทสต์ส่วนใหญ่

function ok(res) {
  assert.equal(res.ok, true, 'ควรสำเร็จ แต่ error: ' + res.error);
  return res.state;
}
function bad(res, pattern) {
  assert.equal(res.ok, false, 'ควรล้มเหลว');
  if (pattern) assert.match(res.error, pattern);
}

function fresh(income = 2000, saving = 300, today = SAT) {
  return ok(model.setupFirstWeek(model.emptyState(), { income, saving }, today, makeId));
}
function addE(state, date, amount, today, category = 'อาหาร', note = '') {
  return ok(model.addExpense(state, { date, amount, category, note }, today, makeId));
}

// ---------------------------------------------------------------- สัปดาห์แรก (L3-B)

test('L3-B: เปิดครั้งแรกกลางสัปดาห์ → นับ 7 วันเต็มจากวันนี้', () => {
  const s = fresh(2000, 300, '2026-12-16'); // วันพุธ
  const w = s.weeks[0];
  assert.equal(w.startDate, '2026-12-16');
  assert.equal(w.endDate, '2026-12-22');
  assert.equal(calc.weekLength(w), 7);
  assert.equal(w.closed, false);
  assert.equal(s.settings.startWeekday, 3); // พุธ
  const r = calc.computeWeek(w, s.expenses, '2026-12-16');
  assert.equal(r.daysLeft, 7);
  assert.equal(r.todayBudget, 242.86);
});

test('setupFirstWeek: ตรวจ input และตั้งค่าซ้ำไม่ได้', () => {
  const e = model.emptyState();
  bad(model.setupFirstWeek(e, { income: 0, saving: 0 }, SAT, makeId), /มากกว่า 0/);
  bad(model.setupFirstWeek(e, { income: 1000, saving: -1 }, SAT, makeId), /ติดลบ/);
  bad(model.setupFirstWeek(e, { income: 1000, saving: 1001 }, SAT, makeId), /ไม่มากกว่า/);
  bad(model.setupFirstWeek(e, { income: NaN, saving: 0 }, SAT, makeId), /ตัวเลข/);
  bad(model.setupFirstWeek(e, { income: 'abc', saving: 0 }, SAT, makeId), /ตัวเลข/);
  bad(model.setupFirstWeek(e, { income: 1000.123, saving: 0 }, SAT, makeId), /ทศนิยม/);
  bad(model.setupFirstWeek(e, { income: Infinity, saving: 0 }, SAT, makeId), /ตัวเลข/);
  bad(model.setupFirstWeek(e, { income: 1000, saving: 0 }, 'xx', makeId), /วันที่/);
  const s = fresh();
  bad(model.setupFirstWeek(s, { income: 1000, saving: 0 }, SAT, makeId), /ไปแล้ว/);
  // เงินเก็บ 0 และ เก็บ = ได้รับ เป็นค่าที่ยอมรับได้
  ok(model.setupFirstWeek(e, { income: 1000, saving: 0 }, SAT, makeId));
  ok(model.setupFirstWeek(e, { income: 1000, saving: 1000 }, SAT, makeId));
});

// ---------------------------------------------------------------- ปิดสัปดาห์ / ไม่ยกยอด

test('sync: ก่อนจบ = ready, พ้นวันสุดท้าย = ปิดสัปดาห์เก่าและต้องเริ่มสัปดาห์ใหม่', () => {
  const s = fresh(); // 19 – 25 ธ.ค.
  assert.equal(model.sync(s, '2026-12-19').phase, 'ready');
  assert.equal(model.sync(s, '2026-12-25').phase, 'ready');   // วันสุดท้ายยังใช้งานได้
  const r = model.sync(s, '2026-12-26');
  assert.equal(r.phase, 'needNewWeek');
  assert.equal(r.state.weeks[0].closed, true);
  assert.deepEqual(r.closedIds, [s.weeks[0].id]);
  assert.equal(s.weeks[0].closed, false, 'ต้องไม่แก้ state เดิม');
  // เรียกซ้ำไม่ปิดซ้ำ
  const again = model.sync(r.state, '2026-12-26');
  assert.equal(again.phase, 'needNewWeek');
  assert.deepEqual(again.closedIds, []);
});

test('sync: ยังไม่มีสัปดาห์ = setup', () => {
  assert.equal(model.sync(model.emptyState(), SAT).phase, 'setup');
});

test('No Carry Over: สัปดาห์ใหม่เริ่มจากเงินที่กรอกใหม่ ไม่เอาเงินเหลือสัปดาห์เก่ามารวม', () => {
  let s = fresh(2000, 300);                 // งบ 1,700 ใช้ไป 200 → เหลือ 1,500 (ห้ามยก)
  s = addE(s, '2026-12-19', 200, '2026-12-19');
  const old = calc.computeWeek(s.weeks[0], s.expenses, '2026-12-25');
  assert.equal(old.remaining, 1500);

  const today = '2026-12-26';
  const synced = model.sync(s, today);
  const res = model.startNextWeek(synced.state, { income: 1500, saving: 200 }, today, makeId);
  const s2 = ok(res);
  assert.equal(s2.weeks.length, 2);
  const w2 = s2.weeks[1];
  assert.equal(w2.startDate, '2026-12-26');
  assert.equal(w2.endDate, '2027-01-01');
  assert.equal(w2.closed, false);
  const r2 = calc.computeWeek(w2, s2.expenses, today);
  assert.equal(r2.budget, 1300);            // 1500 − 200 เท่านั้น
  assert.equal(r2.remaining, 1300);         // ไม่ใช่ 2,800
  assert.equal(r2.spent, 0);
  assert.equal(r2.todayBudget, 185.71);     // 1300 ÷ 7
  // สัปดาห์เก่าถูกเก็บไว้ครบ
  assert.equal(s2.weeks[0].closed, true);
  assert.equal(calc.expensesOfWeek(s2.weeks[0], s2.expenses).length, 1);
  assert.equal(calc.computeWeek(s2.weeks[0], s2.expenses, today).spent, 200);
});

test('startNextWeek: ใช้ไม่ได้ถ้าสัปดาห์ปัจจุบันยังไม่จบ / ตรวจ input', () => {
  const s = fresh();
  bad(model.startNextWeek(s, { income: 1000, saving: 0 }, '2026-12-22', makeId), /ยังไม่ถึง/);
  const synced = model.sync(s, '2026-12-26').state;
  bad(model.startNextWeek(synced, { income: 1000, saving: 2000 }, '2026-12-26', makeId), /ไม่มากกว่า/);
});

test('startNextWeek: เรียกโดยไม่ sync ก่อน ก็ปิดสัปดาห์เก่าให้เอง', () => {
  const s = fresh();
  const s2 = ok(model.startNextWeek(s, { income: 1000, saving: 100 }, '2026-12-26', makeId));
  assert.equal(s2.weeks[0].closed, true);
  assert.equal(s2.weeks.length, 2);
});

// ---------------------------------------------------------------- ช่วงวันของสัปดาห์ถัดไป

test('nextWeekRange: ปกติต่อเนื่อง 7 วัน ไม่มีช่องว่าง', () => {
  const s = model.sync(fresh(), '2026-12-26').state;
  const r = model.nextWeekRange(s, '2026-12-26');
  assert.deepEqual(r, { startDate: '2026-12-26', endDate: '2027-01-01', transition: false, gapDays: 0 });
  // เปิดแอปช้า 3 วัน — ยังอยู่ในรอบเดียวกัน
  const r3 = model.nextWeekRange(s, '2026-12-29');
  assert.equal(r3.startDate, '2026-12-26');
  assert.equal(r3.gapDays, 0);
});

test('nextWeekRange: ไม่ได้เปิดแอปข้ามหลายสัปดาห์ → ข้ามไปรอบที่มีวันนี้ (gapDays บอกวันที่ไม่ได้บันทึก)', () => {
  const s = model.sync(fresh(), '2027-01-08').state;
  const r = model.nextWeekRange(s, '2027-01-08');
  assert.equal(r.startDate, '2027-01-02');
  assert.equal(r.endDate, '2027-01-08');
  assert.equal(r.gapDays, 7);
  assert.equal(du.weekday(r.startDate), du.weekday('2026-12-19')); // ยังคงวันเริ่มเดิม
});

test('เปลี่ยนวันเริ่มสัปดาห์ → มีสัปดาห์ปรับรอบสั้น 1 ครั้ง แล้วกลับเป็น 7 วันที่เริ่มตรงวันที่เลือก', () => {
  let s = fresh();                                     // เสาร์ 19 – ศุกร์ 25
  s = ok(model.updateSettings(s, { startWeekday: 1 })); // เปลี่ยนเป็นจันทร์
  const preview = model.previewNextRange(s, 1);
  assert.deepEqual(preview, { startDate: '2026-12-26', endDate: '2026-12-27', transition: true, gapDays: 0 });

  // สัปดาห์ปรับรอบ (เสาร์–อาทิตย์ = 2 วัน) ไม่มีช่องว่างจากสัปดาห์เดิม
  const today = '2026-12-26';
  const s2 = ok(model.startNextWeek(s, { income: 400, saving: 0 }, today, makeId));
  const w2 = s2.weeks[1];
  assert.equal(calc.weekLength(w2), 2);
  const r2 = calc.computeWeek(w2, s2.expenses, today);
  assert.equal(r2.daysLeft, 2);
  assert.equal(r2.todayBudget, 200);                    // สูตรรองรับสัปดาห์สั้นถูกต้อง

  // สัปดาห์ถัดไปเริ่มวันจันทร์ 28 ครบ 7 วัน
  const s3a = model.sync(s2, '2026-12-28').state;
  const nr = model.nextWeekRange(s3a, '2026-12-28');
  assert.deepEqual(nr, { startDate: '2026-12-28', endDate: '2027-01-03', transition: false, gapDays: 0 });
  assert.equal(du.weekday(nr.startDate), 1);
});

test('เปลี่ยนวันเริ่มสัปดาห์: ไม่กระทบสัปดาห์ปัจจุบันที่กำลังใช้อยู่', () => {
  let s = fresh();
  s = addE(s, '2026-12-19', 100, SAT);
  const before = calc.computeWeek(s.weeks[0], s.expenses, '2026-12-20');
  s = ok(model.updateSettings(s, { startWeekday: 1 }));
  const after = calc.computeWeek(s.weeks[0], s.expenses, '2026-12-20');
  assert.deepEqual(after, before);
  assert.equal(s.weeks[0].startDate, '2026-12-19');
  assert.equal(s.weeks[0].endDate, '2026-12-25');
});

test('updateSettings: ตรวจค่าวัน', () => {
  const s = fresh();
  bad(model.updateSettings(s, { startWeekday: 7 }));
  bad(model.updateSettings(s, { startWeekday: -1 }));
  bad(model.updateSettings(s, { startWeekday: 1.5 }));
  bad(model.updateSettings(s, { startWeekday: '1' }));
  assert.equal(ok(model.updateSettings(s, { startWeekday: 0 })).settings.startWeekday, 0);
});

// ---------------------------------------------------------------- รายจ่าย: เพิ่ม/แก้/ลบ + คำนวณใหม่

test('CRUD: ทุกครั้งที่เพิ่ม/แก้/ลบ/เปลี่ยนงบ/เปลี่ยนเงินเก็บ → ตัวเลขคำนวณใหม่ถูกต้อง', () => {
  const tdy = '2026-12-20';                       // วันที่ 2 ของสัปดาห์
  let s = fresh();                                // 19–25, งบ 1,700
  const view = () => calc.computeWeek(s.weeks[0], s.expenses, tdy);

  assert.equal(view().todayBudget, 283.33);       // 1700 ÷ 6 (ยังไม่มีรายจ่าย)

  s = addE(s, '2026-12-19', 350, tdy);            // เพิ่ม
  assert.equal(view().remaining, 1350);
  assert.equal(view().todayBudget, 225);          // 1350 ÷ 6

  const id = s.expenses[0].id;
  s = ok(model.updateExpense(s, id, { date: '2026-12-19', amount: 150, category: 'อาหาร', note: '' }, tdy)); // แก้
  assert.equal(view().remaining, 1550);
  assert.equal(view().todayBudget, 258.33);

  s = ok(model.updateWeekMoney(s, s.weeks[0].id, { income: 2000, saving: 500 })); // เปลี่ยนเงินเก็บ
  assert.equal(view().budget, 1500);
  assert.equal(view().remaining, 1350);
  assert.equal(view().todayBudget, 225);

  s = ok(model.updateWeekMoney(s, s.weeks[0].id, { income: 2600, saving: 500 })); // เปลี่ยนเงินที่ได้รับ (งบ)
  assert.equal(view().budget, 2100);
  assert.equal(view().todayBudget, 325);          // (2100−150) ÷ 6

  s = ok(model.deleteExpense(s, id));             // ลบ
  assert.equal(view().spent, 0);
  assert.equal(view().todayBudget, 350);          // 2100 ÷ 6
  assert.equal(s.expenses.length, 0);
});

test('เพิ่มรายจ่าย: ตรวจข้อมูลไม่ถูกต้องทุกแบบ', () => {
  const s = fresh();
  const t = '2026-12-21';
  const base = { date: '2026-12-20', amount: 50, category: 'อาหาร', note: '' };
  const tryAdd = (patch) => model.addExpense(s, { ...base, ...patch }, t, makeId);

  ok(tryAdd({}));
  bad(tryAdd({ amount: 0 }), /มากกว่า 0/);
  bad(tryAdd({ amount: -5 }), /มากกว่า 0/);
  bad(tryAdd({ amount: NaN }), /ตัวเลข/);
  bad(tryAdd({ amount: '50' }), /ตัวเลข/);
  bad(tryAdd({ amount: undefined }), /ตัวเลข/);
  bad(tryAdd({ amount: 10.005 }), /ทศนิยม/);
  bad(tryAdd({ amount: 1e8 }), /มากเกินไป/);
  bad(tryAdd({ date: '2026-02-30' }), /วันที่/);
  bad(tryAdd({ date: '' }), /วันที่/);
  bad(tryAdd({ date: '2026-12-22' }), /ล่วงหน้า/);          // อนาคต
  bad(tryAdd({ date: '2026-12-10' }), /ไม่อยู่ในสัปดาห์/);  // ก่อนสัปดาห์แรก
  bad(tryAdd({ category: 'ของแปลก' }), /หมวดหมู่/);
  bad(tryAdd({ note: 'x'.repeat(101) }), /ยาวเกิน/);
  ok(tryAdd({ note: 'x'.repeat(100) }));
  ok(tryAdd({ amount: 0.01 }));
  ok(tryAdd({ amount: 99.99 }));
});

test('เพิ่มรายจ่าย: trim รายละเอียด และปัดจำนวนเงินเป็น 2 ตำแหน่ง', () => {
  const s = fresh();
  const s2 = addE(s, '2026-12-19', 12.5, SAT, 'เครื่องดื่ม', '  ชานม  ');
  assert.equal(s2.expenses[0].note, 'ชานม');
  assert.equal(s2.expenses[0].amount, 12.5);
});

test('ทุกหมวดหมู่ที่สเปกกำหนดใช้ได้', () => {
  let s = fresh();
  for (const c of ['อาหาร', 'เครื่องดื่ม', 'เดินทาง', 'การเรียน', 'ช้อปปิ้ง', 'บันเทิง', 'สุขภาพ', 'อื่น ๆ']) {
    s = addE(s, SAT, 10, SAT, c);
  }
  assert.equal(s.expenses.length, 8);
});

test('แก้รายจ่าย: ย้ายวันที่ข้ามสัปดาห์ได้ และตัวเลขทั้งสองสัปดาห์ถูกต้อง', () => {
  let s = fresh();                                                       // สัปดาห์ 1: 19–25 ธ.ค.
  s = ok(model.startNextWeek(s, { income: 1000, saving: 0 }, '2026-12-26', makeId)); // สัปดาห์ 2: 26 ธ.ค. – 1 ม.ค.
  const today = '2026-12-27';
  s = addE(s, '2026-12-27', 100, today);
  const id = s.expenses[0].id;
  assert.equal(calc.computeWeek(s.weeks[1], s.expenses, today).spent, 100);
  assert.equal(calc.computeWeek(s.weeks[0], s.expenses, today).spent, 0);

  s = ok(model.updateExpense(s, id, { date: '2026-12-22', amount: 100, category: 'อาหาร', note: '' }, today));
  assert.equal(calc.computeWeek(s.weeks[1], s.expenses, today).spent, 0);
  assert.equal(calc.computeWeek(s.weeks[0], s.expenses, today).spent, 100);
});

test('แก้/ลบรายการที่ไม่มีอยู่ → error', () => {
  const s = fresh();
  bad(model.updateExpense(s, 'nope', { date: SAT, amount: 1, category: 'อาหาร', note: '' }, SAT), /ไม่พบ/);
  bad(model.deleteExpense(s, 'nope'), /ไม่พบ/);
});

test('แก้รายจ่ายแล้วข้อมูลไม่ถูกต้อง → state เดิมไม่เปลี่ยน', () => {
  let s = fresh();
  s = addE(s, SAT, 100, SAT);
  const snapshot = JSON.stringify(s);
  bad(model.updateExpense(s, s.expenses[0].id, { date: SAT, amount: -1, category: 'อาหาร', note: '' }, SAT));
  assert.equal(JSON.stringify(s), snapshot);
});

// ---------------------------------------------------------------- L4: สัปดาห์ที่ปิดแล้ว

test('L4-a: สัปดาห์ที่ปิดแล้วแก้รายจ่ายได้ และไม่กระทบสัปดาห์อื่น', () => {
  let s = fresh(2000, 300);                                  // สัปดาห์ 1
  s = addE(s, '2026-12-20', 400, '2026-12-20');
  s = ok(model.startNextWeek(s, { income: 1000, saving: 100 }, '2026-12-26', makeId)); // สัปดาห์ 2
  const today = '2026-12-27';
  s = addE(s, '2026-12-27', 50, today);

  const w2Before = calc.computeWeek(s.weeks[1], s.expenses, today);

  // แก้ของสัปดาห์ที่ปิดแล้ว
  const id = s.expenses.find(e => e.date === '2026-12-20').id;
  s = ok(model.updateExpense(s, id, { date: '2026-12-20', amount: 900, category: 'เดินทาง', note: 'แก้' }, today));
  s = addE(s, '2026-12-23', 77, today);                       // เพิ่มย้อนหลังในสัปดาห์ที่ปิดแล้ว

  const w1 = calc.computeWeek(s.weeks[0], s.expenses, today);
  assert.equal(w1.spent, 977);
  assert.equal(w1.remaining, 723);
  assert.equal(w1.status, 'ended');

  const w2After = calc.computeWeek(s.weeks[1], s.expenses, today);
  assert.deepEqual(w2After, w2Before, 'สัปดาห์ 2 ต้องไม่เปลี่ยนเพราะไม่มี carry over');
});

test('แก้เงินที่ได้รับ/เงินเก็บของสัปดาห์ที่ปิดแล้วไม่ได้', () => {
  const s = ok(model.startNextWeek(fresh(), { income: 1000, saving: 0 }, '2026-12-26', makeId));
  bad(model.updateWeekMoney(s, s.weeks[0].id, { income: 5000, saving: 0 }), /ปิดแล้ว/);
  bad(model.updateWeekMoney(s, 'nope', { income: 5000, saving: 0 }), /ไม่พบ/);
  bad(model.updateWeekMoney(s, s.weeks[1].id, { income: 100, saving: 200 }), /ไม่มากกว่า/);
});

// ---------------------------------------------------------------- ประวัติแยกตามสัปดาห์

test('ประวัติรายจ่ายแยกตามสัปดาห์ และเรียงใหม่→เก่า', () => {
  let s = fresh();
  s = addE(s, '2026-12-19', 10, '2026-12-19');
  s = addE(s, '2026-12-21', 20, '2026-12-21');
  s = addE(s, '2026-12-21', 30, '2026-12-21');
  s = ok(model.startNextWeek(s, { income: 1000, saving: 0 }, '2026-12-26', makeId));
  s = addE(s, '2026-12-26', 40, '2026-12-26');

  const w1 = model.expensesOfWeekSorted(s, s.weeks[0]);
  const w2 = model.expensesOfWeekSorted(s, s.weeks[1]);
  assert.equal(w1.length, 3);
  assert.equal(w2.length, 1);
  assert.deepEqual(w1.map(e => e.date), ['2026-12-21', '2026-12-21', '2026-12-19']);
  assert.deepEqual(model.weeksNewestFirst(s).map(w => w.startDate), ['2026-12-26', '2026-12-19']);
  assert.equal(model.weekForDate(s, '2026-12-25').id, s.weeks[0].id);
  assert.equal(model.weekForDate(s, '2026-12-26').id, s.weeks[1].id);
  assert.equal(model.weekForDate(s, '2025-01-01'), null);
});

// ---------------------------------------------------------------- immutability / validateState

test('ทุก operation ไม่แก้ state เดิม', () => {
  const s = fresh();
  const snap = JSON.stringify(s);
  model.addExpense(s, { date: SAT, amount: 5, category: 'อาหาร', note: '' }, SAT, makeId);
  model.updateWeekMoney(s, s.weeks[0].id, { income: 3000, saving: 1 });
  model.updateSettings(s, { startWeekday: 2 });
  model.sync(s, '2030-01-01');
  model.startNextWeek(s, { income: 10, saving: 0 }, '2030-01-01', makeId);
  model.previewNextRange(s, 3);
  assert.equal(JSON.stringify(s), snap);
});

test('validateState: ยอมรับ state ที่ถูกต้องและปฏิเสธ state เสียแบบต่าง ๆ', () => {
  const good = fresh();
  assert.equal(model.validateState(good), null);
  assert.equal(model.validateState(model.emptyState()), null);

  const mut = (fn) => { const c = model.clone(good); fn(c); return model.validateState(c); };
  assert.ok(model.validateState(null));
  assert.ok(model.validateState('x'));
  assert.ok(mut(c => { c.version = 2; }));
  assert.ok(mut(c => { c.settings.startWeekday = 9; }));
  assert.ok(mut(c => { delete c.settings; }));
  assert.ok(mut(c => { c.weeks = {}; }));
  assert.ok(mut(c => { c.weeks[0].startDate = '2026-02-30'; }));
  assert.ok(mut(c => { c.weeks[0].endDate = '2026-12-01'; }));          // จบก่อนเริ่ม
  assert.ok(mut(c => { c.weeks[0].income = -5; }));
  assert.ok(mut(c => { c.weeks[0].saving = c.weeks[0].income + 1; }));
  assert.ok(mut(c => { c.weeks[0].closed = 'no'; }));
  assert.ok(mut(c => { c.weeks.push(model.clone(c.weeks[0])); }));      // id ซ้ำ/ซ้อนกัน
  assert.ok(mut(c => { c.weeks.push({ ...c.weeks[0], id: 'other' }); })); // ซ้อนกัน
  assert.ok(mut(c => { c.expenses.push({ id: 'e', date: SAT, amount: 0, category: 'อาหาร', note: '' }); }));
  assert.ok(mut(c => { c.expenses.push({ id: 'e', date: 'bad', amount: 5, category: 'อาหาร', note: '' }); }));
  assert.ok(mut(c => { c.expenses.push({ id: 'e', date: SAT, amount: 5, category: 'อาหาร' }); }));
  assert.ok(mut(c => {
    const e = { id: 'e', date: SAT, amount: 5, category: 'อาหาร', note: '' };
    c.expenses.push(e, { ...e });
  }));
});

// ---------------------------------------------------------------- สถานการณ์จริงทั้งสัปดาห์

test('SCENARIO: ใช้งานจริงทั้งสัปดาห์ตามตัวอย่างในสเปก แล้วปิดรอบ เริ่มรอบใหม่', () => {
  // เปิดวันเสาร์ ได้ 2,000 เก็บ 300
  let s = fresh(2000, 300);
  const days = du.range('2026-12-19', '2026-12-25');
  const spend = [350, 0, 150, 200, 0, 400, 100];  // รวม 1,200
  const budgetsToday = [];

  days.forEach((d, i) => {
    const r0 = calc.computeWeek(s.weeks[0], s.expenses, d);
    budgetsToday.push(r0.todayBudget);
    if (spend[i] > 0) s = addE(s, d, spend[i], d);
  });
  // วัน 1: 242.86, วัน 2: 225 (ตามสเปก), …
  assert.equal(budgetsToday[0], 242.86);
  assert.equal(budgetsToday[1], 225);
  assert.equal(budgetsToday[2], 270);       // 1350 ÷ 5
  assert.equal(budgetsToday[3], 300);       // (1350−150) ÷ 4 = 300
  assert.equal(budgetsToday[4], 333.33);    // (1200−200) ÷ 3
  assert.equal(budgetsToday[5], 500);       // 1000 ÷ 2
  assert.equal(budgetsToday[6], 600);       // 600 ÷ 1 (วันสุดท้าย ไม่หารศูนย์)

  const last = calc.computeWeek(s.weeks[0], s.expenses, '2026-12-25');
  assert.equal(last.spent, 1200);
  assert.equal(last.remaining, 500);

  // ปิดรอบ
  const summary = calc.summarizeWeek(s.weeks[0], s.expenses, '2026-12-26');
  assert.equal(summary.leftover, 500);
  assert.equal(summary.actualSaving, 800);  // 2000 − 1200
  assert.equal(summary.savingDiff, 500);
  assert.deepEqual(summary.maxDay, { date: '2026-12-24', amount: 400 });
  assert.equal(summary.minDay.amount, 0);
  assert.equal(summary.minDay.date, '2026-12-20');
  assert.equal(summary.minDay.tieCount, 2);
});
