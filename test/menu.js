// The start screens: the main menu, mission select, Load save and the steps to
// the Home Screen. Quick Play's screen is main.js's own, and the progress rules
// are in campaign.js.
(function () {
  const HOME_KEY = 'go-play-outside-test-home-closed';
  // How bright a chapter not yet reached is, once greyed.
  const GREY = 0.55;
  const PANES = { menu: 'menuScreen', select: 'select', load: 'load', keep: 'keep' };

  // Which steps add the game to the home screen here, where there are any to show;
  // other browsers ask for themselves, if they can at all.
  function steps() {
    const agent = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) {
      // Firefox hands iOS an empty page to add, so the icon has no picture and
      // opens in a browser; its players are sent to Safari.
      return /FxiOS/.test(agent) ? 'firefox' : 'ios';
    }
    // Safari on a Mac adds to the Dock from version 17.
    const safari = /Macintosh.* Version\/(\d+)[\d.]* Safari/.exec(agent);
    return safari && +safari[1] >= 17 ? 'mac' : null;
  }
  const installed = () => window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;

  // `progress()` reads the campaign's and `keep(next)` saves it, saying whether it
  // could; `play(level)` starts a campaign level and `busy()` is while one loads.
  window.Menu = ({ progress, keep, play, busy, intro, mode }) => {
    const { Campaign, Levels, Lettering, Pixels } = window;
    const $ = (id) => document.getElementById(id);
    const coarse = window.matchMedia('(pointer: coarse)');
    const short = window.matchMedia('(orientation: landscape) and (max-height: 500px)');
    let screen = 'menu', loadFrom = 'menu', prompt = null;

    function show(next) {
      if (next === 'load' && screen !== 'load') loadFrom = screen;
      screen = next;
      document.body.dataset.screen = next;
      for (const [name, id] of Object.entries(PANES)) $(id).hidden = name !== next;
      refresh();
      if (next === 'select') fillSelect();
      if (next === 'load') fillLoad();
    }

    // What on the main menu depends on the player.
    function refresh() {
      $('tutorialChoice').checked = progress().tutorial;
      $('introPopup').classList.toggle('shut', intro.seen());
      offerHome();
    }

    // Lettering, redrawn for a phone turned on its side.
    function letter() {
      for (const at of document.querySelectorAll('[data-letters]')) {
        const tall = +(short.matches ? at.dataset.short || at.dataset.tall : at.dataset.tall);
        at.replaceChildren(Lettering.draw(at.dataset.letters, { style: at.dataset.style, tall }));
      }
    }
    letter();
    short.addEventListener('change', letter);
    for (const at of document.querySelectorAll('[data-burst]')) at.replaceWith(Lettering.burst(+at.dataset.burst));
    // The tutorial's tick is drawn in red, run over the edge of its box, and the
    // iPhone's share button in the yellow of the steps.
    const tick = $('tick').getContext('2d');
    tick.fillStyle = Pixels.css(0xc41608);
    for (let i = 0; i < 6; i++) tick.fillRect(3 + i, 10 + i, 4, 4);
    for (let i = 0; i < 12; i++) tick.fillRect(8 + i, 15 - Math.round(i * 1.25), 4, 4);
    for (const c of document.querySelectorAll('canvas.share')) {
      const g = c.getContext('2d');
      g.fillStyle = Pixels.css(0xd4c868);
      for (const rect of [[1, 6, 2, 10], [11, 6, 2, 10], [1, 14, 12, 2], [1, 6, 4, 2], [9, 6, 4, 2],
        [6, 0, 2, 10], [4, 2, 6, 2], [3, 4, 2, 2], [9, 4, 2, 2]]) g.fillRect(...rect);
    }

    // ---------- the Home Screen ----------
    function offerHome() {
      let closed = false;
      try { closed = localStorage.getItem(HOME_KEY) === '1'; } catch (e) { /* storage may be unavailable for local files */ }
      const how = steps();
      // From the first visit: the new icon starts empty, so best added early.
      const offered = !closed && !installed() && !!(how || prompt);
      $('homeOffer').hidden = !offered;
      if (!offered) return;
      const gain = progress().reached > 1 ? 'your save lasts longer.' : how === 'mac' ? 'one click to play.' : 'full screen, one tap.';
      $('homeText').textContent = how ? `Add to ${how === 'mac' ? 'your Dock' : 'Home Screen'}: ${gain}`
        : coarse.matches ? 'On your home screen: full screen, one tap.' : 'Install the game: full screen, one click.';
      $('homeGo').textContent = how ? 'How' : 'Add';
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      prompt = e;
      offerHome();
    });
    window.addEventListener('appinstalled', () => {
      prompt = null;
      offerHome();
    });
    $('homeClose').onclick = () => {
      try { localStorage.setItem(HOME_KEY, '1'); } catch (e) { /* ignore */ }
      $('homeOffer').hidden = true;
    };
    // An iPhone lets a drag slide the whole page about, above all with the
    // keyboard up, so a drag does nothing unless these screens can scroll.
    const front = $('front');
    front.addEventListener('touchmove', (e) => {
      if (front.scrollHeight <= front.clientHeight) e.preventDefault();
    }, { passive: false });
    $('word').addEventListener('blur', () => window.scrollTo(0, 0)); // the keyboard can leave it shifted
    $('homeGo').onclick = () => {
      const how = steps();
      window.Stats?.home(how ? 'how' : 'add');
      if (!how) {
        const asked = prompt;
        prompt = null; // it can be asked only once
        asked?.prompt();
        return offerHome();
      }
      const word = Campaign.wordFor(progress().reached);
      $('keepWhere').textContent = how === 'mac' ? 'Dock' : 'Home Screen';
      for (const at of document.querySelectorAll('[data-steps]')) at.hidden = at.dataset.steps !== how;
      for (const at of document.querySelectorAll('.yourWord')) at.textContent = word;
      for (const at of document.querySelectorAll('.hasWord')) at.hidden = !word;
      $('gameAddress').textContent = `${location.host}${location.pathname.replace(/index\.html$/, '')}`;
      return show('keep');
    };

    // ---------- mission select ----------
    function picture(id, shut) {
      const image = $(`art-${id}`), made = document.createElement('canvas');
      made.width = 300;
      made.height = 160;
      image.decode().then(() => {
        const ctx = made.getContext('2d', { willReadFrequently: shut });
        ctx.drawImage(image, 0, 0);
        if (!shut) return;
        const pixels = ctx.getImageData(0, 0, made.width, made.height), data = pixels.data;
        for (let i = 0; i < data.length; i += 4) {
          const v = Math.round(GREY * (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]));
          data.set(Pixels.palette[Pixels.nearest(v, v, v)], i);
        }
        ctx.putImageData(pixels, 0, 0);
      }).catch((error) => console.warn('Could not show a chapter picture.', error));
      return made;
    }

    const el = (tag, className, ...children) => {
      const made = document.createElement(tag);
      made.className = className;
      made.append(...children);
      return made;
    };

    function fillSelect(note) {
      const reached = progress().reached;
      $('selectNote').textContent = note || 'Missions 1 and 2 can be played. The rest are coming soon.';
      $('chapters').replaceChildren(...Levels.CHAPTERS.map((chapter, c) => {
        const first = c * 3 + 1, shut = reached < first;
        const built = Levels.MISSIONS.some((m) => m.screens && m.number >= first && m.number < first + 3);
        const box = el('section', shut ? 'chapter shut' : 'chapter',
          el('h2', '', chapter.name, ...(built ? [] : [el('small', '', 'Coming soon')])),
          el('div', 'art', picture(chapter.id, shut)));
        chapter.missions.forEach((name, k) => {
          const number = first + k;
          const playable = !!Levels.MISSIONS.find((m) => m.number === number)?.screens;
          const state = number < reached ? 'done' : number === reached ? 'on' : 'locked';
          const mark = el('i', state === 'locked' ? 'lock' : '', { done: '\u2713', on: '\u25B6', locked: '' }[state]);
          const tags = [];
          if (built && !playable && state !== 'locked') {
            // The boy's big red SOON!, as on his notebook's last page.
            const drawn = el('canvas', '');
            drawn.setAttribute('role', 'img');
            drawn.setAttribute('aria-label', 'Soon');
            Notebook.soon(drawn, 20, { dpr: window.devicePixelRatio || 1 });
            tags.push(drawn);
          }
          if (number in Campaign.TOYS) tags.push('\u2605 Boss');
          const button = el('button', `m ${state}`, mark, `${number}. ${name}`, ...(tags.length ? [el('em', '', ...tags)] : []));
          button.dataset.number = number;
          button.disabled = state === 'locked';
          button.onclick = () => {
            if (busy()) return;
            if (playable) play(Levels.levelFor(number));
            else $('selectNote').textContent = `Mission ${number}, ${name}, is coming soon.`;
          };
          box.append(button);
        });
        return box;
      }));
    }

    // ---------- save words ----------
    function fillLoad() {
      const { reached } = progress(), word = Campaign.wordFor(reached);
      $('wordNote').textContent = '';
      $('word').value = '';
      $('yourSave').hidden = !word;
      $('yourMission').textContent = reached > Campaign.MISSIONS ? 'You have won every mission. Your word is'
        : `This device has you at mission ${reached}. Its word is`;
      $('wordShown').textContent = word || '';
      if (!coarse.matches) $('word').focus(); // a phone's keyboard waits for a tap
    }

    function loadWord() {
      const typed = $('word').value;
      if (!typed.trim()) return;
      const { progress: next, result } = Campaign.useWord(progress(), typed);
      window.Stats?.word(result === 'loaded');
      if (result !== 'loaded') {
        $('wordNote').textContent = result === 'behind' ? 'You\u2019re already further than that.' : 'That isn\u2019t in our notebook.';
        return;
      }
      $('word').blur();
      const saved = keep(next);
      show('select');
      fillSelect(saved ? '' : 'This device can\u2019t save it. Keep your word safe!');
    }

    const back = () => show(screen === 'load' ? loadFrom : 'menu');

    // The phone's share sheet with the public game's address, whichever copy
    // this is; where there is none, the address is copied.
    $('startShare').onclick = () => {
      const url = location.origin + location.pathname.replace(/(?:(?:test|exp)\/)?(?:index\.html)?$/, '');
      if (navigator.share) {
        navigator.share({ title: 'Go Play Outside!', url }).catch(() => {}); // shut without sharing
        return;
      }
      const say = (text) => {
        $('startShare').textContent = text;
        setTimeout(() => { $('startShare').textContent = 'Share'; }, 3000);
      };
      Promise.resolve().then(() => navigator.clipboard.writeText(url)).then(() => say('Link copied'), () => say(url));
    };

    $('campaignButton').onclick = () => {
      if (busy()) return;
      if (progress().tutorial) play(Levels.TUTORIAL.id);
      else show('select');
    };
    $('quickButton').onclick = () => !busy() && show('quick');
    $('loadButton').onclick = $('selectLoad').onclick = () => !busy() && show('load');
    $('tutorialChoice').onchange = (e) => keep({ ...progress(), tutorial: e.target.checked });
    for (const button of document.querySelectorAll('[data-back]')) button.onclick = () => !busy() && back();
    $('quickBack').onclick = () => show('menu');
    $('wordGo').onclick = loadWord;
    // Typing a word must not drive the game.
    $('word').addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') loadWord();
      if (e.key === 'Escape') back();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mode() === 'help' && screen !== 'menu' && !busy() && !document.querySelector('dialog[open]')) back();
    });
    $('popupClose').onclick = (e) => {
      e.stopPropagation();
      intro.seenIt();
      refresh();
    };
    $('popupBody').onclick = () => $('replayIntro').click();

    return { show, refresh, get screen() { return screen; } };
  };
})();
