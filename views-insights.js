/* Analytics and Settings. */
(function () {
  'use strict';
  var OSF = window.OSF, store = OSF.store, D = OSF.date, icon = OSF.icon, A = OSF.actions;
  var ui = OSF.ui, esc = ui.esc, $ = ui.$, $$ = ui.$$, field = ui.field, options = ui.options;

  /* ---------- Analytics ---------- */
  var range = 'day';

  function periods() {
    var out = [], today = D.today(), i, a, d;
    if (range === 'day') for (i = 13; i >= 0; i--) { a = D.addDays(today, -i); out.push({ from: a, to: a, tick: String(D.parse(a).getDate()), name: D.fmt(a) }); }
    if (range === 'week') for (i = 7; i >= 0; i--) { a = D.addDays(D.weekStartOf(today), -7 * i); d = D.parse(a); out.push({ from: a, to: D.addDays(a, 6), tick: d.getDate() + '/' + (d.getMonth() + 1), name: 'Week of ' + D.fmt(a) }); }
    if (range === 'month') for (i = 5; i >= 0; i--) {
      d = new Date(); d = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push({ from: D.iso(d), to: D.iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)), tick: D.MONTHS[d.getMonth()], name: D.MONTHS[d.getMonth()] + ' ' + d.getFullYear() });
    }
    return out;
  }

  /* A single-series bar chart. Values are printed above bars and repeated in a table. */
  function chart(title, rows, format, emptyText) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.v; }));
    if (!max) return '<section class="panel chart"><header class="panel__head"><h2>' + title + '</h2></header>' + ui.empty({ compact: true, text: emptyText }) + '</section>';
    var total = rows.reduce(function (s, r) { return s + r.v; }, 0);
    return '<section class="panel chart"><header class="panel__head"><h2>' + title + '</h2><span>' + esc(format(total)) + ' in view</span></header>' +
      '<p class="chart__read" aria-live="polite">Tap or hover a bar for details.</p>' +
      '<div class="chart__plot" style="--n:' + rows.length + '">' + rows.map(function (r) {
        var label = r.name + ': ' + format(r.v);
        return '<button type="button" class="chart__col" data-read="' + esc(label) + '" aria-label="' + esc(label) + '"><span class="chart__area"><i style="height:' + (r.v ? Math.max(3, r.v / max * 100) : 0) + '%"></i>' + (r.v === max ? '<b style="bottom:' + 100 + '%">' + esc(format(r.v)) + '</b>' : '') + '</span><span class="chart__tick">' + esc(r.tick) + '</span></button>';
      }).join('') + '</div>' +
      '<details><summary>View as table</summary><table><tbody>' + rows.map(function (r) { return '<tr><th scope="row">' + esc(r.name) + '</th><td>' + esc(format(r.v)) + '</td></tr>'; }).join('') + '</tbody></table></details></section>';
  }

  function progressList(title, items, emptyText) {
    return '<section class="panel"><header class="panel__head"><h2>' + title + '</h2></header>' +
      (items.length ? '<ul class="lines">' + items.map(function (x) { return '<li><div class="lines__bar"><span>' + esc(x.name) + '</span><em>' + x.pct + '%</em>' + ui.bar(x.pct, x.color, x.name) + '</div></li>'; }).join('') + '</ul>'
        : ui.empty({ compact: true, text: emptyText })) + '</section>';
  }

  OSF.views.analytics = {
    title: 'Analytics',
    render: function () {
      var s = store.state;
      if (!s.tasks.length && !s.sessions.length && !s.goals.length && !s.projects.length) {
        return ui.empty({ icon: 'analytics', title: 'No activity to chart yet', text: 'Complete a task or finish a focus session and your real numbers appear here.', action: 'new-task', label: 'Create a task' });
      }
      var ps = periods();
      var within = function (stamp, p) { var d = D.dayOf(stamp); return d >= p.from && d <= p.to; };
      var span = { from: ps[0].from, to: ps[ps.length - 1].to };
      var done = s.tasks.filter(function (t) { return t.done; });
      var rows = ps.map(function (p) {
        return { tick: p.tick, name: p.name, v: done.filter(function (t) { return within(t.completedAt, p); }).length };
      });
      var focus = ps.map(function (p) {
        return { tick: p.tick, name: p.name, v: Math.round(s.sessions.filter(function (x) { return within(x.start, p); }).reduce(function (a, x) { return a + x.seconds; }, 0) / 60) };
      });
      var rate = s.tasks.length ? Math.round(done.length / s.tasks.length * 100) + '%' : '–';
      var inRange = done.filter(function (t) { return within(t.completedAt, span); }).length;
      var focusMin = focus.reduce(function (a, r) { return a + r.v; }, 0);
      var label = { day: 'last 14 days', week: 'last 8 weeks', month: 'last 6 months' }[range];

      return '<div class="section-head"><div class="tabs" role="group" aria-label="Time range">' +
        [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']].map(function (r) { return '<button type="button" id="r-' + r[0] + '" data-action="range" data-range="' + r[0] + '" aria-pressed="' + (range === r[0]) + '">' + r[1] + '</button>'; }).join('') +
        '</div><p>Showing the ' + label + '</p></div>' +
        '<dl class="figures figures--three"><div><dt>Completion rate, all tasks</dt><dd>' + rate + '</dd></div><div><dt>Tasks completed, ' + label + '</dt><dd>' + inRange + '</dd></div><div><dt>Focus time, ' + label + '</dt><dd>' + D.dur(focusMin * 60) + '</dd></div></dl>' +
        chart('Tasks completed', rows, function (v) { return D.plural(v, 'task'); }, 'No tasks completed in the ' + label + '.') +
        chart('Focus time', focus, function (v) { return D.dur(v * 60); }, 'No focus sessions in the ' + label + '.') +
        '<div class="split">' +
        progressList('Project completion', s.projects.filter(function (p) { return !p.archived; }).map(function (p) { return { name: p.name, pct: OSF.stats.project(p.id).pct, color: p.color }; }), 'No active projects.') +
        progressList('Goal progress', s.goals.map(function (g) { return { name: g.title, pct: OSF.stats.goalPct(g), color: '' }; }), 'No goals yet.') +
        '</div>';
    },
    mount: function (root) {
      $$('.chart', root).forEach(function (c) {
        var read = $('.chart__read', c);
        var show = function (e) { var col = e.target.closest('.chart__col'); if (col) read.textContent = col.dataset.read; };
        ['pointerover', 'focusin', 'click'].forEach(function (type) { c.addEventListener(type, show); });
      });
    }
  };
  A['range'] = function (el) { range = el.dataset.range; OSF.render(); };

  /* ---------- Settings ---------- */
  function set(key, value) { store.update(function (s) { s.settings[key] = value; }); ui.toast('Preference saved'); }
  function row(title, text, control) {
    return '<div class="setting"><div><h3>' + title + '</h3>' + (text ? '<p>' + text + '</p>' : '') + '</div><div class="setting__control">' + control + '</div></div>';
  }
  function group(title, body) { return '<section class="settings__group"><h2>' + title + '</h2><div>' + body + '</div></section>'; }
  function select(key, label, pairs) {
    return '<select id="s-' + key + '" data-setting="' + key + '" aria-label="' + label + '">' + options(pairs, store.state.settings[key]) + '</select>';
  }
  function toggle(key, label) {
    return '<button type="button" class="switch" id="s-' + key + '" role="switch" aria-checked="' + store.state.settings[key] + '" aria-label="' + label + '" data-action="toggle-setting" data-key="' + key + '"><span></span></button>';
  }

  OSF.views.settings = {
    title: 'Settings',
    render: function () {
      var st = store.state.settings, f = st.focus;
      var themes = [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'System', 'monitor']];
      return '<div class="settings">' +
        group('Appearance', row('Theme', 'System follows your device.', '<div class="tabs" role="group" aria-label="Theme">' + themes.map(function (t) {
          return '<button type="button" id="th-' + t[0] + '" data-action="theme" data-theme-value="' + t[0] + '" aria-pressed="' + (st.theme === t[0]) + '">' + icon(t[2]) + t[1] + '</button>';
        }).join('') + '</div>')) +
        group('Profile and formats',
          row('Display name', 'Used in your greeting.', '<input id="s-name" maxlength="40" aria-label="Display name" value="' + esc(st.name) + '" placeholder="Your name" autocomplete="nickname">') +
          row('Week starts on', '', select('weekStart', 'Week starts on', [[6, 'Saturday'], [0, 'Sunday'], [1, 'Monday']])) +
          row('Time format', '', select('timeFormat', 'Time format', [['12', '12-hour'], ['24', '24-hour']])) +
          row('Date format', '', select('dateFormat', 'Date format', [['dmy', '23 Dec 2026'], ['mdy', 'Dec 23, 2026'], ['ymd', '2026-12-23']]))) +
        group('Focus timer',
          '<form id="durations" novalidate><div class="grid4">' +
          field('Focus (min)', '<input type="number" name="work" min="1" max="180" inputmode="numeric" value="' + f.work + '">') +
          field('Short break', '<input type="number" name="short" min="1" max="60" inputmode="numeric" value="' + f.short + '">') +
          field('Long break', '<input type="number" name="long" min="1" max="90" inputmode="numeric" value="' + f.long + '">') +
          field('Long break after', '<input type="number" name="every" min="2" max="10" inputmode="numeric" value="' + f.every + '">') +
          '</div><p class="form-error" role="alert" hidden></p><button type="submit" class="btn btn--ghost">Save durations</button></form>' +
          row('Sound when a session ends', '', toggle('sound', 'Sound when a session ends')) +
          row('Browser notifications', 'Off until you turn it on. Your browser will ask for permission.', toggle('notifications', 'Browser notifications'))) +
        group('Your data',
          '<p class="note">' + icon('lock') + '<span>Everything is stored in this browser only. There is no account or cloud sync yet, so export a backup now and then. Clearing browser data removes your workspace.</span></p>' +
          row('Export', 'Download a backup file.', '<button type="button" class="btn btn--ghost" data-action="export">' + icon('download') + 'Export data</button>') +
          row('Import', 'Replace this workspace with a backup.', '<button type="button" class="btn btn--ghost" data-action="import">' + icon('upload') + 'Import data</button><input type="file" id="import-file" accept="application/json,.json" hidden>') +
          (store.recoveryText() ? row('Recovery copy', 'Data that could not be read earlier.', '<button type="button" class="btn btn--ghost" data-action="recovery">Download copy</button>') : '') +
          row('Clear all data', 'Erase every task, project, goal and preference.', '<button type="button" class="btn btn--text-danger" data-action="clear-all">' + icon('trash') + 'Clear all data</button>')) +
        '<p class="about">Open Square Flow 0.3, by Open Square, Productivity &amp; Utilities. Build. Innovate. Simplify.</p></div>';
    },
    mount: function (root) {
      $$('[data-setting]', root).forEach(function (el) {
        el.addEventListener('change', function () { set(el.dataset.setting, el.dataset.setting === 'weekStart' ? Number(el.value) : el.value); });
      });
      $('#s-name', root).addEventListener('change', function (e) { set('name', e.target.value.trim().slice(0, 40)); });
      $('#durations', root).addEventListener('submit', function (e) {
        e.preventDefault();
        var form = e.target, next = {}, bad = null;
        ['work', 'short', 'long', 'every'].forEach(function (k) {
          var input = form.elements[k], v = Number(input.value);
          if (!Number.isInteger(v) || v < Number(input.min) || v > Number(input.max)) bad = bad || input;
          next[k] = v;
        });
        var error = $('.form-error', form);
        if (bad) { error.textContent = 'Use a whole number from ' + bad.min + ' to ' + bad.max + '.'; error.hidden = false; bad.focus(); return; }
        error.hidden = true;
        set('focus', next);
      });
      $('#import-file', root).addEventListener('change', function (e) {
        var file = e.target.files[0];
        e.target.value = '';
        if (file) importFile(file);
      });
    }
  };

  function importFile(file) {
    var fail = function (message) { ui.modal({ title: 'Import failed', cls: 'modal--small', body: '<p>' + esc(message) + '</p>' }); };
    if (file.size > 5e6) { fail('That file is too large to be a Flow backup.'); return; }
    var reader = new FileReader();
    reader.onerror = function () { fail('The file could not be read.'); };
    reader.onload = function () {
      var result;
      try { result = store.parseImport(String(reader.result)); } catch (err) { fail(err.message); return; }
      var c = result.counts;
      ui.confirm({
        title: 'Replace your data?', confirm: 'Import and replace',
        text: 'The backup has ' + D.plural(c.tasks, 'task') + ', ' + D.plural(c.projects, 'project') + ', ' + D.plural(c.goals, 'goal') + ', ' + D.plural(c.blocks, 'time block') + ' and ' + D.plural(c.sessions, 'focus session') + '. It will replace everything in this browser.',
        onConfirm: function () { store.replace(result.data); ui.toast('Backup imported'); }
      });
    };
    reader.readAsText(file);
  }
  OSF.importFile = importFile;

  A['theme'] = function (el) { set('theme', el.dataset.themeValue); };
  A['toggle-setting'] = function (el) {
    var key = el.dataset.key, next = !store.state.settings[key];
    if (key === 'notifications' && next) {
      if (!('Notification' in window)) { ui.toast('This browser does not support notifications'); return; }
      Promise.resolve(Notification.requestPermission()).then(function (p) {
        if (p === 'granted') set(key, true); else ui.toast('Notifications are blocked in your browser');
      });
      return;
    }
    set(key, next);
  };
  A['export'] = function () {
    /* Embedded previews block downloads, so offer the backup as text there. */
    if (window.self !== window.top) {
      var dlg = ui.modal({
        title: 'Copy your backup', submit: 'Copy backup',
        body: '<p>This preview cannot download files. Copy the text and save it in a .json file.</p>' + field('Backup', '<textarea name="backup" rows="8" readonly>' + esc(store.exportText()) + '</textarea>'),
        onSubmit: function (form) {
          var box = form.elements.backup;
          box.select();
          Promise.resolve(navigator.clipboard && navigator.clipboard.writeText(box.value))
            .then(function () { ui.close(dlg); ui.toast('Backup copied'); })
            .catch(function () { ui.toast('Select the text and copy it'); });
          return false;
        }
      });
      return;
    }
    ui.download('open-square-flow-' + D.today() + '.json', store.exportText());
    ui.toast('Backup ready in your downloads');
  };
  A['import'] = function () { $('#import-file').click(); };
  A['recovery'] = function () { ui.download('open-square-flow-recovery.json', store.recoveryText()); };
  A['clear-all'] = function () {
    ui.confirm({
      title: 'Clear all data?', confirm: 'Erase everything',
      text: 'This permanently removes your tasks, projects, goals, schedule, focus history and preferences from this browser. Export a backup first if you might want them.',
      body: '<label class="checkline"><input type="checkbox" name="sure"> <span>I understand this cannot be undone</span></label>',
      onConfirm: function (form) {
        if (!form.elements.sure.checked) return 'Tick the box to confirm.';
        store.clearAll(); location.hash = '#/overview'; ui.toast('All data cleared'); OSF.onboard();
      }
    });
  };
})();
