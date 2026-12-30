// Campaign progress and save words. Rules only, like sim.js: the browser's
// storage is handed in, so nothing here touches the page.
(function (root) {
  const KEY = 'go-play-outside-test-campaign';
  const MISSIONS = 9;
  // The last mission of each chapter has two halves, with a checkpoint between
  // them, and hands over a new toy at it.
  const TOYS = { 3: 'flame', 6: 'paratroopers', 9: 'helicopter' };
  // The word for reaching each mission from the second, and for winning them all.
  const WORDS = ['MARBLE', 'CRAYON', 'ACORN', 'PEBBLE', 'LANTERN', 'HUBCAP', 'MAGNET', 'ANTENNA', 'DINNER'];
  // Winning mission 2 unticks the tutorial, once; so does a word for mission 3 on.
  const TAUGHT = 3;

  // `reached` is the mission to play next, one past the last once all are won;
  // `half` is that its first half has been won.
  const fresh = () => ({ v: 1, reached: 1, half: false, tutorial: true });

  // Progress as saved, or a fresh start if the text is not what `save` wrote.
  function parse(text) {
    try {
      const p = JSON.parse(text);
      if (p?.v !== 1 || !Number.isInteger(p.reached) || p.reached < 1 || p.reached > MISSIONS + 1
        || typeof p.half !== 'boolean' || typeof p.tutorial !== 'boolean') return fresh();
      return { v: 1, reached: p.reached, half: p.half && p.reached in TOYS, tutorial: p.tutorial };
    } catch (e) {
      return fresh();
    }
  }

  function load(storage) {
    try {
      return parse(storage.getItem(KEY));
    } catch (e) { /* storage may be blocked */
      return fresh();
    }
  }

  // False if it could not be kept, so that the player can be told.
  function save(storage, progress) {
    try {
      storage.setItem(KEY, JSON.stringify(progress));
      return true;
    } catch (e) {
      return false;
    }
  }

  const reach = (progress, n) => ({
    ...progress, reached: n, half: false,
    tutorial: progress.tutorial && !(progress.reached < TAUGHT && n >= TAUGHT),
  });

  const canPlay = (progress, n) => n >= 1 && n <= Math.min(progress.reached, MISSIONS);

  // Winning a mission moves on only from the furthest one, so a replay never
  // loses ground.
  const won = (progress, n) => (n === progress.reached && n <= MISSIONS ? reach(progress, n + 1) : progress);

  // The first half of a boss mission is won.
  const checkpoint = (progress, n) => (n === progress.reached && n in TOYS ? { ...progress, half: true } : progress);

  // Which half to start mission `n` from: a checkpoint only holds for the
  // mission still to be won.
  const startHalf = (progress, n) => (n === progress.reached && progress.half ? 2 : 1);

  const wordFor = (reached) => WORDS[reached - 2] || null;

  // What a typed word does: it only ever moves progress forward.
  function useWord(progress, typed) {
    const word = String(typed).slice(0, 40).replace(/\s/g, '').toUpperCase();
    const n = WORDS.indexOf(word) + 2;
    if (n < 2) return { progress, result: 'unknown' };
    if (n <= progress.reached) return { progress, result: 'behind' };
    return { progress: reach(progress, n), result: 'loaded' };
  }

  // The toys earned so far, which Quick Play may use too.
  const toys = (progress) => Object.entries(TOYS)
    .filter(([n]) => progress.reached > +n || (progress.reached === +n && progress.half))
    .map(([, toy]) => toy);

  root.Campaign = {
    KEY, MISSIONS, TOYS, WORDS, fresh, parse, load, save, canPlay, won, checkpoint, startHalf, wordFor, useWord, toys,
  };
})(typeof window !== 'undefined' ? window : globalThis);
