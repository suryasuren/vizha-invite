"use client";
import Link from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * A link to a dynamic page that fetches the whole page as soon as the visitor
 * shows intent (pointer over it, finger down, keyboard focus), so the click
 * opens it without waiting. Prefetching every such link in view instead would
 * download each page on every visit.
 */
export function IntentLink({
  onPointerEnter,
  onTouchStart,
  onFocus,
  ...props
}: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [intent, setIntent] = useState(false);
  return (
    <Link
      {...props}
      prefetch={intent ? true : false}
      onPointerEnter={(event) => {
        setIntent(true);
        onPointerEnter?.(event);
      }}
      onTouchStart={(event) => {
        setIntent(true);
        onTouchStart?.(event);
      }}
      onFocus={(event) => {
        setIntent(true);
        onFocus?.(event);
      }}
    />
  );
}
