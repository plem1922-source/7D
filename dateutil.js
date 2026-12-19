/*
 * dateutil.js — ฟังก์ชันวันที่ล้วน ๆ (ไม่แตะ DOM / ไม่ใช้เวลาเครื่องเอง)
 *
 * วันที่ทุกตัวเป็น string 'YYYY-MM-DD' (ปฏิทินท้องถิ่น ไม่มี timezone)
 * คำนวณผ่าน "เลขวัน" (day number) แบบ UTC เพื่อเลี่ยงปัญหา DST / timezone
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WW = root.WW || {};
    root.WW.dateutil = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  var MS_PER_DAY = 86400000;

  function pad(n, len) {
    var s = String(n);
    while (s.length < len) s = '0' + s;
    return s;
  }

  /** ตรวจว่าเป็นวันที่จริงในปฏิทินหรือไม่ (เช่น 2026-02-30 ไม่ผ่าน) */
  function isValidDate(str) {
    if (typeof str !== 'string') return false;
    var m = DATE_RE.exec(str);
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2999) return false;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  function assertValid(str) {
    if (!isValidDate(str)) throw new Error('Invalid date: ' + str);
  }

  /** 'YYYY-MM-DD' -> จำนวนวันนับจาก epoch (UTC) */
  function toDayNum(str) {
    assertValid(str);
    var m = DATE_RE.exec(str);
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / MS_PER_DAY);
  }

  /** จำนวนวันนับจาก epoch -> 'YYYY-MM-DD' */
  function fromDayNum(n) {
    var dt = new Date(n * MS_PER_DAY);
    return pad(dt.getUTCFullYear(), 4) + '-' + pad(dt.getUTCMonth() + 1, 2) + '-' + pad(dt.getUTCDate(), 2);
  }

  function addDays(str, n) {
    return fromDayNum(toDayNum(str) + n);
  }

  /** b - a เป็นจำนวนวัน (เป็นลบได้) */
  function diffDays(a, b) {
    return toDayNum(b) - toDayNum(a);
  }

  /** 0 = อาทิตย์ ... 6 = เสาร์ */
  function weekday(str) {
    var n = toDayNum(str);
    // 1970-01-01 เป็นวันพฤหัส (4)
    return (((n + 4) % 7) + 7) % 7;
  }

  function compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0; // YYYY-MM-DD เรียงตามตัวอักษรได้ตรง ๆ
  }

  /** วันที่ท้องถิ่นของเครื่อง -> 'YYYY-MM-DD' (รับ Date เพื่อให้เทสต์ได้) */
  function todayStr(now) {
    var d = now || new Date();
    return pad(d.getFullYear(), 4) + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
  }

  /** วันแรกที่ weekday ตรงกับ wd โดยนับตั้งแต่ str (รวม str เอง) */
  function nextWeekdayOnOrAfter(str, wd) {
    var delta = (((wd - weekday(str)) % 7) + 7) % 7;
    return addDays(str, delta);
  }

  /** รายการวันที่ตั้งแต่ start ถึง end (รวมทั้งสองวัน) */
  function range(start, end) {
    var out = [];
    var s = toDayNum(start), e = toDayNum(end);
    for (var i = s; i <= e; i++) out.push(fromDayNum(i));
    return out;
  }

  return {
    isValidDate: isValidDate,
    toDayNum: toDayNum,
    fromDayNum: fromDayNum,
    addDays: addDays,
    diffDays: diffDays,
    weekday: weekday,
    compare: compare,
    todayStr: todayStr,
    nextWeekdayOnOrAfter: nextWeekdayOnOrAfter,
    range: range
  };
});
