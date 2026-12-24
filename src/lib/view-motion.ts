const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

export class ViewMotion {
  private preference = window.matchMedia(reducedMotionQuery);
  private active = new Map<
    string,
    { element: HTMLElement; animation: Animation }
  >();
  private disposed = false;
  private get reducedMotion() {
    return window.matchMedia(reducedMotionQuery).matches;
  }
  private onPreferenceChange = () => {
    if (this.reducedMotion) this.cancel();
  };

  constructor() {
    this.preference.addEventListener("change", this.onPreferenceChange);
  }

  enter(element: HTMLElement | null, group = "content") {
    const previous = this.active.get(group);
    const opacity =
      previous?.element === element && element
        ? Number(getComputedStyle(element).opacity)
        : group === "catalogue"
          ? 0.5
          : 0.72;
    previous?.animation.cancel();
    if (
      this.disposed ||
      this.reducedMotion ||
      !element?.isConnected ||
      !element.animate
    )
      return;

    const frames =
      group === "invitation-panel"
        ? [
            { opacity, transform: "translateX(8px)" },
            { opacity: 1, transform: "translateX(0)" },
          ]
        : [{ opacity }, { opacity: 1 }];
    const animation = element.animate(frames, {
      duration: group === "route" ? 220 : 180,
      easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
    });
    animation.id = "vizha-view";
    this.active.set(group, { element, animation });
    animation.onfinish = animation.oncancel = () => {
      if (this.active.get(group)?.animation === animation)
        this.active.delete(group);
    };
  }

  move(
    element: HTMLElement,
    from: string,
    group: string,
    timing = { duration: 200, easing: "ease-out" },
  ) {
    this.cancel(group);
    if (
      this.disposed ||
      this.reducedMotion ||
      !element.isConnected ||
      !element.animate
    )
      return;
    const animation = element.animate(
      [{ transform: from }, { transform: "none" }],
      timing,
    );
    animation.id = "vizha-tab-indicator";
    this.active.set(group, { element, animation });
    animation.onfinish = animation.oncancel = () => {
      if (this.active.get(group)?.animation === animation)
        this.active.delete(group);
    };
  }

  cancel(group?: string) {
    if (group) {
      this.active.get(group)?.animation.cancel();
      this.active.delete(group);
      return;
    }
    for (const { animation } of this.active.values()) animation.cancel();
    this.active.clear();
  }

  dispose() {
    this.disposed = true;
    this.cancel();
    this.preference.removeEventListener("change", this.onPreferenceChange);
  }
}
