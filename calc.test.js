'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const calc = require('../js/calc');

// สัปดาห์ตัวอย่างตามสเปก: ได้ 2,000 เก็บ 300 → ใช้จ่าย 1,700 / 7 วัน (จันทร์ 14 – อาทิตย์ 20 ธ.ค. 2026)
const W = { startDate: '2026-12-14', endDate: '2026-12-20', income: 2000, saving: 300 };
const D1 = '2026-12-14', D2 = '2026-12-15', D3 = '2026-12-16', D7 = '2026-12-20', AFTER = '2026-12-21';

let n = 0;
const ex = (date, amount, category = 'อาหาร', note = '') => ({ id: 'x' + (++n), date, amount, category, note });

function allFinite(obj) {
  for (const [k, v] of Object.entries(obj)) {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `${k} ต้องเป็นเลขจำกัด แต่ได้ ${v}`);
  }
}

// ---------------------------------------------------------------- ตัวอย่างในสเปก

test('SPEC: เริ่มต้น 1,700 / 7 วัน = 242.86 บาท/วัน', () => {
  const r = calc.computeWeek(W, [], D1);
  assert.equal(r.budget, 1700);
  assert.equal(r.spent, 0);
  assert.equal(r.remaining, 1700);
  assert.equal(r.daysLeft, 7);
  assert.equal(r.todayBudget, 242.86);
  assert.equal(r.todayRemaining, 242.86);
});

test('SPEC: วันแรกใช้ 350 → เหลือ 1,350 เหลือ 6 วัน → 225/วัน', () => {
  const e = [ex(D1, 350)];
  const d1 = calc.computeWeek(W, e, D1);
  assert.equal(d1.remaining, 1350);
  assert.equal(d1.daysAfterToday, 6);
  assert.equal(d1.tomorrowBudget, 225);
  // ใช้เกินงบวันนี้ 107.14 → วันนี้เหลือ 0 และแจ้งเกิน
  assert.equal(d1.todayRemaining, 0);
  assert.equal(d1.todayOver, 107.14);
  assert.equal(d1.isOverToday, true);
  // วันถัดไป งบวันนี้ต้องเท่ากับ 225 ตามที่คาดไว้
  const d2 = calc.computeWeek(W, e, D2);
  assert.equal(d2.daysLeft, 6);
  assert.equal(d2.todayBudget, 225);
  assert.equal(d2.todayRemaining, 225);
});

test('SPEC: วันแรกใช้ 150 → เหลือ 1,550 เหลือ 6 วัน → 258.33/วัน (เพิ่มส่วนต่างให้วันที่เหลือ)', () => {
  const e = [ex(D1, 150)];
  const d1 = calc.computeWeek(W, e, D1);
  assert.equal(d1.remaining, 1550);
  assert.equal(d1.tomorrowBudget, 258.33);
  assert.equal(d1.todayRemaining, 92.86);   // 242.857 − 150
  assert.equal(d1.isOverToday, false);
  const d2 = calc.computeWeek(W, e, D2);
  assert.equal(d2.todayBudget, 258.33);
});

test('SPEC: เงินใช้จ่ายคงเหลือ = ทั้งหมด − สะสม และเปอร์เซ็นต์การใช้เงิน', () => {
  const r = calc.computeWeek(W, [ex(D1, 600), ex(D2, 250)], D2);
  assert.equal(r.spent, 850);
  assert.equal(r.remaining, 850);
  assert.equal(r.percentUsed, 50);
  const r2 = calc.computeWeek(W, [ex(D1, 350)], D1);
  assert.equal(r2.percentUsed, 20.6);
});

test('ใช้พอดีงบวันนี้ทุกวัน: งบวันถัดไปคงที่ (คุณสมบัติของสูตร L1)', () => {
  const W2 = { startDate: D1, endDate: D7, income: 700, saving: 0 }; // 100/วัน กลม ๆ
  const e = [];
  for (let i = 0; i < 6; i++) {
    const date = require('../js/dateutil').addDays(D1, i);
    const r = calc.computeWeek(W2, e, date);
    assert.equal(r.todayBudget, 100, `วันที่ ${i + 1}`);
    e.push(ex(date, 100));
  }
});

// ---------------------------------------------------------------- เงินเก็บ

test('Fixed Saving: ไม่เคยถูกนำกลับมารวมในงบใช้จ่าย', () => {
  const none = calc.computeWeek(W, [], D1);
  assert.equal(none.budget, 1700);
  assert.equal(none.saving, 300);
  // ใช้หมดทั้งงบ → คงเหลือ 0 ไม่ใช่ 300
  const all = calc.computeWeek(W, [ex(D1, 1700)], D1);
  assert.equal(all.remaining, 0);
  assert.equal(all.overspent, 0);
  // งบวันถัดไปเป็น 0 ไม่หยิบเงินเก็บมาใช้
  const next = calc.computeWeek(W, [ex(D1, 1700)], D2);
  assert.equal(next.todayBudget, 0);
  assert.equal(next.todayRemaining, 0);
});

test('เปลี่ยนเป้าเงินเก็บ/เงินที่ได้รับ → งบและค่าเฉลี่ยคำนวณใหม่ทันที', () => {
  const e = [ex(D1, 350)];
  const base = calc.computeWeek(W, e, D2);
  assert.equal(base.todayBudget, 225);
  const moreSaving = calc.computeWeek({ ...W, saving: 600 }, e, D2);  // งบ 1,400
  assert.equal(moreSaving.budget, 1400);
  assert.equal(moreSaving.todayBudget, 175);                          // (1400−350)/6
  const moreIncome = calc.computeWeek({ ...W, income: 2600 }, e, D2); // งบ 2,300
  assert.equal(moreIncome.todayBudget, 325);                          // (2300−350)/6
});

test('เงินเก็บ = เงินที่ได้รับ ได้ → งบ 0 และแจ้งว่าไม่พอ ไม่เกิด NaN', () => {
  const r = calc.computeWeek({ ...W, saving: 2000 }, [], D1);
  assert.equal(r.budget, 0);
  assert.equal(r.percentUsed, 0);
  assert.equal(r.todayBudget, 0);
  assert.equal(r.isDepleted, true);
  allFinite(r);
});

// ---------------------------------------------------------------- เงินหมด / เกินงบ

test('EDGE: เงินหมดก่อนครบสัปดาห์ → คงเหลือ 0 + isDepleted', () => {
  const r = calc.computeWeek(W, [ex(D1, 1000), ex(D2, 700)], D3);
  assert.equal(r.remaining, 0);
  assert.equal(r.overspent, 0);
  assert.equal(r.isDepleted, true);
  assert.equal(r.isOverspent, false);
  assert.equal(r.todayBudget, 0);
  assert.equal(r.tomorrowBudget, 0);
  allFinite(r);
});

test('EDGE: ใช้เกินทั้งก้อน → คงเหลือ 0 (ไม่ติดลบ) และเก็บยอดเกินจริงไว้ (L2)', () => {
  const r = calc.computeWeek(W, [ex(D1, 1800)], D1);
  assert.equal(r.remaining, 0);
  assert.equal(r.overspent, 100);
  assert.equal(r.isOverspent, true);
  assert.equal(r.isDepleted, true);
  assert.equal(r.spent, 1800);        // ยอดจริงไม่ถูกตัด
  assert.equal(r.percentUsed, 105.9);
  assert.equal(r.tomorrowBudget, 0);
  assert.ok(r.remaining >= 0 && r.todayRemaining >= 0 && r.todayBudget >= 0);
});

test('EDGE: เงินพอดีหมดในวันสุดท้าย ไม่ถือว่า "ไม่เพียงพอ"', () => {
  const r = calc.computeWeek(W, [ex(D7, 1700)], D7);
  assert.equal(r.remaining, 0);
  assert.equal(r.overspent, 0);
  assert.equal(r.isDepleted, false);
  assert.equal(r.isOverspent, false);
});

// ---------------------------------------------------------------- หารด้วยศูนย์ / วัน

test('EDGE: วันสุดท้าย ไม่มีวันเหลือหลังวันนี้ → ไม่หารศูนย์ (tomorrowBudget = null)', () => {
  const r = calc.computeWeek(W, [ex(D1, 1000)], D7);
  assert.equal(r.daysLeft, 1);
  assert.equal(r.daysAfterToday, 0);
  assert.equal(r.tomorrowBudget, null);
  assert.equal(r.todayBudget, 700);        // เงินที่เหลือทั้งหมดเป็นงบวันสุดท้าย
  assert.equal(r.todayRemaining, 700);
  allFinite(r);
});

test('EDGE: หลังจบสัปดาห์ (ended) → daysLeft 0 ไม่หารศูนย์ ไม่มี NaN/Infinity', () => {
  const r = calc.computeWeek(W, [ex(D1, 500)], AFTER);
  assert.equal(r.status, 'ended');
  assert.equal(r.daysLeft, 0);
  assert.equal(r.daysAfterToday, 0);
  assert.equal(r.todayBudget, 0);
  assert.equal(r.tomorrowBudget, null);
  assert.equal(r.spentToday, 0);
  assert.equal(r.spent, 500);
  allFinite(r);
});

test('EDGE: เปลี่ยนวัน → จำนวนวันที่เหลือถูกต้องทุกวัน (7,6,5,4,3,2,1,0)', () => {
  const du = require('../js/dateutil');
  const left = [];
  for (let i = 0; i <= 7; i++) left.push(calc.computeWeek(W, [], du.addDays(D1, i)).daysLeft);
  assert.deepEqual(left, [7, 6, 5, 4, 3, 2, 1, 0]);
  const idx = [];
  for (let i = 0; i < 7; i++) idx.push(calc.computeWeek(W, [], du.addDays(D1, i)).dayIndex);
  assert.deepEqual(idx, [1, 2, 3, 4, 5, 6, 7]);
});

test('EDGE: วันเสาร์-อาทิตย์และวันที่ไม่มีรายจ่ายนับเป็นวันของสัปดาห์', () => {
  // ไม่มีรายจ่ายเลยถึงวันเสาร์ (19) → ยังเหลือ 2 วัน (เสาร์+อาทิตย์) และงบวันนี้ = 1700/2
  const r = calc.computeWeek(W, [], '2026-12-19');
  assert.equal(r.daysLeft, 2);
  assert.equal(r.todayBudget, 850);
});

test('สัปดาห์ยังไม่เริ่ม (upcoming): ไม่ crash และไม่มี NaN', () => {
  const r = calc.computeWeek(W, [], '2026-12-10');
  assert.equal(r.status, 'upcoming');
  assert.equal(r.daysLeft, 7);
  assert.equal(r.todayBudget, 0);
  assert.equal(r.spentToday, 0);
  allFinite(r);
});

// ---------------------------------------------------------------- แก้ไขย้อนหลัง / ผูกกับสัปดาห์

test('EDGE: แก้รายจ่ายย้อนหลัง → คำนวณใหม่ทั้งหมด', () => {
  // วัน 1 ใช้ 350, วัน 2 ใช้ 100, ดูวัน 3
  const before = calc.computeWeek(W, [ex(D1, 350), ex(D2, 100)], D3);
  assert.equal(before.remaining, 1250);
  assert.equal(before.todayBudget, 250);   // 1250 ÷ 5
  // แก้ของวัน 1 เป็น 50
  const edited = calc.computeWeek(W, [ex(D1, 50), ex(D2, 100)], D3);
  assert.equal(edited.remaining, 1550);
  assert.equal(edited.todayBudget, 310);   // 1550 ÷ 5
  // ลบของวัน 1
  const removed = calc.computeWeek(W, [ex(D2, 100)], D3);
  assert.equal(removed.todayBudget, 320);  // 1600 ÷ 5
});

test('ประวัติแยกตามสัปดาห์: รายจ่ายนอกช่วงวันไม่ถูกนับ และไม่มียกยอด', () => {
  const prev = ex('2026-12-10', 999);
  const next = ex('2026-12-22', 888);
  const r = calc.computeWeek(W, [prev, next, ex(D1, 100)], D1);
  assert.equal(r.spent, 100);
  assert.equal(r.expenseCount, 1);
  assert.equal(calc.expensesOfWeek(W, [prev, next]).length, 0);
});

test('รายจ่ายหลายรายการในวันเดียวกันรวมกันถูก และเลขทศนิยมไม่เพี้ยน', () => {
  const r = calc.computeWeek(W, [ex(D1, 0.1), ex(D1, 0.2), ex(D1, 33.33)], D1);
  assert.equal(r.spent, 33.63);
  assert.equal(r.spentToday, 33.63);
  const r2 = calc.computeWeek(W, [ex(D1, 0.1), ex(D1, 0.2)], D1);
  assert.equal(r2.spent, 0.3);
});

test('รายจ่ายลงวันที่ในอนาคต (ไม่ควรเกิด แต่ต้องไม่พัง): นับเป็นยอดใช้ที่ไม่ใช่วันนี้', () => {
  const r = calc.computeWeek(W, [ex(D3, 300)], D1);
  assert.equal(r.spent, 300);
  assert.equal(r.spentToday, 0);
  assert.equal(r.todayBudget, 200);        // (1700−300)/7
  allFinite(r);
});

// ---------------------------------------------------------------- สรุปสัปดาห์

test('summarizeWeek (ปิดแล้ว): ตัวเลขหลัก วันมากสุด/น้อยสุด หมวดหมู่ เงินเก็บจริง', () => {
  const e = [
    ex('2026-12-14', 350, 'อาหาร'),
    ex('2026-12-15', 100, 'เดินทาง'),
    ex('2026-12-15', 50, 'อาหาร'),
    ex('2026-12-17', 500, 'ช้อปปิ้ง')
  ];
  const s = calc.summarizeWeek(W, e, AFTER);
  assert.equal(s.status, 'ended');
  assert.equal(s.received, 2000);
  assert.equal(s.savingTarget, 300);
  assert.equal(s.spent, 1000);
  assert.equal(s.leftover, 700);
  assert.equal(s.overspent, 0);
  assert.equal(s.actualSaving, 1000);       // 2000 − 1000
  assert.equal(s.savingDiff, 700);          // 1000 − 300
  assert.equal(s.savingMet, true);
  assert.equal(s.daily.length, 7);          // รวมวันที่ไม่มีรายจ่าย
  assert.deepEqual(s.maxDay, { date: '2026-12-17', amount: 500 });
  assert.deepEqual(s.minDay, { date: '2026-12-16', amount: 0, tieCount: 4 }); // 16, 18, 19, 20
  assert.deepEqual(s.topCategory, { category: 'ช้อปปิ้ง', amount: 500, percent: 50 });
  assert.deepEqual(s.byCategory.map(c => [c.category, c.amount, c.percent]),
    [['ช้อปปิ้ง', 500, 50], ['อาหาร', 400, 40], ['เดินทาง', 100, 10]]);
});

test('summarizeWeek: ใช้เกินงบ → เงินเก็บจริงต่ำกว่าเป้า (L2)', () => {
  const s = calc.summarizeWeek(W, [ex(D1, 1800)], AFTER);
  assert.equal(s.spent, 1800);
  assert.equal(s.leftover, 0);
  assert.equal(s.overspent, 100);
  assert.equal(s.actualSaving, 200);
  assert.equal(s.savingDiff, -100);
  assert.equal(s.savingMet, false);
});

test('summarizeWeek: ใช้พอดีงบ → เก็บได้ตรงเป้า', () => {
  const s = calc.summarizeWeek(W, [ex(D1, 1700)], AFTER);
  assert.equal(s.actualSaving, 300);
  assert.equal(s.savingDiff, 0);
  assert.equal(s.savingMet, true);
});

test('summarizeWeek: ไม่มีรายจ่ายเลย', () => {
  const s = calc.summarizeWeek(W, [], AFTER);
  assert.equal(s.maxDay, null);
  assert.equal(s.topCategory, null);
  assert.deepEqual(s.byCategory, []);
  assert.deepEqual(s.minDay, { date: D1, amount: 0, tieCount: 7 });
  assert.equal(s.leftover, 1700);
  assert.equal(s.actualSaving, 2000);
  assert.equal(s.savingDiff, 1700);
});

test('summarizeWeek (กำลังดำเนินอยู่): นับถึงวันนี้ และวันประหยัดสุดไม่นับวันนี้', () => {
  const e = [ex('2026-12-14', 350), ex('2026-12-15', 100), ex('2026-12-17', 500)];
  const s = calc.summarizeWeek(W, e, '2026-12-17');
  assert.equal(s.status, 'active');
  assert.equal(s.daily.length, 4);
  assert.deepEqual(s.maxDay, { date: '2026-12-17', amount: 500 });   // วันนี้นับในวันที่ใช้มากสุด
  // วันที่ผ่านไปแล้ว: 14=350, 15=100, 16=0 → น้อยสุดคือ 16 (ไม่นับวันนี้ที่ยังไม่จบ)
  assert.deepEqual(s.minDay, { date: '2026-12-16', amount: 0, tieCount: 1 });
});

test('summarizeWeek (วันแรกของสัปดาห์): มีแค่วันนี้วันเดียว ยังสรุปได้ ไม่ crash', () => {
  const s = calc.summarizeWeek(W, [ex(D1, 120)], D1);
  assert.equal(s.daily.length, 1);
  assert.deepEqual(s.maxDay, { date: D1, amount: 120 });
  assert.deepEqual(s.minDay, { date: D1, amount: 120, tieCount: 1 });
});

test('summarizeWeek (ยังไม่เริ่ม): ไม่มี daily ไม่ crash', () => {
  const s = calc.summarizeWeek(W, [], '2026-12-01');
  assert.equal(s.status, 'upcoming');
  assert.deepEqual(s.daily, []);
  assert.equal(s.maxDay, null);
  assert.equal(s.minDay, null);
});

test('tie ของหมวดหมู่ใช้ลำดับหมวดหมู่มาตรฐาน', () => {
  const s = calc.summarizeWeek(W, [ex(D1, 100, 'เดินทาง'), ex(D1, 100, 'อาหาร')], AFTER);
  assert.equal(s.topCategory.category, 'อาหาร');
});
