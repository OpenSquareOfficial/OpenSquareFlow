/* Overview: today at a glance. */
(function () {
  'use strict';
  var OSF = window.OSF, store = OSF.store, D = OSF.date, icon = OSF.icon, T = OSF.tasks;
  var ui = OSF.ui, esc = ui.esc;

  function todayTasks() {
    var day = D.today();
    return store.state.tasks.filter(function (t) {
      return t.done ? t.due === day || D.dayOf(t.completedAt) === day : !!t.due && t.due <= day;
    });
  }
  function projectStats(id) {
    var list = store.state.tasks.filter(function (t) { return t.projectId === id; });
    var done = list.filter(function (t) { return t.done; }).length;
    return { total: list.length, done: done, pct: list.length ? Math.round(done / list.length * 100) : 0 };
  }
  function goalPct(g) {
    if (g.done) return 100;
    if (!g.milestones.length) return g.progress;
    return Math.round(g.milestones.filter(function (m) { return m.done; }).length / g.milestones.length * 100);
  }
  OSF.stats = { today: todayTasks, project: projectStats, goalPct: goalPct };

  /* The day rail: today's time blocks on one horizontal line, with the current time. */
  function rail() {
    var blocks = store.state.blocks.filter(function (b) { return b.date === D.today(); })
      .sort(function (a, b) { return a.start < b.start ? -1 : 1; });
    var now = D.nowMins();
    var from = 7 * 60, to = 22 * 60;
    blocks.forEach(function (b) { from = Math.min(from, D.mins(b.start)); to = Math.max(to, D.mins(b.end)); });
    from = Math.floor(Math.min(from, now) / 60) * 60;
    to = Math.ceil(Math.max(to, now + 1) / 60) * 60;
    var span = to - from;
    var pos = function (m) { return ((m - from) / span * 100).toFixed(3) + '%'; };
    var ticks = '';
    var step = span > 900 ? 240 : 180;
    for (var m = from; m < to; m += step) ticks += '<span style="left:' + pos(m) + '">' + esc(D.time(D.hm(m % 1440))) + '</span>';
    var current = blocks.filter(function (b) { return D.mins(b.start) <= now && D.mins(b.end) > now; })[0];
    var next = blocks.filter(function (b) { return D.mins(b.start) > now; })[0];
    var line = current ? 'Now: ' + current.title + ', until ' + D.time(current.end)
      : next ? 'Next: ' + next.title + ' at ' + D.time(next.start)
      : blocks.length ? 'Nothing else is scheduled today.' : 'No time blocked yet. Give your most important task a slot.';
    return '<section class="rail" aria-label="Today’s schedule">' +
      '<div class="rail__head"><p>' + esc(line) + '</p><button type="button" class="btn btn--quiet" data-action="new-block">' + icon('plus') + 'Block time</button></div>' +
      '<div class="rail__track">' +
      blocks.map(function (b) {
        var cls = b.done || D.mins(b.end) <= now ? ' is-past' : (b === current ? ' is-now' : '');
        return '<a href="#/planner" class="rail__block' + cls + '" style="left:' + pos(D.mins(b.start)) + ';width:' + ((D.mins(b.end) - D.mins(b.start)) / span * 100).toFixed(3) + '%" title="' + esc(b.title + ', ' + D.time(b.start) + ' to ' + D.time(b.end)) + '"><span>' + esc(b.title) + '</span></a>';
      }).join('') +
      '<i class="rail__now" style="left:' + pos(now) + '" aria-hidden="true"></i></div>' +
      '<div class="rail__ticks" aria-hidden="true">' + ticks + '</div>' +
      (blocks.length ? '<ul class="rail__list">' + blocks.map(function (b) {
        return '<li class="' + (b.done || D.mins(b.end) <= now ? 'is-past' : '') + '"><span>' + esc(D.time(b.start)) + '</span>' + esc(b.title) + '</li>';
      }).join('') + '</ul>' : '') + '</section>';
  }

  function deadlines() {
    var limit = D.addDays(D.today(), 14), items = [];
    store.state.tasks.forEach(function (t) { if (!t.done && t.due && t.due > D.today() && t.due <= limit) items.push({ d: t.due, name: t.title, kind: 'Task', href: '#/tasks' }); });
    store.state.projects.forEach(function (p) { if (!p.archived && p.deadline && p.deadline <= limit && !(projectStats(p.id).pct === 100)) items.push({ d: p.deadline, name: p.name, kind: 'Project', href: '#/projects/' + p.id }); });
    store.state.goals.forEach(function (g) { if (!g.done && g.target && g.target <= limit) items.push({ d: g.target, name: g.title, kind: 'Goal', href: '#/goals' }); });
    return items.sort(function (a, b) { return a.d < b.d ? -1 : 1; }).slice(0, 6);
  }

  function panel(title, body, link) {
    return '<section class="panel"><header class="panel__head"><h2>' + title + '</h2>' + (link || '') + '</header>' + body + '</section>';
  }

  OSF.views.overview = {
    title: 'Overview',
    render: function () {
      var s = store.state, hour = new Date().getHours();
      var greet = hour < 5 ? 'Working late' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
      var list = todayTasks();
      var done = list.filter(function (t) { return t.done; }).length;
      var pending = list.length - done;
      var focus = s.sessions.filter(function (x) { return D.dayOf(x.start) === D.today(); }).reduce(function (a, x) { return a + x.seconds; }, 0);
      var summary = !list.length ? 'Nothing is due today.'
        : !pending ? 'Everything for today is done. ' + D.plural(done, 'task') + ' finished.'
        : D.plural(pending, 'task') + ' left today, ' + done + ' done.';
      var d = new Date();

      var priorities = list.slice().sort(function (a, b) {
        return a.done - b.done || T.RANK[b.priority] - T.RANK[a.priority] || T.byUrgency(a, b);
      }).slice(0, 7);
      var priorityBody = priorities.length
        ? '<ul class="tasks">' + priorities.map(function (t) { return T.row(t, { compact: true, key: 'o' }); }).join('') + '</ul>' +
          (list.length > 7 ? '<a class="more" href="#/tasks">See all ' + list.length + ' tasks for today</a>' : '')
        : ui.empty({ icon: 'tasks', title: s.tasks.length ? 'A clear day' : 'Create your first task', text: s.tasks.length ? 'No tasks are due. Add one for today, or enjoy the space.' : 'Tasks due today show up here, ready to tick off.', action: 'new-task-today', label: 'Add a task for today' });

      var ups = deadlines();
      var upBody = ups.length ? '<ul class="lines">' + ups.map(function (x) {
        return '<li><a href="' + x.href + '"><span>' + esc(x.name) + '<small>' + x.kind + '</small></span><em class="' + (x.d < D.today() ? 'is-late' : '') + '">' + esc(D.rel(x.d)) + '</em></a></li>';
      }).join('') + '</ul>' : ui.empty({ compact: true, text: 'No deadlines in the next 14 days.' });

      var projects = s.projects.filter(function (p) { return !p.archived; });
      var projBody = projects.length ? '<ul class="lines">' + projects.slice(0, 4).map(function (p) {
        var st = projectStats(p.id);
        return '<li><a class="lines__bar" href="#/projects/' + p.id + '"><span><i class="swatch" style="background:' + p.color + '"></i>' + esc(p.name) + '</span><em>' + st.done + ' of ' + st.total + '</em>' + ui.bar(st.pct, p.color, p.name + ' progress') + '</a></li>';
      }).join('') + '</ul>' : ui.empty({ compact: true, text: 'Group related tasks into a project.', action: 'new-project', label: 'Start a project' });

      var goals = s.goals.filter(function (g) { return !g.done; });
      var goalBody = goals.length ? '<ul class="lines">' + goals.slice(0, 4).map(function (g) {
        return '<li><a class="lines__bar" href="#/goals"><span>' + esc(g.title) + '</span><em>' + goalPct(g) + '%</em>' + ui.bar(goalPct(g), '', g.title + ' progress') + '</a></li>';
      }).join('') + '</ul>' : ui.empty({ compact: true, text: s.goals.length ? 'All goals are complete.' : 'Turn an ambition into steps.', action: 'new-goal', label: 'Set a goal' });

      var actBody = s.activity.length ? '<ol class="activity">' + s.activity.slice(0, 6).map(function (a) {
        return '<li><span>' + esc(a.text) + '</span><time datetime="' + a.at + '">' + esc(D.ago(a.at)) + '</time></li>';
      }).join('') + '</ol>' : ui.empty({ compact: true, text: 'What you add and finish will be listed here.' });

      return '<div class="hello"><div><p class="hello__date">' + D.DAYS[d.getDay()] + ', ' + esc(D.fmt(D.today(), true)) + '</p>' +
        '<h2>' + greet + (s.settings.name ? ', ' + esc(s.settings.name) : '') + '.</h2><p class="hello__sum">' + summary + '</p></div>' +
        '<div class="actions"><button type="button" class="btn btn--primary" data-action="new-task">' + icon('plus') + 'New task</button>' +
        '<a class="btn btn--ghost" href="#/focus">' + icon('focus') + 'Start focus</a></div></div>' +

        '<dl class="figures">' +
        [['Tasks today', list.length], ['Completed', done], ['Pending', pending], ['Active projects', projects.length], ['Focus today', D.dur(focus)]]
          .map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + f[1] + '</dd></div>'; }).join('') + '</dl>' +

        rail() +

        '<div class="columns"><div class="columns__main">' +
        panel('Today’s priorities', (list.length ? '<div class="squares" role="img" aria-label="' + done + ' of ' + list.length + ' tasks done">' + list.slice().sort(function (a, b) { return b.done - a.done; }).map(function (t) { return '<i class="' + (t.done ? 'on' : '') + '"></i>'; }).join('') + '</div>' : '') + priorityBody, '<a href="#/tasks">All tasks</a>') +
        panel('Recent activity', actBody) +
        '</div><div class="columns__side">' +
        panel('Upcoming deadlines', upBody) +
        panel('Projects', projBody, '<a href="#/projects">View all</a>') +
        panel('Goals', goalBody, '<a href="#/goals">View all</a>') +
        '</div></div>';
    }
  };
  OSF.actions['new-task-today'] = function () { OSF.forms.task(null, { due: D.today() }); };
})();
