/* My Tasks and Projects. */
(function () {
  'use strict';
  var OSF = window.OSF, store = OSF.store, D = OSF.date, icon = OSF.icon, T = OSF.tasks, A = OSF.actions;
  var ui = OSF.ui, esc = ui.esc, $ = ui.$, options = ui.options;

  var TABS = [['all', 'All tasks'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['completed', 'Completed']];
  var f = { tab: 'all', q: '', project: '', priority: '', tag: '', sort: 'due', open: false };

  function inTab(t, tab) {
    var day = D.today();
    if (tab === 'today') return t.done ? D.dayOf(t.completedAt) === day : !!t.due && t.due <= day;
    if (tab === 'upcoming') return !t.done && !!t.due && t.due > day;
    if (tab === 'completed') return t.done;
    return true;
  }
  var sorts = {
    due: T.byUrgency,
    priority: function (a, b) { return T.RANK[b.priority] - T.RANK[a.priority] || T.byUrgency(a, b); },
    created: function (a, b) { return a.createdAt < b.createdAt ? 1 : -1; },
    title: function (a, b) { return a.title.localeCompare(b.title); }
  };
  function filtered() {
    var q = f.q.trim().toLowerCase();
    return store.state.tasks.filter(function (t) {
      return inTab(t, f.tab) &&
        (!f.project || (f.project === 'none' ? !t.projectId : t.projectId === f.project)) &&
        (!f.priority || t.priority === f.priority) &&
        (!f.tag || t.tags.indexOf(f.tag) >= 0) &&
        (!q || (t.title + ' ' + t.desc + ' ' + t.tags.join(' ')).toLowerCase().indexOf(q) >= 0);
    }).sort(function (a, b) {
      if (a.done !== b.done) return a.done - b.done;
      return f.tab === 'completed' && f.sort === 'due' ? (a.completedAt < b.completedAt ? 1 : -1) : sorts[f.sort](a, b);
    });
  }
  function activeFilters() { return (f.project ? 1 : 0) + (f.priority ? 1 : 0) + (f.tag ? 1 : 0); }

  function listHtml() {
    var list = filtered();
    if (list.length) return '<p class="count">' + D.plural(list.length, 'task') + '</p><ul class="tasks tasks--boxed">' + list.map(function (t) { return T.row(t); }).join('') + '</ul>';
    if (!store.state.tasks.length) return ui.empty({ icon: 'tasks', title: 'Create your first task', text: 'Write down one thing you need to do. You can add dates, priority and tags.', action: 'new-task', label: 'New task' });
    if (f.q || activeFilters()) return '<div class="empty"><h3>No matching tasks</h3><p>Try a different search, or clear the filters.</p><button type="button" class="btn btn--ghost" data-action="clear-filters">Clear filters</button></div>';
    var text = { today: ['Nothing due today', 'Tasks due today or overdue appear here.'], upcoming: ['Nothing upcoming', 'Give a task a future due date to see it here.'], completed: ['No completed tasks yet', 'Tick a task off and it moves here.'], all: ['No tasks', ''] }[f.tab];
    return ui.empty({ icon: 'tasks', title: text[0], text: text[1], action: f.tab === 'completed' ? null : 'new-task', label: 'New task' });
  }
  function refreshList() {
    $('#task-list').innerHTML = listHtml();
    var badge = $('#filter-count');
    if (badge) { badge.textContent = activeFilters(); badge.hidden = !activeFilters(); }
  }

  OSF.views.tasks = {
    title: 'My Tasks',
    render: function () {
      var tags = {};
      store.state.tasks.forEach(function (t) { t.tags.forEach(function (x) { tags[x] = true; }); });
      if (f.tag && !tags[f.tag]) f.tag = '';
      if (f.project && f.project !== 'none' && !store.find('projects', f.project)) f.project = '';
      return '<div class="tabs" role="group" aria-label="Task views">' + TABS.map(function (tab) {
        var n = store.state.tasks.filter(function (t) { return inTab(t, tab[0]) && (tab[0] === 'completed' || !t.done); }).length;
        return '<button type="button" id="tab-' + tab[0] + '" data-action="task-tab" data-tab="' + tab[0] + '" aria-pressed="' + (f.tab === tab[0]) + '">' + tab[1] + '<span>' + n + '</span></button>';
      }).join('') + '</div>' +
        '<div class="toolbar"><label class="searchbox">' + icon('search') + '<span class="sr">Search tasks</span><input id="task-q" type="search" placeholder="Search tasks" value="' + esc(f.q) + '" autocomplete="off"></label>' +
        '<button type="button" id="filter-toggle" class="btn btn--ghost" data-action="toggle-filters" aria-expanded="' + f.open + '" aria-controls="filters">' + icon('down') + 'Filter and sort<b id="filter-count"' + (activeFilters() ? '' : ' hidden') + '>' + activeFilters() + '</b></button></div>' +
        '<div class="filters" id="filters"' + (f.open ? '' : ' hidden') + '>' +
        ui.field('Project', '<select id="f-project" data-filter="project">' + options([['', 'Any project'], ['none', 'No project']].concat(store.state.projects.map(function (p) { return [p.id, p.name]; })), f.project) + '</select>') +
        ui.field('Priority', '<select id="f-priority" data-filter="priority">' + options([['', 'Any priority']].concat(store.PRIORITIES.slice().reverse().map(function (p) { return [p, T.PRIORITY[p]]; })), f.priority) + '</select>') +
        ui.field('Tag', '<select id="f-tag" data-filter="tag">' + options([['', 'Any tag']].concat(Object.keys(tags).sort().map(function (x) { return [x, x]; })), f.tag) + '</select>') +
        ui.field('Sort by', '<select id="f-sort" data-filter="sort">' + options([['due', 'Due date'], ['priority', 'Priority'], ['created', 'Newest'], ['title', 'Title']], f.sort) + '</select>') +
        '</div><div id="task-list">' + listHtml() + '</div>';
    },
    mount: function (root) {
      $('#task-q', root).addEventListener('input', function (e) { f.q = e.target.value; refreshList(); });
      ui.$$('[data-filter]', root).forEach(function (el) {
        el.addEventListener('change', function () { f[el.dataset.filter] = el.value; refreshList(); });
      });
    }
  };
  A['task-tab'] = function (el) { f.tab = el.dataset.tab; OSF.render(); };
  A['toggle-filters'] = function (el) { f.open = !f.open; el.setAttribute('aria-expanded', f.open); $('#filters').hidden = !f.open; };
  A['clear-filters'] = function () { f.q = f.project = f.priority = f.tag = ''; OSF.render(); };
  OSF.showTasks = function (tab) { f.tab = tab; f.q = f.project = f.priority = f.tag = ''; };

  /* ---------- Projects ---------- */
  var showArchived = false;

  function card(p) {
    var st = OSF.stats.project(p.id);
    var late = p.deadline && p.deadline < D.today() && st.pct < 100;
    return '<a class="project" href="#/projects/' + p.id + '" style="--accent:' + p.color + '">' +
      '<h3>' + esc(p.name) + '</h3><p>' + esc(p.desc || 'No description') + '</p>' +
      '<div class="project__num"><strong>' + st.pct + '<small>%</small></strong><span>' + st.done + ' of ' + D.plural(st.total, 'task') + ' done</span></div>' +
      ui.bar(st.pct, p.color, p.name + ' progress') +
      '<span class="project__date' + (late ? ' is-late' : '') + '">' + (p.deadline ? (late ? 'Overdue since ' : 'Due ') + esc(D.fmt(p.deadline)) : 'No deadline') + '</span></a>';
  }

  function detail(p) {
    var st = OSF.stats.project(p.id);
    var tasks = store.state.tasks.filter(function (t) { return t.projectId === p.id; })
      .sort(function (a, b) { return a.done - b.done || T.byUrgency(a, b); });
    return '<a class="back" href="#/projects">' + icon('left') + 'All projects</a>' +
      '<header class="project-head" style="--accent:' + p.color + '"><div><h2>' + esc(p.name) + (p.archived ? ' <span class="badge">Archived</span>' : '') + '</h2>' +
      (p.desc ? '<p>' + esc(p.desc) + '</p>' : '') +
      '<p class="project-head__dates">' + (p.start ? 'Started ' + esc(D.fmt(p.start, true)) + '. ' : '') + (p.deadline ? 'Deadline ' + esc(D.fmt(p.deadline, true)) + '.' : 'No deadline.') + '</p></div>' +
      '<div class="actions"><button type="button" class="btn btn--ghost" id="p-edit" data-action="edit-project" data-pid="' + p.id + '">' + icon('edit') + 'Edit</button>' +
      '<button type="button" class="btn btn--ghost" id="p-arch" data-action="archive-project" data-pid="' + p.id + '">' + icon(p.archived ? 'restore' : 'archive') + (p.archived ? 'Restore' : 'Archive') + '</button>' +
      '<button type="button" class="btn btn--text-danger" id="p-del" data-action="delete-project" data-pid="' + p.id + '">' + icon('trash') + 'Delete</button></div></header>' +
      '<div class="progress-line"><strong>' + st.pct + '%</strong>' + ui.bar(st.pct, p.color, 'Project progress') + '<span>' + st.done + ' of ' + st.total + ' done</span></div>' +
      '<div class="section-head"><h3>Tasks</h3><button type="button" class="btn btn--primary" data-action="new-task" data-project="' + p.id + '">' + icon('plus') + 'Add task</button></div>' +
      (tasks.length ? '<ul class="tasks tasks--boxed">' + tasks.map(function (t) { return T.row(t, { hideProject: true }); }).join('') + '</ul>'
        : ui.empty({ icon: 'tasks', title: 'No tasks in this project', text: 'Add the first step. Progress updates as you finish tasks.' }));
  }

  OSF.views.projects = {
    title: 'Projects',
    render: function (param) {
      if (param) {
        var p = store.find('projects', param);
        if (p) return detail(p);
      }
      var active = store.state.projects.filter(function (p) { return !p.archived; });
      var archived = store.state.projects.filter(function (p) { return p.archived; });
      return '<div class="section-head"><p>' + D.plural(active.length, 'active project') + '</p><button type="button" class="btn btn--primary" data-action="new-project">' + icon('plus') + 'New project</button></div>' +
        (active.length ? '<div class="projects">' + active.map(card).join('') + '</div>'
          : ui.empty({ icon: 'projects', title: 'Start your first project', text: 'A project keeps related tasks together and shows how far you have come.', action: 'new-project', label: 'New project' })) +
        (archived.length ? '<button type="button" class="disclosure" id="arch-toggle" data-action="toggle-archived" aria-expanded="' + showArchived + '">' + icon(showArchived ? 'up' : 'down') + 'Archived (' + archived.length + ')</button>' +
          (showArchived ? '<div class="projects projects--archived">' + archived.map(card).join('') + '</div>' : '') : '');
    }
  };
  A['edit-project'] = function (el) { OSF.forms.project(el.dataset.pid); };
  A['delete-project'] = function (el) { OSF.forms.deleteProject(el.dataset.pid); };
  A['toggle-archived'] = function () { showArchived = !showArchived; OSF.render(); };
  A['archive-project'] = function (el) {
    var p = store.find('projects', el.dataset.pid);
    var next = !p.archived;
    store.put('projects', { id: p.id, archived: next });
    ui.toast(next ? 'Project archived' : 'Project restored', { label: 'Undo', run: function () { store.put('projects', { id: p.id, archived: !next }); } });
  };
})();
