import Link from "next/link";
import { requestSiteLanguage } from "@/server/site-language";
import { SiteLanguageSwitcher } from "./SiteLanguageSwitcher";

export async function MenuDialog({ active }: { active: string }) {
  const { language, t } = await requestSiteLanguage();
  // English keeps its "All e-invitations" wording; other languages reuse the
  // header's translated label.
  const local = language === "en" ? undefined : language;
  return (
    <>
      <dialog
        className="menu-dialog vz-menu"
        id="menu-dialog"
        aria-labelledby="menu-title"
      >
        <div className="drawer-top">
          <span id="menu-title">Vizha Invites</span>
          <button
            className="icon-button"
            data-close=""
            aria-label="Close navigation"
          >
            <svg aria-hidden="true">
              <use href="#i-close"></use>
            </svg>
          </button>
        </div>
        <nav aria-label="Mobile navigation">
          <Link href="/" aria-current={active === "/" ? "page" : undefined}>
            Home{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </Link>
          <Link
            href="/e-invitations/"
            aria-current={active === "/e-invitations/" ? "page" : undefined}
          >
            <span lang={local}>
              {language === "en" ? "All e-invitations" : t.nav.eInvitations}
            </span>{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </Link>
          <a href="#collection" data-info="printed">
            <span lang={local}>{t.nav.printedCards}</span>{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </a>
          <a href="#collection" data-info="videos">
            <span lang={local}>{t.nav.videoInvites}</span>{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </a>
          <a href="#collection" data-info="web-invites">
            <span lang={local}>{t.nav.weddingWebsites}</span>{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </a>
          <a href="#collection" data-info="language">
            Explore by language{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </a>
          <Link
            href="/cart/"
            data-cart-link=""
            aria-current={active === "/cart/" ? "page" : undefined}
          >
            Your cart{" "}
            <span
              className="cart-count"
              data-cart-count=""
              aria-hidden="true"
              hidden
            >
              0
            </span>
            <svg aria-hidden="true">
              <use href="#i-bag"></use>
            </svg>
          </Link>
          <Link href="/account/" prefetch={false}>
            My collection{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </Link>
          <Link href="/account/" prefetch={false}>
            Your account{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </Link>
          <Link href="/help/">
            Help &amp; questions{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </Link>
        </nav>
        <SiteLanguageSwitcher language={language} label={t.languageLabel} />
      </dialog>
    </>
  );
}
