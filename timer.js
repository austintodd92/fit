/* Rest and hold timer: a small bar above the tab bar that counts down, beeps, and stays put when you switch tabs. */
(function () {
  'use strict';
  var st = null, timer = null, ac = null, wake = null, lastKey = '', bar = null;

  function $(id) { return document.getElementById(id); }
  function fmt(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
  function set(id, txt) { var e = $(id); if (e && e.textContent !== txt) e.textContent = txt; }

  // ---- sound: only makes noise when a beep plays, and lets music keep playing ----
  function audio() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!ac) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* ignore */ }
      ac = new C();
    }
    if (ac.state !== 'running' && ac.resume) { try { var p = ac.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ } }
    return ac;
  }
  function beep(freq, len, delay) {
    var a = audio();
    if (!a) return;
    var go = function () {
      var t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + len + 0.03);
    };
    if (a.state === 'running') { go(); return; }
    var done = false, once = function () { if (!done) { done = true; go(); } };
    try { var p = a.resume(); if (p && p.then) p.then(once, once); else once(); } catch (e) { once(); }
    setTimeout(once, 400);
  }
  function lock() {
    try {
      if (navigator.wakeLock && !wake) {
        navigator.wakeLock.request('screen').then(function (l) {
          if (!st) { l.release(); return; }
          wake = l; l.addEventListener('release', function () { wake = null; });
        }, function () {});
      }
    } catch (e) { /* ignore */ }
  }
  function unlock() { try { if (wake) wake.release(); } catch (e) { /* ignore */ } wake = null; }

  // ---- timing ----
  function phase() {
    var el = (Date.now() - st.startedAt) / 1000;
    if (el < st.prep) return { p: 'prep', left: st.prep - el, held: 0 };
    var held = el - st.prep;
    return { p: 'go', left: st.sec + st.extra - held, held: held };
  }

  function buttons() {
    if (st.kind === 'rest') {
      return '<button data-tact="minus" aria-label="15 seconds less">−15</button>' +
             '<button data-tact="plus" aria-label="15 seconds more">+15</button>' +
             '<button data-tact="stop" class="strong">Skip</button>';
    }
    return '<button data-tact="stop" class="strong">Stop</button>';
  }
  function ensureBar() {
    bar = $('timerBar');
    if (bar && !bar._wired) {
      bar._wired = true;
      bar.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-tact]') : null;
        if (!b) return;
        act(b.getAttribute('data-tact'));
      });
    }
    return bar;
  }

  function start(o) {
    stop(true);
    st = { kind: o.kind, label: o.label || '', prep: o.prep || 0, sec: o.sec, extra: 0, startedAt: Date.now(), onDone: o.onDone || null };
    lastKey = '';
    audio(); lock();
    if (ensureBar()) {
      bar.innerHTML = '<div class="tb-main"><span id="tbLabel"></span><span id="tbClock">0:00</span></div><div class="tb-btns">' + buttons() + '</div>';
      bar.hidden = false;
      document.body.classList.add('timing');
    }
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 250);
    tick();
  }
  function stop(silent) {
    if (timer) clearInterval(timer);
    timer = null; st = null;
    unlock();
    if (ensureBar()) { bar.hidden = true; bar.innerHTML = ''; }
    if (document.body && document.body.classList) document.body.classList.remove('timing');
  }
  function complete() {
    var cb = st.onDone, secs = Math.round(st.sec + st.extra), kind = st.kind;
    if (kind === 'hold') { beep(880, 0.2); beep(880, 0.2, 0.3); beep(1100, 0.35, 0.6); }
    else { beep(880, 0.25); beep(1100, 0.35, 0.35); }
    stop();
    if (cb) cb(secs, true);
  }
  function tick() {
    if (!st) return;
    var ph = phase();
    if (ph.p === 'go' && ph.left <= 0) { complete(); return; }
    var key = ph.p + ':' + (ph.left <= 3 ? Math.ceil(ph.left) : 'x');
    if (key !== lastKey) {
      var prevPhase = lastKey.split(':')[0];
      lastKey = key;
      if (ph.p === 'go' && prevPhase === 'prep') { beep(880, 0.2); beep(880, 0.2, 0.3); }
      else if (key.slice(-1) !== 'x') beep(660, 0.12);
    }
    var label = st.kind === 'rest' ? 'Rest' : (ph.p === 'prep' ? 'Get ready · ' : 'Hold · ') + st.label;
    set('tbLabel', label);
    set('tbClock', fmt(ph.left));
  }
  function act(name) {
    if (!st) return;
    if (name === 'plus') { st.extra += 15; tick(); return; }
    if (name === 'minus') {
      var ph = phase();
      st.extra = Math.max(st.extra - 15, -(st.sec - 5 - ph.held));   // never below 5 seconds left
      tick(); return;
    }
    if (name === 'stop') {
      var p = phase(), cb = st.onDone, held = Math.round(p.held), kind = st.kind;
      stop();
      if (kind === 'hold' && p.p === 'go' && held >= 3 && cb) cb(held, false);
    }
  }

  window.FitTimer = {
    start: start, stop: stop, active: function () { return st ? st.kind : null; },
    _tick: tick, _act: act, _state: function () { return st; }
  };
})();
