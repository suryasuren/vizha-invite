export function fitInvitationWording(card) {
  if (!card) return false;
  const wording = card.querySelector(".invitation-wording");
  if (!wording) return false;
  const sizes = [
    "--name-size",
    "--heading-size",
    "--body-size",
    "--date-size",
    "--age-size",
    "--wording-gap",
    "--main-gap",
  ];
  const original = sizes.map((key) =>
    parseFloat(card.style.getPropertyValue(key)),
  );
  const overflows = () => {
    const box = wording.getBoundingClientRect();
    return (
      [
        ...wording.querySelectorAll(
          "p,dd,dt,.invitation-names>span,.invitation-age",
        ),
      ].some((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        return (
          r.bottom > box.bottom + 2 ||
          r.left < box.left - 2 ||
          r.right > box.right + 2 ||
          (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2)
        );
      }) || wording.scrollHeight > wording.clientHeight + 2
    );
  };
  for (let scale = 0.95; overflows() && scale >= 0.6; scale -= 0.05)
    sizes.forEach((key, i) =>
      card.style.setProperty(key, `${original[i] * scale}cqw`),
    );
  return overflows();
}
