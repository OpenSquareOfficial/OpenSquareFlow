/* Focus timer engine. Time is derived from a saved end timestamp, so it stays
   correct across pages, background tabs, sleep and reloads. */
(function () {
  'use strict';
  var OSF = window.OSF, store = OSF.store, D = OSF.date, ui = OSF.ui;
  var baseTitle = 'Open Square Flow';
  var audio = null;

  function seconds(mode) { return store.state.settings.focus[mode] * 60; }
  function fresh(mode, keep) {
    var t = keep || {};
    return { mode: mode, status: 'idle', duration: seconds(mode), remaining: seconds(mode), endsAt: 0, startedAt: null, label: t.label || '', taskId: t.taskId || null, cycle: t.cycle || 0 };
  }
  function current() {
    var t = store.state.timer;
    if (!t) return fresh('work');
    /* An idle timer follows the latest durations from Settings. */
    if (t.status === 'idle' && t.duration !== seconds(t.mode)) return fresh(t.mode, t);
    return t;
  }
  function remaining() {
    var t = current();
    return t.status === 'running' ? Math.max(0, Math.ceil((t.endsAt - Date.now()) / 1000)) : t.remaining;
  }
  function set(t) { store.update(function (s) { s.timer = t; }); tick(); }

  function record(s, log, t, spent, completed, endedAt) {
    if (t.mode !== 'work' || spent < 60) return;
    var task = t.taskId && store.find('tasks', t.taskId);
    var start = t.startedAt || new Date(endedAt - spent * 1000).toISOString();
    s.sessions.push({ id: store.uid(), start: start, seconds: spent, label: t.label, taskId: task ? task.id : null, completed: completed });
    var what = t.label || (task && task.title);
    log('focus', 'Focused for ' + D.dur(spent) + (what ? ' on “' + what + '”' : ''));
  }
  function nextAfter(t) {
    var cycle = t.cycle + (t.mode === 'work' ? 1 : 0);
    var mode = t.mode !== 'work' ? 'work' : (cycle % store.state.settings.focus.every === 0 ? 'long' : 'short');
    var n = fresh(mode, t);
    n.cycle = cycle;
    return n;
  }

  function chime() {
    if (!store.state.settings.sound || !audio) return;
    try {
      [0, 0.22, 0.44].forEach(function (at, i) {
        var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
        o.frequency.value = [660, 784, 988][i];
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.55);
      });
    } catch (e) { /* sound is optional */ }
  }
  function announce(message) {
    ui.toast(message);
    chime();
    if (store.state.settings.notifications && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification(baseTitle, { body: message }); } catch (e) { /* some mobile browsers disallow this */ }
    }
  }

  function complete() {
    store.reload(); /* another tab may already have finished this session */
    var t = store.state.timer;
    if (!t || t.status !== 'running' || t.endsAt > Date.now()) return;
    store.update(function (s, log) {
      record(s, log, t, t.duration, true, t.endsAt);
      s.timer = nextAfter(t);
    });
    announce(t.mode === 'work' ? 'Focus session finished. Time for a break.' : 'Break over. Ready for the next session.');
  }

  function paint() {
    var t = current(), left = remaining();
    var text = D.pad(Math.floor(left / 60)) + ':' + D.pad(left % 60);
    var frac = t.duration ? 1 - left / t.duration : 0;
    ui.$$('[data-timer-text]').forEach(function (el) { el.textContent = text; });
    ui.$$('[data-timer-ring]').forEach(function (el) { el.style.strokeDashoffset = String(100 - frac * 100); });
    ui.$$('[data-timer-chip]').forEach(function (el) { el.hidden = t.status === 'idle'; });
    document.title = t.status === 'running' ? text + ' · ' + (t.mode === 'work' ? 'Focus' : 'Break') : (OSF.pageTitle ? OSF.pageTitle + ' · ' + baseTitle : baseTitle);
  }
  function tick() {
    var t = current();
    if (t.status === 'running' && t.endsAt <= Date.now()) { complete(); }
    paint();
  }

  OSF.timer = {
    current: current, remaining: remaining, paint: paint,
    start: function () {
      var t = Object.assign({}, current());
      if (t.status === 'running') return;
      try { /* created on a user gesture so the chime is allowed to play */
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) { audio = audio || new Ctx(); audio.resume(); }
      } catch (e) { audio = null; }
      if (t.status === 'idle') t.startedAt = new Date().toISOString();
      t.status = 'running';
      t.endsAt = Date.now() + t.remaining * 1000;
      set(t);
    },
    pause: function () {
      var t = Object.assign({}, current());
      if (t.status !== 'running') return;
      t.remaining = remaining(); t.status = 'paused'; t.endsAt = 0;
      set(t);
    },
    reset: function () { set(fresh(current().mode, current())); },
    /* End now, keeping the focus time already spent. */
    finish: function () {
      var t = current(), spent = t.duration - remaining();
      store.update(function (s, log) {
        record(s, log, t, spent, false, Date.now());
        s.timer = nextAfter(t);
      });
      tick();
      ui.toast(t.mode === 'work' ? (spent >= 60 ? 'Saved ' + D.dur(spent) + ' of focus' : 'Under a minute, so nothing was saved') : 'Break skipped');
    },
    setMode: function (mode) { set(fresh(mode, current())); },
    setMeta: function (key, value) {
      var t = Object.assign({}, current());
      t[key] = value;
      store.update(function (s) { s.timer = t; }, true);
    },
    init: function () {
      setInterval(tick, 500);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
      tick();
    }
  };
})();
