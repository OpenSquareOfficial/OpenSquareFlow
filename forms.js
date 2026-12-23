/* Create / edit / delete dialogs, plus the task row used across screens. */
(function () {
  'use strict';
  var OSF = window.OSF, store = OSF.store, D = OSF.date, icon = OSF.icon, A = OSF.actions;
  var ui = OSF.ui, esc = ui.esc, $ = ui.$, field = ui.field, options = ui.options;

  var PRIORITY = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' };
  var RANK = { urgent: 3, high: 2, medium: 1, low: 0 };

  function projectChoices(current) {
    return [['', 'No project']].concat(store.state.projects.filter(function (p) { return !p.archived || p.id === current; })
      .map(function (p) { return [p.id, p.name]; }));
  }
  function openTaskChoices(current) {
    return [['', 'No task']].concat(store.state.tasks.filter(function (t) { return !t.done || t.id === current; })
      .sort(byUrgency).map(function (t) { return [t.id, t.title]; }));
  }
  /* Overdue and soonest first, then by priority. */
  function byUrgency(a, b) {
    var da = a.due || '9999', db = b.due || '9999';
    return da !== db ? (da < db ? -1 : 1) : RANK[b.priority] - RANK[a.priority] || (a.createdAt < b.createdAt ? -1 : 1);
  }

  function taskRow(t, opts) {
    opts = opts || {};
    var p = t.projectId && store.find('projects', t.projectId);
    var late = !t.done && t.due && t.due < D.today();
    var meta = [];
    if (t.due) meta.push('<span class="' + (late ? 'is-late' : '') + '">' + icon('calendar') + (late ? 'Overdue, ' : '') + esc(D.rel(t.due)) + '</span>');
    if (p && !opts.hideProject) meta.push('<span><i class="swatch" style="background:' + p.color + '"></i>' + esc(p.name) + '</span>');
    if (!opts.compact) t.tags.forEach(function (tag) { meta.push('<span class="tag">' + esc(tag) + '</span>'); });
    return '<li class="task' + (t.done ? ' is-done' : '') + '" data-id="' + t.id + '">' +
      '<button type="button" class="check" id="chk-' + (opts.key || '') + t.id + '" data-action="toggle-task" role="checkbox" aria-checked="' + t.done + '" aria-label="Complete ' + esc(t.title) + '"><span>' + icon('check') + '</span></button>' +
      '<button type="button" class="task__main" id="tsk-' + (opts.key || '') + t.id + '" data-action="edit-task"><span class="task__title">' + esc(t.title) + '</span>' +
      (meta.length ? '<span class="task__meta">' + meta.join('') + '</span>' : '') + '</button>' +
      '<span class="prio prio--' + t.priority + '">' + PRIORITY[t.priority] + '</span>' +
      (opts.compact ? '' : '<button type="button" class="iconbtn task__del" data-action="delete-task" aria-label="Delete ' + esc(t.title) + '">' + icon('trash') + '</button>') +
      '</li>';
  }

  function deleteTask(id, after) {
    var t = store.find('tasks', id);
    if (!t) return;
    ui.confirm({
      title: 'Delete task?', text: '“' + t.title + '” will be removed. This cannot be undone.', confirm: 'Delete task',
      onConfirm: function () { store.remove('tasks', id); ui.toast('Task deleted'); if (after) after(); }
    });
  }

  function editTask(id, preset) {
    var t = id ? store.find('tasks', id) : null;
    if (id && !t) return;
    var v = t || Object.assign({ title: '', desc: '', due: null, priority: 'medium', projectId: null, tags: [] }, preset || {});
    var dlg = ui.modal({
      title: t ? 'Edit task' : 'New task', cls: 'modal--side', submit: t ? 'Save changes' : 'Add task',
      body:
        field('Title', '<input name="title" maxlength="200" required autofocus autocomplete="off" value="' + esc(v.title) + '" placeholder="What needs doing?">') +
        field('Description', '<textarea name="desc" rows="4" maxlength="4000" placeholder="Notes, links, next steps">' + esc(v.desc) + '</textarea>') +
        '<div class="grid2">' +
        field('Due date', '<input type="date" name="due" value="' + (v.due || '') + '">') +
        field('Priority', '<select name="priority">' + options(store.PRIORITIES.map(function (p) { return [p, PRIORITY[p]]; }), v.priority) + '</select>') +
        '</div>' +
        field('Project', '<select name="projectId">' + options(projectChoices(v.projectId), v.projectId) + '</select>') +
        field('Tags', '<input name="tags" maxlength="320" autocomplete="off" value="' + esc(v.tags.join(', ')) + '" placeholder="study, errand">', 'Separate tags with commas.'),
      extra: t ? '<button type="button" class="btn btn--text-danger" data-delete>' + icon('trash') + 'Delete</button>' : '',
      onSubmit: function (form) {
        var f = form.elements;
        if (!f.title.value.trim()) { f.title.focus(); return 'Give the task a title.'; }
        var data = {
          title: f.title.value, desc: f.desc.value, due: f.due.value || null, priority: f.priority.value,
          projectId: f.projectId.value || null, tags: f.tags.value.split(',')
        };
        if (t) data.id = t.id;
        store.put('tasks', data);
        ui.toast(t ? 'Task saved' : 'Task added');
      }
    });
    var del = $('[data-delete]', dlg);
    if (del) del.addEventListener('click', function () { deleteTask(t.id, function () { ui.close(dlg); }); });
  }

  function editProject(id) {
    var p = id ? store.find('projects', id) : null;
    var v = p || { name: '', desc: '', color: store.COLORS[0], start: D.today(), deadline: null };
    ui.modal({
      title: p ? 'Edit project' : 'New project', cls: 'modal--side', submit: p ? 'Save changes' : 'Create project',
      body:
        field('Name', '<input name="name" maxlength="80" required autofocus autocomplete="off" value="' + esc(v.name) + '" placeholder="Name your project">') +
        field('Description', '<textarea name="desc" rows="3" maxlength="2000" placeholder="What is this project for?">' + esc(v.desc) + '</textarea>') +
        '<fieldset class="field"><legend>Accent colour</legend><div class="colors">' + store.COLORS.map(function (c, i) {
          return '<label><input type="radio" name="color" value="' + c + '"' + (c === v.color ? ' checked' : '') + '><span style="background:' + c + '"></span><b class="sr">' + ['Red', 'Orange', 'Gold', 'Green', 'Teal', 'Blue', 'Violet', 'Grey'][i] + '</b></label>';
        }).join('') + '</div></fieldset>' +
        '<div class="grid2">' + field('Start date', '<input type="date" name="start" value="' + (v.start || '') + '">') +
        field('Deadline (optional)', '<input type="date" name="deadline" value="' + (v.deadline || '') + '">') + '</div>',
      onSubmit: function (form) {
        var f = form.elements;
        if (!f.name.value.trim()) { f.name.focus(); return 'Give the project a name.'; }
        if (f.start.value && f.deadline.value && f.deadline.value < f.start.value) return 'The deadline is before the start date.';
        var data = { name: f.name.value, desc: f.desc.value, color: f.color.value, start: f.start.value || null, deadline: f.deadline.value || null };
        if (p) data.id = p.id;
        var saved = store.put('projects', data);
        ui.toast(p ? 'Project saved' : 'Project created');
        if (!p && saved) location.hash = '#/projects/' + saved.id;
      }
    });
  }

  function deleteProject(id) {
    var p = store.find('projects', id);
    if (!p) return;
    var count = store.state.tasks.filter(function (t) { return t.projectId === id; }).length;
    var others = store.state.projects.filter(function (x) { return x.id !== id && !x.archived; });
    ui.confirm({
      title: 'Delete project?', confirm: 'Delete project',
      text: count ? '“' + p.name + '” has ' + D.plural(count, 'task') + '. No tasks will be deleted.' : '“' + p.name + '” has no tasks. This cannot be undone.',
      body: count ? field('Where should its tasks go?', '<select name="moveTo">' + options([['', 'Keep them without a project']].concat(others.map(function (x) { return [x.id, 'Move to ' + x.name]; })), '') + '</select>') : '',
      onConfirm: function (form) {
        var moveTo = form.elements.moveTo ? form.elements.moveTo.value : '';
        store.removeProject(id, moveTo);
        ui.toast('Project deleted');
        location.hash = '#/projects';
      }
    });
  }

  function editBlock(id, preset) {
    var b = id ? store.find('blocks', id) : null;
    var v = b || Object.assign({ date: D.today(), title: '', taskId: null }, preset || {});
    if (!v.start) {
      var next = Math.min(22 * 60, Math.ceil(D.nowMins() / 30) * 30);
      v.start = D.hm(next); v.end = D.hm(next + 60);
    }
    var dlg = ui.modal({
      title: b ? 'Edit time block' : 'New time block', cls: 'modal--side', submit: b ? 'Save changes' : 'Add block',
      body:
        field('Linked task', '<select name="taskId">' + options(openTaskChoices(v.taskId), v.taskId) + '</select>', 'Optional. Picking a task fills in the title.') +
        field('Title', '<input name="title" maxlength="120" autofocus autocomplete="off" value="' + esc(v.title) + '" placeholder="Deep work, class, gym">') +
        field('Date', '<input type="date" name="date" required value="' + v.date + '">') +
        '<div class="grid2">' + field('Starts', '<input type="time" name="start" required value="' + v.start + '">') +
        field('Ends', '<input type="time" name="end" required value="' + (v.end === '24:00' ? '23:59' : v.end) + '">') + '</div>',
      extra: b ? '<button type="button" class="btn btn--text-danger" data-delete>' + icon('trash') + 'Remove</button>' : '',
      onSubmit: function (form) {
        var f = form.elements;
        if (!f.title.value.trim()) { f.title.focus(); return 'Add a title, or pick a task.'; }
        if (!store.isDate(f.date.value)) return 'Choose a date.';
        if (!f.start.value || !f.end.value) return 'Choose a start and end time.';
        if (f.end.value <= f.start.value) return 'The end time must be after the start time.';
        var data = { title: f.title.value, date: f.date.value, start: f.start.value, end: f.end.value, taskId: f.taskId.value || null };
        if (b) data.id = b.id;
        store.put('blocks', data);
        ui.toast(b ? 'Block saved' : 'Added to your schedule');
        if (OSF.showPlannerDate) OSF.showPlannerDate(data.date);
      }
    });
    var select = $('[name=taskId]', dlg), title = $('[name=title]', dlg);
    select.addEventListener('change', function () {
      var t = store.find('tasks', select.value);
      if (t) title.value = t.title.slice(0, 120);
    });
    var del = $('[data-delete]', dlg);
    if (del) del.addEventListener('click', function () {
      ui.confirm({
        title: 'Remove time block?', text: '“' + b.title + '” will leave your schedule. A linked task stays.', confirm: 'Remove block',
        onConfirm: function () { store.remove('blocks', b.id); ui.toast('Block removed'); ui.close(dlg); }
      });
    });
  }

  function editGoal(id) {
    var g = id ? store.find('goals', id) : null;
    var v = g || { title: '', desc: '', target: null, term: 'short' };
    ui.modal({
      title: g ? 'Edit goal' : 'New goal', cls: 'modal--side', submit: g ? 'Save changes' : 'Set goal',
      body:
        field('Goal', '<input name="title" maxlength="140" required autofocus autocomplete="off" value="' + esc(v.title) + '" placeholder="What do you want to achieve?">') +
        field('Description', '<textarea name="desc" rows="3" maxlength="2000" placeholder="Why it matters, and what done looks like">' + esc(v.desc) + '</textarea>') +
        '<div class="grid2">' + field('Term', '<select name="term">' + options([['short', 'Short-term'], ['long', 'Long-term']], v.term) + '</select>') +
        field('Target date', '<input type="date" name="target" value="' + (v.target || '') + '">') + '</div>' +
        (g ? '' : field('Milestones (optional)', '<textarea name="milestones" rows="4" placeholder="One step per line"></textarea>')),
      onSubmit: function (form) {
        var f = form.elements;
        if (!f.title.value.trim()) { f.title.focus(); return 'Name the goal.'; }
        var data = { title: f.title.value, desc: f.desc.value, term: f.term.value, target: f.target.value || null };
        if (g) data.id = g.id;
        else data.milestones = f.milestones.value.split('\n').map(function (line) { return { title: line }; });
        store.put('goals', data);
        ui.toast(g ? 'Goal saved' : 'Goal set');
      }
    });
  }

  A['new-task'] = function (el) {
    var preset = {};
    if (el && el.dataset.project) preset.projectId = el.dataset.project;
    if (el && el.dataset.due === 'today') preset.due = D.today();
    editTask(null, preset);
  };
  A['edit-task'] = function (el) { editTask(el.closest('[data-id]').dataset.id); };
  A['delete-task'] = function (el) { deleteTask(el.closest('[data-id]').dataset.id); };
  A['toggle-task'] = function (el) {
    var row = el.closest('[data-id]'), id = row.dataset.id, t = store.find('tasks', id);
    if (!t || row.dataset.busy) return;
    row.dataset.busy = '1';
    var completing = !t.done;
    el.setAttribute('aria-checked', completing);
    row.classList.toggle('is-done', completing);
    if (completing) row.classList.add('just-done');
    var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(function () {
      store.toggleTask(id);
      if (completing) ui.toast('Task completed', { label: 'Undo', run: function () { var x = store.find('tasks', id); if (x && x.done) store.toggleTask(id); } });
    }, completing && !calm ? 420 : 0);
  };
  A['new-project'] = function () { editProject(); };
  A['new-block'] = function () { editBlock(); };
  A['new-goal'] = function () { editGoal(); };

  OSF.forms = { task: editTask, project: editProject, deleteProject: deleteProject, block: editBlock, goal: editGoal };
  OSF.tasks = { row: taskRow, byUrgency: byUrgency, RANK: RANK, PRIORITY: PRIORITY, choices: openTaskChoices };
})();
