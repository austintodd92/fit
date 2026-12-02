/* Stretch tab: a guided daily routine with a timer, a streak, and a splits tracker. */
(function () {
  'use strict';
  var SL = window.FitStretchLogic, L = window.FitLogic;
  var A = null;
  var live = null;        // the routine in progress
  var finished = null;    // summary shown right after finishing
  var timer = null, ac = null, wake = null, lastCue = '';

  function S() { return A.state(); }
  function esc(s) { return A.esc(s); }
  function prefs() { var s = S(); return s.stretchPrefs || (s.stretchPrefs = { len: 'full', hold: 'auto' }); }
  function fmt(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2);
  }
  function set(id, txt) { var e = document.getElementById(id); if (e && e.textContent !== txt) e.textContent = txt; }

  // ---------- sound and screen ----------
  function audio() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!ac) ac = new C();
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
    if (a.state === 'running') go();
    else { try { var p = a.resume(); if (p && p.then) p.then(go, go); else go(); } catch (e) { go(); } setTimeout(function () {}, 0); }
  }
  function lockScreen() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* ignore */ }
    try {
      if (navigator.wakeLock && !wake) {
        navigator.wakeLock.request('screen').then(function (l) {
          if (!live) { l.release(); return; }
          wake = l;
          l.addEventListener('release', function () { wake = null; });
        }, function () {});
      }
    } catch (e) { /* ignore */ }
  }
  function unlockScreen() { try { if (wake) wake.release(); } catch (e) { /* ignore */ } wake = null; }

  // ---------- timer ----------
  function nowMs() { return live.pausedAt || Date.now(); }
  function elapsed() { return (nowMs() - live.startedAt - live.pausedTotal) / 1000; }
  function seek(sec) { live.startedAt = nowMs() - live.pausedTotal - sec * 1000; }

  function start() {
    var p = prefs(), done = (S().stretches || []).length;
    var segs = SL.buildSegments(p.len, done, p.hold);
    finished = null;
    live = { segs: segs, len: p.len, startedAt: Date.now(), pausedAt: 0, pausedTotal: 0 };
    lastCue = '';
    audio(); lockScreen();
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* ignore */ }
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 250);
    A.rerender();
  }
  function halt() {
    if (timer) clearInterval(timer);
    timer = null; live = null;
    unlockScreen();
  }
  function tick() {
    if (!live) return;
    var st = SL.stateAt(live.segs, elapsed());
    if (st.done) { finish(); return; }
    cues(st);
    update(st);
  }
  function cues(st) {
    var seg = st.seg, key = st.i + ':' + (seg.sec >= 10 && st.remaining <= 3 ? Math.ceil(st.remaining) : 'x');
    if (key === lastCue) return;
    var newSeg = String(lastCue).split(':')[0] !== String(st.i);
    lastCue = key;
    if (newSeg) {
      if (seg.kind === 'prep') beep(600, 0.25);
      else { beep(880, 0.2); if (seg.kind === 'hold') beep(880, 0.2, 0.3); }
    } else if (key.slice(-1) !== 'x') {
      beep(660, 0.12);
    }
  }
  function finish() {
    var min = Math.round(SL.totalSec(live.segs) / 60);
    var rec = { id: A.uid(), date: L.today(), len: live.len, min: min, at: Date.now() };
    var s = S();
    (s.stretches || (s.stretches = [])).push(rec);
    beep(880, 0.2); beep(1100, 0.2, 0.3); beep(1320, 0.3, 0.6);
    halt();
    finished = { min: min, streak: SL.streak(s.stretches, L.today()) };
    A.save(); A.rerender(); A.sync(300);
  }

  // ---------- screens ----------
  function ytLink(m) {
    return '<a class="yt" href="https://www.youtube.com/results?search_query=' + encodeURIComponent(m.yt) +
           '" target="_blank" rel="noopener">▶ Video</a>';
  }

  function renderLive() {
    var st = SL.stateAt(live.segs, elapsed()), seg = st.seg || live.segs[live.segs.length - 1];
    var m = SL.MOVES[seg.id];
    var phase = { prep: 'GET READY', hold: 'HOLD', move: 'MOVE' }[seg.kind];
    var tips = m.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    return '<section class="card live">' +
      '<div class="phase ' + (seg.kind === 'hold' ? 'run' : seg.kind === 'move' ? 'walk' : 'warm') + '" id="stPhase">' + phase + '</div>' +
      '<div class="clock" id="stClock">' + fmt(st.remaining) + '</div>' +
      '<h1 id="stName">' + esc(seg.name) + '</h1>' +
      '<div class="tmnow" id="stSide">' + esc(seg.side) + '&nbsp;</div>' +
      '<p id="stCue">' + esc(m.cue) + '</p>' +
      '<details class="tips"><summary>Form tips</summary><ul>' + tips + '</ul>' + ytLink(m) + '</details>' +
      '<div class="muted" id="stNext">&nbsp;</div>' +
      '<div class="bar"><span id="stBar" style="width:0%"></span></div>' +
      '<p class="muted small" id="stStep"></p>' +
      '<div class="row"><button class="btn block" data-act="sxback">Back</button>' +
      '<button class="btn block" data-act="sxpause" id="stPause">' + (live.pausedAt ? 'Resume' : 'Pause') + '</button>' +
      '<button class="btn block" data-act="sxskip">Skip</button></div>' +
      '<button class="btn ghost danger block" data-act="sxend">End routine</button></section>';
  }
  function update(st) {
    if (!live || !st.seg) return;
    var seg = st.seg, m = SL.MOVES[seg.id];
    set('stPhase', { prep: 'GET READY', hold: 'HOLD', move: 'MOVE' }[seg.kind]);
    var ph = document.getElementById('stPhase');
    if (ph) ph.className = 'phase ' + (seg.kind === 'hold' ? 'run' : seg.kind === 'move' ? 'walk' : 'warm');
    set('stClock', fmt(st.remaining));
    set('stName', seg.name);
    set('stSide', seg.side || ' ');
    set('stCue', m.cue);
    var nx = st.next;
    set('stNext', nx ? 'Next: ' + nx.name + (nx.side ? ' · ' + nx.side : '') + (nx.kind === 'prep' ? '' : '') : 'Last one');
    var bar = document.getElementById('stBar');
    if (bar) bar.style.width = Math.min(100, st.elapsed / st.total * 100).toFixed(1) + '%';
    set('stStep', fmt(st.total - st.elapsed) + ' left in total');
    var pb = document.getElementById('stPause');
    if (pb) pb.textContent = live.pausedAt ? 'Resume' : 'Pause';
  }

  function seg(items, cur, act) {
    return '<div class="seg" role="group">' + items.map(function (it) {
      return '<button class="' + (String(cur) === it[0] ? 'on' : '') + '" data-act="' + act + '" data-val="' + it[0] + '">' + esc(it[1]) + '</button>';
    }).join('') + '</div>';
  }

  function flexCard() {
    var list = (S().flex || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    var h = '<section class="card"><h2>Splits tracker</h2>' +
      '<p class="muted small">Measure how many inches your hips are above the floor in each split. 0 means you are all the way down. Check about once a week, after warming up.</p>' +
      '<div class="grid3"><label class="tmf"><span>Front split, left leg forward</span><input class="field" id="stFl" type="number" inputmode="decimal" step="0.5" min="0" placeholder="inches"></label>' +
      '<label class="tmf"><span>Front split, right leg forward</span><input class="field" id="stFr" type="number" inputmode="decimal" step="0.5" min="0" placeholder="inches"></label>' +
      '<label class="tmf"><span>Middle split (straddle)</span><input class="field" id="stMid" type="number" inputmode="decimal" step="0.5" min="0" placeholder="inches"></label></div>' +
      '<button class="btn block" data-act="sxflex">Save today</button>';
    var rows = [['fl', 'Front, left'], ['fr', 'Front, right'], ['mid', 'Middle']].map(function (k) {
      var c = SL.flexChange(S().flex, k[0]);
      if (!c) return '';
      return '<div class="wrow"><span>' + k[1] + '</span><span>' + c.first + '" → <b>' + c.last + '"</b> <span class="muted small">(' +
             (c.delta === 0 ? 'no change' : (c.delta < 0 ? c.delta + '" closer' : '+' + c.delta + '" farther')) + ')</span></span></div>';
    }).join('');
    if (rows) h += '<div class="stack">' + rows + '</div>';
    if (list.length) {
      h += '<details><summary class="muted small">History</summary>' + list.slice(0, 12).map(function (e) {
        var bits = [];
        if (typeof e.fl === 'number') bits.push('L ' + e.fl + '"');
        if (typeof e.fr === 'number') bits.push('R ' + e.fr + '"');
        if (typeof e.mid === 'number') bits.push('middle ' + e.mid + '"');
        return '<div class="wrow"><span>' + esc(A.shortDate(e.date)) + '</span><span>' + bits.join(' · ') +
               ' <button class="btn sm ghost" data-act="sxflexdel" data-id="' + esc(e.id) + '" aria-label="Delete entry">✕</button></span></div>';
      }).join('') + '</details>';
    }
    return h + '</section>';
  }

  function minsOf(len, done, hold) { return Math.round(SL.totalSec(SL.buildSegments(len, done, hold)) / 60); }

  function renderIdle() {
    var p = prefs(), s = S(), done = (s.stretches || []).length;
    var segs = SL.buildSegments(p.len, done, p.hold), mins = Math.round(SL.totalSec(segs) / 60);
    var today = L.today(), n = SL.streak(s.stretches, today), week = SL.last7(s.stretches, today);
    var r = SL.ROUTINES[p.len] || SL.ROUTINES.full;
    var h = '';
    if (finished) {
      h += '<section class="card live"><div class="eyebrow">DONE</div><h1>Nice work</h1><p>' + finished.min +
           ' minutes of stretching. Streak: <b>' + finished.streak + ' day' + (finished.streak === 1 ? '' : 's') + '</b>.</p>' +
           '<button class="btn block" data-act="sxdone">Close</button></section>';
    }
    h += '<section class="card"><div class="eyebrow">DAILY STRETCH</div><h1>' + esc(r.name) + ' routine · about ' + mins + ' min</h1>' +
      '<p class="muted">' + esc(r.blurb) + '</p>' +
      '<div class="dots" aria-label="Last 7 days">' + week.map(function (d) {
        return '<span class="dot' + (d.done ? ' on' : '') + '" title="' + esc(d.date) + '"></span>';
      }).join('') + '<span class="muted small">' + (n ? n + '-day streak' : 'No streak yet') + '</span></div>' +
      seg([['quick', 'Quick (' + minsOf('quick', done, p.hold) + ' min)'], ['full', 'Full (' + minsOf('full', done, p.hold) + ' min)']], p.len, 'sxlen') +
      '<p class="muted small">Hold time</p>' +
      seg([['auto', 'Auto ' + SL.holdFor(done, 'auto') + 's'], ['30', '30s'], ['45', '45s'], ['60', '60s']], p.hold, 'sxhold') +
      '<button class="btn primary block" data-act="sxstart">Start stretching</button>' +
      '<p class="muted small">Auto starts at 30 seconds and adds 5 seconds after every 10 finished routines, up to 40. Longer holds like 60 seconds suit the inner thighs and hamstrings once you are comfortable.</p></section>';

    h += '<section class="card"><h2>In this routine</h2><ul class="plist">' + r.ids.map(function (id) {
      var m = SL.MOVES[id];
      return '<li><span>' + esc(m.name) + ' ' + ytLink(m) + '</span><span class="meta">' + esc(m.focus) + (m.sides === 2 ? ' · each side' : '') + '</span></li>';
    }).join('') + '</ul></section>';

    h += flexCard();

    h += '<section class="card"><h2>How to get your splits</h2><ul class="tipslist">' +
      '<li>Warm up first. The routine starts with easy movement before any holding.</li>' +
      '<li>Stretch to a mild pull, about 5 out of 10. A sharp or pinching feeling means back off.</li>' +
      '<li>Daily is fine. Splits usually take many months, so judge progress over weeks, not days.</li>' +
      '<li>Tip: for hamstrings and inner thighs, gently push into the floor or your hands for 5 seconds, relax, then ease a little deeper. This often helps you go further.</li>' +
      '<li>For dancing: hip openers, hamstrings and upper-back rotation help most with extensions and body movement. Go easy on your shoulders.</li>' +
      '<li>Sore the next day is normal. Joint pain, numbness or tingling is not. Stop and rest.</li></ul></section>';
    return h;
  }

  function render() { return live ? renderLive() : renderIdle(); }
  function afterRender() { if (live) update(SL.stateAt(live.segs, elapsed())); }

  // ---------- actions ----------
  function act(name, d) {
    var p = prefs(), s = S();
    switch (name) {
      case 'sxlen': p.len = d.val; A.save(); A.rerender(true); return;
      case 'sxhold': p.hold = d.val; A.save(); A.rerender(true); return;
      case 'sxstart': start(); return;
      case 'sxpause':
        if (!live) return;
        if (live.pausedAt) { live.pausedTotal += Date.now() - live.pausedAt; live.pausedAt = 0; lockScreen(); }
        else live.pausedAt = Date.now();
        update(SL.stateAt(live.segs, elapsed()));
        return;
      case 'sxskip': {
        if (!live) return;
        var st = SL.stateAt(live.segs, elapsed());
        seek(SL.startOf(live.segs, st.i + 1) + 0.01); lastCue = ''; tick(); return;
      }
      case 'sxback': {
        if (!live) return;
        var st2 = SL.stateAt(live.segs, elapsed());
        seek(SL.startOf(live.segs, SL.prevStretchStart(live.segs, st2.i)) + 0.01); lastCue = '';
        update(SL.stateAt(live.segs, elapsed())); return;
      }
      case 'sxend':
        if (confirm('End this routine? It will not count toward your streak.')) { halt(); A.rerender(); }
        return;
      case 'sxdone': finished = null; A.rerender(true); return;
      case 'sxflex': {
        var vals = { fl: 'stFl', fr: 'stFr', mid: 'stMid' }, rec = { id: A.uid(), date: L.today(), at: Date.now() }, any = false;
        Object.keys(vals).forEach(function (k) {
          var v = parseFloat(document.getElementById(vals[k]).value);
          if (v >= 0 && v <= 40) { rec[k] = Math.round(v * 2) / 2; any = true; }
        });
        if (!any) { A.toast('Enter at least one distance in inches'); return; }
        (s.flex || (s.flex = [])).push(rec);
        A.save(); A.rerender(true); A.toast('Saved'); A.sync(300); return;
      }
      case 'sxflexdel':
        s.flex = (s.flex || []).filter(function (e) { return e.id !== d.id; });
        s.tomb = (s.tomb || []).concat([d.id]);
        A.save(); A.rerender(true); A.sync(300); return;
    }
  }

  window.FitStretchUI = {
    init: function (app) { A = app; },
    render: render, afterRender: afterRender, act: act,
    isLive: function () { return !!live; },
    _tick: tick, _live: function () { return live; }
  };
})();
