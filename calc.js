/*
 * calc.js — ตรรกะการคำนวณ Dynamic Budget (pure functions, ไม่แตะ DOM / storage)
 *
 * หลักการ
 *  - ทุกค่าที่แสดงเป็น "ค่าที่คำนวณจากข้อมูลดิบ" ทุกครั้ง ไม่มีค่าสะสมที่เก็บไว้
 *    จึงคำนวณใหม่ถูกต้องเสมอเมื่อเพิ่ม/แก้/ลบรายจ่าย เปลี่ยนงบ หรือเปลี่ยนเงินเก็บ
 *  - ผลรวมเงินคำนวณเป็นสตางค์ (จำนวนเต็ม) เพื่อเลี่ยงปัญหา floating point
 *  - ค่าที่ส่งออกปัดเป็น 2 ตำแหน่ง
 *
 * นิยามที่ล็อกกับผู้ใช้แล้ว (L1)
 *  งบวันนี้        = (งบรวม − ยอดใช้ที่ไม่ใช่ของวันนี้) ÷ วันที่เหลือ (นับวันนี้)
 *  วันนี้ใช้ได้อีก = งบวันนี้ − ยอดใช้วันนี้
 *  งบต่อวันหลังวันนี้ = เงินคงเหลือ (หลังหักยอดวันนี้) ÷ วันที่เหลือหลังวันนี้
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./dateutil'));
  } else {
    root.WW = root.WW || {};
    root.WW.calc = factory(root.WW.dateutil);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (du) {
  'use strict';

  var CATEGORIES = ['อาหาร', 'เครื่องดื่ม', 'เดินทาง', 'การเรียน', 'ช้อปปิ้ง', 'บันเทิง', 'สุขภาพ', 'อื่น ๆ'];

  function toSatang(x) {
    return Math.round(Number(x) * 100);
  }

  function round2(x) {
    var sign = x < 0 ? -1 : 1;
    return (sign * Math.round(Math.abs(x) * 100 + 1e-9)) / 100;
  }

  /** สตางค์ (อาจเป็นทศนิยมจากการหาร) -> บาท ปัด 2 ตำแหน่ง */
  function bahtFromSatang(s) {
    return round2(s / 100);
  }

  function sumSatang(list) {
    var t = 0;
    for (var i = 0; i < list.length; i++) t += toSatang(list[i].amount);
    return t;
  }

  /** รายจ่ายที่อยู่ในช่วงวันของสัปดาห์นั้น (ผูกกับสัปดาห์ด้วย "วันที่" ไม่ใช่ id) */
  function expensesOfWeek(week, expenses) {
    var out = [];
    for (var i = 0; i < expenses.length; i++) {
      var e = expenses[i];
      if (e.date >= week.startDate && e.date <= week.endDate) out.push(e);
    }
    return out;
  }

  function weekLength(week) {
    return du.diffDays(week.startDate, week.endDate) + 1;
  }

  /** งบใช้จ่ายทั้งหมดของสัปดาห์ = เงินที่ได้รับ − เงินเก็บ (เงินเก็บถูกแยกออกทันที) */
  function spendBudget(week) {
    return bahtFromSatang(Math.max(0, toSatang(week.income) - toSatang(week.saving)));
  }

  /**
   * คำนวณตัวเลขทั้งหมดของสัปดาห์ ณ วันที่ today
   * @param week     {startDate,endDate,income,saving}
   * @param expenses รายจ่ายทั้งหมด (จะกรองเฉพาะที่อยู่ในสัปดาห์นี้เอง)
   * @param today    'YYYY-MM-DD'
   */
  function computeWeek(week, expenses, today) {
    var list = expensesOfWeek(week, expenses);
    var totalDays = weekLength(week);

    var status = today < week.startDate ? 'upcoming' : today > week.endDate ? 'ended' : 'active';

    var budgetS = Math.max(0, toSatang(week.income) - toSatang(week.saving));
    var spentS = sumSatang(list);

    var spentTodayS = 0;
    if (status === 'active') {
      spentTodayS = sumSatang(list.filter(function (e) { return e.date === today; }));
    }
    var spentOtherS = spentS - spentTodayS;

    var remainingS = Math.max(0, budgetS - spentS);
    var overspentS = Math.max(0, spentS - budgetS);

    var daysLeft, dayIndex;
    if (status === 'active') {
      daysLeft = du.diffDays(today, week.endDate) + 1; // นับวันนี้
      dayIndex = du.diffDays(week.startDate, today) + 1;
    } else if (status === 'upcoming') {
      daysLeft = totalDays;
      dayIndex = 0;
    } else {
      daysLeft = 0;
      dayIndex = totalDays;
    }
    var daysAfter = status === 'upcoming' ? totalDays : Math.max(0, daysLeft - 1);

    // งบวันนี้ (ไม่หารด้วยศูนย์: ถ้าไม่มีวันเหลือ = 0)
    var todayBudgetS = 0;
    if (status === 'active' && daysLeft > 0) {
      todayBudgetS = Math.max(0, budgetS - spentOtherS) / daysLeft;
    }
    var todayRawS = todayBudgetS - spentTodayS;
    var todayRemainingS = Math.max(0, todayRawS);
    var todayOverS = Math.max(0, -todayRawS);

    // งบเฉลี่ยต่อวันของวันที่เหลือหลังวันนี้ (หลังหักยอดใช้วันนี้แล้ว)
    var tomorrowBudgetS = null;
    if (daysAfter > 0) tomorrowBudgetS = remainingS / daysAfter;

    var percentUsed = budgetS > 0 ? (spentS / budgetS) * 100 : (spentS > 0 ? 100 : 0);

    return {
      status: status,
      totalDays: totalDays,
      dayIndex: dayIndex,
      daysLeft: daysLeft,           // รวมวันนี้
      daysAfterToday: daysAfter,    // ไม่รวมวันนี้

      income: round2(week.income),
      saving: round2(week.saving),
      budget: bahtFromSatang(budgetS),
      spent: bahtFromSatang(spentS),
      remaining: bahtFromSatang(remainingS),
      overspent: bahtFromSatang(overspentS),
      percentUsed: Math.round(percentUsed * 10) / 10,

      spentToday: bahtFromSatang(spentTodayS),
      todayBudget: bahtFromSatang(todayBudgetS),
      todayRemaining: bahtFromSatang(todayRemainingS),
      todayOver: bahtFromSatang(todayOverS),
      tomorrowBudget: tomorrowBudgetS === null ? null : bahtFromSatang(tomorrowBudgetS),

      isOverspent: overspentS > 0,
      // เงินหมดก่อนครบสัปดาห์ (ยังมีวันเหลือหลังวันนี้แต่ไม่มีเงินเหลือ)
      isDepleted: status === 'active' && remainingS === 0 && daysAfter > 0,
      isOverToday: todayOverS > 0,
      expenseCount: list.length
    };
  }

  /**
   * สรุปสัปดาห์ (ใช้ทั้งสัปดาห์ที่ปิดแล้วและสัปดาห์ที่กำลังดำเนินอยู่ "ถึงตอนนี้")
   *  - เงินเก็บจริง = เงินที่ได้รับ − ยอดใช้จริง (L2) อาจต่ำกว่าเป้าถ้าใช้เกินงบ
   */
  function summarizeWeek(week, expenses, today) {
    var list = expensesOfWeek(week, expenses);
    var spentS = sumSatang(list);
    var incomeS = toSatang(week.income);
    var savingS = toSatang(week.saving);
    var budgetS = Math.max(0, incomeS - savingS);

    var status = today < week.startDate ? 'upcoming' : today > week.endDate ? 'ended' : 'active';
    var lastDay = today > week.endDate ? week.endDate : today;

    var daily = [];
    if (status !== 'upcoming') {
      var days = du.range(week.startDate, lastDay);
      for (var i = 0; i < days.length; i++) {
        var d = days[i];
        var amtS = sumSatang(list.filter(function (e) { return e.date === d; }));
        daily.push({ date: d, amount: bahtFromSatang(amtS), _s: amtS });
      }
    }

    // วันที่ใช้มากที่สุด (ถ้าไม่มีรายจ่ายเลย = null)
    var maxDay = null;
    for (var a = 0; a < daily.length; a++) {
      if (daily[a]._s > 0 && (maxDay === null || daily[a]._s > maxDay._s)) maxDay = daily[a];
    }

    // วันที่ประหยัดที่สุด: สัปดาห์ที่ยังไม่จบนับเฉพาะ "วันที่ผ่านไปแล้ว" (ไม่รวมวันนี้) ถ้ามี
    var minCandidates = daily;
    if (status === 'active' && daily.length > 1) minCandidates = daily.slice(0, daily.length - 1);
    var minDay = null;
    var tieCount = 0;
    for (var b = 0; b < minCandidates.length; b++) {
      if (minDay === null || minCandidates[b]._s < minDay._s) {
        minDay = minCandidates[b];
        tieCount = 1;
      } else if (minCandidates[b]._s === minDay._s) {
        tieCount++;
      }
    }

    // หมวดหมู่
    var byCat = {};
    for (var c = 0; c < list.length; c++) {
      var cat = list[c].category;
      byCat[cat] = (byCat[cat] || 0) + toSatang(list[c].amount);
    }
    var byCategory = Object.keys(byCat).map(function (k) {
      return {
        category: k,
        amount: bahtFromSatang(byCat[k]),
        percent: spentS > 0 ? Math.round((byCat[k] / spentS) * 1000) / 10 : 0,
        _s: byCat[k]
      };
    });
    byCategory.sort(function (x, y) {
      if (y._s !== x._s) return y._s - x._s;
      var ix = CATEGORIES.indexOf(x.category), iy = CATEGORIES.indexOf(y.category);
      return (ix === -1 ? 999 : ix) - (iy === -1 ? 999 : iy);
    });

    function clean(o) {
      return o === null ? null : { date: o.date, amount: o.amount };
    }

    var actualSavingS = incomeS - spentS;

    return {
      status: status,
      received: round2(week.income),
      savingTarget: round2(week.saving),
      budget: bahtFromSatang(budgetS),
      spent: bahtFromSatang(spentS),
      leftover: bahtFromSatang(Math.max(0, budgetS - spentS)),
      overspent: bahtFromSatang(Math.max(0, spentS - budgetS)),
      actualSaving: bahtFromSatang(actualSavingS),
      savingDiff: bahtFromSatang(actualSavingS - savingS), // + = เก็บได้เกินเป้า, − = ต่ำกว่าเป้า
      savingMet: actualSavingS >= savingS,
      daily: daily.map(function (o) { return { date: o.date, amount: o.amount }; }),
      maxDay: clean(maxDay),
      minDay: minDay === null ? null : { date: minDay.date, amount: minDay.amount, tieCount: tieCount },
      byCategory: byCategory.map(function (o) { return { category: o.category, amount: o.amount, percent: o.percent }; }),
      topCategory: byCategory.length ? { category: byCategory[0].category, amount: byCategory[0].amount, percent: byCategory[0].percent } : null,
      expenseCount: list.length
    };
  }

  return {
    CATEGORIES: CATEGORIES,
    toSatang: toSatang,
    round2: round2,
    expensesOfWeek: expensesOfWeek,
    weekLength: weekLength,
    spendBudget: spendBudget,
    computeWeek: computeWeek,
    summarizeWeek: summarizeWeek
  };
});
