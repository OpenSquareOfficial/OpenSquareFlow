/* Shell: routing, navigation, search, theme, onboarding. */
(function () {
  'use strict';
  var OSF = window.OSF, store = OSF.store, D = OSF.date, icon = OSF.icon, A = OSF.actions;
  var ui = OSF.ui, esc = ui.esc, $ = ui.$, $$ = ui.$$;

  var NAV = [['overview', 'Overview'], ['tasks', 'My Tasks'], ['projects', 'Projects'], ['planner', 'Planner'], ['goals', 'Goals'], ['focus', 'Focus'], ['analytics', 'Analytics'], ['settings', 'Settings']];
  var route = { name: 'overview', param: null };
  var MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M19 4H4v24h24V13" fill="none" stroke="currentColor" stroke-width="4"/><rect x="21" y="2" width="9" height="9" fill="#E53935"/></svg>';

  /* ---------- Shell ---------- */
  function navLinks() {
    return NAV.map(function (n) {
      return '<a href="#/' + n[0] + '" data-nav="' + n[0] + '" title="' + n[1] + '">' + icon(n[0]) + '<span>' + n[1] + '</span></a>';
    }).join('');
  }
  function chip() {
    return '<a href="#/focus" class="timer-chip" data-timer-chip hidden aria-label="Open running timer">' + icon('focus') + '<span data-timer-text></span></a>';
  }
  function shell() {
    var brand = '<a href="#/overview" class="brand">' + MARK + '<span>Open Square <b>Flow</b></span></a>';
    document.body.insertAdjacentHTML('afterbegin',
      '<a class="skip" href="#main" data-action="skip">Skip to content</a>' +
      '<aside class="sidebar">' + brand + '<nav aria-label="Main">' + navLinks() + '</nav>' +
      '<div class="sidebar__foot"><p>Plan. Focus. Achieve.</p><button type="button" id="collapse" data-action="collapse"></button></div></aside>' +
      '<div class="shell"><header class="topbar"><a href="#/overview" class="topbar__mark" aria-label="Open Square Flow home">' + MARK + '</a><h1 id="page-title"></h1>' + chip() +
      '<button type="button" class="searchtrigger" id="search-btn" data-action="search" aria-label="Search">' + icon('search') + '<span>Search</span><kbd>/</kbd></button>' +
      '<button type="button" class="btn btn--primary topbar__add" id="quick-add" data-action="new-task">' + icon('plus') + 'Add task</button>' +
      '<a href="#/settings" class="avatar" id="avatar" aria-label="Preferences and settings"></a></header>' +
      '<div id="banner" class="banner" role="alert" hidden></div><main id="main" tabindex="-1"></main></div>' +
      '<nav class="bottomnav" aria-label="Quick">' +
      '<a href="#/overview" data-nav="overview">' + icon('overview') + '<span>Overview</span></a>' +
      '<a href="#/tasks" data-nav="tasks">' + icon('tasks') + '<span>Tasks</span></a>' +
      '<button type="button" class="bottomnav__add" id="fab" data-action="new-task" aria-label="Add task">' + icon('plus') + '</button>' +
      '<a href="#/planner" data-nav="planner">' + icon('planner') + '<span>Planner</span></a>' +
      '<button type="button" id="more" data-action="more">' + icon('menu') + '<span>More</span></button></nav>' +
      '<div id="toasts" role="status" aria-live="polite"></div>');
  }

  function applySettings() {
    var s = store.state.settings;
    var dark = s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('meta[name=theme-color]').content = dark ? '#0B0B0B' : '#FFFFFF';
    document.body.classList.toggle('is-collapsed', s.sidebarCollapsed);
    var c = $('#collapse');
    c.innerHTML = icon(s.sidebarCollapsed ? 'expand' : 'collapse') + '<span>Collapse</span>';
    c.setAttribute('aria-label', s.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar');
    c.setAttribute('aria-expanded', !s.sidebarCollapsed);
    $('#avatar').innerHTML = s.name ? esc(Array.from(s.name)[0].toUpperCase()) : icon('settings');
  }

  /* ---------- Rendering and routing ---------- */
  var lastKey = '';
  function render() {
    applySettings();
    var view = OSF.views[route.name], main = $('#main');
    var key = route.name + '/' + (route.param || '');
    var same = key === lastKey;
    var focused = same && main.contains(document.activeElement) ? document.activeElement.id : '';
    var kept = same && view.keep ? view.keep(main) : null;
    var page = document.createElement('div');
    page.className = 'page page--' + route.name + (same ? '' : ' page--enter');
    page.innerHTML = view.render(route.param);
    main.replaceChildren(page);
    lastKey = key;
    if (view.mount) view.mount(page, kept);
    if (focused) { var el = document.getElementById(focused); if (el) el.focus({ preventScroll: true }); }
    $('#page-title').textContent = view.title;
    OSF.pageTitle = view.title;
    $$('[data-nav]').forEach(function (a) {
      if (a.dataset.nav === route.name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $('#more').classList.toggle('is-current', ['overview', 'tasks', 'planner'].indexOf(route.name) < 0);
    var banner = $('#banner');
    banner.hidden = !store.notice;
    banner.textContent = store.notice || '';
    OSF.timer.paint();
  }
  OSF.render = render;

  function readRoute() {
    if (location.hash === '#main') return;
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    var name = OSF.views[parts[0]] ? parts[0] : 'overview';
    if (name !== route.name && OSF.views[route.name].leave) OSF.views[route.name].leave();
    var changed = name !== route.name || (parts[1] || null) !== route.param;
    route = { name: name, param: parts[1] || null };
    $$('dialog[open]').forEach(function (d) { if (!d.classList.contains('onboard')) ui.close(d); });
    render();
    if (changed) { window.scrollTo(0, 0); $('#main').focus({ preventScroll: true }); }
  }

  /* ---------- Search ---------- */
  function search() {
    if ($('dialog[open]')) return;
    var active = 0, results = [];
    var dlg = ui.modal({
      title: 'Search', cls: 'modal--search',
      body: '<div class="searchbox">' + icon('search') + '<input id="global-q" type="search" role="combobox" aria-expanded="true" aria-controls="results" aria-autocomplete="list" aria-label="Search tasks, projects and goals" placeholder="Search tasks, projects and goals" autocomplete="off" autofocus></div><div id="results" role="listbox" aria-label="Results"></div><p class="keys">Arrow keys to move, Enter to open, Esc to close</p>',
      onSubmit: function () { pick(active); return false; }
    });
    var input = $('#global-q', dlg), box = $('#results', dlg);

    function find(q) {
      q = q.trim().toLowerCase();
      if (!q) return [];
      var hit = function (a, b) { return (a + ' ' + b).toLowerCase().indexOf(q) >= 0; };
      var s = store.state, out = [];
      s.tasks.filter(function (t) { return hit(t.title, t.desc + ' ' + t.tags.join(' ')); }).slice(0, 8).forEach(function (t) { out.push({ kind: 'Tasks', icon: 'tasks', name: t.title, note: t.done ? 'Completed' : t.due ? D.rel(t.due) : '', run: function () { OSF.forms.task(t.id); } }); });
      s.projects.filter(function (p) { return hit(p.name, p.desc); }).slice(0, 5).forEach(function (p) { out.push({ kind: 'Projects', icon: 'projects', name: p.name, note: p.archived ? 'Archived' : '', run: function () { location.hash = '#/projects/' + p.id; } }); });
      s.goals.filter(function (g) { return hit(g.title, g.desc + ' ' + g.milestones.map(function (m) { return m.title; }).join(' ')); }).slice(0, 5).forEach(function (g) { out.push({ kind: 'Goals', icon: 'goals', name: g.title, note: OSF.stats.goalPct(g) + '%', run: function () { OSF.forms.goal(g.id); } }); });
      return out;
    }
    function mark() {
      $$('[role=option]', box).forEach(function (el, i) { el.setAttribute('aria-selected', i === active); if (i === active) el.scrollIntoView({ block: 'nearest' }); });
      input.setAttribute('aria-activedescendant', results.length ? 'res-' + active : '');
    }
    function draw() {
      results = find(input.value); active = 0;
      var last = '';
      box.innerHTML = results.map(function (r, i) {
        var head = r.kind !== last ? '<h3 role="presentation">' + r.kind + '</h3>' : '';
        last = r.kind;
        return head + '<div role="option" id="res-' + i + '" data-i="' + i + '">' + icon(r.icon) + '<span>' + esc(r.name) + '</span><em>' + esc(r.note) + '</em></div>';
      }).join('') || '<p class="noresult">' + (input.value.trim() ? 'No matches. Try another word.' : 'Type to search your workspace.') + '</p>';
      mark();
    }
    function pick(i) {
      var r = results[i];
      if (!r) return;
      ui.close(dlg);
      setTimeout(r.run, 0);
    }
    input.addEventListener('input', draw);
    input.addEventListener('keydown', function (e) {
      if (!results.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      mark();
    });
    box.addEventListener('click', function (e) { var o = e.target.closest('[data-i]'); if (o) pick(Number(o.dataset.i)); });
    draw();
  }

  /* ---------- Onboarding ---------- */
  function onboard() {
    if ($('dialog.onboard')) return;
    var step = 0, name = store.state.settings.name;
    var dlg = document.createElement('dialog');
    dlg.className = 'modal onboard';
    dlg.setAttribute('aria-labelledby', 'ob-title');
    document.body.appendChild(dlg);
    var steps = [
      function () { return '<div class="onboard__art">' + MARK + '</div><h2 id="ob-title">Welcome to Open Square Flow</h2><p>Plan. Focus. Achieve. A calm place for your tasks, days and goals. Your data stays in this browser.</p>'; },
      function () { return '<h2 id="ob-title">What should we call you?</h2><p>Optional. It only appears in your greeting.</p><label class="field"><span>Display name</span><input id="ob-name" maxlength="40" autocomplete="nickname" value="' + esc(name) + '" placeholder="Your name"></label>'; },
      function () {
        return '<h2 id="ob-title">Your workspace, in short</h2><ul class="features">' +
          [['tasks', 'Tasks and projects', 'Capture what needs doing and watch progress add up.'], ['planner', 'Planner', 'Give important work a place in your day.'], ['focus', 'Focus', 'Work in timed sessions with breaks.'], ['goals', 'Goals and analytics', 'Break ambitions into milestones and see real progress.']]
            .map(function (x) { return '<li>' + icon(x[0]) + '<div><strong>' + x[1] + '</strong><span>' + x[2] + '</span></div></li>'; }).join('') + '</ul>';
      }
    ];
    function finish() {
      store.update(function (s) { s.settings.onboarded = true; s.settings.name = name.trim(); });
      ui.close(dlg);
    }
    function draw() {
      dlg.innerHTML = '<form novalidate>' + steps[step]() +
        '<footer><span class="dots" aria-label="Step ' + (step + 1) + ' of 3">' + [0, 1, 2].map(function (i) { return '<i class="' + (i <= step ? 'on' : '') + '"></i>'; }).join('') + '</span>' +
        (step < 2 ? '<button type="button" class="btn btn--ghost" data-skip>Skip</button>' : '<button type="button" class="btn btn--ghost" data-back>Back</button>') +
        '<button type="submit" class="btn btn--primary">' + (step < 2 ? 'Continue' : 'Enter workspace') + '</button></footer></form>';
      var input = $('#ob-name', dlg);
      if (input) { input.addEventListener('input', function () { name = input.value; }); input.focus(); }
      else $('[type=submit]', dlg).focus();
      $('form', dlg).addEventListener('submit', function (e) { e.preventDefault(); if (step < 2) { step++; draw(); } else finish(); });
      var skip = $('[data-skip]', dlg), back = $('[data-back]', dlg);
      if (skip) skip.addEventListener('click', finish);
      if (back) back.addEventListener('click', function () { step--; draw(); });
    }
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); finish(); });
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.showModal();
    draw();
  }
  OSF.onboard = onboard;

  /* ---------- Global events ---------- */
  A['search'] = search;
  A['skip'] = function (el, e) { e.preventDefault(); $('#main').focus(); };
  A['collapse'] = function () { store.update(function (s) { s.settings.sidebarCollapsed = !s.settings.sidebarCollapsed; }); };
  A['more'] = function () {
    ui.modal({ title: 'Menu', cls: 'modal--drawer', body: '<nav aria-label="All pages">' + navLinks() + '</nav><p class="drawer__tag">Plan. Focus. Achieve.</p>' });
    $$('.modal--drawer [data-nav="' + route.name + '"]').forEach(function (a) {
      a.setAttribute('aria-current', 'page');
      a.addEventListener('click', function () { ui.close(a.closest('dialog')); });
    });
  };

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (el && A[el.dataset.action]) A[el.dataset.action](el, e);
  });
  document.addEventListener('keydown', function (e) {
    if (e.defaultPrevented) return;
    var typing = e.target.closest('input, textarea, select, [contenteditable]');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); search(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]')) return;
    if (e.key === '/') { e.preventDefault(); search(); }
    if (e.key === 'n') { e.preventDefault(); OSF.forms.task(); }
  });

  OSF.onSaveError = function () { ui.toast('Could not save. Browser storage is full or blocked.'); };

  shell();
  store.subscribe(render);
  window.addEventListener('hashchange', readRoute);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applySettings);
  readRoute();
  OSF.timer.init();
  if (!store.state.settings.onboarded) onboard();

  /* Keep the clock-based parts current (date change, "now" line, greeting). */
  var seen = D.today() + D.nowMins();
  setInterval(function () {
    var stamp = D.today() + D.nowMins();
    if (stamp === seen || document.hidden || $('dialog[open]')) return;
    var active = document.activeElement;
    if (active && active.matches('input, textarea, select')) return;
    seen = stamp;
    if (route.name === 'overview' || route.name === 'planner') render();
  }, 5000);

  var loader = $('#loader');
  if (loader) loader.remove();
})();
