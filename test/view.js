// 8-bit sprite renderer. Models are rendered once into palette-indexed sprites,
// and each frame is assembled in software from those, as a 256-colour 2D game
// would: copy the ground, darken shadows through a lookup table, stack sprites.
(function () {
  const { W, H, WATER, BRIDGE } = window.Sim;
  const Models = window.Models;
  const { PPT, PITCH, SIN, COS, BAYER, COLORS, palette, nearest, ink, css, DARKEN, HIGHLIGHT, SCREEN, TAN_SWAP,
    unpackArt, areaOf } = window.Pixels;
  const { facing, plate, project, bore, muzzleFlash } = window.Figures;
  const createBaker = window.Baker;
  const DIRS = 8, WALK = 8;
  const FRAME = 1 / 12; // seconds each shooting frame is held
  const SHOT = ['kick', 'settle', 'smoke'];
  const GREEN_PLASTIC = 0x66862e; // what the green men are moulded in
  const SIGHT_INK = { move: 0xf4f0dc, fire: 0xff3018, far: 0xffc83c };

  const plastic = (color) =>
    new THREE.MeshPhongMaterial({ color, specular: 0x1c1c14, shininess: 16, flatShading: true, vertexColors: true });
  const MAT = { green: plastic(COLORS.green), tan: plastic(COLORS.tan) };

  function create(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    const baker = createBaker();
    const light = window.Daylight.create(SCREEN, ink); // the time of day
    const cache = new Map();
    const units = new Map(), props = new Map();
    const holes = new Map(); // wall sections blown out of each damaged building
    let groundSeed = null, floor = null, layout = [];
    let cover = null; // what hides men behind it, in a mission with such things
    let terrain = null, logs = [], flying = [], sites = []; // from the game: the land, loose logs, planned bridge sections
    const splashes = [], noises = [];
    let litter = []; // helmets, weapons and bases lying about
    const bridges = new Map(); // a sprite for each way a section can join its neighbours
    let particles = [], rockets = [], flagAt = null, cursorAt = null, sight = null, marked = null, selection = [], box = null, held = null;
    let flash = null; // the sight shown for a moment on a man just tapped
    let mark = null; // where an order was just given, and what it was
    let markers = [], markerClock = 0; // mission flags, and arrows over particular men
    // The 8-bit screen: palette indices, then expanded to RGBA once per frame.
    let screen, shaded, toys, image, rgba, cx = 0, cy = 0;
    let drawnAt = null; // where the camera was for the picture on screen
    // The battle last synced, and for a mission that has them its fog of war and
    // the scene it is drawn with (window.Scenes).
    let battle = null, fog = null, setting = null;
    // A tan man nobody can see is not drawn, and a tap does not find him.
    const unseen = (u) => u.alive && !!fog?.hides(u);

    // ---------- camera ----------
    const focus = { x: 8, z: 23 };
    const cam = { x: 0, y: 0 }; // top-left of the view, in game pixels
    let factor = 3, offset = 0;
    let wheel = 0, wheelAt = -Infinity, wheelLast = 0, steppedAt = 0, spent = false, pinching = false;

    let area = areaOf(); // the part of the field the map covers, in its pixels
    const toX = (x) => Math.round(x * PPT);
    const toY = (z, y = 0) => Math.round(z * PPT * SIN - y * PPT * COS);
    // Where a pixel of the field lies in the ground picture, or -1 off the map.
    const floorAt = (x, y) => (x >= area.x && y >= area.y && x < area.x + area.w && y < area.y + area.h
      ? (y - area.y) * area.w + x - area.x : -1);

    function clampCamera() {
      const within = (v, view, size) => (view >= size ? (size - view) / 2 : Math.min(size - view, Math.max(0, v)));
      cam.x = area.x + within(cam.x - area.x, canvas.width, area.w);
      cam.y = area.y + within(cam.y - area.y, canvas.height, area.h);
      focus.x = (cam.x + canvas.width / 2) / PPT;
      focus.z = (cam.y + canvas.height / 2) / (PPT * SIN);
    }

    const extent = () => ({ width: canvas.width / PPT, depth: canvas.height / (PPT * SIN) });

    function lookAt(x, z) {
      cam.x = x * PPT - canvas.width / 2;
      cam.y = z * PPT * SIN - canvas.height / 2;
      clampCamera();
    }

    // Scrolls only when the leader leaves a central box, by exactly as many
    // pixels as the leader moved, so neither one jitters.
    function follow(x, z) {
      const px = toX(x), py = toY(z);
      const bx = Math.round(canvas.width * 0.12), by = Math.round(canvas.height * 0.12);
      const within = (v, p, half, box) => Math.min(p - half + box, Math.max(p - half - box, v));
      cam.x = within(Math.round(cam.x), px, Math.round(canvas.width / 2), bx);
      cam.y = within(Math.round(cam.y), py, Math.round(canvas.height / 2), by);
      clampCamera();
    }

    function pan(right, up) {
      cam.x += right * 320;
      cam.y -= up * 320;
      clampCamera();
    }

    // Drags the ground along with fingers that moved this far across the screen.
    function scroll(dx, dy) {
      const scale = canvas.width / canvas.getBoundingClientRect().width;
      cam.x -= dx * scale;
      cam.y -= dy * scale;
      clampCamera();
    }

    // Screen pixels to a game pixel before any zooming. A phone packs its own so
    // finely that the window's height alone would make the men too small. Held
    // sideways, the height it gains from the panel is for more ground, not
    // bigger men.
    const coarse = window.matchMedia('(pointer: coarse)');
    function usualSize(height, beside) {
      const ratio = window.devicePixelRatio || 1;
      const touch = coarse.matches ? Math.round(ratio * 0.75) : 1;
      if (beside) return Math.max(1, touch);
      // A phone held upright is sized for the room above its usual panel, so that
      // building does not change it, and no bigger when the browser's bars are away.
      if (coarse.matches && window.innerWidth < 600) {
        return Math.max(1, touch, Math.min(Math.round(ratio), Math.round(((window.innerHeight - 305) * ratio) / 420)));
      }
      return Math.max(1, touch, Math.round(height / 420));
    }

    // The room the panel leaves: above it, or beside it where it runs down the
    // side, and then above the bar along the bottom.
    function room() {
      const panel = document.getElementById('panel');
      const beside = panel.offsetWidth < window.innerWidth;
      const under = beside ? document.getElementById('kinds')?.offsetHeight || 0 : panel.offsetHeight;
      return {
        width: window.innerWidth - (beside ? panel.offsetWidth : 0),
        height: window.innerHeight - under, beside,
      };
    }

    // The canvas is sized so each game pixel covers a whole number of screen pixels.
    let fitted = ''; // the room it was last sized for
    function resize() {
      const ratio = window.devicePixelRatio || 1;
      const space = room(), width = space.width * ratio, height = space.height * ratio;
      fitted = `${space.width}x${space.height}`;
      const smallest = Math.max(1, Math.ceil(Math.max(width / area.w, height / area.h)));
      factor = Math.min(8, Math.max(smallest, usualSize(height, space.beside) + offset));
      const centre = { ...focus };
      canvas.width = Math.floor(width / factor);
      canvas.height = Math.floor(height / factor);
      canvas.style.width = `${(canvas.width * factor) / ratio}px`;
      canvas.style.height = `${(canvas.height * factor) / ratio}px`;
      screen = new Uint8Array(canvas.width * canvas.height);
      shaded = new Uint8Array(canvas.width * canvas.height);
      // Which screen pixels show a toy, for the light to tell them from the rest.
      toys = new Uint8Array(canvas.width * canvas.height);
      image = ctx.createImageData(canvas.width, canvas.height);
      rgba = new Uint32Array(image.data.buffer);
      drawnAt = null; // a resized canvas is blank
      lookAt(centre.x, centre.z);
      return factor;
    }

    // `about` is a spot on the screen whose ground is to stay put.
    function zoomStep(direction, about) {
      const before = factor, previous = offset;
      const space = room();
      const held = about && pointer(about.x, about.y);
      const x = held && held[0] + cam.x, y = held && held[1] + cam.y;
      offset = Math.min(3, Math.max(-2, before + direction - usualSize(space.height * (window.devicePixelRatio || 1), space.beside)));
      wheel = 0;
      const result = resize();
      if (result === before) offset = previous;
      else if (held) {
        const [px, py] = pointer(about.x, about.y);
        cam.x = x - px;
        cam.y = y - py;
        clampCamera();
      }
      return result;
    }

    // Zoom moves in whole pixel sizes; fractional zoom would distort pixels.
    // A trackpad swipe coasts on after the fingers lift, so it moves one size only.
    // A pinch sends small amounts and does not coast, so it can keep going.
    function zoomBy(distance, time, pinch) {
      if (!distance) return;
      const fresh = time - wheelAt > 200 || pinch !== pinching || Math.sign(distance) !== Math.sign(wheelLast)
        // Another swipe, begun while the last one is still coasting.
        || (spent && time - steppedAt > 300 && Math.abs(distance) >= 12 && Math.abs(distance) > 3 * Math.abs(wheelLast));
      if (fresh) { wheel = 0; spent = false; }
      wheelAt = time;
      wheelLast = distance;
      pinching = pinch;
      if (spent) return;
      wheel += distance;
      if (Math.abs(wheel) < (pinch ? 30 : 50)) return;
      zoomStep(-Math.sign(wheel));
      spent = !pinch;
      steppedAt = time;
    }

    function pick(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      const x = (((clientX - r.left) / r.width) * canvas.width + Math.round(cam.x)) / PPT;
      const z = (((clientY - r.top) / r.height) * canvas.height + Math.round(cam.y)) / (PPT * SIN);
      const inMap = toX(x) >= area.x && toX(x) < area.x + area.w && toY(z) >= area.y && toY(z) < area.y + area.h;
      return inMap ? { x, z } : null;
    }

    // Where a spot on the ground is on the screen, in client coordinates.
    function screenOf(x, z) {
      const r = canvas.getBoundingClientRect();
      return {
        x: r.left + ((toX(x) - Math.round(cam.x)) / canvas.width) * r.width,
        y: r.top + ((toY(z) - Math.round(cam.y)) / canvas.height) * r.height,
      };
    }

    // ---------- sprites ----------
    const tanBaker = {
      sprite: (...args) => {
        const image = baker.sprite(...args);
        if (image.body) image.body.pix = image.body.pix.map((i) => TAN_SWAP[i]);
        return image;
      },
    };
    const shadows = new Map(); // one set serves both teams
    const troops = Object.fromEntries(Object.keys(COLORS).map(
      (team) => [team, window.Soldiers.create(team === 'green' ? baker : tanBaker, window.Soldiers.plastic(GREEN_PLASTIC), shadows)]));

    let built = 0; // scenery sprites drawn
    function propSprite(i) {
      const type = layout[i];
      const x = i % W;
      // Walls and sandbags change shape to suit their neighbours.
      const joins = window.Kinds.SCENERY[type]?.joins
        ? [x > 0 && layout[i - 1], x < W - 1 && layout[i + 1], layout[i - W], layout[i + W]].map((n) => +(n === type)).join('')
        : '';
      const footprint = window.Sim.FOOTPRINT[type];
      const blown = holes.get(i);
      const key = `${Models.look(type, i)}/${joins}/${blown || ''}`;
      let found = cache.get(key);
      if (!found) {
        const mesh = Models.prop(type, i, layout, undefined, blown);
        mesh.position.set(0, 0, 0);
        found = footprint ? baker.sprite(mesh, 288, 240, 112, 170, 6) : baker.sprite(mesh, 176, 144, 64, 104);
        cache.set(key, found);
        // Building models are big, so they are not left to pile up.
        if (++built % 8 === 0) Models.forget();
      }
      return found;
    }

    // The scenery drawn under the pointer, as the spot on the ground that a rocket
    // aimed there should go for.
    function sceneryAt(clientX, clientY) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let found = null, front = -Infinity;
      for (const [i, p] of props) {
        // No sprite reaches this far, so there is no need to draw it to find out.
        if (Math.abs(x - p.x) > 200 || Math.abs(y - p.y) > 200) continue;
        const body = p.image.body;
        if (!body || p.y <= front) continue;
        const u = x - p.x - body.x, v = y - p.y - body.y;
        if (u >= 0 && v >= 0 && u < body.w && v < body.h && body.pix[v * body.w + u]) [found, front] = [i, p.y];
      }
      if (found === null) return null;
      const [w, d] = window.Sim.FOOTPRINT[layout[found]] || [1, 1], x0 = found % W, z0 = Math.floor(found / W);
      const within = (value, low, size) => Math.min(low + size - 0.1, Math.max(low + 0.1, value));
      // Taken to be a little way up the thing, not on the ground behind it.
      return { x: within(x / PPT, x0, w), z: within((y + 0.6 * PPT * COS) / (PPT * SIN), z0, d) };
    }

    // ---------- wreckage ----------
    // Loose pieces are sprites made for a few headings and stages of a tumble,
    // and thrown about in software.
    const YAWS = 4, SPINS = 8, LIFT = 0.6, loose = new Map();
    const yawOf = (yaw) => ((Math.round(yaw / (Math.PI / YAWS)) % YAWS) + YAWS) % YAWS;

    function looseSprite(kind, yaw, spin) {
      const key = `${kind}/${yaw}/${spin}`;
      let found = loose.get(key);
      if (found === undefined) {
        const tumble = new THREE.Group(), turn = new THREE.Group();
        tumble.add(Models.debris(kind));
        tumble.rotation.z = (spin * Math.PI * 2) / SPINS;
        turn.add(tumble);
        turn.rotation.y = (yaw * Math.PI) / YAWS;
        turn.position.y = LIFT; // clear of the shadow catcher
        found = baker.sprite(turn, 96, 96, 48, 70, 4).body;
        loose.set(key, found);
      }
      return found;
    }

    // Made a few at a time after loading, so the first explosion does not stall.
    const unmade = ['log', 'slat-green', 'slat-yellow', 'slat-orange', 'gable-orange', 'gable-red', 'door', 'window',
      'bag', 'trunk', 'leaves', 'needles', 'rock']
      .flatMap((kind) => Array.from({ length: YAWS * SPINS }, (_, n) => () => looseSprite(kind, n % YAWS, Math.floor(n / YAWS))));
    for (const set of Object.values(troops)) {
      unmade.push(...Array.from({ length: 16 }, (_, heading) => () => set.shell(heading)));
      for (const part of ['helmet', 'rifle', 'tube', 'mortar', 'plate']) {
        unmade.push(...Array.from({ length: YAWS * SPINS }, (_, n) => () => set.gear(part, n % YAWS, Math.floor(n / YAWS))));
      }
    }
    // The mortar man's firing frames too, so his first round does not stall. Some
    // pages show the game without them.
    for (const name of window.MortarFrames ? ['swing', 'setup', 'wait', 'lift', 'drop', 'duck'] : []) {
      for (const set of Object.values(troops)) unmade.push(...Array.from({ length: DIRS }, (_, dir) => () => set.compose('mortar', name, dir)));
    }
    // Lastly the figures for fallen men are unpacked, once they have arrived:
    // unpacked they take under half the room.
    let unpacking = false;
    // Sprites are drawn ahead of need in spare moments, so that nothing stalls the
    // first time it is wanted. The game calls this with the time it can spare.
    let turns = 0, undrawn = []; // scenery not yet looked at
    // Draws one more piece of scenery that is out of view, the nearest first.
    // False once there is none left.
    function drawMap() {
      if (!undrawn.length) return false;
      const x = cam.x + canvas.width / 2, y = cam.y + canvas.height / 2;
      const far = (i) => { const p = props.get(i); return p ? Math.hypot(p.x - x, p.y - y) : 0; };
      const next = undrawn.reduce((best, i, k) => (far(i) < far(undrawn[best]) ? k : best), 0);
      props.get(undrawn.splice(next, 1)[0])?.image;
      if (!undrawn.length) Models.forget();
      return true;
    }
    function prepare(ms) {
      const start = performance.now(), idle = ms > 10; // nothing is moving
      if (!unpacking && window.CasualtyFrames) {
        unpacking = true;
        unmade.push(...window.Soldiers.packed());
      }
      // The map takes turns with the soldiers: every other frame while idle, and
      // less often in play, so that no frame drags.
      if ((++turns % (idle ? 2 : 3) === 0 || (idle && !unmade.length)) && drawMap()) {
        while (performance.now() - start < ms && drawMap());
        return;
      }
      while (unmade.length && performance.now() - start < ms) unmade.shift()();
    }
    // How much is still to be drawn ahead: art, the map, and the figures of
    // fallen men, which may still be on their way.
    const waiting = () => unmade.length + undrawn.length + (window.CasualtyFrames ? 0 : 1);
    // Every pose of the kinds of soldier on the map comes before anything else.
    function prepareSoldiers(men) {
      const walk = Array.from({ length: WALK }, (_, n) => `walk${n}`);
      const poses = {
        rifle: [...walk, 'ready', 'aim', ...SHOT], rocket: [...walk, 'ready', 'kneel', ...SHOT],
        grenade: [...walk, 'ready', 'windup', 'throw', 'follow'], mortar: [...walk, 'ready'],
        rifle_kneel: ['aim', ...SHOT], rifle_prone: ['aim', ...SHOT],
      };
      const tasks = [];
      for (const key of new Set(men.map((u) => `${u.team}/${u.kind === 'leader' ? 'rifle' : u.kind}`))) {
        const [team, kind] = key.split('/');
        for (const figure of kind === 'rifle' ? ['rifle', 'rifle_kneel', 'rifle_prone'] : [kind]) {
          for (const pose of poses[figure]) {
            for (let dir = 0; dir < DIRS; dir++) tasks.push(() => troops[team].compose(figure, pose, dir));
          }
        }
      }
      unmade.unshift(...tasks);
    }
    // The backyard's pieces are only made once a yard is played.
    // A place's own pieces are only made once it is played.
    const readied = new Set();
    function prepareSetting(theme) {
      const { debris } = window.Kinds.SETTINGS[theme || 'field'];
      if (!debris || readied.has(theme)) return;
      readied.add(theme);
      unmade.push(...debris.flatMap((kind) => Array.from({ length: YAWS * SPINS }, (_, n) => () => looseSprite(kind, n % YAWS, Math.floor(n / YAWS)))));
    }

    // Sends a piece flying. One landing within `inside` (west, north, east, south)
    // is lost from sight in that building.
    function fling(piece, vx, vy, vz, inside) {
      add({
        type: 'shard', kind: piece.kind, sprite: piece.sprite, x: piece.x, y: piece.y, z: piece.z, vx, vy, vz, inside,
        yaw: piece.yaw + spread(2.6), spin: 0, rate: spread(26), life: 20,
      });
    }

    // Throws a piece out and up, away from a burst.
    function burst(piece, from, force) {
      const dx = piece.x - from.x, dz = piece.z - from.z, d = Math.hypot(dx, dz) || 1;
      const speed = (force * (1.5 + Math.random() * 2.5)) / (0.6 + d * 0.5);
      fling(piece, (dx / d) * speed + spread(1.4), 2 + Math.random() * 3.5, (dz / d) * speed + spread(1.4));
    }

    // What scorch marks and rubble have painted over, kept a short run of pixels at
    // a time, so that the ground can be put back without a second copy of it all.
    const RUN = 256, spoiled = new Map();
    function stain(at, color) {
      const run = Math.floor(at / RUN);
      if (!spoiled.has(run)) spoiled.set(run, floor.slice(run * RUN, (run + 1) * RUN));
      floor[at] = color;
    }

    // A landed piece becomes part of the ground, and whatever lands in the water is
    // gone with a splash. (Logs are the rules' own, as they can be collected.)
    function settle(p) {
      const box = p.inside;
      if (box && p.x > box[0] && p.z > box[1] && p.x < box[2] && p.z < box[3]) return;
      if (wetAt(p.x, p.z)) {
        splashes.push([p.x, p.z]);
        return;
      }
      if (p.sprite) { // gear stays lying where it fell, even on a bridge
        litter.push({ x: p.x, z: p.z, sprite: p.sprite, image: p.sprite(yawOf(p.yaw), 0) });
        return;
      }
      const sprite = looseSprite(p.kind, yawOf(p.yaw), 0);
      if (!sprite) return;
      const left = toX(p.x) + sprite.x, top = toY(p.z) - Math.round((0.1 - LIFT) * PPT * COS) + sprite.y;
      // Its shadow first, a little down and to the side.
      for (const [offset, shadow] of [[2, true], [0, false]]) {
        for (let j = 0; j < sprite.h; j++) {
          for (let i = 0; i < sprite.w; i++) {
            const c = sprite.pix[j * sprite.w + i], at = c ? floorAt(left + offset + i, top + offset + j) : -1;
            if (at >= 0) stain(at, shadow ? DARKEN[floor[at]] : c);
          }
        }
      }
    }

    const takeSounds = () => noises.splice(0);

    const wetAt = (x, z) => x >= 0 && z >= 0 && x < W && z < H && terrain[Math.floor(z) * W + Math.floor(x)] === WATER;
    const splash = (x, z) => puff(x, 0.15, z, 0x9ab6c0, 0.11, 0.45, 0.6, 0.9);

    const casualties = window.Casualties.create({
      troops, toX, toY, fling, splash, puff, darken: DARKEN,
      wet: wetAt,
      blocked: (x, z) => x < 0.2 || z < 0.2 || x > W - 0.2 || z > H - 0.2 || !!layout[Math.floor(z) * W + Math.floor(x)],
      sound: (name) => noises.push(name),
      thud: (x, z) => shove({ x, z }, 0.75), // a man landing against another rocks him
      // A mortar stays standing until a blast throws it about like other gear.
      leave: (team, x, z, dir) => litter.push({
        x, z, stand: troops[team].planted(dir), sprite: (yaw, spin) => troops[team].gear('mortar', yaw, spin),
      }),
    });
    const facingOf = (u) => ((Math.round((u.facing / (Math.PI * 2)) * DIRS) % DIRS) + DIRS) % DIRS;
    const away = (dir) => dir >= 3 && dir <= 5; // pointing away from the camera

    // Rocks the men still standing within `reach` of something.
    function shove(at, reach) {
      for (const v of units.values()) {
        const u = v.unit, d = Math.hypot(u.x - at.x, u.z - at.z);
        if (u.alive && !u.aboard && d < reach) v.shove = { t: 0, to: casualties.heading(u.x - at.x, u.z - at.z) };
      }
    }

    // ---------- vehicles ----------
    // A hull and, for some, a turret or gun that swivels, each drawn for eight
    // headings the first time it is wanted.
    const rides = new Map(), motors = new Map();
    const motorPlastic = window.Soldiers.plastic(GREEN_PLASTIC);
    const headingOf = (angle) => facingOf({ facing: angle });
    const about = (x, z, angle) => [x * Math.cos(angle) + z * Math.sin(angle), z * Math.cos(angle) - x * Math.sin(angle)];
    function motor(team, part, kind, dir, crew) {
      const key = `${team}/${part}/${kind}/${dir}/${crew}`;
      let found = motors.get(key);
      if (!found) {
        const object = window.VehicleModels[part](kind, crew, motorPlastic);
        object.rotation.y = facing(dir);
        found = (team === 'tan' ? tanBaker : baker).sprite(object, 192, 176, 96, 120, 0);
        if (part === 'top') {
          // Where the gun ends on the finished sprite, for its flash.
          const mount = window.VehicleModels.MOUNT[kind], tip = window.VehicleModels.MUZZLE[kind];
          const [x, z] = about(tip[0], tip[2], facing(dir));
          found.mouth = bore(found.body, project(new THREE.Vector3(x, mount[1] + tip[1], z)), dir);
        }
        motors.set(key, found);
      }
      return found;
    }

    // A piece of a wrecked vehicle, tumbling.
    function wreckage(team, piece, yaw, spin) {
      const key = `${team}/piece/${piece}/${yaw}/${spin}`;
      let found = motors.get(key);
      if (found === undefined) {
        const tumble = new THREE.Group().add(window.VehicleModels.debris(piece, motorPlastic)), turn = new THREE.Group().add(tumble);
        tumble.rotation.z = (spin * Math.PI * 2) / SPINS;
        turn.rotation.y = (yaw * Math.PI) / YAWS;
        turn.position.y = LIFT;
        found = (team === 'tan' ? tanBaker : baker).sprite(turn, 128, 128, 64, 90, 0).body;
        motors.set(key, found);
      }
      return found;
    }

    // What a vehicle looks like now: who shows aboard it and which way it points.
    function rideImage(r) {
      const v = r.vehicle, tan = v.team === 'tan', team = tan ? 'tan' : 'green';
      const men = tan ? { jeep: 1, halftrack: 3, tank: 1 }[v.kind] : v.crew.length;
      const dir = headingOf(v.facing);
      // One of a half-track's men stands at the gun.
      const seated = v.kind === 'tank' ? 0 : v.kind === 'halftrack' ? Math.max(0, men - 1) : Math.min(3, men);
      const hull = motor(team, 'hull', v.kind, dir, seated);
      const image = { x: r.x, y: r.y, ride: r, toy: true, dir, shadow: hull.shadow, layers: [[hull.body, 0, 0]] };
      const mount = window.VehicleModels.MOUNT[v.kind];
      if (mount) {
        image.dir = headingOf(v.turret);
        const top = motor(team, 'top', v.kind, image.dir, +(men > 0));
        const [x, z] = about(mount[0], mount[2], facing(dir));
        const [dx, dy] = project(new THREE.Vector3(x, 0, z)).map(Math.round);
        image.layers.push([top.body, dx, dy]);
        const mouth = top.mouth.map(([mx, my]) => [mx + dx, my + dy]);
        const age = Math.floor(r.shot / FRAME);
        if (age < 3) Object.assign(image, { mouth, age });
        r.muzzle = [r.x + mouth[mouth.length >> 1][0], r.y + mouth[mouth.length >> 1][1]];
      }
      return image;
    }

    function addVehicle(vehicle) {
      rides.set(vehicle.id, { vehicle, x: toX(vehicle.x), y: toY(vehicle.z), shot: Infinity, dust: 0, image: null, muzzle: null });
    }
    const removeVehicle = (id) => { rides.delete(id); };

    // Everything a map's vehicles may need, made a little at a time.
    function prepareVehicles(vehicles) {
      const pieces = [];
      for (const v of vehicles) {
        // A green one looks different with each number of men aboard.
        const counts = v.team === 'tan' ? [0] : Array.from({ length: window.Vehicles.TYPES[v.kind].seats + 1 }, (_, n) => n);
        for (const n of counts) {
          for (let dir = 0; dir < DIRS; dir++) {
            const angle = (dir * Math.PI) / 4, vehicle = { ...v, crew: Array(n), facing: angle, turret: angle };
            unmade.push(() => rideImage({ vehicle, x: 0, y: 0, shot: Infinity }));
          }
        }
        const team = v.team === 'tan' ? 'tan' : 'green';
        for (const piece of new Set(window.VehicleModels.PIECES[v.kind].map((p) => p[0]))) {
          pieces.push(...Array.from({ length: YAWS * SPINS }, (_, n) => () => wreckage(team, piece, n % YAWS, Math.floor(n / YAWS))));
        }
      }
      unmade.push(...pieces); // wanted only once something is wrecked
    }

    // The vehicle under the pointer, if any.
    function vehicleAt(clientX, clientY) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let found = null;
      for (const r of rides.values()) {
        if (!r.image || (found && r.y <= found.y)) continue;
        const [[body]] = r.image.layers;
        const u = x - r.x - body.x, v = y - r.y - body.y;
        if (u >= 2 && v >= 2 && u < body.w - 2 && v < body.h - 2) found = r;
      }
      return found && found.vehicle;
    }

    const footprintOf = (type, i) => {
      const [w, d] = window.Sim.FOOTPRINT[type], x = i % W, z = Math.floor(i / W);
      return { w, d, cx: x + w / 2, cz: z + d / 2, box: [x, z, x + w, z + d] };
    };

    // Blows the newly destroyed pieces of a building in from where the burst was.
    // Roof pieces go up and off instead. Returns what is left standing.
    function breach(e) {
      const { cx, cz, box } = footprintOf(e.prop, e.i);
      const left = new Set(Models.wreck(e.prop, e.i, e.blown).map((p) => p.id));
      const d = Math.hypot(cx - e.x, cz - e.z) || 1, ix = (cx - e.x) / d, iz = (cz - e.z) / d;
      const standing = [];
      for (const piece of Models.wreck(e.prop, e.i, holes.get(e.i))) {
        if (piece.kind === 'log') continue; // the rules throw those
        if (left.has(piece.id)) standing.push(piece);
        else if (piece.kind.startsWith('slat') || piece.kind.startsWith('gable')) {
          fling(piece, spread(3.5) - ix, 3 + Math.random() * 3.5, spread(3.5) - iz);
        } else {
          const speed = 1 + Math.random() * 2.2;
          fling(piece, ix * speed + spread(1), 0.3 + Math.random() * 2.2, iz * speed + spread(1), box);
        }
      }
      return standing;
    }

    // A building that has lost too much of its base tips over that way, then
    // comes apart.
    function collapse(e) {
      const standing = breach(e);
      const { w, d, cx, cz } = footprintOf(e.prop, e.i), { x: tx, z: tz } = e.toward;
      const mesh = Models.prop(e.prop, e.i, layout, undefined, e.blown);
      mesh.position.set(0, 0, 0);
      const hinge = new THREE.Group(), inner = new THREE.Group();
      hinge.position.set((tx * w) / 2, 0, (tz * d) / 2);
      inner.position.set((-tx * w) / 2, 0, (-tz * d) / 2);
      inner.add(mesh);
      hinge.add(inner);
      const angles = [0.08, 0.22, 0.45], made = [];
      // Each is drawn when first shown, to spread the work.
      const frame = (k) => {
        if (!made[k]) {
          hinge.rotation.set(tz * angles[k], 0, -tx * angles[k]);
          made[k] = baker.sprite(hinge, 288, 240, 112, 170, 6);
        }
        return made[k];
      };
      for (let k = 0; k < w * d; k++) layout[e.i + (k % w) + Math.floor(k / w) * W] = null;
      props.delete(e.i);
      holes.delete(e.i);

      const lean = angles[angles.length - 1], px = cx + (tx * w) / 2, pz = cz + (tz * d) / 2;
      add({
        type: 'topple', frame, count: angles.length, x: toX(cx), y: toY(cz), life: 0.45,
        then: () => {
          for (const piece of standing) {
            // Where the tipping had carried it, `out` being its distance past the hinge.
            const out = (piece.x - px) * tx + (piece.z - pz) * tz;
            const past = out * Math.cos(lean) + piece.y * Math.sin(lean) - out;
            const height = Math.max(0.1, piece.y * Math.cos(lean) - out * Math.sin(lean));
            const speed = 0.3 + height * (0.7 + Math.random() * 0.8);
            fling({ ...piece, x: piece.x + tx * past, y: height, z: piece.z + tz * past },
              tx * speed + spread(1.6), Math.random() * 2 - 0.4, tz * speed + spread(1.6));
          }
          for (let k = 0; k < 14; k++) {
            puff(cx + spread(w + 1), 0.2, cz + spread(d + 0.5), k % 2 ? 0x8a7a5c : 0x6e6250, 0.3, 0.7 + Math.random() * 0.8, 0.5, 0.7);
          }
        },
      });
    }

    function placeProp(i) {
      // The other cells of a building are covered by its one sprite.
      if (layout[i] === 'part' || window.Kinds.SCENERY[layout[i]]?.painted) return props.delete(i);
      const [w, d] = window.Sim.FOOTPRINT[layout[i]] || [1, 1];
      // Drawn when it first comes into view, or in a spare moment before that.
      let made = null;
      return props.set(i, {
        x: toX((i % W) + w / 2), y: toY(Math.floor(i / W) + d / 2), hides: window.Kinds.SCENERY[layout[i]]?.hides,
        get image() { return made || (made = propSprite(i)); },
      });
    }

    function setProp(i, type) {
      layout[i] = type;
      if (!type) holes.delete(i);
      for (const n of [i, i - 1, i + 1, i - W, i + W]) {
        if (n < 0 || n >= W * H) continue;
        if (layout[n]) placeProp(n);
        else props.delete(n);
      }
    }

    function addUnit(unit) {
      units.set(unit.id, {
        unit, x: toX(unit.x), y: toY(unit.z), lastX: unit.x, lastZ: unit.z,
        travel: 0, shot: Infinity, engaged: 0, kneeling: false, muzzle: null, corpse: null, shove: null,
      });
    }

    function removeUnit(id) {
      units.delete(id);
    }

    // The ground is painted once for each map, and building sprites with it. A
    // map painted by hand has no number, so it goes by its ground. A big yard
    // takes seconds, so it is painted a piece at a time, each yielding the share
    // done, for a progress bar to move between them.
    function* paintGround(state) {
      const map = `${state.theme || 'field'}/${state.scene || ''}/${state.mapVersion}/${state.seed}`
        + (state.painted ? `/${state.bounds}/${state.terrain.join('')}` : '');
      if (map === groundSeed) return;
      // A hand-painted map is dressed with only what its ground says is there,
      // and a mission with a scene of its own with what the scene says.
      const scene = window.Scenes?.[state.scene] || null;
      const theme = state.theme || 'field', { layout: dress } = window.Kinds.SETTINGS[theme];
      const dressing = scene ? scene.dressing() : dress ? (state.painted ? state.dressing || {} : dress(state.seed, state.mapVersion === 1)) : null;
      const over = areaOf(state.bounds);
      const picture = window.Ground.paint(state.terrain, { theme, yard: dressing, props: state.props, area: over, ink: nearest, daisies: scene?.daisies });
      yield 0.3;
      let hiding = null;
      if (scene) {
        scene.paint(picture, over, nearest);
        yield 0.55;
        const lying = scene.lying();
        yield 0.85;
        baker.lay(picture, over, lying, scene.boxes());
        const things = scene.occluders?.() || [];
        if (things.length) hiding = window.Occlusion.create(baker.depths(things));
      } else if (dressing?.hose) baker.lay(picture, over, window.YardModels.lying(dressing), window.YardModels.lyingBoxes(dressing));
      groundSeed = map;
      area = over;
      floor = picture;
      cover = hiding;
      spoiled.clear();
      resize(); // a small map may want bigger pixels to fill the screen
      cache.clear();
      prepareSetting(state.theme);
    }

    function reset(state) {
      battle = state;
      fog = state.fog;
      setting = window.Scenes?.[state.scene] || null;
      Array.from(paintGround(state)); // all at once, unless it was painted ahead
      for (const [run, was] of spoiled) floor.set(was, run * RUN);
      spoiled.clear();
      units.clear();
      props.clear();
      particles = [];
      rockets = [];
      flagAt = null;
      flash = null;
      mark = null;
      selection = [];
      markers = [];
      terrain = state.terrain;
      logs = state.logs;
      flying = state.flying;
      sites = [];
      noises.length = 0;
      litter = [];
      holes.clear();
      layout = state.props.slice();
      layout.forEach((type, i) => type && placeProp(i));
      undrawn = [...props.keys()];
      Models.forget();
      state.units.forEach(addUnit);
      rides.clear();
      state.vehicles.forEach(addVehicle);
      prepareVehicles(state.vehicles);
      prepareSoldiers(state.units);
      drawnAt = null;
    }

    // ---------- effects ----------
    const add = (p) => particles.push({ age: 0, ...p });
    const spread = (n) => (Math.random() - 0.5) * n;

    function debris(x, z, color, count, power, random = Math.random) {
      const either = (n) => (random() - 0.5) * n;
      for (let k = 0; k < count; k++) {
        add({ type: 'chip', x, y: 0.5, z, vx: either(power), vy: 1 + random() * power * 0.7, vz: either(power), color: ink(color), life: 2.5 });
      }
    }

    function puff(x, y, z, color, radius, life, rise, alpha) {
      add({ type: 'puff', x, y, z, color: ink(color), radius, life, rise, alpha });
    }

    // A ragged burst: a flash, licks of flame, sparks, clods and some smoke.
    function bang(x, z, random = Math.random) {
      add({ type: 'flash', x, y: 0.4, z, life: 0.08, rays: Array.from({ length: 11 }, () => 8 + random() * 20) });
      for (let k = 0; k < 18; k++) {
        const a = random() * Math.PI * 2, speed = 0.8 + random() * 3.6;
        add({
          type: 'flame', x, y: 0.3, z, vx: Math.cos(a) * speed, vy: random() * 2.8, vz: Math.sin(a) * speed,
          size: 2 + random() * 4, life: 0.14 + random() * 0.28,
        });
      }
      for (let k = 0; k < 16; k++) {
        const a = random() * Math.PI * 2, speed = 4 + random() * 5;
        add({
          type: 'spark', x, y: 0.4, z, vx: Math.cos(a) * speed, vy: 1 + random() * 6, vz: Math.sin(a) * speed,
          life: 0.18 + random() * 0.35,
        });
      }
      for (let k = 0; k < 4; k++) {
        puff(x + (random() - 0.5) * 0.9, 0.3 + random() * 0.4, z + (random() - 0.5) * 0.9, k % 2 ? 0x35312c : 0x655c50,
          0.18 + random() * 0.14, 0.7 + random() * 0.7, 1.1, 0.6);
      }
      debris(x, z, 0x3b2a1a, 24, 6, random);
    }

    // One step of a loose effect: smoke rises; clods, flame and sparks fly.
    function advance(p, dt) {
      if (p.type === 'puff') p.y += p.rise * dt;
      if (p.type === 'chip' && (p.y > 0.03 || p.vy > 0)) {
        p.vy -= 12 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      if (p.type === 'flame' || p.type === 'spark') {
        const drag = (p.type === 'flame' ? 0.01 : 0.2) ** dt;
        p.vx *= drag;
        p.vz *= drag;
        if (p.type === 'spark') p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0, p.y + p.vy * dt);
        p.z += p.vz * dt;
      }
    }

    // World position of a point given relative to a soldier's facing.
    const ahead = (u, side, forward) => ({
      x: u.x + Math.sin(u.facing) * forward + Math.cos(u.facing) * side,
      z: u.z + Math.cos(u.facing) * forward - Math.sin(u.facing) * side,
    });

    function scorch(x, z) {
      const px = toX(x), py = toY(z);
      for (let dy = -17; dy <= 17; dy++) {
        const y = py + dy;
        const half = Math.floor(22 * Math.sqrt(1 - (dy / 17) ** 2) * (0.8 + Math.random() * 0.3));
        for (let x = px - half; x < px + half; x++) {
          const at = floorAt(x, y);
          if (at >= 0 && !wetAt(x / PPT, y / (PPT * SIN))) stain(at, DARKEN[floor[at]]); // water does not scorch
        }
      }
    }

    // A mortar thumps: a lick of flame and smoke straight up out of the tube, and
    // dust jumping from under its plate.
    function thump(v) {
      const u = v.unit, dir = facingOf(u), mouth = troops[u.team].mortarEnd(dir);
      const x = u.x + mouth.x, y = mouth.y, z = u.z + mouth.z;
      const behind = away(dir) ? v : null;
      add({ type: 'flash', x, y, z, behind, life: 0.07, rays: Array.from({ length: 7 }, () => 4 + Math.random() * 6) });
      for (let k = 0; k < 6; k++) {
        add({
          type: 'flame', x, y, z, behind, vx: spread(0.7), vy: 2 + Math.random() * 3, vz: spread(0.7),
          size: 1.5 + Math.random() * 2, life: 0.12 + Math.random() * 0.16,
        });
      }
      for (let k = 0; k < 4; k++) {
        puff(x + spread(0.2), y + k * 0.22, z + spread(0.2), 0xbcb8aa, 0.08 + k * 0.025, 0.7 + k * 0.2, 0.7, 0.85);
        particles[particles.length - 1].behind = behind;
      }
      // Dust jumping from round the mortar's plate. Only the near half, or the far
      // side would be drawn over it; and behind him when the mortar is.
      const foot = troops[u.team].mortarEnd(dir, 'rear'), dustBehind = foot.z < -0.05 ? v : null;
      for (let k = 0; k <= 4; k++) {
        const a = (k / 4) * Math.PI;
        puff(u.x + foot.x + Math.cos(a) * 0.27, 0.04, u.z + foot.z + Math.sin(a) * 0.2, 0x8a7a5c, 0.06,
          0.35 + Math.random() * 0.2, 0.3, 0.8);
        particles[particles.length - 1].behind = dustBehind;
      }
    }

    function onEvent(e) {
      light.hear(e);
      if (e.type === 'windup' || e.type === 'load') {
        const v = units.get(e.id);
        if (v) v.engaged = 2.5;
      } else if (e.type === 'thump') {
        const v = units.get(e.id);
        if (!v) return;
        v.shot = 0;
        v.engaged = 2.5;
        v.fired = true;
        thump(v);
      } else if (e.type === 'shot' || e.type === 'launch' || e.type === 'throw') {
        const ride = rides.get(e.id), rider = units.get(e.id);
        // A man in a jeep has no figure of his own to fire from: the jeep does.
        const from = ride || (rider?.unit.aboard && rides.get(rider.unit.aboard));
        if (ride) ride.shot = 0;
        if (from) {
          if (e.type !== 'shot') return;
          add({ type: 'tracer', from, x: e.x, y: 1.2, z: e.z, tx: e.tx, ty: 0.7, tz: e.tz, life: 0.06 });
          if (e.hit) puff(e.tx, 0.7, e.tz, 0x9b9276, 0.14, 0.25, 0.5, 0.9);
          else puff(e.tx, 0.1, e.tz, 0x6c573a, 0.18, 0.45, 0.6, 0.9);
          return;
        }
        const v = units.get(e.id);
        if (!v) return;
        v.shot = 0;
        v.engaged = 2.5;
        v.fired = true; // hidden from now on, he is outlined
        if (e.type !== 'shot') return; // no tracer for a rocket or grenade
        const muzzle = ahead(v.unit, 0.04, 0.78);
        add({ type: 'tracer', from: v, x: muzzle.x, y: 1, z: muzzle.z, tx: e.tx, ty: 0.7, tz: e.tz, life: 0.06 });
        if (e.hit) puff(e.tx, 0.7, e.tz, 0x9b9276, 0.14, 0.25, 0.5, 0.9);
        else puff(e.tx, 0.1, e.tz, 0x6c573a, 0.18, 0.45, 0.6, 0.9);
      } else if (e.type === 'boom') {
        bang(e.x, e.z);
        scorch(e.x, e.z);
        // A mortar round comes down hard: a tall gout of earth and smoke, and a
        // wider black patch.
        if (e.heavy) {
          debris(e.x, e.z, 0x6c573a, 22, 9);
          for (let k = 0; k < 7; k++) {
            puff(e.x + spread(0.5), 0.2 + k * 0.28, e.z + spread(0.5), k % 2 ? 0x4a4036 : 0x655c50, 0.34 - k * 0.025, 0.8 + k * 0.1, 0.9, 0.75);
          }
          for (let k = 0; k < 3; k++) scorch(e.x + spread(0.9), e.z + spread(0.6));
        }
        // Toys standing near rock on their bases; those already down, and what
        // they dropped, are thrown again.
        shove(e, e.heavy ? 2.8 : 2.3);
        for (const v of units.values()) {
          if (v.corpse && Math.hypot(v.corpse.x - e.x, v.corpse.z - e.z) < 1.6) casualties.toss(v.corpse, e);
        }
        litter = litter.filter((gear) => {
          if (Math.hypot(gear.x - e.x, gear.z - e.z) >= 1.6) return true;
          burst({ sprite: gear.sprite, x: gear.x, y: 0.2, z: gear.z, yaw: Math.random() * Math.PI }, e, 1);
          return false;
        });
      } else if (e.type === 'down') {
        const v = units.get(e.id);
        if (!v) return;
        v.corpse = casualties.down(v.unit, facingOf(v.unit), e.blast, e.from);
        if (e.blast) debris(v.unit.x, v.unit.z, COLORS[e.team], 6, 4);
      } else if (e.type === 'shatter') {
        for (const piece of Models.shards(e.prop, e.i, layout)) if (piece.kind !== 'log') burst(piece, e, 1.3);
        for (const i of e.cells || [e.i]) setProp(i, null); // a big thing covers several
      } else if (e.type === 'scenery') { // put down or taken away by a mission
        for (const [i, type] of e.cells) setProp(i, type);
      } else if (e.type === 'wrecked') {
        // It flies apart into its own pieces.
        const team = e.team === 'tan' ? 'tan' : 'green';
        for (const [piece, x, y, z] of window.VehicleModels.PIECES[e.kind]) {
          const [dx, dz] = about(x, z, e.facing);
          burst({ sprite: (yaw, spin) => wreckage(team, piece, yaw, spin), x: e.x + dx, y, z: e.z + dz, yaw: Math.random() * Math.PI },
            e, 1.5);
        }
        for (let k = 0; k < 3; k++) bang(e.x + spread(1.4), e.z + spread(1.4));
        for (let k = 0; k < 4; k++) scorch(e.x + spread(1.2), e.z + spread(1));
        shove(e, 2.8);
        rides.delete(e.id);
      } else if (e.type === 'sunk') {
        litter = litter.filter((g) => Math.floor(g.z) * W + Math.floor(g.x) !== e.i);
        for (let k = 0; k < 6; k++) splash((e.i % W) + Math.random(), Math.floor(e.i / W) + Math.random());
      } else if (e.type === 'splash') {
        splash(e.x, e.z);
      } else if (e.type === 'breach') {
        breach(e);
        holes.set(e.i, e.blown);
        placeProp(e.i);
      } else if (e.type === 'collapse') {
        collapse(e);
      }
    }

    function sync(state, dt) {
      for (const u of state.units) {
        const v = units.get(u.id);
        if (!v) continue;
        v.unit = u;
        if (!u.alive) {
          v.corpse = v.corpse || casualties.down(u, facingOf(u), false, null);
          casualties.update(v.corpse, dt);
          continue;
        }
        v.travel = u.moving ? v.travel + Math.hypot(u.x - v.lastX, u.z - v.lastZ) : 0;
        v.lastX = u.x;
        v.lastZ = u.z;
        // Ignore sub-pixel nudges from soldiers jostling one another.
        if (Math.abs(u.x * PPT - v.x) > 0.8) v.x = toX(u.x);
        if (Math.abs(u.z * PPT * SIN - v.y) > 0.8) v.y = toY(u.z);
        v.shot += dt;
        v.engaged = Math.max(0, v.engaged - dt);
        if (v.shove) v.shove.t += dt;
      }
      for (const v of state.vehicles) {
        if (!rides.has(v.id)) addVehicle(v);
        const r = rides.get(v.id);
        r.vehicle = v;
        if (Math.abs(v.x * PPT - r.x) > 0.8) r.x = toX(v.x);
        if (Math.abs(v.z * PPT * SIN - r.y) > 0.8) r.y = toY(v.z);
        r.shot += dt;
        r.dust -= dt;
        if (v.moving && dt && r.dust <= 0) { // dust kicked up behind
          r.dust = 0.1;
          puff(v.x - Math.sin(v.facing) * 1.2 + spread(0.6), 0.15, v.z - Math.cos(v.facing) * 1.2 + spread(0.4), 0x8a7a5c, 0.16, 0.5, 0.5, 0.6);
        }
      }
      rockets = state.rockets;
      logs = state.logs;
      flying = state.flying;
      sites = state.units.filter((u) => u.alive && u.order === 'build').flatMap((u) => u.sites);
      const after = []; // things to add once the list has been gone through
      particles = particles.filter((p) => {
        p.age += dt;
        advance(p, dt);
        if (p.type === 'shard') {
          p.vy -= 13 * dt;
          if (p.kind === 'leaves' || p.kind === 'needles' || p.kind === 'petal') { // they drift down
            const drag = 0.12 ** dt;
            p.vx *= drag;
            p.vy *= drag;
            p.vz *= drag;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
          p.spin += p.rate * dt;
          if (p.y <= 0.1 && p.vy <= 0) {
            p.y = 0.1;
            if (p.vy > -2.2) {
              settle(p);
              return false;
            }
            p.vy *= -0.3; // one or two bounces
            p.vx *= 0.5;
            p.vz *= 0.5;
            p.rate *= 0.5;
          }
        }
        if (p.age < p.life) return true;
        if (p.then) after.push(p.then);
        if (p.type === 'shard') settle(p);
        return false;
      });
      after.forEach((then) => then());
      splashes.splice(0).forEach(([x, z]) => splash(x, z));
      battle = state;
      fog?.look(state, setting?.eyes?.(state));
    }

    // ---------- drawing into the 8-bit screen (coordinates are map pixels) ----------
    // `beacon` is set while drawing what keeps its own colours by night, as in the
    // lantern's light, so that it shows against the dark.
    let beacon = false;
    function dot(x, y, color) {
      x -= cx;
      y -= cy;
      if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;
      screen[y * canvas.width + x] = color;
      if (beacon) toys[y * canvas.width + x] = 2;
    }

    function fill(x, y, w, h, color) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x + i, y + j, color);
    }

    // Translucency is a checkered stipple, since indices cannot be mixed.
    function disc(x, y, radius, color, alpha = 1) {
      for (let dy = -radius; dy <= radius; dy++) {
        const half = Math.floor(Math.sqrt(radius * radius - dy * dy + radius));
        for (let i = x - half; i <= x + half; i++) {
          if (alpha >= 1 || BAYER[((y + dy) & 3) * 4 + (i & 3)] < alpha * 16) dot(i, y + dy, color);
        }
      }
    }

    // With `through`, only a stipple of it is drawn, where that says so.
    function ring(x, y, radius, color, row, through) {
      for (let a = 0; a < Math.PI * 2; a += 0.6 / radius) {
        const px = Math.round(x + Math.cos(a) * radius), py = Math.round(y + Math.sin(a) * radius * SIN);
        const odd = (px + py) & 1;
        // Where a thing hides it, only a stipple of it shows.
        if (through ? odd && through(px, py) : row === undefined || !cover?.hides(px, py, row) || odd) dot(px, py, color);
      }
    }

    // The box in the field's pixels round a scene item's figure.
    function bounds({ x, y, sink = 0, layers }) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [layer, dx, dy] of layers) {
        if (!layer) continue;
        const left = x + dx + layer.x, top = y + sink + dy + layer.y;
        x0 = Math.min(x0, left);
        y0 = Math.min(y0, top);
        x1 = Math.max(x1, left + layer.w);
        y1 = Math.max(y1, top + layer.h);
      }
      return [x0, y0, x1, y1];
    }

    // Calls visit(x, y) for each solid pixel of an item's figure, in the field's pixels.
    function solid({ x, y, sink = 0, layers }, visit) {
      for (const [layer, dx, dy] of layers) {
        if (!layer) continue;
        const left = x + dx + layer.x, top = y + sink + dy + layer.y;
        for (let i = 0; i < layer.pix.length; i++) if (layer.pix[i]) visit(left + (i % layer.w), top + Math.floor(i / layer.w));
      }
    }

    // Buildings, trees and vehicles, as last drawn: tall enough to lose a man
    // behind. Each has the box round it.
    let hiders = [];
    const depthOf = (s) => s.depth ?? s.y;
    // Those of them drawn over an item, standing further south.
    function inFront(s) {
      const [x0, y0, x1, y1] = bounds(s), z = depthOf(s);
      return hiders.filter((h) => depthOf(h) > z && h.box[0] < x1 && h.box[2] > x0 && h.box[1] < y1 && h.box[3] > y0);
    }
    const behindAny = (front, x, y) => front.some((h) => covers(h, x, y));

    // Whether nearly all of a man's figure is behind something. Looked for again
    // only when he, or what is before him, moves or is drawn differently.
    function buried(v) {
      const near = !!cover?.near(v.x - 40, v.y - 60, v.x + 40, v.y + 20);
      if (!near && !hiders.length) return false;
      const s = { x: v.x, y: v.y, ...unitImage(v) }, front = inFront(s);
      if (!near && !front.length) return false;
      const key = [cover, s.sink, ...[s, ...front].flatMap((t) => [t.x, t.y, ...t.layers.flat()])], was = v.buried;
      if (was && was.key.length === key.length && key.every((part, i) => part === was.key[i])) return was.is;
      let all = 0, behind = 0;
      solid(s, (x, y) => {
        all++;
        if ((near && cover.hides(x, y, v.y)) || behindAny(front, x, y)) behind++;
      });
      v.buried = { key, is: behind > 0.85 * all };
      return v.buried.is;
    }

    // Paints for something on ground row `row`, leaving out what a thing covers,
    // and noting in `masked` that some of it was.
    let masked = false;
    const covered = (paint, row) => (at, color) => {
      if (cover.hides((at % canvas.width) + cx, Math.floor(at / canvas.width) + cy, row)) masked = true;
      else paint(at, color);
    };

    // The edge of as much of a hidden man as `hidden` says is covered, two
    // pixels wide.
    let figure = new Uint8Array(0); // his solid pixels, in the box round them
    function outline(s, hidden, colour) {
      const [x0, y0, x1, y1] = bounds(s);
      const wide = x1 - x0 + 2, size = wide * (y1 - y0 + 2); // a clear pixel all round
      if (figure.length < size) figure = new Uint8Array(size);
      else figure.fill(0, 0, size);
      let any = false; // a man only beside a thing is not outlined
      solid(s, (x, y) => {
        figure[(y - y0 + 1) * wide + x - x0 + 1] = 1;
        any = any || hidden(x, y);
      });
      if (!any) return;
      const trace = (x, y) => {
        const sx = x - cx, sy = y - cy;
        if (sx < 0 || sy < 0 || sx >= canvas.width || sy >= canvas.height || !hidden(x, y)) return;
        screen[sy * canvas.width + sx] = colour;
        toys[sy * canvas.width + sx] = 1;
      };
      for (let at = wide; at < size - wide; at++) {
        if (!figure[at]) continue;
        const x = x0 - 1 + (at % wide), y = y0 - 1 + Math.floor(at / wide);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (figure[at + dy * wide + dx]) continue;
          trace(x, y);
          trace(x + dx, y + dy);
        }
      }
    }

    // Calls paint(screenIndex, pixel) for each solid pixel of a layer that is on screen.
    function each(layer, x, y, paint) {
      if (!layer) return;
      const left = x + layer.x - cx, top = y + layer.y - cy;
      const x0 = Math.max(0, -left), x1 = Math.min(layer.w, canvas.width - left);
      const y1 = Math.min(layer.h, canvas.height - top);
      for (let j = Math.max(0, -top); j < y1; j++) {
        const from = j * layer.w, to = (top + j) * canvas.width + left;
        for (let i = x0; i < x1; i++) if (layer.pix[from + i]) paint(to + i, layer.pix[from + i]);
      }
    }

    // Shadows are soft, and overlapping ones darken the ground only once: first
    // each pixel's depth is found, from [sprite, x, y, row] spots, then it is
    // darkened. What a thing hides of the ground row `row` casts none there.
    function castShadows(spots) {
      for (const [layer, x, y, row] of spots) {
        if (!layer) continue;
        const soft = light.soften(layer);
        let paint = (at, depth) => { if (depth > shaded[at]) shaded[at] = depth; };
        const left = x + soft.x, top = y + soft.y;
        if (cover && row < Infinity && cover.near(left, top, left + soft.w, top + soft.h)) paint = covered(paint, row);
        each(soft, x, y, paint);
      }
      for (const [layer, x, y] of spots) {
        if (!layer) continue;
        each(light.soften(layer), x, y, (at) => {
          if (!shaded[at]) return;
          screen[at] = light.shadows[shaded[at]][screen[at]];
          shaded[at] = 0;
        });
      }
    }
    let toy = 0; // 1 while what is being drawn is a toy
    const drawPixel = (at, color) => { screen[at] = color; toys[at] = toy; };

    function drawGround() {
      screen.fill(0);
      const x0 = Math.max(area.x, cx), x1 = Math.min(area.x + area.w, cx + canvas.width);
      for (let y = Math.max(area.y, cy); y < Math.min(area.y + area.h, cy + canvas.height) && x1 > x0; y++) {
        const from = floorAt(x0, y);
        screen.set(floor.subarray(from, from + x1 - x0), (y - cy) * canvas.width + x0 - cx);
      }
    }

    // Bridge sections are laid over the ground, under everything else.
    function drawBridges() {
      const bridged = (x, z) => x >= 0 && z >= 0 && x < W && z < H && terrain[z * W + x] === BRIDGE;
      const top = Math.max(0, Math.floor(cy / (PPT * SIN)) - 2);
      const bottom = Math.min(H, Math.ceil((cy + canvas.height) / (PPT * SIN)) + 2);
      const tiles = [];
      for (let z = top; z < bottom; z++) {
        for (let x = 0; x < W; x++) {
          if (!bridged(x, z) || toX(x + 1) < cx - 8 || toX(x) > cx + canvas.width + 8) continue;
          const joins = [bridged(x, z - 1), bridged(x, z + 1), bridged(x - 1, z), bridged(x + 1, z)];
          const key = joins.map(Number).join('');
          if (!bridges.has(key)) bridges.set(key, baker.sprite(Models.bridge(...joins), 128, 112, 56, 72, 6));
          tiles.push([bridges.get(key), toX(x + 0.5), toY(z + 0.5)]);
        }
      }
      if (!tiles.length) return;
      castShadows(tiles.map(([sprite, x, y]) => [sprite.shadow, x, y]));
      for (const [sprite, x, y] of tiles) each(sprite.body, x, y, drawPixel);
    }

    // The ripple where a man stands in the water; `front` is the half nearer us.
    function ripple(x, y, front) {
      for (let a = front ? 0 : Math.PI; a < (front ? Math.PI : Math.PI * 2); a += 0.09) {
        dot(Math.round(x + Math.cos(a) * 10), Math.round(y + Math.sin(a) * 10 * SIN), ink(0x8fb4be));
      }
    }

    // What to draw for a soldier now: shadow, layers and any muzzle flash.
    function unitImage(v) {
      const u = v.unit, set = troops[u.team];
      const dir = facingOf(u);
      const kind = u.kind === 'leader' ? 'rifle' : u.kind;
      const shooting = SHOT[Math.floor(v.shot / FRAME)];
      const rest = u.moving ? `walk${Math.floor(v.travel * 4.5) % WALK}` : null;
      // Getting through a low way, he is flat on his belly.
      if (kind === 'rifle' && setting?.crawls?.(battle, u)) {
        v.kneeling = true;
        return { dir, ...set.compose('rifle_prone', shooting || 'aim', dir) };
      }
      // With his arms up, he is carrying something overhead, or cheering.
      if (u.hoist) {
        v.kneeling = false;
        return { dir, ...set.compose('hoist', rest || 'ready', dir) };
      }
      let name;
      if (kind === 'grenade') {
        // Arm back, let go, then swing through.
        name = u.windup > 0 ? 'windup' : v.shot < 2 * FRAME ? 'throw' : v.shot < 5 * FRAME ? 'follow' : rest || 'ready';
      } else if (kind === 'mortar') {
        // Round up over the muzzle, down the tube, then doubled away from the thump.
        // Part set up, he is swinging it off his back, planting it or picking it up.
        const held = u.set > 0 && u.set < window.Sim.SETUP;
        name = u.windup > 0 ? (u.windup > window.Sim.DROP * 0.45 ? 'lift' : 'drop')
          : rest || (held ? (u.set < window.Sim.SETUP / 2 ? 'swing' : 'setup')
            : v.shot < 7 * FRAME ? 'duck' : u.set > 0 ? 'wait' : 'ready');
      } else if (kind === 'rocket') {
        name = shooting || rest || (v.engaged > 0 || u.order === 'defend' ? 'kneel' : 'ready');
      } else {
        // He holds his aim for the shot, even on the move, so the flash is on his barrel.
        name = shooting || rest || (v.engaged > 0 ? 'aim' : 'ready');
      }
      v.kneeling = (kind === 'rocket' && (name === 'kneel' || !!shooting))
        || (kind === 'mortar' && name !== 'ready' && name !== rest);
      // A man who has got down is another figure altogether.
      if (kind === 'rifle' && u.posture && !u.moving) {
        v.kneeling = true;
        return { dir, ...set.compose(`rifle_${u.posture}`, name, dir) };
      }
      return { dir, ...set.compose(kind, name, dir) };
    }

    // A toy flag: a stiff moulded pennant on a pole, standing on a disc unless a
    // man is carrying it.
    function flag(x, y, team, planted) {
      const edge = ink(0x0a0805), cloth = ink(COLORS[team]);
      if (planted) {
        disc(x, y, 7, edge);
        disc(x, y - 1, 6, cloth);
      }
      fill(x - 2, y - 40, 4, 40, edge);
      fill(x - 1, y - 39, 2, 38, ink(0xcfc9a8));
      for (let i = 0; i < 20; i++) {
        const top = y - 39 + Math.round((Math.sin(i * 0.45 - markerClock * 6) * 2 * i) / 20);
        const tall = 14 - Math.floor(i / 3);
        fill(x + 2 + i, top - 1, 1, tall + 2, edge);
        if (i < 19) fill(x + 2 + i, top, 1, tall, cloth);
      }
    }

    // Points down at a man, bobbing, so he can be found in a crowd.
    function arrow(x, y) {
      const top = y - 58 + Math.round(Math.sin(markerClock * 5) * 2);
      for (let i = 0; i < 8; i++) fill(x - 8 + i, top + i, 17 - 2 * i, 2, ink(0x0a0805));
      for (let i = 0; i < 6; i++) fill(x - 6 + i, top + 1 + i, 13 - 2 * i, 1, ink(0xffe25a));
    }

    // A phone turned over may send `resize` late, before the new size is in place,
    // or not at all, so each frame looks for itself. The column that widens for
    // building is found the same way.
    function refit() {
      const space = room();
      if (space.width > 0 && space.height > 0 && fitted !== `${space.width}x${space.height}`) resize();
    }

    // With `still`, nothing on the board is stirring, so it is drawn again only if
    // the view or the board has changed. With `dim`, it is darkened through the
    // palette, to sit behind a menu or a page.
    function render(still, dim) {
      refit();
      if (!floor) return;
      cx = Math.round(cam.x);
      cy = Math.round(cam.y);
      const where = `${cx},${cy},${!!dim}`;
      if (still && where === drawnAt) return;
      drawnAt = where;
      drawGround();
      light.water(screen, canvas.width, canvas.height, cx, cy, terrain);
      drawBridges();

      const seen = (x, y) => x > cx - 140 && x < cx + canvas.width + 140 && y > cy - 80 && y < cy + canvas.height + 140;
      const scene = [];
      for (const p of props.values()) {
        if (seen(p.x, p.y)) scene.push({ x: p.x, y: p.y, hides: p.hides, shadow: p.image.shadow, layers: [[p.image.body, 0, 0]] });
      }
      // The vehicles' pictures are made first: they hide men, as buildings and
      // trees do.
      for (const r of rides.values()) {
        r.image = seen(r.x, r.y) ? rideImage(r) : null;
        if (r.image) r.image.hides = true;
      }
      hiders = [...scene, ...[...rides.values()].map((r) => r.image)].filter((s) => s?.hides);
      for (const h of hiders) h.box = bounds(h);
      let leader = null;
      for (const v of units.values()) {
        v.muzzle = null;
        v.image = null;
        if (!v.unit.alive) {
          if (!v.corpse) continue;
          const image = casualties.image(v.corpse);
          if (!seen(image.x, image.y)) continue;
          if (image.height !== undefined) disc(image.x, image.y, 6, ink(0x0a0805), 0.45);
          else if (wetAt(v.corpse.x, v.corpse.z)) Object.assign(image, { sink: 5, shadow: null });
          image.toy = true;
          scene.push(image);
          continue;
        }
        if (v.unit.aboard) continue; // he shows as part of what he rides in
        v.concealed = v.unit.team === 'tan' && !v.fired && !unseen(v.unit) && buried(v);
        if (v.concealed || !seen(v.x, v.y) || unseen(v.unit)) continue; // nothing of him shows
        const image = unitImage(v);
        const wading = wetAt(v.unit.x, v.unit.z);
        // Rocking from a knock shows when he is doing nothing else.
        if (v.shove && !wading) {
          const u = v.unit, busy = u.moving || v.shot < 4 * FRAME || u.windup > 0 || v.kneeling;
          const rocking = !busy && casualties.shoved(u, facingOf(u), v.shove.to, v.shove.t);
          if (rocking) Object.assign(image, rocking);
          else if (!busy) v.shove = null;
        }
        if (wading) {
          image.sink = v.kneeling ? 3 : 7;
          image.shadow = null;
          image.layers = image.layers.slice(1); // no base plate under water
        }
        if (image.mouth) {
          const [mx, my] = image.mouth[image.mouth.length >> 1];
          v.muzzle = [v.x + mx, v.y + (image.sink || 0) + my];
        }
        // A man climbing is drawn over what he climbs, though he stands south of
        // it, and one in the can over the ground inside.
        const over = v.unit.sortZ ?? setting?.inside?.(battle, v.unit);
        // Up on something that leans, he is drawn higher, but is still over the
        // same ground.
        const lift = setting?.lift?.(battle, v.unit) || 0;
        const depth = over === undefined ? (lift ? v.y : undefined) : toY(over);
        v.image = { x: v.x, y: v.y - lift, depth, view: v, toy: true, ...image };
        scene.push(v.image);
        if (v.unit.kind === 'leader') leader = v;
      }

      for (const r of rides.values()) if (r.image) scene.push(r.image);

      // Loose logs waiting to be collected, and gear that men have lost.
      const lift = Math.round((LIFT - 0.1) * PPT * COS);
      const lying = (thing, sprite, toy) => {
        const x = toX(thing.x), y = toY(thing.z);
        if (sprite) scene.push({ x, y, toy, shadow: { ...sprite, x: sprite.x + 2, y: sprite.y + lift + 2 }, layers: [[sprite, 0, lift]] });
      };
      for (const log of logs) if (seen(toX(log.x), toY(log.z))) lying(log, looseSprite('log', yawOf(log.yaw), 0));
      for (const p of flying) {
        if (p.wait > 0 || !seen(toX(p.x), toY(p.z))) continue;
        const spin = ((Math.floor(p.spin) % SPINS) + SPINS) % SPINS;
        scene.push({
          x: toX(p.x), y: toY(p.z),
          layers: [[looseSprite('log', yawOf(p.yaw), spin), 0, -Math.round((p.y - LIFT) * PPT * COS)]],
        });
        if (p.y > 0.3) disc(toX(p.x), toY(p.z), 3, ink(0x0a0805), 0.45);
      }
      for (const gear of litter) {
        if (!seen(toX(gear.x), toY(gear.z))) continue;
        if (gear.stand) scene.push({ x: toX(gear.x), y: toY(gear.z), toy: true, shadow: gear.stand.shadow, layers: [[gear.stand.body, 0, 0]] });
        else lying(gear, gear.image, true);
      }
      // What is thrown up out of a mortar pointing away from the camera is behind
      // its man.
      for (const p of particles) {
        if (p.behind) scene.push({ x: toX(p.x), y: p.behind.y - 1, layers: [], draw: () => drawParticle(p) });
      }
      const hidden = new Set();
      for (const r of rockets) {
        const v = r.kind === 'mortar' && units.get(r.id), k = r.t / r.total;
        if (!v || k > 0.1 || !away(facingOf(v.unit))) continue;
        hidden.add(r);
        scene.push({ x: v.x, y: v.y - 1, layers: [], draw: () => drawShell(r, k) });
      }

      // Loose pieces take their place among the scenery, by the ground under them.
      for (const p of particles) {
        if (p.type === 'topple') {
          const image = p.frame(Math.min(p.count - 1, Math.floor((p.age / p.life) * p.count)));
          scene.push({ x: p.x, y: p.y, shadow: image.shadow, layers: [[image.body, 0, 0]] });
        } else if (p.type === 'shard' && seen(toX(p.x), toY(p.z))) {
          const spin = ((Math.floor(p.spin) % SPINS) + SPINS) % SPINS;
          scene.push({
            x: toX(p.x), y: toY(p.z), toy: !!p.sprite,
            layers: [[p.sprite ? p.sprite(yawOf(p.yaw), spin) : looseSprite(p.kind, yawOf(p.yaw), spin), 0,
              -Math.round((p.y - LIFT) * PPT * COS)]],
          });
          if (p.y > 0.3) disc(toX(p.x), toY(p.z), 3, ink(0x0a0805), 0.45);
        }
      }

      // Flags stand among the soldiers; a carried one rides on its man's back.
      for (const m of markers) {
        if (m.type !== 'flag') continue;
        const bearer = m.carrier && units.get(m.carrier);
        const x = bearer ? bearer.x - 4 : toX(m.x), y = bearer ? bearer.y : toY(m.z);
        if (seen(x, y)) scene.push({ x, y: y + (bearer ? 1 : 0), draw: () => flag(x, y - (bearer ? 14 : 0), m.team, !bearer) });
      }

      if (setting) scene.push(...setting.covers(battle, baker));
      // The ground each is over, for what hides it.
      const rowOf = (s) => s.row ?? s.depth ?? s.y;
      castShadows(scene.map((s) => [s.shadow, s.x, s.y, rowOf(s)]));

      // Rings go round a man's base, far enough out that it never covers them.
      const around = (v) => (v.vehicle ? Math.round(v.vehicle.radius * PPT) + 13 : troops[v.unit.team].half + 3);
      const ringed = (id) => {
        const v = units.get(id);
        return v ? (v.unit.alive && !v.unit.aboard && !v.concealed ? v : null) : rides.get(id);
      };
      const circle = (v, radius, color) => {
        ring(v.x, v.y, radius, color, v.image ? rowOf(v.image) : v.y);
        if (v.image) (v.image.rings || (v.image.rings = [])).push([radius, color]);
      };
      // The leader's yellow ring goes with him into a vehicle.
      for (const r of rides.values()) {
        if (r.vehicle.crew.some((id) => units.get(id)?.unit.kind === 'leader')) leader = r;
      }
      if (leader) {
        circle(leader, around(leader) + 1, ink(0xe8d85a));
        circle(leader, around(leader), ink(0x8a7c22));
      }
      // Soldiers picked out for their own orders are ringed in white.
      for (const id of selection) {
        const v = ringed(id);
        if (!v) continue;
        const radius = around(v) + (v === leader ? 3 : 0); // outside the leader's yellow
        circle(v, radius + 1, ink(0xf4f4e8));
        circle(v, radius, ink(0xb4b4a8));
      }
      const aimed = marked && ringed(marked);
      if (aimed) {
        circle(aimed, around(aimed) + 1, ink(SIGHT_INK.fire));
        circle(aimed, around(aimed), ink(SIGHT_INK.fire));
      }
      if (flagAt) {
        ring(toX(flagAt.x), toY(flagAt.z), 15, ink(0xffe25a));
        ring(toX(flagAt.x), toY(flagAt.z), 7, ink(0xffe25a));
      }
      // A dashed circle marks the ground to bring things home to.
      for (const m of markers) {
        if (!m.zone) continue;
        const radius = m.zone * PPT;
        for (let a = 0; a < Math.PI * 2; a += 1 / radius) {
          if (Math.floor(a * 10) % 2) continue;
          const x = Math.round(toX(m.x) + Math.cos(a) * radius), y = Math.round(toY(m.z) + Math.sin(a) * radius * SIN);
          dot(x, y, ink(COLORS[m.team]));
          dot(x, y + 1, ink(COLORS[m.team]));
        }
      }
      // Where bridge sections are about to be laid, outlined in dashes.
      for (const i of sites) {
        const x = (i % W) * PPT, y0 = toY(Math.floor(i / W)) + 1, y1 = toY(Math.floor(i / W) + 1) - 1;
        for (let k = 0; k < PPT; k++) if (k % 6 < 3) { dot(x + k, y0, ink(0xffe25a)); dot(x + k, y1, ink(0xffe25a)); }
        for (let y = y0; y < y1; y++) if ((y - y0) % 6 < 3) { dot(x + 1, y, ink(0xffe25a)); dot(x + PPT - 2, y, ink(0xffe25a)); }
      }
      if (cursorAt) {
        const x = Math.floor(cursorAt.x) * PPT - cx, z = Math.floor(cursorAt.z);
        for (let y = toY(z) - cy; y < toY(z + 1) - cy; y++) {
          for (let i = Math.max(0, x); i < Math.min(canvas.width, x + PPT); i++) {
            if (y >= 0 && y < canvas.height) screen[y * canvas.width + i] = HIGHLIGHT[screen[y * canvas.width + i]];
          }
        }
      }

      scene.sort((a, b) => (a.depth ?? a.y) - (b.depth ?? b.y));
      // One of ours, or a tan man who has fired, shows through what is before
      // him, outlined, once the last of it is drawn.
      const shows = (s) => {
        const man = s.view?.unit;
        return !!man && man.order !== 'held' && (man.team === 'green' || s.view.fired);
      };
      const outlined = (s, hidden) => outline(s, hidden, ink(s.view.unit.team === 'green' ? 0x8fdc4a : 0xf0d4a0));
      const due = new Map(); // place in the scene: whom to show once it is drawn
      scene.forEach((s, i) => { if (s.hides) s.place = i; });
      for (const s of scene) {
        if (!hiders.length || !s.view?.unit.alive) continue;
        s.front = inFront(s);
        if (!s.front.length || !shows(s)) continue;
        const last = Math.max(...s.front.map((h) => h.place));
        due.set(last, [...(due.get(last) || []), s]);
      }
      const through = (s) => {
        const hidden = (x, y) => behindAny(s.front, x, y);
        toy = 0;
        outlined(s, hidden);
        for (const [radius, color] of s.rings || []) ring(s.x, s.y, radius, color, undefined, hidden);
      };
      toys.fill(0);
      for (const [i, s] of scene.entries()) {
        if (s.draw) {
          s.draw();
          continue;
        }
        toy = s.toy ? 1 : 0;
        // A man in the water sinks a little and is cut off at the surface.
        const sink = s.sink || 0, surface = s.sink ? (s.y + 1 - cy) * canvas.width : Infinity;
        let paint = s.sink ? (at, color) => { if (at < surface) drawPixel(at, color); } : drawPixel;
        const row = rowOf(s), cut = !!cover && row < Infinity && cover.near(...bounds(s));
        if (cut) paint = covered(paint, row);
        masked = false;
        const flash = () => {
          const at = (mouth) => mouth.map(([x, y]) => [s.x + x, s.y + sink + y]);
          if (s.mouth) muzzleFlash(dot, at(s.mouth), s.dir, s.age);
          if (s.blast) muzzleFlash(dot, at(s.blast.mouth), s.blast.dir, s.blast.age);
        };
        // Firing away from the camera, the flash is behind his head and body.
        const behind = away(s.dir);
        if (s.sink) ripple(s.x, s.y, false);
        s.layers.forEach(([layer, dx, dy], i) => {
          if (behind && i === s.layers.length - 1) flash();
          each(layer, s.x + dx, s.y + sink + dy, paint);
        });
        if (!behind) flash();
        if (s.sink) ripple(s.x, s.y, true);
        // What a thing painted into the ground hides of him is outlined.
        if (cut && masked && shows(s)) outlined(s, (x, y) => cover.hides(x, y, row));
        for (const man of due.get(i) || []) through(man);
      }
      toy = 0;

      for (const s of scene) {
        const u = s.ride ? s.ride.vehicle : s.view && s.view.unit;
        if (!u || !u.alive || u.hp >= u.maxHp) continue;
        const top = s.y - (s.ride ? 58 : s.view.kneeling ? 34 : 42), wide = s.ride ? 30 : 16;
        fill(s.x - (wide >> 1) - 1, top, wide + 2, 4, ink(0x0a0805));
        fill(s.x - (wide >> 1), top + 1, Math.max(1, Math.round((wide * u.hp) / u.maxHp)), 2, ink(u.team === 'tan' ? 0xf0d4a0 : 0x8fdc4a));
      }

      for (const m of markers) {
        if (m.type !== 'arrow') continue;
        if (m.unit === undefined) arrow(toX(m.x), toY(m.z));
        else {
          const v = units.get(m.unit);
          if (v && v.unit.alive && !v.concealed) arrow(v.x, v.y);
        }
      }

      const fogged = fog?.paint(screen, canvas.width, canvas.height, cx, cy);
      drawSpray();
      for (const p of particles) if (!p.behind) drawParticle(p);
      for (const r of rockets) {
        if (hidden.has(r)) continue;
        const k = Math.min(1, r.t / r.total);
        if (r.kind === 'grenade') {
          // A high lob, with a shadow on the ground to show where it is heading.
          const height = 1.3 + Math.sin(Math.PI * k) * 1.8 - 1.3 * k * k;
          disc(toX(r.x), toY(r.z), 2, ink(0x0a0805), 0.6);
          disc(toX(r.x), toY(r.z, height), 3, ink(0x0a0805));
          disc(toX(r.x), toY(r.z, height), 2, ink(COLORS[r.team]));
        } else if (r.kind === 'mortar') drawShell(r, k);
        else drawRocket(flight(r), k);
      }
      if (box) drawBox();
      if (held) drawHold();
      beacon = true; // the sight and the mark of an order
      if (mark) drawOrder(ringed);
      if (sight) drawSight(sight.at[0] + cx, sight.at[1] + cy, sight.kind);
      else if (flash && performance.now() < flash.until) {
        const v = ringed(flash.id);
        if (v) drawSight(v.x, v.y - 14, flash.kind);
      }
      beacon = false;

      if (dim) for (let i = 0; i < screen.length; i++) screen[i] = DARKEN[screen[i]];
      light.present(screen, rgba, canvas.width, canvas.height, cx, cy, leader, toys, fogged);
      ctx.putImageData(image, 0, 0);
    }
    // The pointer in game pixels, measured from the canvas corner.
    function pointer(clientX, clientY) {
      const r = canvas.getBoundingClientRect();
      return [Math.floor(((clientX - r.left) / r.width) * canvas.width),
        Math.floor(((clientY - r.top) / r.height) * canvas.height)];
    }

    // The frontmost standing soldier of a team whose figure is under the pointer:
    // one actually drawn there, or else one it is close beside.
    function unitAt(clientX, clientY, team) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let best = null, bestOn = false;
      for (const v of units.values()) {
        if (!v.unit.alive || v.unit.aboard || v.unit.team !== team || unseen(v.unit)) continue;
        // A tan man a thing hides is found only by what of him shows, until he
        // has fired and is outlined.
        const whole = team === 'green' || v.fired;
        const hiddenAt = () => cover?.hides(x, y, v.image.depth ?? v.y) || (v.image.front && behindAny(v.image.front, x, y));
        const on = covers(v.image, x, y) && (whole || !hiddenAt());
        const near = !v.concealed && Math.abs(x - v.x) <= 13 && y >= v.y - 36 && y <= v.y + 11;
        if ((on || near) && (!best || on > bestOn || (on === bestOn && v.y > best.y))) [best, bestOn] = [v, on];
      }
      // Or a manned vehicle of that side, if it is in front of him.
      const ride = vehicleAt(clientX, clientY);
      if (ride && (ride.team === team) && (!best || toY(ride.z) > best.y)) return ride.id;
      return best && best.unit.id;
    }

    // For a finger that just misses: the nearest standing soldier, of one team if
    // given, within `reach` CSS pixels of the box round him.
    function unitNear(clientX, clientY, reach, team) {
      const [px, py] = pointer(clientX, clientY), x = px + Math.round(cam.x), y = py + Math.round(cam.y);
      let best = null, bestD = (reach * canvas.width) / canvas.getBoundingClientRect().width;
      for (const v of units.values()) {
        if (!v.unit.alive || v.unit.aboard || (team && v.unit.team !== team) || unseen(v.unit) || v.concealed) continue;
        const d = Math.hypot(Math.max(0, Math.abs(x - v.x) - 13), Math.max(0, v.y - 36 - y, y - v.y - 11));
        if (d <= bestD) [best, bestD] = [v, d];
      }
      return best && best.unit.id;
    }

    // Whether a figure as last drawn has a pixel at this point of the map. A man
    // lying down reaches far to either side of where he is.
    const covers = (image, x, y) => !!image && image.layers.some(([layer, dx, dy]) => {
      if (!layer) return false;
      const u = x - image.x - dx - layer.x, v = y - image.y - (image.sink || 0) - dy - layer.y;
      return u >= 0 && v >= 0 && u < layer.w && v < layer.h && layer.pix[v * layer.w + u] > 0;
    });

    // Sprites for use off the battlefield: pixels as [dx, dy, colour] from the
    // spot the thing stands on, and its shadow.
    // The noon sun can hide a shadow altogether.
    const spots = (layer) => (layer ? [...layer.pix.keys()].filter((i) => layer.pix[i])
      .map((i) => [(i % layer.w) + layer.x, Math.floor(i / layer.w) + layer.y, layer.pix[i]]) : []);
    const rgb = (index) => {
      const abgr = SCREEN[index];
      return ((abgr & 255) << 16) | (abgr & 0xff00) | ((abgr >> 16) & 255);
    };
    const coloured = (list) => list.map(([x, y, index]) => [x, y, rgb(index)]);
    const cutout = ({ body, shadow, muzzle, rear }) => ({ muzzle, rear, shadow: spots(shadow), pixels: coloured(spots(body)) });
    // Pictures off the battlefield may be lit from somewhere else.
    const under = (from, make) => {
      baker.light(from);
      const made = make();
      baker.light();
      return made;
    };
    // A man at `scale` times his size in the game. The logo's are kept, but not
    // those with `options` (soldiers.js), which are only for drawing ahead.
    const portraits = new Map();
    const portrait = (team, kind, pose, facing, scale, from, options) => {
      const draw = () => under(from, () => {
        const image = troops[team].portrait(kind, pose, facing, scale, options);
        return { ...cutout(image), centre: image.centre };
      });
      if (options) return draw();
      const key = [team, kind, pose, facing, scale, from].join('/');
      if (!portraits.has(key)) portraits.set(key, draw());
      return portraits.get(key);
    };
    // A flat shape moulded in the green army men's plastic, lit and coloured as
    // they are, and facing the camera. The shape is in screen pixels, y up; gives
    // [dx, dy, colour] from its origin. `round` is how far in its edges are rounded.
    function moulding(shape, round) {
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: round, curveSegments: 8, bevelSegments: 6,
        bevelSize: round, bevelThickness: round, bevelOffset: -round,
      });
      geometry.scale(1 / PPT, 1 / PPT, 1 / PPT);
      // Paler at the top and deeper at the foot, or a broad face looks painted.
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox, at = geometry.attributes.position;
      const shade = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) shade.fill(0.8 + 0.95 * ((at.getY(i) - min.y) / (max.y - min.y)), i * 3, i * 3 + 3);
      geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
      const mesh = new THREE.Mesh(geometry, window.Soldiers.plastic(GREEN_PLASTIC));
      // Leant back to face the camera, and raised clear of the shadow catcher.
      const raised = 24; // screen pixels
      mesh.rotation.x = -PITCH;
      mesh.position.y = raised / (PPT * COS);
      const { body } = baker.sprite(mesh, 128, 128, 64, 96, 0);
      geometry.dispose();
      mesh.material.dispose();
      return coloured(spots(body)).map(([x, y, color]) => [x, y + raised, color]);
    }
    // A toy building, standing where `spot` would put it, which settles its roof
    // colour. `tip` leans it back, to show more of its front and less roof.
    function building(type, spot, scale, tip = 0, from) {
      const mesh = Models.prop(type, spot, []);
      mesh.position.set(0, 0, 0);
      mesh.scale.setScalar(scale);
      mesh.rotation.x = -tip;
      return under(from, () => cutout(baker.sprite(mesh, 288, 240, 112, 170, 0))); // flat colour reads cleaner small
    }
    // One of the pieces a building comes apart into, centred on the spot.
    const fragment = (kind, yaw, spin) => coloured(spots(looseSprite(kind, yaw, spin)))
      .map(([x, y, color]) => [x, y + Math.round(LIFT * PPT * COS), color]);
    // The burst of a hit as the game draws it, round the flash. Each part is caught
    // at the moment that shows it best.
    function explosion(random) {
      const live = particles, buffer = screen, camera = [cx, cy];
      particles = [];
      bang(0, 0, random);
      const made = particles;
      particles = live;
      const wide = canvas.width, tall = canvas.height;
      screen = new Uint8Array(wide * tall);
      cx = toX(0) - (wide >> 1);
      cy = toY(0, 0.4) - (tall >> 1);
      const when = { flash: 0.02, flame: 0.045, spark: 0.09, chip: 0.16, puff: 0.3 };
      // Stippled smoke flickers past in play, but in a still it looks like mesh:
      // here it is solid and paler. It goes behind the flame, and in front of the
      // clods, which would otherwise pock it.
      const layer = (p) => ({ chip: 0, puff: 1 }[p.type] ?? 2);
      made.sort((a, b) => layer(a) - layer(b)).forEach((p, n) => {
        for (let t = 0; t < when[p.type]; t += 1 / 60) advance(p, 1 / 60);
        p.age = when[p.type];
        if (p.type === 'puff') Object.assign(p, { alpha: 1 / (1 - p.age / p.life), color: ink(n % 2 ? 0x8c8478 : 0xb4ac9e) });
        if (p.age < p.life) drawParticle(p);
      });
      const out = [];
      screen.forEach((index, i) => index && out.push([(i % wide) - (wide >> 1), Math.floor(i / wide) - (tall >> 1), rgb(index)]));
      screen = buffer;
      [cx, cy] = camera;
      return out;
    }

    // The soldiers of a team touched by a box dragged between two points.
    function unitsIn(from, to, team) {
      const a = pointer(from.x, from.y), b = pointer(to.x, to.y);
      const x = Math.round(cam.x), y = Math.round(cam.y);
      const left = Math.min(a[0], b[0]) + x, right = Math.max(a[0], b[0]) + x;
      const top = Math.min(a[1], b[1]) + y, bottom = Math.max(a[1], b[1]) + y;
      const boxed = (v) => v.x >= left - 8 && v.x <= right + 8 && v.y >= top - 6 && v.y <= bottom + 28;
      return [
        ...[...units.values()].filter((v) => v.unit.alive && !v.unit.aboard && v.unit.team === team && boxed(v)).map((v) => v.unit.id),
        ...[...rides.values()].filter((r) => r.vehicle.team === team && boxed(r)).map((r) => r.vehicle.id),
      ];
    }

    // The box being dragged out, between two points; null hides it.
    function showBox(from, to) {
      box = from ? [pointer(from.x, from.y), pointer(to.x, to.y)] : null;
    }

    // A finger held still shows that it will draw a box, with a ring wide enough
    // to be seen round it.
    function showHold(at) {
      held = at ? pointer(at.x, at.y) : null;
    }

    function drawHold() {
      const [x, y] = [held[0] + cx, held[1] + cy];
      const out = Math.round((40 * canvas.width) / canvas.getBoundingClientRect().width);
      for (const [radius, color] of [[out + 1, ink(0x0a0805)], [out, ink(0xf4f4e8)], [out - 1, ink(0xf4f4e8)], [out - 2, ink(0x0a0805)]]) {
        for (let a = 0; a < Math.PI * 2; a += 0.6 / radius) {
          dot(Math.round(x + Math.cos(a) * radius), Math.round(y + Math.sin(a) * radius), color);
        }
      }
    }

    function drawBox() {
      const [[ax, ay], [bx, by]] = box;
      const x = Math.min(ax, bx) + cx, y = Math.min(ay, by) + cy;
      const w = Math.abs(ax - bx) + 1, h = Math.abs(ay - by) + 1;
      // A light line with a dark one inside it, to show on any ground.
      for (const [inset, color] of [[1, ink(0x0a0805)], [0, ink(0xf4f4e8)]]) {
        fill(x + inset, y + inset, w - inset * 2, 1, color);
        fill(x + inset, y + h - 1 - inset, w - inset * 2, 1, color);
        fill(x + inset, y + inset, 1, h - inset * 2, color);
        fill(x + w - 1 - inset, y + inset, 1, h - inset * 2, color);
      }
    }

    // `kind` is 'move', 'fire' (in range: a click shoots) or 'far'; null hides it.
    // `target` is the soldier to ring as the one being aimed at.
    function showSight(at, kind, target) {
      sight = at && kind ? { at: pointer(at.x, at.y), kind } : null;
      marked = target || null;
    }

    // A finger does not hover, so it sees the sight only after it has tapped.
    function flashSight(id, kind) {
      flash = { id, kind, until: performance.now() + 900 };
    }

    // Marks where an order was just given, on the ground or on the soldier or
    // vehicle with an id.
    function showOrder(kind, at) {
      mark = { kind, at, since: performance.now() };
    }

    // Green arrows close on the ground to go to; red corners clamp on what to
    // shoot. How far out each frame stands, and the next to last is blank, so
    // that it blinks as it goes.
    const MARK = [22, 17, 13, 9, 12, 9, 0, 9];
    function drawOrder(ringed) {
      const frame = Math.floor((performance.now() - mark.since) / 80);
      const v = mark.at.x === undefined && ringed(mark.at);
      if (frame >= MARK.length || v == null) { mark = null; return; } // over, or he has fallen
      const r = MARK[frame];
      if (!r) return;
      const x = v ? v.x : toX(mark.at.x), y = v ? v.y : toY(mark.at.z), flat = Math.round(r * SIN);
      const pixels = [];
      for (const s of [-1, 1]) {
        if (mark.kind === 'move') {
          for (let k = 0; k < 6; k++) {
            for (let j = -k; j <= k; j++) pixels.push([s * (r + k), j], [j, s * (flat + k)]);
          }
        } else {
          for (const t of [-1, 1]) {
            for (let k = 0; k < 7; k++) {
              for (const w of [0, 1]) pixels.push([s * (r + 4 - k), t * (flat + 4 - w)], [s * (r + 4 - w), t * (flat + 4 - k)]);
            }
          }
        }
      }
      const color = ink(mark.kind === 'move' ? 0x9ccc50 : SIGHT_INK.fire), edge = ink(0x0a0805);
      for (const [i, j] of pixels) fill(x + i - 1, y + j - 1, 3, 3, edge);
      for (const [i, j] of pixels) dot(x + i, y + j, color);
    }

    // At a point of the map, in its own pixels.
    function drawSight(x, y, kind) {
      const color = ink(SIGHT_INK[kind]), edge = ink(0x0a0805);
      const pixels = [];
      for (let d = 3; d <= 7; d++) pixels.push([d, 0], [-d, 0], [0, d], [0, -d]);
      // In range it also closes into corner brackets round a centre dot, so the
      // change does not rest on colour alone.
      if (kind === 'fire') {
        pixels.push([0, 0]);
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) pixels.push([sx * 6, sy * 6], [sx * 5, sy * 6], [sx * 4, sy * 6], [sx * 6, sy * 5], [sx * 6, sy * 4]);
        }
      }
      for (const [i, j] of pixels) fill(x + i - 1, y + j - 1, 3, 3, edge);
      for (const [i, j] of pixels) dot(x + i, y + j, color);
    }

    // A bazooka rocket flies dead straight, in screen pixels, from the mouth of
    // the tube to the target, with a smoke trail that hangs behind it.
    const flights = new WeakMap();
    function flight(r) {
      let f = flights.get(r);
      if (!f) {
        const v = units.get(r.id) || rides.get(r.id);
        const [sx, sy] = (v && v.muzzle) || [toX(r.from.x), toY(r.from.z, 1)];
        f = { sx, sy, ex: toX(r.tx), ey: toY(r.tz, 0.5), total: r.total };
        flights.set(r, f);
        add({ type: 'trail', ...f, life: r.total + 0.45 });
      }
      return f;
    }

    // A mortar round climbs far higher than a grenade and takes its time, from the
    // mouth of the tube to the ground.
    const shells = new WeakMap();
    function drawShell(r, k) {
      let s = shells.get(r);
      if (!s) {
        const v = units.get(r.id), mouth = v && troops[v.unit.team].mortarEnd(facingOf(v.unit));
        s = {
          x: r.from.x + (mouth ? mouth.x : 0), y: mouth ? mouth.y : 0.5, z: r.from.z + (mouth ? mouth.z : 0),
          peak: 3.6 + Math.hypot(r.tx - r.from.x, r.tz - r.from.z) * 0.2,
        };
        shells.set(r, s);
      }
      const at = (t) => {
        const x = s.x + (r.tx - s.x) * t, z = s.z + (r.tz - s.z) * t;
        const height = s.y * (1 - t) + 4 * s.peak * t * (1 - t);
        return [toX(x), toY(z, height), toX(x), toY(z), height];
      };
      const [px, py, gx, gy, height] = at(k);
      const dark = ink(0x0a0805);
      // Its shadow, small while it is high and spreading as it comes down. Not at
      // first, when it would fall across the man firing it.
      if (k > 0.12) disc(gx, gy, 2 + Math.round(3 * Math.max(0, 1 - height / s.peak)), dark, 0.55);
      for (let n = 9; n >= 1; n--) {
        const t = k - n * 0.014;
        if (t > 0) disc(...at(t).slice(0, 2), 1, ink(0xbcb8aa), 0.8 - n * 0.07);
      }
      // Nose first along its path, once it is clear of the flash at the mouth.
      if (k < 0.05) return;
      const [ax, ay] = at(k + 0.01);
      const heading = (Math.round(Math.atan2(py - ay, ax - px) / (Math.PI / 8)) + 16) % 16;
      const sprite = troops[r.team].shell(heading);
      // A dark line round it, to stand out from the ground.
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) each(sprite, px + dx, py + dy, (i) => { screen[i] = dark; });
      each(sprite, px, py, drawPixel);
    }

    // Calls paint(x, y) every `step` pixels along a flight, from `a` to `b` pixels out.
    function along(f, a, b, step, paint) {
      const length = Math.hypot(f.ex - f.sx, f.ey - f.sy) || 1;
      for (let d = Math.max(0, a); d <= Math.min(length, b); d += step) {
        paint(Math.round(f.sx + ((f.ex - f.sx) * d) / length), Math.round(f.sy + ((f.ey - f.sy) * d) / length), d / length);
      }
    }

    function drawRocket(f, k) {
      const head = Math.hypot(f.ex - f.sx, f.ey - f.sy) * k;
      const stroke = (a, b, radius, color) => along(f, a, b, 1, (x, y) => disc(x, y, radius, color));
      stroke(head - 20, head - 10, 2, ink(0xd8621c)); // exhaust flame
      stroke(head - 15, head - 10, 2, ink(0xffd25a));
      stroke(head - 10, head, 2, ink(0x0a0805));
      stroke(head - 9, head - 1, 1, ink(0xe8e4d0));
    }

    function drawParticle(p) {
      const x = toX(p.x), y = toY(p.z, p.y);
      if (p.type === 'shard' || p.type === 'topple') return; // drawn among the scenery
      if (p.type === 'flame') {
        const t = p.age / p.life, r = Math.max(1, Math.round(p.size * (1 - t * 0.6)));
        const color = ink(t < 0.2 ? 0xfff6c0 : t < 0.45 ? 0xffc23a : t < 0.75 ? 0xe4601a : 0x742610);
        disc(x, y, r, color, t > 0.75 ? 0.6 : 1);
        disc(x + Math.round(p.vx * 1.6), y - r + 1, Math.max(1, r >> 1), color); // a ragged lick
      } else if (p.type === 'spark') {
        const tail = [toX(p.x - p.vx * 0.035), toY(p.z - p.vz * 0.035, p.y - p.vy * 0.035)];
        const steps = Math.max(1, Math.abs(tail[0] - x), Math.abs(tail[1] - y));
        for (let n = 0; n <= steps; n++) {
          dot(Math.round(x + ((tail[0] - x) * n) / steps), Math.round(y + ((tail[1] - y) * n) / steps), ink(n < steps / 3 ? 0xfff2a0 : 0xff9a28));
        }
      } else if (p.type === 'flash') {
        // A spiky star for an instant.
        p.rays.forEach((length, k) => {
          const a = (k / p.rays.length) * Math.PI * 2;
          for (let d = 0; d < length; d++) {
            const px = Math.round(x + Math.cos(a) * d), py = Math.round(y + Math.sin(a) * d * SIN);
            fill(px, py, d < length * 0.6 ? 3 : 1, d < length * 0.6 ? 2 : 1, ink(d < length * 0.5 ? 0xfffbe0 : 0xffc23a));
          }
        });
      } else if (p.type === 'trail') {
        const length = Math.hypot(p.ex - p.sx, p.ey - p.sy);
        along(p, 0, length * Math.min(1, p.age / p.total) - 18, 3, (px, py, at) => {
          const since = p.age - at * p.total; // seconds since the rocket passed here
          disc(px, py, 1 + Math.floor(since * 7), ink(0xbcb8aa), 0.9 * (1 - since / (p.life - p.total)));
        });
      } else if (p.type === 'chip') {
        fill(x, y, 2, 2, p.color);
      } else if (p.type === 'puff') {
        const radius = Math.max(1, Math.round(p.radius * PPT * (0.5 + p.age / p.life)));
        disc(x, y, radius, p.color, p.alpha * (1 - p.age / p.life));
      } else {
        const [sx, sy] = p.from.muzzle || [x, y];
        const tx = toX(p.tx), ty = toY(p.tz, p.ty);
        const steps = Math.max(Math.abs(tx - sx), Math.abs(ty - sy));
        const color = ink(0xf1df9a);
        for (let i = Math.round(steps * 0.15); i < steps * 0.75; i++) {
          dot(Math.round(sx + ((tx - sx) * i) / steps), Math.round(sy + ((ty - sy) * i) / steps), color);
        }
      }
    }

    // Water flung from any sprinkler still standing: two jets of drops that sweep
    // round, drawn pixel by pixel.
    function drawSpray() {
      const light = ink(0xc8dce0), shade = ink(0x6e98ac);
      layout.forEach((type, i) => {
        if (type !== 'sprinkler') return;
        const x = (i % W) + 0.5, z = Math.floor(i / W) + 0.5;
        for (let jet = 0; jet < 2; jet++) {
          for (let k = 0; k < 36; k++) {
            const t = (k / 36 + markerClock * 1.4) % 1, stray = ((k * 7) % 5) - 2; // of five ways across the fan
            // Each drop keeps the heading the nozzle had when it left.
            const a = jet * Math.PI + (markerClock - t / 1.4) * 2.2 + stray * 0.11 * t;
            const reach = 0.35 + t * (2 + ((k * 3) % 4) * 0.08);
            const px = toX(x + Math.sin(a) * reach);
            const py = toY(z + Math.cos(a) * reach, 0.35 + Math.sin(t * Math.PI) * (0.8 + stray * 0.05));
            dot(px, py, light);
            dot(px + 1, py, k % 2 ? light : shade);
            // Drops swell as they fall.
            if (t > 0.4 && k % 2) {
              dot(px, py + 1, shade);
              dot(px + 1, py + 1, shade);
            }
          }
        }
      });
    }

    const showFlag = (p) => { flagAt = p || null; };
    const showCursor = (p) => { cursorAt = p || null; };
    const showSelection = (ids) => { selection = ids; };
    const showMarkers = (list, time) => { markers = list; markerClock = time; };

    // Everything drawn that does not depend on the map, by the cache it goes in.
    const caches = {
      ...Object.fromEntries(Object.entries(troops).map(([team, set]) => [team, set.cache])),
      shadows, motors, loose, bridges, portraits,
    };
    if (window.Art) {
      for (const [name, entries] of Object.entries(unpackArt(window.Art))) {
        for (const [key, picture] of entries) caches[name].set(key, picture);
      }
      window.Art = null; // unpacked, so the packed text is let go
    }
    // Draws all of it, for tools/bake.py to keep.
    function drawAll() {
      const teams = Object.keys(troops);
      prepareSoldiers(teams.flatMap((team) => ['rifle', 'rocket', 'grenade', 'mortar'].map((kind) => ({ team, kind }))));
      Object.keys(window.Kinds.SETTINGS).forEach(prepareSetting);
      prepareVehicles(teams.flatMap((team) => Object.keys(window.Vehicles.TYPES).map((kind) => ({ kind, team: team === 'tan' ? team : null }))));
      for (const set of Object.values(troops)) for (let dir = 0; dir < DIRS; dir++) set.planted(dir);
      for (let n = 0; n < 16; n++) {
        const joins = [8, 4, 2, 1].map((bit) => !!(n & bit));
        bridges.set(joins.map(Number).join(''), baker.sprite(Models.bridge(...joins), 128, 112, 56, 72, 6));
      }
      while (unmade.length) unmade.shift()();
      return caches;
    }

    window.addEventListener('resize', resize);
    resize();
    // A tan man wholly behind something who has not fired: not to be shown, even
    // on the map.
    const concealed = (id) => !!units.get(id)?.concealed;

    return { reset, paintGround, concealed, sync, render, prepare, waiting, drawAll, onEvent, setProp, addUnit, removeUnit, addVehicle, removeVehicle, vehicleAt, pick, screenOf, pan, scroll, zoomBy, zoomStep, lookAt, follow, showFlag, showCursor, showSight, flashSight, showOrder, showSelection, showMarkers, showBox, showHold, unitAt, unitNear, unitsIn, sceneryAt, takeSounds, extent, focus, portrait, building, fragment, explosion, moulding };
  }

  window.View = { create, materials: MAT, createBaker, facing, ink, css, plate, project, bore, muzzleFlash, SCREEN, DARKEN };
})();
