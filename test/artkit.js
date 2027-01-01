// Shared bits for the campaign's art (yardbits.js, kitemodels.js, yardart.js):
// parts for models and pictures, and noise. Load after models.js.
(function () {
  const { seeded } = window.Sim;
  const kit = () => window.Models.kit;

  const shape = (geo, pos, rot, scale, color) => kit().part(geo, pos, rot, scale, color);
  const slab = (w, h, d, pos, rot, color) => shape(new THREE.BoxGeometry(w, h, d), pos, rot, undefined, color);
  const soft = (w, h, d, r, pos, rot, color) => shape(kit().roundBox(w, h, d, r, 3), pos, rot, undefined, color);
  const ball = (r, pos, color, scale = [1, 1, 1], rot = [0, 0, 0]) => shape(new THREE.SphereGeometry(r, 12, 9), pos, rot, scale, color);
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
  const variantRnd = (variant) => seeded(Math.imul(variant + 1, 0x9e3779b1) >>> 0);

  // The scenery's own paint, speckled, so that big smooth things painted into a
  // mission's ground sit with the gritty lawn.
  function gritty() {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrit;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrit = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGrit;\n'
          + 'float grit(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
        .replace('#include <color_fragment>', '#include <color_fragment>\n'
          + 'diffuseColor.rgb *= 0.74 + 0.34 * grit(floor(vGrit * 11.0)) + 0.18 * grit(floor(vGrit * 2.3));');
    };
    return material;
  }

  window.ArtKit = { shape, slab, soft, ball, rod, lump, placed, hash, noise, fbm, mix, step, variantRnd, gritty };
})();
