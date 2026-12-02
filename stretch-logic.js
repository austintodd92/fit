/* Daily stretch routine: the moves, how long each is held, the timeline, and streaks. Pure logic. */
(function (root) {
  'use strict';

  var PREP = 6;        // seconds to get into position before a hold
  var PREP_SWITCH = 4; // seconds to switch sides
  var MAX_AUTO = 40;   // longest automatic hold, in seconds

  // kind 'move' = timed warm-up movement, 'hold' = held stretch. sides 2 = do each side.
  var MOVES = {
    cat_cow: { name: 'Cat-cow', kind: 'move', sides: 1, sec: 40, focus: 'Spine warm-up',
      cue: 'On hands and knees, round your back up, then let it sag down, slowly with your breath.',
      tips: ['Hands under shoulders, knees under hips.', 'Move one bone at a time, no rushing.'], yt: 'cat cow stretch how to' },
    leg_swing: { name: 'Leg swings', kind: 'move', sides: 2, sec: 20, focus: 'Hip warm-up',
      cue: 'Hold a wall. Swing one leg forward and back, loose and easy, going a little higher each swing.',
      tips: ['Stand tall, do not lean with the swing.', 'Stay in a comfortable range. This is a warm-up, not a stretch.'], yt: 'leg swings warm up hip mobility' },
    low_lunge: { name: 'Low lunge', kind: 'hold', sides: 2, focus: 'Hip flexors, front splits',
      cue: 'Back knee down on a pad, front foot forward. Tuck your tailbone and press the hips gently forward.',
      tips: ['Squeeze the glute of the back leg.', 'Keep your ribs stacked over your hips, no arching.', 'Stretch is felt at the front of the back hip.'], yt: 'low lunge hip flexor stretch' },
    half_split: { name: 'Half split', kind: 'hold', sides: 2, focus: 'Hamstrings, front splits',
      cue: 'From the lunge, sit your hips back over the back knee and straighten the front leg, toes up. Hinge at the hips with a flat back.',
      tips: ['Hands on the floor or on blocks or books.', 'Fold from the hips, not by rounding the back.', 'Mild pull behind the knee and thigh, never sharp.'], yt: 'half splits stretch tutorial' },
    supine_hamstring: { name: 'Lying hamstring stretch', kind: 'hold', sides: 2, focus: 'Hamstrings',
      cue: 'On your back, loop a towel or belt around one foot and raise that leg straight up. Other leg stays flat.',
      tips: ['Keep your lower back relaxed on the floor.', 'Bend the knee slightly if you cannot keep the leg straight.'], yt: 'supine hamstring stretch with strap' },
    pigeon: { name: 'Figure-4 / pigeon', kind: 'hold', sides: 2, focus: 'Hip rotators and glutes',
      cue: 'On your back, cross one ankle over the opposite knee and pull the lower leg toward you. Or do a pigeon pose on the floor.',
      tips: ['Flex the crossed foot to protect the knee.', 'Easier on your back than the floor pigeon.'], yt: 'figure 4 stretch glutes pigeon pose' },
    frog: { name: 'Frog stretch', kind: 'hold', sides: 1, focus: 'Inner thighs, middle splits',
      cue: 'On hands and knees, slide your knees wide, feet turned out in line with the knees. Rock hips gently back toward your heels.',
      tips: ['Pad under the knees. Forearms on the floor.', 'Go only to a mild stretch. Never push into knee or groin pain.'], yt: 'frog stretch adductors middle splits' },
    straddle: { name: 'Wide-leg forward fold', kind: 'hold', sides: 1, focus: 'Inner thighs and hamstrings, middle splits',
      cue: 'Sit with legs wide in a V, toes pointing up. Walk your hands forward with a long back.',
      tips: ['Sit on a folded towel or cushion so the pelvis tips forward.', 'Knees and toes face the ceiling.'], yt: 'seated straddle stretch tutorial' },
    couch_quad: { name: 'Quad stretch', kind: 'hold', sides: 2, focus: 'Quads and hip flexors',
      cue: 'Standing or kneeling, pull one heel toward your glute, knees together, hips tucked forward.',
      tips: ['Hold a wall for balance.', 'Do not let the lower back arch.'], yt: 'quad stretch couch stretch' },
    thread_needle: { name: 'Thread the needle', kind: 'hold', sides: 2, focus: 'Upper-back rotation',
      cue: 'On hands and knees, slide one arm under your body, palm up, and rest your shoulder and ear on the floor. Breathe.',
      tips: ['Hips stay over the knees.', 'Gentle only for your shoulders. No pinching.'], yt: 'thread the needle stretch thoracic rotation' },
    child_reach: { name: "Child's pose, side reach", kind: 'hold', sides: 2, focus: 'Lats and sides, shoulder-friendly',
      cue: 'Sit back on your heels with arms forward. Walk both hands to one side to feel the opposite side of your body lengthen.',
      tips: ['Keep your hips back toward your heels.', 'Mild stretch only. Stop if the shoulder complains.'], yt: "child's pose lat stretch side reach" },
    wall_calf: { name: 'Wall calf stretch', kind: 'hold', sides: 2, focus: 'Calves and ankles',
      cue: 'Hands on a wall, one foot back with the heel down and the leg straight. Lean in until you feel the calf.',
      tips: ['Back foot points straight ahead.', 'Bend the back knee slightly for a lower-calf stretch.'], yt: 'wall calf stretch' },
    neck_tilt: { name: 'Neck side tilt', kind: 'hold', sides: 2, sec: 20, focus: 'Neck and upper traps',
      cue: 'Sit or stand tall, drop one ear toward your shoulder. Let the weight of your head do the work.',
      tips: ['Keep the opposite shoulder down.', 'No pulling with your hand.'], yt: 'neck side tilt stretch' }
  };

  var ROUTINES = {
    quick: { name: 'Quick', blurb: 'Hips and splits only.',
      ids: ['cat_cow', 'leg_swing', 'low_lunge', 'half_split', 'frog', 'straddle', 'thread_needle'] },
    full: { name: 'Full', blurb: 'Splits plus the rest of your body.',
      ids: ['cat_cow', 'leg_swing', 'low_lunge', 'half_split', 'supine_hamstring', 'pigeon', 'frog', 'straddle',
            'couch_quad', 'thread_needle', 'child_reach', 'wall_calf', 'neck_tilt'] }
  };

  // Hold time, in seconds: starts at 30 and grows 5 seconds after every 10 finished routines, up to 40.
  function holdFor(done, pref) {
    var fixed = parseInt(pref, 10);
    if (fixed >= 15 && fixed <= 120) return fixed;
    return Math.min(MAX_AUTO, 30 + 5 * Math.floor(Math.max(0, done) / 10));
  }

  // Ordered list of timed steps: a short "get into position" step before every hold.
  function buildSegments(len, done, pref) {
    var r = ROUTINES[len] || ROUTINES.full, segs = [], hold = holdFor(done, pref);
    r.ids.forEach(function (id) {
      var m = MOVES[id];
      for (var side = 0; side < m.sides; side++) {
        var label = m.sides === 2 ? (side === 0 ? 'Left side' : 'Right side') : '';
        var sec = m.sec || hold;
        if (m.kind === 'hold') {
          segs.push({ id: id, kind: 'prep', side: label, sec: side === 0 ? PREP : PREP_SWITCH, name: m.name });
        }
        segs.push({ id: id, kind: m.kind === 'hold' ? 'hold' : 'move', side: label, sec: sec, name: m.name });
      }
    });
    return segs;
  }

  function totalSec(segs) { return segs.reduce(function (s, x) { return s + x.sec; }, 0); }

  // Where we are after `elapsed` seconds.
  function stateAt(segs, elapsed) {
    var total = totalSec(segs), acc = 0;
    if (elapsed >= total) return { done: true, i: segs.length, total: total, elapsed: total, remaining: 0, into: 0, seg: null, next: null };
    for (var i = 0; i < segs.length; i++) {
      if (elapsed < acc + segs[i].sec) {
        return { done: false, i: i, seg: segs[i], next: segs[i + 1] || null, into: elapsed - acc,
                 remaining: acc + segs[i].sec - elapsed, total: total, elapsed: elapsed };
      }
      acc += segs[i].sec;
    }
    return { done: true, i: segs.length, total: total, elapsed: total, remaining: 0, into: 0, seg: null, next: null };
  }
  function startOf(segs, i) {
    var acc = 0;
    for (var k = 0; k < i && k < segs.length; k++) acc += segs[k].sec;
    return acc;
  }
  // Index of the segment that starts the stretch before the current one (for the Back button).
  function prevStretchStart(segs, i) {
    var k = Math.min(i, segs.length - 1);
    while (k > 0 && segs[k].kind === 'hold' && segs[k - 1].kind === 'prep') k--;       // start of this stretch
    if (i > k) return k;                                                                // was partway through: restart it
    k--;
    while (k > 0 && segs[k - 1].kind === 'prep') k--;
    return Math.max(0, k);
  }

  function addDays(iso, n) {
    var p = iso.split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
    return d.toISOString().slice(0, 10);
  }
  // Days in a row with a finished routine, counting back from today (or yesterday if today is not done yet).
  function streak(days, today) {
    var have = {};
    (days || []).forEach(function (s) { have[s.date] = 1; });
    var d = have[today] ? today : addDays(today, -1), n = 0;
    while (have[d]) { n++; d = addDays(d, -1); }
    return n;
  }
  function last7(days, today) {
    var have = {}, out = [];
    (days || []).forEach(function (s) { have[s.date] = 1; });
    for (var i = 6; i >= 0; i--) { var d = addDays(today, -i); out.push({ date: d, done: !!have[d] }); }
    return out;
  }

  // Splits tracker: how many inches your hips are above the floor (0 = full split). Smaller is better.
  function flexChange(entries, key) {
    var xs = (entries || []).filter(function (e) { return typeof e[key] === 'number' && e[key] >= 0; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    if (xs.length < 2) return null;
    return { first: xs[0][key], last: xs[xs.length - 1][key], delta: Math.round((xs[xs.length - 1][key] - xs[0][key]) * 10) / 10 };
  }

  var api = { PREP: PREP, MOVES: MOVES, ROUTINES: ROUTINES, holdFor: holdFor, buildSegments: buildSegments,
              totalSec: totalSec, stateAt: stateAt, startOf: startOf, prevStretchStart: prevStretchStart,
              streak: streak, last7: last7, addDays: addDays, flexChange: flexChange };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FitStretchLogic = api;
})(typeof window !== 'undefined' ? window : this);
