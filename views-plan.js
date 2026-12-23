/* Planner, Goals and Focus. */
(function () {
  'use strict';
  var OSF = window.OSF, store = OSF.store, D = OSF.date, icon = OSF.icon, T = OSF.tasks, A = OSF.actions;
  var ui = OSF.ui, esc = ui.esc, $ = ui.$, $$ = ui.$$;

  /* ---------- Planner ---------- */
  var day = null;           /* null follows today */
  var HOUR = 64;            /* px per hour, matches --hour in CSS */
  var scrolled = false;
  function selected() { return day || D.today(); }
  function go(date) { day = date === D.today() ? null : date; scrolled = false; OSF.render(); }
  OSF.showPlannerDate = function (date) { if (location.hash.indexOf('#/planner') === 0) go(date); };

  function blocksOn(date) {
    return store.state.blocks.filter(function (b) { return b.date === date; })
      .sort(function (a, b) { return a.start < b.start ? -1 : a.start > b.start ? 1 : a.end < b.end ? -1 : 1; });
  }
  /* Overlapping blocks share the width in side-by-side lanes. */
  function layout(blocks) {
    var out = [], group = [], groupEnd = 0;
    function flush() {
      var lanes = [];
      group.forEach(function (b) {
        var s = D.mins(b.start), i = 0;
        while (lanes[i] > s) i++;
        lanes[i] = D.mins(b.end);
        out.push({ b: b, lane: i, g: group });
      });
      out.forEach(function (o) { if (o.g === group) o.lanes = lanes.length; });
      group = [];
    }
    blocks.forEach(function (b) {
      if (group.length && D.mins(b.start) >= groupEnd) flush();
      group.push(b);
      groupEnd = Math.max(group.length === 1 ? 0 : groupEnd, D.mins(b.end));
    });
    if (group.length) flush();
    return out;
  }

  function timeline(blocks, date) {
    var hours = '';
    for (var h = 0; h < 24; h++) {
      hours += '<button type="button" class="hour" data-action="slot" data-hour="' + h + '" style="top:' + h * HOUR + 'px" aria-label="Add a block at ' + esc(D.time(D.hm(h * 60))) + '"><span>' + esc(D.time(D.hm(h * 60))) + '</span></button>';
    }
    var items = layout(blocks).map(function (o) {
      var b = o.b, s = D.mins(b.start), len = D.mins(b.end) - s;
      var task = b.taskId && store.find('tasks', b.taskId);
      var project = task && task.projectId && store.find('projects', task.projectId);
      return '<div class="block' + (b.done ? ' is-done' : '') + (len < 45 ? ' is-short' : '') + '" data-block="' + b.id + '" style="top:' + (s / 60 * HOUR) + 'px;height:' + Math.max(26, len / 60 * HOUR - 2) + 'px;--lane:' + o.lane + ';--lanes:' + o.lanes + (project ? ';--accent:' + project.color : '') + '">' +
        '<button type="button" class="block__main" id="blk-' + b.id + '" data-action="edit-block" data-bid="' + b.id + '"><strong>' + esc(b.title) + '</strong><span>' + esc(D.time(b.start) + ' – ' + D.time(b.end)) + '</span></button></div>';
    }).join('');
    var now = date === D.today() ? '<div class="nowline" style="top:' + (D.nowMins() / 60 * HOUR) + 'px" aria-hidden="true"></div>' : '';
    return '<div class="timeline" id="timeline" tabindex="-1"><div class="timeline__inner" style="height:' + 24 * HOUR + 'px">' + hours + '<div class="timeline__blocks">' + items + now + '</div></div></div>';
  }

  function agenda(blocks) {
    if (!blocks.length) return ui.empty({ compact: true, text: 'Nothing scheduled. Tap an hour on the timeline, or add a block.', action: 'new-block-day', label: 'Add block' });
    return '<ul class="agenda">' + blocks.map(function (b) {
      return '<li class="' + (b.done ? 'is-done' : '') + '"><button type="button" class="check" id="bchk-' + b.id + '" data-action="toggle-block" data-bid="' + b.id + '" role="checkbox" aria-checked="' + b.done + '" aria-label="Mark ' + esc(b.title) + ' done"><span>' + icon('check') + '</span></button>' +
        '<button type="button" class="task__main" id="ag-' + b.id + '" data-action="edit-block" data-bid="' + b.id + '"><span class="task__title">' + esc(b.title) + '</span><span class="task__meta"><span>' + icon('clock') + esc(D.time(b.start) + ' – ' + D.time(b.end)) + '</span></span></button>' +
        '<span class="nudge"><button type="button" class="iconbtn" id="up-' + b.id + '" data-action="move-block" data-bid="' + b.id + '" data-by="-15" aria-label="Move ' + esc(b.title) + ' 15 minutes earlier">' + icon('up') + '</button>' +
        '<button type="button" class="iconbtn" id="dn-' + b.id + '" data-action="move-block" data-bid="' + b.id + '" data-by="15" aria-label="Move ' + esc(b.title) + ' 15 minutes later">' + icon('down') + '</button>' +
        '<button type="button" class="iconbtn" data-action="remove-block" data-bid="' + b.id + '" aria-label="Remove ' + esc(b.title) + '">' + icon('trash') + '</button></span></li>';
    }).join('') + '</ul>';
  }

  function moveBlock(id, by) {
    var b = store.find('blocks', id);
    if (!b) return;
    var len = D.mins(b.end) - D.mins(b.start);
    var start = Math.max(0, Math.min(1440 - len, D.mins(b.start) + by));
    if (start === D.mins(b.start)) return;
    store.put('blocks', { id: id, start: D.hm(start), end: D.hm(start + len) });
  }

  /* Mouse and pen can drag blocks; touch screens use the arrows so scrolling stays natural. */
  function drag(root) {
    var box = $('#timeline', root);
    box.addEventListener('pointerdown', function (e) {
      var el = e.target.closest('.block');
      if (!el || e.pointerType === 'touch' || e.button !== 0) return;
      var startY = e.clientY, top = parseFloat(el.style.top), by = 0;
      function move(ev) {
        by = Math.round((ev.clientY - startY) / HOUR * 4) * 15;
        if (by) el.classList.add('is-dragging');
        el.style.top = (top + by / 60 * HOUR) + 'px';
      }
      function up() {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        if (!by) return;
        /* swallow the click that follows a drag */
        var stop = function (ev) { ev.stopPropagation(); ev.preventDefault(); };
        window.addEventListener('click', stop, true);
        setTimeout(function () { window.removeEventListener('click', stop, true); }, 0);
        moveBlock(el.dataset.block, by);
        OSF.render();
      }
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }

  OSF.views.planner = {
    title: 'Planner',
    render: function () {
      var date = selected(), blocks = blocksOn(date), isToday = date === D.today();
      var start = D.weekStartOf(date);
      var week = '';
      for (var i = 0; i < 7; i++) {
        var d = D.addDays(start, i), n = blocksOn(d).length;
        week += '<button type="button" id="day-' + i + '" data-action="pick-day" data-date="' + d + '" aria-pressed="' + (d === date) + '" class="' + (d === D.today() ? 'is-today' : '') + '" aria-label="' + D.DAYS[D.parse(d).getDay()] + ' ' + esc(D.fmt(d)) + ', ' + D.plural(n, 'block') + '"><span>' + D.DAYS[D.parse(d).getDay()].slice(0, 3) + '</span><strong>' + D.parse(d).getDate() + '</strong><i class="' + (n ? 'on' : '') + '"></i></button>';
      }
      var due = store.state.tasks.filter(function (t) { return !t.done && t.due && (isToday ? t.due <= date : t.due === date); })
        .sort(function (a, b) { return T.RANK[b.priority] - T.RANK[a.priority] || T.byUrgency(a, b); });
      var finished = store.state.tasks.filter(function (t) { return t.done && D.dayOf(t.completedAt) === date; });
      var doneBlocks = blocks.filter(function (b) { return b.done; });
      var upcoming = store.state.blocks.filter(function (b) { return b.date > date; })
        .sort(function (a, b) { return (a.date + a.start) < (b.date + b.start) ? -1 : 1; }).slice(0, 5);

      return '<div class="planner-head"><div class="planner-nav">' +
        '<button type="button" class="iconbtn" id="wk-prev" data-action="pick-day" data-date="' + D.addDays(date, -7) + '" aria-label="Previous week">' + icon('left') + '</button>' +
        '<h2>' + (isToday ? 'Today, ' : D.DAYS[D.parse(date).getDay()] + ', ') + esc(D.fmt(date)) + '</h2>' +
        '<button type="button" class="iconbtn" id="wk-next" data-action="pick-day" data-date="' + D.addDays(date, 7) + '" aria-label="Next week">' + icon('right') + '</button>' +
        (isToday ? '' : '<button type="button" class="btn btn--quiet" data-action="pick-day" data-date="' + D.today() + '">Today</button>') +
        '</div><button type="button" class="btn btn--primary" data-action="new-block-day">' + icon('plus') + 'Add block</button></div>' +
        '<div class="week">' + week + '</div>' +
        '<div class="columns columns--planner"><div class="columns__main">' + timeline(blocks, date) + '</div><div class="columns__side">' +
        '<section class="panel"><header class="panel__head"><h2>Schedule</h2></header>' + agenda(blocks) + '</section>' +
        '<section class="panel"><header class="panel__head"><h2>Priorities</h2></header>' +
        (due.length ? '<ul class="tasks">' + due.slice(0, 6).map(function (t) { return T.row(t, { compact: true, key: 'p' }); }).join('') + '</ul>' : ui.empty({ compact: true, text: 'No tasks due this day.' })) + '</section>' +
        '<section class="panel"><header class="panel__head"><h2>Upcoming</h2></header>' +
        (upcoming.length ? '<ul class="lines">' + upcoming.map(function (b) { return '<li><button type="button" data-action="pick-day" data-date="' + b.date + '"><span>' + esc(b.title) + '<small>' + esc(D.time(b.start)) + '</small></span><em>' + esc(D.rel(b.date)) + '</em></button></li>'; }).join('') + '</ul>' : ui.empty({ compact: true, text: 'Nothing planned after this day.' })) + '</section>' +
        '<section class="panel"><header class="panel__head"><h2>Completed</h2></header>' +
        (finished.length + doneBlocks.length ? '<ul class="done-list">' + doneBlocks.map(function (b) { return '<li>' + icon('check') + esc(b.title) + '</li>'; }).join('') + finished.map(function (t) { return '<li>' + icon('check') + esc(t.title) + '</li>'; }).join('') + '</ul>' : ui.empty({ compact: true, text: 'Finished blocks and tasks show up here.' })) + '</section>' +
        '</div></div>';
    },
    mount: function (root, keep) {
      var box = $('#timeline', root);
      if (scrolled && keep != null) box.scrollTop = keep;
      else {
        var blocks = blocksOn(selected());
        var at = selected() === D.today() ? D.nowMins() - 60 : blocks.length ? D.mins(blocks[0].start) - 30 : 8 * 60;
        box.scrollTop = Math.max(0, at / 60 * HOUR);
        scrolled = true;
      }
      drag(root);
    },
    keep: function (root) { var box = $('#timeline', root); return box ? box.scrollTop : null; },
    leave: function () { scrolled = false; }
  };
  A['pick-day'] = function (el) { go(el.dataset.date); };
  A['new-block-day'] = function () { OSF.forms.block(null, { date: selected() }); };
  A['slot'] = function (el) {
    var h = Number(el.dataset.hour);
    OSF.forms.block(null, { date: selected(), start: D.hm(h * 60), end: h === 23 ? '23:59' : D.hm((h + 1) * 60) });
  };
  A['edit-block'] = function (el) { OSF.forms.block(el.dataset.bid); };
  A['move-block'] = function (el) { moveBlock(el.dataset.bid, Number(el.dataset.by)); };
  A['toggle-block'] = function (el) {
    var b = store.find('blocks', el.dataset.bid);
    store.put('blocks', { id: b.id, done: !b.done });
  };
  A['remove-block'] = function (el) {
    var b = store.find('blocks', el.dataset.bid);
    ui.confirm({ title: 'Remove time block?', text: '“' + b.title + '” will leave your schedule. A linked task stays.', confirm: 'Remove block', onConfirm: function () { store.remove('blocks', b.id); ui.toast('Block removed'); } });
  };

  /* ---------- Goals ---------- */
  var goalTab = 'active';
  function goalState(g) { return g.done ? 'completed' : g.target && g.target < D.today() ? 'overdue' : 'active'; }

  function goalCard(g) {
    var pct = OSF.stats.goalPct(g), st = goalState(g);
    var segments = g.milestones.length
      ? '<div class="segments" role="img" aria-label="' + pct + '% complete">' + g.milestones.map(function (m) { return '<i class="' + (m.done || g.done ? 'on' : '') + '"></i>'; }).join('') + '</div>'
      : ui.bar(pct, '', g.title + ' progress');
    return '<article class="goal goal--' + st + '" data-goal="' + g.id + '">' +
      '<header><div><h3>' + esc(g.title) + '</h3><p class="goal__meta">' + (g.term === 'long' ? 'Long-term' : 'Short-term') +
      (g.target ? ', <span class="' + (st === 'overdue' ? 'is-late' : '') + '">' + (st === 'overdue' ? 'overdue since ' : 'target ') + esc(D.fmt(g.target)) + '</span>' : '') + '</p></div>' +
      '<strong class="goal__pct">' + pct + '<small>%</small></strong></header>' +
      (g.desc ? '<p class="goal__desc">' + esc(g.desc) + '</p>' : '') + segments +
      (g.milestones.length ? '<ul class="milestones">' + g.milestones.map(function (m) {
        return '<li class="' + (m.done ? 'is-done' : '') + '"><button type="button" class="check check--small" id="ms-' + m.id + '" data-action="toggle-milestone" data-mid="' + m.id + '" role="checkbox" aria-checked="' + m.done + '" aria-label="Complete ' + esc(m.title) + '"><span>' + icon('check') + '</span></button><span>' + esc(m.title) + '</span>' +
          '<button type="button" class="iconbtn" data-action="remove-milestone" data-mid="' + m.id + '" aria-label="Remove milestone ' + esc(m.title) + '">' + icon('x') + '</button></li>';
      }).join('') + '</ul>'
        : g.done ? '' : '<label class="slider"><span>Set progress</span><input type="range" min="0" max="100" step="5" value="' + g.progress + '" id="pr-' + g.id + '" data-progress></label>') +
      (g.done ? '' : '<form class="add-milestone" data-milestone><label class="sr" for="am-' + g.id + '">New milestone for ' + esc(g.title) + '</label><input id="am-' + g.id + '" maxlength="140" placeholder="Add a milestone" autocomplete="off"><button type="submit" class="iconbtn" aria-label="Add milestone">' + icon('plus') + '</button></form>') +
      '<footer><button type="button" class="btn btn--quiet" id="gd-' + g.id + '" data-action="complete-goal">' + icon(g.done ? 'reset' : 'check') + (g.done ? 'Reopen' : 'Mark complete') + '</button><span class="spacer"></span>' +
      '<button type="button" class="iconbtn" id="ge-' + g.id + '" data-action="edit-goal" aria-label="Edit ' + esc(g.title) + '">' + icon('edit') + '</button>' +
      '<button type="button" class="iconbtn" data-action="delete-goal" aria-label="Delete ' + esc(g.title) + '">' + icon('trash') + '</button></footer></article>';
  }

  function goalOf(el) { return store.find('goals', el.closest('[data-goal]').dataset.goal); }

  OSF.views.goals = {
    title: 'Goals',
    render: function () {
      var goals = store.state.goals;
      var counts = { active: 0, overdue: 0, completed: 0 };
      goals.forEach(function (g) { counts[goalState(g)]++; });
      var shown = goals.filter(function (g) { return goalState(g) === goalTab; })
        .sort(function (a, b) { return (a.target || '9999') < (b.target || '9999') ? -1 : 1; });
      return '<div class="section-head"><div class="tabs" role="group" aria-label="Goal states">' +
        ['active', 'overdue', 'completed'].map(function (k) { return '<button type="button" id="gt-' + k + '" data-action="goal-tab" data-tab="' + k + '" aria-pressed="' + (goalTab === k) + '">' + k.charAt(0).toUpperCase() + k.slice(1) + '<span>' + counts[k] + '</span></button>'; }).join('') +
        '</div><button type="button" class="btn btn--primary" data-action="new-goal">' + icon('plus') + 'New goal</button></div>' +
        (shown.length ? '<div class="goals">' + shown.map(goalCard).join('') + '</div>'
          : !goals.length ? ui.empty({ icon: 'goals', title: 'Set your first goal', text: 'Break something big into milestones and watch each one fill in.', action: 'new-goal', label: 'New goal' })
          : ui.empty({ icon: 'goals', title: 'No ' + goalTab + ' goals', text: goalTab === 'overdue' ? 'Nothing has slipped past its target date.' : goalTab === 'completed' ? 'Completed goals are kept here.' : 'Set a new goal when you are ready.' }));
    },
    mount: function (root) {
      $$('[data-milestone]', root).forEach(function (form) {
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          var input = $('input', form), title = input.value.trim();
          if (!title) { input.focus(); ui.toast('Type the milestone first'); return; }
          var g = goalOf(form);
          store.put('goals', { id: g.id, milestones: g.milestones.concat({ id: store.uid(), title: title, done: false }) });
          var again = document.getElementById('am-' + g.id);
          if (again) again.focus();
        });
      });
      $$('[data-progress]', root).forEach(function (input) {
        input.addEventListener('change', function () { store.put('goals', { id: goalOf(input).id, progress: Number(input.value) }); });
      });
    }
  };
  A['goal-tab'] = function (el) { goalTab = el.dataset.tab; OSF.render(); };
  A['edit-goal'] = function (el) { OSF.forms.goal(goalOf(el).id); };
  A['toggle-milestone'] = function (el) {
    var g = goalOf(el);
    var milestones = g.milestones.map(function (m) { return m.id === el.dataset.mid ? { id: m.id, title: m.title, done: !m.done } : m; });
    store.put('goals', { id: g.id, milestones: milestones });
    if (!g.done && milestones.every(function (m) { return m.done; })) ui.toast('All milestones done. Mark the goal complete when ready.');
  };
  A['remove-milestone'] = function (el) {
    var g = goalOf(el), m = g.milestones.filter(function (x) { return x.id === el.dataset.mid; })[0];
    ui.confirm({ title: 'Remove milestone?', text: '“' + m.title + '” will be removed from this goal.', confirm: 'Remove', onConfirm: function () {
      store.put('goals', { id: g.id, milestones: g.milestones.filter(function (x) { return x.id !== m.id; }) });
    } });
  };
  A['complete-goal'] = function (el) {
    var g = goalOf(el), done = !g.done;
    store.put('goals', { id: g.id, done: done, completedAt: null });
    if (done) {
      store.update(function (s, log) { log('goal', 'Achieved goal “' + g.title + '”'); });
      ui.toast('Goal achieved', { label: 'Undo', run: function () { store.put('goals', { id: g.id, done: false }); } });
    }
  };
  A['delete-goal'] = function (el) {
    var g = goalOf(el);
    ui.confirm({ title: 'Delete goal?', text: '“' + g.title + '” and its milestones will be removed. This cannot be undone.', confirm: 'Delete goal', onConfirm: function () { store.remove('goals', g.id); ui.toast('Goal deleted'); } });
  };

  /* ---------- Focus ---------- */
  var MODES = { work: 'Focus', short: 'Short break', long: 'Long break' };
  var SQUARE = 'M50 4H96V96H4V4H50';

  OSF.views.focus = {
    title: 'Focus',
    render: function () {
      var t = OSF.timer.current(), s = store.state;
      var todays = s.sessions.filter(function (x) { return D.dayOf(x.start) === D.today(); });
      var total = todays.reduce(function (a, x) { return a + x.seconds; }, 0);
      var every = s.settings.focus.every, inSet = t.cycle % every;
      var history = s.sessions.slice().sort(function (a, b) { return a.start < b.start ? 1 : -1; }).slice(0, 12);
      var primary = t.status === 'running'
        ? '<button type="button" class="btn btn--primary btn--big" id="t-main" data-action="timer-pause">' + icon('pause') + 'Pause</button>'
        : '<button type="button" class="btn btn--primary btn--big" id="t-main" data-action="timer-start">' + icon('play') + (t.status === 'paused' ? 'Resume' : 'Start') + '</button>';

      return '<div class="focus"><section class="stage" aria-label="Focus timer">' +
        '<div class="tabs tabs--stage" role="group" aria-label="Session type">' + Object.keys(MODES).map(function (m) {
          return '<button type="button" id="m-' + m + '" data-action="timer-mode" data-mode="' + m + '" aria-pressed="' + (t.mode === m) + '">' + MODES[m] + '</button>';
        }).join('') + '</div>' +
        '<div class="dial"><svg viewBox="0 0 100 100" aria-hidden="true"><path class="dial__track" d="' + SQUARE + '"/><path class="dial__fill" data-timer-ring d="' + SQUARE + '" pathLength="100"/></svg>' +
        '<div><span class="dial__time" data-timer-text role="timer">00:00</span><span class="dial__label">' + (t.status === 'paused' ? 'Paused' : MODES[t.mode]) + '</span></div></div>' +
        '<div class="stage__controls">' +
        '<button type="button" class="iconbtn iconbtn--stage" id="t-reset" data-action="timer-reset" aria-label="Reset" title="Reset">' + icon('reset') + '</button>' + primary +
        '<button type="button" class="iconbtn iconbtn--stage" id="t-skip" data-action="timer-finish" aria-label="' + (t.mode === 'work' ? 'Finish early and save' : 'Skip break') + '" title="' + (t.mode === 'work' ? 'Finish early and save' : 'Skip break') + '">' + icon('skip') + '</button></div>' +
        '<p class="stage__cycle">' + D.plural(every - inSet, 'focus session') + ' until a long break</p>' +
        '<div class="stage__meta"><label class="field"><span>Task</span><select id="t-task">' + ui.options(T.choices(t.taskId), t.taskId) + '</select></label>' +
        '<label class="field"><span>Session label (optional)</span><input id="t-label" maxlength="80" value="' + esc(t.label) + '" placeholder="Reading, revision" autocomplete="off"></label></div></section>' +

        '<div class="focus__side"><dl class="figures figures--two"><div><dt>Focused today</dt><dd>' + D.dur(total) + '</dd></div><div><dt>Sessions today</dt><dd>' + todays.length + '</dd></div></dl>' +
        '<section class="panel"><header class="panel__head"><h2>Session history</h2><a href="#/settings">Durations</a></header>' +
        (history.length ? '<ul class="lines">' + history.map(function (x) {
          var task = x.taskId && store.find('tasks', x.taskId);
          return '<li data-session="' + x.id + '"><div><span>' + esc(x.label || (task ? task.title : 'Focus session')) + '<small>' + esc(D.ago(x.start)) + (x.completed ? '' : ', ended early') + '</small></span><em>' + D.dur(x.seconds) + '</em><button type="button" class="iconbtn" data-action="delete-session" aria-label="Delete session">' + icon('x') + '</button></div></li>';
        }).join('') + '</ul>' : ui.empty({ compact: true, text: 'Finished sessions appear here. Press Start to record your first.' })) +
        '</section></div></div>';
    },
    mount: function (root) {
      $('#t-task', root).addEventListener('change', function (e) { OSF.timer.setMeta('taskId', e.target.value || null); });
      $('#t-label', root).addEventListener('input', function (e) { OSF.timer.setMeta('label', e.target.value); });
      OSF.timer.paint();
    }
  };
  A['timer-start'] = function () { OSF.timer.start(); };
  A['timer-pause'] = function () { OSF.timer.pause(); };
  A['timer-finish'] = function () { OSF.timer.finish(); };
  A['timer-reset'] = function () {
    var t = OSF.timer.current();
    if (t.status !== 'idle' && t.duration - OSF.timer.remaining() >= 60) {
      ui.confirm({ title: 'Reset the timer?', text: 'The time in this session will not be saved. Use “Finish early” to keep it.', confirm: 'Reset', onConfirm: function () { OSF.timer.reset(); } });
    } else OSF.timer.reset();
  };
  A['timer-mode'] = function (el) {
    var t = OSF.timer.current();
    if (el.dataset.mode === t.mode) return;
    if (t.status !== 'idle') {
      ui.confirm({ title: 'Switch session?', text: 'The current session will be discarded.', confirm: 'Switch', onConfirm: function () { OSF.timer.setMode(el.dataset.mode); } });
    } else OSF.timer.setMode(el.dataset.mode);
  };
  A['delete-session'] = function (el) {
    var id = el.closest('[data-session]').dataset.session;
    ui.confirm({ title: 'Delete session?', text: 'It will be removed from your focus time and analytics.', confirm: 'Delete session', onConfirm: function () { store.remove('sessions', id); ui.toast('Session deleted'); } });
  };
})();
