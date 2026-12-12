import Link from "next/link";
import Image from "next/image";
import { requestSiteLanguage } from "@/server/site-language";
import { SiteLanguageSwitcher } from "./SiteLanguageSwitcher";

export async function SiteHeader({ active }: { active: string }) {
  const { language, t } = await requestSiteLanguage();
  return (
    <>
      <header className="site-header vz-header" data-site-language={language}>
        <div className="header-inner container vz-header-inner">
          <Link
            className="brand vz-brand"
            href="/"
            aria-label="Vizha Invites home"
            aria-current={active === "/" ? "page" : undefined}
          >
            <span className="brand-emblem">
              <Image
                loading="eager"
                fetchPriority="low"
                src="/assets/vizha-p7-emblem.png"
                alt=""
                width={64}
                height={64}
              />
            </span>
            <span className="vz-brand-word">
              Vizha <span>Invites</span>
            </span>
          </Link>

          <nav
            className="studio-nav vz-nav"
            aria-label="Main navigation"
            lang={language}
          >
            <Link
              href="/e-invitations/"
              aria-current={active === "/e-invitations/" ? "page" : undefined}
            >
              {t.nav.eInvitations}
            </Link>
            <a href="#collection" data-info="printed">
              {t.nav.printedCards}
            </a>
            <a href="#collection" data-info="videos">
              {t.nav.videoInvites}
            </a>
            <a href="#collection" data-info="web-invites">
              {t.nav.weddingWebsites}
            </a>
          </nav>

          <div className="header-actions vz-actions">
            <button
              className="icon-button saved-trigger"
              data-open="saved"
              aria-label="Saved invitations"
            >
              <svg aria-hidden="true">
                <use href="#i-heart"></use>
              </svg>
              <span className="sidebar-action-label">Saved invitations</span>
              <span className="saved-count" hidden={true}>
                0
              </span>
            </button>
            <Link
              className="icon-button account-action"
              href="/account/"
              prefetch={false}
              aria-label="Your account"
              aria-current={active === "/account/" ? "page" : undefined}
            >
              <svg aria-hidden="true">
                <use href="#i-user"></use>
              </svg>
              <span className="sidebar-action-label">Your account</span>
            </Link>
            <Link
              className="icon-button cart-action"
              data-cart-link=""
              href="/cart/"
              aria-current={active === "/cart/" ? "page" : undefined}
              aria-label="Shopping bag"
            >
              <svg aria-hidden="true">
                <use href="#i-bag"></use>
              </svg>
              <span className="sidebar-action-label">Shopping bag</span>
              <span
                className="cart-count"
                data-cart-count=""
                aria-hidden="true"
                hidden
              >
                0
              </span>
            </Link>
            <button
              className="vz-nav-location"
              type="button"
              data-info="language"
              data-nav-location=""
              aria-label="Your location: Tamil Nadu. Change state or language"
            >
              <svg aria-hidden="true">
                <use href="#i-pin"></use>
              </svg>
              <span data-nav-location-name="">Tamil Nadu</span>
            </button>
            <SiteLanguageSwitcher language={language} label={t.languageLabel} />
            <button
              className="icon-button menu-toggle"
              type="button"
              aria-label="Open navigation"
              aria-expanded="false"
              aria-controls="menu-dialog"
            >
              <svg aria-hidden="true">
                <use href="#i-menu"></use>
              </svg>
            </button>
          </div>
        </div>
      </header>
    </>
  );
}
