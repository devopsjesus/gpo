// The soldiers as layered sprites, shared by the game and the animation page.
// Every man stands on one octagon plate. All of them walk on the rifleman's legs
// under their own upper body, which bobs by whole pixels; firing and throwing
// keep the legs still and change only what is above them.
(function () {
  const SIZE = 1.2, PPT = 32, PITCH = 0.9;
  const HIP_CUT = 0.58; // height in the model
  const KICK = { kick: 2, settle: 1 };
  const FLASH_AGE = { kick: 0, settle: 1, smoke: 2 };
  const FRAMES = { rifle: 'RiflemanFrames', rocket: 'BazookaFrames', grenade: 'GrenadierFrames', mortar: 'MortarFrames' };
  const CARRY = { rifle: 'walk0', rocket: 'carry', grenade: 'carry', mortar: 'carry' }; // upper body while walking
  const STANDING = { rifle: 'ready', rocket: 'carry', grenade: 'carry', mortar: 'carry' };
  const WEAPON = { rifle: 'rifle', rocket: 'tube', grenade: 'rifle', mortar: 'mortar' };
  // A rifleman who has got down is a moulded figure of his own, the same
  // whatever he does, so each is listed here as a kind of man with one frame.
  const DOWN = { rifle_kneel: 'kneel', rifle_prone: 'prone' };
  for (const [kind, frame] of Object.entries(DOWN)) {
    FRAMES[kind] = FRAMES.rifle;
    STANDING[kind] = frame;
    WEAPON[kind] = WEAPON.rifle;
  }
  // Frames the mortar man works through on one knee. They share the legs of one of
  // them, up to the waist, and his left knee, which stands higher than that.
  const KNEELING = ['wait', 'lift', 'drop', 'duck'], KNEE_CUT = 0.33;
  // Those in which the mortar is still in his hands.
  const PLANTING = ['swing', 'setup'];
  // Facing away and to the left, his body would hide the mortar on his right, so
  // there he is drawn mirrored, with it on his left.
  const MIRRORED = [5];
  const kneelingLegs = (x, y, z) => y < KNEE_CUT || (x > 0.08 && z > 0.04 && y < 0.46);
  const GEAR_LIFT = 0.6; // loose gear is drawn clear of the shadow catcher

  const unpack = (text, Type) => {
    const raw = atob(text), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Type(bytes.buffer);
  };
  // tools/bake.py ships a frame's triangle list as the differences between one
  // corner and the next, all the low bytes then all the high, which packs down
  // to much less.
  const triangles = (data) => {
    if (!data.delta) return unpack(data.index, Uint16Array);
    const bytes = unpack(data.index, Uint8Array), half = bytes.length / 2, out = new Uint16Array(half);
    for (let i = 0, last = 0; i < half; i++) last = out[i] = last + bytes[i] + (bytes[half + i] << 8);
    return out;
  };
  const unpacked = new Map();
  const once = (map, key, make) => (map.has(key) ? map.get(key) : map.set(key, make()).get(key));
  // 'bare' and 'empty' are a fallen man without his helmet or his weapon.
  const dataOf = (kind, name) => (name === 'bare' || name === 'empty'
    ? window.CasualtyFrames[`${kind}_${name}`] : window[FRAMES[kind]][name]);

  // Points are kept in half the room of floats, as 16-bit fractions of this many
  // model units: no figure reaches that far, and the step is under 0.003 of a
  // pixel. tools/animate.py rounds them so when it writes a figure.
  const REACH = 2;

  // One frame's mesh, unpacked once; the packed text is then let go. A byte is
  // fine enough for a normal or a shade, and halves what a figure takes up.
  function whole(kind, name) {
    const data = dataOf(kind, name);
    return once(unpacked, data, () => {
      const geometry = new THREE.BufferGeometry();
      const packed = (key, Type) => new THREE.BufferAttribute(unpack(data[key], Type), 3, true);
      geometry.setAttribute('position', packed('position', Int16Array));
      geometry.setAttribute('normal', packed('normal', Int8Array));
      geometry.setAttribute('color', packed('color', Uint8Array));
      geometry.setIndex(new THREE.BufferAttribute(triangles(data), 1));
      for (const key of ['position', 'normal', 'color', 'index']) data[key] = null;
      geometry.userData.kept = true;
      return geometry;
    });
  }

  // A job for every figure, to unpack it before it is wanted.
  const packed = () => ['rifle', 'rocket', 'grenade', 'mortar'].flatMap((kind) => [
    ...Object.entries(window[FRAMES[kind]] || {}).filter(([, data]) => data.position !== undefined).map(([name]) => name),
    ...['bare', 'empty'].filter((form) => window.CasualtyFrames?.[`${kind}_${form}`]),
  ].map((name) => () => { whole(kind, name); }));

  // The triangles whose centres pass the test, sharing the whole mesh's points.
  // Cheap to pick out, so each is made when wanted and let go once drawn.
  function part(kind, name, keep) {
    const geometry = whole(kind, name), index = geometry.index.array, kept = [];
    const at = geometry.attributes.position.array, unit = REACH / 32767 / 3; // read direct: it is much quicker
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3, b = index[i + 1] * 3, c = index[i + 2] * 3;
      if (keep((at[a] + at[b] + at[c]) * unit, (at[a + 1] + at[b + 1] + at[c + 1]) * unit, (at[a + 2] + at[b + 2] + at[c + 2]) * unit)) {
        kept.push(index[i], index[i + 1], index[i + 2]);
      }
    }
    const made = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) made.setAttribute(name, attribute);
    made.setIndex(kept);
    made.userData.cut = true;
    return made;
  }

  // The triangles whose centres lie between two heights.
  const slice = (kind, name, low, high) => part(kind, name, (x, y) => y >= low && y < high);

  const plastic = (color) =>
    new THREE.MeshPhongMaterial({ color, specular: 0x34361e, shininess: 28, vertexColors: true });

  // `shadows` may be shared by sets that differ only in the colour of their plastic.
  function create(baker, material, shadows = new Map()) {
    const { facing, plate, project, bore } = window.View;
    const half = Math.ceil(window.RiflemanBase.radius * SIZE * PPT); // plate half width, pixels
    const cache = new Map();

    function figure(geometry, yaw) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.rotation.y = yaw;
      mesh.scale.setScalar(SIZE * REACH);
      return mesh;
    }
    const bake = (object) => baker.sprite(object, 128, 112, 56, 72, 0); // no dithering: it crawls

    const base = () => once(cache, 'base', () => bake(plate(half, material)).body);
    // The figure and its plate cast one shadow.
    const shadow = (kind, name, dir) => once(shadows, `${kind}/${name}/${dir}`,
      () => bake(new THREE.Group().add(figure(whole(kind, name), facing(dir)), plate(half, material))).shadow);
    const full = (kind, name, dir) => once(cache, `full/${kind}/${name}/${dir}`,
      () => bake(figure(whole(kind, name), facing(dir))).body);
    const legs = (kind, name, dir) => once(cache, `legs/${kind}/${name}/${dir}`,
      () => bake(figure(slice(kind, name, -Infinity, HIP_CUT + 0.03), facing(dir))).body);
    const upper = (kind, name, dir) => once(cache, `upper/${kind}/${name}/${dir}`,
      () => bake(figure(slice(kind, name, HIP_CUT, Infinity), facing(dir))).body);

    // Where a barrel or tube ends, found on the finished sprite. `end` is
    // 'muzzle' or, for the back of the bazooka, 'rear'.
    const mouth = (kind, name, dir, end, sprite) => once(cache, `${end}/${kind}/${name}/${dir}`, () => {
      const at = new THREE.Vector3(...dataOf(kind, name)[end]);
      at.applyAxisAngle(new THREE.Vector3(0, 1, 0), facing(dir)).multiplyScalar(SIZE);
      return bore(sprite, project(at), end === 'rear' ? (dir + 4) % 8 : dir);
    });

    // The whole-pixel step back along the way he faces.
    function recoil(dir, pixels) {
      const yaw = facing(dir), x = Math.sin(yaw), y = Math.cos(yaw) * Math.sin(PITCH);
      return [-Math.round((x / Math.hypot(x, y)) * pixels), -Math.round((y / Math.hypot(x, y)) * pixels)];
    }

    const layered = (kind, frame, dir, lower, top) =>
      ({ shadow: shadow(kind, frame, dir), layers: [[base(), 0, 0], [lower, 0, 0], top] });

    // Kneeling at his mortar: the same legs and planted mortar each time, drawn
    // once, under whatever he is doing above the waist. That is drawn with them as
    // unseen blockers, so that each hides the other correctly from every side.
    // While planting it, the mortar is still in his hands.
    function worked(name, dir) {
      const legsNow = () => kneeler(part('mortar', 'lift', kneelingLegs), dir);
      const planted = () => kneeler(whole('mortar', 'set'), dir);
      const painted = (mesh, paint) => Object.assign(mesh, { material: paint });
      // Where the mortar shows from this side, behind whatever `hiding` draws.
      const mask = (hiding) => bake(new THREE.Group()
        .add(...hiding.map((mesh) => painted(mesh, BLACK)), painted(planted(), WHITE))).body;
      const still = () => once(cache, `still/${dir}`,
        () => outlined(bake(new THREE.Group().add(legsNow(), planted())).body, mask([legsNow()])));
      return once(cache, `worked/${name}/${dir}`, () => {
        if (PLANTING.includes(name)) {
          const held = () => kneeler(whole('mortar', name), dir);
          return {
            shadow: bake(new THREE.Group().add(held(), plate(half, material))).shadow,
            layers: [[base(), 0, 0], [bake(held()).body, 0, 0]],
          };
        }
        const above = () => kneeler(part('mortar', name, (x, y, z) => !kneelingLegs(x, y + 0.03, z)), dir);
        const blocker = (mesh) => Object.assign(painted(mesh, UNSEEN), { renderOrder: -1 });
        const top = bake(new THREE.Group().add(above(), blocker(legsNow()), blocker(planted()))).body;
        return {
          shadow: bake(new THREE.Group().add(legsNow(), above(), planted(), plate(half, material))).shadow,
          layers: [[base(), 0, 0], [still(), 0, 0], [outlined(top, mask([legsNow(), above()])), 0, 0]],
        };
      });
    }

    // A dark line round the mortar where it crosses the man, as a pixel artist
    // would draw, or the two run together in their one colour.
    const WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff }), BLACK = new THREE.MeshBasicMaterial({ color: 0 });
    // Takes its place in depth without being drawn; just forward, so that where
    // the surfaces coincide the still parts keep their own pixels.
    const UNSEEN = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -400 });
    // Where the two surfaces coincide, the mortar wins.
    const BEHIND = new THREE.MeshBasicMaterial({ color: 0, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 600 });

    // The carried mortar rides with his upper body, outlined against it.
    const shouldering = (dir) => once(cache, `shouldering/${dir}`, () => {
      const man = figure(slice('mortar', 'carry', HIP_CUT, Infinity), facing(dir));
      man.material = BEHIND;
      const tube = figure(whole('mortar', 'load'), facing(dir));
      tube.material = WHITE;
      return outlined(upper('mortar', 'carry', dir), bake(new THREE.Group().add(man, tube)).body);
    });
    const carried = (kind, dir) => (kind === 'mortar' ? shouldering(dir) : upper(kind, CARRY[kind], dir));

    function outlined(body, mask) {
      const { SCREEN, DARKEN } = window.View, pix = body.pix.slice();
      const mortar = (x, y) => {
        const i = x - mask.x, j = y - mask.y;
        return i >= 0 && j >= 0 && i < mask.w && j < mask.h && (SCREEN[mask.pix[j * mask.w + i]] & 255) > 60 && mask.pix[j * mask.w + i] > 0;
      };
      for (let j = 0; j < body.h; j++) {
        for (let i = 0; i < body.w; i++) {
          const x = body.x + i, y = body.y + j;
          if (pix[j * body.w + i] && !mortar(x, y) && (mortar(x - 1, y) || mortar(x + 1, y) || mortar(x, y - 1) || mortar(x, y + 1))) {
            pix[j * body.w + i] = DARKEN[pix[j * body.w + i]];
          }
        }
      }
      return { ...body, pix };
    }

    // The planted mortar on its own, as it is left when its man goes down.
    const planted = (dir) => once(cache, `planted/${dir}`, () => bake(kneeler(whole('mortar', 'set'), dir)));

    // The mouth of a planted mortar, or the foot of its tube for end 'rear', in
    // tiles from the middle of the man.
    function mortarEnd(dir, end = 'muzzle') {
      const at = new THREE.Vector3(...dataOf('mortar', 'set')[end]);
      if (MIRRORED.includes(dir)) at.x = -at.x;
      return at.applyAxisAngle(new THREE.Vector3(0, 1, 0), facing(dir)).multiplyScalar(SIZE);
    }

    // A man at work on his mortar, mirrored where need be.
    function kneeler(geometry, dir) {
      const mesh = figure(geometry, facing(dir));
      if (MIRRORED.includes(dir)) mesh.scale.x = -mesh.scale.x;
      return mesh;
    }

    // The shadow and stacked layers for one frame; shot frames also say where the
    // barrel ends and how old the flash is.
    function compose(kind, name, dir) {
      if (DOWN[kind]) {
        const frame = DOWN[kind], sprite = full(kind, frame, dir), age = FLASH_AGE[name];
        const image = { shadow: shadow(kind, frame, dir), layers: [[base(), 0, 0], [sprite, 0, 0]] };
        if (age !== undefined) Object.assign(image, { age, mouth: mouth(kind, frame, dir, 'muzzle', sprite) });
        return image;
      }
      const walks = name.startsWith('walk'), bob = walks && Number(name.slice(4)) % 4 >= 2 ? 1 : 0;
      // Arms up, carrying something overhead or cheering, standing or walking.
      if (kind === 'hoist') {
        return layered('rifle', 'hoist', dir, legs('rifle', walks ? name : 'hoist', dir), [upper('rifle', 'hoist', dir), 0, -bob]);
      }
      if (walks) return layered(kind, CARRY[kind], dir, legs('rifle', name, dir), [carried(kind, dir), 0, -bob]);
      // The others stand on a walking pose's legs between shots.
      if (name === 'ready' && kind !== 'rifle') {
        return layered(kind, 'carry', dir, legs('rifle', 'walk0', dir), [carried(kind, dir), 0, 0]);
      }
      if (kind === 'mortar' && (PLANTING.includes(name) || KNEELING.includes(name))) return { ...worked(name, dir) };
      if (kind === 'grenade') {
        return layered(kind, 'windup', dir, legs(kind, 'windup', dir), [upper(kind, name, dir), 0, 0]);
      }
      const age = FLASH_AGE[name];
      if (kind === 'rocket') {
        // Kneeling to fire is one whole sprite; a bazooka has no recoil.
        const sprite = full(kind, 'kneel', dir);
        const image = { shadow: shadow(kind, 'kneel', dir), layers: [[base(), 0, 0], [sprite, 0, 0]] };
        if (age !== undefined) {
          Object.assign(image, { age, mouth: mouth(kind, 'kneel', dir, 'muzzle', sprite) });
          // Flame and smoke also blow out of the back of the tube.
          image.blast = { age: age + 1, dir: (dir + 4) % 8, mouth: mouth(kind, 'kneel', dir, 'rear', sprite) };
        }
        return image;
      }
      const [dx, dy] = recoil(dir, KICK[name] || 0);
      const top = upper(kind, age === undefined ? name : 'aim', dir);
      const image = layered(kind, 'aim', dir, legs(kind, 'aim', dir), [top, dx, dy]);
      if (age !== undefined) {
        const muzzle = mouth(kind, 'aim', dir, 'muzzle', upper(kind, 'aim', dir));
        Object.assign(image, { age, mouth: muzzle.map(([x, y]) => [x + dx, y + dy]) });
      }
      return image;
    }

    // ---------- the fallen ----------
    // A man out of the game, as one rigid toy: `form` is 'whole', 'bare' or
    // 'empty', and `based` says whether his base is still on him.
    function body(kind, form, dir, based) {
      const group = new THREE.Group();
      group.add(figure(whole(kind, form === 'whole' ? STANDING[kind] : form), facing(dir)));
      if (based) group.add(plate(half, material));
      return group;
    }

    // The axis to turn about to tip something toward heading `to`, one of eight.
    const tipAxis = (to) => new THREE.Vector3(Math.cos((to * Math.PI) / 4), 0, -Math.sin((to * Math.PI) / 4));

    // The height of the lowest point, near enough, from every few vertices.
    function lowest(group) {
      const v = new THREE.Vector3();
      let low = Infinity;
      group.updateMatrixWorld(true);
      group.traverse((mesh) => {
        if (!mesh.geometry) return;
        const points = mesh.geometry.attributes.position, step = points.count > 500 ? 5 : 1;
        for (let i = 0; i < points.count; i += step) low = Math.min(low, v.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld).y);
      });
      return low;
    }

    // Tipped `angle` radians toward `to`, resting on whatever is now lowest.
    function tilted(kind, form, dir, based, to, angle) {
      return once(cache, `tilt/${kind}/${form}/${dir}/${based}/${to}/${angle}`, () => {
        const group = body(kind, form, dir, based);
        group.setRotationFromAxisAngle(tipAxis(to), angle);
        group.position.y = -lowest(group);
        return bake(group);
      });
    }

    // Thrown through the air, turning about his middle: eight stages to a turn.
    function tumbling(kind, form, dir, based, to, stage) {
      return once(cache, `tumble/${kind}/${form}/${dir}/${based}/${to}/${stage}`, () => {
        const group = body(kind, form, dir, based), pivot = new THREE.Group().add(group);
        group.position.y = -0.6;
        pivot.position.y = 1; // held up so that no part of him is under the ground
        pivot.setRotationFromAxisAngle(tipAxis(to), (stage * Math.PI) / 4);
        return bake(pivot).body;
      });
    }

    // What has come off a man: 'helmet', 'rifle', 'tube', 'mortar' or 'plate'.
    function looseParts(part) {
      const solid = (geometry, x = 0, y = 0, z = 0) => {
        const count = geometry.attributes.position.count;
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(count * 3).fill(1), 3));
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.position.set(x, y, z);
        return mesh;
      };
      const rod = (radius, length, x, y) => {
        const geometry = new THREE.CylinderGeometry(radius, radius, length, 10);
        geometry.rotateZ(Math.PI / 2);
        return solid(geometry, x, y);
      };
      if (part === 'plate') return [plate(half, material)];
      if (part === 'helmet') {
        const profile = [[0.001, 0.105], [0.065, 0.095], [0.1, 0.06], [0.112, 0.005], [0.14, -0.015], [0.128, -0.028], [0.001, -0.02]];
        return [solid(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), 18))];
      }
      if (part === 'tube') {
        return [rod(0.055, 1.05, 0, 0), rod(0.082, 0.09, 0.52, 0), rod(0.082, 0.1, -0.52, 0),
          solid(new THREE.BoxGeometry(0.06, 0.13, 0.05), 0.14, -0.09)];
      }
      if (part === 'mortar') { // short and stout on its square plate, unlike the bazooka's long tube
        return [rod(0.06, 0.56, 0, 0), rod(0.078, 0.05, 0.27, 0), solid(new THREE.BoxGeometry(0.06, 0.23, 0.23), -0.3, 0),
          rod(0.022, 0.34, 0.04, 0.09), rod(0.022, 0.34, 0.04, -0.09)];
      }
      return [rod(0.024, 0.5, 0.2, 0.02), solid(new THREE.BoxGeometry(0.34, 0.075, 0.05), -0.08, 0),
        solid(new THREE.BoxGeometry(0.24, 0.13, 0.05), -0.36, -0.03), solid(new THREE.BoxGeometry(0.06, 0.13, 0.04), 0.02, -0.08)];
    }

    // Loose gear turned to heading `yaw` (of four) at tumble stage `spin` (of eight).
    function gear(part, yaw, spin) {
      return once(cache, `gear/${part}/${yaw}/${spin}`, () => {
        const tumble = new THREE.Group(), turn = new THREE.Group();
        tumble.add(...looseParts(part));
        tumble.scale.setScalar(part === 'helmet' ? 1.35 : 1); // or it is lost on the ground
        tumble.rotation.z = (spin * Math.PI) / 4;
        turn.add(tumble);
        turn.rotation.y = (yaw * Math.PI) / 4;
        turn.position.y = GEAR_LIFT;
        return baker.sprite(turn, 96, 96, 48, 70, 0).body;
      });
    }

    // A mortar round in flight, nose toward `heading`, one of sixteen round the
    // screen. It is drawn from a solid model, so that it is lit as a round thing.
    function shell(heading) {
      return once(cache, `shell/${heading}`, () => {
        const piece = (geometry, shade) => {
          const count = geometry.attributes.position.count;
          geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(count * 3).fill(shade), 3));
          return new THREE.Mesh(geometry, material);
        };
        // Built nose up: [radius, height] from the tail to the fuze. Its shades are
        // above a soldier's, so it shows against the ground.
        const profile = [[0.001, -0.3], [0.045, -0.3], [0.045, -0.17], [0.09, -0.09], [0.135, 0.02], [0.14, 0.09],
          [0.12, 0.18], [0.07, 0.27], [0.035, 0.3], [0.033, 0.35], [0.001, 0.37]];
        const bomb = new THREE.Group().add(
          piece(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 20), 1.4));
        const band = piece(new THREE.CylinderGeometry(0.146, 0.146, 0.04, 20, 1, true), 0.6);
        band.position.y = 0.04;
        bomb.add(band);
        for (let n = 0; n < 4; n++) {
          const fin = piece(new THREE.BoxGeometry(0.11, 0.15, 0.035), 1.1);
          fin.position.set(0.085, -0.24, 0);
          bomb.add(new THREE.Group().add(fin).rotateY((n * Math.PI) / 2));
        }
        // Lay it along the screen: rolled to show its fins, the nose tipped a
        // little away, then turned to the heading.
        const toCamera = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
        const up = new THREE.Vector3(0, Math.cos(PITCH), -Math.sin(PITCH));
        bomb.rotation.set(0.6, 0, -Math.PI / 2);
        bomb.scale.setScalar(0.6); // near enough the tube it came out of, yet easy to see
        const tipped = new THREE.Group().add(bomb), turned = new THREE.Group().add(tipped);
        tipped.quaternion.setFromAxisAngle(up, 0.35);
        turned.quaternion.setFromAxisAngle(toCamera, (heading * Math.PI) / 8);
        turned.position.y = 1; // clear of the shadow catcher
        const image = baker.sprite(turned, 96, 96, 48, 70, 0).body;
        return { ...image, y: image.y + Math.round(PPT * Math.cos(PITCH)) };
      });
    }

    // A man at `scale` times his size in the game, for pictures off the battlefield,
    // with where the ends of his weapon fall on it. `base` or `man` false leaves
    // one out; `spin` turns him about his middle, whose place is then `centre`;
    // `legs` walks him on a walking pose's legs, as when carrying overhead.
    function portrait(kind, name, dir, scale, { base = true, man = true, spin = null, legs = null } = {}) {
      const group = new THREE.Group();
      if (man && legs) {
        group.add(figure(slice(kind, name, HIP_CUT, Infinity), facing(dir)),
          figure(slice('rifle', legs, -Infinity, HIP_CUT + 0.03), facing(dir)));
      } else if (man) group.add(figure(whole(kind, name), facing(dir)));
      if (base) group.add(plate(half, material));
      group.scale.setScalar(scale);
      let image;
      if (spin === null) image = baker.sprite(group, 192, 176, 88, 128, 0);
      else {
        const middle = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3()).setZ(0);
        group.rotation.z = spin;
        group.position.copy(middle).sub(middle.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), spin));
        image = { ...baker.sprite(group, 320, 320, 160, 220, 0), centre: project(middle) };
      }
      for (const end of man && spin === null ? ['muzzle', 'rear'] : []) {
        const found = dataOf(kind, name)[end];
        if (!found) continue;
        const at = new THREE.Vector3(...found).applyAxisAngle(new THREE.Vector3(0, 1, 0), facing(dir)).multiplyScalar(SIZE * scale);
        image[end] = bore(image.body, project(at), end === 'rear' ? (dir + 4) % 8 : dir);
      }
      return image;
    }

    return { compose, portrait, tilted, tumbling, gear, shell, planted, half, weapon: (kind) => WEAPON[kind], mortarEnd, cache };
  }

  window.Soldiers = { create, plastic, packed };
})();
