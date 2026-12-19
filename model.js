/*
 * model.js — โครงสร้างข้อมูล + กฎการเปลี่ยนแปลง state (pure, immutable)
 *
 * ทุกฟังก์ชันรับ state เดิมแล้วคืน state ใหม่ (ไม่แก้ของเดิม) พร้อม { ok, error }
 *
 * state = {
 *   version: 1,
 *   settings: { startWeekday: 0..6 | null },
 *   weeks:    [{ id, startDate, endDate, income, saving, closed }]   // เรียงตามวัน ไม่ซ้อนกัน
 *   expenses: [{ id, date, amount, category, note }]                 // ผูกกับสัปดาห์ด้วย "วันที่"
 * }
 *
 * กฎสำคัญ
 *  - เงินเก็บ (saving) ถูกแยกออกจากงบใช้จ่ายตั้งแต่ต้น (budget = income − saving)
 *  - ไม่ยกยอด: สัปดาห์ใหม่เริ่มจากเงินที่กรอกใหม่เท่านั้น ไม่อ่านค่าคงเหลือของสัปดาห์เก่า
 *  - สัปดาห์ที่ปิดแล้วแก้รายจ่ายได้ (L4) แต่ไม่กระทบสัปดาห์อื่นเพราะไม่มี carry over
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./dateutil'), require('./calc'));
  } else {
    root.WW = root.WW || {};
    root.WW.model = factory(root.WW.dateutil, root.WW.calc);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (du, calc) {
  'use strict';

  var STATE_VERSION = 1;
  var MAX_MONEY = 1e9;
  var MAX_EXPENSE = 1e7;
  var MAX_NOTE = 100;

  function emptyState() {
    return { version: STATE_VERSION, settings: { startWeekday: null }, weeks: [], expenses: [] };
  }

  function clone(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function defaultMakeId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function fail(error) {
    return { ok: false, error: error };
  }

  function hasAtMost2dp(x) {
    return Math.abs(x * 100 - Math.round(x * 100)) < 1e-6;
  }

  function isMoney(x) {
    return typeof x === 'number' && isFinite(x);
  }

  // ---------- เงินของสัปดาห์ ----------

  /** @returns string error | null */
  function validateWeekMoney(income, saving) {
    if (!isMoney(income) || !isMoney(saving)) return 'กรอกจำนวนเงินเป็นตัวเลข';
    if (income <= 0) return 'เงินที่ได้รับต้องมากกว่า 0';
    if (saving < 0) return 'เงินเก็บต้องไม่ติดลบ';
    if (income > MAX_MONEY || saving > MAX_MONEY) return 'จำนวนเงินมากเกินไป';
    if (!hasAtMost2dp(income) || !hasAtMost2dp(saving)) return 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง';
    if (saving > income) return 'เงินเก็บต้องไม่มากกว่าเงินที่ได้รับ';
    return null;
  }

  // ---------- สัปดาห์ ----------

  function latestWeek(state) {
    return state.weeks.length ? state.weeks[state.weeks.length - 1] : null;
  }

  function findWeek(state, id) {
    for (var i = 0; i < state.weeks.length; i++) if (state.weeks[i].id === id) return state.weeks[i];
    return null;
  }

  function weekForDate(state, date) {
    for (var i = 0; i < state.weeks.length; i++) {
      var w = state.weeks[i];
      if (date >= w.startDate && date <= w.endDate) return w;
    }
    return null;
  }

  function weeksNewestFirst(state) {
    return state.weeks.slice().reverse();
  }

  /**
   * ตรวจสถานะตามวันที่ปัจจุบัน และปิดสัปดาห์ที่พ้นรอบแล้ว (ไม่ยกยอด)
   * @returns { state, phase: 'setup' | 'ready' | 'needNewWeek', closedIds: [] }
   */
  function sync(state, today) {
    if (!state.weeks.length) return { state: state, phase: 'setup', closedIds: [] };

    var next = clone(state);
    var closedIds = [];
    var lastIdx = next.weeks.length - 1;

    for (var i = 0; i < next.weeks.length; i++) {
      var w = next.weeks[i];
      var shouldClose = i < lastIdx || today > w.endDate;
      if (shouldClose && !w.closed) {
        w.closed = true;
        closedIds.push(w.id);
      }
    }

    var last = next.weeks[lastIdx];
    var phase = last.closed ? 'needNewWeek' : 'ready';
    return { state: closedIds.length ? next : state, phase: phase, closedIds: closedIds };
  }

  /**
   * ช่วงวันของสัปดาห์ถัดไป ตามวันเริ่มสัปดาห์ใน settings
   *  - ปกติ: สัปดาห์ละ 7 วัน ต่อเนื่อง ไม่มีช่องว่าง
   *  - ถ้าเปลี่ยนวันเริ่มสัปดาห์ จะมี "สัปดาห์ปรับรอบ" สั้น 1–6 วัน 1 ครั้ง (transition = true)
   *    แล้วกลับเป็น 7 วันที่เริ่มตรงวันที่เลือก
   *  - ถ้าไม่ได้เปิดแอปข้ามหลายสัปดาห์ จะข้ามไปสัปดาห์ที่มีวันนี้ (gapDays = วันที่ไม่ได้บันทึก)
   */
  function nextWeekRange(state, today) {
    var last = latestWeek(state);
    var b0 = du.addDays(last.endDate, 1);
    var wd = state.settings.startWeekday;
    if (wd === null || wd === undefined) wd = du.weekday(b0);

    var start, end, transition = false;

    if (today < b0) {
      start = b0;
      end = du.addDays(b0, 6);
    } else {
      var t = du.nextWeekdayOnOrAfter(b0, wd);
      if (t === b0) {
        start = du.addDays(b0, 7 * Math.floor(du.diffDays(b0, today) / 7));
        end = du.addDays(start, 6);
      } else if (today < t) {
        start = b0;
        end = du.addDays(t, -1);
        transition = true;
      } else {
        start = du.addDays(t, 7 * Math.floor(du.diffDays(t, today) / 7));
        end = du.addDays(start, 6);
      }
    }
    return { startDate: start, endDate: end, transition: transition, gapDays: du.diffDays(b0, start) };
  }

  /** ดูตัวอย่างว่าถ้าเปลี่ยนวันเริ่มสัปดาห์เป็น wd สัปดาห์ถัดจากสัปดาห์ล่าสุดจะเป็นอย่างไร */
  function previewNextRange(state, wd) {
    var tmp = clone(state);
    tmp.settings.startWeekday = wd;
    var last = latestWeek(tmp);
    return nextWeekRange(tmp, du.addDays(last.endDate, 1));
  }

  /** เปิดใช้ครั้งแรก (L3-B): สัปดาห์แรก = วันนี้ + 7 วันเต็ม */
  function setupFirstWeek(state, input, today, makeId) {
    if (state.weeks.length) return fail('ตั้งค่าไปแล้ว');
    if (!du.isValidDate(today)) return fail('วันที่ไม่ถูกต้อง');
    var err = validateWeekMoney(input.income, input.saving);
    if (err) return fail(err);
    var next = clone(state);
    next.weeks.push({
      id: (makeId || defaultMakeId)(),
      startDate: today,
      endDate: du.addDays(today, 6),
      income: calc.round2(input.income),
      saving: calc.round2(input.saving),
      closed: false
    });
    next.settings.startWeekday = du.weekday(today);
    return { ok: true, state: next };
  }

  /** เริ่มสัปดาห์ใหม่หลังสัปดาห์เก่าปิด — ไม่อ่านยอดคงเหลือเก่าเลย (No Carry Over) */
  function startNextWeek(state, input, today, makeId) {
    var s = sync(state, today);
    if (s.phase !== 'needNewWeek') return fail('ยังไม่ถึงเวลาเริ่มสัปดาห์ใหม่');
    var err = validateWeekMoney(input.income, input.saving);
    if (err) return fail(err);
    var range = nextWeekRange(s.state, today);
    var next = clone(s.state);
    next.weeks.push({
      id: (makeId || defaultMakeId)(),
      startDate: range.startDate,
      endDate: range.endDate,
      income: calc.round2(input.income),
      saving: calc.round2(input.saving),
      closed: false
    });
    return { ok: true, state: next, range: range };
  }

  /** แก้เงินที่ได้รับ/เงินเก็บ — เฉพาะสัปดาห์ที่ยังไม่ปิด */
  function updateWeekMoney(state, weekId, input) {
    var w = findWeek(state, weekId);
    if (!w) return fail('ไม่พบสัปดาห์');
    if (w.closed) return fail('สัปดาห์ที่ปิดแล้วแก้เงินไม่ได้');
    var err = validateWeekMoney(input.income, input.saving);
    if (err) return fail(err);
    var next = clone(state);
    var nw = findWeek(next, weekId);
    nw.income = calc.round2(input.income);
    nw.saving = calc.round2(input.saving);
    return { ok: true, state: next };
  }

  function updateSettings(state, patch) {
    var next = clone(state);
    if (patch.startWeekday !== undefined) {
      var wd = patch.startWeekday;
      if (typeof wd !== 'number' || wd % 1 !== 0 || wd < 0 || wd > 6) return fail('วันเริ่มสัปดาห์ไม่ถูกต้อง');
      next.settings.startWeekday = wd;
    }
    return { ok: true, state: next };
  }

  // ---------- รายจ่าย ----------

  function normalizeExpense(input) {
    return {
      date: input.date,
      amount: input.amount,
      category: input.category,
      note: typeof input.note === 'string' ? input.note.trim() : ''
    };
  }

  /** @returns string error | null */
  function validateExpense(state, exp, today) {
    if (!isMoney(exp.amount)) return 'กรอกจำนวนเงินเป็นตัวเลข';
    if (exp.amount <= 0) return 'จำนวนเงินต้องมากกว่า 0';
    if (exp.amount > MAX_EXPENSE) return 'จำนวนเงินมากเกินไป';
    if (!hasAtMost2dp(exp.amount)) return 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง';
    if (!du.isValidDate(exp.date)) return 'วันที่ไม่ถูกต้อง';
    if (exp.date > today) return 'ใส่รายจ่ายล่วงหน้าไม่ได้ (วันที่ต้องไม่เกินวันนี้)';
    if (!weekForDate(state, exp.date)) return 'วันที่นี้ไม่อยู่ในสัปดาห์ที่บันทึกไว้';
    if (calc.CATEGORIES.indexOf(exp.category) === -1) return 'หมวดหมู่ไม่ถูกต้อง';
    if (exp.note.length > MAX_NOTE) return 'รายละเอียดยาวเกิน ' + MAX_NOTE + ' ตัวอักษร';
    return null;
  }

  function addExpense(state, input, today, makeId) {
    var exp = normalizeExpense(input);
    var err = validateExpense(state, exp, today);
    if (err) return fail(err);
    var next = clone(state);
    var gen = makeId || defaultMakeId;
    var id = gen();
    while (next.expenses.some(function (e) { return e.id === id; })) id = gen() + 'x';
    exp.amount = calc.round2(exp.amount);
    exp.id = id;
    next.expenses.push(exp);
    return { ok: true, state: next, expense: exp };
  }

  function updateExpense(state, id, input, today) {
    var idx = -1;
    for (var i = 0; i < state.expenses.length; i++) if (state.expenses[i].id === id) idx = i;
    if (idx === -1) return fail('ไม่พบรายการ');
    var exp = normalizeExpense(input);
    var err = validateExpense(state, exp, today);
    if (err) return fail(err);
    var next = clone(state);
    exp.amount = calc.round2(exp.amount);
    exp.id = id;
    next.expenses[idx] = exp;
    return { ok: true, state: next, expense: exp };
  }

  function deleteExpense(state, id) {
    var exists = state.expenses.some(function (e) { return e.id === id; });
    if (!exists) return fail('ไม่พบรายการ');
    var next = clone(state);
    next.expenses = next.expenses.filter(function (e) { return e.id !== id; });
    return { ok: true, state: next };
  }

  /** รายจ่ายของสัปดาห์ เรียงวันที่ใหม่ -> เก่า */
  function expensesOfWeekSorted(state, week) {
    return calc.expensesOfWeek(week, state.expenses).slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.id < b.id ? 1 : -1;
    });
  }

  // ---------- ตรวจโครงสร้างตอนโหลดจาก storage ----------

  /** @returns string error | null */
  function validateState(s) {
    if (!s || typeof s !== 'object') return 'ไม่ใช่ object';
    if (s.version !== STATE_VERSION) return 'เวอร์ชันข้อมูลไม่รองรับ';
    if (!s.settings || typeof s.settings !== 'object') return 'ไม่มี settings';
    var wd = s.settings.startWeekday;
    if (!(wd === null || (typeof wd === 'number' && wd % 1 === 0 && wd >= 0 && wd <= 6))) return 'startWeekday ไม่ถูกต้อง';
    if (!Array.isArray(s.weeks) || !Array.isArray(s.expenses)) return 'weeks/expenses ไม่ใช่ array';

    var ids = {};
    var prevEnd = null;
    for (var i = 0; i < s.weeks.length; i++) {
      var w = s.weeks[i];
      if (!w || typeof w.id !== 'string' || ids[w.id]) return 'week id ไม่ถูกต้อง';
      ids[w.id] = true;
      if (!du.isValidDate(w.startDate) || !du.isValidDate(w.endDate)) return 'วันที่ของสัปดาห์ไม่ถูกต้อง';
      if (w.endDate < w.startDate) return 'สัปดาห์สิ้นสุดก่อนเริ่ม';
      if (prevEnd !== null && w.startDate <= prevEnd) return 'สัปดาห์ซ้อนกันหรือเรียงผิด';
      prevEnd = w.endDate;
      if (validateWeekMoney(w.income, w.saving)) return 'เงินของสัปดาห์ไม่ถูกต้อง';
      if (typeof w.closed !== 'boolean') return 'closed ไม่ถูกต้อง';
    }
    var eids = {};
    for (var j = 0; j < s.expenses.length; j++) {
      var e = s.expenses[j];
      if (!e || typeof e.id !== 'string' || eids[e.id]) return 'expense id ไม่ถูกต้อง';
      eids[e.id] = true;
      if (!du.isValidDate(e.date)) return 'วันที่ของรายจ่ายไม่ถูกต้อง';
      if (!isMoney(e.amount) || e.amount <= 0) return 'จำนวนเงินรายจ่ายไม่ถูกต้อง';
      if (typeof e.category !== 'string' || typeof e.note !== 'string') return 'รายจ่ายไม่สมบูรณ์';
    }
    return null;
  }

  return {
    STATE_VERSION: STATE_VERSION,
    MAX_NOTE: MAX_NOTE,
    emptyState: emptyState,
    clone: clone,
    validateWeekMoney: validateWeekMoney,
    latestWeek: latestWeek,
    findWeek: findWeek,
    weekForDate: weekForDate,
    weeksNewestFirst: weeksNewestFirst,
    sync: sync,
    nextWeekRange: nextWeekRange,
    previewNextRange: previewNextRange,
    setupFirstWeek: setupFirstWeek,
    startNextWeek: startNextWeek,
    updateWeekMoney: updateWeekMoney,
    updateSettings: updateSettings,
    validateExpense: validateExpense,
    addExpense: addExpense,
    updateExpense: updateExpense,
    deleteExpense: deleteExpense,
    expensesOfWeekSorted: expensesOfWeekSorted,
    validateState: validateState
  };
});
