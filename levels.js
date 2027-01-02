// The campaign's missions, as data: a hand-made map, the men on it, what must be
// done and what happens along the way (Missions.play). Rules only; positions are
// tiles from the map's north-west corner.
(function (root) {
  const AT = [24, 18]; // where a mission's map lies on the field

  // Tan men posted or arriving together: `n` of them in a line down the map.
  const column = (n, x, from, to) => Array.from({ length: n }, (_, k) => ['rifle', x, from + Math.floor((k * (to - from)) / n)]);

  // What the campaign's battles have in common: a wedge marching, most of it
  // ahead of the leader, and no tan man falling back.
  const CAMPAIGN = { ranks: root.Mission1.WEDGE, stand: true };

  // Level 0, Setting Up: the patio, its drill and three of his tan men. The
  // nudges are in tutorial.js. Not one of LIST, as it can't be lost.
  const TUTORIAL = {
    ...CAMPAIGN, id: 'setup', theme: 'yard', size: [44, 28], verdict: 'Good. Now for real.', flagless: true,
    ground: [['#', 0, 0, 44, 9]], patio: [0, 0, 44, 9],
    // The wall of bricks to hold behind: [x, z, depth].
    wall: [15, 11, 7],
    props: [['brick', 15, 11, 1, 7], ['pot', 4, 4], ['pot', 21, 5], ['pot', 33, 3], ['block', 11, 6], ['block', 27, 6],
      ['block', 35, 18], ['block', 35, 19], ['flower', 8, 23, 3, 1], ['flower', 24, 22, 3, 1], ['crayon', 19, 20], ['crayon', 30, 13]],
    men: [...root.Mission1.formed(6, 14).map(([kind, x, z]) => ['green', kind, x, z]),
      ['tan', 'rifle', 27, 11, 'drill'], ['tan', 'rifle', 37, 18, 'drill'], ['tan', 'rifle', 37, 20, 'drill']],
    still: ['drill'],
    goals: [[{ type: 'lesson' }]],
  };

  const LEVELS = [
    (() => {
      const M = root.Mission1, door = [M.DOOR.x, M.DOOR.z];
      return {
        ...CAMPAIGN,
        // Mission 1, Get my kite back!: the whole yard, at exact positions.
        id: 'kite', theme: 'yard', size: [M.W, M.H], at: [0, 0], exact: true, verdict: 'You got your kite back!',
        paint: M.ground, shut: M.shut, seeOver: M.seeOver, sight: 12, props: M.BAGS,
        // Drawn by yardart.js, under fog of war; the watering can rescue is ladder.js.
        scene: 'kite', fog: { sight: 11 }, ladder: true,
        // Those in the sandbox and at the can, and those lying in wait, stay put.
        still: ['sandbox', 'harass', 'ambush'], flagless: true,
        men: [...M.PATROL.map(([kind, x, z]) => ['green', kind, x, z]),
          ...Object.entries(M.TAN).flatMap(([group, spots]) => spots.map(([x, z]) => ['tan', 'rifle', x, z, group]))],
        goals: [[{ type: 'seize', at: door, r: 2, lull: 3 }]],
        triggers: [
          {
            when: { near: [...door, M.AMBUSH.near] },
            do: [{ raid: M.AMBUSH.men.map(([x, z]) => ['rifle', x, z, 'den']) },
              { radio: { text: '"Look out! Tan in the dog house!"', voice: ['look'] } }],
          },
          { when: { down: 'den' }, do: [{ radio: { text: '"Now grab that kite!"', voice: ['kite'] } }] },
        ],
      };
    })(),
    {
      ...CAMPAIGN,
      // Mission 2, dunk his GameToy: lift it from under the tomatoes and walk it
      // up the plank into the rain barrel, while they come after it.
      id: 'gametoy', theme: 'yard', size: [root.Mission2.W, root.Mission2.H], at: [0, 0], exact: true,
      verdict: 'His GameToy is in the barrel!', paint: root.Mission2.ground, shut: root.Mission2.shut, sight: 12,
      props: root.Mission2.PROPS, scene: 'bed', fog: { sight: 11 }, still: ['gate', 'ambush'],
      home: root.Mission2.HOME, flagless: true,
      men: [...root.Mission2.PATROL.map(([kind, x, z]) => ['green', kind, x, z]),
        ...Object.entries(root.Mission2.TAN).flatMap(([group, spots]) => spots.map(([x, z]) => ['tan', 'rifle', x, z, group]))],
      goals: [[{ type: 'dunk', at: [root.Mission2.TOY.x, root.Mission2.TOY.z], heading: root.Mission2.TOY.heading }]],
      triggers: [
        { when: { time: 1 }, do: [{ radio: '"Dusty here. By the tomatoes!"' }] },
        {
          name: 'taken', when: { carrying: true },
          do: [{ raid: root.Mission2.CHASE.map(([x, z]) => ['rifle', x, z]) }, { radio: '"Dusty: they saw us! Run!"' }],
        },
        {
          when: { after: ['taken', 10] },
          do: [{ raid: root.Mission2.CUT_OFF.map(([x, z]) => ['rifle', x, z]) }, { radio: 'More of them, across the lawn!' }],
        },
      ],
    },
    {
      // Mission 3, first half; the second is 'block-wall-home'.
      ...CAMPAIGN,
      id: 'block-wall', theme: 'yard', size: [44, 28], verdict: 'Got him! Now get home.',
      ground: [[':', 0, 13, 44, 2]],
      // A wall of toy blocks with its gate at the north end, guarded.
      props: [['brick', 16, 8, 1, 13], ['brick', 12, 7, 5, 1], ['brick', 12, 21, 5, 1], ['block', 30, 3, 1, 25], ['brick', 33, 1, 1, 4]],
      men: [['green', 'leader', 4, 14], ['green', 'rifle', 6, 12], ['green', 'rifle', 6, 16], ['green', 'rifle', 7, 10],
        ['green', 'rifle', 7, 17], ['green', 'rifle', 5, 9], ['green', 'grenade', 5, 19],
        ['tan', 'rifle', 35, 1], ['tan', 'rifle', 34, 3], ['tan', 'rifle', 35, 3],
        ['tan', 'rifle', 37, 8]],
      goals: [[{ type: 'rescue', at: [40, 14], free: true }]],
      triggers: [
        { when: { time: 0.5 }, do: [{ teach: { text: 'Pick your grenadier and tap the block wall to blow a hole in it.', point: 'grenade' } }] },
        { when: { time: 8 }, do: [{ raid: [['rifle', 28, 9]] }, { radio: 'Here they come! Hold the bricks.' }] },
        {
          when: { near: [22, 14, 6] },
          do: [{ raid: [['rifle', 19, 26], ['rifle', 21, 26]] }, { radio: 'Ambush on both sides!' }],
        },
        {
          when: { near: [28, 2, 5] },
          do: [{ raid: [['rifle', 23, 8], ['rifle', 25, 8], ['rifle', 27, 8], ['rifle', 23, 10]] }, { radio: 'The gate is a trap!' }],
        },
        { when: { time: 110 }, do: [{ raid: [['rifle', 42, 6], ['rifle', 42, 14], ['rifle', 42, 21]] }, { radio: 'More of them coming!' }], every: 20, times: 5 },
      ],
    },
    {
      // Mission 3, second half. The flamethrower it will hand out is not built.
      ...CAMPAIGN,
      id: 'block-wall-home', theme: 'yard', size: [44, 28], verdict: 'Everybody home!',
      ground: [[':', 0, 13, 44, 2]],
      // The wall from the other side, with the hole in it.
      props: [['brick', 35, 8, 1, 13], ['brick', 36, 7, 4, 1], ['brick', 36, 21, 4, 1], ['block', 30, 3, 1, 10],
        ['block', 30, 15, 1, 13], ['brick', 12, 10, 1, 9]],
      men: [['green', 'leader', 39, 14], ['green', 'rifle', 41, 12], ['green', 'rifle', 41, 16], ['green', 'rifle', 40, 10],
        ['green', 'rifle', 40, 17], ['green', 'rifle', 41, 9], ['green', 'grenade', 41, 19], ['green', 'rifle', 40, 14],
        ['tan', 'rifle', 26, 9], ['tan', 'rifle', 24, 11], ['tan', 'rifle', 26, 13], ['tan', 'rifle', 24, 15], ['tan', 'rifle', 26, 17],
        ['tan', 'rifle', 11, 10], ['tan', 'rifle', 11, 12], ['tan', 'rifle', 11, 14], ['tan', 'rifle', 11, 16]],
      goals: [[{ type: 'reach', at: [4, 14], r: 6, all: true, say: 'Get everybody home' }]],
      triggers: [
        { when: { time: 6 }, do: [{ raid: column(2, 20, 6, 22) }, { radio: 'They know you are here. Hold, then fight your way home.' }] },
        {
          when: { near: [20, 14, 6] },
          do: [{ raid: [['rifle', 16, 26], ['rifle', 18, 26]] }, { radio: 'Ambush!' }],
        },
        { when: { time: 100 }, do: [{ raid: column(3, 42, 3, 25) }, { radio: 'They are behind you!' }], every: 20, times: 5 },
      ],
    },
  ];

  // Where a mission's map lies, and whether its positions are exact: most give
  // whole tiles, whose middles are meant.
  const placed = (spec) => ({ at: spec.at || AT, half: spec.exact ? 0 : 0.5 });

  // The level for Sim.createState. Ground is laid as rectangles, or else painted
  // by `paint(x, z)`, tile by tile; besides the scenery, `shut()` names cells
  // nobody walks in.
  function level(spec) {
    const { W, FOOTPRINT } = root.Sim, { at: [ax, az], half } = placed(spec), [width, height] = spec.size;
    const rows = Array.from({ length: height }, (_, z) => (spec.paint
      ? Array.from({ length: width }, (_, x) => spec.paint(x + 0.5, z + 0.5)) : Array(width).fill('.')));
    for (const [c, x, z, w = 1, h = 1] of spec.ground || []) {
      for (let dz = z; dz < z + h; dz++) for (let dx = x; dx < x + w; dx++) rows[dz][dx] = c;
    }
    const props = [], cell = (x, z) => (az + z) * W + ax + x;
    for (const [type, x, z, w = 1, h = 1] of spec.props || []) {
      const [fw, fd] = FOOTPRINT[type] || [1, 1];
      for (let dz = 0; dz < h; dz++) {
        for (let dx = 0; dx < w; dx++) {
          for (let k = 0; k < fw * fd; k++) props.push([cell(x + dx * fw + (k % fw), z + dz * fd + Math.floor(k / fw)), k ? 'part' : type]);
        }
      }
    }
    for (const i of spec.shut?.() || []) props.push([i, 'part']);
    return {
      theme: spec.theme, mapVersion: 2, ground: { at: [ax, az], rows: rows.map((r) => r.join('')) }, bounds: [ax, az, width, height],
      props, units: spec.men.map(([team, kind, x, z, group]) => [team, kind, ax + x + half, az + z + half, group]),
      // A vehicle stands on the corner of its tile.
      vehicles: (spec.vehicles || []).map(([team, kind, x, z, facing]) => [team, kind, ax + x, az + z, facing]),
      sight: spec.sight, seeOver: spec.seeOver?.(), ranks: spec.ranks,
    };
  }

  // The mission's goals and triggers, moved to where the map lies.
  function mission(spec) {
    const { at: [ax, az], half } = placed(spec), move = ([x, z, ...rest]) => [ax + x + half, az + z + half, ...rest];
    const goal = (g) => ({
      ...g,
      ...(g.at && { at: move(g.at) }),
      ...(g.things && { things: g.things.map(move) }),
      ...(g.ground && { ground: move(g.ground) }),
    });
    const when = (w) => Object.fromEntries(Object.entries(w).map(([key, value]) => [key,
      key === 'near' || key === 'gone' ? move(value) : key === 'any' ? value.map(when) : value]));
    const actions = {
      raid: (men) => men.map(([kind, x, z, group]) => [kind, ...move([x, z]), group]),
      rouse: move,
      teach: (value) => (Array.isArray(value.point) ? { ...value, point: move(value.point) } : value),
      give: (value) => ({ ...value, at: move(value.at) }),
      scenery: ({ place, clear }) => (place ? { place: [place[0], ...move(place.slice(1))] } : { clear: move(clear) }),
    };
    const { id, verdict, still, stand, ladder, flagless } = spec;
    return {
      id, verdict, still, stand, ladder, flagless, home: spec.home && move(spec.home),
      goals: spec.goals.map((step) => step.map(goal)),
      triggers: (spec.triggers || []).map((t) => ({
        ...t, when: when(t.when),
        do: t.do.map((action) => Object.fromEntries(Object.entries(action)
          .map(([key, value]) => [key, actions[key] ? actions[key](value) : value]))),
      })),
    };
  }

  const find = (id) => (id === TUTORIAL.id ? TUTORIAL : LEVELS.find((l) => l.id === id));

  // The campaign's chapters and the names of their missions, three each.
  const CHAPTERS = [
    { id: 'backyard', name: 'The backyard', missions: ['Get my kite back!', 'Dunk his GameToy!', 'Storm the Castle!'] },
    { id: 'woods', name: 'The woods', missions: ['Past the Fence', 'The Creek', 'The Stick Fort'] },
    { id: 'junkyard', name: 'The junkyard', missions: ['Scrap Run', 'Oil and Iron', 'The TV'] },
  ];
  // The missions whose rules are built, in order, by the number progress counts
  // them by. A boss mission is two levels, its halves. Those marked `screens`
  // can be played from mission select.
  const MISSIONS = [['kite'], ['gametoy'], ['block-wall', 'block-wall-home']]
    .map((levels, i) => ({ number: i + 1, name: CHAPTERS[0].missions[i], levels, screens: i < 2 }));
  // The level to play for mission `number`, from its `half` (1 or 2), or null if
  // it is not built.
  const levelFor = (number, half = 1) => MISSIONS.find((m) => m.number === number)?.levels[half - 1] || null;
  // The mission a level belongs to; level 0, and any other, is 0.
  const numberOf = (id) => MISSIONS.find((m) => m.levels.includes(id))?.number || 0;

  // A battle ready to play.
  function state(id, random, options) {
    const spec = find(id);
    const made = root.Sim.createState(level(spec), random);
    // What the screen draws it with, and the fog over it, where it is shown.
    Object.assign(made, { scene: spec.scene || null, fog: (spec.fog && root.Fog?.create(spec.fog)) || null });
    const [ax, az] = placed(spec).at;
    // A painted map is dressed with only what it says; level 0 has flags to draw.
    if (spec.patio) {
      const [x, z, w, d] = spec.patio;
      made.dressing = { patio: { x: ax + x, z: az + z, w, d } };
    }
    if (spec.wall) {
      const [x, z, d] = spec.wall;
      made.wall = { x: ax + x, z: az + z, d };
    }
    root.Missions.play(made, mission(spec), options);
    return made;
  }

  root.Levels = { LIST: LEVELS, TUTORIAL, CHAPTERS, MISSIONS, AT, find, level, mission, levelFor, numberOf, state };
})(typeof window !== 'undefined' ? window : globalThis);
