/*
 * views.js — สร้างหน้าจอ (DOM) จากข้อมูลที่คำนวณแล้ว
 * ไม่มี logic การเงินในไฟล์นี้: ตัวเลขทั้งหมดมาจาก calc.js / model.js
 */
(function (root) {
  'use strict';

  var WW = root.WW;
  var du = WW.dateutil, calc = WW.calc, model = WW.model, fmt = WW.format;
  var h = WW.dom.h, icon = WW.dom.icon;

  var uid = 0;
  var baht = fmt.baht;

  function catClass(c) {
    var i = calc.CATEGORIES.indexOf(c);
    return 'cat-' + (i === -1 ? calc.CATEGORIES.length - 1 : i);
  }

  function pct(n) {
    return Math.max(0, Math.min(100, n));
  }

  // ------------------------------------------------------------------ ชิ้นส่วนเล็ก ๆ

  function pageHeader(title, sub, right) {
    return h('header', { class: 'page-head' },
      h('div', { class: 'page-head-text' },
        h('h1', { class: 'page-title' }, title),
        sub ? h('p', { class: 'page-sub' }, sub) : null),
      right || null);
  }

  function settingsButton(onClick) {
    return h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'ตั้งค่า', 'data-testid': 'open-settings', onclick: onClick }, icon('tune'));
  }

  function banner(kind, title, detail) {
    return h('div', { class: 'banner banner-' + kind, role: kind === 'info' ? 'status' : 'alert', 'data-testid': 'banner-' + kind },
      h('strong', { class: 'banner-title' }, title),
      detail ? h('span', { class: 'banner-detail' }, detail) : null);
  }

  function progress(value, kind, label) {
    return h('div', { class: 'progress' + (kind ? ' progress-' + kind : ''), role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct(value))), 'aria-label': label },
      h('div', { class: 'progress-fill', style: 'width:' + pct(value) + '%' }));
  }

  function row(label, value, testid, strong) {
    return h('div', { class: 'row' + (strong ? ' row-strong' : '') },
      h('span', { class: 'row-label' }, label),
      h('span', { class: 'row-value', 'data-testid': testid || null }, value));
  }

  function weekLabel(w, currentId) {
    var tag = '';
    if (!w.closed && w.id === currentId) tag = ' · ปัจจุบัน';
    else if (w.closed) tag = ' · ปิดแล้ว';
    return fmt.weekRange(w.startDate, w.endDate) + tag;
  }

  function weekSelect(state, selectedId, currentId, onChange) {
    var sel = h('select', { class: 'select', 'aria-label': 'เลือกสัปดาห์', 'data-testid': 'week-select', onchange: function () { onChange(sel.value); } },
      model.weeksNewestFirst(state).map(function (w) {
        return h('option', { value: w.id, selected: w.id === selectedId }, weekLabel(w, currentId));
      }));
    return sel;
  }

  // ------------------------------------------------------------------ หน้าหลัก (Dashboard)

  function alertFor(r) {
    if (r.isDepleted) {
      return banner('danger', 'เงินไม่เพียงพอ — เงินใช้จ่ายหมดแล้ว',
        (r.isOverspent ? 'ใช้เกินงบ ' + baht(r.overspent) + ' · ' : '') + 'ยังเหลืออีก ' + r.daysAfterToday + ' วันหลังวันนี้ แต่งบคงเหลือ ฿0');
    }
    if (r.isOverspent) {
      return banner('danger', 'เงินไม่เพียงพอ — ใช้เกินงบสัปดาห์ ' + baht(r.overspent),
        'เงินเก็บจริงจะต่ำกว่าเป้า (ยอดที่เกินถูกบันทึกไว้ในสรุป)');
    }
    if (r.isOverToday) {
      return banner('warn', 'วันนี้ใช้เกินงบวันนี้ ' + baht(r.todayOver),
        'ส่วนที่เกินถูกกระจายหักจากวันที่เหลือแล้ว');
    }
    return null;
  }

  function hero(r) {
    var pctToday = r.todayBudget > 0 ? (r.spentToday / r.todayBudget) * 100 : (r.spentToday > 0 ? 100 : 0);
    return h('section', { class: 'card hero', 'aria-labelledby': 'hero-label' },
      h('p', { class: 'hero-label', id: 'hero-label' }, 'วันนี้ใช้ได้อีก'),
      h('p', { class: 'hero-amount', 'data-testid': 'today-remaining' }, baht(r.todayRemaining)),
      progress(pctToday, r.isOverToday ? 'over' : '', 'สัดส่วนที่ใช้ไปของงบวันนี้'),
      h('p', { class: 'hero-sub' },
        'งบวันนี้ ', h('span', { 'data-testid': 'today-budget' }, baht(r.todayBudget)),
        ' · ใช้ไปแล้ว ', h('span', { 'data-testid': 'today-spent' }, baht(r.spentToday))));
  }

  function statCard(label, value, sub, testid) {
    return h('section', { class: 'card stat' },
      h('p', { class: 'stat-label' }, label),
      h('p', { class: 'stat-value', 'data-testid': testid }, value),
      h('p', { class: 'stat-sub' }, sub));
  }

  function dashboard(ctx) {
    var r = ctx.r, week = ctx.week;
    var tomorrow = r.daysAfterToday > 0
      ? statCard('งบต่อวัน หลังวันนี้', baht(r.tomorrowBudget), '× ' + r.daysAfterToday + ' วัน · ถ้าวันนี้ใช้เท่านี้', 'tomorrow-budget')
      : statCard('งบต่อวัน หลังวันนี้', '—', 'วันนี้เป็นวันสุดท้ายของสัปดาห์', 'tomorrow-budget');

    return h('section', { class: 'view', 'data-testid': 'view-home' },
      pageHeader('สัปดาห์นี้', fmt.weekRange(week.startDate, week.endDate) + ' · วันที่ ' + r.dayIndex + ' จาก ' + r.totalDays, settingsButton(ctx.onSettings)),
      alertFor(r),
      hero(r),
      h('div', { class: 'grid2' },
        statCard('เงินใช้จ่ายคงเหลือ', baht(r.remaining), 'จากงบ ' + baht(r.budget), 'remaining'),
        tomorrow),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' },
          h('h2', { class: 'card-title' }, 'ภาพรวมสัปดาห์'),
          h('button', { type: 'button', class: 'link-btn', 'data-testid': 'edit-money', onclick: ctx.onEditMoney }, 'แก้ยอด')),
        row('เงินที่ได้รับ', baht(r.income), 'income'),
        row('เงินเก็บที่แยกไว้', baht(r.saving), 'saving'),
        row('งบใช้จ่ายทั้งหมด', baht(r.budget), 'budget', true),
        row('ใช้ไปแล้ว', baht(r.spent), 'spent'),
        row('วันที่เหลือ (ไม่รวมวันนี้)', r.daysAfterToday + ' วัน', 'days-after'),
        h('div', { class: 'week-progress' },
          progress(r.percentUsed, r.isOverspent ? 'over' : '', 'สัดส่วนที่ใช้ไปของงบสัปดาห์'),
          h('p', { class: 'week-progress-label', 'data-testid': 'percent-used' }, 'ใช้ไปแล้ว ' + fmt.percent(r.percentUsed) + ' ของงบสัปดาห์'))));
  }

  // ------------------------------------------------------------------ รายจ่าย

  function expenseRow(e, onEdit) {
    return h('li', null,
      h('button', { type: 'button', class: 'expense', 'data-testid': 'expense-row', onclick: function () { onEdit(e); } },
        h('span', { class: 'chip ' + catClass(e.category) }, h('span', { class: 'dot', 'aria-hidden': 'true' }), e.category),
        h('span', { class: 'expense-note' }, e.note || ''),
        h('span', { class: 'expense-amount' }, baht(e.amount))));
  }

  function expensesView(ctx) {
    var week = ctx.week;
    var list = model.expensesOfWeekSorted(ctx.state, week);
    var r = calc.computeWeek(week, ctx.state.expenses, ctx.today);

    var groups = [];
    list.forEach(function (e) {
      var g = groups[groups.length - 1];
      if (!g || g.date !== e.date) { g = { date: e.date, items: [], totalS: 0 }; groups.push(g); }
      g.items.push(e);
      g.totalS += calc.toSatang(e.amount);
    });

    return h('section', { class: 'view', 'data-testid': 'view-expenses' },
      pageHeader('รายจ่าย', null, settingsButton(ctx.onSettings)),
      weekSelect(ctx.state, week.id, ctx.currentId, ctx.onSelectWeek),
      h('p', { class: 'list-summary', 'data-testid': 'list-summary' },
        'ใช้ไป ' + baht(r.spent) + ' จากงบ ' + baht(r.budget) + ' · ' + r.expenseCount + ' รายการ'),
      week.closed ? h('p', { class: 'note' }, 'สัปดาห์นี้ปิดแล้ว แก้ไขรายจ่ายได้ และไม่กระทบสัปดาห์อื่น') : null,
      groups.length === 0
        ? h('div', { class: 'empty', 'data-testid': 'empty' }, h('p', null, 'ยังไม่มีรายจ่ายในสัปดาห์นี้'), h('p', { class: 'muted' }, 'กดปุ่ม + เพื่อเพิ่มรายการแรก'))
        : groups.map(function (g) {
          return h('section', { class: 'day-group' },
            h('div', { class: 'day-head' },
              h('h2', { class: 'day-title' }, fmt.dateWithWeekday(g.date) + (g.date === ctx.today ? ' · วันนี้' : '')),
              h('span', { class: 'day-total' }, baht(g.totalS / 100))),
            h('ul', { class: 'list' }, g.items.map(function (e) { return expenseRow(e, ctx.onEdit); })));
        }));
  }

  // ------------------------------------------------------------------ สรุป

  function dailyChart(week, summary, today) {
    var max = 0;
    summary.daily.forEach(function (d) { if (d.amount > max) max = d.amount; });
    var byDate = {};
    summary.daily.forEach(function (d) { byDate[d.date] = d.amount; });

    return h('div', { class: 'bars', role: 'img', 'aria-label': 'กราฟยอดใช้จ่ายรายวัน', 'data-testid': 'daily-chart' },
      du.range(week.startDate, week.endDate).map(function (date) {
        var has = Object.prototype.hasOwnProperty.call(byDate, date);
        var amount = has ? byDate[date] : 0;
        var height = max > 0 ? (amount / max) * 100 : 0;
        return h('div', { class: 'bar-col' + (has ? '' : ' is-future') },
          h('span', { class: 'bar-val' }, amount > 0 ? fmt.number(amount) : ''),
          h('div', { class: 'bar-track' },
            h('div', { class: 'bar-fill' + (date === today ? ' is-today' : ''), style: 'height:' + pct(height) + '%' })),
          h('span', { class: 'bar-label' }, fmt.WEEKDAYS_SHORT[du.weekday(date)].replace('.', '')),
          h('span', { class: 'bar-date' }, String(+date.slice(8))));
      }));
  }

  function summaryView(ctx) {
    var week = ctx.week;
    var s = calc.summarizeWeek(week, ctx.state.expenses, ctx.today);
    var live = !week.closed && s.status !== 'ended';

    var savingChip;
    if (s.savingMet && s.savingDiff > 0) savingChip = { kind: 'ok', text: 'เก็บได้เกินเป้า +' + baht(s.savingDiff) };
    else if (s.savingMet) savingChip = { kind: 'ok', text: 'เก็บได้ตามเป้า' };
    else savingChip = { kind: 'bad', text: 'ต่ำกว่าเป้า −' + baht(Math.abs(s.savingDiff)) };

    return h('section', { class: 'view', 'data-testid': 'view-summary' },
      pageHeader('สรุปสัปดาห์', live ? 'ถึงตอนนี้ (สัปดาห์ยังไม่จบ)' : 'สัปดาห์ที่จบแล้ว', settingsButton(ctx.onSettings)),
      weekSelect(ctx.state, week.id, ctx.currentId, ctx.onSelectWeek),

      h('section', { class: 'card' },
        row('เงินที่ได้รับ', baht(s.received), 'sum-received'),
        row('เงินที่เก็บไว้ (เป้า)', baht(s.savingTarget), 'sum-saving-target'),
        row('เงินที่ใช้จริง', baht(s.spent), 'sum-spent'),
        s.overspent > 0
          ? row('ใช้เกินงบ', baht(s.overspent), 'sum-overspent', true)
          : row('เงินที่เหลือ', baht(s.leftover), 'sum-leftover', true)),

      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'เงินเก็บจริง เทียบเป้า'),
        h('div', { class: 'compare' },
          h('div', { class: 'compare-col' }, h('p', { class: 'stat-label' }, 'เป้าเงินเก็บ'), h('p', { class: 'compare-value', 'data-testid': 'cmp-target' }, baht(s.savingTarget))),
          h('div', { class: 'compare-col' }, h('p', { class: 'stat-label' }, 'เก็บได้จริง'), h('p', { class: 'compare-value', 'data-testid': 'cmp-actual' }, baht(s.actualSaving)))),
        h('p', { class: 'chip-line' }, h('span', { class: 'status-chip status-' + savingChip.kind, 'data-testid': 'cmp-chip' }, savingChip.text)),
        h('p', { class: 'note' }, 'เงินเก็บจริง = เงินที่ได้รับ − ยอดใช้จริง · เงินเหลือไม่ถูกยกไปสัปดาห์ถัดไป')),

      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'ใช้จ่ายรายวัน'),
        dailyChart(week, s, ctx.today),
        row('วันที่ใช้มากที่สุด', s.maxDay ? fmt.dateWithWeekday(s.maxDay.date) + ' · ' + baht(s.maxDay.amount) : '—', 'sum-max-day'),
        row('วันที่ประหยัดที่สุด',
          s.minDay ? fmt.dateWithWeekday(s.minDay.date) + ' · ' + baht(s.minDay.amount) + (s.minDay.tieCount > 1 ? ' (และอีก ' + (s.minDay.tieCount - 1) + ' วัน)' : '') : '—',
          'sum-min-day')),

      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'หมวดหมู่'),
        row('ใช้มากที่สุด', s.topCategory ? s.topCategory.category + ' · ' + baht(s.topCategory.amount) : '—', 'sum-top-category', true),
        s.byCategory.length === 0 ? h('p', { class: 'muted' }, 'ยังไม่มีรายจ่าย') :
          h('ul', { class: 'cat-list' }, s.byCategory.map(function (c) {
            return h('li', { class: 'cat-item' },
              h('div', { class: 'cat-line' },
                h('span', { class: 'chip ' + catClass(c.category) }, h('span', { class: 'dot', 'aria-hidden': 'true' }), c.category),
                h('span', { class: 'cat-amount' }, baht(c.amount) + ' · ' + fmt.percent(c.percent))),
              h('div', { class: 'cat-bar ' + catClass(c.category) }, h('div', { class: 'cat-bar-fill', style: 'width:' + pct(c.percent) + '%' })));
          }))));
  }

  // ------------------------------------------------------------------ แบบฟอร์มพื้นฐาน

  function field(label, input, hint) {
    var id = 'f' + (++uid);
    input.id = id;
    return h('div', { class: 'field' },
      h('label', { for: id, class: 'field-label' }, label),
      input,
      hint ? h('p', { class: 'field-hint' }, hint) : null);
  }

  function moneyInput(value, testid, onInput) {
    var input = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', class: 'input money-field', 'data-testid': testid, value: value === null || value === undefined ? '' : String(value), oninput: onInput || null });
    return input;
  }

  function moneyWrap(input) {
    return h('div', { class: 'money-input' }, h('span', { class: 'money-prefix', 'aria-hidden': 'true' }, '฿'), input);
  }

  function formError() {
    return h('p', { class: 'form-error', role: 'alert', 'data-testid': 'form-error', hidden: true });
  }

  function showError(el, msg) {
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  // ฟอร์มกรอกเงินที่ได้รับ/เงินเก็บ พร้อมตัวอย่างงบที่คำนวณสด ๆ
  function weekMoneyForm(opts) {
    var incomeIn = moneyInput(opts.income, 'input-income', update);
    var savingIn = moneyInput(opts.saving, 'input-saving', update);
    var preview = h('div', { class: 'preview', 'data-testid': 'preview', 'aria-live': 'polite' });
    var err = formError();

    function read() {
      var a = fmt.parseMoney(incomeIn.value);
      var b = savingIn.value.trim() === '' ? { ok: true, value: 0 } : fmt.parseMoney(savingIn.value);
      if (!a.ok) return { error: a.error };
      if (!b.ok) return { error: b.error };
      var e = model.validateWeekMoney(a.value, b.value);
      if (e) return { error: e };
      return { income: a.value, saving: b.value };
    }

    function update() {
      var m = read();
      while (preview.firstChild) preview.removeChild(preview.firstChild);
      if (m.error) { preview.appendChild(h('span', { class: 'muted' }, 'กรอกเงินที่ได้รับเพื่อดูงบต่อวัน')); return; }
      var wk = { startDate: opts.startDate, endDate: opts.endDate, income: m.income, saving: m.saving };
      var r = calc.computeWeek(wk, [], opts.today);
      preview.appendChild(h('div', { class: 'preview-row' }, h('span', null, 'งบใช้จ่ายทั้งสัปดาห์'), h('strong', { 'data-testid': 'preview-budget' }, baht(r.budget))));
      preview.appendChild(h('div', { class: 'preview-row' }, h('span', null, 'งบวันนี้ (' + r.daysLeft + ' วัน)'), h('strong', { 'data-testid': 'preview-today' }, baht(r.todayBudget))));
    }

    var form = h('form', { class: 'form', novalidate: true, onsubmit: function (ev) {
      ev.preventDefault();
      var m = read();
      if (m.error) { showError(err, m.error); return; }
      var res = opts.onSubmit(m.income, m.saving);
      if (res && !res.ok) showError(err, res.error);
    } },
      field('เงินที่ได้รับ', moneyWrap(incomeIn)),
      field('เงินเก็บ (หักแยกออกทันที)', moneyWrap(savingIn), 'เงินเก็บจะไม่ถูกนำมารวมในงบใช้จ่าย'),
      preview,
      err,
      h('button', { type: 'submit', class: 'btn btn-primary btn-block', 'data-testid': 'submit' }, opts.submitLabel));
    update();
    return form;
  }

  // ------------------------------------------------------------------ หน้าเต็ม: ตั้งค่าครั้งแรก / เริ่มสัปดาห์ใหม่

  function setupView(ctx) {
    var start = ctx.today, end = du.addDays(ctx.today, 6);
    return h('section', { class: 'view view-center', 'data-testid': 'view-setup' },
      h('div', { class: 'hello' },
        h('h1', { class: 'page-title' }, 'Weekly Wallet'),
        h('p', { class: 'page-sub' }, 'บริหารเงินรายสัปดาห์ รู้ทุกวันว่าวันนี้ใช้ได้อีกเท่าไหร่')),
      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'เริ่มสัปดาห์แรก'),
        h('p', { class: 'note' }, 'นับ 7 วันเต็มจากวันนี้: ' + fmt.dateWithWeekday(start) + ' – ' + fmt.dateWithWeekday(end)),
        weekMoneyForm({ startDate: start, endDate: end, today: ctx.today, income: '', saving: '', submitLabel: 'เริ่มใช้งาน', onSubmit: ctx.onSubmit })));
  }

  function newWeekView(ctx) {
    var range = ctx.range;
    var last = ctx.lastWeek, ls = ctx.lastSummary;
    var days = du.diffDays(range.startDate, range.endDate) + 1;
    var left = du.diffDays(ctx.today, range.endDate) + 1;

    var notes = [];
    if (range.transition) notes.push('สัปดาห์ปรับรอบ ' + days + ' วัน เพราะเปลี่ยนวันเริ่มสัปดาห์ แล้วหลังจากนี้กลับเป็น 7 วัน');
    if (range.gapDays > 0) notes.push('ข้ามช่วง ' + range.gapDays + ' วันที่ไม่ได้บันทึกไว้');
    if (range.startDate < ctx.today) notes.push('สัปดาห์นี้เริ่มไปแล้ว เหลืออีก ' + left + ' วัน (รวมวันนี้)');

    return h('section', { class: 'view view-center', 'data-testid': 'view-newweek' },
      h('div', { class: 'hello' },
        h('h1', { class: 'page-title' }, 'เริ่มสัปดาห์ใหม่'),
        h('p', { class: 'page-sub' }, 'สัปดาห์ ' + fmt.weekRange(last.startDate, last.endDate) + ' ปิดยอดแล้ว')),
      h('section', { class: 'card', 'data-testid': 'recap' },
        h('h2', { class: 'card-title' }, 'สรุปสัปดาห์ที่แล้ว'),
        row('ใช้จริง', baht(ls.spent), 'recap-spent'),
        ls.overspent > 0 ? row('ใช้เกินงบ', baht(ls.overspent), 'recap-over') : row('เงินใช้จ่ายที่เหลือ', baht(ls.leftover), 'recap-leftover'),
        row('เงินเก็บจริง (เป้า ' + baht(ls.savingTarget) + ')', baht(ls.actualSaving), 'recap-actual', true),
        h('p', { class: 'note' }, 'เงินที่เหลือไม่ถูกยกมาสัปดาห์ใหม่ — เริ่มจากเงินที่ได้รับใหม่เท่านั้น')),
      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'สัปดาห์ใหม่'),
        h('p', { class: 'note', 'data-testid': 'new-range' }, fmt.dateWithWeekday(range.startDate) + ' – ' + fmt.dateWithWeekday(range.endDate) + ' (' + days + ' วัน)'),
        notes.map(function (t) { return h('p', { class: 'note note-warn' }, t); }),
        weekMoneyForm({ startDate: range.startDate, endDate: range.endDate, today: ctx.today, income: ctx.defaults.income, saving: ctx.defaults.saving, submitLabel: 'เริ่มสัปดาห์ใหม่', onSubmit: ctx.onSubmit })));
  }

  // ------------------------------------------------------------------ Sheet (หน้าต่างเลื่อนขึ้น)

  function sheetShell(title, body, close, testid) {
    var overlay = h('div', { class: 'overlay', 'data-testid': testid || 'sheet', onclick: function (e) { if (e.target === overlay) close(); } },
      h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('div', { class: 'sheet-head' },
          h('h2', { class: 'sheet-title' }, title),
          h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'ปิด', 'data-testid': 'sheet-close', onclick: close }, icon('close'))),
        h('div', { class: 'sheet-body' }, body)));
    return overlay;
  }

  function expenseSheet(opts) {
    var e = opts.expense;
    var week = opts.week;
    var maxDate = opts.today < week.endDate ? opts.today : week.endDate;
    var category = e ? e.category : calc.CATEGORIES[0];

    var amountIn = moneyInput(e ? e.amount : '', 'input-amount');
    var dateIn = h('input', { type: 'date', class: 'input', 'data-testid': 'input-date', value: opts.date, min: week.startDate, max: maxDate });
    var noteIn = h('input', { type: 'text', class: 'input', 'data-testid': 'input-note', maxlength: String(model.MAX_NOTE), autocomplete: 'off', placeholder: 'เช่น ข้าวมันไก่', value: e ? e.note : '' });
    var err = formError();

    var chips = calc.CATEGORIES.map(function (c) {
      var b = h('button', { type: 'button', class: 'chip chip-btn ' + catClass(c), role: 'radio', 'aria-checked': c === category ? 'true' : 'false', 'data-testid': 'cat-' + c, onclick: function () {
        category = c;
        chips.forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
      } }, h('span', { class: 'dot', 'aria-hidden': 'true' }), c);
      return b;
    });

    var form = h('form', { class: 'form', novalidate: true, onsubmit: function (ev) {
      ev.preventDefault();
      var a = fmt.parseMoney(amountIn.value);
      if (!a.ok) { showError(err, a.error); return; }
      var res = opts.onSubmit({ date: dateIn.value, amount: a.value, category: category, note: noteIn.value });
      if (res && !res.ok) showError(err, res.error);
    } },
      field('จำนวนเงิน', moneyWrap(amountIn)),
      field('วันที่', dateIn),
      h('div', { class: 'field' }, h('span', { class: 'field-label', id: 'cat-label' }, 'หมวดหมู่'), h('div', { class: 'chips', role: 'radiogroup', 'aria-labelledby': 'cat-label' }, chips)),
      field('รายละเอียด (ไม่บังคับ)', noteIn),
      err,
      h('div', { class: 'btn-row' },
        e ? h('button', { type: 'button', class: 'btn btn-danger', 'data-testid': 'delete-expense', onclick: opts.onDelete }, 'ลบ') : null,
        h('button', { type: 'submit', class: 'btn btn-primary btn-grow', 'data-testid': 'submit' }, e ? 'บันทึกการแก้ไข' : 'เพิ่มรายจ่าย')));

    var shell = sheetShell(e ? 'แก้ไขรายจ่าย' : 'เพิ่มรายจ่าย', form, opts.close, 'sheet-expense');
    shell.focusTarget = amountIn;
    return shell;
  }

  function moneySheet(opts) {
    var w = opts.week;
    var form = weekMoneyForm({ startDate: w.startDate, endDate: w.endDate, today: opts.today, income: w.income, saving: w.saving, submitLabel: 'บันทึก', onSubmit: opts.onSubmit });
    var shell = sheetShell('แก้ยอดสัปดาห์นี้', [
      h('p', { class: 'note' }, 'งบและงบต่อวันจะคำนวณใหม่ทั้งหมดทันทีหลังบันทึก'),
      form
    ], opts.close, 'sheet-money');
    shell.focusTarget = form.querySelector('input');
    return shell;
  }

  function settingsSheet(opts) {
    var state = opts.state;
    var current = state.settings.startWeekday;
    var chosen = current;
    var hint = h('p', { class: 'note', 'data-testid': 'weekday-hint', 'aria-live': 'polite' });

    var sel = h('select', { class: 'select', 'data-testid': 'select-weekday' },
      [0, 1, 2, 3, 4, 5, 6].map(function (i) {
        return h('option', { value: String(i), selected: i === current }, fmt.weekdayNameByIndex(i));
      }));

    function describe() {
      chosen = Number(sel.value);
      var p = model.previewNextRange(state, chosen);
      var text;
      if (chosen === current && !p.transition) {
        text = 'สัปดาห์ถัดไปเริ่ม ' + fmt.dateWithWeekday(p.startDate) + ' (ต่อเนื่อง ไม่มีช่องว่าง)';
      } else if (p.transition) {
        var len = du.diffDays(p.startDate, p.endDate) + 1;
        text = 'จะมีสัปดาห์ปรับรอบ ' + len + ' วัน (' + fmt.weekRange(p.startDate, p.endDate) + ') แล้วหลังจากนั้นเริ่มทุก' + fmt.weekdayNameByIndex(chosen) + ' ครบ 7 วัน · สัปดาห์ปัจจุบันไม่เปลี่ยน';
      } else {
        text = 'สัปดาห์ถัดไปเริ่ม ' + fmt.dateWithWeekday(p.startDate) + ' · สัปดาห์ปัจจุบันไม่เปลี่ยน';
      }
      while (hint.firstChild) hint.removeChild(hint.firstChild);
      hint.appendChild(document.createTextNode(text));
    }
    sel.addEventListener('change', describe);
    describe();

    var err = formError();
    var body = [
      h('form', { class: 'form', onsubmit: function (ev) {
        ev.preventDefault();
        var res = opts.onSaveWeekday(chosen);
        if (res && !res.ok) showError(err, res.error);
      } },
        field('วันเริ่มต้นสัปดาห์', sel),
        hint,
        err,
        h('button', { type: 'submit', class: 'btn btn-primary btn-block', 'data-testid': 'save-weekday' }, 'บันทึกวันเริ่มสัปดาห์')),
      h('hr', { class: 'sep' }),
      h('p', { class: 'note' }, 'ข้อมูลเก็บไว้ในเบราว์เซอร์เครื่องนี้ (LocalStorage) ถ้าล้างข้อมูลเว็บไซต์หรือเปลี่ยนเครื่อง ข้อมูลจะไม่ตามไปด้วย')
    ];
    var shell = sheetShell('ตั้งค่า', body, opts.close, 'sheet-settings');
    shell.focusTarget = sel;
    return shell;
  }

  function confirmSheet(opts) {
    var shell = sheetShell(opts.title, [
      h('p', { class: 'confirm-msg' }, opts.message),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn', 'data-testid': 'confirm-cancel', onclick: opts.close }, 'ยกเลิก'),
        h('button', { type: 'button', class: 'btn btn-danger btn-grow', 'data-testid': 'confirm-ok', onclick: opts.onConfirm }, opts.confirmLabel))
    ], opts.close, 'sheet-confirm');
    return shell;
  }

  // ------------------------------------------------------------------ แถบล่าง / ปุ่ม +

  function bottomNav(active, onTab) {
    function tab(id, label, ic) {
      return h('button', { type: 'button', class: 'tab' + (active === id ? ' is-active' : ''), 'aria-current': active === id ? 'page' : null, 'data-testid': 'tab-' + id, onclick: function () { onTab(id); } },
        icon(ic), h('span', null, label));
    }
    return h('nav', { class: 'bottom-nav', 'aria-label': 'เมนูหลัก' },
      h('div', { class: 'bottom-nav-inner' }, tab('home', 'หน้าหลัก', 'home'), tab('expenses', 'รายจ่าย', 'list'), tab('summary', 'สรุป', 'chart')));
  }

  function fab(onClick) {
    return h('button', { type: 'button', class: 'fab', 'aria-label': 'เพิ่มรายจ่าย', 'data-testid': 'fab-add', onclick: onClick }, icon('plus'));
  }

  WW.views = {
    dashboard: dashboard,
    expensesView: expensesView,
    summaryView: summaryView,
    setupView: setupView,
    newWeekView: newWeekView,
    expenseSheet: expenseSheet,
    moneySheet: moneySheet,
    settingsSheet: settingsSheet,
    confirmSheet: confirmSheet,
    bottomNav: bottomNav,
    fab: fab,
    banner: banner
  };
})(window);
