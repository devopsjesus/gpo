// What a battle is for. Rules only, like sim.js: a mission sets up the board and
// then judges it on every step. Without one, the aim is to knock over every tan
// soldier.
(function (root) {
  const LIST = [
    { id: 'rout', name: 'Clear out', title: 'Clear the tabletop', brief: 'Cross the tabletop and knock out every tan soldier and vehicle.' },
    { id: 'flag', name: 'Flag', title: 'Capture the flag', brief: 'Take the tan flag from their camp and carry it back to yours. If its carrier falls, send another man for it.' },
    { id: 'rescue', name: 'Rescue', title: 'Rescue', brief: 'One of your men is held in the tan camp. Reach him, then bring him home to your flag, still standing.' },
    { id: 'hold', name: 'Hold', title: 'Hold the fort', brief: 'Two more bazooka men join you. Hold three minutes or beat four raids. Lose if three of five buildings fall.' },
  ];
  const TOUCH = 1.2, HOME = 1.8;
  // Holding the fort: how long to last, how near the fort a man guards it, and
  // how long raiders must stand there unopposed to overrun it.
  const HOLD = 180, GUARD = 3.5, REACH = 2.5, CAPTURE = 8;
  const FORT = 7; // tiles from the middle of the compound to its barricades
  // The fort is lost once this many of its buildings are down.
  const RAZED = 3;
  // Raiding parties: when each sets out, from where, who is in it and what
  // armour comes too. The bazooka men are after the buildings.
  const WAVES = [
    [10, 'camp', ['rifle', 'rocket']],
    [45, 'flank', ['rifle', 'rifle', 'rocket']],
    [85, 'other', ['rifle', 'rifle', 'grenade', 'rifle'], 'halftrack'],
    [125, 'rear', ['rifle', 'rifle', 'rocket', 'grenade'], 'tank'],
  ];
  const ARMOUR = { halftrack: 'A half-track', tank: 'A tank' };

  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const green = (state) => state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held');
  const tans = (state) => state.units.filter((u) => u.alive && u.team === 'tan');
  const radio = (state, text, voice) => state.events.push({ type: 'radio', text, voice });
  const standing = (state) => state.mission.buildings.filter(({ i, type }) => state.props[i] === type);

  function finish(state, over, verdict) {
    state.over = over;
    state.verdict = verdict;
  }

  // The dry, empty spot nearest (x, z) that the leader can walk to.
  function clearing(state, x, z) {
    const Sim = root.Sim, leader = Sim.leaderOf(state), spots = [];
    for (let dz = -6; dz <= 6; dz++) {
      for (let dx = -6; dx <= 6; dx++) spots.push({ x: Math.floor(x) + dx + 0.5, z: Math.floor(z) + dz + 0.5 });
    }
    spots.sort((a, b) => dist(a, { x, z }) - dist(b, { x, z }));
    return spots.find((p) => {
      if (!Sim.walkable(state, p.x, p.z) || state.terrain[Sim.idx(p.x, p.z)] === Sim.WATER) return false;
      if (state.units.some((u) => u.alive && dist(u, p) < 1.1)) return false;
      const path = Sim.findPath(state, leader, p);
      return path.length > 0 && dist(path[path.length - 1], p) < 0.6;
    }) || { x: leader.x, z: leader.z };
  }

  // The middle of the tan soldiers furthest from home.
  function campOf(state, home) {
    const [far, ...others] = tans(state).sort((a, b) => dist(b, home) - dist(a, home));
    if (!far) return clearing(state, root.Sim.W - 6, root.Sim.H / 2);
    const group = [far, ...others.filter((u) => dist(u, far) < 8)];
    return clearing(state, group.reduce((sum, u) => sum + u.x, 0) / group.length, group.reduce((sum, u) => sum + u.z, 0) / group.length);
  }

  // Sends the tan soldiers near enough after a spot.
  function chase(state, spot, reach) {
    for (const u of tans(state)) {
      if (dist(u, spot) > reach || u.order === 'retreat') continue;
      u.order = 'hunt';
      u.goal = { x: spot.x, z: spot.z };
    }
  }

  function fortRegion(state, home, dry) {
    const Sim = root.Sim;
    const seen = new Set([Sim.idx(home.x, home.z)]), queue = [...seen];
    for (const i of queue) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = i % Sim.W + dx, z = Math.floor(i / Sim.W) + dz;
        if (x < 0 || z < 0 || x >= Sim.W || z >= Sim.H) continue;
        const next = Sim.idx(x, z);
        if (seen.has(next) || !Sim.walkable(state, x, z) || (dry && state.terrain[next] === Sim.WATER)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    return seen;
  }

  // Add a piece only if it preserves existing routes to the patrol and camp.
  function fortPiece(state, home, routes, x, z, type) {
    const Sim = root.Sim;
    if (x < 0 || z < 0 || x >= Sim.W || z >= Sim.H) return false;
    const cells = Sim.place(state, Sim.idx(x, z), type);
    if (!cells) return false;
    const blocked = cells.includes(Sim.idx(home.x, home.z))
      || cells.some((i) => state.terrain[i] === Sim.BRIDGE || state.logs.some((log) => Sim.idx(log.x, log.z) === i))
      || routes.some(({ dry, points }) => {
        const reachable = fortRegion(state, home, dry);
        return points.some((i) => !reachable.has(i));
      });
    if (blocked) {
      cells.forEach((i) => { state.props[i] = null; });
      return false;
    }
    return cells;
  }

  // Where a raid sets out: the tan camp, the two flanks of the fort or behind
  // it. Also which way that is, for the radio. A side with no open ground well
  // away from the fort is left, and the raid comes from the camp.
  function entry(state, mission, from) {
    const Sim = root.Sim, { home, camp } = mission;
    const ahead = camp.x >= home.x ? 1 : -1;
    const east = { point: camp, side: ahead > 0 ? 'east' : 'west' };
    if (from === 'camp') return east;
    const flank = (state.seed % 2 ? 1 : -1) * (from === 'other' ? -1 : 1);
    const [dx, dz] = from === 'rear' ? [-14, home.z < Sim.H / 2 ? 14 : -14] : [12, 14 * flank];
    const inside = (v, size) => Math.min(size - 4, Math.max(4, v));
    const point = clearing(state, inside(home.x + ahead * dx, Sim.W), inside(home.z + dz, Sim.H));
    if (dist(point, home) < FORT + 6) return east;
    const behind = ahead > 0 ? 'west' : 'east';
    return { point, side: from === 'rear' ? behind : dz > 0 ? 'south' : 'north' };
  }

  // Sends a tan vehicle for the fort, if there is room for one at `point`.
  function armour(state, mission, kind, point) {
    const Vehicles = root.Vehicles;
    const spot = Vehicles?.room(state, kind, point.x, point.z, state.units.filter((u) => u.alive));
    if (!spot) return false;
    const vehicle = Vehicles.add(state, 'tan', kind, spot.x, spot.z);
    vehicle.post = { x: mission.home.x, z: mission.home.z }; // its beat is the fort
    state.events.push({ type: 'armour', vehicle });
    return true;
  }

  // Takes the tan flag to `home`. `holder` keeps where the flag is and who has
  // it; with `hands`, he holds it up in both and cannot shoot. True once it is
  // there.
  function carryFlag(state, holder, home, dt) {
    if (!holder.carrier) {
      // A vehicle standing on it keeps men off, so reaching its side will do.
      const over = state.vehicles.find((v) => dist(v, holder.flag) < v.radius + 0.2);
      const taker = green(state).find((u) => dist(u, holder.flag) < TOUCH + (over ? over.radius : 0));
      if (!taker) return false;
      holder.carrier = taker.id;
      holder.alarm = 0;
      radio(state, 'You have their flag! Get it home.');
    }
    const man = state.units.find((u) => u.id === holder.carrier);
    holder.flag = { x: man.x, z: man.z };
    if (holder.hands) Object.assign(man, { hoist: man.alive, bearing: man.alive, posture: null, still: 0 });
    if (!man.alive) {
      holder.carrier = null;
      radio(state, 'The flag is down. Send a man for it.');
      return false;
    }
    holder.alarm -= dt;
    if (holder.alarm <= 0) {
      holder.alarm = 1;
      chase(state, man, 18);
    }
    // A man following in ranks stops short of the flag, so arriving with the
    // leader counts too.
    const together = holder.hands && man.order === 'follow' && dist(root.Sim.leaderOf(state), home) < HOME && dist(man, home) < 7;
    return together || dist(man, home) < HOME;
  }

  const flagWords = (holder) => (holder.carrier ? 'Carry it home'
    : dist(holder.flag, holder.flagAt) < 0.1 ? 'Take their flag' : 'Pick up their flag');

  // Holds a green man captive at `spot`; `holder` keeps which.
  function takeCaptive(state, holder, spot) {
    const man = root.Sim.addUnit(state, 'green', 'rifle', spot.x, spot.z);
    man.order = 'held';
    holder.captive = man.id;
  }

  // Frees the captive and brings him to `home`. True once he is there; if he
  // falls, the battle is lost.
  function bringHome(state, holder, home) {
    const man = state.units.find((u) => u.id === holder.captive);
    if (man.order === 'held') {
      if (!green(state).some((u) => dist(u, man) < TOUCH + 0.3)) return false;
      man.order = 'follow';
      man.recalled = true;
      radio(state, 'You found him! Now bring him home.');
      chase(state, man, 14);
      return false;
    }
    if (!man.alive) {
      finish(state, 'lose', 'The man you came for got knocked over.');
      return false;
    }
    // A man following in ranks stops short of the flag, so arriving with him
    // counts too.
    const together = man.order === 'follow' && dist(root.Sim.leaderOf(state), home) < HOME && dist(man, home) < 7;
    return together || dist(man, home) < HOME;
  }

  const captiveWords = (state, holder) => (state.units.find((u) => u.id === holder.captive).order === 'held'
    ? 'Find your man' : 'Bring him home');

  // One rifleman fewer stands over a flag or a captive, as their tank or
  // half-track guards it too: the one nearest the camp.
  function spare(state, mission) {
    const [guard] = tans(state).filter((u) => u.kind === 'rifle').sort((a, b) => dist(a, mission.camp) - dist(b, mission.camp));
    if (guard) state.units.splice(state.units.indexOf(guard), 1);
  }

  const KINDS = {
    flag: {
      setup(state, mission) {
        spare(state, mission);
        mission.flag = { ...mission.camp };
        mission.flagAt = mission.camp;
        mission.carrier = null;
        mission.alarm = 0;
      },
      step(state, mission, dt) {
        if (carryFlag(state, mission, mission.home, dt)) finish(state, 'win', 'Flag captured!');
      },
      markers: (state, mission) => [{ type: 'flag', team: 'tan', carrier: mission.carrier, ...mission.flag }],
      // How the mission stands, a box to each thing: a few words, and how worried
      // to be where that matters.
      status: (state, mission) => [{ text: flagWords(mission) }],
    },

    rescue: {
      setup(state, mission) {
        spare(state, mission);
        takeCaptive(state, mission, mission.camp);
      },
      step(state, mission) {
        if (bringHome(state, mission, mission.home)) finish(state, 'win', 'Rescued, all the way home!');
      },
      markers: (state, mission) => [{ type: 'arrow', unit: mission.captive }],
      status: (state, mission) => [{ text: captiveWords(state, mission) }],
    },

    hold: {
      setup(state, mission) {
        const Sim = root.Sim, { home } = mission;
        state.units = state.units.filter((u) => u.team !== 'tan');
        state.vehicles = state.vehicles.filter((v) => v.team !== 'tan');
        state.hadEnemies = false;
        // Two more bazooka men join the patrol, against the armour to come.
        for (const dz of [-1, 1]) {
          const spot = Sim.nearestWalkable(state, home.x, home.z + dz, true);
          Sim.addUnit(state, 'green', 'rocket', spot.x, spot.z);
        }
        const side = mission.camp.x >= home.x ? 1 : -1;
        // The patrol starts posted toward the raiders, with the leader at the back.
        const posts = [[-1, 0], [3, -2], [3, 2], [3, 0], [2, -3], [2, 3], [1, 1]];
        const men = green(state).sort((a, b) => (b.kind === 'leader') - (a.kind === 'leader'));
        men.forEach((u, i) => {
          if (!posts[i]) return;
          const x = home.x + posts[i][0] * side, z = home.z + posts[i][1];
          if (!Sim.walkable(state, x, z) || state.terrain[Sim.idx(x, z)] === Sim.WATER) return;
          // Nor is he posted in a pocket of the scenery that he could not walk out of.
          const way = Sim.findPath(state, home, { x, z });
          if (!way.length || dist(way[way.length - 1], { x, z }) > 0.6) return;
          Object.assign(u, { x, z, facing: (side * Math.PI) / 2 });
        });
        const points = [mission.camp, ...green(state)].map((p) => Sim.idx(p.x, p.z));
        const routes = [true, false].map((dry) => {
          const reachable = fortRegion(state, home, dry);
          return { dry, points: points.filter((i) => reachable.has(i)) };
        });
        // Build the five fort buildings before the barricades. The whole compound,
        // FORT tiles out from home to the barricades, fits a phone's screen.
        const offsets = [];
        for (let oz = -4; oz <= 4; oz++) for (let ox = -4; ox <= 4; ox++) offsets.push([ox, oz]);
        offsets.sort(([ax, az], [bx, bz]) => ax * ax + az * az - bx * bx - bz * bz);
        const buildings = [];
        for (const [type, dx, dz] of [
          ['barracks_side', -3, -4], ['cabin', -3, 5], ['hut', -5, 0],
          ['hut_side', 3, -4], ['cabin_side', 3, 5],
        ]) {
          for (const [ox, oz] of offsets) {
            const x = home.x + (dx + ox) * side, z = home.z + dz + oz;
            const [w, d] = Sim.FOOTPRINT[type];
            const left = Math.floor(x) - Math.floor(w / 2), front = Math.floor(z);
            const across = [left + 0.5, left + w - 0.5].map((px) => (px - home.x) * side);
            if (Math.min(...across) < 1 - FORT || Math.max(...across) > FORT - 1
              || front - d + 1 + 0.5 - home.z < 1 - FORT || front + 0.5 - home.z > FORT - 1) continue;
            let hidden = false;
            for (let tx = left - 1; tx <= left + w; tx++) {
              for (let tz = front + 1; tz <= front + 3; tz++) {
                if (tx >= 0 && tx < Sim.W && tz >= 0 && tz < Sim.H && state.props[Sim.idx(tx, tz)] === 'tree') hidden = true;
              }
            }
            const cells = !hidden && fortPiece(state, home, routes, x, z, type);
            if (cells) {
              buildings.push({ i: cells[0], type });
              break;
            }
          }
        }
        // Broken lines leave firing lanes and entrances on every side.
        const walls = [];
        for (let dz = 1 - FORT; dz < FORT; dz++) if (![-4, -1, 0, 1, 4].includes(dz)) walls.push([FORT, dz]);
        for (let dx = 1 - FORT; dx < FORT; dx++) if (![-4, 0, 4].includes(dx)) walls.push([dx, -FORT], [dx, FORT]);
        for (let dz = 2 - FORT; dz < FORT - 1; dz++) if (![-3, 0, 3].includes(dz)) walls.push([-FORT, dz]);
        let barricades = 0;
        for (const [dx, dz] of walls) {
          if (fortPiece(state, home, routes, home.x + dx * side, home.z + dz, 'log')) barricades++;
        }
        if (buildings.length < 5) mission.error = 'Not enough room for five fort buildings. Choose another battlefield or clear space in Build mode.';
        else if (barricades < 6) radio(state, 'Not enough room for all the fort barricades.');
        Object.assign(mission, { buildings, wave: 0, capture: 0 });
      },
      step(state, mission, dt) {
        if (mission.error) return;
        const left = standing(state);
        if (mission.buildings.length - left.length >= RAZED) {
          finish(state, 'lose', 'Three fort buildings were destroyed.');
          return;
        }
        mission.clock += dt;
        if (mission.wave < WAVES.length && mission.clock >= WAVES[mission.wave][0]) {
          const [, from, men, vehicle] = WAVES[mission.wave];
          const { point, side } = entry(state, mission, from);
          for (const kind of men) {
            const spot = clearing(state, point.x, point.z);
            const unit = root.Sim.addUnit(state, 'tan', kind, spot.x, spot.z);
            unit.raider = true; // no beat to walk, and no falling back
            state.events.push({ type: 'arrive', unit });
          }
          // Armour comes the long way, from the camp.
          const armed = vehicle && armour(state, mission, vehicle, mission.camp);
          mission.wave++;
          const party = mission.wave === WAVES.length ? 'Last raid' : 'Raiders';
          const also = armed ? ` ${ARMOUR[vehicle]} from the ${entry(state, mission, 'camp').side}.` : '';
          radio(state, `${party} from the ${side}!${also}`);
        }
        const raiders = tans(state);
        const middles = left.map(({ i, type }) => {
          const [w, d] = root.Sim.FOOTPRINT[type];
          return { x: (i % root.Sim.W) + w / 2, z: Math.floor(i / root.Sim.W) + d / 2 };
        });
        for (const u of raiders) {
          if (u.kind === 'rocket') u.siege = middles.reduce((best, p) => (dist(u, p) < dist(u, best) ? p : best));
        }
        // A raider with nothing else to do marches on the fort.
        for (const u of raiders) {
          if (u.order !== 'guard' || dist(u, mission.home) < REACH) continue;
          Object.assign(u, { order: 'hunt', goal: { ...mission.home }, repath: 0 });
        }
        const taking = raiders.some((u) => dist(u, mission.home) < REACH)
          && !green(state).some((u) => dist(u, mission.home) < GUARD);
        if (taking && !mission.capture) radio(state, 'Raiders at the fort!');
        mission.capture = taking ? mission.capture + dt : Math.max(0, mission.capture - dt);
        const beaten = mission.wave === WAVES.length && !raiders.length && !state.vehicles.some((v) => v.team === 'tan' && v.alive);
        if (mission.capture >= CAPTURE) finish(state, 'lose', 'The raiders overran the fort.');
        else if (mission.clock >= HOLD || beaten) finish(state, 'win', 'The fort held!');
      },
      markers: () => [],
      // Seconds left, raids so far and buildings standing, red while being taken.
      status(state, mission) {
        if (mission.error) return [{ text: mission.error, level: 'danger' }];
        const left = Math.max(0, Math.ceil(HOLD - mission.clock));
        return [
          { text: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, level: left > (HOLD * 2) / 3 ? 'good' : left > HOLD / 3 ? 'warn' : 'danger' },
          { text: `Wave ${mission.wave}/${WAVES.length}` },
          { text: `Base ${standing(state).length}/5`, ...(mission.capture > 0 && { level: 'danger' }) },
        ];
      },
    },
  };

  // ---------- campaign missions, as data (levels.js) ----------
  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const cellOf = ([x, z]) => root.Sim.idx(x, z);

  // Every man of a group is down, and no raid has any of it still to send.
  const groupDown = (state, mission, group) => {
    const coming = mission.triggers.some((t) => t.fired < (t.times || 1)
      && t.do.some((action) => action.raid?.some((man) => man[3] === group)));
    const men = state.units.filter((u) => u.group === group);
    return !coming && men.length > 0 && men.every((u) => !u.alive);
  };

  // What must be done: each goal judges itself every step, after its setup.
  const GOALS = {
    // Every tan soldier and crewed vehicle down.
    clear: {
      step: (state) => !tans(state).length && !state.vehicles.some((v) => v.alive && v.team === 'tan'),
      words: (state) => `Tan ${tans(state).length + state.vehicles.filter((v) => v.alive && v.team === 'tan').length}`,
    },
    // The men of `group` down, however many raids bring them.
    down: {
      step: (state, mission, goal) => groupDown(state, mission, goal.group),
      words: (state, mission, goal) => goal.say || 'Beat the raids',
    },
    // The thing at `at`, the corner holding its name, blown away; or with
    // `vehicle`, the tan one of that kind knocked out.
    destroy: {
      setup(state, mission, goal) {
        if (goal.vehicle) {
          if (!state.vehicles.some((v) => v.team === 'tan' && v.kind === goal.vehicle)) throw new Error(`no tan ${goal.vehicle}`);
          return;
        }
        goal.cell = cellOf(goal.at);
        goal.thing = state.props[goal.cell];
        if (!goal.thing || goal.thing === 'part') throw new Error(`nothing to destroy at ${goal.at}`);
      },
      step: (state, mission, goal) => (goal.vehicle
        ? !state.vehicles.some((v) => v.alive && v.team === 'tan' && v.kind === goal.vehicle)
        : state.props[goal.cell] !== goal.thing),
      words: (state, mission, goal) => `${goal.vehicle ? 'Knock out' : 'Blow up'} the ${goal.what || goal.vehicle || goal.thing}`,
      marker: (goal) => (goal.vehicle ? null
        : { type: 'zone', team: 'tan', zone: HOME, x: goal.at[0] + 0.5, z: goal.at[1] + 0.5 }),
    },
    // Lasting `seconds` from when this stage began.
    survive: {
      step(state, mission, goal) {
        if (goal.until === undefined) goal.until = mission.clock + goal.seconds;
        return mission.clock >= goal.until;
      },
      words: (state, mission, goal) => clock(Math.max(0, Math.ceil((goal.until ?? mission.clock + goal.seconds) - mission.clock))),
    },
    // Never met or unmet by itself, it goes beside another goal: lost once more
    // than `most` of the `things` are destroyed, or the tan stand unopposed for
    // `hold` seconds within `ground` [x, z, r].
    protect: {
      setup(state, mission, goal) {
        goal.cells = (goal.things || []).map(cellOf);
        goal.was = goal.cells.map((i) => state.props[i]);
        if (goal.was.some((type) => !type || type === 'part')) throw new Error('nothing to protect there');
        goal.taken = 0;
      },
      step(state, mission, goal, dt) {
        const lost = goal.cells.filter((i, n) => state.props[i] !== goal.was[n]).length;
        goal.standing = goal.cells.length - lost;
        if (lost > (goal.most || 0)) finish(state, 'lose', goal.say || 'You lost what you were guarding.');
        if (goal.ground) {
          const [x, z, r] = goal.ground, inside = (u) => dist(u, { x, z }) < r;
          goal.taken = tans(state).some(inside) && !green(state).some(inside) ? goal.taken + dt : 0;
          if (goal.taken >= (goal.hold || CAPTURE)) finish(state, 'lose', goal.say || 'They overran you.');
        }
        return true;
      },
      words: (state, mission, goal) => (goal.cells.length ? `Base ${goal.standing ?? goal.cells.length}/${goal.cells.length}` : 'Hold your ground'),
      marker: (goal) => (goal.ground ? { type: 'zone', team: 'green', zone: goal.ground[2], x: goal.ground[0], z: goal.ground[1] } : null),
    },
    // A green man within `r` of `at`, or with `leader` the leader, or with `all`
    // every man still standing.
    reach: {
      step(state, mission, goal) {
        const there = (u) => dist(u, { x: goal.at[0], z: goal.at[1] }) < (goal.r || TOUCH);
        const men = goal.leader ? [root.Sim.leaderOf(state)] : green(state);
        goal.done = goal.done || (goal.all ? men.every(there) : men.some(there));
        return goal.done;
      },
      words: (state, mission, goal) => goal.say || 'Get there',
      marker: (goal) => ({ type: 'zone', team: 'green', zone: goal.r || TOUCH, x: goal.at[0], z: goal.at[1] }),
    },
    flag: {
      setup(state, mission, goal) {
        goal.flag = { x: goal.at[0], z: goal.at[1] };
        Object.assign(goal, { flagAt: goal.flag, carrier: null, alarm: 0 });
      },
      step(state, mission, goal, dt) {
        goal.done = goal.done || carryFlag(state, goal, mission.home, dt);
        return goal.done;
      },
      words: (state, mission, goal) => flagWords(goal),
      marker: (goal) => ({ type: 'flag', team: 'tan', carrier: goal.carrier, ...goal.flag }),
    },
    // The GameToy lying at `at`, carried off and dunked in the rain barrel
    // (gametoy.js).
    dunk: {
      setup: (state, mission, goal) => root.GameToy.setup(goal, { x: goal.at[0], z: goal.at[1], heading: goal.heading }),
      step: (state, mission, goal, dt) => root.GameToy.step(state, goal, dt),
      words: (state, mission, goal) => root.GameToy.words(goal),
      marker: (goal) => {
        if (goal.step === 'lying' || goal.step === 'lifting') return { type: 'arrow', team: 'tan', x: goal.toy.x, z: goal.toy.z };
        return goal.step === 'carried' ? { type: 'arrow', unit: goal.carrier } : null;
      },
    },
    // Level 0: every nudge done, and no tan man left standing.
    lesson: {
      step: (state) => !!state.lesson?.complete && !tans(state).length,
    },
    // The leader takes the tan flag at `at`: within `r` of it, once no tan man has
    // shot at one of ours for `lull` seconds. Nothing says so on the screen.
    seize: {
      step: (state, mission, goal) => dist(root.Sim.leaderOf(state), { x: goal.at[0], z: goal.at[1] }) < (goal.r || TOUCH)
        && state.time - state.underFire >= (goal.lull || 0),
      marker: (goal) => ({ type: 'flag', team: 'tan', x: goal.at[0], z: goal.at[1] }),
    },
    // With `free`, met once he has been reached; else once he is home.
    rescue: {
      setup: (state, mission, goal) => takeCaptive(state, goal, { x: goal.at[0], z: goal.at[1] }),
      step(state, mission, goal) {
        const home = bringHome(state, goal, mission.home);
        goal.done = goal.done || (goal.free ? state.units.find((u) => u.id === goal.captive).order !== 'held' : home);
        return goal.done;
      },
      words: (state, mission, goal) => captiveWords(state, goal),
      marker: (goal) => ({ type: 'arrow', unit: goal.captive }),
    },
  };

  // When something happens along the way. A trigger's `when` needs all it names;
  // `any` needs one of several.
  const met = (state, mission, when) => Object.entries(when).every(([k, v]) => WHEN[k](state, mission, v));
  const WHEN = {
    time: (state, mission, seconds) => mission.clock >= seconds,
    any: (state, mission, list) => list.some((when) => met(state, mission, when)),
    // So long after the trigger of that name first fired.
    after: (state, mission, [name, seconds]) => {
      const first = mission.triggers.find((t) => t.name === name)?.at;
      return first !== undefined && mission.clock >= first + seconds;
    },
    near: (state, mission, [x, z, r]) => green(state).some((u) => dist(u, { x, z }) < r),
    seen: (state) => green(state).some((g) => tans(state).some((t) => dist(g, t) <= SEEN && root.Sim.canSee(state, g, t))),
    lost: (state, mission, n) => state.units.filter((u) => u.team === 'green' && !u.alive).length >= n,
    // One of ours has their flag, or their GameToy.
    carrying: (state, mission) => !!mission.steps[mission.stage]?.some((goal) => goal.carrier),
    down: (state, mission, group) => groupDown(state, mission, group),
    gone: (state, mission, at) => !state.props[cellOf(at)],
    stage: (state, mission, n) => mission.stage >= n,
  };
  const SEEN = 8, UNSEEN_REACH = 14;

  const watched = (state, p) => green(state).some((g) => dist(g, p) <= SEEN && root.Sim.canSee(state, g, p));

  // Where a raider comes on: at (x, z), or if a green man is looking there, the
  // nearest ground he is not, from which there is a way to the leader.
  function entrance(state, x, z) {
    const Sim = root.Sim, at = Sim.nearestWalkable(state, x, z, true);
    if (!watched(state, at)) return at;
    const leader = Sim.leaderOf(state), spots = [];
    for (let dz = -UNSEEN_REACH; dz <= UNSEEN_REACH; dz++) {
      for (let dx = -UNSEEN_REACH; dx <= UNSEEN_REACH; dx++) spots.push({ x: Math.floor(x) + dx + 0.5, z: Math.floor(z) + dz + 0.5 });
    }
    spots.sort((a, b) => dist(a, at) - dist(b, at));
    return spots.find((p) => {
      if (!Sim.walkable(state, p.x, p.z) || state.terrain[Sim.idx(p.x, p.z)] === Sim.WATER || watched(state, p)) return false;
      const path = Sim.findPath(state, leader, p);
      return path.length > 0 && dist(path[path.length - 1], p) < 0.6;
    }) || at;
  }

  // And what then. `teach` is a tutorial step for the screen to show.
  const DO = {
    // Words, or { text, voice } naming the recordings that speak them.
    radio: (state, mission, said) => radio(state, said.text ?? said, said.voice),
    // `point` is what to show: a spot, or a name the screen knows.
    teach(state, mission, { text, point }) {
      if (!mission.tutorial) return;
      state.events.push({ type: 'teach', text, point: Array.isArray(point) ? { x: point[0], z: point[1] } : point });
    },
    // Tan men, each [kind, x, z] and perhaps a group they belong to.
    raid(state, mission, men) {
      for (const [kind, x, z, group] of men) {
        const spot = entrance(state, x, z);
        const unit = root.Sim.addUnit(state, 'tan', kind, spot.x, spot.z);
        unit.raider = true; // no beat to walk, and no falling back
        if (group) unit.group = group;
        state.events.push({ type: 'arrive', unit });
      }
    },
    // The tan near a spot come for the leader.
    rouse: (state, mission, [x, z, r]) => {
      const leader = root.Sim.leaderOf(state);
      for (const u of tans(state)) {
        if (dist(u, { x, z }) <= r) Object.assign(u, { order: 'hunt', goal: { x: leader.x, z: leader.z }, repath: 0, dug: 0 });
      }
    },
    // A green man of this `kind`, or an empty vehicle, at `at`.
    give(state, mission, { kind, at: [x, z] }) {
      if (root.Kinds.UNITS[kind].vehicle) {
        const spot = root.Vehicles.room(state, kind, x, z, state.units.filter((u) => u.alive));
        if (spot) state.events.push({ type: 'armour', vehicle: root.Vehicles.add(state, null, kind, spot.x, spot.z) });
        return;
      }
      const spot = root.Sim.nearestWalkable(state, x, z, true);
      const unit = root.Sim.addUnit(state, 'green', kind, spot.x, spot.z);
      unit.recalled = true;
      state.events.push({ type: 'arrive', unit });
    },
    // Scenery put down, `place` [type, x, z], or taken away, `clear` [x, z].
    scenery(state, mission, { place, clear }) {
      const Sim = root.Sim;
      const cells = place ? Sim.place(state, cellOf([place[1], place[2]]), place[0]) || [] : Sim.remove(state, cellOf(clear));
      state.events.push({ type: 'scenery', cells: cells.map((i) => [i, state.props[i]]) });
    },
    lose: (state, mission, text) => finish(state, 'lose', text),
  };

  function fire(state, mission, trigger) {
    if (trigger.fired >= (trigger.times || 1) || (trigger.tutorial && !mission.tutorial)) return;
    if (trigger.fired ? mission.clock < trigger.next : !met(state, mission, trigger.when)) return;
    trigger.fired++;
    if (trigger.at === undefined) trigger.at = mission.clock;
    trigger.next = mission.clock + (trigger.every || 0);
    for (const action of trigger.do) for (const [k, v] of Object.entries(action)) DO[k](state, mission, v);
  }

  KINDS.campaign = {
    step(state, mission, dt) {
      mission.clock += dt;
      for (const trigger of mission.triggers) fire(state, mission, trigger);
      // Raiders with nobody in sight keep after the leader.
      mission.march -= dt;
      if (mission.march <= 0) {
        mission.march = 2;
        const leader = root.Sim.leaderOf(state);
        for (const u of tans(state)) {
          if (u.raider && u.order !== 'retreat') Object.assign(u, { order: 'hunt', goal: { x: leader.x, z: leader.z } });
        }
      }
      const goals = mission.steps[mission.stage];
      if (mission.ladder) root.Ladder.step(state, dt);
      const done = goals.map((goal) => GOALS[goal.type].step(state, mission, goal, dt));
      if (state.over || !done.every(Boolean)) return;
      mission.stage++;
      if (mission.stage === mission.steps.length) finish(state, 'win', mission.verdict);
    },
    markers: (state, mission) => (mission.steps[mission.stage] || [])
      .map((goal) => GOALS[goal.type].marker?.(goal, mission)).filter(Boolean),
    status: (state, mission) => (mission.steps[mission.stage] || []).filter((goal) => GOALS[goal.type].words)
      .map((goal) => ({ text: GOALS[goal.type].words(state, mission, goal) })),
  };

  // Sets a battle up for a campaign mission, given as data: `goals` is a list of
  // steps, each a list of goals to be met together before the next; `triggers`
  // fire along the way. Positions are in tiles. Without `tutorial`, nothing is
  // taught. Men of the groups in `still` walk no beat; with `stand`, no tan man
  // falls back; `ladder` sets up the watering can rescue (ladder.js), and
  // `flagless` leaves the home flag off.
  function play(state, spec, { tutorial = true } = {}) {
    const leader = root.Sim.leaderOf(state);
    const [x, z] = spec.home || [leader.x, leader.z];
    const mission = {
      id: spec.id, kind: 'campaign', home: { x, z }, clock: 0, march: 0, stage: 0, verdict: spec.verdict, tutorial,
      ladder: !!spec.ladder, flagless: !!spec.flagless,
      steps: spec.goals.map((step) => step.map((goal) => ({ ...goal }))),
      triggers: (spec.triggers || []).map((t) => ({ ...t, fired: 0, next: 0 })),
    };
    state.mission = mission;
    for (const u of state.units) {
      if (spec.still?.includes(u.group)) u.rest = Infinity;
      if (spec.stand && u.team === 'tan') u.spooked = Infinity;
    }
    if (mission.ladder) root.Ladder.setup(state);
    for (const goal of mission.steps.flat()) GOALS[goal.type].setup?.(state, mission, goal);
  }

  // Sets a freshly made battle up for the mission with this id.
  function setup(state, id) {
    // Every Quick Play patrol marches in a wedge, and no tan man falls back.
    state.ranks = root.Sim.WEDGE;
    for (const u of state.units) if (u.team === 'tan') u.spooked = Infinity;
    const kind = KINDS[id];
    if (!kind) return; // clearing the tabletop needs nothing else
    const leader = root.Sim.leaderOf(state);
    const home = clearing(state, leader.x + 1.5, leader.z);
    const mission = { id, kind: id, home, camp: campOf(state, home), clock: 0 };
    state.mission = mission;
    kind.setup(state, mission);
  }

  // Judges the battle after a step. The mission itself is plain data, and `kind`
  // says which rules it goes by.
  const step = (state, dt) => KINDS[state.mission.kind].step(state, state.mission, dt);

  // What to show on the board: mission objectives, flags, and arrows over men.
  function markers(state) {
    const { mission } = state;
    if (!mission) return [];
    if (mission.id === 'hold') return [{ type: 'zone', team: 'green', zone: HOME, ...mission.home }];
    const home = mission.flagless ? [] : [{ type: 'flag', team: 'green', zone: HOME, ...mission.home }];
    return [...home, ...KINDS[mission.kind].markers(state, mission)];
  }

  const status = (state) => (state.mission ? KINDS[state.mission.kind].status(state, state.mission) : []);

  root.Missions = { LIST, setup, play, step, markers, status };
})(typeof window !== 'undefined' ? window : globalThis);
