// Study only: the /exp/ copy of the game (tools/publish.py --exp) loads this
// before main.js, to walk about mission 1's yard with no tan army. The game's
// own code is as it is; only what it is handed changes.
(function () {
  window.Mission1.install();
  const level = window.Mission1.level();
  window.Sim.generate = () => structuredClone(level);
  window.Missions.setup = () => {};
  window.Missions.LIST[0].title = 'Drag to look around';
  try {
    localStorage.setItem('go-play-outside-exp-intro-2-started', '1');
  } catch (e) { /* storage may be blocked: the intro then shows */ }
  window.addEventListener('load', () => document.getElementById('start').click());
})();
