/* Run tab: live interval timer with sound cues, GPS distance, treadmill mode, effort check-in.
   Timing uses wall-clock timestamps, so it stays correct even if the phone throttles this page. */
(function () {
  'use strict';
  var RL = window.FitRunLogic, L = window.FitLogic;
  var A = null;                                   // bridge to app.js, set by init()
  var clock = function () { return Date.now(); };  // replaceable in tests

  var run = null;        // the live run, or null
  var fin = null;        // the end-of-run form, or null
  var pick = null;       // level chosen by hand
  var dropOpen = false;  // is the in-run progress panel expanded
  var dropHtmlLast = '';
  var lastSaved = null;  // summary shown after saving
  var timer = null, ac = null, wake = null;
  var gps = { id: null, status: 'off', acc: null };

  function esc(s) { return A.esc(s); }
  function prefs() {
    var S = A.state();
    if (!S.runPrefs) S.runPrefs = { mode: 'outdoor', cue: 'beep' };
    return S.runPrefs;
  }
  function suggestion() { return RL.suggestLevel(A.state().runProg, L.today()); }

  // ---------- sound ----------
  // 'mix' lets music keep playing but follows the iPhone silent switch; 'loud' plays even on silent.
  function sessionType() {
    try { if (navigator.audioSession) navigator.audioSession.type = prefs().sound === 'loud' ? 'playback' : 'ambient'; } catch (e) { /* not supported */ }
  }
  function audio() {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    if (!ac) ac = new C();
    return ac;
  }
  // Run fn once the audio context is really running, so a beep is never scheduled into silence.
  function whenReady(fn) {
    var a = audio();
    if (!a) return;
    if (a.state === 'running') { fn(a); return; }
    var done = false, go = function () { if (!done) { done = true; fn(a); } };
    try { var p = a.resume(); if (p && p.then) p.then(go, go); else go(); } catch (e) { go(); }
    setTimeout(go, 400);
  }
  var susT = null;
  function releaseSoon(ms) {
    if (susT) clearTimeout(susT);
    susT = setTimeout(function () { try { if (ac && ac.suspend) { var p = ac.suspend(); if (p && p.catch) p.catch(function () {}); } } catch (e) { /* ignore */ } }, ms);
  }
  function primeAudio() { whenReady(function () { releaseSoon(300); }); }   // unlock on the tap, then let go
  function beep(freq, len, delay, vol) {
    whenReady(function (a) {
      releaseSoon((delay + len) * 1000 + 250);
      var t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.6, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g);
      g.connect(a.destination);
      o.start(t);
      o.stop(t + len + 0.03);
    });
  }
  function say(text) {
    try {
      if (window.speechSynthesis) {
        var u = new SpeechSynthesisUtterance(text);
        u.rate = 1.05;
        try { if (navigator.audioSession && prefs().sound !== 'loud') navigator.audioSession.type = 'auto'; } catch (e) { /* ignore */ }
        u.onend = u.onerror = function () { sessionType(); };
        window.speechSynthesis.speak(u);
      }
    } catch (e) { /* voice not available */ }
  }
  var SAY = { warm: 'Warm up', run: 'Run', walk: 'Walk', cool: 'Cool down' };
  function tmSay(i) {
    if (!run || run.mode !== 'treadmill' || !run.tm || !run.plan.segs[i]) return '';
    var x = RL.tmForSeg(run.plan.segs[i], run.tm);
    return ', ' + x.mph.toFixed(1) + ' miles per hour' + (x.inc > 0 ? ', incline ' + x.inc : ', flat');
  }
  function playCue(c, st) {
    var mode = prefs().cue;
    if (mode === 'off') return;
    if (c.name === 'tick') {
      beep(880, 0.12, 0, 0.5);
    } else if (c.name === 'go') {
      if (c.type === 'run') { beep(1000, 0.14, 0); beep(1000, 0.14, 0.2); beep(1500, 0.3, 0.4); }
      else { beep(1300, 0.14, 0); beep(900, 0.14, 0.2); beep(600, 0.3, 0.4); }
      if (mode === 'both') setTimeout(function () { say(SAY[c.phase] + (st ? tmSay(st.i) : '')); }, 800);   // after the beeps, so speech cannot cut them off
    } else if (c.name === 'finish') {
      beep(900, 0.15, 0); beep(1200, 0.15, 0.2); beep(1600, 0.4, 0.4);
      if (mode === 'both') setTimeout(function () { say('Done. Great work.'); }, 800);
    }
  }
  function testSound() {
    sessionType();
    // beeps only (voice is what most often pauses music on iPhone), then release audio so music can carry on
    var keep = prefs().cue;
    if (keep === 'both') prefs().cue = 'beep';
    playCue({ name: 'go', type: 'run', phase: 'run' });
    setTimeout(function () { playCue({ name: 'go', type: 'walk', phase: 'walk' }); }, 1100);
    prefs().cue = keep;
    setTimeout(function () { if (!run && ac && ac.close) { try { ac.close(); } catch (e) { /* ignore */ } ac = null; } }, 2400);
    A.toast('Playing beeps only (' + (prefs().sound === 'loud' ? 'Loud mode' : 'Mix mode') + ')');
  }

  // ---------- screen and GPS ----------
  function lockScreen() {
    if (wake) return;
    try {
      if (navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request('screen').then(function (l) {
          if (!run) { l.release(); return; }     // the run ended before the lock arrived
          wake = l;
          l.addEventListener('release', function () { wake = null; });
        }).catch(function () { wake = null; });
      }
    } catch (e) { /* not supported */ }
  }
  function unlockScreen() {
    try { if (wake) wake.release(); } catch (e) { /* ignore */ }
    wake = null;
  }
  function startGPS() {
    stopGPS();
    if (!navigator.geolocation) { gps.status = 'unavailable'; return; }
    gps.status = 'searching';
    gps.id = navigator.geolocation.watchPosition(onFix, onGpsErr, { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 });
  }
  function stopGPS() {
    if (gps.id != null && navigator.geolocation) navigator.geolocation.clearWatch(gps.id);
    gps.id = null;
  }
  function onFix(pos) {
    var c = pos.coords;
    gps.acc = c.accuracy;
    if (!run || run.pausedAt || run.mode !== 'outdoor') { gps.status = c.accuracy <= 30 ? 'ok' : 'weak'; return; }
    var r = RL.addFix(run.track, { lat: c.latitude, lon: c.longitude, acc: c.accuracy, t: pos.timestamp || clock() });
    gps.status = r === 'inaccurate' ? 'weak' : 'ok';
  }
  function onGpsErr(e) { gps.status = e && e.code === 1 ? 'denied' : 'searching'; }

  // ---------- run lifecycle ----------
  function elapsed() {
    return Math.max(0, ((run.pausedAt || clock()) - run.startedAt - run.pausedTotal) / 1000);
  }
  function planFor(level, custom) {
    return level ? RL.levelPlan(level) : RL.customPlan(custom.run, custom.walk, custom.reps);
  }

  function startRun(opts) {
    if (run) return;
    var p = prefs();
    run = { startedAt: clock(), pausedTotal: 0, pausedAt: null, mode: p.mode,
            level: opts.level || null, custom: opts.custom || null,
            plan: planFor(opts.level, opts.custom), track: RL.newTrack(), last: null, ck: 0,
            segDist: [], skipped: {}, lastDist: 0 };
    run.tm = RL.tmTargets(run.level || 4, p.tread);
    sessionType(); primeAudio(); lockScreen(); calmKeyboard();
    if (run.mode === 'outdoor') startGPS(); else gps.status = 'off';
    begin();
  }
  function begin() {
    tick();
    if (!timer) timer = setInterval(tick, 250);
    A.rerender();
  }

  // Credit distance walked since the last tick to the interval we are in.
  function trackSeg(st) {
    var d = run.track.dist - (run.lastDist || 0);
    run.lastDist = run.track.dist;
    if (d > 0) {
      var i = st.done ? run.plan.segs.length - 1 : st.i;
      run.segDist[i] = (run.segDist[i] || 0) + d;
    }
  }

  function tick() {
    if (!run) return;
    var st = RL.stateAt(run.plan.segs, elapsed());
    trackSeg(st);
    if (!run.pausedAt) {
      RL.cues(run.last, st).forEach(function (c) { playCue(c, st); });
      run.last = st;
      if (st.done) { finishRun(true); return; }
    } else if (!run.last) {
      run.last = st;
    }
    updateLive(st);
    checkpoint();
  }

  // Save a restore point every few seconds, so a reload mid-run can pick up where it left off.
  function checkpoint() {
    if (!run) return;
    var n = clock();
    if (n - run.ck < 5000) return;
    run.ck = n;
    A.state().activeRun = { startedAt: run.startedAt, pausedTotal: run.pausedTotal, pausedAt: run.pausedAt,
                            mode: run.mode, level: run.level, custom: run.custom, dist: run.track.dist,
                            savedAt: n, elapsedAtSave: elapsed(), segDist: run.segDist, skipped: run.skipped, tm: run.tm };
    A.save();
  }

  function haltRun() {
    if (timer) { clearInterval(timer); timer = null; }
    stopGPS();
    unlockScreen();
    run = null;
  }
  function finishRun(completed) {
    var el = Math.min(elapsed(), run.plan.totalSec);
    fin = { run: { mode: run.mode, level: run.level, custom: run.custom, plan: run.plan },
            completed: completed, elapsed: el, meters: run.track.dist, reason: null, rpe: null, tm: '',
            tmT: run.tm, tmEst: run.mode === 'treadmill' ? RL.estMiles(run.plan.segs, el, run.tm) : null };
    haltRun();
    A.rerender();
  }

  function togglePause() {
    if (!run) return;
    if (run.pausedAt) {
      run.pausedTotal += clock() - run.pausedAt;
      run.pausedAt = null;
      RL.resetAnchor(run.track);
      lockScreen();
    } else {
      run.pausedAt = clock();
    }
    run.ck = 0;
    checkpoint();
    tick();
  }
  function skip() {
    if (!run || run.pausedAt) return;
    var st = RL.stateAt(run.plan.segs, elapsed());
    if (st.done) return;
    run.skipped[st.i] = true;
    run.startedAt -= st.remaining * 1000;
    tick();
  }

  function resumeFromCheckpoint() {
    var cp = A.state().activeRun;
    if (!cp || run) return;
    run = { startedAt: cp.startedAt, pausedTotal: cp.pausedTotal || 0, pausedAt: cp.pausedAt || null,
            mode: cp.mode, level: cp.level, custom: cp.custom, plan: planFor(cp.level, cp.custom),
            track: { dist: cp.dist || 0, last: null }, last: null, ck: 0,
            segDist: cp.segDist || [], skipped: cp.skipped || {}, lastDist: cp.dist || 0,
            tm: cp.tm || RL.tmTargets(cp.level || 4, prefs().tread) };
    run.last = RL.stateAt(run.plan.segs, elapsed());   // no cue for a moment already in progress
    sessionType(); primeAudio(); lockScreen(); calmKeyboard();
    if (run.mode === 'outdoor') startGPS(); else gps.status = 'off';
    begin();
  }
  function endFromCheckpoint() {
    var cp = A.state().activeRun;
    if (!cp) return;
    var plan = planFor(cp.level, cp.custom), el = Math.min(cp.elapsedAtSave || 0, plan.totalSec);
    fin = { run: { mode: cp.mode, level: cp.level, custom: cp.custom, plan: plan },
            completed: el >= plan.totalSec - 5, elapsed: el, meters: cp.dist || 0, reason: null, rpe: null, tm: '',
            tmT: cp.tm || null, tmEst: cp.mode === 'treadmill' && cp.tm ? RL.estMiles(plan.segs, el, cp.tm) : null };
    A.rerender();
  }

  function stashTm() {
    var e = document.getElementById('runTmMi');
    if (e && fin) { if (e.value !== fin.tm) fin.tmTouched = true; fin.tm = e.value; }
  }
  function saveFinish() {
    var S = A.state(), f = fin, today = L.today();
    stashTm();
    if (f.completed && f.rpe == null) { A.toast('Pick how hard it felt'); return; }
    if (!f.completed && !f.reason) { A.toast('Tell me why you stopped'); return; }
    var miles = null;
    if (f.run.mode === 'outdoor') {
      if (f.meters >= 30) miles = RL.milesOf(f.meters);
    } else {
      var v = parseFloat(f.tm);
      if (v > 0 && v < 60) miles = v;
    }
    var fraction = f.run.plan.totalSec ? Math.min(1, f.elapsed / f.run.plan.totalSec) : 0;
    var ev = RL.evaluateRun(S.runProg, { level: f.run.level, completed: f.completed, fraction: fraction,
                                          reason: f.reason, rpe: f.rpe }, today);
    ev.prog.at = clock();
    S.runProg = ev.prog;
    S.runs.unshift({ id: A.uid(), date: today, mode: f.run.mode, level: f.run.level, custom: f.run.custom,
                     plannedSec: f.run.plan.totalSec, durationSec: Math.round(f.elapsed),
                     distanceMi: miles == null ? null : Math.round(miles * 100) / 100,
                     completed: f.completed, reason: f.reason, rpe: f.rpe, finishedAt: clock() });
    if (f.run.mode === 'treadmill' && f.tmT) {
      S.runs[0].runMph = f.tmT.runMph; S.runs[0].runInc = f.tmT.runInc;
    }
    S.activeRun = null;
    fin = null; pick = null;
    lastSaved = { note: ev.note, result: ev.result };
    A.save();
    A.rerender();
    A.sync(300);
  }

  // ---------- rendering ----------
  function seg(cols, items, cur, action) {
    return '<div class="seg" style="grid-template-columns:repeat(' + cols + ',1fr)">' + items.map(function (it) {
      return '<button class="' + (cur === it[0] ? 'on' : '') + '" data-act="' + action + '" data-val="' + it[0] + '">' + esc(it[1]) + '</button>';
    }).join('') + '</div>';
  }

  function weekLine() {
    var S = A.state(), wk = L.weekStart(L.today()), n = 0, sec = 0, mi = 0;
    (S.runs || []).forEach(function (r) {
      if (L.weekStart(r.date) === wk) { n++; sec += r.durationSec || 0; mi += r.distanceMi || 0; }
    });
    if (!n) return '';
    return '<p class="muted small">This week: ' + n + ' run' + (n > 1 ? 's' : '') + ' · ' + Math.round(sec / 60) + ' min' +
           (mi > 0 ? ' · ' + mi.toFixed(1) + ' mi' : '') + '</p>';
  }

  function recentRuns() {
    var S = A.state(), runs = (S.runs || []).slice(0, 8);
    if (!runs.length) return '';
    return '<section class="card"><h2>Recent runs</h2>' + runs.map(function (r) {
      var bits = [RL.fmtTime(r.durationSec)];
      if (r.distanceMi) bits.push(r.distanceMi.toFixed(2) + ' mi');
      if (r.distanceMi && r.durationSec) bits.push(RL.fmtPace(r.durationSec / r.distanceMi) + '/mi');
      if (r.runMph) bits.push(r.runMph.toFixed(1) + ' mph' + (r.runInc ? ' @ ' + r.runInc + '%' : ''));
      if (r.rpe) bits.push('effort ' + r.rpe);
      return '<div class="wrow"><div><b>' + esc(A.shortDate(r.date)) + ' · ' + (r.level ? 'Level ' + r.level : 'Custom') +
             (r.completed ? '' : ' (stopped early)') + '</b><br><span class="muted small">' +
             (r.mode === 'outdoor' ? 'Outdoor' : 'Treadmill') + ' · ' + esc(bits.join(' · ')) + '</span></div></div>';
    }).join('') + '</section>';
  }

  function tmCard(level, p) {
    var t = p.tread || {}, x = RL.tmTargets(level, t);
    function f(key, label, ph) {
      return '<label class="tmf"><span>' + label + '</span><input class="field" id="tm_' + key + '" type="number" inputmode="decimal" step="0.1" placeholder="' + ph +
             '" value="' + esc(t[key] == null ? '' : t[key]) + '" aria-label="' + label + '"></label>';
    }
    return '<div class="tmcard"><h2>Treadmill targets</h2>' +
      '<p class="small">Run <b>' + RL.fmtTm({ mph: x.runMph, inc: x.runInc }) + '</b> <span class="muted">(' + RL.mphPace(x.runMph) + ' /mi)</span><br>' +
      'Walk <b>' + RL.fmtTm({ mph: x.walkMph, inc: x.walkInc }) + '</b></p>' +
      '<div class="grid2">' + f('run', 'Run speed (mph)', String(x.runMph)) + f('runInc', 'Run incline (%)', String(x.runInc)) +
      f('walk', 'Walk speed (mph)', String(x.walkMph)) + f('walkInc', 'Walk incline (%)', String(x.walkInc)) + '</div>' +
      '<p class="muted small">Starting suggestions, easy for this level. Type your own and they are remembered. The app calls out each change and estimates your distance from these speeds.</p></div>';
  }
  function stashTread() {
    if (!document.getElementById('tm_run')) return;
    var p = prefs(), t = p.tread || (p.tread = {});
    ['run', 'runInc', 'walk', 'walkInc'].forEach(function (k) {
      var e = document.getElementById('tm_' + k);
      if (e) t[k] = e.value;
    });
    A.save();
  }

  function renderIdle() {
    var S = A.state(), p = prefs(), sug = suggestion();
    var level = pick || sug.level, plan = RL.levelPlan(level), h = '';
    if (lastSaved) {
      h += '<section class="card summary"><div class="eyebrow">Run saved</div><p><b>' + esc(lastSaved.note) + '</b></p>' +
           '<button class="btn block" data-act="runsummary">Done</button></section>';
    }
    if (S.activeRun) {
      var started = new Date(S.activeRun.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      h += '<section class="card"><div class="eyebrow">Run in progress</div><h2>A run from ' + esc(started) + ' is still open</h2>' +
           '<p class="muted small">The clock kept going while the app was closed. Distance covered in that time is not counted.</p>' +
           '<div class="stack"><button class="btn primary block" data-act="runresume">Resume run</button>' +
           '<div class="grid2"><button class="btn" data-act="runresumesave">End and save</button>' +
           '<button class="btn ghost danger" data-act="runresumedrop">Discard</button></div></div></section>';
    }
    h += '<section class="card"><div class="eyebrow">Next run</div><h1>Level ' + level + '</h1>' +
         '<p class="muted">' + esc(plan.desc) + ' · about ' + Math.round(plan.totalSec / 60) + ' min</p>';
    if (!pick && sug.eased) h += '<span class="badge warn">Eased back after ' + sug.gap + ' days away</span>';
    h += '<ul class="plist"><li><span>Warm-up walk</span><span class="meta">' + RL.fmtMin(RL.WARM) + '</span></li>' +
         '<li><span>Intervals</span><span class="meta">' + esc(plan.desc) + '</span></li>' +
         '<li><span>Cool-down walk</span><span class="meta">' + RL.fmtMin(RL.COOL) + '</span></li></ul>' +
         '<div class="grid2"><button class="btn sm" data-act="runlvl" data-d="-1">− Easier</button>' +
         '<button class="btn sm" data-act="runlvl" data-d="1">Harder +</button></div>' +
         seg(2, [['outdoor', 'Outdoor (GPS)'], ['treadmill', 'Treadmill']], p.mode, 'runmode') +
         (p.mode === 'treadmill' ? tmCard(level, p) : '') +
         seg(3, [['beep', 'Beeps'], ['both', 'Beeps + voice'], ['off', 'Silent']], p.cue, 'runcue') +
         seg(2, [['mix', 'Mix with music'], ['loud', 'Loud, even on silent']], p.sound || 'mix', 'runsound') +
         '<button class="btn primary block" data-act="runstart">Start run</button>' +
         '<div class="stack" style="margin-top:10px"><button class="btn block" data-act="runtest">Test sound</button>' +
         '<p class="muted small">Heard the voice but no beeps? Your iPhone\'s silent switch mutes beeps in Mix mode. Flip the ringer on, or pick Loud (it may pause your music).</p>' +
         '<p class="muted small">' + (('audioSession' in navigator)
           ? 'This browser can mix the cues with your music. Start your music first, then test.'
           : 'Mixing with music is not confirmed on this browser. Start your music, tap Test sound, and check that it keeps playing.') +
         '</p></div>' + weekLine() + '</section>';
    h += '<section class="card"><details><summary><b>Custom intervals</b></summary>' +
         '<div class="inline3"><input class="field" id="rcRun" type="number" inputmode="decimal" step="0.25" placeholder="Run min" aria-label="Run minutes">' +
         '<input class="field" id="rcWalk" type="number" inputmode="decimal" step="0.25" placeholder="Walk min" aria-label="Walk minutes">' +
         '<input class="field" id="rcReps" type="number" inputmode="numeric" placeholder="Rounds" aria-label="Rounds"></div>' +
         '<button class="btn block" data-act="runstartcustom">Start custom run</button>' +
         '<p class="muted small">Custom runs are logged but do not change your level.</p></details></section>';
    return h + recentRuns();
  }

  function renderLive() {
    return '<section class="card live"><div class="eyebrow" id="runChip">&nbsp;</div>' +
      '<div class="phase warm" id="runPhase">&nbsp;</div><div class="clock" id="runClock">0:00</div>' +
      '<div class="tmnow" id="runTm"></div>' +
      '<div class="muted" id="runNext">&nbsp;</div><div class="bar"><span id="runBar"></span></div>' +
      '<div class="stats"><div><span id="runElapsed">0:00</span><small>elapsed</small></div>' +
      '<div><span id="runDist">–</span><small>miles</small></div>' +
      '<div><span id="runPace">–</span><small>avg pace /mi</small></div></div>' +
      '<p class="small muted" id="runStatus"></p>' +
      '<details class="rundrop" id="runDrop"' + (dropOpen ? ' open' : '') + '><summary><b>Run progress</b> <span class="muted small" id="runDropSum"></span></summary>' +
      '<div id="runDropBody"></div></details>' +
      '<div class="grid2"><button class="btn" id="runPause" data-act="runpause">Pause</button>' +
      '<button class="btn" data-act="runskip">Skip ahead</button></div>' +
      '<button class="btn ghost danger block" style="margin-top:10px" data-act="runend">End run</button></section>';
  }

  function renderFinish() {
    var f = fin, h = '<section class="card"><div class="eyebrow">' + (f.completed ? 'Run complete' : 'Run ended') + '</div>' +
      '<h1>' + RL.fmtTime(f.elapsed) + '</h1>';
    if (f.run.mode === 'outdoor') {
      var mi = RL.milesOf(f.meters);
      h += '<p class="muted">' + (f.meters >= 30 ? mi.toFixed(2) + ' miles · ' + RL.fmtPace(f.elapsed / mi) + ' /mi average'
                                                   : 'No GPS distance recorded') + '</p>';
    } else {
      if (f.tm === '' && f.tmEst > 0.01 && !f.tmTouched) f.tm = f.tmEst.toFixed(2);
      h += '<input class="field" id="runTmMi" type="number" inputmode="decimal" step="0.01" placeholder="Treadmill distance in miles (optional)" value="' + esc(f.tm || '') + '" aria-label="Treadmill distance">' +
           (f.tmEst > 0.01 ? '<p class="muted small">Filled in from your speeds (' + f.tmEst.toFixed(2) + ' mi). If the treadmill showed something different, type that instead.</p>' : '');
    }
    if (!f.completed) {
      h += '<h2 style="margin-top:14px">Why did you stop?</h2>' +
           seg(3, [['hard', 'Too hard'], ['time', 'Out of time'], ['pain', 'Pain']], f.reason, 'runreason');
    }
    h += '<h2 style="margin-top:14px">How hard did it feel?</h2><div class="rpe">';
    for (var i = 1; i <= 10; i++) {
      h += '<button class="' + (f.rpe === i ? 'on' : '') + '" data-act="runrpe" data-val="' + i + '">' + i + '</button>';
    }
    h += '</div><p class="muted small">1 very easy · 5 steady · 8 very hard · 10 all out</p>' +
         '<div class="stack"><button class="btn primary block" data-act="runsave">Save run</button>' +
         '<button class="btn ghost danger block" data-act="rundiscard">Discard</button></div></section>';
    return h;
  }

  function render() {
    if (fin) return renderFinish();
    if (run) return renderLive();
    return renderIdle();
  }

  // ---------- live updates (no re-render, so nothing flickers) ----------
  function set(id, txt) {
    var e = document.getElementById(id);
    if (e && e.textContent !== txt) e.textContent = txt;
  }
  var CHIP = { ok: null, weak: 'GPS weak', searching: 'Finding GPS…', denied: 'Location blocked', unavailable: 'No GPS', off: '' };
  function chip() {
    var bits = [];
    if (run.pausedAt) bits.push('Paused');
    if (run.mode === 'treadmill') bits.push('Treadmill');
    else bits.push(gps.status === 'ok' ? 'GPS ±' + Math.round(gps.acc || 0) + ' m' : CHIP[gps.status]);
    bits.push(wake ? 'Screen stays on' : 'Keep screen on');
    return bits.filter(Boolean).join(' · ');
  }
  function miles2(m) { return RL.milesOf(m).toFixed(2); }
  // The per-interval list inside the dropdown. Only rewritten when its text changes.
  function renderDrop(st) {
    var segs = run.plan.segs, outdoor = run.mode === 'outdoor';
    var cur = st.done ? segs.length : st.i, rows = '', runDist = 0, runSec = 0, runsDone = 0, runsAll = 0;
    segs.forEach(function (sg, i) {
      var state = i < cur ? (run.skipped[i] ? 'skip' : 'done') : i === cur ? 'now' : 'next';
      var dist = run.segDist[i] || 0, secs = state === 'now' ? st.into : sg.sec;
      if (sg.type === 'run') {
        runsAll++;
        if (state === 'done') runsDone++;
        if (state === 'done' || state === 'now') { runDist += dist; runSec += secs; }
      }
      var ico = { done: '✓', skip: '↷', now: '▶', next: '○' }[state], val;
      if (state === 'next') val = RL.fmtMin(sg.sec);
      else if (state === 'skip') val = 'skipped' + (outdoor && dist > 5 ? ' · ' + miles2(dist) + ' mi' : '');
      else {
        var bits = [state === 'now' ? RL.fmtTime(Math.ceil(st.remaining)) + ' left' : RL.fmtMin(sg.sec)];
        if (outdoor && dist > 5) {
          bits.push(miles2(dist) + ' mi');
          if (RL.milesOf(dist) > 0.02 && secs > 5) bits.push(RL.fmtPace(secs / RL.milesOf(dist)) + ' /mi');
        }
        val = bits.join(' · ');
      }
      if (run.mode === 'treadmill' && run.tm && state !== 'skip') {
        var tx = RL.tmForSeg(sg, run.tm);
        val += ' · ' + tx.mph.toFixed(1) + ' mph' + (tx.inc > 0 ? ' @ ' + tx.inc + '%' : '');
      }
      rows += '<div class="drow ' + state + '"><span class="dic">' + ico + '</span><span class="dlab">' + esc(sg.label) +
              '</span><span class="dval">' + esc(val) + '</span></div>';
    });
    var head = '';
    if (runsAll > 1 || outdoor) {
      head = '<p class="small muted dhead">Runs finished: ' + runsDone + ' of ' + runsAll +
        (outdoor && RL.milesOf(runDist) > 0.02 && runSec > 5
          ? ' · running pace ' + RL.fmtPace(runSec / RL.milesOf(runDist)) + ' /mi over ' + miles2(runDist) + ' mi' : '') + '</p>';
    }
    var sum = st.done ? 'Done' : 'Interval ' + (cur + 1) + ' of ' + segs.length;
    set('runDropSum', sum);
    var html = head + rows, body = document.getElementById('runDropBody');
    if (body && html !== dropHtmlLast) { body.innerHTML = html; dropHtmlLast = html; }
  }

  function updateLive(st) {
    if (!run) return;
    renderDrop(st);
    var s = st.seg || run.plan.segs[run.plan.segs.length - 1];
    var ph = document.getElementById('runPhase');
    if (ph) {
      var label = { warm: 'WARM-UP', run: 'RUN', walk: 'WALK', cool: 'COOL-DOWN' }[s.phase];
      if (ph.textContent !== label) ph.textContent = label;
      ph.className = 'phase ' + s.phase;
    }
    set('runClock', RL.fmtTime(Math.ceil(st.remaining)));
    var tmOn = run.mode === 'treadmill' && run.tm;
    set('runTm', tmOn && st.seg ? RL.fmtTm(RL.tmForSeg(st.seg, run.tm)) : '');
    set('runNext', st.next ? 'Next: ' + { run: 'run', walk: 'walk', cool: 'cool-down', warm: 'warm-up' }[st.next.phase] + ' ' + RL.fmtMin(st.next.sec) +
        (tmOn ? ' · ' + RL.fmtTm(RL.tmForSeg(st.next, run.tm)) : '') : 'Last stretch');
    var bar = document.getElementById('runBar');
    if (bar && bar.style) bar.style.width = Math.min(100, st.elapsed / st.total * 100).toFixed(1) + '%';
    set('runElapsed', RL.fmtTime(st.elapsed));
    if (run.mode === 'outdoor') {
      var mi = RL.milesOf(run.track.dist);
      set('runDist', mi.toFixed(2));
      set('runPace', mi > 0.03 ? RL.fmtPace(st.elapsed / mi) : '–');
    } else { set('runDist', '–'); set('runPace', '–'); }
    set('runChip', chip());
    set('runPause', run.pausedAt ? 'Resume' : 'Pause');
    set('runStatus', gps.status === 'denied' && run.mode === 'outdoor'
      ? 'Location is blocked for this app. Allow it in iPhone Settings, Privacy & Security, Location Services, then start again.'
      : '');
  }

  // ---------- actions ----------
  function startCustom() {
    var r = parseFloat((document.getElementById('rcRun') || {}).value),
        w = parseFloat((document.getElementById('rcWalk') || {}).value),
        n = parseInt((document.getElementById('rcReps') || {}).value, 10);
    if (!(r >= 0.25 && r <= 60) || !(w >= 0 && w <= 30) || !(n >= 1 && n <= 30)) {
      A.toast('Enter run minutes, walk minutes and rounds'); return;
    }
    startRun({ custom: { run: Math.round(r * 60), walk: Math.round(w * 60), reps: n } });
  }

  function act(name, d) {
    var p = prefs();
    if (name.indexOf('run') === 0) stashTread();
    switch (name) {
      case 'runlvl':
        pick = Math.max(1, Math.min(RL.MAX_LEVEL, (pick || suggestion().level) + Number(d.d)));
        A.rerender(true); return;
      case 'runmode': p.mode = d.val; A.save(); A.rerender(true); return;
      case 'runcue': p.cue = d.val; A.save(); A.rerender(true); return;
      case 'runsound': p.sound = d.val; A.save(); sessionType(); A.rerender(true); return;
      case 'runtest': testSound(); return;
      case 'runstart': startRun({ level: pick || suggestion().level }); return;
      case 'runstartcustom': startCustom(); return;
      case 'runpause': togglePause(); return;
      case 'runskip': skip(); return;
      case 'runend': if (run && confirm('End this run now?')) finishRun(false); return;
      case 'runreason': stashTm(); fin.reason = d.val; A.rerender(true); return;
      case 'runrpe': stashTm(); fin.rpe = Number(d.val); A.rerender(true); return;
      case 'runsave': saveFinish(); return;
      case 'rundiscard':
        if (confirm('Discard this run? Nothing will be saved.')) {
          fin = null; A.state().activeRun = null; A.save(); A.rerender();
        }
        return;
      case 'runresume': resumeFromCheckpoint(); return;
      case 'runresumesave': endFromCheckpoint(); return;
      case 'runresumedrop': A.state().activeRun = null; A.save(); A.rerender(true); return;
      case 'runsummary': lastSaved = null; A.rerender(true); return;
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && run) {
      if (!wake && !run.pausedAt) lockScreen();
      tick();
    }
  });

  // Shaking the phone while running can pop up iOS "Undo Typing". Drop focus from any text box when a
  // run starts, and refuse undo/redo requests while a run is active.
  function calmKeyboard() {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* ignore */ }
  }
  document.addEventListener('beforeinput', function (e) {
    if (run && /^history(Undo|Redo)$/.test(e.inputType || '')) e.preventDefault();
  }, true);

  // Remember whether the panel is open, so it stays that way for the whole run.
  document.addEventListener('toggle', function (e) {
    if (e.target && e.target.id === 'runDrop') dropOpen = e.target.open;
  }, true);

  window.FitRunUI = {
    init: function (bridge) { A = bridge; },
    render: render,
    act: act,
    afterRender: function () {
      dropHtmlLast = '';
      if (run) { if (!timer) timer = setInterval(tick, 250); updateLive(RL.stateAt(run.plan.segs, elapsed())); }
    },
    // test hooks
    _setClock: function (fn) { clock = fn; },
    _tick: tick,
    _resetAudio: function () { ac = null; },
    _live: function () { return { run: run, fin: fin }; }
  };
})();
