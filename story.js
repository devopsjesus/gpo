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
    body: ['My *DUMB* brother broke my kite!!', 'His tan guys took it for a base!', '*NOTE:* Look near fence for more army guys!'],
    aside: '*his* *fault!*',
    doodle: 'kite',
  };
  // Day 1's end, as it turns to day 2.
  const DONE = {
    title: 'Day 1: I got it back!',
    body: ['*GOT* *MY* *KITE!!* Well, most of it.', 'Dusty says his tan guys ran off into the garden.', "He broke my kite. I'm gonna get *HIM* back!"],
    aside: '*ha* *ha!*',
  };
  const TOY = {
    title: 'Day 2: His GameToy',
    body: ["*REVENGE!* I'm gonna dunk his *GameToy.*", "It's by the tomatoes. Tan guys are guarding it!",
      '*NOTE:* Take it to the *RAIN* *BARREL.*'],
    aside: '*shhh!*',
    doodle: 'gametoy',
  };
  const TOY_DONE = {
    title: 'Day 2: SPLOOSH!',
    body: ['*GOT* *HIM!!* His GameToy is at the bottom of the rain barrel.', 'He is *SO* mad. His tan guys are building a castle by the back fence!'],
    aside: '*ha* *ha!*',
  };
  // Only days 1 and 2 can be played yet.
  const NEXT = {
    title: 'Day 3: The castle',
    body: ['His guys built a *CASTLE* by the back fence.', '*COMING*'],
    soon: true,
    aside: '*just* *wait!*',
  };
  // Each campaign battle's pages, by its level, and what is said as it is won.
  const DAYS = {
    setup: { brief: DRILL },
    kite: { brief: BRIEF, done: DONE, cheer: '"We got the kite back!"', voice: ['won'] },
    gametoy: { brief: TOY, done: TOY_DONE, cheer: '"Got him back!"' },
  };
  // The end of a day, with the word that brings progress back; `kept` is false
  // if this device could not save it.
  const done = (page, { word, kept }) => ({
    ...page,
    body: [...page.body, `My secret word is *${word}*. ${kept ? 'Write it down!' : 'This thing CANT save it. WRITE IT DOWN!'}`],
  });
  const AFTER = 3000, PAUSE = 700; // ms: cheering after the bugle, then quiet

  // `replay` starts the day again, `next` plays a level, `leave` goes to the
  // main menu, `fanfare` saves the win, sounds the bugle (and with `voice` the
  // radio's words) and returns its length in seconds, and `word` gives the save
  // word after it.
  window.Story = ({ replay, next, leave, fanfare, word, say }) => {
    let page = null, paper = null, sheet = null, row = null, shown = null, reading = false;
    let won = 0, cheering = 0, ended = false, clock = 0;

    function close() {
      if (page) page.style.display = 'none';
      reading = false;
    }

    // The page lies in the game's window, clear of the panel and the squad's
    // buttons. On a phone it is the same note however the phone is held, drawn
    // for its upright width, and scrolls where it is taller than the room. The
    // end of the day is a smaller page on a bigger screen.
    function draw() {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      const panel = box('panel'), kinds = box('kinds');
      // The page fills the window and is measured like the panel: just after a
      // phone turns, `window.innerWidth` may still be the old one.
      const whole = page.getBoundingClientRect();
      const beside = panel.width < whole.width; // the panel runs down the side
      const left = beside ? panel.right : 0;
      const under = whole.height - Math.min(beside ? whole.height : panel.top, kinds.height ? kinds.top : whole.height);
      page.style.padding = `0 0 ${under}px ${left}px`;
      const across = whole.width - left - 36, upright = Math.min(window.screen.width, window.screen.height);
      let width, height;
      if (upright < 600) {
        width = Math.min(upright - 36, across);
        height = Math.round(width * 0.89); // as much as shows upright, inside a browser's bars
      } else {
        const small = shown !== BRIEF && shown !== DRILL && shown !== TOY;
        width = Math.min(small ? 340 : 640, across);
        height = Math.max(120, Math.min(small ? 400 : 560, whole.height - under - 84));
      }
      window.Notebook.page(sheet, width, height, 4, shown, { dpr: window.devicePixelRatio || 1 });
    }

    // A page over the battlefield, shut only by its `buttons`, of [label, what it
    // does once the page is shut]: a stray touch must not lose the briefing.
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
        // Drawn again whenever the window or the panel changes size, as when a
        // phone is turned, however late the new layout comes.
        const turned = new ResizeObserver(() => reading && draw());
        turned.observe(page, { box: 'border-box' });
        turned.observe(document.getElementById('panel'), { box: 'border-box' });
      }
      shown = entry;
      row.replaceChildren(...buttons.map(([label, then]) => {
        const button = document.createElement('button');
        button.textContent = label;
        button.onclick = () => {
          close();
          then?.();
        };
        return button;
      }));
      page.style.display = 'flex';
      reading = true;
      sheet.setAttribute('aria-label', [entry.title, ...entry.body, entry.soon ? 'SOON!' : ''].join(' ').replace(/[*~]/g, '').trim());
      draw();
      paper.scrollTop = 0;
    }

    // The leader steps into the doorway (in mission 1), and our men throw up
    // their arms, in turns, facing us; nobody else moves. The cheer runs on past
    // the bugle, then the arms come down.
    function cheer(state, dt) {
      clock += dt;
      const door = state.mission.id === 'kite' && window.Mission1.DOOR, waving = performance.now() - won < cheering;
      let k = 0;
      for (const u of state.units) {
        if (!u.alive) continue;
        Object.assign(u, { moving: false, path: [] });
        if (door && u.kind === 'leader') {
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
      // The day's briefing.
      brief: (level) => open(DAYS[level].brief),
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
        const id = state.mission.id, day = DAYS[id];
        if (!won) {
          won = performance.now();
          cheering = fanfare(day.voice) * 1000 + AFTER;
          say(day.cheer);
        }
        cheer(state, dt);
        if (!ended && performance.now() - won > cheering + PAUSE) {
          ended = true;
          const after = id === 'kite' ? () => next('gametoy')
            : () => open(NEXT, [['Play Day 2 again', replay], ['Main menu', leave]]);
          open(done(day.done, word()), [['Play again', replay], ['Next mission', after]]);
        }
      },
    };
  };
})();
