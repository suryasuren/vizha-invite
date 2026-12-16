const order = ["Details", "Wording", "Monogram", "Links"];

export function planSteps(names) {
  const steps = order.filter((name) => names.includes(name));
  return steps.length ? steps : ["Details"];
}

export function editorSteps(dialog, invitationDialog, save) {
  const form = dialog.querySelector("#personalize-form");
  const nav = dialog.querySelector(".quick-steps");
  const sections = [...form.children];
  const names = planSteps(sections.map((el) => el.dataset.step));
  const saved = new Set();
  const next = dialog.querySelector("[data-quick-next]");
  const cart = dialog.querySelector("[data-quick-add]");
  const back = dialog.querySelector("[data-quick-back]");
  let index = 0;
  nav.hidden = names.length < 2;
  nav.innerHTML = names
    .map(
      (name, i) =>
        `<button type="button" data-step-index="${i}" aria-controls="personalize-form"><span>${i + 1}</span>${name}</button>`,
    )
    .join("");

  function show(i, target, focus = false) {
    index = i;
    for (const el of sections) el.hidden = el.dataset.step !== names[i];
    for (const [j, button] of [...nav.children].entries()) {
      if (i === j) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
      button.firstElementChild.textContent =
        j !== i && saved.has(j) ? "✓" : String(j + 1);
      button.setAttribute(
        "aria-label",
        `Step ${j + 1} of ${names.length}, ${names[j]}`,
      );
    }
    const final =
      i === names.length - 1 && names.slice(0, i).every((_, j) => saved.has(j));
    next.hidden = final;
    next.disabled = final;
    cart.hidden = !final;
    back.title = i ? `Back to ${names[i - 1]}` : "Back to design details";
    back.setAttribute("aria-label", back.title);
    form.scrollTop = 0;
    const first = target || sections.find((el) => !el.hidden);
    if (first) {
      preview(first);
      if (target && target !== sections.find((el) => !el.hidden))
        form.scrollTop =
          target.getBoundingClientRect().top -
          form.getBoundingClientRect().top -
          8;
    }
    if (focus) nav.children[i]?.focus({ preventScroll: true });
  }
  function preview(section) {
    const page = Number(section?.dataset.editorPage);
    if (Number.isInteger(page) && invitationDialog.pageIndex !== page)
      invitationDialog.selectPage(page);
  }
  function go(i, target, focus) {
    if (i !== index) {
      save();
      saved.add(index);
    }
    show(i, target, focus);
  }
  // Keep the current artwork page when it has fields in the first step.
  show(
    0,
    sections.find(
      (el) =>
        el.dataset.step === names[0] &&
        Number(el.dataset.editorPage) === invitationDialog.pageIndex,
    ),
  );
  return {
    preview,
    get index() {
      return index;
    },
    get final() {
      return next.hidden;
    },
    navigate(i) {
      go(i, null, true);
    },
    advance() {
      const firstMissing = names.findIndex(
        (_, j) => j !== index && !saved.has(j),
      );
      go(index + 1 < names.length ? index + 1 : firstMissing, null, true);
    },
    reveal(section) {
      if (section?.hidden) go(names.indexOf(section.dataset.step), section);
    },
    page(page) {
      const matches = sections.filter(
        (el) => Number(el.dataset.editorPage) === page,
      );
      const target = matches.find((el) => !el.hidden) || matches[0];
      if (target) go(names.indexOf(target.dataset.step), target);
    },
  };
}
