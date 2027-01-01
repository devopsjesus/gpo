// Input, game loop, HUD, sound and the screens. The editor's tools (builder.js),
// maps (maps.js) and intro movie (intro.js) are apart.
(function () {
  const Sim = window.Sim, Missions = window.Missions;
  const SAVE_KEY = 'go-play-outside-test-layout', MISSION_KEY = 'go-play-outside-test-mission';
  const PLACE_KEY = 'go-play-outside-test-place';
  const $ = (id) => document.getElementById(id);
  const view = View.create($('game'));
  const coarse = window.matchMedia('(pointer: coarse)'); // a phone or tablet
  const click = () => (coarse.matches ? 'Tap' : 'Click');

  // Where the battle is fought: the open field, or the backyard.
  const PLACES = Object.entries(Kinds.SETTINGS).map(([id, setting]) => [id, setting.name]);
  let place = 'field';
  try {
    const saved = localStorage.getItem(PLACE_KEY);
    if (Kinds.SETTINGS[saved]) place = saved;
  } catch (e) { /* storage may be unavailable for local files */ }
  const newLevel = (seed) => Sim.generate(seed, place === 'field' ? undefined : place);
  // `?map=123` in the address shows that battlefield again.
  const askedMap = Number(new URLSearchParams(location.search).get('map')) || undefined;

  let level = newLevel(askedMap), state, mode = 'help', armed = false, follow = true;
  let campaign = null; // the campaign level being played, or null for Quick Play
  // All sound, turned off and kept off like the clicks.
  const SOUND_KEY = 'go-play-outside-test-sound';
  let muted = false, audio = null;
  try {
    muted = localStorage.getItem(SOUND_KEY) === 'off';
  } catch (e) { /* storage may be unavailable for local files */ }
  // The blips of taps and orders, which the player may turn off and it is kept.
  const CLICKS_KEY = 'go-play-outside-test-clicks';
  let clicks = true;
  try {
    clicks = localStorage.getItem(CLICKS_KEY) !== 'off';
  } catch (e) { /* storage may be unavailable for local files */ }
  let laying = false; // choosing where to lay a bridge section
  let mission = Missions.LIST[0];
  try {
    mission = Missions.LIST.find((m) => m.id === localStorage.getItem(MISSION_KEY)) || mission;
  } catch (e) { /* storage may be unavailable for local files */ }
  let overSince = 0; // when the battle was decided
  const keys = new Set();
  const picked = new Set(); // ids of soldiers chosen to be ordered on their own
  let press = null; // where a left press began, in client coordinates, until it is let go
  const fingers = new Map(); // where each finger on the map is
  let pinch = null; // the middle and spread of two fingers, while they look around
  let loading = 0; // pieces of art a phone has to draw before going on
  let barFrom = 0; // the share of the progress bar filled before those
  let opening = false; // drawing a campaign battle's ground, piece by piece
  let frozen = false; // paused to give orders
  let lastPick = { id: null, time: 0 }; // to tell a double click
  let lastMove = null; // where the ground was last tapped, to tell a double tap
  const DRAG = 8; // pixels the mouse moves before a press is a drag
  const WOBBLE = 12; // the same for a finger, which is less steady
  const SNAP = 16; // CSS pixels a finger may miss a man by and still mean him
  const SPREAD = 1.4; // how much two fingers part or close for one zoom step
  const DOUBLE = 400; // milliseconds between the clicks of a double click
  const HOLD = 350; // milliseconds a finger or button rests before dragging draws a box
  const NAMES = Object.fromEntries(Object.entries(Kinds.UNITS).map(([kind, { name }]) => [kind, name]));
  const BOUNCES = 'Bullets bounce off armour. Use a bazooka, mortar, grenade or tank.';
  // Those of the men who can blow up scenery.
  const gunners = (men) => men.filter((u) => Kinds.UNITS[u.kind].breaks);
  const builder = window.Builder({ view, board: () => state, say });
  // Level 0, Setting Up, run before mission 1 while the Tutorial box is ticked.
  const SETUP = window.Levels.TUTORIAL.id;
  const lesson = window.Lesson({ view, skip: () => graduate() });
  const did = (action) => { if (mode === 'play' && state.lesson) window.Tutorial.did(state, action); };
  let carried = null; // what has been learned, when level 0 starts again
  let waited = 0, shout = 0; // seconds since level 0 was decided, and left of its shout
  const DECIDED = 2.5, SHOUTED = 4;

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
    // Taps and orders blip; a double tap ends on a higher note.
    const click = kind === 'order' || kind === 'double' || kind === 'clack';
    if (click && !clicks) return;
    const now = audio.currentTime;
    // Plastic on plastic: 'drop' is a round rattling down a mortar tube.
    if (kind === 'thump' || kind === 'whistle' || kind === 'knock' || kind === 'fall' || kind === 'drop') return ToySounds.play(audio, kind);
    const gain = audio.createGain();
    gain.connect(audio.destination);
    if (click) {
      const o = audio.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(kind === 'clack' ? 190 : 420, now);
      o.frequency.setValueAtTime({ order: 630, double: 840, clack: 110 }[kind], now + 0.06);
      gain.gain.setValueAtTime(0.03, now);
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
    state = campaign ? window.Levels.state(campaign) : Sim.createState(level);
    if (campaign === SETUP) state.lesson = carried ? { ...carried, step: null, said: null, stopped: 0 } : window.Tutorial.create();
    carried = null;
    waited = shout = 0;
    builder.showTools(state.theme);
    $('log').replaceChildren(); // the last battle's radio
    document.body.classList.remove('over'); // at once, for whatever is laid out now
    if (playing && !campaign) Missions.setup(state, mission.id);
    document.body.classList.toggle('campaign', !!campaign);
    $('brief').textContent = state.mission?.error || mission.brief;
    $('start').disabled = !!state.mission?.error;
    view.reset(state);
    story.reset();
    if (audio) ToySounds.quiet(audio);
    loading = 0;
    picked.clear();
    armed = false;
    laying = false;
    freeze(false);
    follow = true;
    maps.reset();
    const leader = Sim.leaderOf(state);
    // A fort is looked at as a whole, and the view stays on it.
    const fort = state.mission?.id === 'hold' && !state.mission.error && state.mission.home;
    if (fort) {
      follow = false;
      view.lookAt(fort.x, fort.z);
    } else view.lookAt(leader.x + 3, leader.z - 2);
  }

  // What the visit counts call the battle being fought.
  const playing = () => (campaign ? `campaign-${window.Levels.numberOf(campaign)}` : mission.id);

  // With `drawn` of the progress bar already filled.
  function setMode(next, drawn = 0) {
    mode = next;
    document.body.dataset.mode = next;
    // Once for each battle, however often it is paused and taken up again.
    if (next === 'play' && !state.counted) {
      state.counted = true;
      window.Stats?.started(playing(), state.theme || 'field');
    }
    view.showCursor(null);
    view.showFlag(null);
    armed = false;
    laying = false;
    $('bigMap').hidden = true;
    // A phone finishes drawing the map before the battle, which has usually been
    // done behind the start screen. Anyone waits for the figures of fallen men.
    loading = next === 'play' && (coarse.matches || !window.CasualtyFrames) ? view.waiting() : 0;
    barFrom = drawn;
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
    if (campaign) return;
    load(false);
    unbuilt = JSON.stringify(Sim.serialize(state));
    setMode('build');
    say('Build mode: everything is paused.');
  }

  // The start screen, keeping anything changed in the editor. An untouched board
  // is not saved over the player's own battle.
  function home() {
    let saved = false;
    if (mode === 'build') {
      const built = Sim.serialize(state);
      if (JSON.stringify(built) !== unbuilt) {
        level = built;
        saveLevel();
        saved = true;
      }
    }
    campaign = null;
    load();
    if (saved) say('Layout saved.');
    setMode('help');
    menu.show('menu');
  }

  function showProgress(done) {
    $('loadingDone').style.width = `${Math.round(100 * done)}%`;
    $('loadingBar').hidden = false;
    $('loading').hidden = false;
  }

  // A campaign level, from the menu. A phone takes a few seconds to draw a big
  // yard, so it is drawn a piece a frame, with a progress bar, and the figures
  // left after it fill the rest of the bar.
  const GROUND = 0.9;
  function openCampaign(id) {
    campaign = id;
    opening = true;
    showProgress(0);
    const pieces = view.paintGround(window.Levels.state(campaign));
    const next = () => requestAnimationFrame(() => setTimeout(() => {
      const { value, done } = pieces.next();
      if (!done) {
        showProgress(GROUND * value);
        return next();
      }
      load();
      opening = false;
      setMode('play', GROUND);
      return story.brief(campaign);
    }));
    next();
  }

  // The campaign's progress, or a new player's where storage is blocked. What
  // cannot be saved is still kept for this visit.
  let kept = window.Campaign.fresh(), unsaved = false;
  function progress() {
    if (!unsaved) {
      try { kept = window.Campaign.load(localStorage); } catch (e) { /* storage may be unavailable for local files */ }
    }
    return kept;
  }
  // False if it could not be saved, so that the player can be told.
  function keepProgress(next) {
    kept = next;
    try { unsaved = !window.Campaign.save(localStorage, next); } catch (e) { unsaved = true; }
    return !unsaved;
  }

  // Level 0 done with, finished or skipped: mission 1 follows.
  function graduate() {
    keepProgress(window.Campaign.taught(progress()));
    menu.refresh(); // the Tutorial box unticks
    state.lesson = null;
    openCampaign(window.Levels.levelFor(1));
  }

  // Level 0's nudge and arrow, and how it ends.
  function teach(dt) {
    const taught = state.lesson;
    if (!taught || mode !== 'play' || story.reading) {
      lesson.say('');
      return lesson.point(null);
    }
    if (state.over) {
      lesson.point(null);
      if (!waited) say(state.over === 'win' ? state.verdict : 'Set them up again!');
      waited += dt;
      if (state.over === 'win') {
        lesson.say(`${state.verdict} Tutorial's unticked now.`, false);
        if (waited < DECIDED) return undefined;
        window.Stats?.learned();
        return graduate();
      }
      lesson.say('Set them up again!');
      if (waited < DECIDED) return undefined;
      carried = taught;
      load();
      setMode('play');
      shout = SHOUTED;
      return undefined;
    }
    window.Tutorial.step(state, frozen || $('helpDialog').open ? 0 : dt);
    shout -= dt;
    const text = window.Tutorial.line(state, !coarse.matches);
    // Each line goes to the radio once, though the strip may come back to it.
    taught.said = taught.said || new Set();
    if (!taught.said.has(taught.step)) {
      taught.said.add(taught.step);
      say(text);
    }
    lesson.say(shout > 0 ? 'Set them up again!' : text);
    return lesson.point($('bigMap').hidden ? window.Tutorial.target(state, picked) : null);
  }

  function restart() {
    load();
    setMode('play');
    if (campaign) story.brief(campaign);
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

  // Shows who is picked out and says so, with `blip`.
  function announce(blip = 'order') {
    const men = chosen();
    view.showSelection(men.map((u) => u.id));
    sound(blip);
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
    if (chosen().length) did('box');
    return true;
  }

  // For the buttons along the bottom: those of a kind who can be picked,
  // wherever they are. A man who has climbed aboard is picked as his vehicle, so
  // a crewed one of ours is a kind of its own.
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
    did('buttons');
    if (allPicked(men)) return tapAgain();
    picked.clear();
    men.forEach((u) => picked.add(u.id));
    return announce();
  }

  // A click or tap in battle that went nowhere: acts on what is under it.
  function tap(from, e) {
    const to = { x: e.clientX, y: e.clientY };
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

  // Letting go of picked men calls them back to following, except any told to
  // Hold, who stay where they are.
  function rejoin() {
    const back = chosen().filter((u) => u.kind !== 'leader' && !u.stay && u.order !== 'follow' && (!u.vehicle || u.crew.length));
    if (back.length && mode === 'play' && !state.over) Sim.command(state, 'follow', null, back.map((u) => u.id));
  }

  function deselect() {
    rejoin();
    picked.clear();
    view.showSelection([]);
  }

  // Clicking or tapping a picked man again lets them all go.
  function tapAgain() {
    deselect();
    did('letgo');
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
    if (!aiming) {
      deselect();
      did('letgo');
    }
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
    if (name === 'follow') did('follow');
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
    did('attack');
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
      if (soldier.order === 'held') return rescue(p) || move(p, e);
      const twice = lastPick.id === own && e.timeStamp - lastPick.time < DOUBLE;
      lastPick = { id: own, time: e.timeStamp };
      if (!twice && picked.has(own)) return tapAgain();
      picked.clear();
      for (const id of twice ? allOf(soldier.kind) : [own]) picked.add(id);
      if (chosen().length) did('pick');
      return announce(twice ? 'double' : 'order');
    }
    const ride = target.kind === 'move' && view.vehicleAt(at.x, at.y);
    if (ride && ride.team !== 'tan') {
      if (climbIn(ride)) return undefined;
      if (!ride.crew.length) return say('There is no room in it for him.');
      if (picked.has(ride.id)) return tapAgain();
      picked.clear();
      picked.add(ride.id);
      return announce();
    }
    if (target.kind === 'move') return rescue(p) || move(p, e);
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
    did('attack');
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

  // In the rescue of campaign mission 1, a tap on the fork, the watering can or
  // the dog house means more than a move: the leader and the whole squad go.
  function rescue(p) {
    const to = state.ladder && window.Ladder.tap(state, p);
    if (!to) return false;
    deselect();
    const squad = state.units.filter((u) => u.alive && u.team === 'green' && u.kind !== 'leader' && u.order !== 'held');
    Sim.moveLeader(state, to);
    if (squad.length) Sim.command(state, 'follow', null, squad.map((u) => u.id));
    view.showOrder('move', to);
    sound('order');
    return true;
  }

  // The picked men go to the spot, or else the leader; with `run`, without
  // stopping to fight on the way.
  function move(p, e, run = false) {
    if (!run) lastMove = { p, x: e.clientX, y: e.clientY, time: e.timeStamp };
    const ids = chosen().map((u) => u.id);
    // Nobody stirs while paused, so a flag shows where they will go.
    view.showFlag(frozen ? p : null);
    // Men stopped to fight on the way, sent on again.
    if (state.units.some((u) => u.alive && u.team === 'green' && u.order === 'move' && u.halted)) did('push');
    if (run) did('run');
    else did(ids.length ? 'send' : 'march');
    if (ids.length) Sim.command(state, 'move', p, ids, run);
    else Sim.moveLeader(state, p, run);
    view.showOrder('move', p);
    if (run) say('At the double!');
    return sound(run ? 'double' : 'order');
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
      did('drag');
    }
    const spread = now.apart / pinch.apart;
    if (spread >= SPREAD || spread <= 1 / SPREAD) {
      view.zoomStep(spread > 1 ? 1 : -1, now);
      pinch.apart = now.apart;
      did('pinch');
    }
  }

  // In battle a finger or button held still shows a ring, and then draws a box as
  // it drags. When building it paints instead.
  function noticeHold() {
    if (!press || press.held || press.moved) return;
    if (mode !== 'build' && (mode !== 'play' || state.over)) return;
    if (performance.now() - press.time < HOLD) return;
    press.held = true;
    view.showHold(press);
    sound('clack');
  }

  // A finger or button moved far enough draws that box or paints, or else takes
  // the ground with it. Either way it is no longer a tap.
  function dragPress(to) {
    noticeHold();
    if (!press.moved && !dragged(press, to)) return;
    view.showHold(null);
    let cursor = null;
    if (press.held && mode === 'build') {
      if (!builder.painting) builder.start(press.p);
      cursor = view.pick(to.x, to.y);
      builder.paint(cursor);
    } else if (press.held) view.showBox(press, to);
    else {
      const last = press.last || press;
      follow = false;
      view.scroll(to.x - last.x, to.y - last.y);
      canvas.classList.add('panning');
      did('drag');
    }
    Object.assign(press, { moved: true, last: to });
    // The game's own sight stays on the mouse, except while the ground is moved.
    if (press.finger || !press.held) hover = null;
    view.showCursor(cursor);
  }

  // A press does nothing until it lifts, in case it drags.
  function startPress(e, finger) {
    const p = view.pick(e.clientX, e.clientY), shift = !finger && e.shiftKey;
    // With Shift a drag boxes or paints at once.
    if (mode === 'play' || (mode === 'build' && p)) press = { x: e.clientX, y: e.clientY, p, finger, shift, held: shift, time: performance.now() };
  }

  function lift(e) {
    const at = { x: e.clientX, y: e.clientY };
    dragPress(at); // a quick flick may lift before it is seen to move
    builder.stop();
    const from = press;
    dropPress();
    if (mode === 'build') {
      if (!from.moved) {
        builder.start(from.p);
        builder.stop();
      }
    } else if (mode !== 'play' || state.over) return;
    else if (from.moved) {
      if (from.held) boxIn(from, at, from.shift);
    } else if (armed || laying) {
      if (from.p) deliver(from, from.p);
    } else tap(from, e); // held and let go again, it is still a tap
  }

  // A second finger may join the first, to look around.
  function fingerDown(e) {
    if (e.isPrimary) { // the first one down: forget any whose lifting never arrived
      fingers.clear();
      pinch = null;
    }
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size > 1) {
      // Looking around, so not an order, a box or a brush stroke.
      dropPress();
      builder.stop();
      hover = null;
      view.showCursor(null);
      pinch = { ...between(), finger: true, panning: false };
      return;
    }
    startPress(e, true);
  }

  function fingerUp(e) {
    lookAbout();
    fingers.delete(e.pointerId);
    if (pinch || !press) {
      builder.stop();
      if (!fingers.size) pinch = null;
      return;
    }
    lift(e);
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerleave', () => { hover = null; });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return fingerDown(e);
    // Control-click is a Mac's other right click.
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
      if (mode === 'play' && !state.over) letGo();
    } else if (e.button === 0) startPress(e, false);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pinch) return;
    hover = { x: e.clientX, y: e.clientY };
    const p = view.pick(e.clientX, e.clientY);
    view.showCursor(mode === 'build' || armed || laying ? p : null);
  });
  window.addEventListener('pointermove', (e) => {
    const to = { x: e.clientX, y: e.clientY };
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, to);
    else if (press?.finger) return;
    if (press && (mode === 'play' || mode === 'build')) dragPress(to);
  });
  window.addEventListener('pointerup', (e) => {
    if (fingers.has(e.pointerId)) return fingerUp(e);
    builder.stop();
    if (press && !press.finger && e.button === 0) lift(e);
  });
  const dropPress = () => {
    press = null;
    canvas.classList.remove('panning');
    view.showBox(null);
    view.showHold(null);
  };
  window.addEventListener('pointercancel', (e) => {
    fingers.delete(e.pointerId);
    if (!fingers.size) pinch = null;
    builder.stop();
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
    did('pinch');
  }, { passive: false });
  // A pinch over the panel or a dialog would magnify the whole page, off the pixel grid.
  window.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault()); // Safari's own pinch

  // The minimap and the big map, pressed to look about or send an attack.
  const maps = window.Maps({
    view, order, dragged, leaderRide, looked: () => did('map'),
    follow: (on) => { follow = on; },
    game: { get state() { return state; }, get mode() { return mode; }, get armed() { return armed; }, picked },
  });
  $('aim').onclick = letGo;

  window.addEventListener('keydown', (e) => {
    // A click beside the feedback box takes the keyboard from it, while it is still up.
    if (e.metaKey || e.ctrlKey || e.altKey || intro.movie.open ||
        document.body.classList.contains('reporting')) return;
    const k = e.key.toLowerCase();
    if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    keys.add(k);
    if (k === 'm') toggleMute();
    if (mode === 'help') return;
    if (k === 'b') mode === 'build' ? play() : build();
    else if (k === 'r' && mode !== 'build') restart();
    else if (k === ' ' && mode !== 'build') setMode(mode === 'paused' ? 'play' : 'paused');
    else if (k === 'c') follow = true;
    else if (k === 'escape') letGo();
    else if (mode === 'build') builder.key(k);
    else if (mode === 'play' && k === '1') order('follow');
    else if (mode === 'play' && k === '2') arm();
    else if (mode === 'play' && k === '3') order('defend');
    else if (mode === 'play' && k === '4') armBridge();
    else if (mode === 'play' && k === '5') getOut();
    else if (mode === 'play' && k === 'p' && !state.over) freeze(!frozen);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  // iOS lets sound start only as a finger lifts, so it is made and started then,
  // ahead of whatever that lift orders: one made as the finger lands may never
  // be heard. Nor may one iOS has interrupted, so that one is made afresh.
  function wake() {
    if (!window.AudioContext) return;
    if (audio?.state === 'interrupted') hush();
    if (!audio) {
      audio = new AudioContext();
      // A moment of silence, which some phones want to hear first.
      const silence = audio.createBufferSource();
      silence.buffer = audio.createBuffer(1, 1, 22050);
      silence.connect(audio.destination);
      silence.start();
    }
    if (audio.state !== 'running') audio.resume();
  }
  window.addEventListener('pointerup', wake, true);
  window.addEventListener('touchend', wake, true);
  // A phone locked, or left for another app, can come back silent while still
  // saying that it plays, so the sound is closed as the page is hidden and made
  // afresh at the next touch.
  function hush() {
    audio?.close();
    audio = null;
  }
  // Leaving the app also opens the pause menu, so the battle waits for the
  // player. The notebook and Help hold it already.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    hush();
    if (mode === 'play' && !opening && !state.over && !story.reading && !$('helpDialog').open) setMode('paused');
  });
  window.addEventListener('pagehide', hush);

  const story = window.Story({
    say,
    replay: () => restart(),
    next: (id) => openCampaign(id),
    leave: () => home(),
    fanfare(voice) {
      const loud = audio && !muted;
      const length = ToySounds.fanfare(loud ? audio : null);
      if (loud && voice) ToySounds.speak(audio, voice);
      keepProgress(window.Campaign.won(progress(), window.Levels.numberOf(campaign)));
      return length;
    },
    word: () => ({ word: window.Campaign.wordFor(progress().reached), kept: !unsaved }),
  });

  function showMute() {
    $('mute').textContent = muted ? 'Sound off' : 'Sound on';
  }
  function toggleMute() {
    muted = !muted;
    try { localStorage.setItem(SOUND_KEY, muted ? 'off' : 'on'); } catch (e) { /* ignore */ }
    showMute();
  }

  // Keep buttons from holding focus, so Space always means pause.
  document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  const intro = window.Intro({ muted: () => muted, mode: () => mode, opened: () => keys.clear(), closed: () => menu.refresh() });
  const menu = window.Menu({ progress, keep: keepProgress, play: openCampaign, busy: () => opening, intro, mode: () => mode });
  $('start').onclick = () => {
    setMode('play');
    if (!campaign) say(`${mission.title}. Keep your leader standing.`);
  };
  $('menuNotebook').onclick = () => { setMode('play'); story.brief(campaign); };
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
    if (entry === mission && !campaign) return;
    mission = entry;
    campaign = null;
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
    if (id === place && !campaign) return;
    place = id;
    campaign = null;
    try { localStorage.setItem(PLACE_KEY, place); } catch (e) { /* ignore */ }
    showPlace();
    level = newLevel();
    load();
  }
  showPlace();
  $('choose').onclick = $('home').onclick = $('mainMenu').onclick = home;
  // Help opens over whatever is on screen, and holds the battle until shut.
  const help = $('helpDialog');
  help.addEventListener('keydown', (e) => e.stopPropagation()); // typing there does not drive the game
  $('startHelp').onclick = $('quickHelp').onclick = $('helpButton').onclick = $('menuHelp').onclick = () => {
    keys.clear();
    help.showModal();
    $('helpBody').scrollTop = 0;
  };
  $('helpClose').onclick = () => help.close();
  const kindButtons = [...$('kinds').querySelectorAll('button')];
  for (const b of kindButtons) b.onclick = () => pickKind(b.dataset.kind);
  $('follow').onclick = () => mode === 'play' && order('follow');
  // A second press on an aiming button calls the order off.
  $('attack').onclick = () => mode === 'play' && (armed ? letGo() : arm());
  $('defend').onclick = () => mode === 'play' && order('defend');
  $('out').onclick = () => mode === 'play' && getOut();
  for (const [id, step] of [['zoomIn', 1], ['zoomOut', -1]]) {
    $(id).onclick = () => {
      view.zoomStep(step);
      did('pinch');
    };
  }
  // The pause menu. A phone has no keys for it, nor for what is in it.
  $('thaw').onclick = () => freeze(false);
  $('menuButton').onclick = () => mode === 'play' && !state.over && setMode('paused');
  $('resume').onclick = () => setMode('play');
  $('restartButton').onclick = restart;
  $('mute').onclick = toggleMute;
  showMute();
  const showClicks = () => { $('clicks').textContent = clicks ? 'Clicks on' : 'Clicks off'; };
  $('clicks').onclick = () => {
    clicks = !clicks;
    try { localStorage.setItem(CLICKS_KEY, clicks ? 'on' : 'off'); } catch (e) { /* ignore */ }
    showClicks();
    sound('order'); // heard at once, when turned on
  };
  showClicks();
  $('buildButton').onclick = $('menuBuild').onclick = build;
  $('play').onclick = play;
  $('again').onclick = restart;
  $('rebuild').onclick = build;
  // A fresh battlefield, shown behind whichever screen asked for it.
  const newMap = () => { level = newLevel(); };
  $('shuffle').onclick = () => { campaign = null; newMap(); load(); };
  $('fresh').onclick = () => { newMap(); restart(); };
  $('defaults').onclick = () => { newMap(); build(); };
  $('mine').onclick = () => {
    const saved = savedLevel();
    if (!saved) return;
    level = saved;
    build();
  };
  $('mine').disabled = !savedLevel();
  $('clear').onclick = () => {
    for (const u of state.units.filter((u) => u.team === 'tan')) view.removeUnit(u.id);
    state.units = state.units.filter((u) => u.team !== 'tan');
    for (const v of state.vehicles.filter((v) => v.team === 'tan')) view.removeVehicle(v.id);
    state.vehicles = state.vehicles.filter((v) => v.team !== 'tan');
  };

  function updateHud() {
    const leader = Sim.leaderOf(state);
    const squad = state.units.filter((u) => u.alive && u.team === 'green' && u.kind !== 'leader' && u.order !== 'held');
    $('health').style.width = `${(100 * leader.hp) / leader.maxHp}%`;
    $('squad').textContent = squad.length;
    $('enemies').textContent = state.units.filter((u) => u.alive && u.team === 'tan').length
      + state.vehicles.filter((v) => v.alive && v.team === 'tan').length;
    $('enemies').parentElement.hidden = !!state.fog; // it would tell what the fog hides
    $('attack').classList.toggle('on', armed);
    // What there is to pick of each kind; and for phones, whether there is
    // anything to get out of, and what is being aimed.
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
    if (state.over && !overSince) window.Stats?.ended(playing(), state.over === 'win', state.time);
    // The verdict waits a moment, so that the last man is seen to fall. A
    // campaign mission won ends in the notebook instead.
    overSince = state.over ? overSince || performance.now() : 0;
    $('result').hidden = !state.over || (campaign && state.over === 'win') || !!state.lesson || mode === 'build' || mode === 'help'
      || performance.now() - overSince < 1800;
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
    const home = $(maps.sideways.matches ? 'kinds' : 'radioBay');
    if (objective.parentElement !== home) home[maps.sideways.matches ? 'append' : 'prepend'](objective);
  }

  // What is left to draw goes behind a progress bar: drawn while playing, it makes
  // every frame drag, and zooming out stall. Art already drawn takes no time.
  function drawArt() {
    const start = performance.now();
    for (let n = 0; n < 200 && view.waiting() && performance.now() - start < 80; n++) view.prepare(40);
    const left = view.waiting();
    showProgress(barFrom + (1 - barFrom) * Math.max(0, 1 - left / loading));
    if (!left) loading = 0;
    $('loading').hidden = !loading;
  }

  let last = performance.now(), pending = 0, hudClock = 0;
  function frame(now) {
    if (loading) drawArt();
    if (loading || opening) {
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
      did('drag');
    }
    const held = frozen || story.reading || $('helpDialog').open;
    if (mode === 'play') {
      pending = held ? 0 : pending + dt;
      while (pending >= 1 / 30) {
        pending -= 1 / 30;
        Sim.step(state, 1 / 30);
      }
      if (campaign && campaign !== SETUP && !held) story.frame(state, dt);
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
        if (e.type === 'radio' && !(e.aside && audio && ToySounds.busy(audio))) {
          say(e.text);
          sound('order');
          if (e.voice && audio && !muted) ToySounds.speak(audio, e.voice);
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
    view.sync(state, mode === 'play' && !held ? dt : 0);
    for (const noise of view.takeSounds()) sound(noise);
    view.showMarkers(Missions.markers(state), state.time);
    updateSight(); // enemies and the camera move under a still pointer
    const dim = story.reading || (mode === 'help' && menu.screen !== 'quick');
    view.render(mode === 'help', dim); // the start screen covers it, and nothing there moves
    teach(dt); // after the camera has moved, for the arrow
    view.prepare(mode === 'play' ? 3 : 14); // draw ahead more while nothing moves
    hudClock -= dt;
    if (hudClock <= 0) {
      hudClock = 0.1;
      maps.watch();
      updateHud();
      maps.draw();
      // Turned upright, or with the battle over, the big map goes away.
      if (!$('bigMap').hidden) maps.showBig(maps.sideways.matches && !state.over);
    }
    requestAnimationFrame(frame);
  }

  // The logo shows the time of day it is now. The splash already has it, baked
  // ahead for the wait for the map, so the start screens paint it from that: the
  // main menu both arrangements, and the style sheet shows one.
  function showLogo() {
    window.Logo.splash($('logo'), undefined, 'wide');
    window.Logo.splash($('menuLogo'), undefined, 'wide');
    window.Logo.splash($('menuLogoTall'), undefined, 'tall');
  }
  // The wait for a battle's ground shows it again, perhaps with the phone turned.
  window.Logo.upright.addEventListener('change', () => window.Logo.splash($('loadingLogo')));

  // An easter egg: eight taps of the menu's logo within half a minute fire the
  // green man's bazooka at the tan man (Logo.play). Each lift counts: an iPhone
  // need not make a click of every quick tap.
  let logoTaps = [], eggRunning = false;
  for (const logo of [$('menuLogo'), $('menuLogoTall')]) {
    logo.addEventListener('pointerup', (e) => {
      if (e.button || eggRunning || !window.LogoEgg) return;
      const now = performance.now();
      logoTaps = [...logoTaps.filter((at) => now - at < 30000), now];
      if (logoTaps.length < 8) return;
      [logoTaps, eggRunning] = [[], true];
      window.Logo.play(logo, window.LogoEgg, view.explosion, sound, () => { eggRunning = false; });
    });
  }
  intro.showFirst();
  showLogo();
  load();
  setMode('help');
  menu.show('menu');
  window.game = {
    get state() { return state; }, get mode() { return mode; }, view,
    get sound() { return muted ? 'off' : audio?.state || 'not started'; },
    // Pauses a running battle; call the result to carry on.
    hold() {
      if (mode !== 'play') return () => {};
      setMode('paused');
      return () => setMode('play');
    },
  };
  requestAnimationFrame(frame);
})();
