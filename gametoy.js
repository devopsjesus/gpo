// Campaign mission 2's GameToy: lifted by two riflemen, who carry it side by
// side after the leader and walk it up the plank into the rain barrel. Rules
// only; where things are is in mission2.js. missions.js steps it, as its 'dunk'
// goal.
(function (root) {
  const NEAR = 3.5; // a green man this near the lying GameToy has it picked up
  const HALF = 1.9; // from its middle to where each carrier stands
  const AHEAD = 3; // how far the leader gets before they move after him
  const PACE = 0.8; // of a man's speed, under the load
  const KEEP_UP = 4.5; // tiles a second, for the second man to get to his place
  const UP = 3; // tiles a second up the plank
  const DROP = 0.9; // seconds from the top of the plank to the water
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const green = (state) => state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held' && !u.aboard);
  const unit = (state, id) => state.units.find((u) => u.id === id);
  const radio = (state, text) => state.events.push({ type: 'radio', text });
  const DROPPED = 'Carrier down! Back to the GameToy.';

  // `step` is 'lying', 'lifting' while its carriers walk to it, 'carried',
  // 'climbing' the plank, 'dropping' off its top or 'sunk'.
  function setup(goal, at) {
    Object.assign(goal, {
      toy: { x: at.x, z: at.z, heading: at.heading }, step: 'lying', bearers: [], carrier: null, trail: [], climb: 0,
    });
  }

  // Where each carrier stands to take an end, the first at the front.
  const ends = ({ x, z, heading }) => [1, -1].map((k) => ({ x: x + Math.sin(heading) * HALF * k, z: z + Math.cos(heading) * HALF * k }));

  function choose(state, goal) {
    const men = green(state).filter((u) => u.kind === 'rifle').sort((a, b) => dist(a, goal.toy) - dist(b, goal.toy)).slice(0, 2);
    // With no rifleman left, the leader takes it himself.
    goal.bearers = (men.length ? men : [root.Sim.leaderOf(state)]).map((u) => u.id);
  }

  function release(state, goal) {
    for (const id of goal.bearers) {
      const u = unit(state, id);
      if (u) Object.assign(u, { hoist: false, bearing: false, pace: 1, lift: 0 });
    }
    goal.carrier = null;
    state.ranks = root.Mission1.WEDGE;
  }

  // Under the load: arms up, nothing to shoot with.
  function load(u) {
    Object.assign(u, { hoist: true, bearing: true, posture: null, ducking: false, pace: PACE, cooldown: Math.max(u.cooldown, 0.5) });
  }

  function walkTo(state, u, spot) {
    if (u.kind === 'leader') return;
    if (u.order === 'move' && u.goal && dist(u.goal, spot) < 1.2 && u.path.length) return;
    root.Sim.command(state, 'move', spot, [u.id], true);
  }

  // A point `back` along the trail from its newest end.
  function behind(trail, back) {
    for (let i = trail.length - 1; i > 0; i--) {
      const a = trail[i], b = trail[i - 1], d = dist(a, b);
      if (d >= back) return { x: a.x + ((b.x - a.x) * back) / d, z: a.z + ((b.z - a.z) * back) / d };
      back -= d;
    }
    return { ...trail[0] };
  }

  // Whether a man could walk straight from a to b.
  function clear(state, a, b) {
    const n = Math.ceil(dist(a, b) / 0.3);
    for (let i = 1; i <= n; i++) {
      if (!root.Sim.walkable(state, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    }
    return true;
  }

  // The second man keeps level with the first, so that the GameToy faces us
  // whichever way they walk. Where there is no room for that, he falls in behind.
  function place(state, goal, front, rear) {
    const level = { x: front.x + (rear.x > front.x ? 2 : -2) * HALF, z: front.z };
    return clear(state, front, level) ? level : behind(goal.trail, HALF * 2);
  }

  // He steps toward it, finding a way round whatever is between.
  function shift(state, man, to, dt) {
    const aim = clear(state, man, to) ? to : root.Sim.findPath(state, man, to).find((p) => dist(p, man) > 0.4) || to;
    const d = dist(man, aim), go = Math.min(d, KEEP_UP * dt);
    Object.assign(man, { path: [], order: 'defend', moving: d > 0.02 });
    if (man.moving) Object.assign(man, { x: man.x + ((aim.x - man.x) / d) * go, z: man.z + ((aim.z - man.z) / d) * go });
  }

  function lift(state, goal, men) {
    goal.step = 'carried';
    const [front, rear] = ends(goal.toy);
    goal.trail = [rear, front, { x: men[0].x, z: men[0].z }];
    goal.carrier = men[0].id;
    // The way they are walking, which they face; at first, toward us.
    goal.facing = 0;
    goal.was = { x: men[0].x, z: men[0].z };
    state.ranks = root.Mission1.GUARDS;
    radio(state, '"Got it!" Cover the two carrying it.');
  }

  function carry(state, goal, men, dt) {
    const [front, rear] = men, leader = root.Sim.leaderOf(state), last = goal.trail[goal.trail.length - 1];
    if (front !== leader) {
      if (dist(front, leader) > AHEAD) walkTo(state, front, { x: leader.x, z: leader.z });
      else if (front.order === 'move') Object.assign(front, { order: 'defend', path: [] });
    }
    if (dist(front, last) > 0.25) goal.trail.push({ x: front.x, z: front.z });
    if (goal.trail.length > 80) goal.trail.splice(0, goal.trail.length - 80);
    if (dist(front, goal.was) > 0.01) goal.facing = Math.atan2(front.x - goal.was.x, front.z - goal.was.z);
    goal.was = { x: front.x, z: front.z };
    if (rear) shift(state, rear, place(state, goal, front, rear), dt);
    const tail = rear || behind(goal.trail, HALF * 2);
    Object.assign(goal.toy, {
      x: (front.x + tail.x) / 2, z: (front.z + tail.z) / 2,
      heading: dist(front, tail) > 0.1 ? Math.atan2(front.x - tail.x, front.z - tail.z) : goal.toy.heading,
    });
    for (const u of men) {
      load(u);
      u.facing = goal.facing;
    }
  }

  // Up the plank, the eastern man first and the other at his heels, to the
  // barrel's rim. Points are [x, height, z]; a man that high is drawn where a man
  // on the ground further north would be.
  function startClimb(state, goal, men) {
    const { RAMP } = root.Mission2;
    men.sort((a, b) => b.x - a.x);
    goal.bearers = men.map((u) => u.id);
    const up = [[RAMP.foot[0], 0, RAMP.foot[1]], [RAMP.top[0], RAMP.high, RAMP.top[1]]];
    goal.paths = men.map((u, k) => [...men.slice(0, k + 1).reverse().map((m) => [m.x, 0, m.z]), ...up]);
    Object.assign(goal, { step: 'climbing', climb: 0 });
    Object.assign(goal.toy, { lift: 0, tilt: 0, heading: Math.PI / 2 });
    radio(state, 'Up the plank with it!');
  }

  function climb(state, goal, dt) {
    const COT = Math.cos(0.9) / Math.sin(0.9);
    const length = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    goal.climb += UP * dt;
    let there = false;
    goal.bearers.forEach((id, k) => {
      const u = unit(state, id), path = goal.paths[k];
      let left = goal.climb, n = 1;
      while (n < path.length - 1 && left > length(path[n - 1], path[n])) left -= length(path[n - 1], path[n++]);
      const a = path[n - 1], b = path[n], t = Math.min(1, left / (length(a, b) || 1));
      const [x, y, z] = a.map((v, i) => v + (b[i] - v) * t);
      // Done once the first man is at the top; the other holds his end out from below.
      if (!k) there = n === path.length - 1 && t === 1;
      Object.assign(u, { x, z: z - y * COT, moving: true, path: [], order: 'defend', facing: Math.PI / 2 });
      load(u);
      u.lift = y;
    });
    const [front, rear] = goal.bearers.map((id) => unit(state, id));
    const tail = rear || front;
    Object.assign(goal.toy, {
      x: (front.x + tail.x) / 2, z: (front.z + (front.lift || 0) * COT + tail.z + (tail.lift || 0) * COT) / 2,
      lift: ((front.lift || 0) + (tail.lift || 0)) / 2,
      tilt: Math.atan2((front.lift || 0) - (tail.lift || 0), Math.max(1, front.x - tail.x)),
    });
    if (there) {
      goal.step = 'dropping';
      goal.since = state.time;
      goal.from = { ...goal.toy };
      for (const id of goal.bearers) Object.assign(unit(state, id), { moving: false });
    }
  }

  // Off the rim and down into the water. `sink` is how far it has gone from
  // being held up to lying in it.
  function drop(state, goal) {
    const { BARREL } = root.Mission2, t = Math.min(1, (state.time - goal.since) / DROP), { from } = goal;
    Object.assign(goal.toy, {
      x: from.x + (BARREL.x - from.x) * t, z: BARREL.z, tipped: t, sink: t, tilt: from.tilt * (1 - t),
      lift: from.lift + (BARREL.high - from.lift) * t * t,
    });
    for (const id of goal.bearers) {
      const u = unit(state, id);
      load(u);
      u.hoist = t < 0.4;
    }
    if (t < 1) return;
    goal.step = 'sunk';
    const COT = Math.cos(0.9) / Math.sin(0.9);
    for (const [dx, dz] of [[0, 0], [-1, 0.5], [1, -0.5], [0.4, 1], [-0.5, -1]]) {
      state.events.push({ type: 'splash', x: BARREL.x + dx, z: BARREL.z + dz - BARREL.high * COT });
    }
    radio(state, '"SPLOOSH!"');
  }

  // One shot on the plank, and down it all comes, to the foot.
  function fallen(state, goal) {
    const { RAMP } = root.Mission2;
    release(state, goal);
    Object.assign(goal, { step: 'lying', bearers: [], toy: { x: RAMP.foot[0] - 1, z: RAMP.foot[1], heading: Math.PI / 2 } });
    radio(state, DROPPED);
  }

  // Judges a step; true once the GameToy is in the water.
  function step(state, goal, dt) {
    const leader = root.Sim.leaderOf(state);
    if (goal.step === 'sunk') return true;
    if (goal.step === 'climbing') {
      if (goal.bearers.every((id) => unit(state, id).alive)) climb(state, goal, dt);
      else fallen(state, goal);
    } else if (goal.step === 'dropping') drop(state, goal);
    else {
      let men = goal.bearers.map((id) => unit(state, id)).filter((u) => u?.alive);
      if (goal.step !== 'lying' && men.length < goal.bearers.length) {
        release(state, goal);
        Object.assign(goal, { step: 'lying', bearers: [] });
        radio(state, DROPPED);
        return false;
      }
      if (goal.step === 'lying' && green(state).some((u) => dist(u, goal.toy) < NEAR)) {
        choose(state, goal);
        goal.step = 'lifting';
        men = goal.bearers.map((id) => unit(state, id));
      }
      if (goal.step === 'lifting') {
        // He may stand at either end; the nearer to its front takes that.
        const spots = ends(goal.toy);
        if (men.length === 2 && dist(men[0], spots[1]) + dist(men[1], spots[0]) < dist(men[0], spots[0]) + dist(men[1], spots[1])) {
          goal.bearers.reverse();
          men.reverse();
        }
        men.forEach((u, k) => walkTo(state, u, spots[k]));
        if (men.every((u) => u.kind === 'leader' || dist(u, goal.toy) < HALF + 1.5)) lift(state, goal, men);
      }
      if (goal.step === 'carried') {
        carry(state, goal, men, dt);
        const { RAMP } = root.Mission2, foot = { x: RAMP.foot[0], z: RAMP.foot[1] };
        if (dist(men[0], foot) < 5 && (dist(leader, foot) < 5 || men[0] === leader)) startClimb(state, goal, men);
      }
    }
    return false;
  }

  const words = (goal) => (goal.step === 'lying' ? 'Get the GameToy' : goal.step === 'sunk' ? 'Dunked!' : 'To the rain barrel');

  root.GameToy = { setup, step, words, ends };
})(typeof window !== 'undefined' ? window : globalThis);
