// On a published copy, keeps the game for playing with no signal (sw.js). It
// waits for the page to load, so as not to slow the first visit.
window.addEventListener('load', () => {
  navigator.serviceWorker?.register('sw.js').catch(() => { /* it plays without */ });
});
