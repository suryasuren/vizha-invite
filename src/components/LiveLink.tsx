"use client";

import { useRouter } from "next/navigation";
import type { AnchorHTMLAttributes } from "react";

/** For destinations updated by a canvas or form controller after hydration. */
export function LiveLink(props: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const router = useRouter();
  return (
    <a
      {...props}
      onClick={(event) => {
        props.onClick?.(event);
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.currentTarget.target ||
          event.currentTarget.hasAttribute("download")
        )
          return;
        const url = new URL(event.currentTarget.href);
        if (url.origin !== location.origin) return;
        event.preventDefault();
        router.push(url.pathname + url.search + url.hash);
      }}
    />
  );
}
