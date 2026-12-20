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
      if (root.current) root.current.style.display = "none";
      scope.dispose();
      window.location.reload();
    });
    const warmed = new Set<string>();
    const prefetched = new Set<string>();
    const warmDestination = (event: Event) => {
      const link = (event.target as Element).closest<HTMLAnchorElement>(
        "a[href]",
      );
      if (!link || link.matches("[data-preview],[data-info],[download]"))
        return;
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
      if (!destination) return;
      const target = url.pathname + url.search;
      if (
        (destination === "storefront" || destination === "information") &&
        !prefetched.has(target)
      ) {
        prefetched.add(target);
        router.prefetch(target);
      }
      if (warmed.has(destination)) return;
      warmed.add(destination);
      if (!prefetched.has(target)) router.prefetch(target);
      void features[destination]().catch(() => warmed.delete(destination));
    };
    scope.listen(document, "pointerover", warmDestination, { passive: true });
    scope.listen(document, "focusin", warmDestination);
    scope.listen(document, "touchstart", warmDestination, { passive: true });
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
    // A server-rendered preview link points to Studio as a no-JS fallback.
    // Once hydrated, keep the latest local action while its controller loads.
    let earlyAction: HTMLElement | null = null;
    let startStorefront: () => void;
    const intent = new Promise<void>((resolve) => {
      startStorefront = resolve;
    });
    const capture = (event: MouseEvent) => {
      earlyAction = null;
      if (
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const action = (event.target as Element).closest<HTMLElement>(
        "[data-preview],[data-open],[data-filter],[data-home-occasion],.menu-toggle,.vz-site-language",
      );
      if (!action) return;
      event.preventDefault();
      event.stopPropagation();
      earlyAction = action;
      startStorefront();
    };
    const cancelAction = (event: KeyboardEvent) => {
      if (event.key === "Escape") earlyAction = null;
    };
    const surface = root.current;
    const stopCapture = () => {
      surface.removeEventListener("click", capture, true);
      window.removeEventListener("keydown", cancelAction);
    };
    if (feature === "storefront") {
      surface.addEventListener("click", capture, true);
      window.addEventListener("keydown", cancelAction);
      scope.onDispose(stopCapture);
    }
    initializePage({
      scope,
      load: initializer
        ? () => Promise.resolve({ initialize: initializer })
        : () =>
            (feature === "storefront"
              ? Promise.race([afterInitialPaint(), intent])
              : afterInitialPaint()
            ).then(features[feature]),
      styles: Promise.all(pendingStyles),
      onReady: () => {
        if (root.current) root.current.dataset.ready = "true";
        setFailed(false);
        stopCapture();
        if (earlyAction && surface.contains(earlyAction)) {
          if (earlyAction.matches(".vz-site-language"))
            earlyAction.querySelector("button")?.click();
          else earlyAction.click();
        }
        earlyAction = null;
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
    identity.delete("language");
    if (!identity.has("design")) identity.set("design", "1101");
  }
  return <Surface key={pathname + "?" + identity.toString()} {...props} />;
}

export function PageSurface(props: Props) {
  const styles = bundledStyles(props.styles);
  use(pendingRouteStyles(styles));
  const surface = <RoutedSurface {...props} styles={styles} />;
  return (
    <>
      {/* Next.js scrolls to the top after a navigation only when the new page
          has a top-level element with a layout box. Everything else here is a
          <link> or a display:contents wrapper, so without this marker the old
          scroll position is kept (and clamped to the bottom on shorter pages). */}
      <div aria-hidden="true" style={{ display: "block", height: 0 }} />
      {styles.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      {/* Both storefront pages render per request. Let the router resolve the
          query once instead of streaming a second copy of the entire shop. */}
      {props.feature === "storefront" ? (
        surface
      ) : (
        <Suspense
          fallback={<div style={{ display: "contents" }}>{props.children}</div>}
        >
          {surface}
        </Suspense>
      )}
    </>
  );
}
