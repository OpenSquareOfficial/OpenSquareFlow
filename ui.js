/* Shared helpers: escaping, dates, formatting, dialogs, toasts. */
(function () {
  'use strict';
  var OSF = window.OSF;
  var icon = OSF.icon;
  var store = OSF.store;

  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- Dates (all local, stored as YYYY-MM-DD) ---------- */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function today() { return iso(new Date()); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function dayDiff(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); }
  function weekStartOf(s) {
    var d = parse(s);
    return addDays(s, -((d.getDay() - store.state.settings.weekStart + 7) % 7));
  }
  function fmtDate(s, withYear) {
    var d = parse(s), f = store.state.settings.dateFormat;
    if (f === 'ymd') return s;
    var year = withYear || d.getFullYear() !== new Date().getFullYear();
    var m = MONTHS[d.getMonth()];
    if (f === 'mdy') return m + ' ' + d.getDate() + (year ? ', ' + d.getFullYear() : '');
    return d.getDate() + ' ' + m + (year ? ' ' + d.getFullYear() : '');
  }
  function relDate(s) {
    var n = dayDiff(s, today());
    if (n === 0) return 'Today';
    if (n === 1) return 'Tomorrow';
    if (n === -1) return 'Yesterday';
    if (n > 1 && n < 7) return DAYS[parse(s).getDay()];
    return fmtDate(s);
  }
  function fmtTime(hm) {
    var p = hm.split(':').map(Number);
    if (store.state.settings.timeFormat === '24') return pad(p[0]) + ':' + pad(p[1]);
    var h = p[0] % 24;
    return (h % 12 || 12) + (p[1] ? ':' + pad(p[1]) : '') + (h < 12 ? ' am' : ' pm');
  }
  function mins(hm) { var p = hm.split(':').map(Number); return p[0] * 60 + p[1]; }
  function hm(m) { return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  function nowMins() { var d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function fmtDur(seconds) {
    var m = Math.round(seconds / 60);
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
  }
  function ago(stampText) {
    var s = (Date.now() - Date.parse(stampText)) / 1000;
    if (s < 60) return 'Just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    var d = new Date(stampText);
    if (iso(d) === today()) return fmtTime(pad(d.getHours()) + ':' + pad(d.getMinutes()));
    return relDate(iso(d));
  }
  function dayOf(stampText) { return iso(new Date(stampText)); }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  /* ---------- Small components ---------- */
  function empty(o) {
    return '<div class="empty' + (o.compact ? ' empty--compact' : '') + '">' +
      (o.compact ? '' : '<span class="empty__mark" aria-hidden="true">' + icon(o.icon || 'plus') + '</span>') +
      (o.title ? '<h3>' + esc(o.title) + '</h3>' : '') + '<p>' + esc(o.text) + '</p>' +
      (o.action ? '<button type="button" class="btn ' + (o.compact ? 'btn--quiet' : 'btn--primary') + '" data-action="' + o.action + '">' + icon('plus') + esc(o.label) + '</button>' : '') +
      '</div>';
  }
  function bar(pct, color, label) {
    return '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '" aria-label="' + esc(label || 'Progress') + '"><span style="width:' + pct + '%' + (color ? ';background:' + color : '') + '"></span></div>';
  }
  function options(pairs, selected) {
    return pairs.map(function (p) {
      return '<option value="' + esc(p[0]) + '"' + (String(p[0]) === String(selected == null ? '' : selected) ? ' selected' : '') + '>' + esc(p[1]) + '</option>';
    }).join('');
  }
  function field(label, control, hint, cls) {
    return '<label class="field ' + (cls || '') + '"><span>' + esc(label) + '</span>' + control + (hint ? '<small>' + esc(hint) + '</small>' : '') + '</label>';
  }

  /* ---------- Dialogs ---------- */
  function close(dlg) {
    if (!dlg || !dlg.open) return;
    dlg.close();
  }
  /* o: {title, body, submit, danger, extra, cls, onSubmit(form) -> false|string to keep open, onMount(dlg)} */
  function modal(o) {
    var opener = document.activeElement;
    var openerId = opener && opener.id;
    var dlg = document.createElement('dialog');
    dlg.className = 'modal ' + (o.cls || '');
    dlg.setAttribute('aria-label', o.title);
    dlg.innerHTML = '<form novalidate>' +
      '<header class="modal__head"><h2>' + esc(o.title) + '</h2><button type="button" class="iconbtn" data-close aria-label="Close">' + icon('x') + '</button></header>' +
      '<div class="modal__body">' + o.body + '<p class="form-error" role="alert" hidden></p></div>' +
      (o.submit || o.extra ? '<footer class="modal__foot">' + (o.extra || '') + '<span class="spacer"></span>' +
        (o.submit ? '<button type="button" class="btn btn--ghost" data-close>Cancel</button><button type="submit" class="btn ' + (o.danger ? 'btn--danger' : 'btn--primary') + '">' + esc(o.submit) + '</button>' : '') +
        '</footer>' : '') +
      '</form>';
    document.body.appendChild(dlg);
    var form = $('form', dlg);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var result = o.onSubmit ? o.onSubmit(form) : true;
      if (result === false || typeof result === 'string') {
        if (typeof result === 'string') { var p = $('.form-error', dlg); p.textContent = result; p.hidden = false; }
        return;
      }
      close(dlg);
    });
    dlg.addEventListener('click', function (e) {
      if (e.target === dlg || e.target.closest('[data-close]')) close(dlg);
    });
    dlg.addEventListener('close', function () {
      dlg.remove();
      if (o.onClose) o.onClose();
      var back = openerId ? document.getElementById(openerId) : (opener && document.contains(opener) ? opener : null);
      if (back && back.focus) back.focus({ preventScroll: true });
    });
    dlg.showModal();
    if (o.onMount) o.onMount(dlg);
    var first = $('[autofocus]', dlg);
    if (first) first.focus();
    return dlg;
  }
  function confirm(o) {
    return modal({
      title: o.title, cls: 'modal--small', danger: o.danger !== false, submit: o.confirm,
      body: '<p>' + esc(o.text) + '</p>' + (o.body || ''),
      onSubmit: o.onConfirm
    });
  }

  function toast(text, action) {
    var host = $('#toasts');
    var box = document.createElement('div');
    box.className = 'toast';
    box.innerHTML = '<span class="toast__mark">' + icon('check') + '</span><span>' + esc(text) + '</span>' +
      (action ? '<button type="button">' + esc(action.label) + '</button>' : '');
    if (action) $('button', box).addEventListener('click', function () { action.run(); box.remove(); });
    while (host.children.length > 1) host.firstChild.remove();
    host.appendChild(box);
    setTimeout(function () { box.remove(); }, action ? 5000 : 2800);
  }

  function download(filename, text) {
    var url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  OSF.ui = { esc: esc, $: $, $$: $$, empty: empty, bar: bar, options: options, field: field, modal: modal, confirm: confirm, close: close, toast: toast, download: download };
  OSF.date = { MONTHS: MONTHS, DAYS: DAYS, pad: pad, iso: iso, parse: parse, today: today, addDays: addDays, dayDiff: dayDiff, weekStartOf: weekStartOf, fmt: fmtDate, rel: relDate, time: fmtTime, mins: mins, hm: hm, nowMins: nowMins, dur: fmtDur, ago: ago, dayOf: dayOf, plural: plural };
  OSF.views = {};
  OSF.actions = {};
})();
