/* Data layer. The only file that touches browser storage.
   To add accounts or cloud sync later, replace `adapter` with one that has the
   same read/write/clear methods. */
window.OSF = window.OSF || {};
(function () {
  'use strict';
  var KEY = 'opensquareflow:data';
  var BACKUP_KEY = 'opensquareflow:recovery';
  var VERSION = 1;

  var memory = {};
  var adapter = {
    read: function (key) {
      try { return window.localStorage.getItem(key); }
      catch (e) { return memory[key] || null; }
    },
    write: function (key, value) { window.localStorage.setItem(key, value); },
    clear: function (key) {
      delete memory[key];
      try { window.localStorage.removeItem(key); } catch (e) { /* storage blocked */ }
    }
  };

  /* ---------- Validation ---------- */
  var PRIORITIES = ['low', 'medium', 'high', 'urgent'];
  var COLORS = ['#E53935', '#D9730D', '#B8930A', '#2F8F5B', '#13868C', '#2F6FD0', '#7457C9', '#6B6B6B'];

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function str(v, max, fallback) {
    return typeof v === 'string' ? v.slice(0, max) : (fallback || '');
  }
  function id(v) { return typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : null; }
  function isDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    var p = v.split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2]);
    return d.getFullYear() === p[0] && d.getMonth() === p[1] - 1 && d.getDate() === p[2];
  }
  function date(v) { return isDate(v) ? v : null; }
  function isTime(v) { return typeof v === 'string' && (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) || v === '24:00'); }
  function stamp(v) { return typeof v === 'string' && !isNaN(Date.parse(v)) ? v : null; }
  function num(v, min, max, fallback) {
    v = Number(v);
    return isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
  }
  function oneOf(v, list, fallback) { return list.indexOf(v) >= 0 ? v : fallback; }
  function list(v, fn) {
    if (!Array.isArray(v)) return [];
    var seen = {};
    return v.map(function (item) { return item && typeof item === 'object' ? fn(item) : null; })
      .filter(function (item) {
        if (!item || seen[item.id]) return false;
        seen[item.id] = true;
        return true;
      });
  }
  var now = function () { return new Date().toISOString(); };

  var clean = {
    task: function (t) {
      var title = str(t.title, 200).trim();
      if (!title) return null;
      var done = t.done === true;
      return {
        id: id(t.id) || uid(), title: title, desc: str(t.desc, 4000),
        due: date(t.due), priority: oneOf(t.priority, PRIORITIES, 'medium'),
        projectId: id(t.projectId),
        tags: (Array.isArray(t.tags) ? t.tags : []).filter(function (x) { return typeof x === 'string' && x.trim(); })
          .map(function (x) { return x.trim().slice(0, 30); }).slice(0, 10),
        done: done, completedAt: done ? (stamp(t.completedAt) || now()) : null,
        createdAt: stamp(t.createdAt) || now(), updatedAt: stamp(t.updatedAt) || now()
      };
    },
    project: function (p) {
      var name = str(p.name, 80).trim();
      if (!name) return null;
      return {
        id: id(p.id) || uid(), name: name, desc: str(p.desc, 2000),
        color: oneOf(p.color, COLORS, COLORS[0]), start: date(p.start), deadline: date(p.deadline),
        archived: p.archived === true, createdAt: stamp(p.createdAt) || now()
      };
    },
    block: function (b) {
      var title = str(b.title, 120).trim();
      if (!title || !date(b.date) || !isTime(b.start) || !isTime(b.end) || b.end <= b.start) return null;
      return {
        id: id(b.id) || uid(), date: b.date, start: b.start, end: b.end, title: title,
        taskId: id(b.taskId), done: b.done === true, createdAt: stamp(b.createdAt) || now()
      };
    },
    goal: function (g) {
      var title = str(g.title, 140).trim();
      if (!title) return null;
      var done = g.done === true;
      return {
        id: id(g.id) || uid(), title: title, desc: str(g.desc, 2000), target: date(g.target),
        term: oneOf(g.term, ['short', 'long'], 'short'), progress: num(g.progress, 0, 100, 0),
        milestones: list(g.milestones, function (m) {
          var t = str(m.title, 140).trim();
          return t ? { id: id(m.id) || uid(), title: t, done: m.done === true } : null;
        }),
        done: done, completedAt: done ? (stamp(g.completedAt) || now()) : null,
        createdAt: stamp(g.createdAt) || now()
      };
    },
    session: function (s) {
      var start = stamp(s.start);
      var seconds = num(s.seconds, 0, 86400, 0);
      if (!start || !seconds) return null;
      return { id: id(s.id) || uid(), start: start, seconds: seconds, label: str(s.label, 80), taskId: id(s.taskId), completed: s.completed === true };
    },
    activity: function (a) {
      var text = str(a.text, 260);
      return text && stamp(a.at) ? { id: id(a.id) || uid(), type: str(a.type, 20), text: text, at: a.at } : null;
    }
  };

  function defaultSettings() {
    return {
      name: '', theme: 'system', weekStart: 6, timeFormat: '12', dateFormat: 'dmy',
      focus: { work: 25, short: 5, long: 15, every: 4 },
      sound: true, notifications: false, sidebarCollapsed: false, onboarded: false
    };
  }
  function cleanSettings(s) {
    s = s && typeof s === 'object' ? s : {};
    var f = s.focus && typeof s.focus === 'object' ? s.focus : {};
    var d = defaultSettings();
    return {
      name: str(s.name, 40).trim(),
      theme: oneOf(s.theme, ['light', 'dark', 'system'], d.theme),
      weekStart: oneOf(s.weekStart, [0, 1, 6], d.weekStart),
      timeFormat: oneOf(s.timeFormat, ['12', '24'], d.timeFormat),
      dateFormat: oneOf(s.dateFormat, ['dmy', 'mdy', 'ymd'], d.dateFormat),
      focus: { work: num(f.work, 1, 180, 25), short: num(f.short, 1, 60, 5), long: num(f.long, 1, 90, 15), every: num(f.every, 2, 10, 4) },
      sound: s.sound !== false, notifications: s.notifications === true,
      sidebarCollapsed: s.sidebarCollapsed === true, onboarded: s.onboarded === true
    };
  }
  function cleanTimer(t) {
    if (!t || typeof t !== 'object') return null;
    var mode = oneOf(t.mode, ['work', 'short', 'long'], 'work');
    var status = oneOf(t.status, ['idle', 'running', 'paused'], 'idle');
    var duration = num(t.duration, 1, 86400, 1500);
    return {
      mode: mode, status: status, duration: duration,
      remaining: num(t.remaining, 0, duration, duration),
      endsAt: status === 'running' ? num(t.endsAt, 0, 9e15, 0) : 0,
      startedAt: stamp(t.startedAt), label: str(t.label, 80), taskId: id(t.taskId),
      cycle: num(t.cycle, 0, 9999, 0)
    };
  }

  function empty() {
    return { version: VERSION, settings: defaultSettings(), tasks: [], projects: [], blocks: [], goals: [], sessions: [], activity: [], timer: null };
  }

  function sanitize(raw) {
    var d = {
      version: VERSION,
      settings: cleanSettings(raw.settings),
      tasks: list(raw.tasks, clean.task),
      projects: list(raw.projects, clean.project),
      blocks: list(raw.blocks, clean.block),
      goals: list(raw.goals, clean.goal),
      sessions: list(raw.sessions, clean.session),
      activity: list(raw.activity, clean.activity).slice(0, 100),
      timer: cleanTimer(raw.timer)
    };
    /* Drop links that point at records which no longer exist. */
    var projects = {}, tasks = {};
    d.projects.forEach(function (p) { projects[p.id] = true; });
    d.tasks.forEach(function (t) { tasks[t.id] = true; if (t.projectId && !projects[t.projectId]) t.projectId = null; });
    d.blocks.forEach(function (b) { if (b.taskId && !tasks[b.taskId]) b.taskId = null; });
    return d;
  }

  /* One entry per old version: migrations[1] turns v1 data into v2, and so on. */
  var migrations = {};
  function migrate(raw) {
    var v = Number(raw.version) || 1;
    if (v > VERSION) throw new Error('newer-version');
    while (v < VERSION) { raw = migrations[v](raw); v += 1; }
    return raw;
  }

  /* ---------- Store ---------- */
  var listeners = [];
  var state = empty();
  var notice = null;
  var readOnly = false;

  function load() {
    var text = adapter.read(KEY);
    if (!text) { state = empty(); return; }
    try {
      var raw = JSON.parse(text);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('shape');
      state = sanitize(migrate(raw));
    } catch (e) {
      state = empty();
      if (e.message === 'newer-version') {
        readOnly = true;
        notice = 'Your saved data comes from a newer version of Flow. Reload to get the latest app. Nothing has been changed.';
      } else {
        try { adapter.write(BACKUP_KEY, text); } catch (err) { readOnly = true; }
        notice = 'Saved data could not be read. A recovery copy was kept, and you can download it in Settings.';
      }
    }
  }

  function emit() { listeners.forEach(function (fn) { fn(); }); }

  function save() {
    if (readOnly) return false;
    try { adapter.write(KEY, JSON.stringify(state)); return true; }
    catch (e) {
      memory[KEY] = JSON.stringify(state);
      if (OSF.onSaveError) OSF.onSaveError();
      return false;
    }
  }

  function log(type, text) {
    state.activity.unshift({ id: uid(), type: type, text: text.slice(0, 260), at: now() });
    state.activity.length = Math.min(state.activity.length, 100);
  }

  /* Every write goes through here. `fn` mutates state; return false to cancel. */
  function update(fn, silent) {
    if (fn(state, log) === false) return false;
    save();
    if (!silent) emit();
    return true;
  }

  function find(collection, itemId) {
    for (var i = 0; i < state[collection].length; i++) if (state[collection][i].id === itemId) return state[collection][i];
    return null;
  }

  var kinds = { tasks: clean.task, projects: clean.project, blocks: clean.block, goals: clean.goal, sessions: clean.session };
  var nouns = { tasks: 'task', projects: 'project', goals: 'goal' };

  /* Create or update one record. Returns the stored record, or null if invalid. */
  function put(collection, data) {
    var existing = data.id ? find(collection, data.id) : null;
    var merged = Object.assign({}, existing || {}, data);
    if (collection === 'tasks') merged.updatedAt = now();
    var record = kinds[collection](merged);
    if (!record) return null;
    update(function (s) {
      if (existing) s[collection][s[collection].indexOf(existing)] = record;
      else {
        s[collection].push(record);
        if (nouns[collection]) log(nouns[collection], 'Added ' + nouns[collection] + ' “' + (record.title || record.name) + '”');
      }
    });
    return record;
  }

  function remove(collection, itemId) {
    var item = find(collection, itemId);
    if (!item) return null;
    update(function (s) {
      s[collection].splice(s[collection].indexOf(item), 1);
      if (collection === 'tasks') {
        s.blocks.forEach(function (b) { if (b.taskId === itemId) b.taskId = null; });
        s.sessions.forEach(function (x) { if (x.taskId === itemId) x.taskId = null; });
        if (s.timer && s.timer.taskId === itemId) s.timer.taskId = null;
      }
      if (nouns[collection]) log(nouns[collection], 'Deleted ' + nouns[collection] + ' “' + (item.title || item.name) + '”');
    });
    return item;
  }

  function toggleTask(taskId) {
    var t = find('tasks', taskId);
    if (!t) return;
    update(function () {
      t.done = !t.done;
      t.completedAt = t.done ? now() : null;
      t.updatedAt = now();
      if (t.done) log('done', 'Completed “' + t.title + '”');
    });
  }

  /* Delete a project; its tasks are moved to `moveTo`, or left without a project. */
  function removeProject(projectId, moveTo) {
    var p = find('projects', projectId);
    if (!p) return;
    update(function (s) {
      s.tasks.forEach(function (t) { if (t.projectId === projectId) t.projectId = moveTo || null; });
      s.projects.splice(s.projects.indexOf(p), 1);
      log('project', 'Deleted project “' + p.name + '”');
    });
  }

  load();

  window.addEventListener('storage', function (e) {
    if (e.key === KEY || e.key === null) { load(); emit(); }
  });

  OSF.store = {
    PRIORITIES: PRIORITIES, COLORS: COLORS, VERSION: VERSION,
    get state() { return state; },
    get notice() { return notice; },
    uid: uid, isDate: isDate,
    subscribe: function (fn) { listeners.push(fn); },
    update: update, find: find, put: put, remove: remove,
    toggleTask: toggleTask, removeProject: removeProject,
    reload: function () { load(); },
    exportText: function () {
      return JSON.stringify({ app: 'Open Square Flow', exportedAt: now(), data: state }, null, 2);
    },
    /* Returns { data, counts } or throws an Error with a readable message. */
    parseImport: function (text) {
      var file;
      try { file = JSON.parse(text); } catch (e) { throw new Error('That file is not valid JSON.'); }
      var raw = file && file.app === 'Open Square Flow' ? file.data : null;
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tasks)) throw new Error('That is not an Open Square Flow backup.');
      try { raw = migrate(raw); } catch (e) { throw new Error('This backup was made by a newer version of Flow.'); }
      var data = sanitize(raw);
      data.settings.onboarded = true;
      data.timer = null;
      return { data: data, counts: { tasks: data.tasks.length, projects: data.projects.length, goals: data.goals.length, blocks: data.blocks.length, sessions: data.sessions.length } };
    },
    replace: function (data) { readOnly = false; state = data; save(); emit(); },
    clearAll: function () {
      adapter.clear(KEY); adapter.clear(BACKUP_KEY);
      readOnly = false; notice = null; state = empty(); emit();
    },
    recoveryText: function () { return adapter.read(BACKUP_KEY); }
  };
})();
