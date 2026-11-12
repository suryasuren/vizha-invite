import Link from "next/link";

import { SiteShell } from "@/components/site/SiteShell";

export function AboutView() {
  return (
    <SiteShell active="/about/">
      <main id="main" className="ip" data-info-page="about">
        {" "}
        <section className="ip-hero">
          {" "}
          <div className="container">
            {" "}
            <nav className="ip-crumbs" aria-label="Breadcrumb">
              <Link href="/">{"Home"}</Link>
              <span aria-hidden="true">{"/"}</span>
              <span>{"About Vizha"}</span>
            </nav>{" "}
            <h1>{"About Vizha"}</h1>{" "}
            <p className="ip-lead">
              {"Our story, our designs and the celebrations we create for."}
            </p>{" "}
          </div>{" "}
        </section>
        <section className="ip-body ip-document">
          <div className="container fq-wrap">
            <div className="ip-document-list">
              <section
                className="ip-document-section"
                id="who-we-are"
                aria-labelledby="who-we-are-title"
              >
                <h2 id="who-we-are-title">
                  {"Invitations with South Indian roots"}
                </h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Based in Bhavani, Erode, Vizha Invites creates original invitations for weddings, engagements and the family milestones that bring everyone together."
                    }
                  </p>
                  <p id="our-belief">
                    {
                      "In our families, an invitation is read aloud, shared with relatives and kept long after the day. We believe it should feel as personal as the celebration itself."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="original-artwork"
                aria-labelledby="original-artwork-title"
              >
                <h2 id="original-artwork-title">
                  {"Designed for your celebrations"}
                </h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Our designs, illustrations and motifs are created for Vizha. Every invitation starts with our artwork and becomes part of your story."
                    }
                  </p>
                  <p id="family-occasions">
                    {
                      "From Muhurtham and Valaikaapu to Griha pravesam, we design for the moments families celebrate together: weddings, engagements, birthdays, baby showers, housewarmings and more."
                    }
                  </p>
                  <p id="our-collection">
                    {"Our collection brings together "}
                    <strong>{"49 original designs across 9 occasions"}</strong>
                    {"."}
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="six-languages"
                aria-labelledby="six-languages-title"
              >
                <h2 id="six-languages-title">
                  {"In the language your family loves"}
                </h2>
                <div className="ip-document-copy">
                  <p>
                    {"Every design previews in "}
                    <strong>
                      {"Tamil, Telugu, Kannada, Malayalam, Hindi and English"}
                    </strong>
                    {". Each script uses a typeface made for it."}
                  </p>
                  <p id="preview-language">
                    {
                      "Open a design and switch its language before you choose. Then personalise the names, date, venue and wording to make it your own."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="family-shortlist"
                aria-labelledby="family-shortlist-title"
              >
                <h2 id="family-shortlist-title">{"Choose together"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Save your favourite designs with the heart button, then share your shortlist with family. Decide together before personalising your invitation."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="getting-started"
                aria-labelledby="getting-started-title"
              >
                <h2 id="getting-started-title">{"Find your invitation"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Explore by occasion or language and find a design for your celebration."
                    }
                  </p>
                  <div className="ip-about-actions">
                    <Link
                      className="ip-about-browse"
                      href="/e-invitations.html"
                    >
                      {"Explore invitations"}
                    </Link>
                    <Link className="ip-about-help" href="/help/">
                      {"Questions & answers"}
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </section>{" "}
      </main>
    </SiteShell>
  );
}
