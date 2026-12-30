// Jeeps, half-tracks and tanks. Rules only, like sim.js, which calls on this.
// A vehicle stands in `state.vehicles`, apart from the soldiers. Men who get in
// stay in `state.units` with `aboard` set, ride where it goes and cannot be hit.
(function (root) {
  const Sim = root.Sim;
  const { W, H, WATER, STATS, idx, seeded } = Sim;

  // Hits it can take, how fast it turns, how many ride in it and how big it is.
  const TYPES = {
    jeep: { hp: 140, turn: 5, seats: 3, radius: 0.85 },
    halftrack: { hp: 260, turn: 3, seats: 5, radius: 1 },
    tank: { hp: 420, turn: 1.8, seats: 2, radius: 1.05, crush: true },
  };
  // Alongside the soldiers' own, so that range and aim work as theirs do. The
  // half-track has a quick machine gun and the tank a gun that fires shells.
  STATS.jeep = { range: 0, delay: 1, damage: 0, speed: 5 };
  STATS.halftrack = { range: 8.5, delay: 0.3, damage: 8, speed: 3.5 };
  STATS.tank = { range: 9.5, delay: 4, damage: 60, speed: 2.2 };

  // What a tank drives straight over and breaks.
  const CRUSHED = ['bag', 'log', 'brick', 'fence', 'marble', 'flower', 'block', 'sprinkler'];
  const HALF = 0.72; // half the width of the ground it needs clear
  const BOARD = 0.9; // how near its side a man must be to climb in
  const EXPLOSIVE = 2; // blasts do this much more to a vehicle than to a man
  const SIGHT = 11, BEAT = 5;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const turnTo = (from, to, most) => {
    const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
    return from + Math.max(-most, Math.min(most, d));
  };
  const off = (a, b) => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
  const radiusOf = (v) => TYPES[v.kind].radius;

  function add(state, team, kind, x, z, facing = team === 'tan' ? -Math.PI / 2 : Math.PI / 2) {
    const tan = team === 'tan';
    const vehicle = {
      id: state.nextId++, vehicle: true, kind, x, z, facing, turret: facing, radius: TYPES[kind].radius,
      // A tan one comes with its crew moulded in; a green one is empty until boarded.
      team: tan ? 'tan' : null, crew: [], hp: TYPES[kind].hp, alive: true,
      maxHp: TYPES[kind].hp, order: tan ? 'guard' : 'defend', path: [], goal: null, focus: null,
      cooldown: 1, repath: 0, moving: false, post: { x, z }, rest: 2,
    };
    state.vehicles.push(vehicle);
    return vehicle;
  }

  const find = (state, id) => state.vehicles.find((v) => v.id === id && v.alive);
  const crewOf = (state, v) => v.crew.map((id) => state.units.find((u) => u.id === id));
  // The vehicle a soldier is riding in, if any.
  const rideOf = (state, unit) => (unit.aboard ? find(state, unit.aboard) : undefined);

  // ---------- driving ----------
  const cellAt = (x, z) => Math.floor(z) * W + Math.floor(x);
  // The cells under a vehicle centred at (x, z).
  function under(x, z) {
    const cells = [];
    for (let cz = Math.floor(z - HALF); cz <= Math.floor(z + HALF); cz++) {
      for (let cx = Math.floor(x - HALF); cx <= Math.floor(x + HALF); cx++) cells.push([cx, cz]);
    }
    return cells;
  }

  // Is the cell already under this vehicle? (A spot being tried out has no id.)
  const standsOn = (v, cx, cz) => v.id && cx >= Math.floor(v.x - HALF) && cx <= Math.floor(v.x + HALF)
    && cz >= Math.floor(v.z - HALF) && cz <= Math.floor(v.z + HALF);

  function drivable(state, v, x, z) {
    for (const [cx, cz] of under(x, z)) {
      if (cx < 0 || cz < 0 || cx >= W || cz >= H) return false;
      const i = cz * W + cx, prop = state.props[i];
      const blocked = state.terrain[i] === WATER || (prop && !(TYPES[v.kind].crush && CRUSHED.includes(prop)));
      // What is already under it cannot pin it there: a bridge can be blown from beneath it.
      if (blocked && !standsOn(v, cx, cz)) return false;
    }
    const here = { x, z };
    // Never into another one. Two already touching may still draw apart.
    return state.vehicles.every((o) => o === v || !o.alive || dist(here, o) >= 1.8 || dist(here, o) > dist(v, o));
  }

  function clearDrive(state, v, a, b) {
    const steps = Math.ceil(dist(a, b) / 0.25);
    for (let n = 1; n <= steps; n++) {
      if (!drivable(state, v, a.x + ((b.x - a.x) * n) / steps, a.z + ((b.z - a.z) * n) / steps)) return false;
    }
    return true;
  }

  // The way to drive to `to`, or as near it as can be reached. Routes run through
  // the corners of tiles, so that there is room on every side.
  function route(state, v, to) {
    const N = W + 1, key = (x, z) => z * N + x;
    const at = (k) => ({ x: k % N, z: Math.floor(k / N) });
    const cost = new Map(), came = new Map(), closed = new Set(), open = new Map();
    // Sets off from a corner it can drive straight to: the nearest may be past a block.
    for (let reach = 0; reach < 2 && !open.size; reach++) {
      for (let z = Math.floor(v.z) - reach; z <= Math.ceil(v.z) + reach; z++) {
        for (let x = Math.floor(v.x) - reach; x <= Math.ceil(v.x) + reach; x++) {
          if (x < 1 || z < 1 || x >= W || z >= H || !clearDrive(state, v, v, { x, z })) continue;
          cost.set(key(x, z), dist(v, { x, z }));
          open.set(key(x, z), dist(v, { x, z }) + dist({ x, z }, to));
        }
      }
    }
    let closest;
    while (open.size) {
      let cur, low = Infinity;
      for (const [k, f] of open) if (f < low) { low = f; cur = k; }
      open.delete(cur);
      closed.add(cur);
      const here = at(cur);
      if (closest === undefined || dist(here, to) < dist(at(closest), to)) closest = cur;
      if (dist(here, to) < 0.75) break;
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const x = here.x + dx, z = here.z + dz, k = key(x, z);
          if ((!dx && !dz) || x < 1 || z < 1 || x >= W || z >= H || closed.has(k) || !drivable(state, v, x, z)) continue;
          if (dx && dz && (!drivable(state, v, here.x + dx, here.z) || !drivable(state, v, here.x, here.z + dz))) continue;
          const g = cost.get(cur) + (dx && dz ? 1.414 : 1);
          if (g >= (cost.has(k) ? cost.get(k) : Infinity)) continue;
          cost.set(k, g);
          came.set(k, cur);
          open.set(k, g + dist({ x, z }, to));
        }
      }
    }
    const corners = [];
    for (let k = closest; k !== undefined; k = came.get(k)) corners.unshift(at(k));
    const path = [];
    let from = { x: v.x, z: v.z };
    for (let i = 0; i < corners.length; ) {
      let j = corners.length - 1;
      while (j > i && !clearDrive(state, v, from, corners[j])) j--;
      from = corners[j];
      path.push(from);
      i = j + 1;
    }
    // Already as near as it can get.
    if (path.length === 1 && dist(v, path[0]) < 0.2) return [];
    return path;
  }

  const driveTo = (state, v, point) => { v.path = route(state, v, point); };

  function drive(state, v, dt) {
    v.moving = false;
    while (v.path.length && dist(v, v.path[0]) < 0.2) v.path.shift();
    const next = v.path[0];
    if (!next) return;
    const heading = Math.atan2(next.x - v.x, next.z - v.z), before = off(v.facing, heading);
    v.facing = turnTo(v.facing, heading, TYPES[v.kind].turn * dt);
    v.moving = true; // swinging round counts: nobody climbs aboard or plants a mortar beside it
    if (before > 0.7 && (v.kind === 'tank' || dist(v, next) < 1.5)) return; // turns on the spot first
    const step = Math.min(dist(v, next), STATS[v.kind].speed * (before > 0.35 ? 0.55 : 1) * dt);
    const x = v.x + ((next.x - v.x) / (dist(v, next) || 1)) * step, z = v.z + ((next.z - v.z) / (dist(v, next) || 1)) * step;
    // Clipping a corner, it slides along it.
    const clear = [[x, z], [x, v.z], [v.x, z]]
      .find(([a, b]) => Math.hypot(a - v.x, b - v.z) > step * 0.3 && drivable(state, v, a, b));
    if (!clear) {
      v.path = [];
      v.moving = false;
      return;
    }
    [v.x, v.z] = clear;
    if (!TYPES[v.kind].crush) return;
    for (const [cx, cz] of under(v.x, v.z)) {
      const i = cz * W + cx, prop = state.props[i];
      if (!prop) continue;
      state.props[i] = null;
      state.events.push({ type: 'shatter', i, prop, x: v.x, z: v.z });
    }
  }

  // Men are shoved out of the way, and cannot walk through one that has stopped.
  function shoveAside(state) {
    state.parked.clear();
    for (const v of state.vehicles) {
      if (!v.alive) continue;
      const room = radiusOf(v) + 0.2;
      for (const u of state.units) {
        if (!u.alive || u.aboard || u.order === 'held' || (u.order === 'board' && u.ride === v.id)) continue;
        const d = dist(u, v);
        if (d >= room) continue;
        const nx = d > 0.001 ? (u.x - v.x) / d : 1, nz = d > 0.001 ? (u.z - v.z) / d : 0;
        for (const [dx, dz] of [[nx, nz], [-nz, nx], [nz, -nx]]) {
          const x = v.x + dx * room, z = v.z + dz * room;
          if (x < 0 || z < 0 || x >= W || z >= H || state.props[cellAt(x, z)]) continue;
          Object.assign(u, { x, z });
          break;
        }
      }
      if (v.moving) continue;
      for (const [cx, cz] of under(v.x, v.z)) {
        if (Math.hypot(cx + 0.5 - v.x, cz + 0.5 - v.z) < radiusOf(v)) state.parked.add(cz * W + cx);
      }
    }
  }

  // ---------- getting in and out ----------
  const seatsLeft = (state, v) => TYPES[v.kind].seats - v.crew.length
    - state.units.filter((u) => u.alive && u.order === 'board' && u.ride === v.id).length;

  // Sends men to climb into a green or empty vehicle: those in `ids`, or else the
  // leader and whoever is nearest, as many as there is room for.
  function board(state, id, ids) {
    const v = find(state, id);
    if (!v || v.team === 'tan') return 0;
    const free = state.units.filter((u) => u.alive && u.team === 'green' && !u.aboard && u.order !== 'held'
      && (ids && ids.length ? ids.includes(u.id) : true));
    free.sort((a, b) => (b.kind === 'leader') - (a.kind === 'leader') || dist(a, v) - dist(b, v));
    const chosen = free.slice(0, Math.max(0, seatsLeft(state, v)));
    for (const u of chosen) Object.assign(u, { order: 'board', ride: v.id, path: [], repath: 0, focus: null });
    return chosen.length;
  }

  // A man on his way: walk up to it and climb in.
  function approach(state, unit, moveTo) {
    const v = find(state, unit.ride);
    if (!v || v.team === 'tan' || v.crew.length >= TYPES[v.kind].seats) {
      unit.order = unit.kind === 'leader' ? 'defend' : 'follow';
      unit.path = [];
    } else if (dist(unit, v) <= radiusOf(v) + BOARD) {
      Object.assign(unit, { aboard: v.id, x: v.x, z: v.z, path: [], moving: false, posture: null, set: 0, order: 'defend', aid: null });
      v.crew.push(unit.id);
      v.team = 'green';
      if (unit.kind === 'leader') v.order = 'defend';
      state.events.push({ type: 'boarded', id: v.id });
    } else if (unit.repath <= 0) {
      unit.repath = 0.5;
      moveTo(state, unit, v);
    }
  }

  // Everyone out, onto the nearest open ground beside it.
  function disembark(state, id) {
    const v = find(state, id);
    if (!v || !v.crew.length) return 0;
    const men = crewOf(state, v), led = men.some((u) => u.kind === 'leader');
    let turn = v.facing + Math.PI / 2;
    for (const u of men) {
      let spot = null;
      for (let n = 0; n < 24 && !spot; n++, turn += Math.PI / 4) {
        const r = radiusOf(v) + 0.45 + Math.floor(n / 8) * 0.7;
        const x = v.x + Math.sin(turn) * r, z = v.z + Math.cos(turn) * r;
        if (Sim.walkable(state, x, z) && state.terrain[cellAt(x, z)] !== WATER
          && !state.units.some((o) => o.alive && !o.aboard && dist(o, { x, z }) < 0.8)) spot = { x, z };
      }
      spot = spot || Sim.nearestWalkable(state, v.x, v.z, true) || { x: v.x, z: v.z };
      Object.assign(u, { x: spot.x, z: spot.z, aboard: null, stirred: true, path: [], facing: v.facing, windup: 0, aid: null,
        order: u.kind !== 'leader' && led ? 'follow' : 'defend' });
      if (led) u.recalled = true;
    }
    v.crew = [];
    v.team = null;
    v.order = 'defend';
    v.path = [];
    v.focus = null;
    v.held = false;
    v.aid = null;
    return men.length;
  }

  // ---------- fighting ----------
  // Whether a soldier's or vehicle's weapon does anything to a vehicle: bullets
  // go through a jeep but bounce off armour.
  const hurts = (kind, target) => kind !== 'jeep'
    && (target === 'jeep' || !['leader', 'rifle', 'halftrack'].includes(kind));

  function damage(state, v, amount, source, blast) {
    if (!v.alive) return;
    v.hp -= blast ? amount * EXPLOSIVE : amount;
    if (v.team === 'tan' && source) Sim.alert(state, v, source);
    if (v.hp > 0) return;
    v.hp = 0;
    const men = crewOf(state, v);
    disembark(state, v.id);
    v.alive = false;
    state.events.push({ type: 'wrecked', id: v.id, kind: v.kind, team: v.team, x: v.x, z: v.z, facing: v.facing });
    // Those aboard are thrown out, and some of them knocked over.
    for (const u of men) Sim.damage(state, u, u.maxHp * 0.7, source, blast || { x: v.x, z: v.z });
  }

  const gunned = (v) => STATS[v.kind].damage > 0;

  // Lays the gun on the target and fires once it bears.
  function shoot(state, v, target, dt) {
    const want = Math.atan2(target.x - v.x, target.z - v.z);
    v.turret = turnTo(v.turret, want, (v.kind === 'tank' ? 1.6 : 4) * dt);
    if (v.cooldown > 0 || off(v.turret, want) > 0.12) return;
    const s = STATS[v.kind];
    v.cooldown = s.delay * (0.85 + state.random() * 0.3);
    if (v.kind === 'tank') {
      if (v.moving) return;
      Sim.launch(state, { id: v.id, team: v.team, x: v.x, z: v.z },
        target.x + (state.random() - 0.5) * 0.9, target.z + (state.random() - 0.5) * 0.9);
      state.rockets[state.rockets.length - 1].kind = 'tank';
      return;
    }
    const chance = (Sim.inCover(state, target, v) ? 0.25 : 0.55) * (v.moving ? 0.6 : 1) * (v.team === 'tan' ? 0.7 : 1);
    const hit = state.random() < chance;
    state.events.push({
      type: 'shot', id: v.id, x: v.x, z: v.z, hit,
      tx: target.x + (hit ? 0 : state.random() - 0.5), tz: target.z + (hit ? 0 : state.random() - 0.5),
    });
    if (hit) Sim.damage(state, target, s.damage, v, false);
  }

  // Everyone in a jeep fires over its sides. Heavy weapons wait for it to stand.
  function fireFromJeep(state, v, dt) {
    for (const u of crewOf(state, v)) {
      u.cooldown -= dt;
      u.moving = v.moving;
      if (u.windup > 0) { // a grenade or mortar round on its way
        u.windup -= dt;
        if (u.windup <= 0) Sim.release(state, u);
        continue;
      }
      if (u.cooldown > 0 || (v.moving && u.kind !== 'rifle' && u.kind !== 'leader')) continue;
      const { range, min = 0 } = STATS[u.kind];
      const target = Sim.findTarget(state, u, range, Sim.lobs(u), min);
      if (target) Sim.fire(state, u, target);
    }
  }

  // Whether the vehicle, or anyone in a jeep, can hit the enemy from here.
  const inReach = (state, v, foe) => (gunned(v) ? [v] : crewOf(state, v))
    .some((w) => (!foe.vehicle || hurts(w.kind, foe.kind)) && Sim.canHit(state, w, foe));

  // A tan crew beats about its post, goes for what it sees and comes home again.
  function tanCrew(state, v, target, dt) {
    const seen = Sim.findTarget(state, v, SIGHT);
    if (seen) {
      Sim.alert(state, v, seen);
      v.order = 'hunt';
      v.goal = { x: seen.x, z: seen.z };
    }
    if (v.order === 'hunt') {
      if (target) v.path = [];
      else if (v.repath <= 0) {
        v.repath = 1;
        if (dist(v, v.goal) > 2) driveTo(state, v, v.goal);
        if (!v.path.length || dist(v, v.goal) <= 2) {
          v.order = 'guard';
          v.path = [];
          v.rest = 2;
        }
      }
    } else if (!v.path.length) {
      v.rest -= dt;
      if (v.rest > 0) return;
      v.rest = 4 + state.random() * 6;
      // Back toward its post, or a short turn about it.
      const a = state.random() * Math.PI * 2, r = dist(v, v.post) > BEAT ? 0 : 2 + state.random() * (BEAT - 2);
      driveTo(state, v, { x: v.post.x + Math.sin(a) * r, z: v.post.z + Math.cos(a) * r });
    }
  }

  function think(state, v, dt) {
    v.cooldown -= dt;
    v.repath -= dt;
    const manned = v.team === 'tan' || v.crew.length > 0;
    if (!manned) {
      v.moving = false;
      return;
    }
    const chosen = v.focus && (state.units.find((u) => u.id === v.focus) || find(state, v.focus));
    if (v.focus && !(chosen && chosen.alive)) v.focus = null; // gone, or knocked over
    const target = !gunned(v) ? null : chosen && Sim.canHit(state, v, chosen) ? chosen : Sim.findTarget(state, v, STATS[v.kind].range);

    // A crewed one of ours answers a hit on a friend unless told to hold, then
    // goes back where it was.
    const helping = v.team !== 'tan' && Sim.aidFoe(state, v);
    if (v.aid && !helping) {
      if (v.order !== 'defend' || dist(v, v.aid.back) < 1.2) v.aid = null;
      else if (!v.path.length && v.repath <= 0) {
        v.repath = 1;
        driveTo(state, v, v.aid.back);
        if (!v.path.length) v.aid = null;
      }
    }

    if (v.team === 'tan') tanCrew(state, v, target, dt);
    else if (helping) {
      if (inReach(state, v, helping)) v.path = [];
      else if (v.repath <= 0) {
        v.repath = 0.6;
        driveTo(state, v, helping);
      }
    } else if (v.order === 'follow') {
      const leader = Sim.leaderOf(state);
      if (leader && v.repath <= 0 && !v.crew.includes(leader.id)) {
        v.repath = 0.6;
        const way = state.heading, back = 4.5;
        const spot = { x: leader.x - Math.sin(way) * back, z: leader.z - Math.cos(way) * back };
        if ((state.marched || v.recalled) && dist(v, spot) > 2) driveTo(state, v, spot);
      }
    } else if (v.order === 'move' || v.order === 'attack') {
      const arrived = !v.path.length && dist(v, v.goal) <= 1.5;
      if (target && (v.order === 'attack' || (v.advance && !arrived))) {
        v.path = [];
        if (v.order === 'move' && !v.halted) state.events.push({ type: 'contact', id: v.id });
        v.halted = true;
      } else {
        v.halted = false;
        if (arrived) v.order = 'defend';
        else if (!v.path.length && v.repath <= 0) {
          v.repath = 1;
          driveTo(state, v, v.goal);
          if (!v.path.length) v.order = 'defend';
        }
      }
    } else if (v.order === 'assault') {
      const close = gunned(v) ? target === chosen : chosen && dist(v, chosen) <= 6.5 && Sim.canSee(state, v, chosen);
      if (!v.focus || close) {
        v.order = 'defend';
        v.path = [];
      } else if (v.repath <= 0) {
        v.repath = 0.6;
        driveTo(state, v, chosen);
      }
    } else if (v.order === 'blast') {
      const d = dist(v, v.goal);
      if (d > STATS.tank.range - 0.5 && !v.path.length && v.repath <= 0) {
        v.repath = 1;
        driveTo(state, v, v.goal);
      } else if (d <= STATS.tank.range) {
        v.path = [];
        const want = Math.atan2(v.goal.x - v.x, v.goal.z - v.z);
        v.turret = turnTo(v.turret, want, 1.6 * dt);
        if (v.cooldown <= 0 && off(v.turret, want) < 0.05) {
          v.cooldown = STATS.tank.delay;
          v.order = 'defend';
          Sim.launch(state, { id: v.id, team: v.team, x: v.x, z: v.z }, v.goal.x, v.goal.z);
          state.rockets[state.rockets.length - 1].kind = 'tank';
        }
      }
    }

    drive(state, v, dt);
    if (v.order !== 'blast') {
      if (target) shoot(state, v, target, dt);
      else v.turret = turnTo(v.turret, v.facing, 2 * dt); // back to the front
    }
    if (v.kind === 'jeep') fireFromJeep(state, v, dt);
  }

  function step(state, dt) {
    for (const v of state.vehicles) if (v.alive) think(state, v, dt);
    state.vehicles = state.vehicles.filter((v) => v.alive);
    shoveAside(state);
    for (const v of state.vehicles) {
      for (const u of crewOf(state, v)) Object.assign(u, { x: v.x, z: v.z, moving: v.moving, facing: v.facing });
    }
  }

  // ---------- orders ----------
  // The green vehicles an order to `ids` is meant for: those named, and those any
  // named man is riding in. With no ids, every one the leader is not driving.
  function ordered(state, ids) {
    const leader = Sim.leaderOf(state);
    return state.vehicles.filter((v) => v.alive && v.team === 'green' && (ids
      ? ids.includes(v.id) || v.crew.some((id) => ids.includes(id))
      : !(leader && v.crew.includes(leader.id))));
  }

  function order(state, v, name, point, run = false) {
    if (name === 'follow' && v.crew.includes(Sim.leaderOf(state).id)) return;
    // As for a man: sent across the ground it stops to fight, unless already at it
    // or told to run.
    const advance = !run && name === 'move' && !((v.order === 'move' && v.halted)
      || (gunned(v) && Sim.findTarget(state, v, STATS[v.kind].range)));
    Object.assign(v, { order: name, path: [], repath: 0, focus: null, recalled: name === 'follow', advance, halted: false,
      held: name === 'defend', aid: null });
    if (point) {
      v.goal = { x: point.x, z: point.z };
      driveTo(state, v, v.goal);
    }
  }

  function engage(state, v, target) {
    // A jeep has no gun of its own, but those riding in it do once close enough.
    const armed = gunned(v) ? [v] : crewOf(state, v);
    if (!v.crew.length || !armed.some((w) => hurts(w.kind, target.vehicle ? target.kind : 'jeep'))) return false;
    Object.assign(v, { focus: target.id, path: [], repath: 0, order: 'assault', held: false, aid: null });
    return true;
  }

  // ---------- setting a map ----------
  // The nearest spot to (x, z) with room for a vehicle and nobody standing on it.
  function room(state, kind, x, z, men) {
    const probe = { kind, x, z };
    for (let r = 0; r < 14; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const spot = { x: Math.round(x) + dx, z: Math.round(z) + dz };
          if (spot.x < 2 || spot.z < 2 || spot.x > W - 2 || spot.z > H - 2) continue;
          Object.assign(probe, spot);
          if (drivable(state, probe, spot.x, spot.z) && men.every((m) => dist(m, spot) > 2.2)) return spot;
        }
      }
    }
    return null;
  }

  // Parks each side's vehicles on a new map: an empty jeep and one other for the
  // green patrol, and the third, crewed, for the tan camp.
  function muster(state, start, camp, men) {
    const rand = seeded(state.seed ^ 0x6a09e667), tank = rand() < 0.5, side = rand() < 0.5 ? 1 : -1;
    const posts = [
      [null, 'jeep', start.x + 3, start.z + side * 4],
      [null, tank ? 'tank' : 'halftrack', start.x + 1, start.z - side * 5],
      ['tan', tank ? 'halftrack' : 'tank', camp.x - 3, camp.z - side * 4],
    ];
    for (const [team, kind, x, z] of posts) {
      const spot = room(state, kind, x, z, men);
      if (spot) add(state, team, kind, spot.x, spot.z);
    }
  }

  root.Vehicles = {
    TYPES, add, find, rideOf, crewOf, board, approach, disembark, damage, hurts, step, ordered, order, engage,
    muster, room, drivable, route, seatsLeft,
  };
})(typeof window !== 'undefined' ? window : globalThis);
