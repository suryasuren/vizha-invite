import {
  catalogueCount as countProducts,
  inOccasion,
  type Invitation,
} from "./cards";
import { CatalogueGrid } from "./CatalogueGrid";
import { SiteShell } from "@/components/site/SiteShell";
import Image from "next/image";

// Same occasions, in the same order, as "Shop by occasion" on the home page.
const occasionTabs = [
  ["wedding", "Wedding"],
  ["engagement", "Engagement"],
  ["birthday", "Birthday"],
  ["baby-shower", "Baby shower"],
  ["housewarming", "Housewarming"],
  ["ear-piercing", "Ear piercing"],
  ["naming", "Naming ceremony"],
  ["manjal-neerattu-vizha", "Coming of age"],
] as const;

/** The occasion tab a ?occasion= link selects, or "all". */
export function catalogueOccasion(value: unknown) {
  return occasionTabs.some(([id]) => id === value) ? (value as string) : "all";
}

export function CatalogueView({
  products,
  language,
  occasion = "all",
}: {
  products: Invitation[];
  language?: string;
  occasion?: string;
}) {
  const catalogueCount = (occasion = "all") =>
    countProducts(products, occasion);
  // Drawn with the linked occasion already selected, so the page does not
  // show every design first and switch tabs once the script starts.
  const shown = products.filter((product) => inOccasion(product, occasion));
  const occasionLabel = occasionTabs.find(([id]) => id === occasion)?.[1];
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
                  aria-selected={occasion === "all"}
                  aria-controls="product-grid"
                  tabIndex={occasion === "all" ? undefined : -1}
                  data-filter="all"
                >
                  <span data-tab-label="">All designs</span>
                  <span className="ec-tab-count" data-collection-count="all">
                    {catalogueCount("all")}
                  </span>
                </button>
                {occasionTabs.map(([id, label]) => (
                  <button
                    key={id}
                    id={`tab-${id}`}
                    role="tab"
                    aria-selected={occasion === id}
                    aria-controls="product-grid"
                    tabIndex={occasion === id ? 0 : -1}
                    data-filter={id}
                  >
                    {label}
                    <span className="ec-tab-count" data-collection-count={id}>
                      {catalogueCount(id)}
                    </span>
                  </button>
                ))}
              </div>{" "}
            </div>{" "}
            <div className="collection-results">
              <p
                className="ec-sr"
                id="collection-summary"
                role="status"
                aria-live="polite"
              >
                {occasionLabel
                  ? `${shown.length} invitation${shown.length === 1 ? "" : "s"} · ${occasionLabel}`
                  : `${catalogueCount()} original designs · All occasions · All languages`}
              </p>
            </div>{" "}
            <div
              className="catalogue-status"
              id="catalogue-status"
              role="status"
              hidden={true}
            ></div>{" "}
            <CatalogueGrid
              products={shown}
              language={language}
              tab={`tab-${occasion}`}
              empty={
                products.length && occasionLabel
                  ? { label: occasionLabel, total: products.length }
                  : undefined
              }
            />{" "}
            <section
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
            </section>{" "}
          </div>{" "}
        </section>{" "}
      </main>
    </SiteShell>
  );
}
