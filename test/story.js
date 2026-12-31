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
    let page = null, paper = null, sheet = null, row = null, shown = null, reading = false;
    let won = 0, cheering = 0, ended = false, clock = 0;

    function close() {
      if (page) page.style.display = 'none';
      reading = false;
    }

    // The page lies in the game's window, clear of the panel and the squad's
    // buttons, in whole pixels enlarged as far as its writing fits; where even
    // small ones do not, it scrolls. The end of the day is a smaller page.
    function draw() {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      const panel = box('panel'), kinds = box('kinds');
      const beside = panel.width < window.innerWidth; // the panel runs down the side
      const left = beside ? panel.right : 0;
      const under = window.innerHeight - Math.min(beside ? window.innerHeight : panel.top, kinds.height ? kinds.top : window.innerHeight);
      page.style.padding = `0 0 ${under}px ${left}px`;
      const small = shown !== BRIEF && shown !== DRILL;
      const wide = window.matchMedia('(orientation: landscape) and (max-height: 500px)').matches;
      const [width, height] = small ? (wide ? [520, 300] : [340, 400]) : [wide ? 760 : 640, 560];
      const dpr = window.devicePixelRatio || 1;
      window.Notebook.page(sheet, Math.min(width, window.innerWidth - left - 36),
        Math.max(120, Math.min(height, window.innerHeight - under - (wide ? 70 : 84))), 4, shown, { dpr });
      // Onto the screen's own pixel grid, or some rows are drawn thicker.
      sheet.style.left = sheet.style.top = '0px';
      const at = sheet.getBoundingClientRect();
      sheet.style.left = `${Math.round(at.left * dpr) / dpr - at.left}px`;
      sheet.style.top = `${Math.round(at.top * dpr) / dpr - at.top}px`;
    }
    window.addEventListener('resize', () => reading && draw()); // a phone turned

    // A page over the battlefield, with `buttons` of [label, what it does once
    // the page is shut]. A briefing also shuts at a touch anywhere.
    function open(entry, buttons = [['Let\u2019s go!']]) {
      if (!page) {
        page = document.createElement('div');
        page.id = 'notebook';
        const card = document.createElement('div');
        card.className = 'card';
        paper = document.createElement('div'); // scrolls, over the buttons
        paper.className = 'paper';
        sheet = document.createElement('canvas');
        row = document.createElement('div');
        row.className = 'row';
        paper.append(sheet);
        card.append(paper, row);
        page.append(card);
        document.body.append(page);
      }
      shown = entry;
      const shut = (then) => {
        close();
        then?.();
      };
      page.onclick = entry === BRIEF || entry === DRILL ? () => shut() : null;
      row.replaceChildren(...buttons.map(([label, then]) => {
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
      sheet.setAttribute('aria-label', [entry.title, ...entry.body].join(' ').replace(/[*~]/g, ''));
      draw();
      paper.scrollTop = 0;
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
