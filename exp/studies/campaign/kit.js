// Study only, for docs/campaign-plan.md: not shipped and not loaded by the game.
// Shared bits for the forest and junkyard prototypes.
(function () {
  const { W, H, seeded } = window.Sim;
  const PI = Math.PI;
  const kit = () => window.Models.kit;

  const shape = (geo, pos, rot, scale, color) => kit().part(geo, pos, rot, scale, color);
  const slab = (w, h, d, pos, rot, color) => shape(new THREE.BoxGeometry(w, h, d), pos, rot, undefined, color);
  const soft = (w, h, d, r, pos, rot, color) => shape(kit().roundBox(w, h, d, r, 3), pos, rot, undefined, color);
  const ball = (r, pos, color, scale = [1, 1, 1], rot = [0, 0, 0]) => shape(new THREE.SphereGeometry(r, 12, 9), pos, rot, scale, color);
  const can = (top, bottom, h, pos, rot, color, sides = 18) => shape(new THREE.CylinderGeometry(top, bottom, h, sides), pos, rot, undefined, color);
  const torus = (r, tube, pos, rot, color, arc = PI * 2, scale) => shape(new THREE.TorusGeometry(r, tube, 10, 28, arc), pos, rot, scale, color);
  const rod = (...args) => kit().rod(...args);

  // A lumpy, flat-shaded rock-like blob.
  function lump(rnd, r, pos, color, scale = [1, 1, 1], rough = 0.35, detail = 1) {
    const g = new THREE.IcosahedronGeometry(r, detail);
    const p = g.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!seen.has(key)) seen.set(key, 1 - rough / 2 + rnd() * rough);
      const k = seen.get(key);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    return shape(g, pos, [0, rnd() * 6, 0], scale, color);
  }

  // All the parts moved and turned together.
  function placed(parts, at, rot = [0, 0, 0], scale = 1) {
    const move = new THREE.Matrix4().compose(new THREE.Vector3(...at),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(scale, scale, scale));
    return parts.map((p) => ({ ...p, matrix: move.clone().multiply(p.matrix) }));
  }

  // ---------- noise ----------
  const hash = (x, y) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  const fbm = (x, y) => noise(x, y) * 0.57 + noise(x * 2.1, y * 2.1) * 0.29 + noise(x * 4.3, y * 4.3) * 0.14;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const step = (a, b, v) => smooth(Math.min(1, Math.max(0, (v - a) / (b - a))));

  // The ground of a setting, painted a stretch at a time like `Models.ground`.
  // `colour(at)` returns [rgb, shade] for one texel.
  function ground(terrain, colour, clutter) {
    const S = 16, width = W * S, height = H * S;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    // Share of kind `k` at a point, blended between tile centres so edges wander.
    const weight = (wx, wz, kind) => {
      const x = Math.floor(wx - 0.5), z = Math.floor(wz - 0.5), fx = wx - 0.5 - x, fz = wz - 0.5 - z;
      const at = (dx, dz) => {
        const cx = Math.min(W - 1, Math.max(0, x + dx)), cz = Math.min(H - 1, Math.max(0, z + dz));
        return terrain[cz * W + cx] === kind ? 1 : 0;
      };
      return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fz) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fz;
    };
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.generateMipmaps = false;

    function paint(west, north, east, south) {
      const left = Math.max(0, Math.floor(west * S) - 2), right = Math.min(width, Math.ceil(east * S) + 2);
      const top = Math.max(0, Math.floor(north * S) - 2), bottom = Math.min(height, Math.ceil(south * S) + 2);
      const image = ctx.createImageData(right - left, bottom - top);
      for (let py = top; py < bottom; py++) {
        for (let px = left; px < right; px++) {
          const x = px / S, z = py / S;
          const wx = x + (fbm(x * 1.3 + 9, z * 1.3) - 0.5) * 0.9, wz = z + (fbm(x * 1.3, z * 1.3 + 17) - 0.5) * 0.9;
          const [c, shade] = colour({ x, z, wx, wz, px, py, weight });
          const i = ((py - top) * (right - left) + px - left) * 4;
          for (let k = 0; k < 3; k++) image.data[i + k] = c[k] * shade;
          image.data[i + 3] = 255;
        }
      }
      ctx.putImageData(image, left, top);
      map.needsUpdate = true;
    }

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map }));
    floor.rotation.x = -PI / 2;
    floor.position.set(W / 2, 0, H / 2);
    floor.receiveShadow = true;
    const group = new THREE.Group();
    group.add(floor, ...clutter(terrain));
    return { group, paint };
  }

  // `count` copies of `geo` strewn over tiles whose kind passes `on`.
  function scatter(terrain, rnd, geo, material, count, on, colors, y, size, tilt = 0) {
    const mesh = new THREE.InstancedMesh(geo, material, count);
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    let placedCount = 0;
    for (let n = 0; n < count * 20 && placedCount < count; n++) {
      const x = rnd() * W, z = rnd() * H;
      if (!on(terrain[Math.floor(z) * W + Math.floor(x)], x, z)) continue;
      dummy.position.set(x, y, z);
      dummy.rotation.set((rnd() - 0.5) * tilt, rnd() * 6.3, (rnd() - 0.5) * tilt);
      dummy.scale.setScalar(size * (0.6 + rnd() * 0.8));
      dummy.updateMatrix();
      mesh.setMatrixAt(placedCount, dummy.matrix);
      mesh.setColorAt(placedCount, color.set(colors[Math.floor(rnd() * colors.length)]));
      placedCount++;
    }
    mesh.count = placedCount;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Which of `count` looks tile i takes, spaced so that neighbours never match.
  const spaced = (i, count) => Math.floor(((i * 0.6180339887) % 1) * count);
  const variantRnd = (variant) => seeded(Math.imul(variant + 1, 0x9e3779b1) >>> 0);

  window.Study = { PI, shape, slab, soft, ball, can, torus, rod, lump, placed, hash, noise, fbm, mix, step, ground, scatter, spaced, variantRnd,
    props: {}, footprints: {}, themes: {} };
})();
