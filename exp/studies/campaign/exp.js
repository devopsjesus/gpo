// Study only: the /exp/ copy of the game (tools/publish.py --exp) loads this
// before main.js, to play campaign mission 1 as it stands: fog of war, the tan
// army, the rescue from the watering can and the ambush from the dog house. The
// game's own code is as it is; this changes what it is handed, and gives orders
// as a player would.
(function () {
  window.Mission1.install();
  const level = window.Mission1.level();
  const { Sim, Fog } = window;
  Sim.generate = () => structuredClone(level);
  // The study's things are dressing on the yard, which a painted map goes without.
  const create = Sim.createState;
  Sim.createState = (...args) => Object.assign(create(...args), { painted: false });
  // What carries the fork, and whoever is climbing it, is put in place after
  // every step, and the winners cheer.
  const stepBattle = Sim.step;
  Sim.step = (state, dt) => {
    if (reading) return; // the notebook is open
    stepBattle(state, dt);
    if (state.over === 'win') cheer(state, dt);
    else if (bearers.length) bear(state, dt);
    if (climbers.length && !state.over) climb(state, dt);
  };
  window.Missions.setup = () => {};
  // The fallen are dimmed far more than the game does, or a man lying dead reads
  // as one lying down to shoot.
  const casualties = window.Casualties.create;
  window.Casualties.create = (world) => casualties({ ...world, dim: world.darken });
  window.Missions.LIST[0].title = 'Get my kite back!';
  // The minimap shades whatever is in the way as a house, which for things this
  // big would be great bright blocks.
  const css = window.View.css;
  window.View.css = (hex) => css(hex === 0xa05830 ? 0x56503c : hex);
  try {
    localStorage.setItem('go-play-outside-exp-intro-2-started', '1');
  } catch (e) { /* storage may be blocked: the intro then shows */ }

  const { CAN, FORK, TAN, AMBUSH, DOOR } = window.Mission1;
  const fork = { x: FORK.x + 5.5, z: FORK.z + 1 }, can = CAN;
  const byFork = { x: fork.x, z: fork.z + 2.5 }, byCan = { x: CAN.x + 9.5, z: CAN.z + 3 };
  const near = (a, b, far) => Math.hypot(a.x - b.x, a.z - b.z) < far;
  const green = (state) => state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held');

  // What has happened: 'stuck', 'fetching' the fork, 'carrying' it, or 'out'.
  let battle = null, step = 'stuck', heard = false, trapped = [];
  let pests = [], ambushed = false, canCover = null, reading = false;
  // The squad's wedge: each man's place as [behind, to the side] of the leader.
  // Most go ahead of him, so that he is not the first the tan see.
  const WEDGE = [[-1.2, -0.8], [-1.2, 0.8], [-0.2, -1.6], [-0.2, 1.6], [-2.2, 0], [0.9, -0.9], [0.9, 0.9]];
  // While some carry the fork, the rest keep clear of it on either side.
  const GUARDS = [[0.5, -2.2], [0.5, 2.2], [2.5, -2.2], [2.5, 2.2], [4.5, -2.2], [4.5, 2.2], [6, 0]];

  // ---------- the fork ----------
  // The leader and up to two more walk in single file with it on their helmets,
  // arms up, so that they cannot shoot. It goes where the leader goes.
  const GAP = 2, BEHIND = 6.2, AHEAD = 3.6, RESTS = 1.95; // tiles: between them, the fork either side of the leader, its height
  const HEADINGS = 32, PPT = 32, SIN = Math.sin(0.9);
  // Lying in the yard and carried, its tines stick up. Leaned on the can, their
  // heel sits on the rim and they reach down inside, for the men to climb. Each
  // from the end of the grip to the heel, about a spot on the ground.
  const LONG = BEHIND + AHEAD;
  // Askew, so that the three tines show apart, and pointing toward the can, the
  // way it will be carried and leaned, so that it never turns end over end.
  const ASKEW = [Math.cos(0.6) * (LONG / 2), Math.sin(0.6) * (LONG / 2)];
  const LIE = { at: fork, a: [ASKEW[0], 0.36, -ASKEW[1]], b: [-ASKEW[0], 0.36, ASKEW[1]], way: [0, 1, 0] };
  // Whether a spot on the ground is on the lying fork.
  const onFork = (spot) => {
    const dx = spot.x - fork.x, dz = spot.z - fork.z;
    const along = Math.max(-1, Math.min(1, (dx * ASKEW[0] - dz * ASKEW[1]) / (LONG / 2) ** 2));
    return Math.hypot(dx - along * ASKEW[0], dz + along * ASKEW[1]) < 2;
  };
  const LEAN = (() => {
    const RIM = 7.85, side = -0.17, rise = RIM - 0.36, run = Math.sqrt(LONG * LONG - rise * rise);
    const out = [Math.cos(side), Math.sin(side)], at = { x: CAN.x + 5, z: CAN.z + 1 };
    const spot = (far, y) => [CAN.x + out[0] * far - at.x, y, CAN.z + out[1] * far - at.z];
    // Square to the handle: in over the rim, and down.
    return { at, a: spot(3 + run, 0.36), b: spot(3, RIM), way: [(-out[0] * rise) / LONG, -run / LONG, (-out[1] * rise) / LONG] };
  })();
  let bearers = [], heading = 0, was = null, baker = null;
  const art = new Map();

  // The fork from `a` to `b` as a sprite, made the first time it is asked for.
  function forkSprite(key, a, b, way) {
    if (!art.has(key)) {
      baker = baker || window.View.createBaker();
      const mesh = new THREE.Mesh(window.Models.kit.merge(window.Study.fork(a, b, way)), window.Models.kit.solid);
      mesh.castShadow = mesh.receiveShadow = true;
      art.set(key, baker.sprite(mesh, 400, 420, 200, 300, 0));
    }
    return art.get(key);
  }

  function takeUp(state) {
    const leader = Sim.leaderOf(state);
    heading = Math.atan2(LIE.b[0] - LIE.a[0], LIE.b[2] - LIE.a[2]);
    was = { x: leader.x, z: leader.z };
    Object.assign(leader, { order: 'defend', path: [] });
    bearers = [leader];
    state.ranks = GUARDS;
  }

  function setDown(state) {
    for (const u of bearers) u.hoist = false;
    bearers = [];
    state.ranks = WEDGE;
  }

  // After each step of the battle, puts the bearers where the fork is.
  function bear(state, dt) {
    const leader = Sim.leaderOf(state);
    if (!leader) return;
    bearers = bearers.filter((u) => u.alive);
    const spare = green(state).filter((u) => !bearers.includes(u))
      .sort((a, b) => Math.hypot(a.x - leader.x, a.z - leader.z) - Math.hypot(b.x - leader.x, b.z - leader.z));
    while (bearers.length < 3 && spare.length) bearers.push(spare.shift());
    // It swings round after the way the leader is walking.
    const dx = leader.x - was.x, dz = leader.z - was.z;
    was = { x: leader.x, z: leader.z };
    if (Math.hypot(dx, dz) > 0.02) {
      const to = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(to - heading), Math.cos(to - heading));
      heading += Math.max(-4 * dt, Math.min(4 * dt, turn));
    }
    leader.advance = false; // with his arms up there is nothing to stop for
    bearers.forEach((u, k) => {
      if (k) {
        Object.assign(u, {
          x: leader.x - Math.sin(heading) * GAP * k, z: leader.z - Math.cos(heading) * GAP * k,
          moving: leader.moving, path: [], order: 'follow', stirred: true,
        });
      }
      Object.assign(u, { hoist: true, facing: heading, posture: null, ducking: false, still: 0, cooldown: Math.max(u.cooldown, 0.5) });
    });
  }

  // ---------- setting it up ----------
  // From over their heads onto the rim, in a few frames: the tines go up first
  // and the grip comes down after.
  const RAISE = 0.9, FRAMES = 6; // seconds
  let raise = null;

  function startRaise(state) {
    const leader = Sim.leaderOf(state);
    Object.assign(leader, { order: 'defend', path: [] });
    const along = (d) => [leader.x + Math.sin(heading) * d, RESTS, leader.z + Math.cos(heading) * d];
    raise = { since: state.time, a: along(-BEHIND), b: along(AHEAD), key: `raise${state.time}` };
  }

  function raising(state) {
    const n = Math.min(FRAMES, 1 + Math.floor(((state.time - raise.since) / RAISE) * FRAMES)), t = n / FRAMES;
    const to = (p) => [p[0] + LEAN.at.x, p[1], p[2] + LEAN.at.z];
    const mix = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
    const a = mix(raise.a, to(LEAN.a), t * t), b = mix(raise.b, to(LEAN.b), Math.sqrt(t));
    const way = mix([0, 1, 0], LEAN.way, t), at = { x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2 };
    const about = (p) => [p[0] - at.x, p[1], p[2] - at.z];
    return { sprite: forkSprite(`${raise.key}/${n}`, about(a), about(b), way), at };
  }

  // The fork and its shadow, handed to the game to draw among the men. Lying, it
  // is under them all; carried, just behind those carrying it, so that their
  // raised hands close over it and it hides none of them.
  function forkPictures() {
    let sprite, at, behind;
    if (step === 'stuck' || step === 'fetching') {
      sprite = forkSprite('lie', LIE.a, LIE.b, LIE.way);
      at = LIE.at;
      behind = 0;
    } else if (step === 'carrying' && bearers.length) {
      const k = ((Math.round((heading / (Math.PI * 2)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
      const turn = (k / HEADINGS) * Math.PI * 2, along = (d) => [Math.sin(turn) * d, RESTS, Math.cos(turn) * d];
      sprite = forkSprite(k, along(-BEHIND), along(AHEAD), [0, 1, 0]);
      at = bearers[0];
      behind = Math.min(...bearers.map((u) => Math.round(u.z * PPT * SIN))) - 1;
    } else if (step === 'raising') {
      ({ sprite, at } = raising(window.game.state));
      behind = Math.round((CAN.z + 3) * PPT * SIN); // over the can
    } else if (step === 'out') {
      sprite = forkSprite('lean', LEAN.a, LEAN.b, LEAN.way);
      at = LEAN.at;
    } else return [];
    const x = Math.round(at.x * PPT), y = Math.round(at.z * PPT * SIN), order = behind ?? y;
    const picture = (image, order) => ({ x, y: order, layers: [[image, 0, y - order]] });
    const shadow = { x, y, shadow: sprite.shadow, layers: [] };
    if (step !== 'out') return [shadow, picture(sprite.body, order)];
    // Leaned, the grip end lies out on the ground east of the can: that part is
    // sorted with the men where it lies, or it hides whoever stands at its end.
    const clear = Math.round((CAN.x + 4) * PPT) - x;
    footEnd = footEnd || [columns(sprite.body, -Infinity, clear), columns(sprite.body, clear, Infinity)];
    const ground = Math.round((at.z + LEAN.a[2] - 0.2) * PPT * SIN);
    return [shadow, picture(footEnd[0], order), picture(footEnd[1], ground)];
  }

  let footEnd = null;
  // The columns of a picture from `from` up to `to`, counted from its anchor.
  function columns({ pix, w, h, x, y }, from, to) {
    const left = Math.max(0, from - x), wide = Math.min(w, to - x) - left, part = new Uint8Array(wide * h);
    for (let row = 0; row < h; row++) part.set(pix.subarray(row * w + left, row * w + left + wide), row * wide);
    return { pix: part, w: wide, h, x: x + left, y };
  }

  // ---------- the boy's notebook ----------
  // The mission as he wrote it down, and how it came out, over the battle, which
  // waits until it is shut.
  const NOTE = {
    title: 'Day 1: Get my kite back!',
    body: ['My *DUMB* brother broke my kite!!', 'His tan guys took it. GET IT BACK.', 'NOTE: Look for missing men. I *KNOW* I left more somewhere by the fence!'],
    aside: '*his* *fault!*',
    doodle: 'kite',
  };
  const DONE = {
    title: 'Day 1: I got it back!',
    body: ['*GOT* *MY* *KITE!!* Well, most of it.', 'His tan guys ran off into the flower bed.', 'Tomorrow we go after them. *ALL* of us!'],
    aside: '*ha* *ha!*',
  };
  // Only mission 1 can be played yet.
  const NEXT = {
    title: 'Day 2: The flower bed',
    body: ['Mom says stay *OUT* of her flower bed.', 'His tan guys are in there!', '*COMING* *SOON!*'],
    aside: '*shhh!*',
  };
  const again = () => document.getElementById('again').click();
  // `buttons` are [label, what it does once the page is shut].
  function notebook(entry = NOTE, buttons = [['Let\u2019s go!']]) {
    let page = document.getElementById('notebook');
    if (!page) {
      page = document.createElement('div');
      page.id = 'notebook';
      page.append(document.createElement('canvas'), document.createElement('div'));
      document.body.append(page);
    }
    // The briefing takes the whole screen; the end of the day is a page laid
    // over the middle of the battlefield.
    const small = entry !== NOTE;
    page.style.cssText = 'position:fixed;z-index:100;background:#141a0e;display:flex;flex-direction:column;'
      + 'align-items:center;justify-content:center;gap:8px;'
      + (small ? 'box-sizing:border-box;width:max-content;padding:8px;border:3px solid #56603a;transform:translate(-50%,-50%)' : 'inset:0');
    if (small) {
      const field = document.getElementById('game').getBoundingClientRect();
      page.style.left = `${Math.round(field.left + field.width / 2)}px`;
      page.style.top = `${Math.round(field.top + field.height / 2)}px`;
    }
    const shut = (then) => {
      page.style.display = 'none';
      reading = false;
      then?.();
    };
    // The briefing shuts at a touch anywhere; the end of the day wants a choice.
    page.onclick = entry === NOTE ? () => shut() : null;
    page.lastChild.replaceChildren(...buttons.map(([label, then]) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.style.cssText = 'min-width:150px;min-height:40px;margin:0 4px';
      button.onclick = () => shut(then);
      return button;
    }));
    page.style.display = 'flex';
    reading = true;
    window.Scrawl.page(page.firstChild, small ? Math.min(300, window.innerWidth - 40) : Math.min(640, window.innerWidth - 16),
      small ? Math.min(250, window.innerHeight - 80) : Math.min(560, window.innerHeight - 64), 4, entry);
  }

  // ---------- climbing out ----------
  // Up a tine from the muck, over the bend on the rim and down the handle, one
  // man after another. Points are [x, height, z]; a man that high is drawn where
  // a man on the ground further north would be.
  const COT = Math.cos(0.9) / Math.sin(0.9), CLIMB = 4.5; // tiles a second
  const ON = 0.35; // above the middle of what he walks on
  let climbers = [];

  function wayOut(unit) {
    const on = (p) => [p[0] + LEAN.at.x, p[1] + ON, p[2] + LEAN.at.z];
    const heel = on(LEAN.b), foot = on(LEAN.a), muck = window.Study.MUCK;
    const tip = heel.map((v, k) => v + LEAN.way[k] * window.Study.TINE);
    return [[unit.x, muck, unit.z + muck * COT], tip, heel, foot, [foot[0] + 1.2, 0, foot[2] + 0.4]];
  }

  function climb(state, dt) {
    for (const c of climbers) {
      if (state.time < c.start) continue;
      c.done += CLIMB * dt;
      let left = c.done, k = 1;
      const length = (n) => Math.hypot(...c.path[n].map((v, i) => v - c.path[n - 1][i]));
      while (k < c.path.length && left > length(k)) left -= length(k++);
      if (k === c.path.length) {
        c.landed = true;
        Object.assign(c.unit, { order: 'follow', path: [], moving: false, depth: undefined });
        Sim.command(state, 'follow', null, [c.unit.id]);
        if (climbers.every((other) => other.landed)) tell('out', ' Three riflemen join you.');
        continue;
      }
      const a = c.path[k - 1], b = c.path[k], [x, y, z] = a.map((v, i) => v + ((b[i] - v) * left) / length(k));
      // Drawn over the can and the fork until he is down.
      Object.assign(c.unit, {
        x, z: z - y * COT, moving: true, facing: Math.atan2(b[0] - a[0], b[2] - a[2]),
        depth: Math.round((CAN.z + 3) * PPT * SIN),
      });
    }
    climbers = climbers.filter((c) => !c.landed);
  }

  // ---------- the den ----------
  // Won by the leader reaching the dog house's doorway once its guards are down.
  const onDen = (spot) => Math.abs(spot.x - DOOR.x) < 10 && spot.z > 6 && spot.z < DOOR.z + 2.5;
  const threshold = { x: DOOR.x, z: DOOR.z - 1.2 };
  let guards = [], cleared = false, won = 0, read = false;
  const guarded = () => !ambushed || guards.some((u) => u.alive);
  function goal(state) {
    const leader = Sim.leaderOf(state);
    if (guarded()) return;
    if (!cleared) {
      cleared = true;
      tell('kite', ' Walk your leader into the ring at the door.');
    }
    if (near(leader, DOOR, 3)) Object.assign(state, { over: 'win', verdict: 'You got your kite back!' });
  }

  // ---------- winning ----------
  // The leader steps into the doorway, and our men throw up their arms, in
  // turns, facing us; nobody else moves. The cheer runs on past the bugle, then
  // the arms come down.
  const AFTER = 3000, PAUSE = 700; // ms: cheering after the bugle, then quiet
  let cheering = Infinity; // ms from the win
  function cheer(state, dt) {
    state.time += dt;
    const waving = !won || performance.now() - won < cheering;
    let k = 0;
    for (const u of state.units) {
      if (!u.alive) continue;
      Object.assign(u, { moving: false, path: [] });
      if (u.kind === 'leader') {
        const dx = threshold.x - u.x, dz = threshold.z - u.z, far = Math.hypot(dx, dz);
        if (far > 0.1) {
          const step = Math.min(far, 3 * dt);
          Object.assign(u, { x: u.x + (dx / far) * step, z: u.z + (dz / far) * step, moving: true, facing: Math.atan2(dx, dz), hoist: false });
          continue;
        }
      }
      if (u.team === 'green' && u.order !== 'held') {
        Object.assign(u, { hoist: waving && Math.floor(state.time * 2.5 + k++ * 0.7) % 2 === 0, facing: 0, posture: null, depth: undefined });
      }
    }
  }

  // A bugle call of our own on the bugle's own notes, as a 22 kHz sample.
  function bugle(RATE) {
    const G = 392, C = 523.25, E = 659.25, HIGH = 784, SHORT = 0.11;
    const notes = [[G, SHORT], [G, SHORT], [C, 0.3], [G, SHORT], [C, SHORT], [E, 0.3], [C, SHORT], [E, SHORT], [HIGH, 0.95]];
    const GAP = 0.028; // tongued apart
    const data = new Float32Array(Math.ceil(notes.reduce((n, [, long]) => n + long + GAP, 0) * RATE));
    let from = 0, noise = 1, peak = 0;
    for (const [pitch, long] of notes) {
      // A brass bell rings loudest near 1.3 kHz, whatever the note.
      const partials = [];
      for (let h = 1; h * pitch < 6000; h++) {
        partials.push([h, (0.18 + 1 / (1 + ((h * pitch - 1300) / 800) ** 2)) / Math.sqrt(h), 0.006 + h * 0.0035]);
      }
      const n = Math.floor(long * RATE), held = long > 0.5;
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / RATE, waver = held && t > 0.25 ? 0.007 * Math.sin(2 * Math.PI * 5.5 * t) : 0;
        phase += (2 * Math.PI * pitch * (1 - 0.045 * Math.exp(-t / 0.016) + waver)) / RATE; // the lip finds the note
        let v = 0;
        for (const [h, loud, rise] of partials) v += loud * Math.min(1, t / rise) * Math.sin(phase * h);
        noise = (noise * 16807) % 2147483647;
        v += (noise / 2147483647 - 0.5) * 0.9 * Math.exp(-t / 0.012); // breath
        const swell = 1 + (held ? 0.25 * Math.min(1, t / 0.5) : 0.2 * Math.exp(-t / 0.04));
        const out = Math.tanh(v * 0.75) * swell * Math.min(1, t / 0.006, (long - t) / (held ? 0.14 : 0.025));
        data[from + i] = out;
        peak = Math.max(peak, Math.abs(out));
      }
      from += n + Math.floor(GAP * RATE);
    }
    for (let i = 0; i < data.length; i++) data[i] *= 0.5 / peak;
    return data;
  }

  // Sounds the call, and returns its length in seconds.
  function fanfare() {
    const RATE = 22050, data = bugle(RATE), total = data.length / RATE;
    if (!radio || document.getElementById('mute').textContent === 'Sound off') return total;
    const buffer = radio.createBuffer(1, data.length, RATE);
    buffer.getChannelData(0).set(data);
    const source = radio.createBufferSource();
    source.buffer = buffer;
    source.connect(radio.destination);
    source.start();
    talking.push(source);
    return total;
  }

  // What to do next, told on the goal line.
  function clue() {
    if (step === 'carrying' || step === 'raising') return 'Tap the can';
    const atDen = near(Sim.leaderOf(window.game.state), DOOR, 15);
    if (!guarded()) return 'Walk into the ring!';
    if (ambushed && atDen) return 'Clear the den';
    if (step === 'out') return 'Get your kite';
    return heard ? 'Find a ladder' : 'Find missing men';
  }
  const status = window.Missions.status;
  window.Missions.status = (state) => [...status(state), { text: clue() }];

  // Showing the way: a flag on the den once the men are out; at the den, arrows
  // over the guards still in sight; and once they are down, a ring round the
  // very ground that wins, with an arrow bobbing over it.
  const markers = window.Missions.markers;
  window.Missions.markers = (state) => {
    const made = markers(state), leader = Sim.leaderOf(state);
    if (state !== battle || state.over) return made;
    const flag = { type: 'flag', team: 'green', ...DOOR };
    if (!guarded()) return [...made, { ...flag, zone: 3, color: 0xffe25a }, { type: 'point', ...DOOR }];
    if (step === 'out') made.push(flag);
    if (ambushed && leader && near(leader, DOOR, 15)) {
      for (const u of guards) if (u.alive && Fog.sees(u.x, u.z)) made.push({ type: 'arrow', unit: u.id, mapless: true });
    }
    return made;
  };

  function say(text) {
    const log = document.getElementById('log'), line = document.createElement('div');
    line.textContent = text;
    log.append(line);
    while (log.children.length > 5) log.firstChild.remove();
  }

  // What is said on the radio: the owner's recordings (voices.js), a different
  // take each time. A line with none yet is only written.
  const WORDS = {
    stuck: "We're stuck in the watering can!", lean: 'Find something to lean against it!',
    grab: 'Grab that garden fork!', got: 'Got the fork!', climb: 'Climb, boys!', out: "We're out! Thanks!",
    look: 'Look out! Tan in the dog house!', kite: 'Now grab that kite!', won: 'We got the kite back!',
  };
  // A phone that is locked, or left for another app, can come back silent while
  // still saying that it plays, and stopping and starting it does not bring the
  // sound back. So every audio context, the game's own too, is noted as it is
  // made, closed as the page is hidden, and made afresh at the next touch.
  const sounding = [], Native = window.AudioContext;
  if (Native) {
    window.AudioContext = class extends Native {
      constructor(...options) {
        super(...options);
        sounding.push(this);
      }
    };
  }
  function hush() {
    for (const context of sounding.splice(0)) {
      context.stale = true; // main.js drops its own on seeing this
      context.close();
    }
    talking.length = 0;
    quiet = 0;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); });
  window.addEventListener('pagehide', hush);
  // A phone also plays no sound until it is touched.
  function wake() {
    if (!Native) return;
    if (!radio || radio.stale) radio = new window.AudioContext();
    if (radio.state !== 'running') radio.resume();
  }
  let radio = window.AudioContext ? new window.AudioContext() : null;
  const takes = {}, turns = {}, talking = [];
  let quiet = 0; // when the radio has finished
  for (const [line, spoken] of radio ? Object.entries(window.Voices) : []) {
    takes[line] = [];
    spoken.forEach((data, n) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      radio.decodeAudioData(bytes.buffer, (buffer) => { takes[line][n] = buffer; });
    });
  }

  // Speaks `lines`, after whatever the radio is saying now.
  function voice(lines) {
    if (!radio || document.getElementById('mute').textContent === 'Sound off') return;
    let at = Math.max(0, (quiet - performance.now()) / 1000);
    for (const line of lines) {
      turns[line] = (turns[line] || 0) + 1;
      const buffer = takes[line]?.[turns[line] % takes[line].length];
      if (!buffer) continue;
      const source = radio.createBufferSource();
      source.buffer = buffer;
      source.connect(radio.destination);
      source.start(radio.currentTime + at);
      talking.push(source);
      at += buffer.duration + 0.15;
    }
    quiet = performance.now() + at * 1000;
  }

  function tell(line, after = '') {
    say(`"${WORDS[line]}"${after}`);
    voice([line]);
  }

  // The same, for a call that can wait: not while the radio is talking.
  function call(...lines) {
    if (performance.now() < quiet) return false;
    say(`"${lines.map((line) => WORDS[line]).join(' ')}"`);
    voice(lines);
    return true;
  }

  function march(state, to) {
    const men = green(state).filter((u) => u.kind !== 'leader');
    Sim.moveLeader(state, to);
    Sim.command(state, 'follow', null, men.map((u) => u.id));
  }

  // The tan men round the can shoot at it, which hurts nobody inside, until they
  // have somebody else to think about.
  function pester(state, leader) {
    for (const pest of pests) {
      const u = pest.unit;
      if (!u.alive || u.moving || state.time < pest.next || green(state).some((g) => near(g, u, 10.5))) continue;
      pest.next = state.time + 1 + Math.random() * 2;
      const tx = can.x + (Math.random() - 0.5) * 4, tz = can.z + 2;
      u.facing = Math.atan2(tx - u.x, tz - u.z);
      if (near(leader, u, 18)) state.events.push({ type: 'shot', id: u.id, x: u.x, z: u.z, hit: true, tx, tz });
    }
  }

  function ambush(state, view) {
    if (ambushed || !green(state).some((g) => near(g, AMBUSH.door, AMBUSH.near))) return;
    ambushed = true;
    for (const [x, z] of AMBUSH.men) {
      const unit = Sim.addUnit(state, 'tan', 'rifle', x, z);
      Object.assign(unit, { order: 'hunt', raider: true, facing: 0, spooked: 1e9, goal: { x: AMBUSH.door.x, z: AMBUSH.door.z + 6 } });
      view.addUnit(unit);
      guards.push(unit);
    }
    tell('look');
  }

  function reset(state, view) {
    battle = state;
    step = 'stuck';
    heard = false;
    ambushed = false;
    bearers = [];
    climbers = [];
    cleared = false;
    won = 0;
    read = false;
    Fog.reset();
    state.ranks = WEDGE;
    state.goal = goal;
    canCover = window.Mission1.canFront();
    state.seeOver = window.Mission1.seeOver();
    const posted = (spots) => state.units.filter((u) => u.team === 'tan' && spots.some(([x, z]) => near(u, { x, z }, 0.6)));
    guards = posted(TAN.den);
    // The sandbox guards and the men at the can walk no beat: they stay where
    // they are until they see one of ours.
    for (const unit of posted([...TAN.sandbox, ...TAN.harass])) unit.rest = 1e9;
    pests = posted(TAN.harass).map((unit) => ({ unit, next: 0 }));
    // Tried at the owner's asking: no tan man falls back.
    for (const unit of state.units) if (unit.team === 'tan') unit.spooked = 1e9;
    trapped = window.Mission1.stuck().map(({ x, z }) => {
      const unit = Sim.addUnit(state, 'green', 'rifle', x, z);
      unit.order = 'held';
      view.addUnit(unit);
      return unit;
    });
    talking.splice(0).forEach((source) => source.stop());
    quiet = 0;
    notebook();
  }

  // Also tried: a shot at one of ours, hit or miss, sends every follower nearby
  // after whoever fired it. The game itself only answers a hit.
  function answer(state, e) {
    if (e.type !== 'shot') return;
    const shooter = state.units.find((u) => u.id === e.id);
    if (shooter?.team !== 'tan') return;
    const aimed = green(state).find((u) => Math.hypot(u.x - e.tx, u.z - e.tz) < 1.5);
    if (!aimed) return; // at the can, say
    for (const u of green(state)) {
      if (u.kind === 'leader' || u.order !== 'follow' || !near(u, aimed, 12)) continue;
      const already = u.aid && u.aid.until > state.time && state.units.some((f) => f.id === u.aid.id && f.alive);
      u.aid = { id: already ? u.aid.id : shooter.id, until: state.time + 8, back: u.aid?.back || { x: u.x, z: u.z } };
    }
  }

  function fog(state, view) {
    // While they climb, the whole can is in view, tall as it is.
    Fog.look(state, climbers.length ? [{ x: CAN.x, z: CAN.z - 3, sight: 7 }] : []);
    Fog.hide(state, view);
  }

  function tick() {
    requestAnimationFrame(tick);
    const { state, view } = window.game;
    if (state !== battle) reset(state, view); // a new battle, or a restart
    fog(state, view);
    const load = forkPictures();
    window.Covers = [canCover, ...load];
    document.getElementById('result').style.display = state.over === 'win' ? 'none' : '';
    if (window.game.mode !== 'play') return;
    if (state.over === 'win') {
      // The bugle, the cheering, and then the end of the day in the notebook.
      if (!won) {
        won = performance.now();
        talking.splice(0).forEach((source) => source.stop());
        const call = fanfare() * 1000;
        cheering = call + AFTER;
        quiet = performance.now() + call;
        tell('won');
      } else if (!read && performance.now() - won > cheering + PAUSE) {
        read = true;
        notebook(DONE, [['Play again', again], ['Next mission', () => notebook(NEXT, [['Play Day 1 again', again]])]]);
      }
    }
    if (state.over) return;
    const leader = Sim.leaderOf(state);
    pester(state, leader);
    ambush(state, view);
    if (step === 'stuck' && !heard && near(leader, can, 14)) {
      heard = call('stuck', 'lean');
    } else if (step === 'fetching' && near(leader, byFork, 3)) {
      step = 'carrying';
      takeUp(state);
      tell('got', ' Now tap the watering can.');
    } else if (step === 'carrying' && near(leader, byCan, 2.5)) {
      step = 'raising';
      startRaise(state);
    } else if (step === 'raising' && state.time - raise.since >= RAISE) {
      step = 'out';
      setDown(state);
      say('The fork is up against the can.');
      tell('climb');
      climbers = trapped.map((unit, k) => ({ unit, path: wayOut(unit), done: 0, start: state.time + 1 + k * 1.1 }));
    }
  }

  // A tap, not a drag, on the fork or the can. Added after the game's own
  // handlers, so that the order given here is the one that stands.
  function tapped(x, y) {
    const { state, view } = window.game, spot = view.pick(x, y);
    if (!spot || window.game.mode !== 'play') return;
    // Nobody can think of the fork until the men in the can have called. Once
    // they have, the can counts even where the fog still covers part of it.
    const atCan = spot.x > can.x - 6.5 && spot.x < can.x + 5 && spot.z > can.z - 8.5 && spot.z < can.z + 3.5;
    if (heard && (step === 'stuck' || step === 'fetching') && Fog.seen(spot.x, spot.z) && onFork(spot)) {
      step = 'fetching';
      tell('grab');
      march(state, byFork);
    } else if (heard && atCan) {
      if (step === 'carrying') march(state, byCan);
      else if (step === 'stuck') call('lean');
    } else if (step !== 'carrying' && step !== 'raising' && Fog.seen(spot.x, spot.z) && onDen(spot)) {
      march(state, DOOR);
    }
  }

  window.addEventListener('load', () => {
    let down = null;
    const { view } = window.game, hear = view.onEvent;
    view.onEvent = (e) => {
      answer(window.game.state, e);
      hear(e);
    };
    window.addEventListener('pointerup', wake);
    window.addEventListener('touchend', wake);
    window.addEventListener('pointerdown', (e) => {
      down = e.isPrimary && e.target.id === 'game' ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
    });
    window.addEventListener('pointerup', (e) => {
      if (down && e.isPrimary && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 14 && e.timeStamp - down.at < 350) tapped(e.clientX, e.clientY);
      down = null;
    });
    document.getElementById('start').click();
    const again = document.createElement('button');
    again.textContent = 'Notebook';
    again.onclick = () => notebook();
    document.getElementById('menu').append(' ', again);
    requestAnimationFrame(tick);
  });
})();
