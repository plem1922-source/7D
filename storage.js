/*
 * storage.js — อ่าน/เขียน LocalStorage แบบไม่ทำให้ข้อมูลหายเงียบ ๆ
 *
 *  - ข้อมูลเสีย/เวอร์ชันไม่รู้จัก: ไม่ทับของเดิม เก็บสำเนาไว้ที่ KEY + '.corrupt' แล้วเริ่มว่าง
 *  - เขียนไม่สำเร็จ (โควตาเต็ม / private mode): คืน ok:false ให้ UI แจ้งผู้ใช้
 *  - รับ storage เป็นพารามิเตอร์เพื่อให้เทสต์ได้โดยไม่ต้องมีเบราว์เซอร์
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./model'));
  } else {
    root.WW = root.WW || {};
    root.WW.storage = factory(root.WW.model);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (model) {
  'use strict';

  var KEY = 'weeklyWallet.v1';
  var CORRUPT_KEY = KEY + '.corrupt';

  /**
   * @returns { state, status: 'empty'|'ok'|'corrupt'|'unavailable', reason? }
   */
  function load(store) {
    var raw;
    try {
      raw = store.getItem(KEY);
    } catch (e) {
      return { state: model.emptyState(), status: 'unavailable', reason: String(e && e.message || e) };
    }
    if (raw === null || raw === undefined) return { state: model.emptyState(), status: 'empty' };

    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return quarantine(store, raw, 'อ่าน JSON ไม่ได้');
    }
    var err = model.validateState(parsed);
    if (err) return quarantine(store, raw, err);
    return { state: parsed, status: 'ok' };
  }

  function quarantine(store, raw, reason) {
    try { store.setItem(CORRUPT_KEY, raw); } catch (e) { /* ไม่มีที่เก็บสำเนา ก็ไม่ทำอะไรเพิ่ม */ }
    return { state: model.emptyState(), status: 'corrupt', reason: reason };
  }

  /** @returns { ok, error? } */
  function save(store, state) {
    try {
      store.setItem(KEY, JSON.stringify(state));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  return { KEY: KEY, CORRUPT_KEY: CORRUPT_KEY, load: load, save: save };
});
