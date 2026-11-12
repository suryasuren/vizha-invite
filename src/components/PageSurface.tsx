"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  Suspense,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BrowserScope } from "@/lib/browser-scope";

const features = {
  storefront: () => import("@/features/storefront/initialize"),
  information: () => import("@/features/information/initialize"),
  login: () => import("@/features/login/initialize"),
  account: () => import("@/features/account/initialize"),
  studio: () => import("@/features/studio/initialize"),
};

type Props = {
  feature: keyof typeof features;
  styles: string[];
  children: ReactNode;
};

function Surface({ feature, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    if (!root.current) return;
    document.documentElement.classList.add("js");
    const scope = new BrowserScope(root.current, (href, replace) => {
      if (!scope.canNavigate()) return;
      if (replace) router.replace(href);
      else router.push(href);
    });
    const warmed = new Set<string>();
    const warmDestination = (event: Event) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>(
        "a[href]",
      );
      if (!link || link.dataset.info || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.pathname === location.pathname)
        return;
      const section = url.pathname.split("/")[1];
      const destination =
        section === "" || section === "e-invitations"
          ? "storefront"
          : section === "studio" || section === "login" || section === "account"
            ? section
            : [
                  "help",
                  "about",
                  "privacy",
                  "shipping",
                  "refunds",
                  "terms",
                ].includes(section)
              ? "information"
              : null;
      if (!destination || warmed.has(destination)) return;
      warmed.add(destination);
      // A failed speculative load is retried by the normal route initializer.
      void features[destination]().catch(() => warmed.delete(destination));
    };
    scope.listen(document, "pointerover", warmDestination, { passive: true });
    scope.listen(document, "focusin", warmDestination);
    // Generated editor links also use the Next router; modified clicks retain browser behavior.
    const navigate = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element).closest<HTMLAnchorElement>(
        "a[href]",
      );
      if (
        !link ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self") ||
        link.dataset.info
      )
        return;
      const url = new URL(link.href, location.href);
      if (
        url.origin !== location.origin ||
        link.getAttribute("href")?.startsWith("#")
      )
        return;
      event.preventDefault();
      router.push(url.pathname + url.search + url.hash);
    };
    const guardNavigation = (event: MouseEvent) => {
      if (
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element).closest<HTMLAnchorElement>(
        "a[href]",
      );
      if (
        !link ||
        link.target ||
        link.hasAttribute("download") ||
        link.dataset.info ||
        link.getAttribute("href")?.startsWith("#")
      )
        return;
      if (
        new URL(link.href).origin === location.origin &&
        !scope.canNavigate()
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("click", guardNavigation, true);
    window.addEventListener("click", navigate);
    void features[feature]()
      .then((module) => {
        if (!scope.disposed)
          return Promise.resolve(module.initialize(scope)).then(() => {
            if (!scope.disposed && root.current)
              root.current.dataset.ready = "true";
          });
      })
      .catch((error) => {
        if (!scope.disposed) {
          console.error("Page initialization failed", error);
          setFailed(true);
        }
      });
    return () => {
      scope.dispose();
      window.removeEventListener("click", navigate);
      window.removeEventListener("click", guardNavigation, true);
      document.body.classList.remove("dialog-open");
      delete document.body.dataset.mobilePanel;
    };
  }, [feature, router]);

  return (
    <div ref={root} style={{ display: "contents" }}>
      {children}
      {failed && (
        <p role="alert">
          This page couldn’t finish loading.{" "}
          <button onClick={() => location.reload()}>Try again</button>
        </p>
      )}
    </div>
  );
}

function RoutedSurface(props: Props) {
  const pathname = usePathname();
  const query = useSearchParams();
  return <Surface key={pathname + "?" + query.toString()} {...props} />;
}

export function PageSurface(props: Props) {
  return (
    <>
      {props.styles.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      <Suspense
        fallback={<div style={{ display: "contents" }}>{props.children}</div>}
      >
        <RoutedSurface {...props} />
      </Suspense>
    </>
  );
}
