import Link from "next/link";
export function SiteHeader({ active }: { active: string }) {
  return (
    <>
      <header className="site-header vz-header">
        <div className="header-inner container vz-header-inner">
          <Link
            className="brand vz-brand"
            href="/"
            aria-label="Vizha Invites home"
            aria-current={active === "/" ? "page" : undefined}
          >
            <span className="brand-emblem">
              <img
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

          <nav className="studio-nav vz-nav" aria-label="Main navigation">
            <Link
              href="/e-invitations.html"
              aria-current={
                active === "/e-invitations.html" ? "page" : undefined
              }
            >
              E-invitations{" "}
              <span className="vz-nav-count" data-catalogue-count="">
                33
              </span>
            </Link>
            <a href="#collection" data-info="printed">
              Printed cards
            </a>
            <a href="#collection" data-info="videos">
              Video invites
            </a>
            <a href="#collection" data-info="web-invites">
              Wedding websites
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
              href="/login/"
              aria-label="Log in to your account"
            >
              <svg aria-hidden="true">
                <use href="#i-user"></use>
              </svg>
              <span className="sidebar-action-label">
                Log in to your account
              </span>
            </Link>
            <a
              className="icon-button"
              href="#collection"
              data-info="cart"
              aria-label="Shopping bag"
            >
              <svg aria-hidden="true">
                <use href="#i-bag"></use>
              </svg>
              <span className="sidebar-action-label">Shopping bag</span>
            </a>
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
