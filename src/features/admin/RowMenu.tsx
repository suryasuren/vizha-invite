"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export type RowMenuItem = {
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
};

// A row's secondary actions behind a "more" button, following the WAI-ARIA
// menu button pattern: arrows move between items, Escape closes and returns
// focus, Tab or a click outside closes.
export function RowMenu({
  label,
  items,
}: {
  label: string;
  items: RowMenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const id = useId(),
    root = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null),
    menu = useRef<HTMLDivElement>(null),
    firstFocus = useRef(0);
  const options = () =>
    Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ) || [],
    );
  const focusItem = (index: number) => {
    const list = options();
    list[(index + list.length) % list.length]?.focus();
  };
  const close = (restore = true) => {
    setOpen(false);
    if (restore) button.current?.focus();
  };
  // Focus the chosen item as soon as the menu is on screen.
  useLayoutEffect(() => {
    if (!open) return;
    const list = Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)',
      ) || [],
    );
    list[(firstFocus.current + list.length) % list.length]?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function openAt(index: number) {
    firstFocus.current = index;
    setOpen(true);
  }
  return (
    <div className="admin-row-menu" ref={root}>
      <button
        ref={button}
        type="button"
        className="admin-icon-action"
        aria-label={label}
        title="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close(false) : openAt(0))}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            openAt(0);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            openAt(-1);
          }
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
          <circle cx="4.5" cy="10" r="1.5" />
          <circle cx="10" cy="10" r="1.5" />
          <circle cx="15.5" cy="10" r="1.5" />
        </svg>
      </button>
      {open && (
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label={label}
          className="admin-menu"
          onKeyDown={(event) => {
            const list = options(),
              current = list.indexOf(
                document.activeElement as HTMLButtonElement,
              );
            if (event.key === "ArrowDown") focusItem(current + 1);
            else if (event.key === "ArrowUp") focusItem(current - 1);
            else if (event.key === "Home") focusItem(0);
            else if (event.key === "End") focusItem(-1);
            else if (event.key === "Escape") close();
            else if (event.key === "Tab") return setOpen(false);
            else return;
            event.preventDefault();
          }}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={item.danger ? "admin-menu-danger" : undefined}
              disabled={item.disabled}
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
