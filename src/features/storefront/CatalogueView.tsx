import { catalogueCount as countProducts, type Invitation } from "./cards";
import { CatalogueGrid } from "./CatalogueGrid";
import { SiteShell } from "@/components/site/SiteShell";
import Image from "next/image";

export function CatalogueView({ products }: { products: Invitation[] }) {
  const catalogueCount = (occasion = "all") =>
    countProducts(products, occasion);
  return (
    <SiteShell
      active="/e-invitations/"
      showHeader
      skipLabel="Skip to invitations"
    >
      <main id="main">
        {" "}
        <section
          className="collection-section section-space vz-catalogue"
          id="collection"
          aria-labelledby="collection-title"
          tabIndex={-1}
        >
          {" "}
          <header className="ec-hero">
            {" "}
            <span
              className="ec-hero-foliage ec-hero-foliage-left"
              aria-hidden="true"
            ></span>{" "}
            <span
              className="ec-hero-foliage ec-hero-foliage-right"
              aria-hidden="true"
            ></span>{" "}
            <svg
              className="ec-hero-wave"
              viewBox="0 0 680 200"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="ec-wave-fill" x1="0" y1="1" x2="1" y2="0">
                  <stop stopColor="#fcf8f4"></stop>
                  <stop offset=".55" stopColor="#f6e7d9"></stop>
                  <stop offset="1" stopColor="#fdfaf8"></stop>
                </linearGradient>
              </defs>
              <path
                d="M0 200C200 200 225 170 310 98S425 71 482 42S558-6 680 21V200Z"
                fill="url(#ec-wave-fill)"
              ></path>
            </svg>{" "}
            <div className="ec-hero-inner">
              {" "}
              <Image
                className="ec-hero-lotus"
                src="/assets/catalogue-lotus.png"
                alt=""
                width={1536}
                height={1024}
                sizes="(max-width: 560px) 165px, (max-width: 999px) 240px, 320px"
                loading="eager"
                fetchPriority="high"
              />{" "}
              <div className="ec-intro">
                <h1 id="collection-title">E-invitations</h1>
                <p>Elegant digital invites for every celebration.</p>
              </div>{" "}
            </div>{" "}
          </header>{" "}
          <div className="container" id="digital" tabIndex={-1}>
            {" "}
            <div className="collection-toolbar">
              {" "}
              <div
                className="filter-tabs"
                role="tablist"
                aria-label="Filter invitations by occasion"
              >
                {" "}
                <button
                  id="tab-all"
                  role="tab"
                  aria-selected="true"
                  aria-controls="product-grid"
                  data-filter="all"
                >
                  <span data-tab-label="">All designs</span>
                  <span className="ec-tab-count" data-collection-count="all">
                    {catalogueCount("all")}
                  </span>
                </button>{" "}
                <button
                  id="tab-wedding"
                  role="tab"
                  aria-selected="false"
                  aria-controls="product-grid"
                  tabIndex={-1}
                  data-filter="wedding"
                >
                  Wedding
                  <span
                    className="ec-tab-count"
                    data-collection-count="wedding"
                  >
                    {catalogueCount("wedding")}
                  </span>
                </button>{" "}
                <button
                  id="tab-engagement"
                  role="tab"
                  aria-selected="false"
                  aria-controls="product-grid"
                  tabIndex={-1}
                  data-filter="engagement"
                >
                  Engagement
                  <span
                    className="ec-tab-count"
                    data-collection-count="engagement"
                  >
                    {catalogueCount("engagement")}
                  </span>
                </button>{" "}
                <button
                  id="tab-birthday"
                  role="tab"
                  aria-selected="false"
                  aria-controls="product-grid"
                  tabIndex={-1}
                  data-filter="birthday"
                >
                  Birthday
                  <span
                    className="ec-tab-count"
                    data-collection-count="birthday"
                  >
                    {catalogueCount("birthday")}
                  </span>
                </button>{" "}
                <button
                  id="tab-celebrations"
                  role="tab"
                  aria-selected="false"
                  aria-controls="product-grid"
                  tabIndex={-1}
                  data-filter="celebrations"
                >
                  Celebrations
                  <span
                    className="ec-tab-count"
                    data-collection-count="celebrations"
                  >
                    {catalogueCount("celebrations")}
                  </span>
                </button>{" "}
              </div>{" "}
            </div>{" "}
            <div className="collection-results">
              <p
                className="ec-sr"
                id="collection-summary"
                role="status"
                aria-live="polite"
              >
                {catalogueCount()} original designs · All occasions · All
                languages
              </p>
            </div>{" "}
            <div
              className="catalogue-status"
              id="catalogue-status"
              role="status"
              hidden={true}
            ></div>{" "}
            <CatalogueGrid products={products} />{" "}
            <aside
              className="ec-ending"
              aria-labelledby="collection-foot-title"
            >
              <div>
                <h2 id="collection-foot-title">
                  A few favourites. One perfect invitation.
                </h2>
                <p>
                  {
                    "Save the designs you love, then make your favourite your own."
                  }
                </p>
              </div>
              <button type="button" data-open="saved">
                View your shortlist{" "}
                <svg aria-hidden="true">
                  <use href="#i-arrow"></use>
                </svg>
              </button>
            </aside>{" "}
          </div>{" "}
        </section>{" "}
      </main>
    </SiteShell>
  );
}
