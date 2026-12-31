// The campaign's screens: the day as the boy wrote it down, the winners'
// cheer, and the page at the end of the day. Load after notebook.js; main.js
// gives it what it needs.
(function () {
  // Before level 0, when the Tutorial box is ticked.
  const DRILL = {
    title: 'Day 0: Setting up',
    body: ['Mom says GO OUTSIDE. *Fine.* The patio is MY base now.',
      'First my green guys do drills. I borrowed 3 of HIS tan guys to practice on. DONT tell.',
      'Then I fly my *NEW* *KITE!*'],
    aside: '*left* *right!*',
  };
  const BRIEF = {
    title: 'Day 1: Get my kite back!',
    body: ['My *DUMB* brother broke my kite!!', 'His tan guys took it. GET IT BACK.', 'NOTE: Look for missing men. I *KNOW* I left more somewhere by the fence!'],
    aside: '*his* *fault!*',
    doodle: 'kite',
  };
  const DONE = {
    title: 'Day 1: I got it back!',
    body: ['*GOT* *MY* *KITE!!* Well, most of it.', 'His tan guys ran off into the flower bed.', 'Tomorrow we go after them. *ALL* of us!'],
    aside: '*ha* *ha!*',
  };
  // Only day 1 can be played yet.
  const NEXT = {
    title: 'Day 2: The flower bed',
    body: ['Mom says stay *OUT* of her flower bed.', 'His tan guys are in there!', '*COMING* *SOON!*'],
    aside: '*shhh!*',
  };
  // The end of day 1, with the word that brings progress back; `kept` is false
  // if this device could not save it.
  const done = ({ word, kept }) => ({
    ...DONE,
    body: [...DONE.body, `My secret word is *${word}*. ${kept ? 'Write it down!' : 'This thing CANT save it. WRITE IT DOWN!'}`],
  });
  const AFTER = 3000, PAUSE = 700; // ms: cheering after the bugle, then quiet

  // `replay` starts the day again, `leave` goes to the main menu, `fanfare`
  // saves the win, sounds the bugle and returns its length in seconds, and
  // `word` gives the save word after it.
  window.Story = ({ replay, leave, fanfare, word, say }) => {
    let page = null, reading = false;
    let won = 0, cheering = 0, ended = false, clock = 0;

    function close() {
      if (page) page.style.display = 'none';
      reading = false;
    }

    // The briefing takes the whole screen and shuts at a touch; the end of the
    // day is a page over the middle of the battlefield, with `buttons` of
    // [label, what it does once the page is shut].
    function open(entry, buttons = [['Let\u2019s go!']]) {
      if (!page) {
        page = document.createElement('div');
        page.id = 'notebook';
        page.append(document.createElement('canvas'), document.createElement('div'));
        document.body.append(page);
      }
      const small = entry !== BRIEF && entry !== DRILL;
      page.className = small ? 'small' : '';
      page.style.left = page.style.top = '';
      if (small) {
        const field = document.getElementById('game').getBoundingClientRect();
        page.style.left = `${Math.round(field.left + field.width / 2)}px`;
        page.style.top = `${Math.round(field.top + field.height / 2)}px`;
      }
      const shut = (then) => {
        close();
        then?.();
      };
      page.onclick = small ? null : () => shut();
      page.lastChild.replaceChildren(...buttons.map(([label, then]) => {
        const button = document.createElement('button');
        button.textContent = label;
        button.onclick = (e) => {
          e.stopPropagation();
          shut(then);
        };
        return button;
      }));
      page.style.display = 'flex';
      reading = true;
      page.firstChild.setAttribute('aria-label', [entry.title, ...entry.body].join(' ').replace(/[*~]/g, ''));
      window.Notebook.page(page.firstChild, small ? Math.min(300, window.innerWidth - 40) : Math.min(640, window.innerWidth - 16),
        small ? Math.min(250, window.innerHeight - 80) : Math.min(560, window.innerHeight - 64), 4, entry);
    }

    // The leader steps into the doorway, and our men throw up their arms, in
    // turns, facing us; nobody else moves. The cheer runs on past the bugle,
    // then the arms come down.
    function cheer(state, dt) {
      clock += dt;
      const door = window.Mission1.DOOR, waving = performance.now() - won < cheering;
      let k = 0;
      for (const u of state.units) {
        if (!u.alive) continue;
        Object.assign(u, { moving: false, path: [] });
        if (u.kind === 'leader') {
          const dx = door.x - u.x, dz = door.z - 1.2 - u.z, far = Math.hypot(dx, dz);
          if (far > 0.1) {
            const step = Math.min(far, 3 * dt);
            Object.assign(u, { x: u.x + (dx / far) * step, z: u.z + (dz / far) * step, moving: true, facing: Math.atan2(dx, dz), hoist: false });
            continue;
          }
        }
        if (u.team === 'green' && u.order !== 'held') {
          Object.assign(u, { hoist: waving && Math.floor(clock * 2.5 + k++ * 0.7) % 2 === 0, facing: 0, posture: null, sortZ: undefined });
        }
      }
    }

    return {
      get reading() {
        return reading;
      },
      // The day's briefing, level 0's or mission 1's.
      brief: (level) => open(level === 'setup' ? DRILL : BRIEF),
      // A new battle: nothing won, and nothing left open.
      reset() {
        won = 0;
        ended = false;
        close();
      },
      // Each frame of a campaign battle: once it is won, the bugle, the
      // cheering, and then the end of the day.
      frame(state, dt) {
        if (state.over !== 'win') return;
        if (!won) {
          won = performance.now();
          cheering = fanfare() * 1000 + AFTER;
          say('"We got the kite back!"');
        }
        cheer(state, dt);
        if (!ended && performance.now() - won > cheering + PAUSE) {
          ended = true;
          open(done(word()), [['Play again', replay],
            ['Next mission', () => open(NEXT, [['Play Day 1 again', replay], ['Main menu', leave]])]]);
        }
      },
    };
  };
})();
