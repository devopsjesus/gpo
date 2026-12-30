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
  // What carries the fork is put in its place after every step.
  const stepBattle = Sim.step;
  Sim.step = (state, dt) => {
    stepBattle(state, dt);
    if (bearers.length) bear(state, dt);
  };
  window.Missions.setup = () => {};
  // The fallen are dimmed far more than the game does, or a man lying dead reads
  // as one lying down to shoot.
  const casualties = window.Casualties.create;
  window.Casualties.create = (world) => casualties({ ...world, dim: world.darken });
  window.Missions.LIST[0].title = 'Get your kite back';
  // The minimap shades whatever is in the way as a house, which for things this
  // big would be great bright blocks.
  const css = window.View.css;
  window.View.css = (hex) => css(hex === 0xa05830 ? 0x56503c : hex);
  try {
    localStorage.setItem('go-play-outside-exp-intro-2-started', '1');
  } catch (e) { /* storage may be blocked: the intro then shows */ }

  const { CAN, FORK, TAN, AMBUSH } = window.Mission1;
  const W = Sim.W;
  const forkCell = FORK.z * W + FORK.x, leanCell = CAN.z * W + CAN.x + 5;
  const fork = { x: FORK.x + 5.5, z: FORK.z + 1 }, can = CAN;
  const byFork = { x: fork.x, z: fork.z + 2.5 }, byCan = { x: CAN.x + 9.5, z: CAN.z + 3 };
  const near = (a, b, far) => Math.hypot(a.x - b.x, a.z - b.z) < far;
  const green = (state) => state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held');

  // What has happened: 'stuck', 'fetching' the fork, 'carrying' it, or 'out'.
  let battle = null, step = 'stuck', heard = false, climbed = 0, next = 0, trapped = [];
  let pests = [], ambushed = false, canCover = null;
  // The squad's wedge: each man's place as [behind, to the side] of the leader.
  // Most go ahead of him, so that he is not the first the tan see.
  const WEDGE = [[-1.2, -0.8], [-1.2, 0.8], [-0.2, -1.6], [-0.2, 1.6], [-2.2, 0], [0.9, -0.9], [0.9, 0.9]];
  // While some carry the fork, the rest keep clear of it on either side.
  const GUARDS = [[0.5, -2.2], [0.5, 2.2], [2.5, -2.2], [2.5, 2.2], [4.5, -2.2], [4.5, 2.2], [6, 0]];

  // ---------- carrying the fork ----------
  // The leader and up to two more walk in single file with it on their helmets,
  // arms up, so that they cannot shoot. It goes where the leader goes.
  const GAP = 2, BEHIND = 5, AHEAD = 3.8, RESTS = 1.95; // tiles: between them, the fork either side of the leader, its height
  const HEADINGS = 32, PPT = 32, SIN = Math.sin(0.9);
  let bearers = [], heading = 0, was = null, baker = null;
  const forks = [];

  function bakeFork(k) {
    baker = baker || window.View.createBaker();
    const a = (k / HEADINGS) * Math.PI * 2, way = [Math.sin(a), Math.cos(a)];
    const at = (d) => [way[0] * d, RESTS, way[1] * d];
    const mesh = new THREE.Mesh(window.Models.kit.merge(window.Study.fork(at(-BEHIND), at(AHEAD))), window.Models.kit.solid);
    mesh.castShadow = mesh.receiveShadow = true;
    return baker.sprite(mesh, 400, 340, 200, 210, 0);
  }

  function takeUp(state) {
    const leader = Sim.leaderOf(state);
    heading = leader.facing;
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

  // The fork and its shadow, handed to the game to draw among the men. It is
  // drawn just behind those carrying it, so that their raised hands close over it
  // and it hides none of them.
  function forkPictures() {
    if (!bearers.length) return [];
    const k = ((Math.round((heading / (Math.PI * 2)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
    const sprite = forks[k] || (forks[k] = bakeFork(k));
    const x = Math.round(bearers[0].x * PPT), y = Math.round(bearers[0].z * PPT * SIN);
    const behind = Math.min(...bearers.map((u) => Math.round(u.z * PPT * SIN))) - 1;
    return [{ x, y, shadow: sprite.shadow, layers: [] }, { x, y: behind, layers: [[sprite.body, 0, y - behind]] }];
  }

  function say(text) {
    const log = document.getElementById('log'), line = document.createElement('div');
    line.textContent = text;
    log.append(line);
    while (log.children.length > 5) log.firstChild.remove();
  }

  // The trapped men's calls, spoken: the owner's recording (voices.js), a
  // different take each time.
  const WORDS = { stuck: "We're stuck in the watering can!", lean: 'Find something to lean against it!' };
  // A phone that is locked, or left for another app, can come back silent while
  // still saying that it plays. So every sound, the game's own too, is noted as
  // it is made, and is stopped and started again at the next touch.
  const sounding = [], Native = window.AudioContext;
  if (Native) {
    window.AudioContext = class extends Native {
      constructor(...options) {
        super(...options);
        sounding.push(this);
      }
    };
  }
  let left = false;
  document.addEventListener('visibilitychange', () => { if (document.hidden) left = true; });
  // A phone also plays no sound until it is touched.
  function wake() {
    for (const context of sounding) {
      if (left) context.suspend();
      if (left || context.state !== 'running') context.resume();
    }
    left = false;
  }
  const radio = window.AudioContext ? new window.AudioContext() : null;
  const takes = { stuck: [], lean: [] }, turns = { stuck: 0, lean: 0 }, talking = [];
  let quiet = 0; // when the radio has finished
  for (const [line, spoken] of radio ? Object.entries(window.Voices) : []) {
    spoken.forEach((data, n) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      radio.decodeAudioData(bytes.buffer, (buffer) => { takes[line][n] = buffer; });
    });
  }

  // Puts `lines` on the radio, unless it is still talking.
  function call(...lines) {
    if (performance.now() < quiet) return false;
    say(`"${lines.map((line) => WORDS[line]).join(' ')}"`);
    if (!radio || document.getElementById('mute').textContent === 'Sound off') return true;
    let at = 0;
    for (const line of lines) {
      const buffer = takes[line][turns[line]++ % 3];
      if (!buffer) continue;
      const source = radio.createBufferSource();
      source.buffer = buffer;
      source.connect(radio.destination);
      source.start(radio.currentTime + at);
      talking.push(source);
      at += buffer.duration + 0.15;
    }
    quiet = performance.now() + at * 1000;
    return true;
  }

  function march(state, to) {
    const men = green(state).filter((u) => u.kind !== 'leader');
    Sim.moveLeader(state, to);
    Sim.command(state, 'follow', null, men.map((u) => u.id));
  }

  // Puts scenery up, or with no type puts back what the level has there.
  const show = (state, view, cell, type) => view.setProp(cell, type || state.props[cell]);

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
      Object.assign(unit, { order: 'hunt', raider: true, facing: 0, goal: { x: AMBUSH.door.x, z: AMBUSH.door.z + 6 } });
      view.addUnit(unit);
    }
    say('"Look out! Tan in the dog house!"');
  }

  function reset(state, view) {
    battle = state;
    step = 'stuck';
    heard = false;
    ambushed = false;
    climbed = 0;
    bearers = [];
    Fog.reset();
    state.ranks = WEDGE;
    canCover = window.Mission1.canFront();
    state.seeOver = window.Mission1.seeOver();
    const posted = (spots) => state.units.filter((u) => u.team === 'tan' && spots.some(([x, z]) => near(u, { x, z }, 0.6)));
    // The sandbox guards and the men at the can walk no beat: they stay where
    // they are until they see one of ours.
    for (const unit of posted([...TAN.sandbox, ...TAN.harass])) unit.rest = 1e9;
    pests = posted(TAN.harass).map((unit) => ({ unit, next: 0 }));
    // Tried at the owner's asking: no tan man falls back.
    for (const unit of state.units) if (unit.team === 'tan') unit.spooked = 1e9;
    show(state, view, forkCell, 'forkdown');
    trapped = window.Mission1.stuck().map(({ x, z }) => {
      const unit = Sim.addUnit(state, 'green', 'rifle', x, z);
      unit.order = 'held';
      view.addUnit(unit);
      return unit;
    });
    talking.splice(0).forEach((source) => source.stop());
    quiet = 0;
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
    Fog.look(state);
    Fog.hide(state, view);
    Fog.coverMap(document.getElementById('minimap'), state, view);
    if (!document.getElementById('bigMap').hidden) Fog.coverMap(document.getElementById('bigMapCanvas'), state, view);
  }

  function tick() {
    requestAnimationFrame(tick);
    const { state, view } = window.game;
    if (state !== battle) reset(state, view); // a new battle, or a restart
    fog(state, view);
    const load = forkPictures();
    window.Covers = [canCover, ...load];
    if (window.game.mode !== 'play' || state.over) return;
    const leader = Sim.leaderOf(state);
    pester(state, leader);
    ambush(state, view);
    if (step === 'stuck' && !heard && near(leader, can, 14)) {
      heard = call('stuck', 'lean');
    } else if (step === 'fetching' && near(leader, byFork, 3)) {
      step = 'carrying';
      show(state, view, forkCell);
      takeUp(state);
      say('Got the fork! Now tap the watering can.');
    } else if (step === 'carrying' && near(leader, byCan, 2.5)) {
      step = 'out';
      setDown(state);
      show(state, view, leanCell, 'forkup');
      say('Fork is up against the can. Climb, boys!');
      next = state.time + 1.2;
    } else if (step === 'out' && climbed < trapped.length && state.time >= next) {
      const unit = trapped[climbed++];
      next = state.time + 0.9;
      Object.assign(unit, { x: byCan.x + 0.6, z: CAN.z - 1 + climbed * 1.4, order: 'follow', path: [] });
      Sim.command(state, 'follow', null, [unit.id]);
      if (climbed === trapped.length) say('"We\'re out! Thanks!" Three riflemen join you.');
    }
  }

  // A tap, not a drag, on the fork or the can. Added after the game's own
  // handlers, so that the order given here is the one that stands.
  function tapped(x, y) {
    const { state, view } = window.game, spot = view.pick(x, y);
    if (!spot || window.game.mode !== 'play' || !Fog.seen(spot.x, spot.z)) return;
    if ((step === 'stuck' || step === 'fetching') && Math.abs(spot.x - fork.x) < 5.5 && Math.abs(spot.z - fork.z) < 2.5) {
      step = 'fetching';
      say('Grab that garden fork!');
      march(state, byFork);
    } else if (Math.abs(spot.x - can.x) < 4.5 && spot.z > can.z - 8.5 && spot.z < can.z + 3.5) {
      if (step === 'carrying') march(state, byCan);
      else if (step === 'stuck') call('lean');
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
    requestAnimationFrame(tick);
  });
})();
