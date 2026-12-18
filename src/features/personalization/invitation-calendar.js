import { MONTHS } from "./template-dates.js";

// Date inputs store a civil date at UTC midnight. Only "today" uses local time.
const day = 86400000;
function localToday() {
  const now = new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

export function moveMonth(stamp, amount) {
  const date = new Date(stamp);
  const month = date.getUTCMonth() + amount;
  const year = date.getUTCFullYear();
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(last, date.getUTCDate()));
}

const arrow =
  '<svg aria-hidden="true" viewBox="0 0 20 20"><path d="m8 5 5 5-5 5"/></svg>';

export function initializeInvitationCalendar(scope, owner) {
  let picker, input, cursor, today, months;
  const find = (selector) => picker.querySelector(selector);

  function position() {
    if (!picker?.open) return;
    const box = input.closest(".editor-date").getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = picker;
    const below = box.bottom + 8;
    const above = box.top - height - 8;
    const fitsBelow = below + height <= innerHeight - 8;
    const center = innerWidth <= 700 || (!fitsBelow && above < 8);
    picker.style.left = `${center ? (innerWidth - width) / 2 : Math.max(8, Math.min(box.left, innerWidth - width - 8))}px`;
    picker.style.top = `${center ? (innerHeight - height) / 2 : fitsBelow ? below : above}px`;
  }

  function render(focus = "[tabindex='0']") {
    const date = new Date(cursor);
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    const selected = input.valueAsNumber;
    const label = months ? String(year) : `${MONTHS.en[month]} ${year}`;
    const title = find("[data-period]");
    title.querySelector("span").textContent = label;
    title.setAttribute("aria-expanded", String(months));
    for (const button of picker.querySelectorAll("[data-turn]")) {
      const direction = Number(button.dataset.turn);
      button.setAttribute(
        "aria-label",
        `${direction < 0 ? "Previous" : "Next"} ${months ? "year" : "month"}`,
      );
      button.disabled = !inRange(
        moveMonth(cursor, direction * (months ? 12 : 1)),
      );
    }
    const grid = find(".calendar-options");
    grid.classList.toggle("calendar-months", months);
    grid.setAttribute("aria-label", label);
    if (months) {
      const chosen = new Date(selected);
      grid.innerHTML = MONTHS.en
        .map((name, i) => {
          const stamp = moveMonth(cursor, i - month);
          return `<button type="button" data-stamp="${stamp}" aria-label="${name} ${year}" aria-pressed="${chosen.getUTCFullYear() === year && chosen.getUTCMonth() === i}" tabindex="${i === month ? 0 : -1}">${name.slice(0, 3)}</button>`;
        })
        .join("");
    } else {
      const first = Date.UTC(year, month, 1);
      const start = first - new Date(first).getUTCDay() * day;
      const weekdays = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
      grid.innerHTML =
        weekdays
          .map((name) => `<span aria-hidden="true">${name}</span>`)
          .join("") +
        Array.from({ length: 42 }, (_, i) => {
          const stamp = start + i * day;
          const d = new Date(stamp);
          const name = `${d.getUTCDate()} ${MONTHS.en[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
          return `<button type="button" data-stamp="${stamp}" aria-label="${name}" aria-pressed="${stamp === selected}" tabindex="${stamp === cursor ? 0 : -1}" ${stamp === today ? 'aria-current="date"' : ""} ${d.getUTCMonth() !== month ? "data-adjacent" : ""} ${inRange(stamp) ? "" : "disabled"}>${d.getUTCDate()}</button>`;
        }).join("");
    }
    if (picker.open) (find(focus) || title).focus();
  }

  function inRange(stamp) {
    const year = new Date(stamp).getUTCFullYear();
    return year >= 1000 && year <= 9999;
  }

  function select(stamp) {
    picker.close();
    input.valueAsNumber = stamp;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function click(event) {
    const button = event.target.closest("button");
    if (event.target === picker || button?.hasAttribute("data-cancel"))
      return picker.close();
    if (!button) return;
    if (button.hasAttribute("data-today")) return select(today);
    if (button.hasAttribute("data-turn")) {
      cursor = moveMonth(
        cursor,
        Number(button.dataset.turn) * (months ? 12 : 1),
      );
      render(`[data-turn="${button.dataset.turn}"]:enabled`);
    } else if (button.hasAttribute("data-period")) {
      months = !months;
      render();
    } else if (button.hasAttribute("data-stamp")) {
      cursor = Number(button.dataset.stamp);
      if (!months) return select(cursor);
      months = false;
      render();
    }
  }

  function keydown(event) {
    if (event.key === "Tab") {
      const first = find("[data-period]");
      const last = find("[data-cancel]");
      if (event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
      return;
    }
    if (!event.target.hasAttribute("data-stamp")) return;
    const columns = months ? 3 : 7;
    const index = months
      ? new Date(cursor).getUTCMonth()
      : new Date(cursor).getUTCDay();
    const steps = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -columns,
      ArrowDown: columns,
      Home: -index % columns,
      End: columns - 1 - (index % columns),
    };
    let next;
    if (event.key === "PageUp" || event.key === "PageDown")
      next = moveMonth(
        cursor,
        (event.key === "PageUp" ? -1 : 1) * (months || event.shiftKey ? 12 : 1),
      );
    else if (Object.hasOwn(steps, event.key))
      next = months
        ? moveMonth(cursor, steps[event.key])
        : cursor + steps[event.key] * day;
    else return;
    event.preventDefault();
    if (inRange(next)) {
      cursor = next;
      render();
    }
  }

  function createPicker() {
    picker = document.createElement("dialog");
    picker.className = "invitation-calendar";
    picker.innerHTML = `<div class="calendar-sheet">
      <div class="calendar-heading">
        <button type="button" data-period><span aria-live="polite"></span>${arrow}</button>
        <button type="button" data-turn="-1">${arrow}</button>
        <button type="button" data-turn="1">${arrow}</button>
      </div>
      <div class="calendar-options" role="group"></div>
      <div class="calendar-footer">
        <button type="button" data-today>Today</button>
        <button type="button" data-cancel>Cancel</button>
      </div>
    </div>`;
    scope.appendBody(picker);
    scope.listen(picker, "click", click);
    scope.listen(picker, "keydown", keydown);
    scope.listen(picker, "close", () => {
      if (!picker.open) input = null;
    });
    scope.listen(window, "resize", position);
    scope.listen(owner, "close", () => picker.close());
  }

  function open(event) {
    const field = event.target.closest(".editor-date");
    if (!field) return;
    event.preventDefault();
    if (!picker) createPicker();
    input = field.querySelector("input");
    const trigger = field.querySelector("button");
    if (event.target !== input) trigger.focus({ preventScroll: true });
    today = localToday();
    cursor = inRange(input.valueAsNumber) ? input.valueAsNumber : today;
    months = false;
    picker.setAttribute("aria-label", trigger.getAttribute("aria-label"));
    render();
    picker.scrollTop = 0;
    picker.showModal();
    position();
    find('[tabindex="0"]').focus({ preventScroll: true });
  }
  scope.listen(owner, "click", open);
  scope.listen(owner, "keydown", (event) => {
    if (
      event.target.matches("input[data-date-group]") &&
      (["Enter", " ", "F4"].includes(event.key) ||
        (event.altKey && event.key === "ArrowDown"))
    )
      open(event);
  });
}
