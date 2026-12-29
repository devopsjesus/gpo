// Input, game loop, HUD, sound and sandbox editing.
(function () {
  const Sim = window.Sim, Missions = window.Missions;
  const SAVE_KEY = 'go-play-outside-test-layout', MISSION_KEY = 'go-play-outside-test-mission';
  // Renamed with each new intro movie, so that returning players are shown it once.
  const INTRO_KEY = 'go-play-outside-test-intro-2-started';
  const PLACE_KEY = 'go-play-outside-test-place';
  const $ = (id) => document.getElementById(id);
  const view = View.create($('game'));
  const mini = $('minimap').getContext('2d');
  const coarse = window.matchMedia('(pointer: coarse)'); // a phone or tablet
  const click = () => (coarse.matches ? 'Tap' : 'Click');

  const TOOLS = [
    ['friend', 'Green rifle'], ['rocketeer', 'Green rocket'], ['foe', 'Tan rifle'], ['foeRocket', 'Tan rocket'],
    ['chief', 'Move leader'], ['tree', 'Tree'], ['rock', 'Rock'], ['bag', 'Sandbag'], ['erase', 'Erase'],
    ['log', 'Log wall', '0'], ['cabin', 'Big cabin', '-'], ['hut', 'Small cabin', '='], ['barracks', 'Barracks', 'n'],
    ['grenadier', 'Green grenade', 'g'], ['foeGrenadier', 'Tan grenade', 'h'], ['mortar', 'Green mortar', 'j'],
    ['foeMortar', 'Tan mortar', 'u'], ['vehicle', 'Jeep', 'v'],
  ];
  const toolKey = ([, , key], i) => key || String(i + 1);
  // Each place builds with its own things, on the same keys.
  const settingOf = (theme) => Kinds.SETTINGS[theme || 'field'];
  const toolsFor = (theme) => {
    const { tools: swaps = {}, more = [] } = settingOf(theme);
    return [...TOOLS.map((entry, i) => (swaps[entry[0]] ? [...swaps[entry[0]], toolKey(entry, i)] : entry)), ...more];
  };
  let tools = TOOLS;
  const UNIT_TOOLS = {
    friend: ['green', 'rifle'], rocketeer: ['green', 'rocket'], grenadier: ['green', 'grenade'], mortar: ['green', 'mortar'],
    foe: ['tan', 'rifle'], foeRocket: ['tan', 'rocket'], foeGrenadier: ['tan', 'grenade'], foeMortar: ['tan', 'mortar'],
  };

  // Where the battle is fought: the open field, or the backyard.
  const PLACES = Object.entries(Kinds.SETTINGS).map(([id, setting]) => [id, setting.name]);
  let place = 'field';
  try {
    const saved = localStorage.getItem(PLACE_KEY);
    if (Kinds.SETTINGS[saved]) place = saved;
  } catch (e) { /* storage may be unavailable for local files */ }
  const newLevel = () => Sim.generate(undefined, place === 'field' ? undefined : place);

  let level = newLevel(), state, mode = 'help', tool = 'friend', armed = false, follow = true;
  let painting = false, lastPainted = -1, muted = false, audio = null, turned = false;
  let laying = false; // choosing where to lay a bridge section
  let mission = Missions.LIST[0];
  try {
    mission = Missions.LIST.find((m) => m.id === localStorage.getItem(MISSION_KEY)) || mission;
  } catch (e) { /* storage may be unavailable for local files */ }
  let overSince = 0; // when the battle was decided
  let alarms = []; // where green men have just been hit, for the maps
  const health = new Map(); // what each had when last looked at
  const keys = new Set();
  const picked = new Set(); // ids of soldiers chosen to be ordered on their own
  let press = null; // where a left press began, in client coordinates, until it is let go
  const fingers = new Map(); // where each finger on the map is
  let pinch = null; // the middle and spread of two fingers, while they look around
  let loading = 0; // pieces of art a phone has to draw before going on
  let frozen = false; // paused to give orders
  let lastPick = { id: null, time: 0 }; // to tell a double click
  let lastMove = null; // where the ground was last tapped, to tell a double tap
  const DRAG = 8; // pixels the pointer moves before a press is a box
  const WOBBLE = 12; // the same for a finger, which is less steady
  const SNAP = 16; // CSS pixels a finger may miss a man by and still mean him
  const SPREAD = 1.4; // how much two fingers part or close for one zoom step
  const DOUBLE = 400; // milliseconds between the clicks of a double click
  const HOLD = 350; // milliseconds a finger rests before dragging draws a box
  const NAMES = Object.fromEntries(Object.entries(Kinds.UNITS).map(([kind, { name }]) => [kind, name]));
  const BOUNCES = 'Bullets bounce off armour. Use a bazooka, mortar, grenade or tank.';
  // What the build mode's vehicle tool puts down, in turn.
  const VEHICLE_CHOICES = [
    [null, 'jeep', 'Jeep'], [null, 'halftrack', 'Half-track'], [null, 'tank', 'Tank'],
    ['tan', 'halftrack', 'Tan half-tr.'], ['tan', 'tank', 'Tan tank'],
  ];
  let choice = 0;
  // Those of the men who can blow up scenery.
  const gunners = (men) => men.filter((u) => Kinds.UNITS[u.kind].breaks);

  // The battle last built by hand, if there is one.
  function savedLevel() {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      if (saved && saved.units.some((u) => u[1] === 'leader')) {
        // Layouts saved before the armies took their present colours.
        const renamed = { teal: 'green', rust: 'tan' };
        saved.units.forEach((u) => { u[0] = renamed[u[0]] || u[0]; });
        return saved;
      }
    } catch (e) { /* storage may be unavailable for local files */ }
    return null;
  }

  function saveLevel() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(level)); } catch (e) { /* ignore */ }
    $('mine').disabled = !savedLevel();
  }

  function sound(kind) {
    if (muted || !audio) return;
    const now = audio.currentTime;
    // Plastic on plastic: 'drop' is a round rattling down a mortar tube.
    if (kind === 'thump' || kind === 'whistle' || kind === 'knock' || kind === 'fall' || kind === 'drop') return ToySounds.play(audio, kind);
    const gain = audio.createGain();
    gain.connect(audio.destination);
    if (kind === 'order' || kind === 'clack') {
      const o = audio.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(kind === 'order' ? 420 : 190, now);
      o.frequency.setValueAtTime(kind === 'order' ? 630 : 110, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      o.connect(gain);
      o.start(now);
      o.stop(now + 0.15);
      return;
    }
    const length = kind === 'boom' ? 0.6 : 0.09;
    const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'boom' ? 350 : 2600;
    gain.gain.value = kind === 'boom' ? 0.5 : 0.08;
    source.connect(filter).connect(gain);
    source.start(now);
  }

  function say(text) {
    const line = document.createElement('div');
    line.textContent = text;
    $('log').append(line);
    while ($('log').children.length > 5) $('log').firstChild.remove();
  }

  // With `playing` false the board is shown as built, with nothing of the mission on it.
  function load(playing = true) {
    state = Sim.createState(level);
    showTools(state.theme);
    if (playing) Missions.setup(state, mission.id);
    $('brief').textContent = state.mission?.error || mission.brief;
    $('start').disabled = !!state.mission?.error;
    view.reset(state);
    loading = 0;
    picked.clear();
    armed = false;
    laying = false;
    freeze(false);
    follow = true;
    alarms = [];
    health.clear();
    const leader = Sim.leaderOf(state);
    // A fort is looked at as a whole, and the view stays on it.
    const fort = state.mission?.id === 'hold' && !state.mission.error && state.mission.home;
    if (fort) {
      follow = false;
      view.lookAt(fort.x, fort.z);
    } else view.lookAt(leader.x + 3, leader.z - 2);
  }

  function setMode(next) {
    mode = next;
    document.body.dataset.mode = next;
    // Once for each battle, however often it is paused and taken up again.
    if (next === 'play' && !state.counted) {
      state.counted = true;
      window.Stats?.started(mission.id, state.theme || 'field');
    }
    view.showCursor(null);
    view.showFlag(null);
    armed = false;
    laying = false;
    $('bigMap').hidden = true;
    // A phone finishes drawing the map before the battle, which has usually been
    // done behind the start screen. Anyone waits for the figures of fallen men.
    loading = next === 'play' && (coarse.matches || !window.CasualtyFrames) ? view.waiting() : 0;
    if (loading) drawArt();
  }

  function play() {
    if (mode === 'build') {
      level = Sim.serialize(state);
      saveLevel();
      load();
      if (state.mission?.error) {
        const error = state.mission.error;
        load(false);
        window.alert(error);
        return false;
      }
      say('Layout saved. Battle on!');
    }
    setMode('play');
    return true;
  }

  let unbuilt = ''; // the board as the editor was opened, to tell if it changed
  function build() {
    load(false);
    unbuilt = JSON.stringify(Sim.serialize(state));
    setMode('build');
    say('Build mode: everything is paused.');
  }

  // The start screen, keeping anything changed in the editor. An untouched board
  // is not saved over the player's own battle.
  function home() {
    const built = Sim.serialize(state);
    if (mode === 'build' && JSON.stringify(built) !== unbuilt) {
      level = built;
      saveLevel();
      say('Layout saved.');
    }
    load();
    showManual(false);
    setMode('help');
  }

  function restart() {
    load();
    setMode('play');
    say('Battle reset.');
  }

  // The soldiers and vehicles picked out. The leader on his own counts as none: a
  // click then moves him and the number keys order the whole squad, as usual.
  function chosen() {
    const men = state.units.filter((u) => u.alive && u.order !== 'held' && !u.aboard && picked.has(u.id))
      .concat(state.vehicles.filter((v) => v.alive && v.team === 'green' && picked.has(v.id)));
    return men.length === 1 && men[0].kind === 'leader' ? [] : men;
  }

  const calling = (men) => (men.length === 1 ? NAMES[men[0].kind] : `${men.length} ${men.some((u) => u.vehicle) ? 'units' : 'men'}`);
  const anyone = (id) => state.units.find((u) => u.id === id) || state.vehicles.find((v) => v.id === id);
  // The vehicle the leader is driving, if he is in one.
  const leaderRide = () => state.vehicles.find((v) => v.crew.includes(Sim.leaderOf(state).id));

  // Shows who is picked out and says so.
  function announce() {
    const men = chosen();
    view.showSelection(men.map((u) => u.id));
    sound('order');
    say(men.length ? `${calling(men)} selected. ${click()} the ground to send ${men.length === 1 && !men[0].vehicle ? 'him' : men.length === 1 ? 'it' : 'them'}.`
      : 'Leader selected. The squad takes your orders.');
  }

  // Sends men to climb into `ride`: those picked, or else the leader and whoever
  // is nearest. False if there is nobody to send or no room.
  function climbIn(ride) {
    const soldiers = chosen().filter((u) => !u.vehicle);
    if (!soldiers.length && ride.crew.length) return false;
    const n = Vehicles.board(state, ride.id, soldiers.map((u) => u.id));
    if (!n) return false;
    view.showFlag(null);
    view.showOrder('move', { x: ride.x, z: ride.z });
    sound('order');
    say(`${soldiers.length ? '' : 'Leader: '}${n} ${n === 1 ? 'man' : 'men'} climbing into the ${NAMES[ride.kind].toLowerCase()}. ${coarse.matches ? 'Tap Get out to leave.' : 'Press 5 to get out.'}`);
    return true;
  }

  // Everyone out of the picked vehicles, or else the leader's.
  function getOut() {
    const picks = chosen().filter((u) => u.vehicle), rides = picks.length ? picks : [leaderRide()].filter(Boolean);
    const n = rides.reduce((sum, v) => sum + Vehicles.disembark(state, v.id), 0);
    if (!n) return say('Nobody to get out.');
    deselect();
    sound('order');
    return say(`${n === 1 ? 'One man' : `${n} men`} getting out.`);
  }

  // Picks the green men in a box on the screen. An empty one changes nothing.
  function boxIn(from, to, adding) {
    const inside = view.unitsIn(from, to, 'green');
    if (!inside.length) return false;
    if (!adding) picked.clear();
    inside.forEach((id) => picked.add(id));
    announce();
    return true;
  }

  // For the buttons along the bottom of a phone: those of a kind who can be
  // picked, wherever they are. A man who has climbed aboard is picked as his
  // vehicle, so a crewed one of ours is a kind of its own.
  const ofKind = (kind) => state.units.filter((u) => u.alive && u.team === 'green' && u.order !== 'held' && !u.aboard)
    .concat(state.vehicles.filter((v) => v.alive && v.team === 'green'))
    .filter((u) => kind === 'all' || u.kind === kind);
  const allPicked = (men) => {
    const now = chosen();
    return now.length === men.length && men.every((u) => now.includes(u));
  };
  function pickKind(kind) {
    if (mode !== 'play' || state.over) return undefined;
    const men = ofKind(kind);
    if (!men.length) return undefined;
    if (allPicked(men)) return tapAgain();
    picked.clear();
    men.forEach((u) => picked.add(u.id));
    return announce();
  }

  // The end of a left press: a drag boxes men in, a click acts on what is under it.
  function release(e) {
    const from = press, to = { x: e.clientX, y: e.clientY };
    press = null;
    view.showBox(null);
    view.showHold(null);
    if (mode !== 'play' || state.over) return undefined;
    if (dragged(from, to)) return boxIn(from, to, from.shift);
    if (from.shift) {
      const own = view.unitAt(to.x, to.y, 'green');
      if (!own) return undefined;
      if (!picked.delete(own)) picked.add(own);
      return announce();
    }
    const p = view.pick(to.x, to.y);
    return p && act(p, e);
  }

  const dragged = (from, to) => Math.hypot(to.x - from.x, to.y - from.y) >= (from.finger ? WOBBLE : DRAG);

  function deselect() {
    picked.clear();
    view.showSelection([]);
  }

  // A finger has no right click: tapping a picked man again lets them all go.
  function tapAgain() {
    deselect();
    sound('order');
    say('Let go.');
  }

  // Right click or Escape: calls off an order being aimed, or else lets go of
  // whoever is picked.
  function letGo() {
    const aiming = armed || laying;
    armed = false;
    laying = false;
    view.showCursor(null);
    if (!aiming) deselect();
  }

  function order(name, point) {
    const men = chosen();
    laying = false;
    // Attacking a bridge means a picked bazooka man, grenadier or mortar man blows it up.
    const shooters = gunners(men);
    if (name === 'attack' && shooters.length && state.terrain[Sim.idx(point.x, point.z)] === Sim.BRIDGE) {
      shooters.forEach((u) => Sim.shootAt(state, u.id, point));
      armed = false;
      sound('order');
      view.showOrder('attack', point);
      return say(`${NAMES[shooters[0].kind]}: taking aim at the bridge.`);
    }
    const n = Sim.command(state, name, point, men.length ? men.map((u) => u.id) : null);
    armed = false;
    view.showFlag(name === 'attack' ? point : null);
    if (!n) return say('No squad left to hear you.');
    sound('order');
    if (name === 'attack') view.showOrder('attack', point);
    const who = men.length ? calling(men) : 'Squad';
    say(`${who}: ${{ follow: 'falling in behind you.', attack: 'moving on the marker!', defend: 'holding here.' }[name]}`);
  }

  // An attack order given on an enemy: the picked men, or else the whole squad,
  // set on him.
  function attack(enemy) {
    const men = chosen();
    const squad = men.length ? men : state.units.filter((u) => u.alive && u.team === 'green' && u.kind !== 'leader' && !u.aboard)
      .concat(Vehicles.ordered(state));
    armed = false;
    view.showFlag(null);
    if (!squad.length) return say('No squad left to hear you.');
    const seen = sightOn(squad, anyone(enemy));
    const able = squad.filter((u) => Sim.engage(state, enemy, u.id));
    sound('order');
    if (!able.length) return say(BOUNCES);
    view.flashSight(enemy, seen);
    view.showOrder('attack', enemy);
    return say(`${men.length ? calling(men) : 'Squad'}: attacking!`);
  }

  // A left click in battle: pick one of your own (twice for all of his kind), get
  // into a vehicle, shoot an enemy, or move.
  function act(p, e) {
    const at = { x: e.clientX, y: e.clientY }, finger = e.pointerType === 'touch';
    // A finger that just misses means the nearest man, of either side.
    const missed = finger && offTarget(at) ? anyone(view.unitNear(at.x, at.y, SNAP)) : null;
    const friend = missed?.team === 'green' ? missed : null;
    const target = friend ? { kind: 'move' } : aim(at, finger);
    // Twice running on the ground is a double tap: they run there without stopping.
    const last = lastMove;
    lastMove = null;
    if (target.kind === 'move' && last && e.timeStamp - last.time < DOUBLE
      && Math.hypot(at.x - last.x, at.y - last.y) < 2 * SNAP) return move(last.p, e, true);
    // Near a picked man, or the leader who would move anyway, it is a short move,
    // unless it is the second tap of a double.
    const meant = friend && ((lastPick.id === friend.id && e.timeStamp - lastPick.time < DOUBLE)
      || !(picked.size ? picked.has(friend.id) : friend.kind === 'leader'));
    const own = target.kind === 'move' && (view.unitAt(at.x, at.y, 'green') || (meant && friend.id));
    const soldier = own && state.units.find((u) => u.id === own);
    // A captive cannot be picked out: clicking him sends men to him.
    if (soldier) {
      if (soldier.order === 'held') return move(p, e);
      const twice = lastPick.id === own && e.timeStamp - lastPick.time < DOUBLE;
      lastPick = { id: own, time: e.timeStamp };
      if (e.pointerType === 'touch' && !twice && picked.has(own)) return tapAgain();
      picked.clear();
      for (const id of twice ? allOf(soldier.kind) : [own]) picked.add(id);
      return announce();
    }
    const ride = target.kind === 'move' && view.vehicleAt(at.x, at.y);
    if (ride && ride.team !== 'tan') {
      if (climbIn(ride)) return undefined;
      if (!ride.crew.length) return say('There is no room in it for him.');
      if (e.pointerType === 'touch' && picked.has(ride.id)) return tapAgain();
      picked.clear();
      picked.add(ride.id);
      return announce();
    }
    if (target.kind === 'move') return move(p, e);
    const men = chosen(), ids = men.map((u) => u.id);
    if (target.kind === 'blast') {
      // Only the gunners picked out fire on scenery.
      ids.forEach((id) => Sim.shootAt(state, id, target.spot));
      sound('order');
      view.showOrder('attack', target.spot);
      return say(`${NAMES[gunners(men)[0].kind]}: taking aim.`);
    }
    // Men who can hit him fire from where they stand, keeping their cover.
    // The others move up only as far as they need to.
    const able = (ids.length ? ids : [undefined]).filter((id) => Sim.engage(state, target.id, id));
    view.showFlag(null);
    sound('order');
    if (!able.length) return say(BOUNCES);
    view.flashSight(target.id, target.kind);
    view.showOrder('attack', target.id);
    if (target.kind !== 'far') return undefined;
    const who = ids.length ? calling(men) : 'Leader';
    const enemy = anyone(target.id);
    const tooClose = (u) => Math.hypot(u.x - enemy.x, u.z - enemy.z) < (Sim.STATS[u.kind].min || 0);
    return say(men.length && men.every(tooClose) ? `${who}: too close! Backing off.` : `${who}: moving into range.`);
  }

  // Every green soldier of one kind who is on screen.
  function allOf(kind) {
    const r = canvas.getBoundingClientRect();
    const seen = view.unitsIn({ x: r.left, y: r.top }, { x: r.right, y: r.bottom }, 'green');
    return state.units.filter((u) => seen.includes(u.id) && u.kind === kind && u.order !== 'held').map((u) => u.id);
  }

  // The picked men go to the spot, or else the leader; with `run`, without
  // stopping to fight on the way.
  function move(p, e, run = false) {
    if (!run) lastMove = { p, x: e.clientX, y: e.clientY, time: e.timeStamp };
    const ids = chosen().map((u) => u.id);
    // Nobody stirs while paused, so a flag shows where they will go.
    view.showFlag(frozen ? p : null);
    if (ids.length) Sim.command(state, 'move', p, ids, run);
    else Sim.moveLeader(state, p, run);
    view.showOrder('move', p);
    if (run) say('At the double!');
    return sound('order');
  }

  // Stands the battle still, with the map and the orders still live.
  function freeze(on) {
    frozen = on;
  }

  function arm() {
    armed = true;
    laying = false;
    say(`${click()} the ground to choose where to attack.`);
  }

  function armBridge() {
    if (!Sim.canBridge(state)) {
      return say(`A bridge section takes ${Sim.BRIDGE_COST} logs; you have ${state.logStock}. Walk over loose logs to collect them.`);
    }
    armed = false;
    laying = true;
    return say(`${click()} water beside a bank or bridge to lay a section.`);
  }

  function layAt(p) {
    const man = Sim.layBridge(state, Sim.idx(p.x, p.z), chosen().map((u) => u.id));
    if (!man) return say('A section goes on water, beside a bank or another section.');
    sound('order');
    say(`${NAMES[man.kind]}: laying a section.`);
    laying = Sim.canBridge(state);
    if (!laying) view.showCursor(null);
    return undefined;
  }

  function paint(p) {
    if (!p) return;
    const i = Sim.idx(p.x, p.z), x = Math.floor(p.x) + 0.5, z = Math.floor(p.z) + 0.5;
    if (i === lastPainted) return;
    lastPainted = i;
    const here = state.units.filter((u) => Sim.idx(u.x, u.z) === i);
    const parked = state.vehicles.filter((v) => Math.hypot(v.x - x, v.z - z) < 1.3);
    if (tool === 'erase') {
      for (const c of Sim.remove(state, i)) view.setProp(c, null);
      state.logs = state.logs.filter((l) => Sim.idx(l.x, l.z) !== i);
      for (const u of here.filter((u) => u.kind !== 'leader')) {
        view.removeUnit(u.id);
        state.units.splice(state.units.indexOf(u), 1);
      }
      for (const v of parked) {
        view.removeVehicle(v.id);
        state.vehicles.splice(state.vehicles.indexOf(v), 1);
      }
      return;
    }
    if (tool === 'vehicle') {
      const [team, kind] = VEHICLE_CHOICES[choice], spot = { kind, x: Math.round(p.x), z: Math.round(p.z) };
      const clear = state.units.every((u) => Math.hypot(u.x - spot.x, u.z - spot.z) > 1.6)
        && state.vehicles.every((v) => Math.hypot(v.x - spot.x, v.z - spot.z) >= 2);
      if (clear && spot.x > 0 && spot.z > 0 && Vehicles.drivable(state, spot, spot.x, spot.z)) {
        view.addVehicle(Vehicles.add(state, team, kind, spot.x, spot.z));
      }
      return;
    }
    if (here.length || parked.length || !Sim.walkable(state, x, z)) return;
    if (UNIT_TOOLS[tool]) {
      view.addUnit(Sim.addUnit(state, ...UNIT_TOOLS[tool], x, z));
    } else if (tool === 'chief') {
      const leader = Sim.leaderOf(state);
      leader.x = x;
      leader.z = z;
    } else {
      const type = turned && Sim.FOOTPRINT[`${tool}_side`] ? `${tool}_side` : tool;
      for (const c of Sim.place(state, i, type) || []) view.setProp(c, state.props[c]);
    }
  }

  function toggleTurn() {
    turned = !turned;
    $('turn').classList.toggle('on', turned);
    say(turned ? 'Buildings now go down side on.' : 'Buildings now go down front on.');
  }

  function setTool(name) {
    // Picking the vehicle tool again steps to the next vehicle.
    if (name === 'vehicle' && tool === 'vehicle') choice = (choice + 1) % VEHICLE_CHOICES.length;
    tool = name;
    for (const b of $('tools').children) b.classList.toggle('on', b.dataset.tool === name);
    const button = $('tools').querySelector('[data-tool="vehicle"]');
    if (button) button.innerHTML = `<kbd>v</kbd> ${VEHICLE_CHOICES[choice][2]}`;
  }

  // The palette for the kind of ground being built on.
  function showTools(theme) {
    tools = toolsFor(theme);
    $('tools').replaceChildren(...tools.map((entry, i) => {
      const [name, label] = entry;
      const b = document.createElement('button');
      b.dataset.tool = name;
      b.innerHTML = `<kbd>${toolKey(entry, i)}</kbd> ${label}`;
      b.onclick = () => setTool(name);
      return b;
    }));
    $('turn').hidden = !settingOf(theme).sideOn;
    setTool(tools.some(([name]) => name === tool) ? tool : 'friend');
  }

  const canvas = $('game');
  let hover = null; // where the pointer is over the map, in client coordinates

  // Whether a finger is on nothing it could mean, so may have just missed a man.
  const offTarget = (at) => !view.unitAt(at.x, at.y, 'green') && !view.unitAt(at.x, at.y, 'tan')
    && !view.vehicleAt(at.x, at.y) && !(gunners(chosen()).length && view.sceneryAt(at.x, at.y));

  // The tan man or vehicle meant by a press. A finger may just miss him.
  function enemyAt(at, finger) {
    const on = view.unitAt(at.x, at.y, 'tan');
    if (on || !finger || !offTarget(at)) return on;
    return view.unitNear(at.x, at.y, SNAP, 'tan');
  }

  // Whether anyone among `men` can hit the enemy from where he is: 'fire' or 'far'.
  // A jeep fires through its riflemen.
  const sightOn = (men, enemy) => (men.some((u) => u.alive
    && Sim.canHit(state, u.kind === 'jeep' ? { ...u, kind: 'rifle' } : u, enemy)) ? 'fire' : 'far');

  // What is under the pointer: something to shoot, or else plain ground.
  function aim(at, finger) {
    const id = enemyAt(at, finger), leader = Sim.leaderOf(state);
    const enemy = id && anyone(id);
    const men = chosen(), shooters = men.length ? men : [leaderRide() || leader];
    if (!enemy || !shooters.some((u) => u.alive)) {
      // With a gunner picked, scenery is a target too.
      const spot = gunners(men).length && !view.unitAt(at.x, at.y, 'green') && view.sceneryAt(at.x, at.y);
      return spot ? { kind: 'blast', spot } : { kind: 'move' };
    }
    return { kind: sightOn(shooters, enemy), id };
  }

  function updateSight() {
    // Once the battle is decided the ordinary pointer comes back over the map.
    document.body.classList.toggle('over', !!state.over);
    if (mode !== 'play' || state.over) return view.showSight(null);
    const leader = Sim.leaderOf(state);
    const over = hover && (armed || laying ? { kind: 'move' } : aim(hover));
    const kind = over && over.kind === 'blast' ? 'fire' : over && over.kind;
    view.showSight(hover, kind, (kind === 'fire' && over.id) || (leader.alive && leader.focus));
  }

  // An order being aimed goes to the spot. False if none is.
  function deliver(at, p) {
    if (laying) layAt(p);
    else if (armed) {
      const enemy = enemyAt(at, at.finger);
      if (enemy) attack(enemy);
      else order('attack', p);
    } else return false;
    return true;
  }

  function startPainting(p) {
    painting = true;
    lastPainted = -1;
    paint(p);
  }

  // The middle of the first two fingers, and how far apart they are.
  function between() {
    const [a, b] = [...fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.max(40, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  // Two fingers drag the ground along, and part or close to zoom.
  function lookAbout() {
    if (!pinch || fingers.size < 2) return;
    const now = between();
    if (pinch.panning || dragged(pinch, now)) {
      follow = false;
      view.scroll(now.x - pinch.x, now.y - pinch.y);
      Object.assign(pinch, { x: now.x, y: now.y, panning: true });
    }
    const spread = now.apart / pinch.apart;
    if (spread >= SPREAD || spread <= 1 / SPREAD) {
      view.zoomStep(spread > 1 ? 1 : -1, now);
      pinch.apart = now.apart;
    }
  }

  // In battle a finger held still shows a ring, and then draws a box as it drags.
  // When building it paints instead.
  function noticeHold() {
    if (!press?.finger || press.held || press.moved) return;
    if (mode !== 'build' && (mode !== 'play' || state.over)) return;
    if (performance.now() - press.time < HOLD) return;
    press.held = true;
    view.showHold(press);
    sound('clack');
  }

  // A finger moved far enough draws that box or paints, or else takes the ground
  // with it. Either way it is no longer a tap.
  function dragFinger(to) {
    noticeHold();
    if (!press.moved && !dragged(press, to)) return;
    view.showHold(null);
    let cursor = null;
    if (press.held && mode === 'build') {
      if (!painting) startPainting(press.p);
      cursor = view.pick(to.x, to.y);
      paint(cursor);
    } else if (press.held) view.showBox(press, to);
    else {
      const last = press.last || press;
      follow = false;
      view.scroll(to.x - last.x, to.y - last.y);
    }
    Object.assign(press, { moved: true, last: to });
    hover = null;
    view.showCursor(cursor);
  }

  // A finger does nothing until it lifts, in case it drags or a second one joins it.
  function fingerDown(e) {
    if (e.isPrimary) { // the first one down: forget any whose lifting never arrived
      fingers.clear();
      pinch = null;
    }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) {
      // Looking around, so not an order, a box or a brush stroke.
      dropPress();
      painting = false;
      hover = null;
      view.showCursor(null);
      pinch = { ...between(), finger: true, panning: false };
      return;
    }
    const p = view.pick(e.clientX, e.clientY);
    if (mode === 'play' || (mode === 'build' && p)) press = { x: e.clientX, y: e.clientY, p, finger: true, time: performance.now() };
  }

  function fingerUp(e) {
    lookAbout();
    fingers.delete(e.pointerId);
    if (pinch || !press) {
      painting = false;
      if (!fingers.size) pinch = null;
      return;
    }
    const at = { x: e.clientX, y: e.clientY };
    dragFinger(at); // a quick flick may lift before it is seen to move
    painting = false;
    const from = press;
    if (mode === 'build') {
      dropPress();
      if (!from.moved) {
        startPainting(from.p);
        painting = false;
      }
    } else if (mode !== 'play' || state.over) dropPress();
    else if (from.moved) {
      dropPress();
      if (from.held) boxIn(from, at);
    } else if (armed || laying) {
      dropPress();
      if (from.p) deliver(from, from.p);
    } else release(e); // held and let go again, it is still a tap
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerleave', () => { hover = null; });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return fingerDown(e);
    const p = view.pick(e.clientX, e.clientY);
    if (!p) return;
    if (mode === 'build') startPainting(p);
    else if (mode === 'play' && !state.over) {
      // Control-click is a Mac's other right click.
      if (e.button === 2 || (e.button === 0 && e.ctrlKey)) letGo();
      else if (e.button !== 0) return;
      else if (!deliver({ x: e.clientX, y: e.clientY }, p)) press = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pinch) return;
    hover = { x: e.clientX, y: e.clientY };
    const p = view.pick(e.clientX, e.clientY);
    if (mode === 'build') {
      view.showCursor(p);
      if (painting) paint(p);
    } else view.showCursor(armed || laying ? p : null);
  });
  window.addEventListener('pointermove', (e) => {
    const to = { x: e.clientX, y: e.clientY };
    if (fingers.has(e.pointerId)) {
      fingers.set(e.pointerId, to);
      if (press?.finger && (mode === 'play' || mode === 'build')) dragFinger(to);
    }
    if (press && !press.finger && dragged(press, to)) view.showBox(press, to);
  });
  window.addEventListener('pointerup', (e) => {
    if (fingers.has(e.pointerId)) return fingerUp(e);
    painting = false;
    if (press && e.button === 0) release(e);
  });
  const dropPress = () => {
    press = null;
    view.showBox(null);
    view.showHold(null);
  };
  window.addEventListener('pointercancel', (e) => {
    fingers.delete(e.pointerId);
    if (!fingers.size) pinch = null;
    painting = false;
    dropPress();
  });
  window.addEventListener('blur', () => {
    fingers.clear();
    pinch = null;
    dropPress();
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const distance = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
    view.zoomBy(distance, e.timeStamp, e.ctrlKey); // browsers report a pinch as Ctrl + wheel
  }, { passive: false });
  // A pinch over the panel or a dialog would magnify the whole page, off the pixel grid.
  window.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari's own pinch

  // A finger or the mouse on a map looks there, and goes on looking while it is
  // dragged. An attack being aimed goes where it lifts instead. Held sideways,
  // where the minimap is small, a tap on it opens the big one.
  const sideways = window.matchMedia('(pointer: coarse) and (orientation: landscape) and (max-height: 500px)');
  let scrub = null; // the pointer now on a map
  const aimingAttack = () => mode === 'play' && armed && !state.over;
  // Where the map lies on a map canvas: a whole, even number of pixels to a tile,
  // in the middle. It starts at tile (x0, z0) and is w by d.
  function fit(canvas) {
    const [x0, z0, w, d] = state.bounds || [0, 0, Sim.W, Sim.H];
    const s = 2 * Math.floor(Math.min(canvas.width / w, canvas.height / d) / 2);
    return { x0, z0, w, d, s, left: Math.floor((canvas.width - w * s) / 2), top: Math.floor((canvas.height - d * s) / 2) };
  }
  function spotOn(map, e) {
    const r = map.getBoundingClientRect(), { x0, z0, w, d, s, left, top } = fit(map);
    const within = (value, low, size) => Math.min(low + size - 0.5, Math.max(low + 0.5, value));
    return {
      x: within(x0 + (((e.clientX - r.left) / r.width) * map.width - left) / s, x0, w),
      z: within(z0 + (((e.clientY - r.top) / r.height) * map.height - top) / s, z0, d),
    };
  }
  function lookTo(p) {
    follow = false;
    view.lookAt(p.x, p.z);
  }
  for (const map of [$('minimap'), $('bigMapCanvas')]) {
    const isBig = map.id === 'bigMapCanvas';
    map.addEventListener('pointerdown', (e) => {
      if (scrub && !e.isPrimary) return; // a second finger is left out
      scrub = { id: e.pointerId, x: e.clientX, y: e.clientY, finger: e.pointerType === 'touch', moved: false, opens: !isBig && sideways.matches };
      map.setPointerCapture(e.pointerId);
      if (!aimingAttack() && !scrub.opens) lookTo(spotOn(map, e));
    });
    map.addEventListener('pointermove', (e) => {
      if (scrub?.id !== e.pointerId) return;
      scrub.moved = scrub.moved || dragged(scrub, { x: e.clientX, y: e.clientY });
      if (aimingAttack() || (scrub.opens && !scrub.moved)) return;
      lookTo(spotOn(map, e));
      if (isBig) showBigMap(true);
    });
    map.addEventListener('pointerup', (e) => {
      if (scrub?.id !== e.pointerId) return;
      const { moved, opens } = scrub;
      scrub = null;
      if (opens && !moved) {
        if (mode === 'play' || mode === 'build') showBigMap(true);
        return;
      }
      if (aimingAttack()) {
        if (e.button === 0) order('attack', spotOn(map, e));
      } else if (isBig) lookTo(spotOn(map, e));
      if (isBig) showBigMap(false);
    });
    map.addEventListener('lostpointercapture', (e) => { if (scrub?.id === e.pointerId) scrub = null; });
  }
  $('bigClose').onclick = () => showBigMap(false);
  $('bigLeader').onclick = () => {
    follow = true;
    showBigMap(false);
  };
  $('bigAttack').onclick = () => {
    $('attack').click();
    showBigMap(true);
  };
  $('aim').onclick = letGo;

  window.addEventListener('keydown', (e) => {
    // A click beside the feedback box takes the keyboard from it, while it is still up.
    if (e.metaKey || e.ctrlKey || e.altKey || introMovie.open ||
        document.body.classList.contains('reporting')) return;
    const k = e.key.toLowerCase();
    if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    keys.add(k);
    if (k === 'm') {
      muted = !muted;
      showMute();
    }
    if (mode === 'help') return;
    if (k === 'b') mode === 'build' ? play() : build();
    else if (k === 'r' && mode !== 'build') restart();
    else if (k === ' ' && mode !== 'build') setMode(mode === 'paused' ? 'play' : 'paused');
    else if (k === 'c') follow = true;
    else if (k === 'escape') letGo();
    else if (mode === 'build' && k === 't') toggleTurn();
    else if (mode === 'build') {
      const found = tools.find((entry, i) => toolKey(entry, i) === k);
      if (found) setTool(found[0]);
    }
    else if (mode === 'play' && k === '1') order('follow');
    else if (mode === 'play' && k === '2') arm();
    else if (mode === 'play' && k === '3') order('defend');
    else if (mode === 'play' && k === '4') armBridge();
    else if (mode === 'play' && k === '5') getOut();
    else if (mode === 'play' && k === 'p' && !state.over) freeze(!frozen);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  // Phones let sound start only as a finger lifts, and may stop it again later.
  function wake() {
    if (!audio && window.AudioContext) audio = new AudioContext();
    if (audio && audio.state !== 'running') audio.resume();
  }
  window.addEventListener('pointerdown', wake);
  window.addEventListener('touchend', wake);

  function showMute() {
    $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  }

  // Keep buttons from holding focus, so Space always means pause.
  document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  const introMovie = $('introMovie'), introVideo = $('introVideo'), introChoice = $('introChoice');
  const introTap = $('introTap');
  let introAttempt = 0, introIsFirst = false;
  function introWasOffered() {
    try { return localStorage.getItem(INTRO_KEY) === '1'; }
    catch (error) {
      console.warn('Could not read the intro movie preference.', error);
      return false;
    }
  }
  function playIntro(attempt) {
    introTap.hidden = true;
    introVideo.play().catch((error) => {
      if (!introMovie.open || attempt !== introAttempt) return;
      // Sound needs a tap first. Ask for one rather than play it silently.
      if (error.name === 'NotAllowedError') {
        introTap.hidden = false;
        introTap.focus();
        return;
      }
      console.warn('Could not start the intro movie.', error);
      if (!introVideo.error) $('introStatus').textContent = 'Press Play to watch the movie, or close it to continue.';
    });
  }
  function showIntro(firstVisit) {
    keys.clear();
    introIsFirst = firstVisit;
    $('introOption').hidden = !firstVisit;
    $('introClose').textContent = firstVisit ? 'Skip intro' : mode === 'paused' ? 'Back to pause menu' : 'Close';
    $('introStatus').textContent = '';
    introVideo.preload = 'auto'; // so its first frame is there behind the button
    introVideo.currentTime = 0;
    introVideo.muted = muted;
    introMovie.showModal();
    playIntro(++introAttempt);
  }
  function showFirstIntro() {
    if (introWasOffered() || !introChoice.checked) return;
    try { localStorage.setItem(INTRO_KEY, '1'); }
    catch (error) { console.warn('Could not save the intro movie preference.', error); }
    showIntro(true);
  }
  introMovie.addEventListener('keydown', (event) => event.stopPropagation());
  introMovie.onclose = () => {
    if (introIsFirst) window.Stats?.intro(introVideo.error ? 'failed' : introVideo.ended ? 'watched' : 'skipped');
    introVideo.pause();
    if (mode === 'help') $('start').focus();
  };
  introVideo.onended = () => introMovie.close();
  introVideo.onerror = () => {
    if (introMovie.open) $('introStatus').textContent = 'The intro movie could not load. Close it to continue.';
  };
  introVideo.onplaying = () => { introTap.hidden = true; };
  introTap.onclick = () => playIntro(introAttempt);
  introChoice.onchange = () => { if (!introChoice.checked) introMovie.close(); };
  $('introClose').onclick = () => introMovie.close();
  $('watchIntro').onclick = $('replayIntro').onclick = () => showIntro(false);
  $('start').onclick = () => { setMode('play'); say(`${mission.title}. Keep your leader standing.`); };
  for (const entry of Missions.LIST) {
    const b = document.createElement('button');
    b.dataset.mission = entry.id;
    b.textContent = entry.name;
    b.title = entry.title;
    b.onclick = () => chooseMission(entry);
    $('missions').append(b);
  }
  function showMission() {
    for (const b of $('missions').children) b.classList.toggle('on', b.dataset.mission === mission.id);
    $('brief').textContent = mission.brief;
  }
  function chooseMission(entry) {
    if (entry === mission) return;
    mission = entry;
    try { localStorage.setItem(MISSION_KEY, mission.id); } catch (e) { /* ignore */ }
    showMission();
    load();
  }
  showMission();
  for (const [id, name] of PLACES) {
    const b = document.createElement('button');
    b.dataset.place = id;
    b.textContent = name;
    b.onclick = () => choosePlace(id);
    $('places').append(b);
  }
  function showPlace() {
    for (const b of $('places').children) b.classList.toggle('on', b.dataset.place === place);
  }
  function choosePlace(id) {
    if (id === place) return;
    place = id;
    try { localStorage.setItem(PLACE_KEY, place); } catch (e) { /* ignore */ }
    showPlace();
    level = newLevel();
    load();
  }
  showPlace();
  $('choose').onclick = $('home').onclick = $('mainMenu').onclick = home;
  $('helpButton').onclick = $('menuHelp').onclick = () => { if (mode === 'build' && !play()) return; showManual(true); setMode('help'); };
  // The start screen keeps to the basics; Help shows everything.
  function showManual(all) {
    $('manual').hidden = !all;
    $('basics').hidden = all;
    $('help').classList.toggle('all', all);
    $('more').textContent = all ? 'Basics' : 'All instructions';
  }
  $('more').onclick = () => showManual($('manual').hidden);
  const kindButtons = [...$('kinds').querySelectorAll('button')];
  for (const b of kindButtons) b.onclick = () => pickKind(b.dataset.kind);
  $('follow').onclick = () => mode === 'play' && order('follow');
  // With no right click, a second tap on an aiming button calls the order off.
  $('attack').onclick = () => mode === 'play' && (coarse.matches && armed ? letGo() : arm());
  $('defend').onclick = () => mode === 'play' && order('defend');
  $('out').onclick = () => mode === 'play' && getOut();
  // The pause menu. A phone has no keys for it, nor for what is in it.
  $('thaw').onclick = () => freeze(false);
  $('menuButton').onclick = () => mode === 'play' && !state.over && setMode('paused');
  $('resume').onclick = () => setMode('play');
  $('restartButton').onclick = restart;
  $('mute').onclick = () => { muted = !muted; showMute(); };
  showMute();
  $('buildButton').onclick = $('menuBuild').onclick = build;
  $('play').onclick = play;
  $('again').onclick = restart;
  $('rebuild').onclick = build;
  // A fresh battlefield, shown behind whichever screen asked for it.
  const newMap = () => { level = newLevel(); };
  $('shuffle').onclick = () => { newMap(); load(); };
  $('fresh').onclick = () => { newMap(); restart(); };
  $('defaults').onclick = () => { newMap(); build(); };
  $('mine').onclick = () => {
    const saved = savedLevel();
    if (!saved) return;
    level = saved;
    build();
  };
  $('mine').disabled = !savedLevel();
  $('turn').onclick = toggleTurn;
  $('clear').onclick = () => {
    for (const u of state.units.filter((u) => u.team === 'tan')) view.removeUnit(u.id);
    state.units = state.units.filter((u) => u.team !== 'tan');
    for (const v of state.vehicles.filter((v) => v.team === 'tan')) view.removeVehicle(v.id);
    state.vehicles = state.vehicles.filter((v) => v.team !== 'tan');
  };

  // Both maps are drawn in the game's palette and on whole pixels, so they stay sharp.
  const inks = (colours) => Object.fromEntries(Object.entries(colours).map(([name, hex]) => [name, View.css(hex)]));
  const INK = inks({
    out: 0x050503, white: 0xffffff, green: 0x9ccc50, idle: 0x668240, tan: 0xf0d4a0, lead: 0xffe040,
    log: 0xe0a05a, house: 0xa05830, alarm: 0xff1c14,
  });
  const GROUND = [0x2c3820, 0x6c5238, 0x3c6896, 0x8a6c48, 0x7a6844, 0x585448].map(View.css);
  // Scenery is kept dim, so that the men stand out against it.
  const PROPS = inks(Object.fromEntries(Kinds.where((s) => s.ink !== undefined).map((type) => [type, Kinds.SCENERY[type].ink])));

  // Draws the battlefield on `g`, as `fit` lays it.
  function drawMap(g) {
    const { x0, z0, w: wide, d: deep, s, left: inset, top: down } = fit(g.canvas);
    const box = (x, y, w, h, colour) => {
      g.fillStyle = colour;
      g.fillRect(x, y, w, h);
    };
    g.setTransform(1, 0, 0, 1, 0, 0);
    box(0, 0, g.canvas.width, g.canvas.height, INK.out);
    g.setTransform(1, 0, 0, 1, inset - x0 * s, down - z0 * s);
    const edged = (x, y, w, h, colour, ringed) => {
      if (ringed) box(x - 2, y - 2, w + 4, h + 4, INK.white);
      box(x - 1, y - 1, w + 2, h + 2, INK.out);
      box(x, y, w, h, colour);
    };
    const at = (thing) => [Math.round(thing.x * s), Math.round(thing.z * s)];
    const lawn = settingOf(state.theme).grass, grass = lawn !== undefined && View.css(lawn);
    for (let z = z0; z < z0 + deep; z++) {
      for (let x = x0; x < x0 + wide; x++) {
        const i = z * Sim.W + x, prop = state.props[i], ground = state.terrain[i];
        // Anything else standing is a building.
        box(x * s, z * s, s, s, prop ? PROPS[prop] || INK.house : grass && !ground ? grass : GROUND[ground]);
      }
    }
    for (const log of state.logs) {
      const [x, y] = at(log);
      box(x - s / 2, y - s / 2, s, s, INK.log);
    }
    // Vehicles are bigger blocks, hollow while nobody is in them.
    for (const v of state.vehicles) {
      const [x, y] = at(v);
      edged(x - 2 * s, y - 1.5 * s, 4 * s, 3 * s, v.team === 'tan' ? INK.tan : v.team ? INK.green : INK.idle, picked.has(v.id));
      if (!v.team) box(x - s, y - s / 2, 2 * s, s, INK.out);
    }
    const leader = Sim.leaderOf(state);
    for (const u of state.units) {
      if (!u.alive || u.aboard || u === leader) continue;
      const [x, y] = at(u);
      edged(x - s, y - s, 2 * s, 2 * s, u.team === 'green' ? INK.green : INK.tan, picked.has(u.id));
    }
    for (const m of Missions.markers(state)) {
      const goal = m.type === 'flag' ? m : state.units.find((u) => u.id === m.unit);
      if (!goal || goal.alive === false) continue;
      const [x, y] = at(goal), colour = m.team === 'tan' ? INK.tan : m.type === 'arrow' ? INK.lead : INK.green;
      edged(x, y - 6 * s, 2, 6 * s, INK.white);
      edged(x + 2, y - 6 * s, 4 * s, 3 * s, colour);
    }
    // The leader is a diamond, drawn after the rest so that they never hide him.
    const lead = leaderRide() || (leader.alive && leader);
    if (lead) {
      const [x, y] = at(lead), r = s + 3;
      const diamond = (size, colour) => {
        for (let n = -size; n <= size; n++) box(x - size + Math.abs(n), y + n, 2 * (size - Math.abs(n)) + 1, 1, colour);
      };
      diamond(r + 2, INK.out);
      diamond(r, INK.lead);
    }
    // Red corners round men who are being hit, blinking while the battle runs.
    if (mode !== 'play' || Math.floor(state.time * 3) % 2 === 0) {
      for (const alarm of alarms) {
        const [x, y] = at(alarm), r = 4 * s, arm = 2 * s + 1;
        for (const dx of [-1, 1]) {
          for (const dy of [-1, 1]) {
            const cx = x + dx * r, cy = y + dy * r;
            const flat = [cx - (dx > 0 ? arm : 0), cy - (dy > 0 ? 2 : 0), arm, 2];
            const tall = [cx - (dx > 0 ? 2 : 0), cy - (dy > 0 ? arm : 0), 2, arm];
            for (const [left, top, w, h] of [flat, tall]) box(left - 1, top - 1, w + 2, h + 2, INK.out);
            box(...flat, INK.alarm);
            box(...tall, INK.alarm);
          }
        }
      }
    }
    // The part in view: a white frame with a dark edge inside and out.
    const { width, depth } = view.extent();
    const [left, top] = at({ x: view.focus.x - width / 2, z: view.focus.z - depth / 2 });
    const w = Math.round(width * s), h = Math.round(depth * s);
    const frame = (inset, thick, colour) => {
      const x = left + inset, y = top + inset, across = w - 2 * inset, down = h - 2 * inset;
      box(x, y, across, thick, colour);
      box(x, y + down - thick, across, thick, colour);
      box(x, y, thick, down, colour);
      box(x + across - thick, y, thick, down, colour);
    };
    frame(-1, 1, INK.out);
    frame(0, 2, INK.white);
    frame(2, 1, INK.out);
  }

  const drawMinimap = () => drawMap(mini);
  const big = $('bigMapCanvas').getContext('2d');

  // Notes where green men and vehicles have just lost health.
  function watchForHits() {
    for (const thing of [...state.units, ...state.vehicles]) {
      if (thing.team !== 'green') continue;
      if (thing.hp < health.get(thing.id)) {
        const alarm = { x: thing.x, z: thing.z, until: state.time + 3 };
        const near = alarms.find((a) => Math.hypot(a.x - alarm.x, a.z - alarm.z) < 8);
        if (near) Object.assign(near, alarm);
        else alarms.push(alarm);
      }
      health.set(thing.id, thing.hp);
    }
    alarms = alarms.filter((a) => a.until > state.time);
  }

  // The big map is drawn a whole number of screen pixels to each of its own.
  function showBigMap(open) {
    const box = $('bigMap'), map = big.canvas;
    box.hidden = !open;
    if (!open) return;
    const ratio = window.devicePixelRatio || 1;
    const k = Math.max(1, Math.floor(Math.min(((window.innerWidth - 150) * ratio) / map.width, ((window.innerHeight - 8) * ratio) / map.height)));
    map.style.width = `${(map.width * k) / ratio}px`;
    map.style.height = `${(map.height * k) / ratio}px`;
    $('bigAttack').classList.toggle('on', armed);
    drawMap(big);
  }

  function updateHud() {
    const leader = Sim.leaderOf(state);
    const squad = state.units.filter((u) => u.alive && u.team === 'green' && u.kind !== 'leader' && u.order !== 'held');
    $('health').style.width = `${(100 * leader.hp) / leader.maxHp}%`;
    $('squad').textContent = squad.length;
    $('enemies').textContent = state.units.filter((u) => u.alive && u.team === 'tan').length
      + state.vehicles.filter((v) => v.alive && v.team === 'tan').length;
    $('attack').classList.toggle('on', armed);
    // For phones: what there is to pick of each kind, whether there is anything
    // to get out of, and what is being aimed.
    for (const b of kindButtons) {
      const men = ofKind(b.dataset.kind), count = men.filter((u) => u.kind !== 'leader').length;
      b.hidden = !count;
      b.lastElementChild.textContent = count;
      b.classList.toggle('on', allPicked(men));
    }
    const riding = leaderRide() || chosen().some((u) => u.vehicle && u.crew.length);
    document.body.classList.toggle('no-out', !riding);
    const aiming = mode === 'play' && !state.over && (armed ? 'Attack: tap the ground or the map.' : laying && 'Bridge: tap water by a bank.');
    $('aim').hidden = !aiming;
    if (aiming) $('aim').textContent = `${aiming} Tap here to cancel.`;
    $('thaw').hidden = !(frozen && mode === 'play' && !state.over);
    $('thaw').textContent = `Paused: give orders. ${click()} here to resume.`;
    if (state.over && !overSince) window.Stats?.ended(mission.id, state.over === 'win', state.time);
    // The verdict waits a moment, so that the last man is seen to fall.
    overSince = state.over ? overSince || performance.now() : 0;
    $('result').hidden = !state.over || mode === 'build' || mode === 'help' || performance.now() - overSince < 1800;
    $('resultText').textContent = state.verdict || (state.over === 'win' ? 'Tabletop secured!' : 'Your leader got knocked over.');
    const goals = mode === 'play' || mode === 'paused' ? Missions.status(state) : [];
    const objective = $('objective'), said = JSON.stringify(goals);
    objective.hidden = !goals.length;
    if (objective.dataset.said !== said) {
      objective.dataset.said = said;
      objective.replaceChildren(...goals.map(({ text, level }) => {
        const box = document.createElement('span');
        box.textContent = text;
        if (level) box.className = level;
        return box;
      }));
    }
    // Held sideways it goes at the right of the bottom bar.
    const home = $(sideways.matches ? 'kinds' : 'radioBay');
    if (objective.parentElement !== home) home[sideways.matches ? 'append' : 'prepend'](objective);
  }

  // What is left to draw goes behind a progress bar: drawn while playing, it makes
  // every frame drag, and zooming out stall. Art already drawn takes no time.
  function drawArt() {
    const start = performance.now();
    for (let n = 0; n < 200 && view.waiting() && performance.now() - start < 80; n++) view.prepare(40);
    const left = view.waiting();
    $('loadingDone').style.width = `${Math.max(0, Math.round(100 * (1 - left / loading)))}%`;
    if (!left) loading = 0;
    $('loadingBar').hidden = false;
    $('loading').hidden = !loading;
  }

  let last = performance.now(), pending = 0, hudClock = 0;
  function frame(now) {
    if (loading) drawArt();
    if (loading) {
      last = now;
      requestAnimationFrame(frame);
      return;
    }
    $('loading').hidden = true;
    lookAbout();
    noticeHold();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const right = (keys.has('d') || keys.has('arrowright')) - (keys.has('a') || keys.has('arrowleft'));
    const up = (keys.has('w') || keys.has('arrowup')) - (keys.has('s') || keys.has('arrowdown'));
    if ((right || up) && mode !== 'help') {
      follow = false;
      view.pan(right * dt, up * dt);
    }
    if (mode === 'play') {
      pending = frozen ? 0 : pending + dt;
      while (pending >= 1 / 30) {
        pending -= 1 / 30;
        Sim.step(state, 1 / 30);
      }
      for (const e of state.events.splice(0)) {
        view.onEvent(e);
        if (e.type === 'arrive') view.addUnit(e.unit);
        if (e.type === 'armour') view.addVehicle(e.vehicle);
        // Said once a battle: it is a lesson, and more would crowd out the radio.
        if (e.type === 'contact' && !state.warned) {
          state.warned = true;
          say(`Contact! ${click()} the ground again to push on, twice to run.`);
        }
        if (e.type === 'pinned' && !state.pinWarned) {
          state.pinWarned = true;
          say(`Pinned down! Wait for the fire to ease, or ${click().toLowerCase()} twice to run.`);
        }
        if (e.type === 'push') say('Here they come! The tan are on the move.');
        if (e.type === 'radio') {
          say(e.text);
          sound('order');
        }
        if (e.type === 'shot' || e.type === 'launch') sound('shot');
        if (e.type === 'boom' || e.type === 'collapse') sound('boom');
        if (e.type === 'load') sound('drop');
        if (e.type === 'thump') sound('thump');
        if (e.type === 'incoming') sound('whistle');
        if (e.type === 'collect') {
          sound('clack');
          const span = 2 * Sim.BRIDGE_COST; // the stream is two tiles wide
          if (state.logStock >= span && state.logStock - e.n < span) say('Enough logs to bridge the stream.');
        }
        if (e.type === 'bridging') say(`${NAMES[anyone(e.id).kind]}: laying a bridge.`);
        if (e.type === 'laid') {
          sound('clack');
          say('Bridge section laid.');
        }
        if (e.type === 'down' && e.team === 'green' && e.kind !== 'leader') say('Squad member down!');
        if (e.type === 'boarded') {
          // Whoever was picked is now the vehicle he sits in.
          const ride = state.vehicles.find((v) => v.id === e.id);
          if (ride && ride.crew.some((id) => picked.delete(id))) picked.add(ride.id);
          view.showSelection(chosen().map((u) => u.id));
          sound('clack');
        }
        if (e.type === 'wrecked') {
          picked.delete(e.id);
          view.showSelection(chosen().map((u) => u.id));
          sound('boom');
          say(`${e.team === 'tan' ? 'Tan' : 'Your'} ${NAMES[e.kind].toLowerCase()} is knocked out!`);
        }
      }
      const leader = Sim.leaderOf(state);
      if (follow && leader.alive) view.follow(leader.x, leader.z);
    }
    // Effects freeze while paused; unit placement still updates in build mode.
    view.sync(state, mode === 'play' && !frozen ? dt : 0);
    for (const noise of view.takeSounds()) sound(noise);
    view.showMarkers(Missions.markers(state), state.time);
    updateSight(); // enemies and the camera move under a still pointer
    view.render(mode === 'help'); // the start screen covers it, and nothing there moves
    view.prepare(mode === 'play' ? 3 : 14); // draw ahead more while nothing moves
    hudClock -= dt;
    if (hudClock <= 0) {
      hudClock = 0.1;
      watchForHits();
      updateHud();
      drawMinimap();
      // Turned upright, or with the battle over, the big map goes away.
      if (!$('bigMap').hidden) showBigMap(sideways.matches && !state.over);
    }
    requestAnimationFrame(frame);
  }

  // The logo shows the time of day it is now. The splash already has it, baked
  // ahead for the wait for the map, so the start screen copies it.
  function showLogo() {
    const baked = $('loadingLogo'), logo = $('logo');
    logo.width = baked.width;
    logo.height = baked.height;
    logo.getContext('2d').drawImage(baked, 0, 0);
  }
  showFirstIntro();
  showLogo();
  load();
  setMode('help');
  window.game = {
    get state() { return state; }, get mode() { return mode; }, view,
    // Pauses a running battle; call the result to carry on.
    hold() {
      if (mode !== 'play') return () => {};
      setMode('paused');
      return () => setMode('play');
    },
  };
  requestAnimationFrame(frame);
})();
