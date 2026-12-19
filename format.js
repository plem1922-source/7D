/*
 * format.js — จัดรูปแบบตัวเลข/วันที่เพื่อแสดงผล (ไม่มี logic การเงิน)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./dateutil'));
  } else {
    root.WW = root.WW || {};
    root.WW.format = factory(root.WW.dateutil);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (du) {
  'use strict';

  var MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  var WEEKDAYS_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

  /** ปัดเป็น 2 ตำแหน่ง (half away from zero) */
  function round2(x) {
    var sign = x < 0 ? -1 : 1;
    return (sign * Math.round(Math.abs(x) * 100 + 1e-9)) / 100;
  }

  function groupThousands(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /** 1350 -> '1,350' ; 242.857 -> '242.86' (ไม่มีทศนิยมถ้าเป็นเลขกลม) */
  function number(x) {
    var v = round2(x);
    var neg = v < 0;
    var abs = Math.abs(v);
    var whole = Math.floor(abs + 1e-9);
    var cents = Math.round((abs - whole) * 100);
    if (cents === 100) { whole += 1; cents = 0; }
    var s = groupThousands(String(whole));
    if (cents !== 0) s += '.' + (cents < 10 ? '0' + cents : String(cents));
    return (neg && (whole !== 0 || cents !== 0) ? '-' : '') + s;
  }

  /** 1350 -> '฿1,350' */
  function baht(x) {
    return '฿' + number(x);
  }

  var THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';

  /**
   * แปลงข้อความจากช่องกรอกเงินเป็นตัวเลข
   *  รับ '1,234.5' '๑๐๐' ' 50 ' ; ปฏิเสธค่าว่าง ตัวอักษร ติดลบ 1e3 ทศนิยมเกิน 2 ตำแหน่ง
   * @returns { ok:true, value } | { ok:false, error }
   */
  function parseMoney(text) {
    var s = String(text === null || text === undefined ? '' : text).trim();
    s = s.replace(/[๐-๙]/g, function (c) { return String(THAI_DIGITS.indexOf(c)); });
    s = s.replace(/,/g, '').replace(/\s+/g, '');
    if (s === '') return { ok: false, error: 'กรอกจำนวนเงิน' };
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return { ok: false, error: 'กรอกจำนวนเงินเป็นตัวเลข (เช่น 120 หรือ 49.50)' };
    var dec = s.indexOf('.') === -1 ? '' : s.slice(s.indexOf('.') + 1);
    if (dec.length > 2) return { ok: false, error: 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง' };
    var v = Number(s);
    if (!isFinite(v)) return { ok: false, error: 'จำนวนเงินมากเกินไป' };
    return { ok: true, value: v };
  }

  /** 12.34 -> '12.3%' ; 50 -> '50%' */
  function percent(x) {
    var v = Math.round(x * 10) / 10;
    return (v % 1 === 0 ? String(v) : v.toFixed(1)) + '%';
  }

  function parts(str) {
    var p = str.split('-');
    return { y: +p[0], m: +p[1], d: +p[2] };
  }

  /** '2026-12-19' -> '19 ธ.ค.' */
  function dateShort(str) {
    var p = parts(str);
    return p.d + ' ' + MONTHS_SHORT[p.m - 1];
  }

  /** '2026-12-19' -> '19 ธ.ค. 2569' (พ.ศ.) */
  function dateWithYear(str) {
    var p = parts(str);
    return p.d + ' ' + MONTHS_SHORT[p.m - 1] + ' ' + (p.y + 543);
  }

  /** '2026-12-19' -> 'ส. 19 ธ.ค.' */
  function dateWithWeekday(str) {
    return WEEKDAYS_SHORT[du.weekday(str)] + ' ' + dateShort(str);
  }

  /** '2026-12-19' -> 'วันเสาร์' */
  function weekdayName(str) {
    return 'วัน' + WEEKDAYS[du.weekday(str)];
  }

  function weekdayNameByIndex(i) {
    return 'วัน' + WEEKDAYS[i];
  }

  /** ช่วงสัปดาห์ '15 ธ.ค. – 21 ธ.ค.' */
  function weekRange(start, end) {
    return dateShort(start) + ' – ' + dateShort(end);
  }

  return {
    round2: round2,
    number: number,
    parseMoney: parseMoney,
    baht: baht,
    percent: percent,
    dateShort: dateShort,
    dateWithYear: dateWithYear,
    dateWithWeekday: dateWithWeekday,
    weekdayName: weekdayName,
    weekdayNameByIndex: weekdayNameByIndex,
    weekRange: weekRange,
    MONTHS_SHORT: MONTHS_SHORT,
    WEEKDAYS: WEEKDAYS,
    WEEKDAYS_SHORT: WEEKDAYS_SHORT
  };
});
