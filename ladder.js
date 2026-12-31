// The rescue in campaign mission 1: three of ours are stuck in the watering can
// until the patrol carries the garden fork to it and leans it there for them to
// climb. Rules only; where things are is in mission1.js. missions.js steps it.
(function (root) {
  const CLIMB = 4.5; // tiles a second, up and over the fork
  const ON = 0.35; // above the middle of what he walks on
  const RAISE = 0.9; // seconds to set the fork up against the can
  const COT = Math.cos(0.9) / Math.sin(0.9);
  const near = (a, b, far) => Math.hypot(a.x - b.x, a.z - b.z) < far;
  const green = (state) => state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held');
  const unit = (state, id) => state.units.find((u) => u.id === id);
  // A radio call, with the names of the recordings that speak it. An `aside` is
  // dropped while the radio is talking.
  const radio = (state, text, voice, aside) => state.events.push({ type: 'radio', text, voice, aside });

  // What has happened: 'stuck', 'fetching' the fork, 'carrying' it, 'raising' it
  // onto the can, or 'out'.
  function setup(state) {
    const M = root.Mission1;
    const trapped = M.stuck().map(([x, z]) => Object.assign(root.Sim.addUnit(state, 'green', 'rifle', x, z), { order: 'held' }).id);
    const pests = state.units.filter((u) => u.group === 'harass').map((u) => ({ id: u.id, next: 0 }));
    state.ladder = { step: 'stuck', heard: false, bearers: [], heading: 0, was: null, raise: null, climbers: [], trapped, pests };
  }

  // The tan men round the can shoot at it, which hurts nobody inside, until they
  // have somebody else to think about.
  function pester(state, leader) {
    const { CAN } = root.Mission1;
    for (const pest of state.ladder.pests) {
      const u = unit(state, pest.id);
      if (!u?.alive || u.moving || state.time < pest.next || green(state).some((g) => near(g, u, 10.5))) continue;
      pest.next = state.time + 1 + state.random() * 2;
      const tx = CAN.x + (state.random() - 0.5) * 4, tz = CAN.z + 2;
      u.facing = Math.atan2(tx - u.x, tz - u.z);
      if (near(leader, u, 18)) state.events.push({ type: 'shot', id: u.id, x: u.x, z: u.z, hit: true, tx, tz });
    }
  }

  // ---------- carrying ----------
  // The leader and up to two more walk in single file with the fork on their
  // helmets, arms up, so that they cannot shoot. It goes where the leader goes.
  function takeUp(state, leader) {
    const { LIE, GUARDS } = root.Mission1;
    Object.assign(state.ladder, { bearers: [leader.id], heading: Math.atan2(LIE.b[0] - LIE.a[0], LIE.b[2] - LIE.a[2]), was: { x: leader.x, z: leader.z } });
    Object.assign(leader, { order: 'defend', path: [] });
    state.ranks = GUARDS;
  }

  function setDown(state) {
    for (const id of state.ladder.bearers) unit(state, id).hoist = false;
    state.ladder.bearers = [];
    state.ranks = root.Mission1.WEDGE;
  }

  function bear(state, leader, dt) {
    const ladder = state.ladder, { GAP } = root.Mission1;
    ladder.bearers = ladder.bearers.filter((id) => unit(state, id).alive);
    const spare = green(state).filter((u) => !ladder.bearers.includes(u.id))
      .sort((a, b) => Math.hypot(a.x - leader.x, a.z - leader.z) - Math.hypot(b.x - leader.x, b.z - leader.z));
    while (ladder.bearers.length < 3 && spare.length) ladder.bearers.push(spare.shift().id);
    // It swings round after the way the leader is walking.
    const dx = leader.x - ladder.was.x, dz = leader.z - ladder.was.z;
    ladder.was = { x: leader.x, z: leader.z };
    if (Math.hypot(dx, dz) > 0.02) {
      const to = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(to - ladder.heading), Math.cos(to - ladder.heading));
      ladder.heading += Math.max(-4 * dt, Math.min(4 * dt, turn));
    }
    leader.advance = false; // with his arms up there is nothing to stop for
    const facing = ladder.heading;
    ladder.bearers.map((id) => unit(state, id)).forEach((u, k) => {
      if (k) {
        Object.assign(u, {
          x: leader.x - Math.sin(facing) * GAP * k, z: leader.z - Math.cos(facing) * GAP * k,
          moving: leader.moving, path: [], order: 'follow', stirred: true,
        });
      }
      Object.assign(u, { hoist: true, facing, posture: null, ducking: false, still: 0, cooldown: Math.max(u.cooldown, 0.5) });
    });
  }

  // ---------- climbing out ----------
  // Up a tine from the muck, over the bend on the rim and down the handle, one
  // man after another. Points are [x, height, z]; a man that high is drawn where
  // a man on the ground further north would be.
  function wayOut(man) {
    const { LEAN, MUCK, TINE } = root.Mission1;
    const on = (p) => [p[0] + LEAN.at.x, p[1] + ON, p[2] + LEAN.at.z];
    const heel = on(LEAN.b), foot = on(LEAN.a);
    const tip = heel.map((v, k) => v + LEAN.way[k] * TINE);
    return [[man.x, MUCK, man.z + MUCK * COT], tip, heel, foot, [foot[0] + 1.2, 0, foot[2] + 0.4]];
  }

  function climb(state, dt) {
    const ladder = state.ladder, { CAN } = root.Mission1;
    for (const c of ladder.climbers) {
      if (state.time < c.start) continue;
      c.done += CLIMB * dt;
      const man = unit(state, c.id), length = (n) => Math.hypot(...c.path[n].map((v, i) => v - c.path[n - 1][i]));
      let left = c.done, k = 1;
      while (k < c.path.length && left > length(k)) left -= length(k++);
      if (k === c.path.length) {
        c.landed = true;
        Object.assign(man, { path: [], moving: false, sortZ: undefined });
        root.Sim.command(state, 'follow', null, [man.id]);
        man.order = 'follow';
        if (ladder.climbers.every((other) => other.landed)) radio(state, '"We\'re out! Thanks!" Three riflemen join you.', ['out']);
        continue;
      }
      const a = c.path[k - 1], b = c.path[k], [x, y, z] = a.map((v, i) => v + ((b[i] - v) * left) / length(k));
      // Drawn over the can and the fork until he is down.
      Object.assign(man, { x, z: z - y * COT, moving: true, facing: Math.atan2(b[0] - a[0], b[2] - a[2]), sortZ: CAN.z + 3 });
    }
    ladder.climbers = ladder.climbers.filter((c) => !c.landed);
  }

  function step(state, dt) {
    const ladder = state.ladder, leader = root.Sim.leaderOf(state);
    const { CAN, byFork, byCan, RESTS, BEHIND, AHEAD } = root.Mission1;
    pester(state, leader);
    if (ladder.step === 'stuck' && !ladder.heard && near(leader, CAN, 14)) {
      ladder.heard = true;
      radio(state, '"We\'re stuck in the watering can! Find something to lean against it!"', ['stuck', 'lean']);
    } else if (ladder.step === 'fetching' && near(leader, byFork, 3)) {
      ladder.step = 'carrying';
      takeUp(state, leader);
      radio(state, '"Got the fork!" Now get it to the watering can.', ['got']);
    } else if (ladder.step === 'carrying' && near(leader, byCan, 2.5)) {
      // From over their heads onto the rim: the tines go up first.
      ladder.step = 'raising';
      Object.assign(leader, { order: 'defend', path: [] });
      const along = (d) => [leader.x + Math.sin(ladder.heading) * d, RESTS, leader.z + Math.cos(ladder.heading) * d];
      ladder.raise = { since: state.time, a: along(-BEHIND), b: along(AHEAD) };
    } else if (ladder.step === 'raising' && state.time - ladder.raise.since >= RAISE) {
      ladder.step = 'out';
      setDown(state);
      radio(state, 'The fork is up against the can.');
      radio(state, '"Climb, boys!"', ['climb']);
      ladder.climbers = ladder.trapped.map((id, k) => ({ id, path: wayOut(unit(state, id)), done: 0, start: state.time + 1 + k * 1.1 }));
    }
    if (ladder.bearers.length) bear(state, leader, dt);
    if (ladder.climbers.length) climb(state, dt);
  }

  // Whether a spot on the ground is on the lying fork.
  function onFork(spot) {
    const { fork, ASKEW, LONG } = root.Mission1;
    const dx = spot.x - fork.x, dz = spot.z - fork.z;
    const along = Math.max(-1, Math.min(1, (dx * ASKEW[0] - dz * ASKEW[1]) / (LONG / 2) ** 2));
    return Math.hypot(dx - along * ASKEW[0], dz + along * ASKEW[1]) < 2;
  }

  // A tap on the ground with the leader: on the fork or the can, or on the den
  // itself, it means something more. Returns where the squad goes, or null for an
  // ordinary move.
  function tap(state, spot) {
    const ladder = state.ladder, { CAN, DOOR, byFork, byCan } = root.Mission1;
    const seen = !state.fog || state.fog.seen(spot.x, spot.z);
    // Nobody can think of the fork until the men in the can have called. Once
    // they have, the can counts even where the fog still covers part of it.
    const atCan = spot.x > CAN.x - 6.5 && spot.x < CAN.x + 5 && spot.z > CAN.z - 8.5 && spot.z < CAN.z + 3.5;
    if (ladder.heard && (ladder.step === 'stuck' || ladder.step === 'fetching') && seen && onFork(spot)) {
      if (ladder.step === 'stuck') radio(state, '"Grab that garden fork!"', ['grab']);
      ladder.step = 'fetching';
      return byFork;
    }
    if (ladder.heard && atCan) {
      if (ladder.step === 'carrying') return byCan;
      if (ladder.step === 'stuck') radio(state, '"Find something to lean against it!"', ['lean'], true);
      return null;
    }
    const onDen = Math.abs(spot.x - DOOR.x) < 12 && spot.z < DOOR.z && !root.Sim.walkable(state, spot.x, spot.z);
    return onDen && seen && ladder.step !== 'carrying' && ladder.step !== 'raising' ? DOOR : null;
  }

  root.Ladder = { RAISE, setup, step, tap };
})(typeof window !== 'undefined' ? window : globalThis);
