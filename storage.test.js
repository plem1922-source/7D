'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../js/model');
const storage = require('../js/storage');

function memStore(initial = {}) {
  const m = { ...initial };
  return {
    data: m,
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; }
  };
}

function sampleState() {
  const r = model.setupFirstWeek(model.emptyState(), { income: 2000, saving: 300 }, '2026-12-19', () => 'w1');
  const r2 = model.addExpense(r.state, { date: '2026-12-19', amount: 120.5, category: 'อาหาร', note: 'ข้าว' }, '2026-12-19', () => 'e1');
  return r2.state;
}

test('load: ยังไม่มีข้อมูล → empty', () => {
  const r = storage.load(memStore());
  assert.equal(r.status, 'empty');
  assert.deepEqual(r.state, model.emptyState());
});

test('save → load: ข้อมูลครบเหมือนเดิม', () => {
  const st = memStore();
  const s = sampleState();
  assert.deepEqual(storage.save(st, s), { ok: true });
  const r = storage.load(st);
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.state, s);
});

test('load: JSON เสีย → เริ่มว่าง แต่เก็บสำเนาของเดิมไว้ ไม่ทับข้อมูลเดิม', () => {
  const st = memStore({ [storage.KEY]: '{"version":1,"weeks":[' });
  const r = storage.load(st);
  assert.equal(r.status, 'corrupt');
  assert.deepEqual(r.state, model.emptyState());
  assert.equal(st.data[storage.CORRUPT_KEY], '{"version":1,"weeks":[');
  assert.equal(st.data[storage.KEY], '{"version":1,"weeks":[', 'ยังไม่ทับของเดิมจนกว่าจะ save ครั้งต่อไป');
});

test('load: โครงสร้างผิด/เวอร์ชันไม่รู้จัก → corrupt', () => {
  const bad1 = JSON.stringify({ version: 99, settings: { startWeekday: null }, weeks: [], expenses: [] });
  const r1 = storage.load(memStore({ [storage.KEY]: bad1 }));
  assert.equal(r1.status, 'corrupt');
  const bad2 = JSON.stringify({ version: 1, settings: { startWeekday: null }, weeks: [], expenses: [{ id: 'a' }] });
  assert.equal(storage.load(memStore({ [storage.KEY]: bad2 })).status, 'corrupt');
  assert.equal(storage.load(memStore({ [storage.KEY]: 'null' })).status, 'corrupt');
});

test('load: getItem โยน error (เช่น เบราว์เซอร์บล็อก storage) → unavailable ไม่ crash', () => {
  const st = { getItem() { throw new Error('SecurityError'); }, setItem() {} };
  const r = storage.load(st);
  assert.equal(r.status, 'unavailable');
  assert.deepEqual(r.state, model.emptyState());
});

test('save: โควตาเต็ม/เขียนไม่ได้ → ok:false พร้อมข้อความ ไม่ crash', () => {
  const st = { getItem: () => null, setItem() { throw new Error('QuotaExceededError'); } };
  const r = storage.save(st, sampleState());
  assert.equal(r.ok, false);
  assert.match(r.error, /Quota/);
});

test('quarantine: ถ้าเก็บสำเนาไม่ได้ ก็ไม่ crash', () => {
  const st = { getItem: () => '{bad', setItem() { throw new Error('full'); } };
  const r = storage.load(st);
  assert.equal(r.status, 'corrupt');
});
