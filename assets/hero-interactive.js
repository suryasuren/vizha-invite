/* Isolated hero preview state. No editor drafts, accounts or checkout state are touched. */
(() => {
  const root = document.querySelector('[data-hero-studio]');
  if (!root) return;
  const video = root.querySelector('[data-hero-video]');
  const screen = root.querySelector('[data-web-screen]');
  const feedback = root.querySelector('[data-hero-feedback]');
  const reset = root.querySelector('[data-hero-reset]');
  const play = root.querySelector('[data-video-toggle]');
  const retry = root.querySelector('[data-video-retry]');
  const tour = root.querySelector('[data-web-toggle]');
  const envelopeToggle = root.querySelector('[data-envelope-toggle]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const kinds = new Set(['digital', 'phone', 'envelope', 'laptop']);
  let active = 'none', epoch = 0, origin = null, frame = 0, previousTime = 0;
  let touring = false, visible = true, open = false;
  function inViewport() {
    const bounds = root.getBoundingClientRect();
    return bounds.bottom > 0 && bounds.top < innerHeight && bounds.right > 0 && bounds.left < innerWidth;
  }

  function say(message) { feedback.textContent = message; }
  function setTourLabel() {
    tour.textContent = motion.matches ? 'Explore website' : touring ? 'Pause tour' : 'Play tour';
    tour.setAttribute('aria-pressed', String(touring));
  }
  function stopTour() {
    cancelAnimationFrame(frame); frame = 0; previousTime = 0; touring = false;
    setTourLabel();
  }
  function step(time) {
    if (!touring || active !== 'laptop' || document.hidden || !visible) { stopTour(); return; }
    if (previousTime) screen.scrollTop += Math.min(time - previousTime, 60) * .035;
    previousTime = time;
    if (screen.scrollTop >= screen.scrollHeight - screen.clientHeight - 1) {
      stopTour(); say('End of the sample website. Scroll back or choose Back to top.'); return;
    }
    frame = requestAnimationFrame(step);
  }
  function startTour() {
    stopTour();
    visible = inViewport();
    if (active !== 'laptop') return;
    if (motion.matches) { screen.focus({preventScroll:true}); say('Scroll inside the laptop to explore the sample website.'); return; }
    if (!visible || document.hidden) return;
    if (screen.scrollTop >= screen.scrollHeight - screen.clientHeight - 1) screen.scrollTop = 0;
    touring = true; setTourLabel(); frame = requestAnimationFrame(step);
  }
  function stopVideo(rewind = false) {
    video.pause();
    root.querySelector('.hs-phone').classList.remove('is-playing');
    if (rewind && video.currentTime > 0) { try { video.currentTime = 0; } catch { /* Metadata may not be available yet. */ } }
  }
  function updateVideo() {
    play.textContent = video.ended ? 'Replay video' : video.paused ? 'Play video' : 'Pause video';
    root.querySelector('.hs-phone').classList.toggle('is-playing', !video.paused && !video.ended);
    const clock = seconds => `0:${String(Math.floor(seconds || 0)).padStart(2, '0')}`;
    root.querySelector('[data-video-time]').textContent = `${clock(video.currentTime)} / ${clock(Number.isFinite(video.duration) ? video.duration : 8)}`;
  }
  async function startVideo() {
    // Read current geometry on a direct action; observer delivery may lag a resize/dialog close.
    visible = inViewport();
    if (active !== 'phone' || !visible || document.hidden) return;
    const ticket = epoch;
    retry.hidden = true;
    if (video.ended) video.currentTime = 0;
    say('Video invitation sample · silent preview · coming soon');
    try {
      await video.play();
      // An earlier play promise must not pause a newer phone selection.
      if (epoch !== ticket) return;
      if (active !== 'phone' || document.hidden || !visible) stopVideo();
    } catch (error) {
      if (active !== 'phone' || epoch !== ticket) return;
      if (error.name === 'AbortError') return;
      retry.hidden = false;
      say(error.name === 'NotAllowedError' ? 'Playback was blocked. Choose Play video to try again.' : 'The video could not load. Please retry.');
    }
    updateVideo();
  }
  function setEnvelope(value) {
    open = value;
    root.querySelector('.hs-envelope').classList.toggle('is-open', value);
    envelopeToggle.textContent = value ? 'Close envelope' : 'Open envelope';
    envelopeToggle.setAttribute('aria-expanded', String(value));
  }
  function select(kind, trigger) {
    if (!kinds.has(kind)) return;
    if (active === kind) {
      if (kind === 'envelope') setEnvelope(!open);
      if (kind === 'phone' && video.paused) startVideo();
      return;
    }
    epoch++; origin = trigger; stopTour(); stopVideo(true); setEnvelope(false);
    active = kind; root.dataset.active = kind;
    root.querySelectorAll('[data-object]').forEach(object => object.classList.toggle('is-selected', object.dataset.object === kind));
    root.querySelectorAll('[data-select]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.select === kind)));
    root.querySelectorAll('[data-controls]').forEach(panel => { panel.hidden = panel.dataset.controls !== kind; });
    root.querySelector('[data-hero-hint]').hidden = true; reset.hidden = false;
    screen.inert = kind !== 'laptop'; screen.tabIndex = kind === 'laptop' ? 0 : -1;
    if (kind === 'digital') say('Digital invitation · ready to personalise');
    if (kind === 'envelope') { setEnvelope(true); say('Open-envelope preview · printed cards coming soon'); }
    if (kind === 'phone') startVideo();
    if (kind === 'laptop') { screen.scrollTop = 0; say('Sample wedding website · scroll inside the screen · coming soon'); startTour(); }
    const focus = kind === 'laptop' ? screen : root.querySelector(`[data-controls="${kind}"] button`);
    focus?.focus({preventScroll:true});
  }
  function restore() {
    if (active === 'none') return;
    epoch++; stopTour(); stopVideo(true); setEnvelope(false);
    active = 'none'; root.dataset.active = 'none';
    root.querySelectorAll('[data-object]').forEach(object => object.classList.remove('is-selected'));
    root.querySelectorAll('[data-select]').forEach(button => button.setAttribute('aria-pressed', 'false'));
    root.querySelectorAll('[data-controls]').forEach(panel => { panel.hidden = true; });
    screen.inert = true; screen.tabIndex = -1; screen.scrollTop = 0;
    reset.hidden = true; root.querySelector('[data-hero-hint]').hidden = false;
    retry.hidden = true; say(''); origin?.focus({preventScroll:true});
  }
  root.addEventListener('click', event => {
    const trigger = event.target.closest('[data-select]');
    if (trigger && root.contains(trigger)) select(trigger.dataset.select, trigger);
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active !== 'none') { event.preventDefault(); event.stopPropagation(); restore(); }
  });
  reset.addEventListener('click', restore);
  play.addEventListener('click', () => { if (video.paused || video.ended) startVideo(); else stopVideo(); });
  retry.addEventListener('click', () => { video.load(); startVideo(); });
  envelopeToggle.addEventListener('click', () => setEnvelope(!open));
  tour.addEventListener('click', () => { if (touring) stopTour(); else startTour(); });
  root.querySelector('[data-web-restart]').addEventListener('click', () => { stopTour(); screen.scrollTop = 0; });
  ['wheel', 'pointerdown', 'touchstart'].forEach(type => screen.addEventListener(type, stopTour, {passive:true}));
  screen.addEventListener('keydown', event => { if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(event.key)) stopTour(); });
  ['pause', 'ended', 'timeupdate', 'loadedmetadata'].forEach(type => video.addEventListener(type, updateVideo));
  video.addEventListener('play', () => { if (active !== 'phone' || document.hidden || !visible) stopVideo(); else updateVideo(); });
  video.addEventListener('error', () => {
    if (active !== 'phone') return;
    stopVideo(); retry.hidden = false; say('The video could not load. Please retry.');
  });
  function suspend() { epoch++; stopTour(); stopVideo(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
  window.addEventListener('pagehide', suspend);
  motion.addEventListener('change', () => { stopTour(); });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(() => {
      visible = inViewport();
      if (!visible) suspend();
    }, {threshold:0});
    observer.observe(root);
  }
  setTourLabel(); updateVideo();
})();
