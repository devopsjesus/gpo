// Game rules only: no DOM or rendering, positions are in tile units.
(function (root) {
  const W = 88, H = 64, OLD_W = 44, OLD_H = 32;
  const GRASS = 0, DIRT = 1, WATER = 2, BRIDGE = 3, SAND = 4, PATIO = 5;
  const { SCENERY, UNITS: STATS, SETTINGS, FOOTPRINT } = root.Kinds;
  const SIGHT = 10, SPLASH = 1.7, GRENADE_SPLASH = 1.3, MORTAR_SPLASH = 2.1;
  const WINDUP = 0.35; // seconds his arm is back before the grenade leaves it
  // The tan army: how far a man walks from his post on his beat, how far he will
  // run for cover, and how near an enemy makes him stop and fight.
  const BEAT = 4, COVER = 4, CLOSE = 3;
  // Under fire a man is pinned once pressed this hard, and gets up again once it
  // has eased this far, at this much a second. A shot at him adds more in the
  // open than in cover, and a blast near him more than either.
  const PIN = 1, EASE = 0.5, CALM = 0.6, STRESS_MOST = 2;
  const SHOT_STRESS = { open: 0.45, cover: 0.2 }, BLAST_STRESS = 0.6;
  // Once a tan man is hurt, or after a while in any case, the tan come for the
  // patrol, looking again where it is this often.
  const STIR = 6, PATIENCE = 45, PRESS_EVERY = 3;
  // The tan of a generated battlefield, besides their mortar man: those at the
  // camp and a picket out from it.
  const CAMP = ['rifle', 'rifle', 'rocket', 'grenade'], PICKET = ['rifle', 'rifle'];
  // He falls back this far once below this share of his health, or when badly
  // outnumbered, then holds his ground for this long (for good if he was hurt).
  const FALL_BACK = 7, HURT = 0.5, DUG_IN = 12;
  // A rifleman still for this long gets down, on one knee behind something or
  // flat in the open, and is then this much harder to hit.
  const GET_DOWN = 0.8, LOW = { kneel: 0.85, prone: 0.65 };
  // Seconds to plant a mortar after stopping, to get a round down the tube, and to
  // pick the mortar up again.
  const SETUP = 0.9, DROP = 0.6, PACK = 0.35;
  // Turning a planted mortar further than this means shifting it.
  const SWING = Math.PI / 3;
  const ROCKET_SPEED = 22; // tiles a second: flat and fast, unlike a lobbed grenade
  // A rocket blows out wall sections this close to where it bursts; a building
  // falls once this share of them has gone. A grenade takes a smaller bite.
  const BREACH = 1.05, COLLAPSE = 0.4, GRENADE_BREACH = 0.75;
  // Water can be waded, at this fraction of a man's speed.
  const WADE = 0.4;
  // A bridge section takes this many logs, and this long to lay.
  const BRIDGE_COST = 8, LAY_TIME = 1.5;
  // Green men with the logs to span the stream count a tile of water this many
  // tiles long, so that they go some way round to a bridge before laying one.
  const SPAN = 2 * BRIDGE_COST, BUILDER_WADE = 6;
  const NEARBY = 6; // tiles within which men wait for a crossing being laid
  // A hit on a friend this near is answered, for this long after the last one,
  // and no further than this after whoever did it.
  const EARSHOT = 10, AID = 8, CHASE = 18;
  const SETTLE = 2; // seconds a follower stays where he last had a shot
  // Loose ranks of three behind the leader: how far back and to the side.
  const rank = (slot) => [2 + Math.floor(slot / 3) * 1.8, ((slot % 3) - 1) * 1.8];
  // The patrol's wedge in Quick Play, each place [behind, to the side] of the
  // leader. It is mostly ahead of him: his first four men, the riflemen, lead,
  // and the heavy weapons come behind. Men beyond it fall in by ranks.
  const WEDGE = [[-1.2, -0.8], [-1.2, 0.8], [-0.2, -1.6], [-0.2, 1.6], [0.9, -0.9], [0.9, 0.9], [2.2, 0]];

  // A small seeded generator, so a map can be rebuilt from its number.
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // The lie of the land: a stream running north to south, the rows where it is
  // bridged, and a road from the green start to the tan camp. Map 0 is the
  // original valley, which battles saved without a number still use.
  function layoutOf(seed, legacy = false) {
    if (!seed) {
      return {
        stream: (z) => Math.round(21 + 3 * Math.sin(z / 4.6)),
        bridges: [[6, 9], [15, 19], [26, 28]],
        road: (x, z) => Math.abs(z - (27 - x * 0.52 + 2 * Math.sin(x / 5))) < 1.3,
      };
    }
    const rand = seeded(seed);
    const between = (a, b) => a + rand() * (b - a);
    const height = legacy ? OLD_H : H;
    const mid = legacy ? between(19, 24) : between(41, 46), sway = between(1.5, 3.2), period = between(4, 6), phase = between(0, 6.3);
    const stream = (z) => Math.round(mid + sway * Math.sin(z / period + phase));
    // One crossing in each third of the map.
    const bridges = [0, 1, 2].map((n) => {
      const z = Math.floor(legacy ? between(2 + n * 10, 7 + n * 10) : between(3 + n * 20, 12 + n * 20));
      return [z, z + 2 + Math.floor(rand() * 2)];
    });
    const start = { x: legacy ? 6.5 : 15.5, z: Math.floor(legacy ? between(6, 26) : between(14, 50)) + 0.5 };
    const camp = { x: Math.floor(legacy ? between(33, 37) : between(72, 78)) + 0.5,
      z: Math.floor(Math.min(legacy ? 24 : 52, Math.max(legacy ? 8 : 12, height - start.z + between(-5, 5)))) + 0.5 };
    const half = (start.z + camp.z) / 2;
    const middle = ([a, b]) => (a + b) / 2;
    const [used] = [...bridges].sort((a, b) => Math.abs(middle(a) - half) - Math.abs(middle(b) - half));
    const ford = { x: stream(Math.floor(middle(used))) + 1, z: middle(used) };
    const way = [{ x: -1, z: start.z }, start, { x: ford.x - 3, z: ford.z }, { x: ford.x + 4, z: ford.z }, camp,
      { x: (legacy ? OLD_W : W) + 1, z: camp.z }];
    const road = (x, z) => way.some((b, i) => {
      if (!i) return false;
      const a = way[i - 1], dx = b.x - a.x, dz = b.z - a.z, px = x + 0.5 - a.x, pz = z + 0.5 - a.z;
      const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(px - dx * t, pz - dz * t) < 1.2;
    });
    return { stream, bridges, road, start, camp };
  }

  const inside = (x, z) => x >= 0 && z >= 0 && x < W && z < H;
  const idx = (x, z) => Math.floor(z) * W + Math.floor(x);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  // Where a battle is fought says how its ground is laid and furnished.
  const settingOf = (theme) => SETTINGS[theme || 'field'];
  const buildTerrain = (seed, theme, legacy) => settingOf(theme).terrain(seed, legacy);

  function fieldTerrain(seed, legacy) {
    const map = layoutOf(seed, legacy), t = new Uint8Array(W * H);
    for (let z = 0; z < H; z++) {
      if (legacy && z >= OLD_H) continue;
      const left = map.stream(z), bridged = map.bridges.some(([a, b]) => z >= a && z < b);
      for (let x = 0; x < W; x++) {
        if (legacy && x >= OLD_W) continue;
        const wet = x >= left && x < left + 2;
        t[z * W + x] = wet ? (bridged ? BRIDGE : WATER) : map.road(x, z) ? DIRT : GRASS;
      }
    }
    return t;
  }

  // A vehicle that has stopped is in the way like any other solid thing. A level
  // may also keep everyone within its `bounds`, and have water too deep to wade.
  function walkable(state, x, z) {
    return inside(x, z) && !state.props[idx(x, z)] && !state.parked.has(idx(x, z)) && within(state, x, z) && !deepAt(state, x, z);
  }

  const within = ({ bounds }, x, z) => !bounds
    || (x >= bounds[0] && z >= bounds[1] && x < bounds[0] + bounds[2] && z < bounds[1] + bounds[3]);
  // Deep water with no bridge over it.
  const deepAt = (state, x, z) => state.deep.size > 0 && inside(x, z) && state.deep.has(idx(x, z)) && state.terrain[idx(x, z)] === WATER;

  const wet = (state, x, z) => inside(x, z) && state.terrain[idx(x, z)] === WATER;
  const dry = (state, x, z) => walkable(state, x, z) && !wet(state, x, z);

  // The open spot closest to (x, z); with `onLand`, never one in the water.
  function nearestWalkable(state, x, z, onLand) {
    const fits = onLand ? dry : walkable;
    x = Math.min(W - 0.5, Math.max(0.5, x));
    z = Math.min(H - 0.5, Math.max(0.5, z));
    if (fits(state, x, z)) return { x, z };
    const cx = Math.floor(x) + 0.5, cz = Math.floor(z) + 0.5;
    for (let r = 1; r < Math.max(W, H); r++) {
      let best = null;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const p = { x: cx + dx, z: cz + dz };
          if (fits(state, p.x, p.z) && (!best || dist(p, { x, z }) < dist(best, { x, z }))) best = p;
        }
      }
      if (best) return best;
    }
    return null;
  }

  // True if a soldier-width body can walk straight from a to b on dry ground.
  // Routes through water keep to the cells that were found for them.
  function clearWalk(state, a, b) {
    const steps = Math.ceil(dist(a, b) / 0.2);
    for (let i = 1; i <= steps; i++) {
      const x = a.x + ((b.x - a.x) * i) / steps, z = a.z + ((b.z - a.z) * i) / steps;
      for (const [ox, oz] of [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28]]) {
        if (!dry(state, x + ox, z + oz)) return false;
      }
    }
    return true;
  }

  // The squares still to try, as a heap of [estimate, order first met, square]:
  // the lowest estimate comes out first, and of equals the one met first.
  const before = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);
  function push(heap, item) {
    let i = heap.length;
    for (let up = (i - 1) >> 1; i && before(item, heap[up]); up = (i - 1) >> 1) {
      heap[i] = heap[up];
      i = up;
    }
    heap[i] = item;
  }
  function pop(heap) {
    const top = heap[0], item = heap.pop();
    let i = 0;
    for (let next = 1; next < heap.length; next = 2 * i + 1) {
      if (next + 1 < heap.length && before(heap[next + 1], heap[next])) next++;
      if (!before(heap[next], item)) break;
      heap[i] = heap[next];
      i = next;
    }
    if (heap.length) heap[i] = item;
    return top;
  }

  function findPath(state, from, to) {
    const goal = nearestWalkable(state, to.x, to.z);
    if (!goal) return [];
    const start = idx(from.x, from.z), end = idx(goal.x, goal.z);
    const cost = new Map([[start, 0]]), came = new Map(), closed = new Set(), met = new Map([[start, 0]]);
    const heuristic = (i) => Math.hypot((i % W) - (end % W), Math.floor(i / W) - Math.floor(end / W));
    const open = [[heuristic(start), 0, start]];
    let closest = start;
    // Wading costs more, so men go round by a bridge unless it is far. Men with
    // the logs to span it may also route straight over deep water, to bridge it.
    const builder = from.team === 'green' && spare(state) >= SPAN;
    const wade = builder ? BUILDER_WADE : 1 / WADE;
    const spans = (x, z) => builder && deepAt(state, x, z) && !state.props[idx(x, z)] && within(state, x, z);
    const passable = (x, z) => walkable(state, x, z) || spans(x, z);
    while (open.length) {
      const cur = pop(open)[2];
      if (closed.has(cur)) continue; // an older, longer way to it
      closed.add(cur);
      if (heuristic(cur) < heuristic(closest)) closest = cur;
      if (cur === end) break;
      const cx = cur % W, cz = Math.floor(cur / W);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, nz = cz + dz, n = nz * W + nx;
          if ((!dx && !dz) || !passable(nx, nz) || closed.has(n)) continue;
          // A crossing is bridged square on, never cornerwise.
          if (dx && dz && (!walkable(state, cx + dx, cz) || !walkable(state, cx, cz + dz)
            || deepAt(state, nx, nz) || deepAt(state, cx, cz))) continue;
          const g = cost.get(cur) + (dx && dz ? 1.414 : 1) * (state.terrain[n] === WATER ? wade : 1);
          if (g < (cost.has(n) ? cost.get(n) : Infinity)) {
            cost.set(n, g);
            came.set(n, cur);
            if (!met.has(n)) met.set(n, met.size);
            push(open, [g + heuristic(n), met.get(n), n]);
          }
        }
      }
    }
    const reached = closed.has(end) ? end : closest;
    const cells = [];
    for (let i = reached; i !== undefined; i = came.get(i)) {
      cells.unshift({ x: (i % W) + 0.5, z: Math.floor(i / W) + 0.5 });
    }
    if (reached === end) cells[cells.length - 1] = goal;
    const path = [];
    let at = { x: from.x, z: from.z };
    // In or at the edge of water the route is followed cell by cell, so it must not
    // begin by going back to the middle of the cell he is in: recalculated often,
    // that would hold him there.
    const onward = cells.length > 1 && (wet(state, from.x, from.z) || wet(state, cells[1].x, cells[1].z));
    for (let i = onward ? 1 : 0; i < cells.length; ) {
      let j = cells.length - 1;
      while (j > i && !clearWalk(state, at, cells[j])) j--;
      at = cells[j];
      path.push(at);
      i = j + 1;
    }
    return path;
  }

  function canSee(state, a, b) {
    const steps = Math.ceil(dist(a, b) / 0.2);
    const ends = [idx(a.x, a.z), idx(b.x, b.z)];
    for (let i = 1; i < steps; i++) {
      const c = idx(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps);
      const prop = state.props[c];
      if (prop && SCENERY[prop].sight && !ends.includes(c) && !state.seeOver?.has(c)) return false;
    }
    return true;
  }

  function inCover(state, target, shooter) {
    const d = dist(target, shooter) || 1;
    for (const r of [0.6, 0.95]) {
      const x = target.x + ((shooter.x - target.x) / d) * r;
      const z = target.z + ((shooter.z - target.z) / d) * r;
      if (inside(x, z) && state.props[idx(x, z)]) return true;
      // A vehicle between them shields a man as well as any wall.
      if (state.vehicles.some((v) => v !== target && v !== shooter && Math.hypot(v.x - x, v.z - z) < v.radius * 0.8)) return true;
    }
    return false;
  }

  function addUnit(state, team, kind, x, z) {
    const s = STATS[kind];
    const hp = s.hp;
    const unit = {
      id: state.nextId++, team, kind, x, z, hp, maxHp: hp, alive: true,
      facing: team === 'green' ? Math.PI / 2 : -Math.PI / 2,
      order: team === 'green' ? 'follow' : 'guard',
      path: [], goal: null, cooldown: state.random() * s.delay, repath: 0, moving: false,
      set: 0, // how far a mortar man has got with planting his mortar, in seconds
      pace: 1, // share of full speed; a tan man with nothing on strolls
      post: null, rest: state.random() * 6, looks: 0, // his beat, and his searching
      ducking: false, coverWait: 0, dug: 0, shaken: false, spooked: 0, raider: false,
      siege: null, // where a raiding bazooka man is to put his rockets
      posture: null, still: 0, // 'kneel' or 'prone' once he has got down
      stress: 0, pinned: false, // how hard pressed he is by fire
    };
    state.units.push(unit);
    return unit;
  }

  function createState(level, random = Math.random) {
    const seed = level.seed || 0;
    const mapVersion = level.mapVersion || 1;
    const painted = level.ground && paintedGround(level.ground);
    const state = {
      seed, mapVersion, theme: level.theme, terrain: painted ? painted.terrain : buildTerrain(seed, level.theme, mapVersion === 1),
      painted: !!painted, deep: painted ? painted.deep : new Set(), bounds: level.bounds || null,
      props: new Array(W * H).fill(null), units: [], rockets: [],
      vehicles: [], parked: new Set(), // the cells stopped vehicles stand on
      events: [], nextId: 1, time: 0, over: null, random,
      // Whether the tan army comes for the patrol, and when it was first stirred.
      initiative: !!level.initiative, provoked: null, nextPush: 0, pushed: false,
      // What a hand-made mission may change: how far the tan see, cells shut to
      // walking that are still seen across, and the squad's places round the
      // leader, each [behind, to the side].
      sight: level.sight || SIGHT, seeOver: level.seeOver ? new Set(level.seeOver) : null, ranks: level.ranks || null,
      underFire: -Infinity, // when a tan man last shot at one of ours
      damage: {}, // for each building hit, by its cell: the wall sections blown out
      logs: (level.logs || []).map(([x, z, yaw]) => ({ x, z, yaw })), // loose logs on the ground
      flying: [], // loose logs still in the air
      logStock: 0, // logs the green side has picked up
      heading: Math.PI / 2, // the way the leader last marched; the squad forms up behind it
    };
    const savedWidth = level.width || (mapVersion === 1 ? OLD_W : W);
    for (const [i, type] of level.props) state.props[Math.floor(i / savedWidth) * W + i % savedWidth] = type;
    for (const [team, kind, x, z, group] of level.units) {
      const unit = addUnit(state, team, kind, x, z);
      if (group) unit.group = group;
    }
    for (const [team, kind, x, z, facing] of level.vehicles || []) {
      const vehicle = root.Vehicles.add(state, team, kind, x, z, facing);
      // A generated camp's tank or half-track stays to guard it.
      if (state.initiative && team === 'tan') vehicle.guard = true;
    }
    state.hadEnemies = state.units.some((u) => u.team === 'tan') || state.vehicles.some((v) => v.team === 'tan');
    return state;
  }

  function serialize(state) {
    const props = [];
    state.props.forEach((p, i) => p && props.push([i, p]));
    return {
      seed: state.seed, mapVersion: state.mapVersion, width: W, theme: state.theme, props, logs: state.logs.map((l) => [l.x, l.z, l.yaw]),
      units: state.units.filter((u) => u.alive).map((u) => [u.team, u.kind, u.x, u.z, ...(u.group ? [u.group] : [])]),
      vehicles: state.vehicles.map((v) => [v.team === 'tan' ? 'tan' : null, v.kind, v.x, v.z, v.facing]),
      ...(state.painted && { ground: rowsOf(state), bounds: state.bounds }),
      ...(state.initiative && { initiative: true }),
      ...(state.sight !== SIGHT && { sight: state.sight }),
      ...(state.seeOver && { seeOver: [...state.seeOver] }),
      ...(state.ranks && { ranks: state.ranks }),
    };
  }

  // Ground painted by hand, one character a tile: `rows` laid with their first
  // at tile `at`, on grass.
  const GROUNDS = { '.': GRASS, ':': DIRT, '~': WATER, '=': BRIDGE, _: SAND, '#': PATIO };
  const DEEP = { D: WATER, B: BRIDGE }; // deep water, and a bridge over it
  function paintedGround({ at = [0, 0], rows }) {
    const terrain = new Uint8Array(W * H), deep = new Set();
    rows.forEach((row, dz) => {
      [...row].forEach((c, dx) => {
        const x = at[0] + dx, z = at[1] + dz;
        if (!inside(x, z)) return;
        terrain[z * W + x] = GROUNDS[c] ?? DEEP[c] ?? GRASS;
        if (c in DEEP) deep.add(z * W + x);
      });
    });
    return { terrain, deep };
  }

  function rowsOf(state) {
    const letter = (i) => Object.entries(state.deep.has(i) ? DEEP : GROUNDS).find(([, kind]) => kind === state.terrain[i])[0];
    return { rows: Array.from({ length: H }, (_, z) => Array.from({ length: W }, (_, x) => letter(z * W + x)).join('')) };
  }

  // A log that has come to rest where it can be picked up. One in the water is
  // swept away.
  function dropLog(state, x, z, yaw) {
    if (inside(x, z) && !wet(state, x, z)) state.logs.push({ x, z, yaw });
  }

  // ---------- loose logs ----------
  // Logs knocked loose fly, bounce and come to rest here in the rules; the
  // picture only follows them. They have dice of their own, so that how they fall
  // does not change how the battle goes.
  const GRAVITY = 13, COURSE = 0.19, FALL_WAIT = 0.45, LEAN = 0.45;
  const dice = (state, i) => seeded(Math.imul(i + 1, 2654435761) ^ Math.round(state.time * 30) ^ state.seed);

  // Sends a log off from (x, y, z). One landing `within` (west, north, east,
  // south) is lost in that building. `wait` holds it while a building tips.
  function hurl(state, rand, x, y, z, yaw, vx, vy, vz, within, wait = 0) {
    state.flying.push({ x, y, z, vx, vy, vz, within, wait, yaw: yaw + (rand() - 0.5) * 2.6, rate: (rand() - 0.5) * 26, spin: 0 });
  }

  // Thrown out and up, away from a burst at `from`.
  function blow(state, rand, x, y, z, yaw, from, force) {
    const dx = x - from.x, dz = z - from.z, d = Math.hypot(dx, dz) || 1;
    const speed = (force * (1.5 + rand() * 2.5)) / (0.6 + d * 0.5);
    hurl(state, rand, x, y, z, yaw, (dx / d) * speed + (rand() - 0.5) * 1.4, 2 + rand() * 3.5,
      (dz / d) * speed + (rand() - 0.5) * 1.4);
  }

  // Takes away the scenery at cell i, which flies apart. A log wall's logs can be
  // picked up where they land.
  function shatter(state, i, prop, from) {
    if (prop === 'log') {
      const rand = dice(state, i), column = i % W, x = column + 0.5, z = Math.floor(i / W) + 0.5;
      const joined = (n) => state.props[n] === 'log';
      const alongZ = joined(i - W) || joined(i + W);
      const alongX = (column > 0 && joined(i - 1)) || (column < W - 1 && joined(i + 1)) || !alongZ;
      for (let course = 0; course < 4; course++) {
        for (const half of [-0.25, 0.25]) {
          if (alongX) blow(state, rand, x + half, 0.1 + course * COURSE, z, 0, from, 1.3);
          if (alongZ) blow(state, rand, x, 0.2 + course * COURSE, z + half, Math.PI / 2, from, 1.3);
        }
      }
    }
    state.props[i] = null;
    state.events.push({ type: 'shatter', i, prop, x: from.x, z: from.z });
  }

  // A building's logs as it is hit: the sections `fresh` are blown inward, and of
  // one that is falling the `rest` tip over `toward` and scatter.
  function wallLogs(state, type, i, hit, fresh, rest = [], toward) {
    if (type === 'doghouse') return; // it is made of boards
    const rand = dice(state, i), [w, d] = FOOTPRINT[type], x0 = i % W, z0 = Math.floor(i / W);
    const cx = x0 + w / 2, cz = z0 + d / 2, away = Math.hypot(cx - hit.x, cz - hit.z) || 1;
    const spread = (n) => (rand() - 0.5) * n;
    const logs = (list, send) => {
      for (const [x, z] of list) {
        const yaw = Math.abs(z - cz) > d / 2 - 0.21 ? 0 : Math.PI / 2; // front and back walls run east-west
        for (let course = 0; course < 9; course++) send(x, 0.1 + course * COURSE, z, yaw);
      }
    };
    logs(fresh, (x, y, z, yaw) => {
      const speed = 1 + rand() * 2.2;
      hurl(state, rand, x, y, z, yaw, ((cx - hit.x) / away) * speed + spread(1), 0.3 + rand() * 2.2,
        ((cz - hit.z) / away) * speed + spread(1), [x0, z0, x0 + w, z0 + d]);
    });
    if (!toward) return;
    const px = cx + (toward.x * w) / 2, pz = cz + (toward.z * d) / 2; // the edge it tips over
    logs(rest, (x, y, z, yaw) => {
      const out = (x - px) * toward.x + (z - pz) * toward.z;
      const past = out * Math.cos(LEAN) + y * Math.sin(LEAN) - out;
      const height = Math.max(0.1, y * Math.cos(LEAN) - out * Math.sin(LEAN));
      const speed = 0.3 + height * (0.7 + rand() * 0.8);
      hurl(state, rand, x + toward.x * past, height, z + toward.z * past, yaw, toward.x * speed + spread(1.6),
        rand() * 2 - 0.4, toward.z * speed + spread(1.6), null, FALL_WAIT);
    });
  }

  // One step of the logs in the air, which bounce once or twice before they rest.
  function fly(state, dt) {
    state.flying = state.flying.filter((p) => {
      if (p.wait > 0) {
        p.wait -= dt;
        return true;
      }
      p.spin += p.rate * dt;
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y > 0.1 || p.vy > 0) return true;
      p.y = 0.1;
      if (p.vy <= -2.2) {
        Object.assign(p, { vy: p.vy * -0.3, vx: p.vx * 0.5, vz: p.vz * 0.5, rate: p.rate * 0.5 });
        return true;
      }
      const [west, north, east, south] = p.within || [0, 0, 0, 0];
      if (p.x > west && p.z > north && p.x < east && p.z < south) return false;
      if (wet(state, p.x, p.z)) state.events.push({ type: 'splash', x: p.x, z: p.z });
      else dropLog(state, p.x, p.z, p.yaw);
      return false;
    });
  }

  // The bridge sections that men are on their way to lay.
  const planned = (state) => state.units.filter((u) => u.alive && u.order === 'build').flatMap((u) => u.sites);
  const besides = (i) => [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .filter(([dx, dz]) => inside((i % W) + dx, Math.floor(i / W) + dz)).map(([dx, dz]) => i + dx + dz * W);

  // Whether a section can be laid at cell i: water, next to a bank, a bridge or
  // another section already planned.
  function bridgeSite(state, i) {
    if (state.terrain[i] !== WATER) return false;
    const sites = planned(state);
    return !sites.includes(i) && besides(i).some((n) => (state.terrain[n] !== WATER && !state.props[n]) || sites.includes(n));
  }

  // Enough logs for one more section, after those already planned.
  const spare = (state) => state.logStock - planned(state).length * BRIDGE_COST;
  const canBridge = (state) => spare(state) >= BRIDGE_COST;

  // Sends the nearest man, of those in `ids` if given, to lay a section at i.
  function layBridge(state, i, ids) {
    if (!bridgeSite(state, i) || !canBridge(state)) return null;
    const spot = { x: (i % W) + 0.5, z: Math.floor(i / W) + 0.5 };
    const busy = (u) => (u.order === 'build' ? u.sites.length : 0);
    const [man] = state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held' && !u.aboard && (!ids || !ids.length || ids.includes(u.id)))
      .sort((a, b) => busy(a) - busy(b) || dist(a, spot) - dist(b, spot));
    if (!man) return null;
    if (man.order !== 'build') {
      // Afterwards he goes back to what he was doing.
      man.resume = man.kind === 'leader' || man.order !== 'follow' ? 'defend' : 'follow';
      man.order = 'build';
      man.sites = [];
      man.work = 0;
      man.path = [];
      man.repath = 0;
      man.focus = null;
    }
    man.sites.push(i);
    return man;
  }

  // Whether section i can be got at from dry ground, now or once some of the
  // `coming` sections between are laid.
  function supported(state, i, coming, seen = [i]) {
    return besides(i).some((n) => (state.terrain[n] !== WATER && !state.props[n])
      || (coming.includes(n) && !seen.includes(n) && supported(state, n, coming, [...seen, n])));
  }

  // Walk to the edge of the water, then spend a moment laying the section.
  function lay(state, unit, dt) {
    const i = unit.sites[0];
    if (i === undefined) {
      unit.order = unit.resume;
      return;
    }
    const spot = { x: (i % W) + 0.5, z: Math.floor(i / W) + 0.5 };
    const from = besides(i).filter((n) => state.terrain[n] !== WATER && !state.props[n])
      .map((n) => ({ x: (n % W) + 0.5, z: Math.floor(n / W) + 0.5 }))
      .sort((a, b) => dist(unit, a) - dist(unit, b))[0];
    // His own later sections cannot be what this one is waiting for.
    const others = () => planned(state).filter((n) => !unit.sites.includes(n));
    if (state.terrain[i] !== WATER || (!from && !supported(state, i, others()))) {
      unit.sites.shift();
      unit.work = 0;
    } else if (!from) {
      unit.path = []; // wait for the next man to lay the section before it
    } else if (dist(unit, spot) > 1.3) {
      if (!unit.path.length && unit.repath <= 0) {
        unit.repath = 0.5;
        moveTo(state, unit, from);
      }
    } else {
      unit.path = [];
      unit.facing = Math.atan2(spot.x - unit.x, spot.z - unit.z);
      unit.work += dt;
      if (unit.work < LAY_TIME) return;
      state.terrain[i] = BRIDGE;
      state.logStock -= BRIDGE_COST;
      state.events.push({ type: 'laid', i });
      unit.sites.shift();
      unit.work = 0;
      // Anyone whose way still goes through water looks again.
      for (const u of state.units) {
        if (u.team === 'green' && u.order !== 'build' && u.path.some((p) => wet(state, p.x, p.z))) {
          u.path = [];
          u.repath = 0;
        }
      }
    }
  }

  // The water a man would have to span to go straight on from where he stands
  // into cell i, or null if it has no far side.
  function across(state, unit, i) {
    const x = i % W, z = Math.floor(i / W);
    let best = null;
    for (const [dx, dz] of [[Math.sign(x - Math.floor(unit.x)), 0], [0, Math.sign(z - Math.floor(unit.z))]]) {
      if (!dx && !dz) continue;
      const cells = [];
      let cx = x, cz = z;
      for (; inside(cx, cz) && state.terrain[cz * W + cx] === WATER; cx += dx, cz += dz) cells.push(cz * W + cx);
      // Only worth it if he is bound for the other side, and not into the water.
      const end = unit.path[unit.path.length - 1];
      if (!inside(cx, cz) || wet(state, end.x, end.z)
        || (end.x - x - 0.5) * dx + (end.z - z - 0.5) * dz < cells.length - 0.5) continue;
      if (!best || cells.length < best.length) best = cells;
    }
    return best;
  }

  // A green man about to step into water at (x, z). He waits if a crossing is
  // being laid close by, or lays one if there are logs enough to get over. True
  // if he is to stay out.
  function bridgeFirst(state, unit, x, z) {
    if (!['move', 'follow', 'attack', 'assault'].includes(unit.order)) return false;
    if (planned(state).some((i) => dist({ x: (i % W) + 0.5, z: Math.floor(i / W) + 0.5 }, { x, z }) < NEARBY)) return true;
    const sites = across(state, unit, idx(x, z));
    if (!sites || sites.length * BRIDGE_COST > spare(state)) return false;
    const { order, focus } = unit;
    for (const i of sites) if (!layBridge(state, i, [unit.id])) break;
    if (unit.order !== 'build') return false;
    Object.assign(unit, { resume: order, focus });
    state.events.push({ type: 'bridging', id: unit.id });
    return true;
  }

  // The cells a building would cover with its north-west corner at (x, z).
  function cellsOf(type, x, z) {
    const [w, d] = FOOTPRINT[type] || [1, 1], cells = [];
    for (let dz = 0; dz < d; dz++) {
      for (let dx = 0; dx < w; dx++) cells.push(inside(x + dx, z + dz) ? (z + dz) * W + x + dx : -1);
    }
    return cells;
  }

  // Places scenery at cell i, which for a building is the middle of its front.
  // Returns the changed cells, or null if something is in the way.
  function place(state, i, type) {
    const [w, d] = FOOTPRINT[type] || [1, 1];
    const cells = cellsOf(type, (i % W) - Math.floor(w / 2), Math.floor(i / W) - (d - 1));
    const taken = (c) => c < 0 || state.terrain[c] === WATER || state.props[c] ||
      state.units.some((u) => u.alive && idx(u.x, u.z) === c) ||
      state.vehicles.some((v) => Math.hypot((c % W) + 0.5 - v.x, Math.floor(c / W) + 0.5 - v.z) < 1.2);
    if (cells.some(taken)) return null;
    cells.forEach((c, n) => { state.props[c] = n ? 'part' : type; });
    return cells;
  }

  // Removes the scenery at cell i, including the whole of any building there.
  function remove(state, i) {
    let cells = [i];
    if (state.props[i] === 'part' || FOOTPRINT[state.props[i]]) {
      for (const [type, [w, d]] of Object.entries(FOOTPRINT)) {
        for (let dz = 0; dz < d; dz++) {
          for (let dx = 0; dx < w; dx++) {
            const x = (i % W) - dx, z = Math.floor(i / W) - dz;
            if (inside(x, z) && state.props[z * W + x] === type) cells = cellsOf(type, x, z);
          }
        }
      }
    }
    cells.forEach((c) => { state.props[c] = null; });
    return cells;
  }

  // Every cell a soldier can reach from (x, z), moving square to square.
  function reachable(state, x, z) {
    const seen = new Set([idx(x, z)]), queue = [idx(x, z)];
    for (const i of queue) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = (i % W) + dx, nz = Math.floor(i / W) + dz;
        if (!dry(state, nx, nz) || seen.has(nz * W + nx)) continue;
        seen.add(nz * W + nx);
        queue.push(nz * W + nx);
      }
    }
    return seen;
  }

  // A new battlefield. The same number always gives the same one. With no theme
  // it is the open field; 'yard' is the backyard (`yard.js`).
  function generate(seed = 1 + Math.floor(Math.random() * 1e9), theme) {
    const rand = seeded(seed ^ 0x5f3759df);
    const state = createState({ seed, mapVersion: 2, theme, props: [], units: [] }, rand);
    const { start, camp, picket, woodpile } = settingOf(theme).furnish(state, rand);

    // Soldiers. The patrol forms up in its wedge about the leader.
    const units = [];
    const taken = (p) => units.some(([, , x, z]) => Math.hypot(x - p.x, z - p.z) < 1.4);
    const post = (team, kind, x, z, spread) => {
      for (let n = 0; n < 80; n++) {
        const r = n ? spread : 0;
        const p = { x: Math.floor(x + (rand() - 0.5) * 2 * r) + 0.5, z: Math.floor(z + (rand() - 0.5) * 2 * r) + 0.5 };
        if (!dry(state, p.x, p.z) || taken(p) || (team === 'tan' && dist(p, start) < 15)) continue;
        units.push([team, kind, p.x, p.z]);
        return;
      }
    };
    post('green', 'leader', start.x, start.z, 3);
    // The patrol starts in the very ranks it marches in, facing east.
    const [, , lx, lz] = units[0];
    ['rifle', 'rifle', 'rifle', 'rifle', 'rocket', 'grenade', 'mortar'].forEach((kind, n) => {
      // A place may reach past the cleared ground.
      const [back, side] = WEDGE[n], at = nearestWalkable(state, lx - back, lz - side, true);
      units.push(['green', kind, at.x, at.z]);
    });
    for (const kind of CAMP) post('tan', kind, camp.x - 2, camp.z, 6);
    const guard = picket();
    for (const kind of PICKET) post('tan', kind, guard.x, guard.z, 4);
    // Their mortar is at the back of the camp. Posted last, so that a map's number
    // puts everyone else where it did before there was one.
    post('tan', 'mortar', camp.x + 2, camp.z, 4);

    // Everyone must be able to get at everyone on dry land; if not, try the next number.
    const land = reachable(state, lx, lz);
    const all = 8 + CAMP.length + PICKET.length + 1;
    if (units.length < all || units.some(([, , x, z]) => !land.has(idx(x, z)))) return generate(seed + 1, theme);

    if (woodpile) pileLogs(state, start, units, land);
    if (root.Vehicles) root.Vehicles.muster(state, start, camp, units.map(([, , x, z]) => ({ x, z })));
    const { props, logs, vehicles } = serialize(state);
    return { seed, mapVersion: 2, theme, props, logs, units, vehicles, initiative: true };
  }

  // A woodpile to start on, a few paces from the patrol: a bridge section or two.
  function pileLogs(state, start, units, land) {
    const north = start.z > H / 2 ? -4 : 4;
    const at = ([dx, dz]) => [Math.floor(start.x) + dx, Math.floor(start.z) + dz];
    const clear = ([x, z]) => [0, 1].every((dx) => [0, 1].every((dz) => dry(state, x + dx, z + dz)));
    let pile = [[5, north], [5, -north], [3, north], [7, 0], [1, north]].map(at).find(clear);
    // Should all of those be blocked, the nearest clear ground he can walk to,
    // away from the men so that nobody collects it just by standing there.
    if (!pile) {
      const nearby = [];
      for (let dz = -10; dz <= 10; dz++) for (let dx = -6; dx <= 10; dx++) nearby.push([dx, dz]);
      pile = nearby.sort(([a, b], [c, d]) => Math.hypot(a - 5, b) - Math.hypot(c - 5, d)).map(at)
        .find((spot) => clear(spot) && land.has(idx(...spot))
          && units.every(([team, , x, z]) => team !== 'green' || Math.hypot(x - spot[0] - 1, z - spot[1] - 1) > 2));
    }
    const [px, pz] = pile || [];
    if (px !== undefined) {
      for (let n = 0; n < 2 * BRIDGE_COST; n++) state.logs.push({ x: px + 0.25 + (n % 4) * 0.5, z: pz + 0.25 + Math.floor(n / 4) * 0.45, yaw: 0 });
    }
  }

  // The open field's scenery: the tan camp, cover, rocks and woods.
  function openField(state, rand) {
    const { start, camp, bridges, stream } = layoutOf(state.seed);
    const pick = (a, b) => a + Math.floor(rand() * (b - a + 1));
    const coin = () => rand() < 0.5;
    const open = (x, z) => inside(x, z) && state.terrain[z * W + x] === GRASS && !state.props[z * W + x]
      && (Math.abs(x + 0.5 - start.x) > 12 || Math.abs(z + 0.5 - start.z) > 12);
    const put = (x, z, type) => { if (open(x, z)) state.props[z * W + x] = type; };

    // Tries spots round (cx, cz) until a building fits with a clear tile all round.
    function raise(type, cx, cz, spread) {
      const [w, d] = FOOTPRINT[type];
      for (let n = 0; n < 60; n++) {
        const x = pick(cx - spread, cx + spread) - (w >> 1), z = pick(cz - spread, cz + spread) - (d >> 1);
        let free = true;
        for (let dz = -1; dz <= d; dz++) {
          for (let dx = -1; dx <= w; dx++) free = free && open(x + dx, z + dz);
        }
        if (!free) continue;
        cellsOf(type, x, z).forEach((c, k) => { state.props[c] = k ? 'part' : type; });
        return true;
      }
      return false;
    }

    // The tan camp: a barracks and two cabins, some turned side on.
    const cx = Math.floor(camp.x), cz = Math.floor(camp.z), turned = coin();
    raise(turned ? 'barracks_side' : 'barracks', cx + 4, cz, 4);
    raise(turned ? 'cabin' : 'cabin_side', cx + 1, cz, 6);
    raise(coin() ? 'hut' : 'hut_side', cx + 1, cz, 7);
    // Outlying cabins, one near where the patrol sets out.
    const near = coin();
    raise(near ? 'cabin_side' : 'hut_side', 19, Math.floor(start.z) + (start.z > H / 2 ? -17 : 17), 4);
    raise(near ? 'hut' : 'cabin', pick(20, 30), start.z > H / 2 ? pick(4, 12) : pick(H - 13, H - 5), 4);

    // Log walls and sandbags across the camp's western face.
    for (const dz of [-6, -1, 4]) {
      const x = cx - pick(5, 7), z = cz + dz + pick(-1, 1), length = pick(2, 4), type = coin() ? 'log' : 'bag';
      for (let k = 0; k < length; k++) put(x, z + k, type);
      if (type === 'log') put(x + 1, coin() ? z : z + length - 1, type);
    }
    // Cover along the way: short walls and sandbag lines in the middle ground.
    for (let n = 0; n < 14; n++) {
      const x = pick(26, 65), z = pick(3, H - 6), across = coin(), type = rand() < 0.35 ? 'log' : 'bag';
      for (let k = 0, length = pick(2, 3); k < length; k++) put(x + (across ? k : 0), z + (across ? 0 : k), type);
    }
    const clump = (x, z, r, type) => {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dz * dz <= r * r && rand() < 0.75) put(x + dx, z + dz, type);
        }
      }
    };
    for (let n = 0; n < 16; n++) clump(pick(4, W - 4), pick(2, H - 3), 1, 'rock');
    for (let n = 0; n < 52; n++) clump(pick(1, W - 2), pick(1, H - 2), pick(1, n < 24 ? 3 : 2), 'tree');
    // Trees are tall: fell any that would hide the front of a building.
    state.props.forEach((type, i) => {
      if (!FOOTPRINT[type]) return;
      const [w, d] = FOOTPRINT[type];
      for (let z = Math.floor(i / W) + d; z < Math.floor(i / W) + d + 3; z++) {
        for (let x = (i % W) - 1; x <= (i % W) + w; x++) {
          if (inside(x, z) && state.props[z * W + x] === 'tree') state.props[z * W + x] = null;
        }
      }
    });

    // A picket holds the far side of one of the crossings.
    const picket = () => {
      const [a, b] = bridges[pick(0, 2)], row = (a + b) / 2;
      return { x: stream(Math.floor(row)) + 6, z: row };
    };
    return { start, camp, picket, woodpile: true };
  }

  const leaderOf = (state) => state.units.find((u) => u.team === 'green' && u.kind === 'leader');

  function moveTo(state, unit, point) {
    unit.path = findPath(state, unit, point);
  }

  // With `run` he does not stop for anyone on the way.
  function moveLeader(state, point, run = false) {
    const leader = leaderOf(state);
    if (leader && leader.alive) {
      leader.focus = null;
      const ride = leader.aboard && root.Vehicles.rideOf(state, leader);
      if (ride) root.Vehicles.order(state, ride, 'move', point, run);
      else {
        const advance = !run && !fighting(state, leader);
        moveTo(state, leader, point);
        // His goal is as near as he can get, so that he does not try for ever.
        Object.assign(leader, { order: 'move', goal: leader.path[leader.path.length - 1] || point, repath: 1, advance, halted: false, running: run });
      }
      for (const u of state.units) if (u.team === 'green' && u.order === 'follow') u.focus = null;
    }
  }

  // Grenades and mortar rounds go over walls.
  const lobs = (unit) => !!STATS[unit.kind].lobs;

  // In weapon range, not inside a mortar's minimum, with a clear line of fire.
  // Something as big as a vehicle can be hit at its near side.
  const canHit = (state, unit, target) => target.alive && dist(unit, target) - (target.radius || 0) <= STATS[unit.kind].range
    && dist(unit, target) >= (STATS[unit.kind].min || 0) && (lobs(unit) || canSee(state, unit, target));

  // A man sent across the ground stops to fight the first enemy he can hit. One
  // already in a fight when ordered goes where he is sent.
  const fighting = (state, unit) => (unit.order === 'move' && unit.halted)
    || !!findTarget(state, unit, STATS[unit.kind].range, lobs(unit));

  // Sends a mortar man to somewhere far enough from `at` to shell it, on his own
  // side of it if there is a way.
  function backOff(state, unit, at) {
    const { min } = STATS[unit.kind], far = (p) => !!p && dist(p, at) >= min + 0.3;
    // He keeps to a way already found, or he would dither between two of them.
    if (far(unit.path[unit.path.length - 1])) return;
    const away = Math.atan2(unit.x - at.x, unit.z - at.z);
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const a = away + (turn * Math.PI) / 6;
      const spot = { x: at.x + Math.sin(a) * (min + 1), z: at.z + Math.cos(a) * (min + 1) };
      if (!dry(state, spot.x, spot.z)) continue;
      const path = findPath(state, unit, spot);
      if (far(path[path.length - 1])) {
        unit.path = path;
        return;
      }
    }
  }

  // The leader, or the soldier or vehicle with `unitId`, attacks one chosen enemy:
  // from where he stands if he can hit him, otherwise advancing only until he
  // can. When the leader is the one ordered, followers already able to hit join in.
  function engage(state, id, unitId) {
    const man = unitId ? state.units.find((u) => u.id === unitId) : leaderOf(state);
    const target = state.units.find((u) => u.id === id) || state.vehicles.find((v) => v.id === id);
    if (!target || !target.alive) return false;
    // A vehicle named, or ridden by the man named, is what takes the order.
    const ride = man ? man.aboard && root.Vehicles.rideOf(state, man) : state.vehicles.find((v) => v.id === unitId);
    if (ride) {
      ride.stay = false;
      return root.Vehicles.engage(state, ride, target);
    }
    if (!man || !man.alive) return false;
    if (target.vehicle && !root.Vehicles.hurts(man.kind, target.kind)) return false; // bullets bounce off
    man.stay = false;
    man.path = [];
    man.repath = 0;
    man.focus = id;
    if (canHit(state, man, target)) {
      man.order = 'defend';
      // A planted mortar is shifted round by its man in his own time.
      if (!man.set) man.facing = Math.atan2(target.x - man.x, target.z - man.z);
    } else man.order = 'assault';
    if (!unitId) {
      for (const u of state.units) {
        if (u.alive && u.team === 'green' && u.order === 'follow' && u !== man && !u.aboard && canHit(state, u, target)) {
          u.focus = id;
          u.path = [];
        }
      }
    }
    return true;
  }

  // Orders the whole squad, or just the soldiers and vehicles in `ids`. 'move' and
  // 'attack' spread them round the point and stop them to fight on the way, though
  // 'move' lets a man already fighting go, and with `run` nobody stops. Returns
  // how many were given the order. `stay` marks those told to Hold, who are not
  // called back when the player lets them go.
  function command(state, order, point, ids, run = false) {
    const rides = state.vehicles.length ? root.Vehicles.ordered(state, ids) : [];
    rides.forEach((v, i) => {
      v.stay = order === 'defend';
      root.Vehicles.order(state, v, order, point && { x: point.x, z: point.z + i * 2.5 }, run);
    });
    const men = state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held' && !u.aboard && (ids
      ? ids.includes(u.id) && !(u.kind === 'leader' && order === 'follow')
      : u.kind !== 'leader'));
    men.forEach((u, i) => {
      if (order === 'move') {
        u.advance = !run && !fighting(state, u);
        u.halted = false;
        u.running = run;
      }
      u.order = order;
      u.stay = order === 'defend';
      u.path = [];
      u.repath = 0;
      u.focus = null;
      u.aid = null;
      if (order === 'follow') u.recalled = true; // no need to wait for the leader to move
      if (order === 'attack' || order === 'move') {
        const ring = i === 0 ? 0 : 1.8 + Math.floor((i - 1) / 6) * 1.6;
        const spot = { x: point.x + Math.cos(i * 1.05) * ring, z: point.z + Math.sin(i * 1.05) * ring };
        // Only the man sent to the point itself goes into water with it.
        u.goal = nearestWalkable(state, spot.x, spot.z, i > 0 && !wet(state, point.x, point.z)) || spot;
        moveTo(state, u, u.goal);
        // If his place in the formation is walled off, head for the marker itself.
        const end = u.path[u.path.length - 1];
        if (end && dist(end, u.goal) > 1.5) {
          u.goal = nearestWalkable(state, point.x, point.z) || point;
          moveTo(state, u, u.goal);
        }
      }
    });
    return men.length + rides.length;
  }

  function damage(state, target, amount, source, blast) {
    if (!target.alive || target.order === 'held') return;
    if (target.team === 'green' && source?.team === 'tan') rally(state, target, source);
    if (target.vehicle) {
      root.Vehicles.damage(state, target, amount, source, blast);
      return;
    }
    target.hp -= amount;
    if (target.team === 'tan' && source) alert(state, target, source);
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.path = [];
      state.events.push({
        type: 'down', id: target.id, team: target.team, kind: target.kind, blast,
        from: source && { x: source.x, z: source.z },
      });
    }
  }

  // A tan man has shot at one of ours, hit or miss.
  function shotAt(state, shooter, target) {
    if (shooter.team !== 'tan' || target.team !== 'green') return;
    state.underFire = state.time;
    rally(state, target, shooter);
  }

  // A green soldier or vehicle is shot at: the men following nearby, and vehicles
  // not told to hold, go after whoever did it. One already after someone stays
  // on him, or a few shooters would have him turning this way and that.
  function rally(state, friend, source) {
    const help = (who) => {
      const on = aidFoe(state, who);
      if (on && on !== source) return;
      who.aid = { id: source.id, until: state.time + AID, back: who.aid?.back || { x: who.x, z: who.z } };
    };
    for (const u of state.units) {
      if (u.alive && u.team === 'green' && u.kind !== 'leader' && u.order === 'follow' && !u.aboard && dist(u, friend) < EARSHOT) help(u);
    }
    for (const v of state.vehicles) {
      if (v.alive && v.team === 'green' && v.crew.length && !v.held && (v.order === 'follow' || v.order === 'defend')
        && dist(v, friend) < EARSHOT) help(v);
    }
  }

  // Who a helper is going after, or null once he is down, far off or quiet.
  function aidFoe(state, who) {
    if (!who.aid) return null;
    // Nobody falls out to help while following a leader who is running.
    const leader = leaderOf(state);
    if (who.order === 'follow' && leader?.running && leader.order === 'move') return null;
    const foe = state.units.find((u) => u.id === who.aid.id) || state.vehicles.find((v) => v.id === who.aid.id);
    return foe && foe.alive && state.time < who.aid.until && dist(who, foe) < CHASE ? foe : null;
  }

  function alert(state, unit, threat) {
    for (const u of state.units) {
      if (u.alive && u.team === unit.team && (u.order === 'guard' || u.order === 'search')
        && !(u.dug > state.time) && dist(u, unit) < 7) {
        u.order = 'hunt';
        u.goal = { x: threat.x, z: threat.z };
        u.repath = 0;
      }
    }
  }

  // The straight flight of a rocket stops at the first thing tall enough to be in
  // the way. Sandbags are low and it passes over them.
  function firstHit(state, from, to) {
    const steps = Math.ceil(dist(from, to) / 0.05), start = idx(from.x, from.z);
    for (let n = 1; n <= steps; n++) {
      const x = from.x + ((to.x - from.x) * n) / steps, z = from.z + ((to.z - from.z) * n) / steps;
      const i = idx(x, z), prop = inside(x, z) && i !== start && state.props[i];
      if (prop && SCENERY[prop].sight) return { x, z };
    }
    return to;
  }

  function launch(state, unit, x, z) {
    const { x: tx, z: tz } = firstHit(state, unit, { x, z });
    const total = Math.max(0.12, Math.hypot(tx - unit.x, tz - unit.z) / ROCKET_SPEED);
    unit.facing = Math.atan2(x - unit.x, z - unit.z);
    state.rockets.push({ id: unit.id, team: unit.team, x: unit.x, z: unit.z, tx, tz, t: 0, total, from: { x: unit.x, z: unit.z } });
    state.events.push({ type: 'launch', id: unit.id });
  }

  // Sends a bazooka man, grenadier, mortar man or tank to put one round into a
  // spot, such as a building.
  function shootAt(state, id, point) {
    const tank = state.vehicles.find((v) => v.id === id && v.kind === 'tank' && v.crew.length);
    if (tank) {
      root.Vehicles.order(state, tank, 'blast');
      tank.goal = { x: point.x, z: point.z };
      return true;
    }
    const man = state.units.find((u) => u.id === id);
    if (!man || !man.alive || man.aboard || !STATS[man.kind].breaks) return false;
    man.order = 'blast';
    man.goal = { x: point.x, z: point.z };
    man.path = [];
    man.repath = 0;
    man.focus = null;
    return true;
  }

  // The building covering cell i, as { type, i } with i its north-west cell.
  function buildingAt(state, i) {
    if (FOOTPRINT[state.props[i]]) return { type: state.props[i], i };
    if (state.props[i] !== 'part') return null;
    for (const [type, [w, d]] of Object.entries(FOOTPRINT)) {
      for (let dz = 0; dz < d; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const x = (i % W) - dx, z = Math.floor(i / W) - dz;
          if (inside(x, z) && state.props[z * W + x] === type) return { type, i: z * W + x };
        }
      }
    }
    return null;
  }

  // A building's walls, as the middles of half-tile sections round its edge.
  function sections(type, i) {
    const [w, d] = FOOTPRINT[type], x = i % W, z = Math.floor(i / W), out = [];
    for (let k = 0; k < w * 2; k++) out.push([x + 0.25 + k / 2, z + 0.2], [x + 0.25 + k / 2, z + d - 0.2]);
    for (let k = 0; k < d * 2; k++) out.push([x + 0.2, z + 0.25 + k / 2], [x + w - 0.2, z + 0.25 + k / 2]);
    return out;
  }

  // Blows out the wall sections near a burst. With enough of its base gone a
  // building falls, toward its weakest side.
  function breach(state, type, i, hit, bite) {
    const before = state.damage[i] || [], all = sections(type, i);
    const standing = all.filter(([x, z]) => !before.some(([a, b]) => a === x && b === z));
    const far = ([x, z]) => Math.hypot(x - hit.x, z - hit.z);
    let fresh = standing.filter((p) => far(p) < bite);
    // Through an old hole, it bursts against the nearest walls still standing.
    if (!fresh.length) fresh = standing.sort((a, b) => far(a) - far(b)).slice(0, 3);
    const blown = [...before, ...fresh];
    // At least eight, and never on the first hit, so that no building falls to a
    // single shot.
    if (!before.length || blown.length < Math.max(8, all.length * COLLAPSE)) {
      state.damage[i] = blown;
      wallLogs(state, type, i, hit, fresh);
      state.events.push({ type: 'breach', i, prop: type, blown, x: hit.x, z: hit.z });
      return;
    }
    const [w, d] = FOOTPRINT[type], cx = (i % W) + w / 2, cz = Math.floor(i / W) + d / 2;
    const mean = (k) => blown.reduce((sum, p) => sum + p[k], 0) / blown.length;
    const lean = { x: (mean(0) - cx) / w, z: (mean(1) - cz) / d };
    const toward = Math.abs(lean.x) > Math.abs(lean.z) ? { x: Math.sign(lean.x), z: 0 } : { x: 0, z: Math.sign(lean.z) || 1 };
    delete state.damage[i];
    remove(state, i);
    wallLogs(state, type, i, hit, fresh, standing.filter((p) => !fresh.includes(p)), toward);
    state.events.push({ type: 'collapse', i, prop: type, blown, x: hit.x, z: hit.z, toward });
  }

  function explode(state, rocket) {
    const grenade = rocket.kind === 'grenade', mortar = rocket.kind === 'mortar';
    const splash = grenade ? GRENADE_SPLASH : mortar ? MORTAR_SPLASH : SPLASH;
    state.events.push({ type: 'boom', x: rocket.tx, z: rocket.tz, heavy: mortar });
    const centre = { x: rocket.tx, z: rocket.tz }, shooter = { ...rocket.from, id: rocket.id, team: rocket.team };
    for (const u of state.units) {
      const d = dist(u, centre);
      if (u.alive && !u.aboard && u.team !== rocket.team && d < splash) {
        damage(state, u, STATS[rocket.kind || 'rocket'].damage * (1 - (d / splash) * 0.5), shooter, centre);
      }
      if (u.alive && u.team !== rocket.team && d < splash * 1.6) pressOn(state, u, BLAST_STRESS);
    }
    for (const v of state.vehicles) {
      const d = Math.max(0, dist(v, centre) - v.radius);
      if (v.alive && v.team !== rocket.team && d < splash) {
        damage(state, v, STATS[rocket.kind || 'rocket'].damage * (1 - (d / splash) * 0.5), shooter, centre);
      }
    }
    const reach = grenade ? 0.8 : 1.1; // how near loose scenery must be to go
    const houses = new Map();
    for (let z = Math.floor(rocket.tz) - 1; z <= rocket.tz + 1; z++) {
      for (let x = Math.floor(rocket.tx) - 1; x <= rocket.tx + 1; x++) {
        if (!inside(x, z)) continue;
        const i = z * W + x, prop = state.props[i];
        const house = buildingAt(state, i);
        if (house) houses.set(house.i, house.type);
        else if (prop && Math.hypot(x + 0.5 - rocket.tx, z + 0.5 - rocket.tz) < reach) shatter(state, i, prop, centre);
        // Bridge sections go into the stream; whoever was on one wades, or over
        // deep water, is washed ashore.
        if (state.terrain[i] === BRIDGE && Math.hypot(x + 0.5 - rocket.tx, z + 0.5 - rocket.tz) < reach - 0.1) {
          state.terrain[i] = WATER;
          state.logs = state.logs.filter((l) => idx(l.x, l.z) !== i); // and any logs lying on it
          const rand = dice(state, i);
          for (const dx of [-0.375, -0.125, 0.125, 0.375]) {
            for (const dz of [-0.25, 0.25]) blow(state, rand, x + 0.5 + dx, 0.1, z + 0.5 + dz, Math.PI / 2, centre, 0.7);
          }
          state.events.push({ type: 'sunk', i, x: rocket.tx, z: rocket.tz });
          for (const u of state.deep.has(i) ? state.units : []) {
            if (u.alive && !u.aboard && idx(u.x, u.z) === i) Object.assign(u, nearestWalkable(state, u.x, u.z, true), { path: [] });
          }
        }
      }
    }
    for (const [i, type] of houses) {
      if (SCENERY[type].house) breach(state, type, i, centre, grenade ? GRENADE_BREACH : BREACH);
      else state.events.push({ type: 'shatter', i, prop: type, cells: remove(state, i), x: rocket.tx, z: rocket.tz });
    }
  }

  // The nearest enemy in reach, of those that `fits` if it is given.
  function findTarget(state, unit, range, lob, min = 0, fits) {
    let best = null, bestD = range;
    for (const other of state.units) {
      if (!other.alive || other.team === unit.team || other.order === 'held' || other.aboard) continue;
      const d = dist(unit, other);
      if (d <= bestD && d >= min && (lob || canSee(state, unit, other)) && (!fits || fits(other))) { best = other; bestD = d; }
    }
    // A manned vehicle of the other side, if his weapon can do anything to it.
    for (const v of state.vehicles) {
      if (!v.alive || !v.team || v.team === unit.team || !root.Vehicles.hurts(unit.kind, v.kind)) continue;
      const d = dist(unit, v) - v.radius;
      if (d <= bestD && dist(unit, v) >= min && (lob || canSee(state, unit, v)) && (!fits || fits(v))) { best = v; bestD = d; }
    }
    return best;
  }

  // Whether any tan man has sight of `target`: their mortar shells nothing else.
  const spotted = (state, target) => state.units.some((u) => u.alive && u.team === 'tan'
    && dist(u, target) <= state.sight && canSee(state, u, target));

  // The grenade leaves his hand once the wind-up is over, or the mortar thumps
  // once its round has slid home.
  function release(state, unit) {
    const { x: tx, z: tz } = unit.throwAt, mortar = unit.kind === 'mortar';
    const total = (mortar ? 1.1 : 0.35) + Math.hypot(tx - unit.x, tz - unit.z) * 0.1;
    state.rockets.push({ kind: unit.kind, id: unit.id, team: unit.team, x: unit.x, z: unit.z, tx, tz, t: 0, total, from: { x: unit.x, z: unit.z } });
    state.events.push({ type: mortar ? 'thump' : 'throw', id: unit.id });
  }

  // Starts a grenade or mortar round on its way to a spot: his arm goes back, or
  // the round goes to the tube, and it follows in a moment.
  function lob(state, unit, x, z) {
    const mortar = unit.kind === 'mortar';
    unit.facing = Math.atan2(x - unit.x, z - unit.z);
    unit.throwAt = { x, z };
    unit.windup = mortar ? DROP : WINDUP;
    unit.swung = false;
    state.events.push({ type: mortar ? 'load' : 'windup', id: unit.id });
  }

  // A shot at a man, or a blast by him, adds to how hard pressed he is; with
  // enough of it he is pinned, and goes no further until it eases.
  function pressOn(state, unit, amount) {
    if (unit.vehicle || unit.aboard) return;
    unit.stress = Math.min(STRESS_MOST, unit.stress + amount);
    if (!unit.pinned && unit.stress >= PIN) {
      unit.pinned = true;
      if (unit.team === 'green') state.events.push({ type: 'pinned', id: unit.id });
    }
  }
  const keepHeadDown = (state, target, shooter) => pressOn(state, target,
    inCover(state, target, shooter) ? SHOT_STRESS.cover : SHOT_STRESS.open);

  // A pinned man stays where he is, unless he is getting behind something,
  // falling back, or running where he was sent or after a running leader.
  function heldDown(state, unit) {
    if (!unit.pinned || unit.order === 'retreat' || ducking(unit) || unit.ducking) return false;
    const runner = unit.order === 'follow' ? leaderOf(state) : unit;
    return !(runner?.running && runner.order === 'move');
  }

  function fire(state, unit, target) {
    const s = STATS[unit.kind];
    unit.cooldown = s.delay * (0.85 + state.random() * 0.3);
    unit.facing = Math.atan2(target.x - unit.x, target.z - unit.z);
    shotAt(state, unit, target);
    if (lobs(unit)) {
      const spread = unit.kind === 'mortar' ? 1.2 : 0.7;
      lob(state, unit, target.x + (state.random() - 0.5) * spread, target.z + (state.random() - 0.5) * spread);
      return;
    }
    if (unit.kind === 'rocket') {
      const spread = inCover(state, target, unit) ? 1.2 : 0.6;
      const tx = target.x + (state.random() - 0.5) * spread, tz = target.z + (state.random() - 0.5) * spread;
      launch(state, unit, tx, tz);
      return;
    }
    let chance = inCover(state, target, unit) ? 0.3 : 0.75;
    if (unit.moving) chance *= 0.6;
    chance *= LOW[target.posture] || 1;
    keepHeadDown(state, target, unit);
    const hit = state.random() < chance;
    state.events.push({
      type: 'shot', id: unit.id, x: unit.x, z: unit.z, hit,
      tx: target.x + (hit ? 0 : state.random() - 0.5), tz: target.z + (hit ? 0 : state.random() - 0.5),
    });
    if (hit) damage(state, target, s.damage, unit, false);
  }

  function walk(state, unit, dt) {
    // Corners are taken loosely: soldiers crowding one would otherwise push each
    // other off it forever.
    while (unit.path.length > 1) {
      const d = dist(unit, unit.path[0]);
      if (d < 0.2 || (d < 0.7 && clearWalk(state, unit, unit.path[1]))) unit.path.shift();
      else break;
    }
    // Likewise, stop beside a destination someone else is already standing on.
    const [last] = unit.path;
    if (unit.path.length === 1 && dist(unit, last) < 0.7
      && state.units.some((u) => u !== unit && u.alive && dist(u, last) < 0.5)) unit.path = [];
    let left = STATS[unit.kind].speed * unit.pace * (wet(state, unit.x, unit.z) ? WADE : 1) * dt;
    unit.moving = false;
    while (left > 0 && unit.path.length) {
      const next = unit.path[0], d = dist(unit, next);
      const step = Math.min(left, d);
      if (d > 0.001) {
        const x = unit.x + ((next.x - unit.x) / d) * step, z = unit.z + ((next.z - unit.z) / d) * step;
        const drop = deepAt(state, x, z);
        if (unit.team === 'green' && wet(state, x, z) && (drop || !wet(state, unit.x, unit.z)) && bridgeFirst(state, unit, x, z)) return;
        if (drop) { // nothing to stand on, and no bridge to be had
          unit.path = [];
          return;
        }
        if (!walkable(state, x, z)) {
          // Jostled off his line, he goes back to the middle of his own tile and
          // finds his way again from there.
          const centre = { x: Math.floor(unit.x) + 0.5, z: Math.floor(unit.z) + 0.5 };
          unit.path = [centre, ...findPath(state, centre, unit.path[unit.path.length - 1])];
          return;
        }
        unit.facing = Math.atan2(next.x - unit.x, next.z - unit.z);
        unit.x = x;
        unit.z = z;
        unit.moving = true;
        unit.stirred = true;
      }
      left -= step;
      if (d <= step + 0.001) unit.path.shift();
    }
  }

  // The way to the best open spot round `centre` that passes `fits`, lowest
  // `cost` first, or null if none can be reached without going far round.
  function wayToSpot(state, unit, centre, reach, fits, cost) {
    // Not where another man stands or is making for.
    const free = (p) => !state.units.some((u) => u !== unit && u.alive
      && (dist(u, p) < 0.9 || (u.path.length && dist(u.path[u.path.length - 1], p) < 0.9)));
    const spots = [];
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const p = { x: Math.floor(centre.x) + dx + 0.5, z: Math.floor(centre.z) + dz + 0.5 };
        if (dry(state, p.x, p.z) && free(p) && fits(p)) spots.push({ p, cost: cost(p) });
      }
    }
    spots.sort((a, b) => a.cost - b.cost);
    for (const { p } of spots.slice(0, 6)) {
      const path = findPath(state, unit, p);
      const length = path.reduce((sum, q, i) => sum + dist(i ? path[i - 1] : unit, q), 0);
      if (path.length && dist(path[path.length - 1], p) < 0.1 && length <= 2 * dist(unit, p) + 2) return path;
    }
    return null;
  }

  // A stroll to somewhere near `centre`.
  const wander = (state, unit, centre, reach) => wayToSpot(state, unit, centre, reach,
    (p) => dist(p, centre) <= reach && dist(p, unit) > 1.5, () => state.random()) || [];

  // The way to somewhere close by, behind something, from which he can still hit
  // `foe`. He will not go much nearer for it, and likes best a spot that hides
  // him from the rest of them too.
  function findCover(state, unit, foe) {
    const least = Math.max(CLOSE, Math.min(dist(unit, foe), STATS[unit.kind].range) - 1.5);
    const threats = state.units.filter((u) => u.alive && u.team !== unit.team && u.order !== 'held'
      && dist(u, unit) < state.sight + COVER);
    return wayToSpot(state, unit, unit, COVER,
      (p) => dist(p, foe) >= least && inCover(state, p, foe) && canHit(state, { x: p.x, z: p.z, kind: unit.kind }, foe),
      (p) => dist(unit, p) + 1.5 * threats.filter((u) => canHit(state, u, { ...p, alive: true }) && !inCover(state, p, u)).length);
  }

  // On his way to the cover he picked, and not sent anywhere else since.
  const ducking = (unit) => unit.path.length > 0 && unit.path === unit.duck;

  // A green man the game has stopped to fight gets behind something close by, if
  // he can still hit his man from there. A mortar man stays to plant his mortar.
  // One who was sent to a spot, or told to hold it, is never moved off it.
  function takeCover(state, unit, foe) {
    if (unit.kind === 'mortar' || inCover(state, unit, foe)) return;
    const path = findCover(state, unit, foe);
    if (path) unit.path = unit.duck = path;
  }

  // Hurt, or with more than two of the enemy close by to each of his own side.
  function losing(state, unit) {
    if (state.time < unit.spooked) return false;
    if (unit.hp < unit.maxHp * HURT) return !unit.shaken;
    const near = (team, reach) => state.units.filter((u) => u.alive && u.team === team && u.order !== 'held'
      && dist(u, unit) < reach).length;
    return near('green', 8) > 2 * near('tan', 6);
  }

  // Back toward friends further from the enemy, or else straight away from him,
  // to somewhere out of his sight or behind something. Cornered, he fights.
  function fallBack(state, unit, foe) {
    const d = dist(unit, foe) || 1;
    const [friend] = state.units.filter((u) => u.alive && u.team === unit.team && u !== unit && dist(u, foe) > d + 4)
      .sort((a, b) => dist(a, unit) - dist(b, unit));
    const to = friend || { x: unit.x + ((unit.x - foe.x) / d) * FALL_BACK, z: unit.z + ((unit.z - foe.z) / d) * FALL_BACK };
    const k = Math.min(1, FALL_BACK / (dist(unit, to) || 1));
    const centre = { x: unit.x + (to.x - unit.x) * k, z: unit.z + (to.z - unit.z) * k };
    const path = wayToSpot(state, unit, centre, 3, (p) => dist(p, foe) >= d + 3,
      (p) => dist(p, centre) + (!canSee(state, p, foe) || inCover(state, p, foe) ? 0 : 4));
    if (!path) {
      unit.spooked = state.time + 2;
      return false;
    }
    const hurt = unit.hp < unit.maxHp * HURT;
    Object.assign(unit, {
      order: 'retreat', path, pace: 1, ducking: false, shaken: unit.shaken || hurt,
      dug: unit.shaken || hurt ? Infinity : state.time + DUG_IN, spooked: state.time + DUG_IN + 8,
    });
    return true;
  }

  // Gets to where the spot he is to fire at is in range.
  function closeOn(state, unit) {
    const { range, min = 0 } = STATS[unit.kind];
    const d = dist(unit, unit.goal);
    if (d <= range - 0.5 && d >= min) unit.path = [];
    else if (!unit.path.length && unit.repath <= 0) {
      unit.repath = 1;
      if (d < min) backOff(state, unit, unit.goal);
      else moveTo(state, unit, unit.goal);
    }
  }

  // A tan man walks a beat about his post until he sees something, gets behind
  // cover to shoot, falls back when the fight goes against him, and looks about
  // for anyone he has lost before going home. A raider only presses on.
  function soldierOn(state, unit, target, dt) {
    unit.post = unit.post || { x: unit.x, z: unit.z };
    unit.coverWait -= dt;
    const seen = findTarget(state, unit, state.sight);
    if (seen) alert(state, unit, seen);
    // A raider sent to wreck something does that, unless the enemy is on him.
    if (unit.siege && !findTarget(state, unit, CLOSE)) {
      Object.assign(unit, { order: 'blast', goal: unit.siege, pace: 1, ducking: false });
      closeOn(state, unit);
      return;
    }
    if (unit.order === 'retreat') {
      if (unit.path.length && !findTarget(state, unit, CLOSE)) return;
      unit.order = 'guard';
      unit.path = [];
      unit.post = { x: unit.x, z: unit.z };
    }
    if (!unit.raider && (target || seen) && losing(state, unit) && fallBack(state, unit, target || seen)) return;
    // A mortar man stays by his post, and only gets away from anyone who is too
    // close to shell.
    if (unit.kind === 'mortar') {
      const close = findTarget(state, unit, STATS.mortar.min);
      unit.pace = 1;
      if (close) backOff(state, unit, close);
      else if (target) unit.path = [];
      return;
    }
    const dugIn = unit.dug > state.time;
    if (seen) {
      unit.goal = { x: seen.x, z: seen.z };
      if (!dugIn) unit.order = 'hunt';
    }
    unit.pace = unit.order === 'guard' ? 0.45 : unit.order === 'search' ? 0.7 : 1;
    // He keeps going until he is behind it, unless the enemy is on him.
    if (unit.ducking && unit.path.length && !(target && dist(unit, target) < CLOSE)) return;
    unit.ducking = false;
    // Dug in, he shifts about for cover but goes no nearer.
    const foe = dugIn ? target : target || seen;
    if (foe && unit.coverWait <= 0 && dist(unit, foe) >= CLOSE && !(inCover(state, unit, foe) && canHit(state, unit, foe))) {
      unit.coverWait = 1.5;
      const path = findCover(state, unit, foe);
      if (path) {
        Object.assign(unit, { path, pace: 1, ducking: true });
        return;
      }
    }
    if (target) unit.path = [];
    else if (unit.order === 'hunt') {
      if (unit.repath > 0) return;
      unit.repath = 1;
      moveTo(state, unit, unit.goal);
      if (dist(unit, unit.goal) < 1.5 || !unit.path.length) {
        unit.order = unit.raider ? 'guard' : 'search';
        unit.looks = 3;
      }
    } else if (!unit.path.length && !dugIn && !unit.raider) {
      unit.rest -= dt;
      if (unit.rest > 0) return;
      if (unit.order === 'search' && unit.looks > 0) {
        unit.looks--;
        unit.rest = 0.5 + state.random();
        unit.path = wander(state, unit, unit.goal, 5);
      } else if (unit.order === 'search') {
        unit.order = 'guard';
        moveTo(state, unit, unit.post);
      } else {
        unit.rest = 3 + state.random() * 5;
        unit.path = wander(state, unit, unit.post, BEAT);
      }
    }
  }

  // Riflemen, and the leader, get down to fight or to hold a spot, and stay as
  // they are until they move off or have no more reason to.
  function getDown(state, unit, target, dt) {
    if (!STATS[unit.kind].lies) return;
    const holding = target || unit.order === 'defend' || unit.dug > state.time || unit.pinned;
    if (!holding || unit.moving || (unit.path.length && !unit.pinned) || wet(state, unit.x, unit.z)) {
      unit.still = 0;
      unit.posture = null;
      return;
    }
    unit.still += dt;
    if (unit.posture || unit.still < GET_DOWN) return;
    const ahead = target || { x: unit.x + Math.sin(unit.facing), z: unit.z + Math.cos(unit.facing) };
    unit.posture = inCover(state, unit, ahead) ? 'kneel' : 'prone';
  }

  // The enemy the leader is standing to fight, if any.
  function leaderFoe(state) {
    const leader = leaderOf(state);
    if (!leader || !leader.alive || leader.bearing) return null;
    const ride = leader.aboard && root.Vehicles.rideOf(state, leader);
    if (ride ? ride.path.length : leader.path.length && !ducking(leader)) return null;
    // From a jeep it is still his own rifle that does the shooting.
    const gun = ride && ride.kind !== 'jeep' ? ride : leader;
    return findTarget(state, gun, STATS[gun.kind].range);
  }

  // A man's place in the loose ranks behind the leader, facing the way he last
  // marched, or the place a mission names.
  function placeOf(state, leader, slot) {
    const [back, side] = state.ranks?.[slot] || rank(slot), way = state.heading;
    return nearestWalkable(state,
      leader.x - Math.sin(way) * back + Math.cos(way) * side,
      leader.z - Math.cos(way) * back - Math.sin(way) * side,
      !wet(state, leader.x, leader.z));
  }

  function atPlace(state, unit, goal) {
    const off = dist(unit, goal);
    // A mission's places are kept closely, but a man whose place another stands
    // on makes do beside it, or the two of them shuffle for ever.
    return !state.ranks ? off <= 1.2 : off <= 0.5 || (off <= 1.7 && state.units.some((u) => u !== unit && u.alive
      && u.team === unit.team && !u.moving && !u.path.length && dist(u, goal) < 1.15));
  }

  // Whether a man of a mission's formation, caught behind a leader who has
  // stopped, is still going on to a place level with him or nearer the enemy
  // before he stops to fight.
  function passing(state, unit, slot, foe) {
    const leader = leaderOf(state);
    const goal = state.ranks && leader && !leader.moving && !leader.aboard && placeOf(state, leader, slot);
    if (!goal || atPlace(state, unit, goal)) {
      if (unit.passing) unit.path = [];
      unit.passing = false;
    } else if (!unit.passing) {
      const behind = dist(leader, foe) + 0.5;
      unit.passing = dist(goal, foe) < behind && dist(unit, foe) > behind;
    }
    return unit.passing;
  }

  function formUp(state, unit, leader, slot) {
    if (unit.closing) Object.assign(unit, { closing: false, path: [], repath: 0 });
    if (unit.repath > 0) return;
    unit.repath = 0.35;
    const goal = placeOf(state, leader, slot);
    if (!goal) return;
    if (atPlace(state, unit, goal)) {
      if (state.ranks) unit.path = [];
    } else if (!(unit.path.length && dist(unit.path[unit.path.length - 1], goal) < 0.4)) {
      // A way already leading to his place is kept: found again, it starts back at
      // the middle of his tile and can turn him round each time.
      moveTo(state, unit, goal);
    }
  }

  function think(state, unit, slot, dt) {
    // A captive takes no part until he is freed.
    if (unit.order === 'held' || unit.aboard) return; // a rider is worked by his vehicle
    unit.cooldown -= dt;
    if (unit.stress) unit.stress = Math.max(0, unit.stress - CALM * dt);
    if (unit.pinned && unit.stress <= EASE) unit.pinned = false;
    unit.repath -= dt;
    if (unit.order === 'board') {
      root.Vehicles.approach(state, unit, moveTo);
      walk(state, unit, dt);
      getDown(state, unit, null, dt);
      return;
    }
    // Mid-throw he stands still until the grenade is away.
    if (unit.windup > 0) {
      unit.windup -= dt;
      unit.moving = false;
      if (unit.windup <= 0) release(state, unit);
      return;
    }
    const { range, min = 0 } = STATS[unit.kind];
    const chosen = unit.focus && (state.units.find((u) => u.id === unit.focus) || state.vehicles.find((v) => v.id === unit.focus));
    if (unit.focus && !(chosen && chosen.alive)) unit.focus = null; // gone, or knocked over
    const needsSpotter = unit.team === 'tan' && unit.kind === 'mortar';
    // With a flag held up in both hands, he can shoot nobody.
    if (unit.bearing) unit.focus = null;
    const target = unit.bearing ? null : chosen && canHit(state, unit, chosen) ? chosen
      : findTarget(state, unit, range, lobs(unit), min, needsSpotter && ((other) => spotted(state, other)));
    // An enemy too close for a mortar: nothing is gained by walking any nearer.
    const crowded = min > 0 && !!findTarget(state, unit, min, true);

    if (unit.team === 'tan') {
      soldierOn(state, unit, target, dt);
    } else if (unit.order === 'follow' && unit.kind !== 'leader') {
      // Until the leader first moves, everyone stays where he was put.
      const marching = state.marched || unit.recalled;
      // While the leader stands and fights, or after a friend is hit, a man with
      // nobody to shoot closes up on that enemy until he has, and afterwards takes
      // his rank again.
      const foe = marching && !unit.bearing && (aidFoe(state, unit) || leaderFoe(state));
      // A man who can hit the enemy he was set on stops to do it, and stays a
      // moment if nudged out of sight, or he would shuffle in and out of it.
      if (foe && ducking(unit)) { /* finishing his dash to cover */ } else if (foe && passing(state, unit, slot, foe)) {
        formUp(state, unit, leaderOf(state), slot);
      } else if (target && (foe || (unit.focus && target === chosen))) {
        const arriving = unit.path.length > 0;
        unit.path = [];
        unit.settled = state.time + SETTLE;
        if (arriving && foe) takeCover(state, unit, target);
      } else if (foe && !(foe.vehicle && !root.Vehicles.hurts(unit.kind, foe.kind))) {
        if (crowded) unit.path = [];
        else if (unit.repath <= 0 && !(state.time < unit.settled)) {
          unit.repath = 0.5;
          unit.closing = true;
          // A way already leading to him is kept: found again, it starts back at
          // the middle of this tile and can turn the man round.
          const end = unit.path[unit.path.length - 1];
          if (!end || dist(end, foe) > 1) moveTo(state, unit, foe);
        }
      } else if (marching && leaderOf(state)) formUp(state, unit, leaderOf(state), slot);
    } else if (unit.order === 'build') {
      lay(state, unit, dt);
    } else if (unit.order === 'move') {
      // Sent somewhere on his own: get there, then hold. Advancing, he stops to
      // fight on the way, behind something if he can.
      if (ducking(unit)) { /* on his way behind it */ } else if (!unit.path.length && dist(unit, unit.goal) <= 1.2) unit.order = 'defend';
      else if (unit.advance && target) {
        unit.path = [];
        if (!unit.halted) {
          state.events.push({ type: 'contact', id: unit.id });
          takeCover(state, unit, target);
        }
        unit.halted = true;
      } else {
        unit.halted = false;
        if (!unit.path.length && unit.repath <= 0) {
          unit.repath = 1;
          moveTo(state, unit, unit.goal);
        }
      }
    } else if (unit.order === 'assault') {
      // Stops just inside range, so a small jostle does not put him out of it.
      // A mortar man too close to his target backs off until he is just outside
      // his minimum.
      const d = chosen ? dist(unit, chosen) : 0;
      if (!unit.focus || (target === chosen && d <= range - 0.3 && d >= (min && min + 0.3) && !(min && wet(state, unit.x, unit.z)))) {
        const arriving = unit.path.length > 0;
        unit.order = 'defend';
        unit.path = [];
        if (arriving && unit.focus) takeCover(state, unit, chosen);
      } else if (unit.repath <= 0) {
        unit.repath = 0.5;
        if (d < (min && min + 0.3)) backOff(state, unit, chosen);
        else moveTo(state, unit, chosen);
      }
    } else if (unit.order === 'blast') {
      closeOn(state, unit); // and then fire once
    } else if (unit.order === 'attack') {
      if (ducking(unit)) { /* on his way behind something */ } else if (target || crowded) {
        const arriving = unit.path.length > 0;
        unit.path = [];
        if (arriving && target) takeCover(state, unit, target);
      } else if (!unit.path.length && unit.repath <= 0 && dist(unit, unit.goal) > 0.8) {
        unit.repath = 1;
        moveTo(state, unit, unit.goal);
      }
    }

    const mortar = unit.kind === 'mortar';
    const wading = mortar && wet(state, unit.x, unit.z);
    const task = unit.order === 'blast' ? unit.goal : target;
    // A mortar cannot be stood in a stream: with work to do he steps ashore first.
    if (wading && task && !unit.path.length) unit.path = [nearestWalkable(state, unit.x, unit.z, true)];

    // And he has to pick it up again before he can walk off with it.
    if (heldDown(state, unit)) {
      unit.moving = false;
    } else if (mortar && unit.set > 0 && unit.path.length) {
      unit.set = Math.max(0, unit.set - (dt * SETUP) / PACK);
      unit.moving = false;
    } else walk(state, unit, dt);
    getDown(state, unit, target, dt);

    // It is planted once he stops with something to do, and stays planted until he
    // moves off.
    if (mortar) {
      if (unit.moving) unit.set = 0;
      else if (!unit.path.length && !wading && (task || unit.order === 'defend' || unit.set > 0)) {
        if (task && unit.set < SETUP) unit.facing = Math.atan2(task.x - unit.x, task.z - unit.z);
        else if (task && unit.cooldown <= 0 && !unit.swung) {
          const to = Math.atan2(task.x - unit.x, task.z - unit.z);
          // Once shifted he fires, or two enemies could keep him turning for ever.
          if (Math.abs(Math.atan2(Math.sin(to - unit.facing), Math.cos(to - unit.facing))) > SWING) {
            unit.facing = to;
            unit.set = SETUP - PACK;
            unit.swung = true;
          }
        }
        unit.set = Math.min(SETUP, unit.set + dt);
      }
    }
    // Heavy weapons cannot be used on the move.
    const heavy = !!STATS[unit.kind].heavy;
    const ready = !unit.moving && (!mortar || unit.set >= SETUP);
    if (unit.order === 'blast') {
      const d = dist(unit, unit.goal);
      if (unit.cooldown <= 0 && ready && !unit.path.length && d <= range && d >= min) {
        unit.cooldown = STATS[unit.kind].delay;
        unit.order = 'defend';
        (lobs(unit) ? lob : launch)(state, unit, unit.goal.x, unit.goal.z);
      }
    } else if (target && unit.cooldown <= 0 && !(heavy && !ready) && unit.order !== 'retreat') {
      fire(state, unit, target);
    }
  }

  function separate(state) {
    const live = state.units.filter((u) => u.alive && u.order !== 'held' && !u.aboard);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j], d = dist(a, b);
        if (!a.stirred && !b.stirred) continue; // men not yet moved stay where they were put
        // Men standing still give each other room; men on the move squeeze past.
        const room = a.moving || b.moving ? 0.65 : 1.15;
        if (d >= room) continue;
        const nx = d > 0.001 ? (b.x - a.x) / d : 1, nz = d > 0.001 ? (b.z - a.z) / d : 0;
        const push = Math.min(0.04, (room - d) / 2);
        const nudge = (u, x, z) => {
          // Nobody is jostled off the bank into the water.
          if (walkable(state, u.x + x, u.z + z) && (!wet(state, u.x + x, u.z + z) || wet(state, u.x, u.z))) {
            u.x += x;
            u.z += z;
          }
        };
        // Your own man standing still is not shoved off his spot. Another one
        // standing backs off, and one on the move steps round him.
        if (a.team === 'green' && b.team === 'green' && a.moving !== b.moving) {
          const [still, goer] = a.moving ? [b, a] : [a, b];
          const fx = Math.sin(goer.facing), fz = Math.cos(goer.facing);
          let x = goer === b ? nx : -nx, z = goer === b ? nz : -nz;
          // Only sideways, or he would be pushed straight back and stick there.
          const ahead = x * fx + z * fz;
          x -= fx * ahead;
          z -= fz * ahead;
          const side = Math.hypot(x, z);
          if (side < 0.05) nudge(goer, fz * push * 2, -fx * push * 2);
          else nudge(goer, (x / side) * push * 2, (z / side) * push * 2);
          continue;
        }
        // Nor is a leader who has stopped shoved along by his own men: they give
        // way to him.
        const chief = a.team === 'green' && b.team === 'green' && (a.kind === 'leader' ? a : b.kind === 'leader' ? b : null);
        if (chief && !chief.moving) {
          const [man, away] = chief === a ? [b, 2] : [a, -2];
          nudge(man, nx * push * away, nz * push * away);
          continue;
        }
        nudge(a, -nx * push, -nz * push);
        nudge(b, nx * push, nz * push);
      }
    }
  }

  // Green soldiers pick up any loose logs they walk over.
  function collect(state) {
    if (!state.logs.length) return;
    const men = state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held' && !u.aboard);
    const left = state.logs.filter((log) => !men.some((u) => dist(u, log) < 0.75));
    const n = state.logs.length - left.length;
    if (!n) return;
    state.logs = left;
    state.logStock += n;
    state.events.push({ type: 'collect', n });
  }

  // Once provoked, or when they have waited long enough, the tan soldiers come
  // for the patrol: all but its mortar, raiders (who have their own aims) and
  // those falling back.
  function counterAttack(state) {
    if (!state.initiative || state.time < state.nextPush) return;
    if (state.provoked === null && state.units.some((u) => u.team === 'tan' && u.hp < u.maxHp)) state.provoked = state.time;
    if (state.time < PATIENCE && (state.provoked === null || state.time < state.provoked + STIR)) return;
    state.nextPush = state.time + PRESS_EVERY;
    const patrol = state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held');
    if (!patrol.length) return;
    let marched = 0;
    for (const u of state.units) {
      if (!u.alive || u.team !== 'tan' || u.raider || u.kind === 'mortar') continue;
      // He has had enough for now; one who fell back comes again once he has got over it.
      if (u.order === 'retreat' || (u.dug > state.time && u.spooked > state.time)) continue;
      const near = patrol.reduce((best, p) => (dist(u, p) < dist(u, best) ? p : best));
      Object.assign(u, { order: 'hunt', goal: { x: near.x, z: near.z } });
      marched++;
    }
    if (marched && !state.pushed) {
      state.pushed = true;
      state.events.push({ type: 'push' });
    }
  }

  function step(state, dt) {
    if (state.flying.length) fly(state, dt); // they go on falling once the battle is decided
    if (state.over) return;
    state.time += dt;
    counterAttack(state);
    let slot = 0;
    for (const u of state.units) {
      if (u.alive) think(state, u, u.team === 'green' && u.kind !== 'leader' && !u.aboard ? slot++ : 0, dt);
    }
    if (state.vehicles.length) root.Vehicles.step(state, dt);
    const chief = leaderOf(state);
    if (chief && chief.moving) {
      state.heading = chief.facing;
      state.marched = true;
    }
    separate(state);
    collect(state);
    for (const r of state.rockets) {
      r.t += dt;
      r.x = r.from.x + (r.tx - r.from.x) * Math.min(1, r.t / r.total);
      r.z = r.from.z + (r.tz - r.from.z) * Math.min(1, r.t / r.total);
      // A falling mortar round is heard before it lands.
      if (r.kind === 'mortar' && !r.heard && r.total - r.t <= 0.8) {
        r.heard = true;
        state.events.push({ type: 'incoming', x: r.tx, z: r.tz });
      }
      if (r.t >= r.total) explode(state, r);
    }
    state.rockets = state.rockets.filter((r) => r.t < r.total);
    const leader = leaderOf(state);
    if (!leader || !leader.alive) state.over = 'lose';
    else if (state.mission) root.Missions.step(state, dt);
    else if (state.hadEnemies && !state.units.some((u) => u.alive && u.team === 'tan')) clearedOut(state);
  }

  // Every tan soldier is down. Their vehicles must be knocked out too, and the
  // battle is lost once nothing of ours could do that.
  function clearedOut(state) {
    const left = state.vehicles.filter((v) => v.alive && v.team === 'tan');
    if (!left.length) {
      state.over = 'win';
      return;
    }
    if (state.rockets.length) return; // one may yet find its mark
    const men = state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held');
    const rides = men.length ? state.vehicles.filter((v) => v.alive && v.team !== 'tan') : [];
    const arms = [...men, ...rides].map((a) => a.kind);
    const unbeaten = left.find((v) => !arms.some((kind) => root.Vehicles.hurts(kind, v.kind)));
    if (!unbeaten) return;
    state.over = 'lose';
    state.verdict = `Their ${STATS[unbeaten.kind].name.toLowerCase()} still stands, and nothing you have left can stop it.`;
  }

  Object.assign(SETTINGS.field, { terrain: fieldTerrain, furnish: openField });

  root.Sim = {
    W, H, GRASS, DIRT, WATER, BRIDGE, SAND, PATIO, FOOTPRINT, WEDGE, seeded, place, remove, idx, walkable, findPath, canSee, inCover, createState, serialize,
    generate, addUnit, leaderOf, moveLeader, canHit, engage, command, shootAt, step,
    BRIDGE_COST, dropLog, shatter, bridgeSite, canBridge, layBridge, STATS, SETUP, DROP,
    findTarget, damage, fire, launch, release, lobs, alert, aidFoe, nearestWalkable, within, keepHeadDown, shotAt,
  };
})(typeof window !== 'undefined' ? window : globalThis);
