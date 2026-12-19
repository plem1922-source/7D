/*
 * dom.js — ตัวช่วยสร้าง DOM (ไม่ใช้ innerHTML เลย: ข้อความจากผู้ใช้เข้าเป็น text node เสมอ)
 *
 *   h('div', { class: 'card', onclick: fn }, 'text', h('span', null, 'x'), [..more])
 */
(function (root) {
  'use strict';

  function appendChild(el, child) {
    if (child === null || child === undefined || child === false || child === true) return;
    if (Array.isArray(child)) {
      for (var i = 0; i < child.length; i++) appendChild(el, child[i]);
    } else if (child.nodeType) {
      el.appendChild(child);
    } else {
      el.appendChild(document.createTextNode(String(child)));
    }
  }

  var PROPS = { value: 1, checked: 1, disabled: 1, selected: 1, readOnly: 1 };

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
        var v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (PROPS[k]) el[k] = v;
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (var i = 2; i < arguments.length; i++) appendChild(el, arguments[i]);
    return el;
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';
  // ไอคอนเส้นเดียว (path ที่เขียนเองทั้งหมด ไม่รับข้อความจากผู้ใช้)
  var ICONS = {
    home: ['M3 11l9-8 9 8', 'M5 10v10h14V10', 'M10 20v-6h4v6'],
    list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
    chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
    tune: ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9'],
    plus: ['M12 5v14', 'M5 12h14'],
    close: ['M6 6l12 12', 'M18 6L6 18']
  };
  var CIRCLES = { tune: [[15, 7, 2], [9, 17, 2]] };

  function icon(name) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    (ICONS[name] || []).forEach(function (d) {
      var p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    (CIRCLES[name] || []).forEach(function (c) {
      var el = document.createElementNS(SVG_NS, 'circle');
      el.setAttribute('cx', c[0]);
      el.setAttribute('cy', c[1]);
      el.setAttribute('r', c[2]);
      svg.appendChild(el);
    });
    return svg;
  }

  root.WW = root.WW || {};
  root.WW.dom = { h: h, clear: clear, icon: icon };
})(typeof window !== 'undefined' ? window : globalThis);
