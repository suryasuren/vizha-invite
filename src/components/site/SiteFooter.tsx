import Link from "next/link";
export function SiteFooter() {
  return (
    <>
      <div className="vz-footer-wrap">
        <footer className="vz-footer">
          <div className="vz-footer-grid">
            <div className="vz-footer-brand">
              <Link
                className="vz-footer-name"
                href="/"
                aria-label="Vizha Invites home"
              >
                Vizha <span>Invites</span>
              </Link>
              <p>
                {
                  "Original invitations for South Indian celebrations, previewed in Tamil, Telugu, Kannada, Malayalam, Hindi and English."
                }
              </p>
              <Link className="vz-footer-cta" href="/e-invitations.html">
                Explore the collection{" "}
                <svg aria-hidden="true">
                  <use href="#i-arrow"></use>
                </svg>
              </Link>
            </div>

            <nav aria-label="Shop">
              <h2>Shop</h2>
              <Link href="/e-invitations.html">Digital invitations</Link>
              <Link href="/e-invitations.html?occasion=wedding">Wedding</Link>
              <a href="#collection" data-info="printed">
                Printed cards
              </a>
              <a href="#collection" data-info="videos">
                Video invitations
              </a>
              <a href="#collection" data-info="web-invites">
                Wedding websites
              </a>
              <a href="#collection" data-info="language">
                Shop by language
              </a>
            </nav>

            <nav aria-label="Your studio">
              <h2>Your studio</h2>
              <Link href="/account/">My collection</Link>
              <Link href="/account/#saved">Saved favourites</Link>
              <Link href="/login/">Log in</Link>
              <a href="#collection" data-info="how-it-works">
                How it works
              </a>
            </nav>

            <nav aria-label="Help">
              <h2>Help</h2>
              <Link href="/help/">Questions &amp; answers</Link>
              <Link href="/about/">About Vizha</Link>
              <Link href="/shipping/">Shipping &amp; delivery</Link>
              <Link href="/refunds/">Returns &amp; refunds</Link>
              <Link href="/terms/">Terms &amp; conditions</Link>
              <Link href="/privacy/">Privacy policy</Link>
            </nav>
          </div>

          <div className="vz-footer-bottom">
            <p>© 2026 Vizha Invites. Thoughtfully made, beautifully invited.</p>
            <nav className="vz-footer-legal" aria-label="Legal">
              <Link href="/privacy/">Privacy</Link>
              <Link href="/terms/">Terms</Link>
              <Link href="/refunds/">Refunds</Link>
            </nav>
          </div>
        </footer>
      </div>
    </>
  );
}
