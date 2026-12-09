"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  Suspense,
  use,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BrowserScope } from "@/lib/browser-scope";
import { notify, dismissNotification } from "@/lib/notifications";
import { initializePage } from "@/lib/page-initialization";
import { bundledStyles } from "@/lib/bundled-styles";
import { pendingRouteStyles } from "@/lib/route-styles";
import { observeDeferredImages } from "@/lib/deferred-images";
import { observeSessionChanges } from "@/lib/browser/session-sync";
import { afterInitialPaint } from "@/lib/after-initial-paint";
import { comingSoonMessage } from "@/lib/coming-soon";

const features = {
  storefront: () => import("@/features/storefront/initialize"),
  information: () => import("@/features/information/initialize"),
  login: () => import("@/features/login/initialize"),
  account: () => import("@/features/account/initialize"),
  cart: () => import("@/features/cart/initialize"),
  studio: () => import("@/features/studio/initialize"),
};

type Props = {
  feature: keyof typeof features;
  styles: string[];
  children: ReactNode;
  initializer?: (scope: BrowserScope) => unknown;
};

function Surface({ feature, styles, children, initializer }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    if (!root.current) return;
    delete root.current.dataset.ready;
    delete root.current.dataset.initializationError;
    document.documentElement.classList.add("js");
    const scope = new BrowserScope(root.current, (href, replace) => {
      if (!scope.canNavigate()) return;
      window.dispatchEvent(new Event("vizha:route-pending"));
      if (replace) router.replace(href);
      else router.push(href);
    });
    if (feature === "storefront" || feature === "account") {
      scope.onDispose(observeDeferredImages(root.current));
    }
    observeSessionChanges(scope, () => {
      if (scope.disposed) return;
      // Remove old private UI immediately and release pending writes/leave guards.
      // A new document also discards the router cache and all in-memory drafts.
      if (root.current) root.current.style.display = "none";
      scope.dispose();
      window.location.reload();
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
          : section === "studio" ||
              section === "login" ||
              section === "account" ||
              section === "cart"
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
      router.prefetch(url.pathname + url.search);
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
        link.hasAttribute("data-native-navigation") ||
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
    // Sections that are not available yet announce themselves with a toast.
    const announceComingSoon = (event: Event) => {
      const link = (event.target as Element).closest<HTMLElement>(
        "[data-info]",
      );
      const message = comingSoonMessage(link?.dataset.info);
      if (!link || !message) return;
      event.preventDefault();
      const menu = link.closest<HTMLDialogElement>("dialog.menu-dialog");
      if (menu?.open) menu.close();
      notify(message, "info", "coming-soon");
    };
    scope.listen(document, "click", announceComingSoon);
    window.addEventListener("click", guardNavigation, true);
    window.addEventListener("click", navigate);
    scope.onDispose(() => {
      window.removeEventListener("click", navigate);
      window.removeEventListener("click", guardNavigation, true);
    });
    // Manually scoped route styles may still be loading after client navigation.
    // Do not open a dialog or measure invitation text against the outgoing CSS.
    const pendingStyles = styles.flatMap((href) => {
      const link = [
        ...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
      ].find((element) => element.href === new URL(href, location.origin).href);
      if (!link || link.sheet) return [];
      return [
        new Promise<void>((resolve, reject) => {
          scope.listen(link, "load", () => resolve(), { once: true });
          scope.listen(
            link,
            "error",
            () => reject(new Error("Page styles could not load")),
            { once: true },
          );
        }),
      ];
    });
    initializePage({
      scope,
      // Server-rendered content is already visible; page controllers start
      // once the initial paint is done instead of competing with it.
      load: initializer
        ? () => Promise.resolve({ initialize: initializer })
        : () => afterInitialPaint().then(features[feature]),
      styles: Promise.all(pendingStyles),
      onReady: () => {
        if (root.current) root.current.dataset.ready = "true";
        setFailed(false);
      },
      onError: (error) => {
        if (root.current) {
          root.current.dataset.initializationError = "true";
          root.current
            .querySelectorAll('[aria-busy="true"]')
            .forEach((element) => element.setAttribute("aria-busy", "false"));
        }
        console.error("Page initialization failed", error);
        setFailed(true);
        notify("This page couldn’t finish loading. Please try again.");
      },
    });
    return () => {
      document
        .querySelectorAll("link[data-initial-route-style]")
        .forEach((link) => link.remove());
      scope.dispose();
      dismissNotification();
      document.body.classList.remove("dialog-open");
      delete document.body.dataset.mobilePanel;
    };
  }, [feature, router, styles, initializer]);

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
  const identity = new URLSearchParams(query.toString());
  if (props.feature === "studio") {
    // The mounted studio already changes and saves language before replacing
    // the URL. Remounting here would discard its in-memory language/history state.
    identity.delete("language");
    if (!identity.has("design")) identity.set("design", "1101");
  }
  return <Surface key={pathname + "?" + identity.toString()} {...props} />;
}

export function PageSurface(props: Props) {
  const styles = bundledStyles(props.styles);
  use(pendingRouteStyles(styles));
  return (
    <>
      {styles.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      <Suspense
        fallback={<div style={{ display: "contents" }}>{props.children}</div>}
      >
        <RoutedSurface {...props} styles={styles} />
      </Suspense>
    </>
  );
}
