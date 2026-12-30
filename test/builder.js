// The editor's tools: what each puts down, and painting it onto the board.
(function () {
  const Sim = window.Sim;
  const TOOLS = [
    ['friend', 'Green rifle'], ['rocketeer', 'Green rocket'], ['foe', 'Tan rifle'], ['foeRocket', 'Tan rocket'],
    ['chief', 'Move leader'], ['tree', 'Tree'], ['rock', 'Rock'], ['bag', 'Sandbag'], ['erase', 'Erase'],
    ['log', 'Log wall', '0'], ['cabin', 'Big cabin', '-'], ['hut', 'Small cabin', '='], ['barracks', 'Barracks', 'n'],
    ['grenadier', 'Green grenade', 'g'], ['foeGrenadier', 'Tan grenade', 'h'], ['mortar', 'Green mortar', 'j'],
    ['foeMortar', 'Tan mortar', 'u'], ['vehicle', 'Jeep', 'v'],
  ];
  const toolKey = ([, , key], i) => key || String(i + 1);
  // Each place builds with its own things, on the same keys.
  const settingOf = (theme) => window.Kinds.SETTINGS[theme || 'field'];
  const toolsFor = (theme) => {
    const { tools: swaps = {}, more = [] } = settingOf(theme);
    return [...TOOLS.map((entry, i) => (swaps[entry[0]] ? [...swaps[entry[0]], toolKey(entry, i)] : entry)), ...more];
  };
  const UNIT_TOOLS = {
    friend: ['green', 'rifle'], rocketeer: ['green', 'rocket'], grenadier: ['green', 'grenade'], mortar: ['green', 'mortar'],
    foe: ['tan', 'rifle'], foeRocket: ['tan', 'rocket'], foeGrenadier: ['tan', 'grenade'], foeMortar: ['tan', 'mortar'],
  };
  // What the build mode's vehicle tool puts down, in turn.
  const VEHICLE_CHOICES = [
    [null, 'jeep', 'Jeep'], [null, 'halftrack', 'Half-track'], [null, 'tank', 'Tank'],
    ['tan', 'halftrack', 'Tan half-tr.'], ['tan', 'tank', 'Tan tank'],
  ];

  // `board()` is the battle being edited, and `view` draws it.
  window.Builder = ({ view, board, say }) => {
    const $ = (id) => document.getElementById(id);
    let tools = TOOLS, tool = 'friend', turned = false, choice = 0;
    let painting = false, lastPainted = -1;

    function paint(p) {
      if (!p) return;
      const state = board(), Vehicles = window.Vehicles;
      const i = Sim.idx(p.x, p.z), x = Math.floor(p.x) + 0.5, z = Math.floor(p.z) + 0.5;
      if (i === lastPainted) return;
      lastPainted = i;
      const here = state.units.filter((u) => Sim.idx(u.x, u.z) === i);
      const parked = state.vehicles.filter((v) => Math.hypot(v.x - x, v.z - z) < 1.3);
      if (tool === 'erase') {
        for (const c of Sim.remove(state, i)) view.setProp(c, null);
        state.logs = state.logs.filter((l) => Sim.idx(l.x, l.z) !== i);
        for (const u of here.filter((u) => u.kind !== 'leader')) {
          view.removeUnit(u.id);
          state.units.splice(state.units.indexOf(u), 1);
        }
        for (const v of parked) {
          view.removeVehicle(v.id);
          state.vehicles.splice(state.vehicles.indexOf(v), 1);
        }
        return;
      }
      if (tool === 'vehicle') {
        const [team, kind] = VEHICLE_CHOICES[choice], spot = { kind, x: Math.round(p.x), z: Math.round(p.z) };
        const clear = state.units.every((u) => Math.hypot(u.x - spot.x, u.z - spot.z) > 1.6)
          && state.vehicles.every((v) => Math.hypot(v.x - spot.x, v.z - spot.z) >= 2);
        if (clear && spot.x > 0 && spot.z > 0 && Vehicles.drivable(state, spot, spot.x, spot.z)) {
          view.addVehicle(Vehicles.add(state, team, kind, spot.x, spot.z));
        }
        return;
      }
      if (here.length || parked.length || !Sim.walkable(state, x, z)) return;
      if (UNIT_TOOLS[tool]) {
        view.addUnit(Sim.addUnit(state, ...UNIT_TOOLS[tool], x, z));
      } else if (tool === 'chief') {
        const leader = Sim.leaderOf(state);
        leader.x = x;
        leader.z = z;
      } else {
        const type = turned && Sim.FOOTPRINT[`${tool}_side`] ? `${tool}_side` : tool;
        for (const c of Sim.place(state, i, type) || []) view.setProp(c, state.props[c]);
      }
    }

    function toggleTurn() {
      turned = !turned;
      $('turn').classList.toggle('on', turned);
      say(turned ? 'Buildings now go down side on.' : 'Buildings now go down front on.');
    }

    function setTool(name) {
      // Picking the vehicle tool again steps to the next vehicle.
      if (name === 'vehicle' && tool === 'vehicle') choice = (choice + 1) % VEHICLE_CHOICES.length;
      tool = name;
      for (const b of $('tools').children) b.classList.toggle('on', b.dataset.tool === name);
      const button = $('tools').querySelector('[data-tool="vehicle"]');
      if (button) button.innerHTML = `<kbd>v</kbd> ${VEHICLE_CHOICES[choice][2]}`;
    }

    // The palette for the kind of ground being built on.
    function showTools(theme) {
      tools = toolsFor(theme);
      $('tools').replaceChildren(...tools.map((entry, i) => {
        const [name, label] = entry;
        const b = document.createElement('button');
        b.dataset.tool = name;
        b.innerHTML = `<kbd>${toolKey(entry, i)}</kbd> ${label}`;
        b.onclick = () => setTool(name);
        return b;
      }));
      $('turn').hidden = !settingOf(theme).sideOn;
      setTool(tools.some(([name]) => name === tool) ? tool : 'friend');
    }

    // The keys for turning buildings and picking tools.
    function key(k) {
      if (k === 't') return toggleTurn();
      const found = tools.find((entry, i) => toolKey(entry, i) === k);
      return found && setTool(found[0]);
    }

    $('turn').onclick = toggleTurn;
    return {
      showTools, key, paint,
      // A brush stroke begins at `p`, and lasts until it is stopped.
      start(p) {
        painting = true;
        lastPainted = -1;
        paint(p);
      },
      stop() { painting = false; },
      get painting() { return painting; },
    };
  };
})();
