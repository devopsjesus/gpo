// Study only: the /exp/ copy of the game (tools/publish.py --exp) loads this
// before main.js, to walk about mission 1's yard with no tan army and try the
// rescue from the watering can. The game's own code is as it is; this changes
// what it is handed, and gives orders as a player would.
(function () {
  window.Mission1.install();
  const level = window.Mission1.level();
  window.Sim.generate = () => structuredClone(level);
  window.Missions.setup = () => {};
  window.Missions.LIST[0].title = 'Drag to look around';
  // The minimap shades whatever is in the way as a house, which for things this
  // big would be great bright blocks.
  const css = window.View.css;
  window.View.css = (hex) => css(hex === 0xa05830 ? 0x56503c : hex);
  try {
    localStorage.setItem('go-play-outside-exp-intro-2-started', '1');
  } catch (e) { /* storage may be blocked: the intro then shows */ }

  const { CAN, FORK } = window.Mission1;
  const W = window.Sim.W;
  const forkCell = FORK.z * W + FORK.x, leanCell = CAN.z * W + CAN.x + 5;
  const fork = { x: FORK.x + 5.5, z: FORK.z + 1 }, can = CAN;
  const byFork = { x: fork.x, z: fork.z + 2.5 }, byCan = { x: CAN.x + 9.5, z: CAN.z + 3 };
  const near = (a, b, far) => Math.hypot(a.x - b.x, a.z - b.z) < far;

  // What has happened: 'stuck', 'fetching' the fork, 'carrying' it, or 'out'.
  let battle = null, step = 'stuck', heard = false, held = null, climbed = 0, next = 0, trapped = [];

  function say(text) {
    const log = document.getElementById('log'), line = document.createElement('div');
    line.textContent = text;
    log.append(line);
    while (log.children.length > 5) log.firstChild.remove();
  }

  // The trapped men's calls, spoken: the owner's recording (voices.js), a
  // different take each time.
  const WORDS = { stuck: "We're stuck in the watering can!", lean: 'Find something to lean against it!' };
  const radio = window.AudioContext ? new AudioContext() : null;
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

  // The first call waits for a touch, before which a phone plays no sound.
  let touched = false, opened = false;
  function open() {
    if (!opened && touched && window.game.mode === 'play') opened = call('stuck', 'lean');
  }

  function march(state, to) {
    const men = state.units.filter((u) => u.alive && u.team === 'green' && u.kind !== 'leader' && u.order !== 'held');
    window.Sim.moveLeader(state, to);
    window.Sim.command(state, 'follow', null, men.map((u) => u.id));
  }

  // Puts scenery up, or with no type puts back what the level has there.
  const show = (state, view, cell, type) => view.setProp(cell, type || state.props[cell]);

  // The fork over the men's heads, redrawn as the leader moves from tile to tile.
  function carry(state, view, leader) {
    const cell = Math.floor(leader.z - 1) * W + Math.floor(leader.x - 5.5);
    if (cell === held) return;
    if (held !== null) show(state, view, held);
    held = cell;
    show(state, view, held, 'forkheld');
  }

  function tick() {
    requestAnimationFrame(tick);
    const { state, view } = window.game;
    if (state !== battle) { // a new battle, or a restart
      battle = state;
      step = 'stuck';
      heard = false;
      held = null;
      climbed = 0;
      show(state, view, forkCell, 'forkdown');
      trapped = window.Mission1.stuck().map(({ x, z }) => {
        const unit = window.Sim.addUnit(state, 'green', 'rifle', x, z);
        unit.order = 'held';
        view.addUnit(unit);
        return unit;
      });
      talking.splice(0).forEach((source) => source.stop());
      quiet = 0;
      opened = false;
    }
    if (window.game.mode !== 'play') return;
    open();
    const leader = window.Sim.leaderOf(state);
    if (step === 'stuck' && !heard && near(leader, byCan, 9)) {
      heard = call('stuck', 'lean');
    } else if (step === 'fetching' && near(leader, byFork, 3)) {
      step = 'carrying';
      show(state, view, forkCell);
      say('Got the fork! To the watering can!');
      march(state, byCan);
    } else if (step === 'carrying') {
      carry(state, view, leader);
      if (near(leader, byCan, 2.5)) {
        step = 'out';
        show(state, view, held);
        held = null;
        show(state, view, leanCell, 'forkup');
        say('Fork is up against the can. Climb, boys!');
        next = state.time + 1.2;
      }
    } else if (step === 'out' && climbed < trapped.length && state.time >= next) {
      const unit = trapped[climbed++];
      next = state.time + 0.9;
      Object.assign(unit, { x: byCan.x + 0.6, z: CAN.z - 1 + climbed * 1.4, order: 'follow', path: [] });
      window.Sim.command(state, 'follow', null, [unit.id]);
      if (climbed === trapped.length) say('"We\'re out! Thanks!" Three riflemen join you.');
    }
  }

  // A tap, not a drag, on the fork or the can. Added after the game's own
  // handlers, so that the order given here is the one that stands.
  function tapped(x, y) {
    const { state, view } = window.game, spot = view.pick(x, y);
    if (!spot || window.game.mode !== 'play') return;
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
    const wake = () => {
      radio?.resume();
      touched = true;
      open();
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
