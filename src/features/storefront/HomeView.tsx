import { catalogueCount as countProducts, type Invitation } from "./cards";
import { LiveLink } from "@/components/LiveLink";
import Link from "next/link";
import { getImageProps } from "next/image";
import { SiteShell } from "@/components/site/SiteShell";

export function HomeView({ products }: { products: Invitation[] }) {
  const heroImage = (
    src: string,
    width: number,
    height: number,
    sizes: string,
  ) =>
    getImageProps({
      src,
      width,
      height,
      sizes,
      alt: "",
      loading: "eager",
      fetchPriority: "high",
    }).props;
  const desktopHero = heroImage(
    "/assets/hero-invitation-raised.webp",
    1983,
    793,
    "100vw",
  );
  const tabletHero = heroImage(
    "/assets/hero-tablet-ribbon.webp",
    2172,
    724,
    "100vw",
  );
  const mainHero = heroImage(
    "/assets/hero-invitation-reference.webp",
    1983,
    793,
    "(max-width: 560px) 182vw, 90vw",
  );
  const catalogueCount = (occasion = "all") =>
    countProducts(products, occasion);
  return (
    <SiteShell active="/" showHeader>
      <main id="main">
        {" "}
        <section className="vh-invite" aria-labelledby="hero-title">
          {" "}
          <div className="vh-invite-frame">
            {" "}
            <picture className="vh-invite-visual">
              {" "}
              <source
                media="(min-width:1000px) and (max-width:1399px)"
                srcSet={desktopHero.srcSet}
                sizes={desktopHero.sizes}
                width={1983}
                height={793}
              />{" "}
              <source
                media="(min-width:561px) and (max-width:999px)"
                srcSet={tabletHero.srcSet}
                sizes={tabletHero.sizes}
                width={2172}
                height={724}
              />{" "}
              <img
                {...mainHero}
                alt="A pink birthday invitation on a phone, a floral Tamil wedding card, a burgundy envelope and a garden wedding invitation on a laptop, arranged on ivory plinths with jasmine flowers."
              />{" "}
            </picture>{" "}
            <div className="vh-invite-scene">
              {" "}
              <div className="vh-invite-copy">
                {" "}
                <p className="vh-invite-eyebrow">
                  Digital invitations &amp; more
                </p>{" "}
                <h1 id="hero-title">
                  Beautiful invitations
                  <br />
                  <em>for every celebration.</em>
                </h1>{" "}
                <p className="vh-invite-lead">
                  {
                    "Start with a digital invitation, personalised in the language your family loves. More ways to invite are on their way."
                  }
                </p>{" "}
                <ul
                  className="vh-invite-formats"
                  aria-label="Invitation formats"
                >
                  {" "}
                  <li>
                    <Link
                      className="vh-invite-format is-available"
                      href="/e-invitations/"
                    >
                      <svg aria-hidden="true">
                        <use href="#i-card"></use>
                      </svg>
                      <strong>
                        Digital
                        <br />
                        E-invite
                      </strong>
                      <span>Available now</span>
                    </Link>
                  </li>{" "}
                  <li>
                    <div className="vh-invite-format">
                      <svg aria-hidden="true">
                        <use href="#i-print"></use>
                      </svg>
                      <strong>
                        Printed
                        <br />
                        card
                      </strong>
                      <span>Coming soon</span>
                    </div>
                  </li>{" "}
                  <li>
                    <div className="vh-invite-format">
                      <svg aria-hidden="true">
                        <use href="#i-video"></use>
                      </svg>
                      <strong>
                        Video
                        <br />
                        invitation
                      </strong>
                      <span>Coming soon</span>
                    </div>
                  </li>{" "}
                  <li>
                    <div className="vh-invite-format">
                      <svg aria-hidden="true">
                        <use href="#i-globe"></use>
                      </svg>
                      <strong>
                        Web
                        <br />
                        invitation
                      </strong>
                      <span>Coming soon</span>
                    </div>
                  </li>{" "}
                </ul>{" "}
                <div className="vh-invite-actions">
                  {" "}
                  <Link className="vh-invite-primary" href="/e-invitations/">
                    Explore designs{" "}
                    <svg aria-hidden="true">
                      <use href="#i-arrow"></use>
                    </svg>
                  </Link>{" "}
                  <a className="vh-invite-secondary" href="#invitation-steps">
                    <svg aria-hidden="true" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="9"></circle>
                      <path d="m10 8 6 4-6 4Z"></path>
                    </svg>
                    See how it works
                  </a>{" "}
                </div>{" "}
              </div>{" "}
            </div>{" "}
          </div>{" "}
        </section>{" "}
        <section
          className="vz-section vz-occasions"
          aria-labelledby="occasion-title"
        >
          {" "}
          <div className="container">
            {" "}
            <div className="vz-section-head">
              <div>
                <h2 id="occasion-title">Shop by occasion</h2>
                <p>Find designs made for each of your family’s celebrations.</p>
              </div>
              <Link className="vz-link" href="/e-invitations/">
                View all occasions{" "}
                <svg aria-hidden="true">
                  <use href="#i-arrow"></use>
                </svg>
              </Link>
            </div>{" "}
            <ul
              className="vz-occasion-grid vz-occ-banners"
              data-deferred-background
            >
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=wedding"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">Wedding</span>
                    <span className="vz-occasion-sub">
                      Muhurtham &amp; kalyanam
                    </span>
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=engagement"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">Engagement</span>
                    <span className="vz-occasion-sub">Nichayathartham</span>
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=birthday"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">Birthday</span>
                    <span className="vz-occasion-sub">
                      First birthdays and more
                    </span>
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=baby-shower"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">Baby shower</span>
                    <span className="vz-occasion-sub">
                      Valaikaapu &amp; seemantham
                    </span>
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=housewarming"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">Housewarming</span>
                    <span className="vz-occasion-sub">Griha pravesam</span>
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=ear-piercing"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">Kaathani Vizha</span>
                    <span className="vz-occasion-sub">
                      Ear-piercing ceremony
                    </span>
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=naming"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">Naming ceremony</span>
                    <span className="vz-occasion-sub">
                      Namakaranam &amp; thottil
                    </span>
                  </span>
                </Link>
              </li>
              <li>
                <Link
                  className="vz-occasion"
                  href="/e-invitations/?occasion=manjal-neerattu-vizha"
                >
                  <span className="vz-occasion-art" aria-hidden="true"></span>
                  <span className="vz-occasion-body">
                    <span className="vz-occasion-name">
                      Manjal Neerattu Vizha
                    </span>
                    <span className="vz-occasion-sub">
                      Coming-of-age ceremony
                    </span>
                  </span>
                </Link>
              </li>
            </ul>{" "}
          </div>{" "}
        </section>{" "}
        <section
          className="vz-section fs-section"
          id="collection"
          aria-labelledby="collection-title"
          tabIndex={-1}
        >
          {" "}
          <div className="fs-layout">
            {" "}
            <div className="fs-header" id="digital" tabIndex={-1}>
              <div className="fs-heading">
                <h2 id="collection-title">Featured designs</h2>
                <p>Find an invitation that feels like you.</p>
              </div>
              <LiveLink
                className="fs-see-all"
                id="featured-see-all"
                href="/e-invitations/"
              >
                <span>
                  See all
                  <span className="fs-see-all-more">
                    {" "}
                    <span data-featured-total="">{catalogueCount()}</span>{" "}
                    designs
                  </span>
                </span>
                <svg aria-hidden="true">
                  <use href="#i-arrow"></use>
                </svg>
              </LiveLink>
            </div>{" "}
            <div className="fs-toolbar">
              <div
                className="fs-tabs"
                role="group"
                aria-label="Filter featured invitations by occasion"
              >
                <button
                  type="button"
                  data-home-occasion="all"
                  aria-pressed="true"
                >
                  All{" "}
                  <span className="fs-count" data-occasion-total="all">
                    {catalogueCount("all")}
                  </span>
                </button>
                <button
                  type="button"
                  data-home-occasion="wedding"
                  aria-pressed="false"
                >
                  Wedding{" "}
                  <span className="fs-count" data-occasion-total="wedding">
                    {catalogueCount("wedding")}
                  </span>
                </button>
                <button
                  type="button"
                  data-home-occasion="engagement"
                  aria-pressed="false"
                >
                  Engagement{" "}
                  <span className="fs-count" data-occasion-total="engagement">
                    {catalogueCount("engagement")}
                  </span>
                </button>
                <button
                  type="button"
                  data-home-occasion="celebrations"
                  aria-pressed="false"
                >
                  Celebrations{" "}
                  <span className="fs-count" data-occasion-total="celebrations">
                    {catalogueCount("celebrations")}
                  </span>
                </button>
              </div>
              <div
                className="fs-nav"
                role="group"
                aria-label="Browse featured designs"
              >
                <button
                  type="button"
                  className="fs-arrow fs-prev"
                  data-rail-prev=""
                  aria-label="Previous design"
                  aria-controls="featured-rail"
                >
                  <svg aria-hidden="true">
                    <use href="#i-arrow"></use>
                  </svg>
                </button>{" "}
                <button
                  type="button"
                  className="fs-arrow fs-next"
                  data-rail-next=""
                  aria-label="Next design"
                  aria-controls="featured-rail"
                >
                  <svg aria-hidden="true">
                    <use href="#i-arrow"></use>
                  </svg>
                </button>
              </div>
            </div>{" "}
            <div
              className="catalogue-status"
              id="catalogue-status"
              role="status"
              hidden={true}
            ></div>{" "}
            <div className="fs-stage">
              <ul
                className="fs-rail"
                id="featured-rail"
                role="list"
                tabIndex={0}
                aria-roledescription="carousel"
                aria-label="Featured invitations. Use left and right arrow keys to browse."
              ></ul>
            </div>{" "}
            <div className="fs-footer">
              <span className="fs-position" id="featured-position"></span>
              <span>Made to be yours.</span>
            </div>{" "}
            <p
              className="fs-sr"
              id="home-results"
              role="status"
              aria-live="polite"
            ></p>{" "}
          </div>{" "}
        </section>{" "}
        <section
          className="vz-section vz-section-alt hw-section"
          id="invitation-steps"
          aria-labelledby="how-title"
        >
          {" "}
          <div className="container">
            {" "}
            <div className="hw-head">
              <div>
                <h2 id="how-title">How it works</h2>
                <p>
                  From choosing a design to your inbox in five simple steps.
                </p>
              </div>
            </div>{" "}
            <ol className="hw-steps">
              <li className="hw-step">
                <span className="hw-node" aria-hidden="true">
                  1
                </span>
                <div className="hw-card">
                  <span className="hw-ghost" aria-hidden="true">
                    01
                  </span>
                  <span className="hw-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <rect x="3" y="3" width="7.5" height={9} rx="1.5"></rect>
                      <rect
                        x="13.5"
                        y="3"
                        width="7.5"
                        height={5}
                        rx="1.5"
                      ></rect>
                      <rect
                        x="13.5"
                        y="11"
                        width="7.5"
                        height={10}
                        rx="1.5"
                      ></rect>
                      <rect x="3" y="15" width="7.5" height={6} rx="1.5"></rect>
                    </svg>
                  </span>
                  <span className="hw-label">Step 1</span>
                  <h3>Choose a design</h3>
                  <p>
                    {
                      "Browse by occasion or language and pick the one you love."
                    }
                  </p>
                </div>
              </li>
              <li className="hw-step">
                <span className="hw-node" aria-hidden="true">
                  2
                </span>
                <div className="hw-card">
                  <span className="hw-ghost" aria-hidden="true">
                    02
                  </span>
                  <span className="hw-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z"></path>
                      <path d="m13.5 6.5 4 4"></path>
                    </svg>
                  </span>
                  <span className="hw-label">Step 2</span>
                  <h3>Edit as per your needs</h3>
                  <p>Add your names, date, time, venue and wording.</p>
                </div>
              </li>
              <li className="hw-step">
                <span className="hw-node" aria-hidden="true">
                  3
                </span>
                <div className="hw-card">
                  <span className="hw-ghost" aria-hidden="true">
                    03
                  </span>
                  <span className="hw-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"></path>
                      <circle cx="12" cy="12" r="3"></circle>
                    </svg>
                  </span>
                  <span className="hw-label">Step 3</span>
                  <h3>Preview and verify</h3>
                  <p>
                    {
                      "Check every detail in a full-size preview before you pay."
                    }
                  </p>
                </div>
              </li>
              <li className="hw-step">
                <span className="hw-node" aria-hidden="true">
                  4
                </span>
                <div className="hw-card">
                  <span className="hw-ghost" aria-hidden="true">
                    04
                  </span>
                  <span className="hw-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <rect
                        x="2.5"
                        y="5"
                        width={19}
                        height={14}
                        rx="2.5"
                      ></rect>
                      <path d="M2.5 10h19M6.5 15h4"></path>
                    </svg>
                  </span>
                  <span className="hw-label">Step 4</span>
                  <h3>Complete payment</h3>
                  <p>Pay online in a few quick steps.</p>
                </div>
              </li>
              <li className="hw-step">
                <span className="hw-node" aria-hidden="true">
                  5
                </span>
                <div className="hw-card">
                  <span className="hw-ghost" aria-hidden="true">
                    05
                  </span>
                  <span className="hw-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <rect
                        x="2.5"
                        y="4.5"
                        width={19}
                        height={15}
                        rx="2.5"
                      ></rect>
                      <path d="m3 6.5 9 6.5 9-6.5"></path>
                    </svg>
                  </span>
                  <span className="hw-label">Step 5</span>
                  <h3>Receive it by email</h3>
                  <p>
                    {
                      "Your finished invitation arrives in your inbox, ready to share."
                    }
                  </p>
                </div>
              </li>
            </ol>{" "}
          </div>{" "}
        </section>{" "}
        <section className="vz-section" aria-labelledby="formats-title">
          {" "}
          <div className="container">
            {" "}
            <div className="vz-section-head">
              <div>
                <h2 id="formats-title">Ways to invite</h2>
                <p>
                  {
                    "Digital invitations, ready today. More ways to celebrate are on their way."
                  }
                </p>
              </div>
            </div>{" "}
            <ul className="vz-format-grid">
              {" "}
              <li>
                <Link
                  className="vz-format-tile vz-format-live vz-format-tile--digital"
                  href="/e-invitations/"
                >
                  <div className="vz-format-soon-top">
                    <span className="vz-format-status">Available now</span>
                    <div className="vz-format-art">
                      <svg
                        viewBox="0 0 140 90"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <g transform="rotate(8 82 45)">
                          <rect
                            x="65"
                            y="12"
                            width={46}
                            height={65}
                            rx="4"
                            fill="#ded5e5"
                            stroke="none"
                          ></rect>
                        </g>
                        <g transform="rotate(-7 69 44)">
                          <rect
                            x="44"
                            y="3"
                            width={48}
                            height={79}
                            rx="7"
                            fill="#fffaf5"
                            stroke="#b4a1bb"
                          ></rect>
                          <path d="M59 9h18" stroke="#c9b6cf"></path>
                          <rect
                            x="50"
                            y="17"
                            width={36}
                            height={51}
                            rx="2"
                            fill="#f1e7ed"
                            stroke="none"
                          ></rect>
                          <path
                            d="M61 32c-8-8-12 3 7 12 19-9 15-20 7-12l-7 6Z"
                            fill="#91596f"
                            stroke="none"
                          ></path>
                          <path d="M57 53h22m-18 6h14" stroke="#bd9bad"></path>
                          <circle
                            cx="68"
                            cy="75"
                            r="2"
                            fill="#b4a1bb"
                            stroke="none"
                          ></circle>
                        </g>
                        <path
                          d="m109 41 13-7-4 14-3-6Z"
                          fill="#a081ab"
                          stroke="none"
                        ></path>
                        <path
                          d="M105 52q-2 10-12 13"
                          fill="none"
                          stroke="#b4a1bb"
                          strokeDasharray="2 3"
                        ></path>
                      </svg>
                    </div>
                  </div>
                  <h3 id="format-digital-title">Digital invitations</h3>
                  <p>Original e-invites in the language of your celebration.</p>
                </Link>
              </li>{" "}
              <li>
                <article
                  className="vz-format-tile vz-format-soon vz-format-tile--print"
                  aria-labelledby="format-print-title"
                >
                  <div className="vz-format-soon-top">
                    <span className="vz-format-status">Coming soon</span>
                    <div className="vz-format-art">
                      <svg
                        viewBox="0 0 140 90"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <g transform="rotate(-10 70 45)">
                          <rect
                            x="30"
                            y="18"
                            width={83}
                            height={62}
                            rx="3"
                            fill="#e7d5c0"
                            stroke="#c9af8c"
                          ></rect>
                          <path
                            d="m31 20 40 31 41-31M31 78l29-28m52 28L84 50"
                            fill="none"
                            stroke="#c9af8c"
                          ></path>
                        </g>
                        <g transform="rotate(9 75 40)">
                          <rect
                            x="48"
                            y="5"
                            width={53}
                            height={72}
                            rx="2"
                            fill="#fffaf1"
                            stroke="#c9af8c"
                          ></rect>
                          <rect
                            x="53"
                            y="10"
                            width={43}
                            height={62}
                            rx="1"
                            fill="none"
                            stroke="#ddc9a8"
                          ></rect>
                          <path
                            d="M70 28c-9-9-13 3 5 12 18-9 14-21 5-12l-5 5Z"
                            fill="#a86d76"
                            stroke="none"
                          ></path>
                          <path
                            d="M62 49h26m-22 6h18m-15 6h12"
                            stroke="#b6956c"
                            fill="none"
                          ></path>
                        </g>
                      </svg>
                    </div>
                  </div>
                  <h3 id="format-print-title">Printed cards</h3>
                  <p>Beautiful stationery for the moments worth keeping.</p>
                </article>
              </li>{" "}
              <li>
                <article
                  className="vz-format-tile vz-format-soon vz-format-tile--film"
                  aria-labelledby="format-film-title"
                >
                  <div className="vz-format-soon-top">
                    <span className="vz-format-status">Coming soon</span>
                    <div className="vz-format-art">
                      <svg
                        viewBox="0 0 140 90"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <rect
                          x="30"
                          y="9"
                          width={92}
                          height={67}
                          rx="6"
                          fill="#e5cbd1"
                          stroke="none"
                          transform="rotate(7 76 42)"
                        ></rect>
                        <rect
                          x="18"
                          y="6"
                          width={99}
                          height={70}
                          rx="6"
                          fill="#fff8f4"
                          stroke="#c4a2aa"
                        ></rect>
                        <path d="M18 60h99" stroke="#e6cdd2"></path>
                        <path d="M29 67h75" stroke="#d5bac1"></path>
                        <path d="M29 67h28" stroke="#8b3d54"></path>
                        <circle
                          cx="57"
                          cy="67"
                          r="2.5"
                          fill="#8b3d54"
                          stroke="none"
                        ></circle>
                        <path
                          d="M30 17q8 0 12 8m-12 1q7-5 10 0m65 23q-8 0-12-8m12-1q-7 5-10 0"
                          stroke="#bd8c98"
                          fill="none"
                        ></path>
                        <circle
                          cx="68"
                          cy="34"
                          r="15"
                          fill="#743047"
                          stroke="none"
                        ></circle>
                        <path
                          d="m64 27 11 7-11 7Z"
                          fill="#fff8f4"
                          stroke="none"
                        ></path>
                      </svg>
                    </div>
                  </div>
                  <h3 id="format-film-title">Video invitations</h3>
                  <p>
                    {
                      "Your celebration, brought to life with movement and music."
                    }
                  </p>
                </article>
              </li>{" "}
              <li>
                <article
                  className="vz-format-tile vz-format-soon vz-format-tile--web"
                  aria-labelledby="format-web-title"
                >
                  <div className="vz-format-soon-top">
                    <span className="vz-format-status">Coming soon</span>
                    <div className="vz-format-art">
                      <svg
                        viewBox="0 0 140 90"
                        aria-hidden="true"
                        focusable="false"
                      >
                        <rect
                          x="14"
                          y="9"
                          width={112}
                          height={73}
                          rx="5"
                          fill="#fffdf7"
                          stroke="#aebbb0"
                        ></rect>
                        <path d="M14 23h112" stroke="#d6dfd5"></path>
                        <g fill="#aebbb0" stroke="none">
                          <circle cx="23" cy="16" r="1.5"></circle>
                          <circle cx="29" cy="16" r="1.5"></circle>
                          <circle cx="35" cy="16" r="1.5"></circle>
                        </g>
                        <rect
                          x="45"
                          y="14"
                          width={49}
                          height={4}
                          rx="2"
                          fill="#e5eae1"
                          stroke="none"
                        ></rect>
                        <path
                          d="M26 70V48a17 17 0 0 1 34 0v22Z"
                          fill="#dbe4d5"
                          stroke="none"
                        ></path>
                        <path
                          d="M37 49q-7-7-9 2 0 5 15 12 15-7 15-12-2-9-9-2l-6 5Z"
                          fill="#85967d"
                          stroke="none"
                          transform="translate(5 4) scale(.87)"
                        ></path>
                        <path
                          d="M72 39h40m-40 7h32m-32 9h37m-37 5h27"
                          stroke="#b3bfae"
                        ></path>
                        <rect
                          x="72"
                          y="67"
                          width={26}
                          height={5}
                          rx="2.5"
                          fill="#75866e"
                          stroke="none"
                        ></rect>
                      </svg>
                    </div>
                  </div>
                  <h3 id="format-web-title">Wedding websites</h3>
                  <p>
                    {
                      "Your story and celebration details, together in one beautiful link."
                    }
                  </p>
                </article>
              </li>{" "}
            </ul>{" "}
          </div>{" "}
        </section>{" "}
        <section className="vz-cta" aria-labelledby="personal-title">
          {" "}
          <div className="container">
            {" "}
            <div className="vz-cta-box">
              {" "}
              <div>
                <h2 id="personal-title">Have something special in mind?</h2>
                <p>
                  {
                    "Search by occasion, tradition, language or a word from the card you imagine."
                  }
                </p>
              </div>{" "}
              <div className="vz-cta-actions">
                <button
                  type="button"
                  className="button button-outline"
                  data-open="saved"
                >
                  <svg aria-hidden="true">
                    <use href="#i-heart"></use>
                  </svg>{" "}
                  Saved designs
                </button>
              </div>{" "}
            </div>{" "}
          </div>{" "}
        </section>{" "}
      </main>
    </SiteShell>
  );
}
