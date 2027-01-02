// What there is in the game: the scenery, the kinds of man and vehicle, and the
// places a battle is fought. Data only, which the rules and the screen both read.
// A place adds how its ground is laid and furnished (`sim.js`, `yard.js`).
(function (root) {
  // `sight`: men cannot see or shoot past it. `size`: the tiles it covers, if
  // more than one. `house`: knocked down a wall at a time. `crush`: a tank drives
  // over it. `joins`: it changes shape beside its own kind. `painted`: a scene
  // shows it, so it has no picture of its own. `hides`: tall enough to lose a man
  // behind, so he shows through it as an outline. `ink`: its colour on the
  // minimap, where one without is drawn as a building.
  const SCENERY = {
    part: { sight: true }, // the rest of something covering several tiles
    tree: { sight: true, hides: true, ink: 0x141e10 },
    rock: { sight: true, ink: 0x5c5a50 },
    bag: { crush: true, joins: true, ink: 0x6c6244 },
    // Planks, low plants and tall ones painted into a scene: all cover, and the
    // tall ones block sight too.
    plank: { painted: true, ink: 0x4e3a24 },
    veg: { painted: true, ink: 0x3c5c32 },
    stalk: { painted: true, sight: true, ink: 0x2c4a22 },
    // A sandbag painted into a mission's own scene, which is not drawn again.
    burlap: { painted: true, crush: true, ink: 0x6c6244 },
    log: { sight: true, crush: true, joins: true, ink: 0x8a4a24 },
    cabin: { sight: true, hides: true, size: [3, 2], house: true },
    hut: { sight: true, hides: true, size: [2, 2], house: true },
    barracks: { sight: true, hides: true, size: [2, 4], house: true },
    // A "_side" building is turned a quarter, to show its long wall.
    cabin_side: { sight: true, hides: true, size: [2, 3], house: true },
    hut_side: { sight: true, hides: true, size: [2, 2], house: true },
    barracks_side: { sight: true, hides: true, size: [4, 2], house: true },
    // The backyard's things. Bricks and marbles are low enough to shoot over.
    flower: { sight: true, crush: true, ink: 0x5c6444 },
    brick: { crush: true, joins: true, ink: 0x743020 },
    marble: { crush: true, ink: 0x3c5c50 },
    sprinkler: { crush: true, ink: 0x54686c },
    fence: { sight: true, crush: true, joins: true, ink: 0x5c5a48 },
    block: { sight: true, crush: true, ink: 0x6c5424 },
    pot: { sight: true, size: [2, 2] },
    ball: { sight: true, size: [2, 2] },
    can: { sight: true, size: [3, 2] },
    doghouse: { sight: true, hides: true, size: [3, 3], house: true },
  };

  // `range`, `min`, `delay`, `damage` and `speed` are in tiles and seconds. A
  // `lobs` weapon goes over walls; a `heavy` one cannot be used on the move;
  // `breaks` can be aimed at scenery; `pierces` does harm to armour. `lies`: he
  // gets down when still. Vehicles also turn (radians a second), seat men and
  // take up room.
  const UNITS = {
    leader: { name: 'Leader', hp: 180, range: 8, delay: 0.55, damage: 18, speed: 3.3, lies: true },
    rifle: { name: 'Rifleman', hp: 70, range: 7.5, delay: 1.0, damage: 14, speed: 2.8, lies: true },
    rocket: { name: 'Bazooka man', hp: 70, range: 9, delay: 3.4, damage: 55, speed: 2.4, heavy: true, breaks: true, pierces: true },
    grenade: { name: 'Grenadier', hp: 70, range: 6.5, delay: 3.0, damage: 45, speed: 2.6, lobs: true, heavy: true,
      breaks: true, pierces: true },
    // Far-off, high and slow, over anything in the way, but nothing close by.
    mortar: { name: 'Mortar man', hp: 70, range: 13, min: 4.5, delay: 6, damage: 70, speed: 2.2, lobs: true, heavy: true,
      breaks: true, pierces: true },
    jeep: { name: 'Jeep', vehicle: true, hp: 140, range: 0, delay: 1, damage: 0, speed: 5, turn: 5, seats: 3, radius: 0.85 },
    // A quick machine gun.
    halftrack: { name: 'Half-track', vehicle: true, hp: 260, range: 8.5, delay: 0.3, damage: 8, speed: 3.5, turn: 3, seats: 5,
      radius: 1 },
    // A gun that fires shells.
    tank: { name: 'Tank', vehicle: true, hp: 420, range: 9.5, delay: 4, damage: 60, speed: 2.2, turn: 1.8, seats: 2,
      radius: 1.05, crush: true, breaks: true, pierces: true },
  };

  // `grass` is the colour of its open ground on the minimap, if not the usual
  // one. `sideOn`: its buildings may stand side on. `tools` swaps the editor's
  // tools for its own things, and `more` adds to them: [tool, label, key].
  // `ground` is what `ground.js` lays: three `shades` of grass and a `dark`
  // patch on them, grass `tufts`, the `fringe` that spills over road edges,
  // `stripes` from a mower, `mud` patches, a `stream`, wheel `ruts` on the
  // roads, and `daisies` and fallen `leaves`.
  const SETTINGS = {
    field: {
      name: 'Open field', sideOn: true,
      ground: {
        shades: [[46, 61, 36], [58, 70, 41], [70, 74, 45]], dark: [40, 57, 34],
        tufts: [0x42562a, 0x54602f, 0x334522, 0x626238], fringe: [[62, 78, 40], [78, 86, 46], [48, 64, 34]],
        mud: true, stream: true, ruts: true,
      },
    },
    yard: {
      name: 'Backyard', grass: 0x34481c,
      ground: {
        shades: [[42, 62, 38], [50, 68, 40], [60, 76, 45]], dark: [34, 56, 36],
        tufts: [0x3c5628, 0x485e2e, 0x324a24, 0x4e5a30], fringe: [[52, 76, 36], [64, 84, 42], [44, 66, 34]],
        stripes: true, daisies: true, leaves: true,
      },
      tools: {
        tree: ['flower', 'Flower'], rock: ['marble', 'Crayons'], bag: ['brick', 'Brick'], log: ['fence', 'Fence'],
        cabin: ['block', 'Toy block'], hut: ['pot', 'Flower pot'], barracks: ['doghouse', 'Doghouse'],
      },
      more: [['ball', 'Ball', 'k'], ['can', 'Watering can', 'l']],
    },
  };

  const where = (test) => Object.keys(SCENERY).filter((type) => test(SCENERY[type]));
  const FOOTPRINT = Object.fromEntries(where((s) => s.size).map((type) => [type, SCENERY[type].size]));

  root.Kinds = { SCENERY, UNITS, SETTINGS, FOOTPRINT, where };
})(typeof window !== 'undefined' ? window : globalThis);
