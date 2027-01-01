// Campaign mission 2's flower bed, drawn (mission2.js says where): mulch and the
// trodden ways painted over the lawn, Mom's stones, and the giant flowers and
// toys, which hide men behind them. view.js calls it through window.Scenes.
// Load after yardbits.js and yardart.js.
(function () {
  const M = window.Mission2, { W, H } = M;
  const PPT = 32, SIN = Math.sin(0.9), PI = Math.PI;
  const { shape, slab, ball, rod, lump, placed, hash, noise, fbm, mix, step, gritty } = window.ArtKit;
  const { fence, things } = window.YardBits;
  // Deep colours, well below the brightness of either army's plastic.
  const STEM = 0x35502a, LEAF = 0x2c4a2a, LEAF_LIT = 0x3c5c32, HOSTA = 0x24433a, HOSTA_LIT = 0x33584a;
  const RED = 0x86221c, PURPLE = 0x4e2a66, PINK = 0x8e3a5e, GOLD = 0xa0780e, PETAL = 0x565aa0, SEED = 0x2c1a0e;

  // A leaf blade rising from the ground toward `heading`, its tip drooping.
  function blade(heading, long, wide, lift, color) {
    const parts = [];
    for (let k = 0; k < 6; k++) {
      const t = (k + 0.5) / 6, r = t * long, y = Math.sin(t * PI * 0.75) * lift;
      const slope = Math.cos(t * PI * 0.75) * lift * PI * 0.75 / long;
      parts.push(ball(1, [r, y + 0.06, 0], color, [long / 9, 0.06, wide * Math.sin(PI * (t * 0.8 + 0.1)) / 2], [0, 0, Math.atan(slope)]));
    }
    return placed(parts, [0, 0, 0], [0, -heading, 0]);
  }

  function tulips(rnd) {
    const parts = [], color = [RED, PURPLE, PINK][Math.floor(rnd() * 3)];
    for (let k = 0; k < 9; k++) parts.push(...blade((k / 9) * PI * 2 + rnd(), 1.6 + rnd() * 0.9, 0.7, 1.6 + rnd(), k & 1 ? LEAF : LEAF_LIT));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * PI * 2 + rnd(), x = Math.cos(a) * 0.7, z = Math.sin(a) * 0.6, h = 2.8 + rnd() * 1.6;
      parts.push(...rod([x * 0.4, 0, z * 0.4], [x, h, z], 0.11, 0.09, STEM));
      parts.push(ball(0.46, [x, h + 0.35, z], color, [1, 1.2, 1]));
      for (let p = 0; p < 5; p++) {
        const b = (p / 5) * PI * 2;
        parts.push(shape(new THREE.ConeGeometry(0.2, 0.55, 7), [x + Math.cos(b) * 0.24, h + 0.85, z + Math.sin(b) * 0.24], [0, 0, 0], undefined, color));
      }
    }
    return parts;
  }

  function asters(rnd) {
    const parts = [];
    for (let k = 0; k < 7; k++) parts.push(...blade((k / 7) * PI * 2 + rnd(), 1.4 + rnd() * 0.6, 0.6, 0.8 + rnd() * 0.6, k & 1 ? LEAF : LEAF_LIT));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * PI * 2 + rnd() * 2, x = Math.cos(a) * 0.9, z = Math.sin(a) * 0.7, h = 1.9 + rnd() * 1.4;
      parts.push(...rod([x * 0.3, 0, z * 0.3], [x, h, z], 0.09, 0.07, STEM));
      const head = [];
      for (let p = 0; p < 13; p++) {
        const b = (p / 13) * PI * 2;
        head.push(ball(1, [Math.cos(b) * 0.46, 0, Math.sin(b) * 0.46], PETAL, [0.34, 0.05, 0.12], [0, -b, 0]));
      }
      head.push(ball(0.27, [0, 0.07, 0], GOLD, [1, 0.6, 1]));
      parts.push(...placed(head, [x, h, z], [0.5, 0, 0]));
    }
    return parts;
  }

  // Broad leaves in a mound, taller than a man: where the ambushes lie.
  function hosta(rnd) {
    const parts = [];
    for (let k = 0; k < 11; k++) {
      const heading = (k / 11) * PI * 2 + rnd() * 0.4, long = 2 + rnd() * 0.8;
      parts.push(...blade(heading, long, 1.5, 1.2 + rnd() * 0.7, k & 1 ? HOSTA : HOSTA_LIT));
      parts.push(...blade(heading, long * 0.9, 0.16, 1.28 + rnd() * 0.7, 0x5a7a62));
    }
    for (let k = 0; k < 5; k++) parts.push(...blade(k * 1.3, 0.9, 0.9, 1.9, HOSTA_LIT));
    return parts;
  }

  // The sunflower over their flag, far the tallest thing in the bed.
  function sunflower() {
    const parts = [...rod([0, 0, 0], [0.2, 6.2, 0], 0.26, 0.2, STEM)];
    for (const [y, heading] of [[1.4, 0.3], [2.6, 3.4], [3.8, 1.6], [4.6, 4.9]]) {
      parts.push(...placed(blade(heading, 2.2, 1.4, 0.7, LEAF_LIT), [0.05, y, 0]));
    }
    const head = [];
    for (let p = 0; p < 18; p++) {
      const b = (p / 18) * PI * 2;
      head.push(ball(1, [Math.cos(b) * 1.35, 0, Math.sin(b) * 1.35], p & 1 ? GOLD : 0x8c640a, [0.62, 0.07, 0.22], [0, -b, 0]));
    }
    head.push(ball(0.95, [0, 0.1, 0], SEED, [1, 0.35, 1]));
    for (let k = 0; k < 40; k++) {
      const a = k * 2.4, r = Math.sqrt(k / 40) * 0.8;
      head.push(ball(0.08, [Math.cos(a) * r, 0.42, Math.sin(a) * r], 0x4a2e14));
    }
    return [...parts, ...placed(head, [0.2, 6.2, 0.2], [0.9, 0, 0])];
  }

  // Mom's garden gnome.
  function gnome() {
    const COAT = 0x24406a, HAT = 0x7e2018, SKIN = 0x8a5a4a, BEARD = 0x80848a, BOOT = 0x2a1a12;
    const face = 4.1, trunk = (top, bottom, h, y, color) => shape(new THREE.CylinderGeometry(top, bottom, h, 20), [0, y, 0], [0, 0, 0], undefined, color);
    return [
      ...[-0.6, 0.6].map((x) => ball(0.55, [x, 0.35, 0.35], BOOT, [1, 0.65, 1.5])),
      trunk(0.75, 1.35, 2.6, 1.9, COAT),
      trunk(1.16, 1.2, 0.3, 1.55, 0x1c1410),
      slab(0.4, 0.36, 0.12, [0, 1.55, 1.2], [0, 0, 0], GOLD),
      ...[-1, 1].flatMap((s) => rod([s * 0.7, 3, 0], [s * 1.5, 1.8, 0.5], 0.36, 0.28, COAT)),
      ...[-1, 1].map((s) => ball(0.3, [s * 1.55, 1.68, 0.55], SKIN)),
      ball(0.85, [0, face, 0], SKIN),
      ball(0.26, [0, face, 0.85], 0x7a3a30),
      ...[-0.34, 0.34].map((x) => ball(0.11, [x, face + 0.3, 0.76], 0x101010)),
      ball(0.8, [0, face - 0.75, 0.45], BEARD, [1.05, 1.15, 0.7]),
      ball(0.45, [0, face - 1.45, 0.55], BEARD, [1, 1.2, 0.6]),
      shape(new THREE.ConeGeometry(1, 2.5, 20), [0, face + 1.7, -0.1], [-0.12, 0, 0], undefined, HAT),
      shape(new THREE.CylinderGeometry(1.02, 1.02, 0.2, 20), [0, face + 0.48, 0], [-0.12, 0, 0], undefined, HAT),
    ];
  }

  // A packet of seeds, torn open and dropped flat.
  function packet() {
    const parts = [
      slab(3, 0.12, 4.2, [0, 0.08, 0], [0, 0, 0], 0x5c5a52),
      slab(3, 0.02, 1, [0, 0.15, -1.6], [0, 0, 0], 0x2e5a7a),
      slab(2.5, 0.02, 2.4, [0, 0.15, 0.35], [0, 0, 0], 0x33542c),
    ];
    for (const [x, z, r] of [[-0.6, 0, 0.55], [0.5, 0.5, 0.7], [0.1, -0.55, 0.4]]) {
      parts.push(ball(r, [x, 0.17, z], RED, [1, 0.08, 1]), ball(r * 0.3, [x, 0.22, z], GOLD, [1, 0.2, 1]));
    }
    for (let k = 0; k < 14; k++) parts.push(ball(0.09, [-2 + hash(k, 1) * 1.4, 0.08, 1.4 + hash(k, 2) * 1.5], 0x6a5a3a, [1.4, 0.8, 1]));
    return placed(parts, [0, 0, 0], [0, 0.35, 0]);
  }

  // One of the stones Mom set round the bed, as high as a man's chest.
  function edging(rnd) {
    const tone = () => [0x3a3e48, 0x32363e, 0x424652, 0x2e323c][Math.floor(rnd() * 4)];
    return [
      lump(rnd, 0.62, [0, 0.3, 0], tone(), [1.05, 0.85, 0.95], 0.3),
      lump(rnd, 0.3, [(rnd() - 0.5) * 0.9, 0.1, 0.35], tone(), [1, 0.6, 1], 0.3),
    ];
  }

  const MAKE = { hosta, tulips, asters, sunflower, gnome, packet, trowel: things.trowel, pot: things.pot, dandelion: things.dandelion };
  // The things that hide men, as `lying` built them.
  const hiding = [];

  function lying() {
    const rnd = window.Sim.seeded(21), parts = [];
    for (const [kind, x, z] of M.THINGS) {
      const there = placed(MAKE[kind](rnd), [x, 0, z]);
      if (M.HIDERS.includes(kind)) hiding.push(new THREE.Mesh(window.Models.kit.merge(there.filter((p) => !p.soft))));
      parts.push(...there);
    }
    for (const [, x, z] of M.STONES) parts.push(...placed(edging(rnd), [x + 0.5, 0, z + 0.5]));
    // Chips of bark strewn over the mulch.
    const chip = new THREE.BoxGeometry(0.5, 0.09, 0.22), chips = [0x3e2012, 0x52301a, 0x2c1a10, 0x4a2a1c];
    for (let n = 0; n < 2600;) {
      const x = rnd() * W, z = rnd() * H;
      if (z < M.TOP || !M.inBed(x, z) || M.path(x, z)) continue;
      const size = 0.6 + rnd() * 0.8;
      parts.push(shape(chip, [x, 0.05, z], [(rnd() - 0.5) * 0.3, rnd() * 6.3, (rnd() - 0.5) * 0.3], [size, 1, size], chips[n & 3]));
      n++;
    }
    const mesh = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => !p.soft)), gritty());
    mesh.castShadow = mesh.receiveShadow = true;
    // The dark under what rests on the ground, as yardart.js lays it.
    const contact = new THREE.Mesh(window.Models.kit.merge(parts.filter((p) => p.soft)),
      new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.4 }));
    contact.renderOrder = -1;
    return new THREE.Group().add(mesh, contact, fence(W, M.FENCE));
  }

  // The mulch, with the trodden ways through it; outside the bed the lawn and
  // its paths are the game's own.
  function paint(picture, area, ink) {
    for (let py = area.y; py < area.y + area.h; py++) {
      for (let px = area.x; px < area.x + area.w; px++) {
        const x = (px + 0.5) / PPT, z = (py + 0.5) / (PPT * SIN);
        const wx = x + (fbm(x * 1.3 + 9, z * 1.3) - 0.5) * 0.9, wz = z + (fbm(x * 1.3, z * 1.3 + 17) - 0.5) * 0.9;
        if (!M.inBed(wx, wz)) continue;
        const grain = noise(px * 0.28, py * 0.28), fine = hash(px, py), patch = fbm(x * 0.3, z * 0.3);
        let c = mix([40, 25, 17], [56, 35, 22], patch);
        if (fbm(x * 2.4, z * 2.4) > 0.62) c = [30, 20, 14];
        const way = step(0.35, 0.65, (M.path(wx, wz) ? 1 : 0) + (grain - 0.5) * 0.3);
        if (way) c = mix(c, mix([68, 50, 34], [80, 60, 40], patch), way);
        const shade = 0.86 + grain * 0.24 + (fine - 0.5) * 0.22;
        picture[(py - area.y) * area.w + px - area.x] = ink(...c.map((v) => Math.min(255, Math.round(v * shade))));
      }
    }
  }

  window.Scenes.bed = {
    dressing: () => ({}),
    daisies: false,
    paint,
    lying,
    boxes: () => [[0, 0, W, H]],
    occluders: () => hiding.splice(0),
    covers: () => [],
  };
})();
