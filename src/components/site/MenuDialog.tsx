import Link from "next/link";
export function MenuDialog({ active }: { active: string }) {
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
            All e-invitations{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </Link>
          <a href="#collection" data-info="printed">
            Printed cards{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </a>
          <a href="#collection" data-info="videos">
            Video invites{" "}
            <svg aria-hidden="true">
              <use href="#i-arrow"></use>
            </svg>
          </a>
          <a href="#collection" data-info="web-invites">
            Wedding websites{" "}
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
      </dialog>
    </>
  );
}
