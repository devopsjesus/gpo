// The minimap and, on a phone held sideways, the big map: drawn in the game's
// palette on whole pixels, and pressed to look about or send an attack.
(function () {
  const Sim = window.Sim, Missions = window.Missions;

  // `game` reads the battle, the mode, whether an attack is aimed and who is
  // picked. `follow(on)` sets whether the view follows the leader, and `looked`
  // is told when a map is used to look about.
  window.Maps = ({ view, game, follow, order, dragged, leaderRide, looked }) => {
    const $ = (id) => document.getElementById(id);
    const mini = $('minimap').getContext('2d'), big = $('bigMapCanvas').getContext('2d');
    let alarms = []; // where green men have just been hit
    const health = new Map(); // what each had when last looked at

    // A finger or the mouse on a map looks there, and goes on looking while it is
    // dragged. An attack being aimed goes where it lifts instead. Held sideways,
    // where the minimap is small, a tap on it opens the big one.
    const sideways = window.matchMedia('(pointer: coarse) and (orientation: landscape) and (max-height: 500px)');
    let scrub = null; // the pointer now on a map
    const aimingAttack = () => game.mode === 'play' && game.armed && !game.state.over;
    // Where the map lies on a map canvas: a whole, even number of pixels to a tile,
    // in the middle. It starts at tile (x0, z0) and is w by d.
    function fit(canvas) {
      const [x0, z0, w, d] = game.state.bounds || [0, 0, Sim.W, Sim.H];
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
      follow(false);
      view.lookAt(p.x, p.z);
      looked();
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
        if (isBig) showBig(true);
      });
      map.addEventListener('pointerup', (e) => {
        if (scrub?.id !== e.pointerId) return;
        const { moved, opens } = scrub;
        scrub = null;
        if (opens && !moved) {
          if (game.mode === 'play' || game.mode === 'build') {
            showBig(true);
            looked();
          }
          return;
        }
        if (aimingAttack()) {
          if (e.button === 0) order('attack', spotOn(map, e));
        } else if (isBig) lookTo(spotOn(map, e));
        if (isBig) showBig(false);
      });
      map.addEventListener('lostpointercapture', (e) => { if (scrub?.id === e.pointerId) scrub = null; });
    }
    $('bigClose').onclick = () => showBig(false);
    $('bigLeader').onclick = () => {
      follow(true);
      showBig(false);
    };
    $('bigAttack').onclick = () => {
      $('attack').click();
      showBig(true);
    };

    const inks = (colours) => Object.fromEntries(Object.entries(colours).map(([name, hex]) => [name, window.View.css(hex)]));
    const INK = inks({
      out: 0x050503, white: 0xffffff, green: 0x9ccc50, idle: 0x668240, tan: 0xf0d4a0, lead: 0xffe040,
      log: 0xe0a05a, house: 0xa05830, thing: 0x56503c, alarm: 0xff1c14,
    });
    const GROUND = [0x2c3820, 0x6c5238, 0x3c6896, 0x8a6c48, 0x7a6844, 0x585448].map(window.View.css);
    // Scenery is kept dim, so that the men stand out against it.
    const PROPS = inks(Object.fromEntries(window.Kinds.where((s) => s.ink !== undefined)
      .map((type) => [type, window.Kinds.SCENERY[type].ink])));

    // Draws the battlefield on `g`, as `fit` lays it.
    function drawMap(g) {
      const state = game.state, picked = game.picked;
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
      const lawn = window.Kinds.SETTINGS[state.theme || 'field'].grass, grass = lawn !== undefined && window.View.css(lawn);
      for (let z = z0; z < z0 + deep; z++) {
        for (let x = x0; x < x0 + wide; x++) {
          const i = z * Sim.W + x, prop = state.props[i], ground = state.terrain[i];
          // Anything else standing is a building, or in a scene, something big.
          const other = state.scene ? INK.thing : INK.house;
          box(x * s, z * s, s, s, prop ? PROPS[prop] || other : grass && !ground ? grass : GROUND[ground]);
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
        if (!u.alive || u.aboard || u === leader || state.fog?.hides(u) || view.concealed(u.id)) continue;
        const [x, y] = at(u);
        edged(x - s, y - s, 2 * s, 2 * s, u.team === 'green' ? INK.green : INK.tan, picked.has(u.id));
      }
      for (const m of Missions.markers(state)) {
        const goal = m.unit === undefined ? m : state.units.find((u) => u.id === m.unit);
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
      if (game.mode !== 'play' || Math.floor(state.time * 3) % 2 === 0) {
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
      state.fog?.coverMap(g, { s, left: inset - x0 * s, top: down - z0 * s, x0, z0, wide, deep });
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

    // Notes where green men and vehicles have just lost health.
    function watch() {
      const state = game.state;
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
    function showBig(open) {
      const box = $('bigMap'), map = big.canvas;
      box.hidden = !open;
      if (!open) return;
      const ratio = window.devicePixelRatio || 1;
      const k = Math.max(1, Math.floor(Math.min(((window.innerWidth - 150) * ratio) / map.width, ((window.innerHeight - 8) * ratio) / map.height)));
      map.style.width = `${(map.width * k) / ratio}px`;
      map.style.height = `${(map.height * k) / ratio}px`;
      $('bigAttack').classList.toggle('on', game.armed);
      drawMap(big);
    }

    return {
      sideways, watch, showBig,
      draw: () => drawMap(mini),
      // For a new battle.
      reset() {
        alarms = [];
        health.clear();
      },
    };
  };
})();
