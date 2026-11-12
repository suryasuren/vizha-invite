import Link from "next/link";

import { SiteShell } from "@/components/site/SiteShell";

export function HelpView() {
  return (
    <SiteShell active="/help/">
      <main id="main" className="ip" data-info-page="help">
        {" "}
        <section className="ip-hero">
          {" "}
          <div className="container">
            {" "}
            <nav className="ip-crumbs" aria-label="Breadcrumb">
              <Link href="/">{"Home"}</Link>
              <span aria-hidden="true">{"/"}</span>
              <span>{"Questions & answers"}</span>
            </nav>{" "}
            <h1>{"Questions & answers"}</h1>{" "}
            <p className="ip-lead">
              {"Quick answers to common questions."}
            </p>{" "}
          </div>{" "}
        </section>
        <section className="ip-body fq">
          {" "}
          <div className="container fq-wrap">
            {" "}
            <div className="ip-faq">
              <section
                className="fq-topic"
                data-faq-group="choose"
                aria-labelledby="faq-choose"
              >
                <header className="fq-side">
                  <span className="fq-num" aria-hidden="true">
                    {"01"}
                  </span>
                  <h2 id="faq-choose">{"Choosing a design"}</h2>
                  <p>{"Finding the one you love."}</p>
                </header>
                <div className="fq-cards">
                  <article className="ip-q fq-card">
                    <h3>{"How do I find a design?"}</h3>
                    <p>
                      {"Use "}
                      <b>{"Shop by occasion"}</b>
                      {" on the home page, or open "}
                      <Link href="/e-invitations.html">
                        {"All e-invitations"}
                      </Link>
                      {" and filter by occasion and language."}
                    </p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"Can I see a design in my language?"}</h3>
                    <p>
                      {
                        "Yes. Open any design and switch between Tamil, Telugu, Kannada, Malayalam, Hindi and English."
                      }
                    </p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"Are the designs original?"}</h3>
                    <p>{"Yes. Every design is made by Vizha Invites."}</p>
                  </article>
                </div>
              </section>
              <section
                className="fq-topic"
                data-faq-group="personalise"
                aria-labelledby="faq-personalise"
              >
                <header className="fq-side">
                  <span className="fq-num" aria-hidden="true">
                    {"02"}
                  </span>
                  <h2 id="faq-personalise">{"Personalising"}</h2>
                  <p>{"Making it yours."}</p>
                </header>
                <div className="fq-cards">
                  <article className="ip-q fq-card">
                    <h3>{"How do I add our names and details?"}</h3>
                    <p>
                      {"Open a design and tap "}
                      <b>{"Personalise"}</b>
                      {
                        ". Edit the names, date, time, venue and wording. The preview updates as you type."
                      }
                    </p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"Will my changes be saved?"}</h3>
                    <p>
                      {
                        "Yes, automatically, in this browser. Use the same device and browser to continue later."
                      }
                    </p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"Can I make it in two languages?"}</h3>
                    <p>
                      {
                        "Yes. Switch the language and personalise again. Each language keeps its own draft."
                      }
                    </p>
                  </article>
                </div>
              </section>
              <section
                className="fq-topic"
                data-faq-group="saving"
                aria-labelledby="faq-saving"
              >
                <header className="fq-side">
                  <span className="fq-num" aria-hidden="true">
                    {"03"}
                  </span>
                  <h2 id="faq-saving">{"Saving & sharing"}</h2>
                  <p>{"Deciding together."}</p>
                </header>
                <div className="fq-cards">
                  <article className="ip-q fq-card">
                    <h3>{"How do I save a design?"}</h3>
                    <p>
                      {
                        "Tap the heart on the design. Your saved designs are under the heart icon at the top of the home page."
                      }
                    </p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"How do I share my shortlist with family?"}</h3>
                    <p>
                      {"Open "}
                      <b>{"Saved designs"}</b>
                      {" and tap "}
                      <b>{"Share shortlist"}</b>
                      {"."}
                    </p>
                  </article>
                </div>
              </section>
              <section
                className="fq-topic"
                data-faq-group="ordering"
                aria-labelledby="faq-ordering"
              >
                <header className="fq-side">
                  <span className="fq-num" aria-hidden="true">
                    {"04"}
                  </span>
                  <h2 id="faq-ordering">{"Ordering & payment"}</h2>
                  <p>{"Price and payment."}</p>
                </header>
                <div className="fq-cards">
                  <article className="ip-q fq-card">
                    <h3>{"How do I order?"}</h3>
                    <p>
                      {
                        "Online ordering is opening soon. Until then you can preview, personalise and save designs."
                      }
                    </p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"How much does it cost?"}</h3>
                    <p>{"The price is shown on each design, in rupees."}</p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"Do I need an account?"}</h3>
                    <p>{"No. You can do everything without signing in."}</p>
                  </article>
                </div>
              </section>
              <section
                className="fq-topic"
                data-faq-group="delivery"
                aria-labelledby="faq-delivery"
              >
                <header className="fq-side">
                  <span className="fq-num" aria-hidden="true">
                    {"05"}
                  </span>
                  <h2 id="faq-delivery">{"Delivery"}</h2>
                  <p>{"Getting your invitation."}</p>
                </header>
                <div className="fq-cards">
                  <article className="ip-q fq-card">
                    <h3>{"How will I get my invitation?"}</h3>
                    <p>{"By email, once ordering opens."}</p>
                  </article>
                  <article className="ip-q fq-card">
                    <h3>{"Do you offer printed cards?"}</h3>
                    <p>{"Not yet. They are coming soon."}</p>
                  </article>
                </div>
              </section>
            </div>{" "}
            <div className="ip-faq-empty" hidden={true}>
              <h2>{"No matching questions"}</h2>
              <p>{"Try a different word."}</p>
              <button
                type="button"
                className="ip-btn ip-btn-ghost"
                data-faq-reset=""
              >
                {"Show all questions"}
              </button>
            </div>{" "}
          </div>{" "}
        </section>{" "}
      </main>
    </SiteShell>
  );
}
