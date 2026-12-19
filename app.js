/*
 * app.js — controller: ถือ state, เรียก model/calc, บันทึก storage, เลือกหน้าจอที่จะแสดง
 */
(function (root) {
  'use strict';

  var WW = root.WW;
  var du = WW.dateutil, calc = WW.calc, model = WW.model, storage = WW.storage, fmt = WW.format, views = WW.views;
  var h = WW.dom.h, clear = WW.dom.clear;

  var appEl, sheetEl, toastEl;
  var store = null;
  var S = {
    state: null,
    phase: 'setup',
    today: du.todayStr(),
    tab: 'home',
    weekId: null,        // สัปดาห์ที่เลือกดูในแท็บ รายจ่าย/สรุป (null = สัปดาห์ปัจจุบัน)
    banners: [],         // [{kind,title,detail}] ที่ค้างอยู่ตลอด (เช่น บันทึกไม่ได้)
    saveFailed: false
  };
  var toastTimer = null;

  // ------------------------------------------------------------------ storage

  function pickStore() {
    try {
      var s = root.localStorage;
      var k = '__ww_probe__';
      s.setItem(k, '1');
      s.removeItem(k);
      return s;
    } catch (e) {
      return null;
    }
  }

  function memoryStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }

  function persist() {
    var r = storage.save(store, S.state);
    S.saveFailed = !r.ok;
  }

  // ------------------------------------------------------------------ state

  function currentWeek() {
    var w = model.latestWeek(S.state);
    return w && !w.closed ? w : null;
  }

  function selectedWeek() {
    var w = S.weekId ? model.findWeek(S.state, S.weekId) : null;
    return w || model.latestWeek(S.state);
  }

  /** ตรวจวัน/ปิดสัปดาห์ที่พ้นรอบ แล้วบันทึกถ้ามีการเปลี่ยน */
  function resync() {
    var r = model.sync(S.state, S.today);
    if (r.state !== S.state) {
      S.state = r.state;
      persist();
    }
    S.phase = r.phase;
  }

  function commit(res) {
    if (!res.ok) return res;
    S.state = res.state;
    persist();
    resync();
    render();
    return res;
  }

  // ------------------------------------------------------------------ sheet / toast

  function closeSheet() {
    clear(sheetEl);
    document.body.classList.remove('has-sheet');
    if (S.lastFocus && S.lastFocus.focus) { try { S.lastFocus.focus(); } catch (e) { /* ignore */ } }
    S.lastFocus = null;
  }

  function openSheet(node) {
    clear(sheetEl);
    S.lastFocus = document.activeElement;
    sheetEl.appendChild(node);
    document.body.classList.add('has-sheet');
    if (node.focusTarget) node.focusTarget.focus();
  }

  function toast(msg) {
    clear(toastEl);
    toastEl.appendChild(h('div', { class: 'toast', role: 'status' }, msg));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { clear(toastEl); }, 2400);
  }

  // ------------------------------------------------------------------ actions

  function openAddExpense() {
    // หน้าหลักเพิ่มเข้าสัปดาห์ปัจจุบันเสมอ (ไม่ใช่สัปดาห์ที่เลือกดูค้างไว้ในแท็บอื่น)
    var week = (S.tab === 'home' && currentWeek()) || selectedWeek();
    var date = S.today >= week.startDate && S.today <= week.endDate ? S.today : week.endDate;
    openSheet(views.expenseSheet({
      week: week, today: S.today, date: date, expense: null, close: closeSheet,
      onSubmit: function (input) {
        var res = model.addExpense(S.state, input, S.today);
        if (res.ok) { closeSheet(); commit(res); toast('เพิ่มรายจ่ายแล้ว'); }
        return res;
      }
    }));
  }

  function openEditExpense(e) {
    var week = model.weekForDate(S.state, e.date) || selectedWeek();
    openSheet(views.expenseSheet({
      week: week, today: S.today, date: e.date, expense: e, close: closeSheet,
      onSubmit: function (input) {
        var res = model.updateExpense(S.state, e.id, input, S.today);
        if (res.ok) { closeSheet(); commit(res); toast('แก้ไขแล้ว'); }
        return res;
      },
      onDelete: function () {
        openSheet(views.confirmSheet({
          title: 'ลบรายจ่าย?',
          message: 'ลบ ' + fmt.baht(e.amount) + ' (' + e.category + ') วันที่ ' + fmt.dateShort(e.date) + ' ลบแล้วกู้คืนไม่ได้',
          confirmLabel: 'ลบ',
          close: closeSheet,
          onConfirm: function () {
            var res = model.deleteExpense(S.state, e.id);
            closeSheet();
            commit(res);
            if (res.ok) toast('ลบแล้ว');
          }
        }));
      }
    }));
  }

  function openEditMoney() {
    var week = currentWeek();
    if (!week) return;
    openSheet(views.moneySheet({
      week: week, today: S.today, close: closeSheet,
      onSubmit: function (income, saving) {
        var res = model.updateWeekMoney(S.state, week.id, { income: income, saving: saving });
        if (res.ok) { closeSheet(); commit(res); toast('คำนวณงบใหม่แล้ว'); }
        return res;
      }
    }));
  }

  function openSettings() {
    openSheet(views.settingsSheet({
      state: S.state, close: closeSheet,
      onSaveWeekday: function (wd) {
        var res = model.updateSettings(S.state, { startWeekday: wd });
        if (res.ok) { closeSheet(); commit(res); toast('บันทึกวันเริ่มสัปดาห์แล้ว'); }
        return res;
      }
    }));
  }

  function selectTab(tab) {
    S.tab = tab;
    render();
    root.scrollTo(0, 0);
  }

  function selectWeek(id) {
    S.weekId = id;
    render();
  }

  // ------------------------------------------------------------------ render

  function bannersNode() {
    var list = S.banners.slice();
    if (S.saveFailed) list.push({ kind: 'danger', title: 'บันทึกข้อมูลไม่สำเร็จ', detail: 'ข้อมูลล่าสุดอาจหายเมื่อปิดหน้านี้ (พื้นที่เก็บข้อมูลเต็มหรือถูกบล็อก)' });
    if (!list.length) return null;
    return h('div', { class: 'banners' }, list.map(function (b) { return views.banner(b.kind, b.title, b.detail); }));
  }

  function appendIf(node) {
    if (node) appEl.appendChild(node);
  }

  function render() {
    clear(appEl);
    document.body.className = document.body.className.replace(/\bphase-\w+/g, '').trim();
    document.body.classList.add('phase-' + S.phase);

    if (S.phase === 'setup') {
      appendIf(bannersNode());
      appEl.appendChild(views.setupView({
        today: S.today,
        onSubmit: function (income, saving) {
          var res = model.setupFirstWeek(S.state, { income: income, saving: saving }, S.today);
          if (res.ok) { commit(res); toast('เริ่มสัปดาห์แรกแล้ว'); }
          return res;
        }
      }));
      return;
    }

    if (S.phase === 'needNewWeek') {
      var last = model.latestWeek(S.state);
      appendIf(bannersNode());
      appEl.appendChild(views.newWeekView({
        today: S.today,
        lastWeek: last,
        lastSummary: calc.summarizeWeek(last, S.state.expenses, S.today),
        range: model.nextWeekRange(S.state, S.today),
        defaults: { income: last.income, saving: last.saving },
        onSubmit: function (income, saving) {
          var res = model.startNextWeek(S.state, { income: income, saving: saving }, S.today);
          if (res.ok) { S.weekId = null; S.tab = 'home'; commit(res); toast('เริ่มสัปดาห์ใหม่แล้ว'); }
          return res;
        }
      }));
      return;
    }

    var cur = currentWeek();
    var sel = selectedWeek();
    var base = {
      state: S.state, today: S.today, currentId: cur ? cur.id : null,
      onSettings: openSettings, onSelectWeek: selectWeek, onEdit: openEditExpense
    };

    appendIf(bannersNode());

    if (S.tab === 'home') {
      var r = calc.computeWeek(cur, S.state.expenses, S.today);
      if (r.status === 'upcoming') {
        appEl.appendChild(views.banner('warn', 'วันที่ในเครื่องย้อนกลับไปก่อนสัปดาห์นี้เริ่ม', 'ตรวจสอบวันที่/เวลาของเครื่อง'));
      }
      appEl.appendChild(views.dashboard({ week: cur, r: r, onSettings: openSettings, onEditMoney: openEditMoney }));
    } else if (S.tab === 'expenses') {
      appEl.appendChild(views.expensesView(Object.assign({ week: sel }, base)));
    } else {
      appEl.appendChild(views.summaryView(Object.assign({ week: sel }, base)));
    }

    appEl.appendChild(views.bottomNav(S.tab, selectTab));
    if (S.tab !== 'summary') appEl.appendChild(views.fab(openAddExpense));
  }

  // ------------------------------------------------------------------ เปลี่ยนวัน

  function refreshToday() {
    var t = du.todayStr();
    if (t === S.today) return;
    S.today = t;
    closeSheet();
    var wasPhase = S.phase;
    resync();
    if (S.phase !== wasPhase && S.phase === 'needNewWeek') S.weekId = null;
    render();
  }

  // ------------------------------------------------------------------ init

  function init() {
    appEl = document.getElementById('app');
    sheetEl = document.getElementById('sheet-root');
    toastEl = document.getElementById('toast-root');

    store = pickStore();
    var loaded;
    if (store) {
      loaded = storage.load(store);
    } else {
      store = memoryStore();
      loaded = { state: model.emptyState(), status: 'unavailable' };
    }
    S.state = loaded.state;
    if (loaded.status === 'corrupt') {
      S.banners.push({ kind: 'danger', title: 'อ่านข้อมูลเดิมไม่ได้ จึงเริ่มใหม่', detail: 'เก็บสำเนาข้อมูลเดิมไว้ในเบราว์เซอร์แล้ว (' + loaded.reason + ')' });
    } else if (loaded.status === 'unavailable') {
      S.banners.push({ kind: 'danger', title: 'เบราว์เซอร์บล็อกการเก็บข้อมูล', detail: 'ใช้งานได้ แต่ข้อมูลจะหายเมื่อปิดหน้านี้ (ปิด Private mode หรืออนุญาต storage)' });
    }

    S.today = du.todayStr();
    resync();
    render();

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && sheetEl.firstChild) closeSheet();
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refreshToday(); });
    root.addEventListener('focus', refreshToday);
    root.addEventListener('pageshow', refreshToday);
    setInterval(refreshToday, 30000);
  }

  WW.app = { init: init };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
