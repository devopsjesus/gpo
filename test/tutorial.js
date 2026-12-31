// Level 0, Setting Up: the nudges, one at a time, and what counts as having done
// each. Rules only; main.js reports what the player does, and lesson.js shows the
// nudge. A step done early is ticked off, so it is never asked for again.
(function (root) {
  const GRACE = 6; // seconds to try the other half of a pair before moving on
  const IDLE = 8; // seconds without doing it before an arrow points the way

  // `done` needs all of the pair; `enough` of it, and GRACE, will also do. `say`
  // is the line on a phone, and with a mouse.
  const STEPS = [
    { id: 'look', enough: (d) => d.drag, done: (d) => d.drag && d.pinch,
      say: ['Drag to look around. Pinch to zoom.', 'Drag to look around. Scroll to zoom.'] },
    { id: 'march', done: (d) => d.march && d.run,
      say: ['Tap the ground to march. Tap twice to run.', 'Click the ground to march. Click twice to run.'] },
    { id: 'pick', done: (d) => d.pick && d.send && d.letgo,
      say: ['Tap a man, then the ground. Tap him again to call him back.',
        'Click a man, then the ground. Click him again to call him back.'] },
    { id: 'box', enough: (d) => d.box || d.buttons, done: (d) => d.box && d.buttons,
      say: ['Hold a finger, then drag a box. Or tap Rifle for all.', 'Hold the button, then drag a box. Or click Rifle for all.'] },
    { id: 'hold', done: (d) => d.hold,
      say: ['Send them behind the bricks, then tap Hold.', 'Send them behind the bricks, then click Hold.'] },
    { id: 'follow', done: (d) => d.follow,
      say: ['Tap Follow and they come back.', 'Click Follow and they come back.'] },
    { id: 'map', done: (d) => d.map,
      say: ['Use the minimap to look around quickly.', 'Use the minimap to look around quickly.'] },
    { id: 'attack', done: (d) => d.attack,
      say: ['Tap a tan man to attack him.', 'Click a tan man to attack him.'] },
    // Said only once men have stopped to fight, and for GRACE after.
    { id: 'push', done: (d) => d.push, when: (lesson) => lesson.stopped > 0,
      say: ['They stop to shoot. Tap the ground again to push on.', 'They stop to shoot. Click the ground again to push on.'] },
  ];
  // Nothing to say but that tan are still standing.
  const FINISH = { id: 'finish', say: ['Knock out the rest of them.', 'Knock out the rest of them.'] };

  // What has been done and ticked off, kept when the level starts again.
  const create = () => ({ did: {}, ticked: {}, since: {}, step: null, idle: 0, stopped: 0, complete: false });

  const men = (state) => state.units.filter((u) => u.alive && u.team === 'green' && u.kind !== 'leader' && u.order !== 'held');
  const tans = (state) => state.units.filter((u) => u.alive && u.team === 'tan');
  // Holding on the near side of the brick wall, within a few steps of it.
  const behind = (wall, u) => u.stay && u.x < wall.x + 0.5 && u.x > wall.x - 4 && u.z > wall.z - 2 && u.z < wall.z + wall.d + 2;

  // Notes an action. Some only count after another: a man let go must have been
  // sent, and Follow calls back men told to hold.
  function did(state, action) {
    const lesson = state.lesson;
    if (!lesson) return;
    // Marching on while told to push counts, even if they are on the move again.
    if (lesson.step === 'push' && ['march', 'run', 'send'].includes(action)) lesson.did.push = true;
    if (lesson.did[action]) return;
    if ((action === 'letgo' && !lesson.did.send) || (action === 'follow' && !lesson.did.hold)) return;
    lesson.did[action] = true;
    lesson.idle = 0;
  }

  function step(state, dt) {
    const lesson = state.lesson;
    if (men(state).some((u) => behind(state.wall, u))) did(state, 'hold');
    // What can no longer be done is taken as done, so that nobody gets stuck.
    if (!men(state).length) for (const a of ['pick', 'send', 'letgo', 'box', 'buttons', 'hold', 'follow']) lesson.did[a] = true;
    if (!tans(state).length) lesson.did.push = lesson.did.attack = true;
    const stopped = state.units.some((u) => u.alive && u.team === 'green' && u.order === 'move' && u.halted);
    lesson.stopped = stopped ? GRACE : Math.max(0, lesson.stopped - dt);
    for (const s of STEPS) {
      if (s.enough?.(lesson.did)) lesson.since[s.id] = (lesson.since[s.id] || 0) + dt;
      if (s.done(lesson.did) || lesson.since[s.id] >= GRACE) lesson.ticked[s.id] = true;
    }
    lesson.complete = STEPS.every((s) => lesson.ticked[s.id]);
    const now = STEPS.find((s) => !lesson.ticked[s.id] && (!s.when || s.when(lesson))) || FINISH;
    if (now.id !== lesson.step) Object.assign(lesson, { step: now.id, idle: 0 });
    else lesson.idle += dt;
  }

  const line = (state, mouse) => {
    const s = STEPS.find((entry) => entry.id === state.lesson.step) || (state.lesson.step && FINISH);
    return s ? s.say[mouse ? 1 : 0] : '';
  };

  // What an arrow should point at once the player has waited long enough: a spot
  // on the ground, a button by its selector, or nothing for a gesture. `picked`
  // are the men picked out.
  function target(state, picked) {
    const lesson = state.lesson, d = lesson.did;
    if (lesson.idle < IDLE) return null;
    const leader = root.Sim.leaderOf(state), squad = men(state), tan = tans(state);
    const nearest = (list) => list.slice().sort((a, b) => Math.hypot(a.x - leader.x, a.z - leader.z)
      - Math.hypot(b.x - leader.x, b.z - leader.z))[0];
    const spot = (x, z) => ({ x, z });
    const man = (u) => (u ? spot(u.x, u.z) : null);
    const chosen = squad.filter((u) => picked.has(u.id));
    const behindWall = spot(state.wall.x - 1.5, state.wall.z + state.wall.d / 2);
    switch (lesson.step) {
      case 'march': return spot(leader.x + 5, leader.z);
      case 'pick':
        if (!d.pick || (!chosen.length && !d.send)) return man(nearest(squad));
        return d.send ? man(chosen[0] || nearest(squad)) : spot(leader.x + 4, leader.z + 3);
      case 'box': return d.buttons ? null : { el: '#kinds [data-kind="rifle"]' };
      case 'hold': return chosen.length && !chosen.some((u) => Math.hypot(u.x - behindWall.x, u.z - behindWall.z) < 3)
        ? behindWall : { el: '#defend' };
      case 'follow': return { el: '#follow' };
      case 'map': return { el: '#minimap' };
      // Open ground on the way there: an arrow on a man would have him attacked.
      case 'push': return tan.length ? spot((leader.x + nearest(tan).x) / 2, (leader.z + nearest(tan).z) / 2) : null;
      case 'attack':
      case 'finish': return man(nearest(tan));
      default: return null;
    }
  }

  root.Tutorial = { STEPS, GRACE, IDLE, create, did, step, line, target };
})(typeof window !== 'undefined' ? window : globalThis);
