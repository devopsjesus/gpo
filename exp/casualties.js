// What happens to a toy soldier once he is out of the game. Shot, he rocks on
// his base and clacks over. Caught in a blast, he is thrown tumbling and lands
// scorched. Either way his helmet, weapon or base may come off.
(function () {
  const PPT = 32, COS = Math.cos(0.9);
  const GRAVITY = 13, RATE = 14; // frames a second while he rocks and falls
  const FLAT = 1.85; // tipped this far he lies on his base's edge
  // Ways of going down after a shot: how far he is tipped, frame by frame.
  // Positive is away from the shot. `twist` turns him as he goes.
  const FALLS = [
    { tips: [0.24, 0.1, -0.17, -0.07, 0.15, 0.4, 0.78, 1.3, FLAT, 1.62, FLAT] }, // a rock, then over
    { tips: [0.3, 0.75, 1.3, FLAT, 1.66, FLAT] }, // straight over
    { tips: [0.2, -0.18, 0.22, -0.16, 0.13, -0.08, 0.1, 0.24, 0.45, 0.8, 1.35, FLAT, 1.62, FLAT] }, // nearly stays up
    { tips: [0.18, 0.1, 0.2, 0.42, 0.78, 1.3, FLAT, 1.62, FLAT], twist: true }, // spun round
  ];
  const SHOVE = [0.2, 0.09, -0.13, -0.05, 0.07]; // a standing man knocked but not down
  const RESTS = [FLAT, FLAT, 1.57, 2.45, -FLAT]; // odd angles he may land at

  // world: troops, toX, toY, wet(x, z), blocked(x, z), fling(piece, vx, vy, vz),
  // leave(team, x, z, dir), splash(x, z), puff(...), thud(x, z), darken (a
  // palette table) and sound(name).
  function create(world) {
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const any = (spread) => (Math.random() - 0.5) * spread;
    // A heading of eight. Straight toward or away from the camera a fallen man
    // still looks to be standing, so those are turned aside.
    const heading = (dx, dz) => {
      const h = (Math.round(Math.atan2(dx, dz) / (Math.PI / 4)) + 8) % 8;
      return h % 4 ? h : (h + pick([1, 7])) % 8;
    };
    // The heading nearest the one wanted on which there is room to lie down.
    const room = (x, z, wanted) => {
      for (const off of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const h = (wanted + off + 8) % 8, a = (h * Math.PI) / 4;
        if (h % 4 && [0.5, 1].every((d) => !world.blocked(x + Math.sin(a) * d, z + Math.cos(a) * d))) return h;
      }
      return wanted;
    };

    // The heading to one side of a man facing `dir`, for him to roll to. Rolled
    // away from the camera he would hide behind his own base.
    const roll = (dir) => {
      const near = (h) => Math.cos((h * Math.PI) / 4);
      const sides = [(dir + 2) % 8, (dir + 6) % 8];
      const [a, b] = sides.map(near);
      return Math.abs(a - b) < 0.1 ? pick(sides) : sides[a > b ? 0 : 1];
    };

    // Something comes off him and lands nearby.
    function shed(c, part, height, up, force) {
      const set = world.troops[c.team], a = Math.random() * Math.PI * 2, speed = force * (0.6 + Math.random());
      world.fling({ sprite: (yaw, spin) => set.gear(part, yaw, spin), x: c.x, y: height, z: c.z, yaw: a },
        Math.cos(a) * speed, up * (0.8 + Math.random() * 0.4), Math.sin(a) * speed);
    }

    // Throws him away from a burst: the nearer it is, the further he goes.
    function launch(c, blast) {
      const dx = c.x - blast.x, dz = c.z - blast.z, d = Math.hypot(dx, dz) || 1;
      const speed = 1.4 + 2.2 / (0.6 + d);
      Object.assign(c, {
        flying: true, charred: true, bounced: false, rest: null, twist: 0,
        to: heading(dx, dz), vx: (dx / d) * speed + any(0.8), vz: (dz / d) * speed + any(0.8),
        vy: 3.8 + Math.random() * 1.8, spin: 0, rate: 8 + Math.random() * 6,
      });
    }

    // `blast` is where the burst was, if it was a blast; `from` who shot him.
    function down(unit, dir, blast, from) {
      const standing = unit.kind === 'leader' ? 'rifle' : unit.kind;
      const kind = unit.posture ? `rifle_${unit.posture}` : standing;
      const prone = unit.posture === 'prone';
      const lost = Math.random();
      // A mortar man caught at work leaves the mortar standing where he planted
      // it, and falls without it.
      const working = kind === 'mortar' && unit.set >= window.Sim.SETUP;
      const wanted = from ? heading(unit.x - from.x, unit.z - from.z) : pick([1, 2, 3, 5, 6, 7]);
      // A man lying down has nowhere to topple: he rolls onto his side.
      const fall = prone ? FALLS[1] : pick(FALLS);
      const c = {
        team: unit.team, kind, prone, dir, x: unit.x, z: unit.z, y: 0, t: 0, charred: false,
        // A man who was down keeps hold of his helmet and rifle.
        form: working ? 'empty' : unit.posture ? 'whole' : lost < 0.35 ? 'bare' : lost < 0.65 ? 'empty' : 'whole',
        based: !(blast && Math.random() < 0.45),
        to: prone ? roll(dir) : room(unit.x, unit.z, wanted), tips: fall.tips, twist: fall.twist ? pick([-1, 1]) : 0,
        flying: false, rest: null, slammed: false, bounced: false, smoke: 0,
      };
      if (blast) launch(c, blast);
      const force = blast ? 1.6 : 0.8;
      if (c.form === 'bare') shed(c, 'helmet', 1.3, 3.6, force);
      if (working) {
        if (!world.wet(unit.x, unit.z)) world.leave(c.team, unit.x, unit.z, dir); // else the stream has it
      } else if (c.form === 'empty') shed(c, world.troops[c.team].weapon(kind), 0.8, 2.6, force);
      if (!c.based) shed(c, 'plate', 0.15, 3, force);
      world.sound('knock');
      return c;
    }

    // A later burst throws a fallen man about again.
    function toss(c, blast) {
      if (c.flying) return;
      c.dir = facingAt(c);
      c.twist = 0;
      c.slammed = true;
      launch(c, blast);
      if (c.based && Math.random() < 0.3) {
        c.based = false;
        shed(c, 'plate', 0.15, 3, 1.4);
      }
    }

    function land(c) {
      c.flying = false;
      c.y = 0;
      c.rest = c.prone ? Math.abs(pick(RESTS)) : pick(RESTS); // never back the other way
      c.to = c.prone ? roll(c.dir) : room(c.x, c.z, pick([1, 2, 3, 5, 6, 7]));
      c.smoke = world.wet(c.x, c.z) ? 0 : 2.5;
      world.sound(world.wet(c.x, c.z) ? 'knock' : 'fall');
      world.thud(c.x, c.z);
    }

    // Which way he faces now, part way through a twisting fall.
    const facingAt = (c) => (c.dir + c.twist * Math.min(4, Math.floor(c.t * RATE)) + 8) % 8;
    const slamFrame = (c) => c.tips.indexOf(FLAT);

    function update(c, dt) {
      if (!dt) return;
      c.t += dt;
      if (c.flying) {
        const x = c.x + c.vx * dt, z = c.z + c.vz * dt;
        if (c.y < 1.4 && world.blocked(x, z)) c.vx = c.vz = 0; // he hits a wall and drops
        else {
          c.x = x;
          c.z = z;
        }
        c.vy -= GRAVITY * dt;
        c.y += c.vy * dt;
        c.spin += c.rate * dt;
        if (c.y > 0 || c.vy > 0) return;
        if (world.wet(c.x, c.z)) {
          world.splash(c.x, c.z);
          land(c);
        } else if (!c.bounced) {
          Object.assign(c, { bounced: true, y: 0, vy: -c.vy * 0.3, vx: c.vx * 0.5, vz: c.vz * 0.5, rate: c.rate * 0.6 });
          world.sound('knock');
        } else land(c);
        return;
      }
      if (c.rest === null) {
        const frame = Math.floor(c.t * RATE);
        if (frame >= slamFrame(c) && !c.slammed) {
          c.slammed = true;
          world.sound(world.wet(c.x, c.z) ? 'knock' : 'fall');
          if (world.wet(c.x, c.z)) world.splash(c.x, c.z);
          const a = (c.to * Math.PI) / 4;
          world.thud(c.x + Math.sin(a) * 0.8, c.z + Math.cos(a) * 0.8); // where his head lands
        }
        if (frame >= c.tips.length) {
          c.dir = facingAt(c);
          c.twist = 0;
          c.rest = FLAT;
        }
      }
      if (c.smoke > 0) { // a scorched man smoulders for a moment
        c.smoke -= dt;
        if (Math.random() < dt * 7) world.puff(c.x + any(0.4), 0.3, c.z + any(0.3), 0x2c2824, 0.06, 0.8, 0.9, 0.75);
      }
    }

    // A copy of a sprite with its pixels put through `change`, made once.
    function recolour(cache, layer, change) {
      let found = cache.get(layer);
      if (!found) {
        const pix = layer.pix.slice();
        for (let i = 0; i < pix.length; i++) if (pix[i]) pix[i] = change(pix[i], i % layer.w, Math.floor(i / layer.w));
        cache.set(layer, found = { ...layer, pix });
      }
      return found;
    }
    // Blotches of soot, and the darkening that sets the fallen apart.
    const sooted = new WeakMap(), dulled = new WeakMap();
    const soot = (color, x, y) => {
      const v = Math.sin(Math.floor(x / 4) * 127.1 + Math.floor(y / 4) * 311.7) * 43758.5453, n = v - Math.floor(v);
      if (n > 0.55) return color;
      return n < 0.28 ? world.darken[world.darken[color]] : world.darken[color];
    };
    // Darkened well down, or a man lying dead reads as one lying down to shoot.
    const dull = (color) => world.darken[color];

    // What to draw for him now; `height` is set while he is in the air.
    function image(c) {
      const set = world.troops[c.team], x = world.toX(c.x), y = world.toY(c.z);
      const marked = (layer) => (c.charred && layer ? recolour(sooted, layer, soot) : layer);
      if (c.flying) {
        const stage = Math.floor(c.spin / (Math.PI / 4)) % 8;
        const lift = -Math.round((c.y - 0.4) * PPT * COS); // the sprite pivots 1 up, about a point 0.6 up him
        return { x, y, height: c.y, layers: [[marked(set.tumbling(c.kind, c.form, c.dir, c.based, c.to, stage)), 0, lift]] };
      }
      const frame = Math.min(c.tips.length - 1, Math.floor(c.t * RATE));
      const angle = c.rest === null ? c.tips[frame] : c.rest;
      const sprite = set.tilted(c.kind, c.form, facingAt(c), c.based, c.to, angle);
      const out = c.rest !== null || frame >= slamFrame(c);
      const body = marked(sprite.body);
      return { x, y, shadow: sprite.shadow, layers: [[out && body ? recolour(dulled, body, dull) : body, 0, 0]] };
    }

    // A man still standing, `t` seconds after something shoved him toward
    // heading `to`; null once he is steady again.
    function shoved(unit, dir, to, t) {
      const frame = Math.floor(t * RATE);
      if (frame >= SHOVE.length) return null;
      const kind = unit.kind === 'leader' ? 'rifle' : unit.kind;
      const sprite = world.troops[unit.team].tilted(kind, 'whole', dir, true, to, SHOVE[frame]);
      return { shadow: sprite.shadow, layers: [[sprite.body, 0, 0]] };
    }

    return { down, toss, update, image, shoved, heading };
  }

  window.Casualties = { create };
})();
