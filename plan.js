/* Exercise library and the 4-session rotation. */
(function (root) {
  'use strict';

  var UNIT = { db: 'lb each', cable: 'lb', smith: 'lb / side', bw: '+ lb' };
  var PROFILES = { home: 'Apartment', hotel: 'Hotel', bw: 'Bodyweight', gym: 'Full gym' };
  var ABS_LEVELS = { easy: 'Beginner abs', std: 'Standard abs' };
  var LENGTHS = { std: 'Standard length', long: 'Longer (+1 set)' };
  var WARMUP = 'Did my active shoulder warm-up';

  var EX = {};
  function def(id, name, kind, sets, lo, hi, step, max, note, more) {
    EX[id] = { id: id, name: name, kind: kind, sets: sets, lo: lo, hi: hi,
               step: step, max: max || null, note: note || '' };
    if (more) Object.keys(more).forEach(function (k) { EX[id][k] = more[k]; });
  }
  function tips(id, list) { EX[id].tips = list; }
  // Timed holds count seconds in the reps box and grow 5 seconds at a time.
  var HOLD = { unit: 'sec', hold: true, rstep: 5 };

  // Push
  def('db_bench', 'Dumbbell bench press', 'db', 4, 8, 12, 5, 50);
  def('smith_bench', 'Smith machine bench press', 'smith', 4, 8, 12, 5);
  def('pushup', 'Push-ups', 'bw', 4, 8, 20, 0);
  def('wide_pushup', 'Wide push-ups', 'bw', 3, 8, 20, 0);
  def('db_shoulder_press', 'Dumbbell shoulder press', 'db', 3, 8, 12, 5, 50);
  def('pike_pushup', 'Pike push-ups', 'bw', 3, 6, 15, 0);
  def('cable_fly', 'Cable fly', 'cable', 3, 10, 15, 5);
  def('db_fly', 'Dumbbell fly', 'db', 3, 10, 15, 5, 50);
  def('cable_pushdown', 'Cable triceps pushdown', 'cable', 3, 10, 15, 5);
  def('db_oh_tri', 'Dumbbell overhead triceps extension', 'db', 3, 10, 15, 5, 50);
  def('bench_dip', 'Bench dips', 'bw', 3, 8, 15, 0);
  def('lat_raise', 'Dumbbell lateral raise', 'db', 3, 12, 20, 5, 50);
  def('plank_taps', 'Plank shoulder taps', 'bw', 3, 20, 40, 0, null, 'Count total taps');

  // Lower (kept short and low-fatigue)
  def('smith_squat', 'Smith machine squat', 'smith', 3, 10, 12, 5);
  def('goblet_squat', 'Dumbbell goblet squat', 'db', 3, 10, 15, 5, 50);
  def('bw_squat', 'Bodyweight squat', 'bw', 3, 15, 30, 0);
  def('db_rdl', 'Dumbbell Romanian deadlift', 'db', 3, 10, 12, 5, 50);
  def('bw_hinge', 'Single-leg hip hinge', 'bw', 3, 8, 12, 0, null, 'Per leg');
  def('smith_hip_thrust', 'Smith machine hip thrust', 'smith', 3, 10, 12, 5);
  def('db_hip_thrust', 'Dumbbell hip thrust (on bench)', 'db', 3, 10, 15, 5, 50);
  def('glute_bridge', 'Glute bridge', 'bw', 3, 12, 20, 0);
  def('calf_raise', 'Dumbbell calf raise', 'db', 3, 12, 20, 5, 50);
  def('calf_raise_bw', 'Single-leg calf raise', 'bw', 3, 12, 20, 0, null, 'Per leg');

  // Pull
  def('cable_row', 'Seated cable row', 'cable', 4, 8, 12, 5);
  def('db_row', 'One-arm dumbbell row', 'db', 4, 8, 12, 5, 50, 'Per arm');
  def('bw_prone_y', 'Prone Y raise', 'bw', 3, 12, 20, 0);
  def('lat_pulldown', 'Cable lat pulldown', 'cable', 3, 8, 12, 5);
  def('db_pullover', 'Dumbbell pullover', 'db', 3, 10, 15, 5, 50);
  def('bw_superman', 'Superman hold-and-lift', 'bw', 3, 10, 20, 0);
  def('face_pull', 'Cable face pull', 'cable', 3, 12, 20, 5);
  def('db_rear_fly', 'Dumbbell rear-delt fly', 'db', 3, 12, 20, 5, 50);
  def('bw_prone_t', 'Prone T raise', 'bw', 3, 12, 20, 0);
  def('db_curl', 'Dumbbell curl', 'db', 3, 10, 15, 5, 50);
  def('bw_backpack_curl', 'Backpack curl', 'bw', 3, 10, 20, 0, null, 'Log pack weight in + lb if used');

  // Full body
  def('db_split_squat', 'Dumbbell split squat', 'db', 3, 8, 12, 5, 50, 'Per leg, weight in each hand');
  def('bw_split_squat', 'Bodyweight split squat', 'bw', 3, 8, 15, 0, null, 'Per leg');

  // Abs finisher (2 sets each, about 6-8 minutes for three moves)
  def('plank', 'Plank', 'bw', 3, 30, 60, 0, null, 'Hold, ribs down, squeeze glutes', HOLD);
  def('side_plank', 'Side plank', 'bw', 3, 20, 45, 0, null, 'Seconds per side', HOLD);
  def('hollow_hold', 'Hollow body hold', 'bw', 3, 15, 40, 0, null, 'Lower back stays on the floor', HOLD);
  def('dead_bug', 'Dead bug', 'bw', 3, 8, 14, 0, null, 'Reps per side, slow');
  def('leg_raise', 'Lying leg raise', 'bw', 3, 10, 18, 0, null, 'Lower back stays flat');
  def('reverse_crunch', 'Reverse crunch', 'bw', 3, 10, 20, 0);
  def('bicycle_crunch', 'Bicycle crunch', 'bw', 3, 20, 40, 0, null, 'Count both sides');
  def('flutter_kicks', 'Flutter kicks', 'bw', 3, 20, 40, 0, null, 'Count every kick');
  def('mountain_climber', 'Mountain climbers', 'bw', 3, 30, 60, 0, null, 'Count every knee');
  def('russian_twist', 'Russian twist', 'bw', 3, 20, 40, 0, null, 'Count both sides; add a dumbbell in + lb');
  def('cable_crunch', 'Cable crunch', 'cable', 3, 12, 20, 5);
  def('pallof_press', 'Cable Pallof press', 'cable', 3, 10, 12, 5, null, 'Per side, resist the twist');

  // Full gym: machines and barbells (weights are the total on the bar or the stack).
  def('barbell_bench', 'Barbell bench press', 'cable', 4, 6, 10, 5, null, 'Total weight including the 45 lb bar. Use a spotter or safeties');
  def('machine_shoulder_press', 'Machine shoulder press', 'cable', 3, 8, 12, 5);
  def('incline_db_press', 'Incline dumbbell press', 'db', 3, 8, 12, 5, 50);
  def('pec_deck', 'Pec deck', 'cable', 3, 10, 15, 5);
  def('leg_press', 'Leg press', 'cable', 3, 10, 15, 10, null, 'Total plate weight; do not lock your knees');
  def('barbell_squat', 'Barbell back squat', 'cable', 3, 6, 10, 5, null, 'Total weight including the bar. Use the safeties');
  def('barbell_rdl', 'Barbell Romanian deadlift', 'cable', 3, 8, 12, 5, null, 'Total weight including the bar');
  def('barbell_hip_thrust', 'Barbell hip thrust', 'cable', 3, 8, 12, 10, null, 'Total weight including the bar; use a pad');
  def('calf_machine', 'Standing calf raise machine', 'cable', 3, 10, 15, 10);
  def('reverse_pec_deck', 'Reverse pec deck', 'cable', 3, 12, 20, 5);

  // Beginner abs: gentle moves that teach the position of the spine and ribs
  def('pelvic_tilt', 'Pelvic tilt', 'bw', 3, 8, 15, 0, null, 'Slow, small movement');
  def('heel_taps', 'Lying heel taps', 'bw', 3, 10, 20, 0, null, 'Count both legs');
  def('bird_dog', 'Bird dog', 'bw', 3, 8, 14, 0, null, 'Reps per side, hold each rep 2 seconds');
  def('curl_up', 'Curl-up', 'bw', 3, 6, 14, 0, null, 'Head and shoulders only lift a little');
  def('incline_plank', 'Incline plank (hands on bench)', 'bw', 3, 15, 40, 0, null, 'Hands on a bench or the wall', HOLD);
  def('knee_side_plank', 'Side plank on knees', 'bw', 3, 15, 35, 0, null, 'Seconds per side', HOLD);
  def('forearm_plank', 'Forearm plank', 'bw', 3, 20, 45, 0, null, 'Hold, ribs down, squeeze glutes', HOLD);
  def('slow_crunch', 'Slow crunch', 'bw', 3, 10, 18, 0, null, '2 seconds up, 2 seconds down');

  tips('forearm_plank', ['Elbows under shoulders, body in one straight line from head to heels.', 'Squeeze your glutes and pull your ribs down toward your hips.', 'Stop the set when your hips sag or your lower back aches. If you hit the top time with perfect form, move on to the standard plank.']);
  tips('slow_crunch', ['Lie on your back, knees bent, hands lightly behind your head, elbows wide.', 'Curl your ribs toward your hips, taking 2 seconds up and 2 seconds down. Do not pull on your neck.', 'Pause at the top and exhale. If your neck tires first, put your tongue on the roof of your mouth and keep your chin slightly tucked.']);
  tips('pelvic_tilt', ['Lie on your back, knees bent, feet flat.', 'Flatten your lower back into the floor by tucking your tailbone up slightly.', 'Hold one second, relax, repeat. If you feel your thighs doing the work, make the movement smaller.']);
  tips('heel_taps', ['Lie on your back, knees bent at 90 degrees over your hips, lower back pressed flat.', 'Lower one heel toward the floor, tap, bring it back, then switch.', 'If your back arches off the floor, tap higher. Flat back matters more than range.']);
  tips('bird_dog', ['Hands under shoulders, knees under hips, back flat like a tabletop.', 'Reach one arm and the opposite leg out slowly. Do not let your hips rotate or your back sag.', 'Start with just the legs, or just the arms, if balance is hard.']);
  tips('curl_up', ['Lie on your back, one knee bent, hands flat under the small of your back.', 'Lift only your head and shoulders about an inch or two, keeping your neck long.', 'Look at the ceiling, not your knees. Do not pull on your neck.']);
  tips('incline_plank', ['Hands on a bench or the wall, body in one straight line from head to heels.', 'Squeeze your glutes and pull your ribs down toward your hips. Do not let your hips sag or pike.', 'Stop the set when your hips drop. Lower the bench or wall height to make it harder later.']);
  tips('knee_side_plank', ['Lie on your side, elbow under your shoulder, knees bent.', 'Lift your hips so your body is straight from knees to head. Do not roll forward or backward.', 'Keep breathing normally. Switch sides for the second set.']);
  tips('plank', ['Elbows under shoulders, body in one straight line.', 'Squeeze glutes and pull your ribs down toward your hips.', 'Stop when your hips sag or your lower back aches.']);
  tips('side_plank', ['Elbow under shoulder, feet stacked or staggered.', 'Lift your hips until your body is a straight line. Do not let the hips drop.']);
  tips('dead_bug', ['Lower back pressed flat into the floor the whole time.', 'Lower the opposite arm and leg slowly. Go only as far as your back stays flat.']);
  tips('hollow_hold', ['Press your lower back into the floor, lift shoulders and legs slightly.', 'If your back arches, bend the knees or lift the legs higher.']);
  tips('reverse_crunch', ['Knees bent, curl your hips off the floor using your lower abs, not momentum.', 'Lower slowly.']);
  tips('leg_raise', ['Keep your lower back flat. If it arches, bend your knees or lower the legs less.']);
  tips('bicycle_crunch', ['Slow and controlled, hands light behind your head, do not pull on your neck.']);

  var SESSIONS = [
    { id: 'push', name: 'Upper push', blurb: 'Chest, shoulders, triceps.', slots: [
      { key: 'press', opts: { home: 'db_bench', hotel: 'db_bench', bw: 'pushup' }, extra: ['smith_bench'] },
      { key: 'shoulder', opts: { home: 'db_shoulder_press', hotel: 'db_shoulder_press', bw: 'pike_pushup' } },
      { key: 'fly', opts: { home: 'cable_fly', hotel: 'db_fly', bw: 'wide_pushup' } },
      { key: 'triceps', opts: { home: 'cable_pushdown', hotel: 'db_oh_tri', bw: 'bench_dip' } },
      { key: 'lateral', opts: { home: 'lat_raise', hotel: 'lat_raise', bw: 'plank_taps' } },
      { key: 'core1', block: 'core', opts: { home: 'plank', hotel: 'plank', bw: 'plank' }, extra: ['hollow_hold'] },
      { key: 'core2', block: 'core', opts: { home: 'bicycle_crunch', hotel: 'bicycle_crunch', bw: 'bicycle_crunch' }, extra: ['flutter_kicks'] },
      { key: 'core3', block: 'core', opts: { home: 'cable_crunch', hotel: 'russian_twist', bw: 'mountain_climber' } }
    ] },
    { id: 'lower', name: 'Lower (short and easy)', blurb: 'Four low-fatigue leg and glute moves.', slots: [
      { key: 'squat', opts: { home: 'smith_squat', hotel: 'goblet_squat', bw: 'bw_squat' }, extra: ['goblet_squat'] },
      { key: 'hinge', opts: { home: 'db_rdl', hotel: 'db_rdl', bw: 'bw_hinge' } },
      { key: 'glute', opts: { home: 'smith_hip_thrust', hotel: 'db_hip_thrust', bw: 'glute_bridge' } },
      { key: 'calves', opts: { home: 'calf_raise', hotel: 'calf_raise', bw: 'calf_raise_bw' } },
      { key: 'core1', block: 'core', opts: { home: 'side_plank', hotel: 'side_plank', bw: 'side_plank' }, extra: ['plank'] },
      { key: 'core2', block: 'core', opts: { home: 'leg_raise', hotel: 'leg_raise', bw: 'leg_raise' }, extra: ['reverse_crunch'] },
      { key: 'core3', block: 'core', opts: { home: 'pallof_press', hotel: 'dead_bug', bw: 'dead_bug' } }
    ] },
    { id: 'pull', name: 'Upper pull', blurb: 'Back, rear delts, biceps.', slots: [
      { key: 'row', opts: { home: 'cable_row', hotel: 'db_row', bw: 'bw_prone_y' }, extra: ['db_row'] },
      { key: 'vertical', opts: { home: 'lat_pulldown', hotel: 'db_pullover', bw: 'bw_superman' } },
      { key: 'rear', opts: { home: 'face_pull', hotel: 'db_rear_fly', bw: 'bw_prone_t' } },
      { key: 'biceps', opts: { home: 'db_curl', hotel: 'db_curl', bw: 'bw_backpack_curl' } },
      { key: 'core1', block: 'core', opts: { home: 'dead_bug', hotel: 'dead_bug', bw: 'dead_bug' } },
      { key: 'core2', block: 'core', opts: { home: 'hollow_hold', hotel: 'hollow_hold', bw: 'hollow_hold' }, extra: ['plank'] },
      { key: 'core3', block: 'core', opts: { home: 'cable_crunch', hotel: 'reverse_crunch', bw: 'reverse_crunch' } }
    ] },
    { id: 'full', name: 'Full body', blurb: 'A bit of everything, light on the legs.', slots: [
      { key: 'split', opts: { home: 'db_split_squat', hotel: 'db_split_squat', bw: 'bw_split_squat' } },
      { key: 'press2', opts: { home: 'db_shoulder_press', hotel: 'db_shoulder_press', bw: 'pike_pushup' } },
      { key: 'row2', opts: { home: 'db_row', hotel: 'db_row', bw: 'bw_prone_t' } },
      { key: 'core1', block: 'core', opts: { home: 'plank', hotel: 'plank', bw: 'plank' }, extra: ['side_plank'] },
      { key: 'core2', block: 'core', opts: { home: 'reverse_crunch', hotel: 'reverse_crunch', bw: 'reverse_crunch' }, extra: ['leg_raise'] },
      { key: 'core3', block: 'core', opts: { home: 'pallof_press', hotel: 'russian_twist', bw: 'mountain_climber' } }
    ] }
  ];

  var GYM = {
    press: 'barbell_bench', shoulder: 'machine_shoulder_press', fly: 'pec_deck', triceps: 'cable_pushdown', lateral: 'lat_raise',
    squat: 'leg_press', hinge: 'barbell_rdl', glute: 'barbell_hip_thrust', calves: 'calf_machine',
    row: 'cable_row', vertical: 'lat_pulldown', rear: 'reverse_pec_deck', biceps: 'db_curl',
    split: 'db_split_squat', press2: 'incline_db_press', row2: 'db_row'
  };
  var EASY = {
    push:  { core1: 'forearm_plank', core2: 'slow_crunch', core3: 'bird_dog' },
    lower: { core1: 'knee_side_plank', core2: 'dead_bug', core3: 'heel_taps' },
    pull:  { core1: 'dead_bug', core2: 'bird_dog', core3: 'slow_crunch' },
    full:  { core1: 'forearm_plank', core2: 'reverse_crunch', core3: 'heel_taps' }
  };
  SESSIONS.forEach(function (s) {
    s.slots.forEach(function (sl) {
      sl.opts.gym = GYM[sl.key] || sl.opts.home;
      if (sl.block === 'core') {
        sl.easy = EASY[s.id][sl.key];
        sl.extra = (sl.extra || []).filter(function (id) { return id !== sl.easy; });
      }
    });
  });
  var ALL_EASY = ['forearm_plank', 'slow_crunch', 'bird_dog', 'dead_bug', 'heel_taps', 'knee_side_plank', 'curl_up', 'incline_plank', 'pelvic_tilt'];
  // The exercise a slot uses for this place and abs level.
  function pickId(slot, profile, abs) {
    if (slot.block === 'core' && abs !== 'std' && slot.easy) return slot.easy;
    return slot.opts[profile] || slot.opts.home;
  }

  // Your known starting points (per-side for smith, lb each for dumbbells).
  var SEED = {
    db_bench: { load: 45, extra: 0, miss: 0, last: null },
    smith_squat: { load: 45, extra: 0, miss: 0, last: null },
    cable_row: { load: 125, extra: 0, miss: 0, last: null }
  };

  // Every distinct exercise a slot can be swapped between, profile choice first.
  function alternatives(slot, profile, abs) {
    var seen = {}, out = [];
    [pickId(slot, profile, abs)].concat(slot.easy ? [slot.easy] : [], Object.keys(slot.opts).map(function (k) { return slot.opts[k]; }),
                                (slot.block === 'core' ? ALL_EASY : []), slot.extra || []).forEach(function (id) {
      if (!seen[id]) { seen[id] = 1; out.push(id); }
    });
    return out;
  }

  // Opens a YouTube search for the exercise, so the link can never point at a removed video.
  function ytUrl(ex) {
    var q = ex.yt || ('Tyler Path ' + ex.name.replace(/\s*\(.*?\)/g, '') + ' form');
    return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);
  }

  var api = { LENGTHS: LENGTHS, pickId: pickId, ABS_LEVELS: ABS_LEVELS, ytUrl: ytUrl, UNIT: UNIT, PROFILES: PROFILES, WARMUP: WARMUP, EX: EX, SESSIONS: SESSIONS,
              SEED: SEED, alternatives: alternatives };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FitPlan = api;
})(typeof window !== 'undefined' ? window : this);
