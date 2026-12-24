export function initializeLoginStory(scope) {
  const story = scope.querySelector(".login-story");
  const images = story.querySelectorAll(".login-scenery img");
  const captions = story.querySelectorAll(".login-phrases > div");
  const buttons = [...story.querySelectorAll("[data-format]")];
  const playback = story.querySelector(".login-playback");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const connection = navigator.connection;
  let paused = motion.matches || Boolean(connection?.saveData);
  let active = 0;
  let timer;

  function prepare(index) {
    const image = images[index];
    if (!image.hasAttribute("src")) image.src = image.dataset.src;
  }

  function schedule() {
    scope.clearTimeout(timer);
    playback.textContent = paused ? "Play slideshow" : "Pause slideshow";
    if (paused || document.hidden) return;
    const next = (active + 1) % buttons.length;
    prepare(next);
    timer = scope.setTimeout(() => show(next), 6000);
  }

  function show(index) {
    prepare(index);
    active = index;
    buttons.forEach((button, i) => {
      const selected = String(i === index);
      button.setAttribute("aria-pressed", selected);
      images[i].dataset.active = selected;
      captions[i].dataset.active = selected;
      captions[i].setAttribute("aria-hidden", String(i !== index));
    });
    schedule();
  }

  buttons.forEach((button, index) => {
    scope.listen(button, "click", () => show(index));
    // Keep the format name, description and catalogue accessible if its art fails.
    const hideBrokenImage = () => {
      images[index].hidden = true;
    };
    scope.listen(images[index], "error", hideBrokenImage);
    if (
      images[index].hasAttribute("src") &&
      images[index].complete &&
      !images[index].naturalWidth
    )
      hideBrokenImage();
  });
  scope.listen(playback, "click", () => {
    paused = !paused;
    schedule();
  });
  function respectPreferences() {
    if (motion.matches || connection?.saveData) {
      paused = true;
      schedule();
    }
  }
  scope.listen(motion, "change", respectPreferences);
  scope.listen(connection, "change", respectPreferences);
  scope.listen(document, "visibilitychange", schedule);
  schedule();
}
