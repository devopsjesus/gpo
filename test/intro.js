// The intro movie: offered on a first visit, and again from the start screen or
// the pause menu.
(function () {
  // Renamed with each new intro movie, so that returning players are shown it once.
  const INTRO_KEY = 'go-play-outside-test-intro-2-started';

  // `muted()` and `mode()` read the game's; `opened()` lets go of held keys.
  window.Intro = ({ muted, mode, opened }) => {
    const $ = (id) => document.getElementById(id);
    const introMovie = $('introMovie'), introVideo = $('introVideo'), introChoice = $('introChoice');
    const introTap = $('introTap');
    let introAttempt = 0, introIsFirst = false;
    function introWasOffered() {
      try { return localStorage.getItem(INTRO_KEY) === '1'; }
      catch (error) {
        console.warn('Could not read the intro movie preference.', error);
        return false;
      }
    }
    function playIntro(attempt) {
      introTap.hidden = true;
      introVideo.play().catch((error) => {
        if (!introMovie.open || attempt !== introAttempt) return;
        // Sound needs a tap first. Ask for one rather than play it silently.
        if (error.name === 'NotAllowedError') {
          introTap.hidden = false;
          introTap.focus();
          return;
        }
        console.warn('Could not start the intro movie.', error);
        if (!introVideo.error) $('introStatus').textContent = 'Press Play to watch the movie, or close it to continue.';
      });
    }
    function showIntro(firstVisit) {
      opened();
      introIsFirst = firstVisit;
      $('introOption').hidden = !firstVisit;
      $('introClose').textContent = firstVisit ? 'Skip intro' : mode() === 'paused' ? 'Back to pause menu' : 'Close';
      $('introStatus').textContent = '';
      introVideo.preload = 'auto'; // so its first frame is there behind the button
      introVideo.currentTime = 0;
      introVideo.muted = muted();
      introMovie.showModal();
      playIntro(++introAttempt);
    }
    function showFirst() {
      if (introWasOffered() || !introChoice.checked) return;
      try { localStorage.setItem(INTRO_KEY, '1'); }
      catch (error) { console.warn('Could not save the intro movie preference.', error); }
      showIntro(true);
    }
    introMovie.addEventListener('keydown', (event) => event.stopPropagation());
    introMovie.onclose = () => {
      if (introIsFirst) window.Stats?.intro(introVideo.error ? 'failed' : introVideo.ended ? 'watched' : 'skipped');
      introVideo.pause();
      if (mode() === 'help') $('start').focus();
    };
    introVideo.onended = () => introMovie.close();
    introVideo.onerror = () => {
      if (introMovie.open) $('introStatus').textContent = 'The intro movie could not load. Close it to continue.';
    };
    introVideo.onplaying = () => { introTap.hidden = true; };
    introTap.onclick = () => playIntro(introAttempt);
    introChoice.onchange = () => { if (!introChoice.checked) introMovie.close(); };
    $('introClose').onclick = () => introMovie.close();
    $('watchIntro').onclick = $('replayIntro').onclick = () => showIntro(false);
    return { movie: introMovie, showFirst };
  };
})();
