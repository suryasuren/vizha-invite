/* Hero showcase: one tradition in the spotlight, the rest fanned behind. Rotates on a timer; pauses on hover/focus and off-screen. */
(function () {
  const show = document.querySelector('[data-show]');
  if (!show) return;
  const cards = [...show.querySelectorAll('[data-slide]')];
  const dots = [...show.querySelectorAll('[data-go]')];
  const caption = {trad: show.querySelector('[data-cap-trad]'), name: show.querySelector('[data-cap-name]'), price: show.querySelector('[data-cap-price]')};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let active = 0, timer = 0, motionTimer = 0, queued = null;
  let hovered = false, focused = false, visible = true, ready = false, moving = false;

  function finishMotion() {
    clearTimeout(motionTimer);
    moving = false;
    show.removeAttribute('data-moving');
    const next = queued;
    queued = null;
    if (next !== null && next !== active) go(next);
    schedule();
  }

  function go(index, initial = false) {
    const next = (index + cards.length) % cards.length;
    if (moving) { queued = next; return; }
    if (!initial && next === active) return;
    clearTimeout(timer);
    if (!initial && ready && !reduced.matches) {
      moving = true;
      show.setAttribute('data-moving', '');
      motionTimer = setTimeout(finishMotion, 950);
    }
    active = next;
    cards.forEach((card, i) => {
      const pos = (i - active + cards.length) % cards.length;
      card.dataset.pos = String(pos);
      // Only the spotlight card opens a preview; the others bring themselves forward.
      if (pos === 0) { card.dataset.preview = card.dataset.id; card.setAttribute('aria-label', `Preview ${card.dataset.trad}: ${card.dataset.name}`); }
      else { delete card.dataset.preview; card.setAttribute('aria-label', `Show ${card.dataset.trad}: ${card.dataset.name}`); }
    });
    dots.forEach((dot, i) => dot.toggleAttribute('aria-current', i === active));
    const card = cards[active];
    caption.trad.textContent = card.dataset.trad;
    caption.name.textContent = card.dataset.name;
    caption.price.textContent = card.dataset.price;
  }
  function schedule() {
    clearTimeout(timer);
    if (!ready || moving || reduced.matches || hovered || focused || !visible || document.hidden) return;
    timer = setTimeout(() => { go(active + 1); schedule(); }, 3200);
  }

  cards.forEach((card, i) => card.addEventListener('click', event => {
    if (moving || i !== active) {
      // Selecting a side card must not also open the delegated preview dialog.
      event.stopPropagation();
      go(i);
      schedule();
    }
  }));
  dots.forEach((dot, i) => dot.addEventListener('click', () => { go(i); schedule(); }));
  show.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') hovered = true; schedule(); });
  show.addEventListener('pointerleave', () => { hovered = false; schedule(); });
  show.addEventListener('focusin', () => { focused = true; schedule(); });
  show.addEventListener('focusout', event => { focused = show.contains(event.relatedTarget); schedule(); });
  document.addEventListener('visibilitychange', schedule);
  reduced.addEventListener('change', () => { if (reduced.matches) finishMotion(); schedule(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule(); }).observe(show);
  go(0, true);
  // Decode artwork before the first rotation so a card never enters as a blank frame.
  Promise.allSettled(cards.map(card => card.querySelector('img').decode())).then(() => {
    requestAnimationFrame(() => {
      ready = true;
      show.setAttribute('data-ready', '');
      schedule();
    });
  });
})();
