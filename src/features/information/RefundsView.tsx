import Link from "next/link";

import { SiteShell } from "@/components/site/SiteShell";

export function RefundsView() {
  return (
    <SiteShell active="/refunds/">
      <main id="main" className="ip" data-info-page="refunds">
        {" "}
        <section className="ip-hero">
          {" "}
          <div className="container">
            {" "}
            <nav className="ip-crumbs" aria-label="Breadcrumb">
              <Link href="/">{"Home"}</Link>
              <span aria-hidden="true">{"/"}</span>
              <span>{"Returns & refunds"}</span>
            </nav>{" "}
            <h1>{"Returns & refunds"}</h1>{" "}
            <p className="ip-lead">
              {"When returns, reprints and refunds apply."}
            </p>{" "}
          </div>{" "}
        </section>
        <section className="ip-body ip-document">
          <div className="container fq-wrap">
            <div className="ip-document-topics">
              <section
                className="fq-topic"
                aria-labelledby="policy-overview-heading"
              >
                <header className="fq-side">
                  <span className="ip-ic fq-topic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"></path>
                      <path d="M14 2v6h6M8 13h8M8 17h5"></path>
                    </svg>
                  </span>
                  <h2 id="policy-overview-heading">{"About this policy"}</h2>
                  <p>{"The essentials before you begin."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="policy-scope"
                    aria-labelledby="policy-scope-title"
                  >
                    <h3 id="policy-scope-title">{"Scope"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "Because our invitations are personalised for you, this policy explains when returns, reprints and refunds apply."
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="policy-availability"
                    aria-labelledby="policy-availability-title"
                  >
                    <h3 id="policy-availability-title">
                      {"Current availability"}
                    </h3>
                    <div className="ip-document-copy">
                      <p className="lg-soon">
                        <b>{"Ordering opens soon."}</b>
                        {
                          " This policy applies to orders placed once live checkout opens. Current Razorpay Test Mode payments move no real money and do not require a monetary refund."
                        }
                      </p>
                    </div>
                  </section>
                </div>
              </section>
              <section className="fq-topic" aria-labelledby="changes-heading">
                <header className="fq-side">
                  <span className="ip-ic fq-topic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="m16 3 5 5M4 20l5-1L21 7a3.5 3.5 0 0 0-5-5L4 14Z"></path>
                    </svg>
                  </span>
                  <h2 id="changes-heading">{"Changes & cancellations"}</h2>
                  <p>{"Before you pay or approve."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="before"
                    aria-labelledby="before-title"
                  >
                    <h3 id="before-title">{"Before you pay or approve"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "Nothing is charged until you pay, so you can change your mind freely while previewing. For printed cards, you can cancel any time before approving your proof for a full refund. Just message us with your order number."
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="personalised"
                    aria-labelledby="personalised-title"
                  >
                    <h3 id="personalised-title">
                      {"Personalised & digital products"}
                    </h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "Every invitation is personalised for you, so e-invitations cannot be returned once delivered, and printed cards cannot be returned once the proof is approved."
                        }
                      </p>
                    </div>
                  </section>
                </div>
              </section>
              <section
                className="fq-topic"
                aria-labelledby="putting-right-heading"
              >
                <header className="fq-side">
                  <span className="ip-ic fq-topic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="m5 12.5 4.5 4.5L19 7.5"></path>
                    </svg>
                  </span>
                  <h2 id="putting-right-heading">{"Putting things right"}</h2>
                  <p>{"When something needs our attention."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="defects"
                    aria-labelledby="defects-title"
                  >
                    <h3 id="defects-title">
                      {"Printing defects & transit damage"}
                    </h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "If printed cards arrive with a printing defect or are damaged in transit, we will reprint them free of charge or refund you. Please tell us within 48 hours of delivery and include clear photos."
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="digital"
                    aria-labelledby="digital-title"
                  >
                    <h3 id="digital-title">{"Digital products"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "E-invitations are non-refundable once delivered, except where there is an error on our side that we cannot correct. If the delivered invitation does not match the preview you approved, contact us and we will put it right."
                        }
                      </p>
                    </div>
                  </section>
                </div>
              </section>
              <section
                className="fq-topic"
                aria-labelledby="refund-process-heading"
              >
                <header className="fq-side">
                  <span className="ip-ic fq-topic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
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
                  <h2 id="refund-process-heading">{"Requesting a refund"}</h2>
                  <p>{"What to send and what happens next."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="request"
                    aria-labelledby="request-title"
                  >
                    <h3 id="request-title">{"How to raise a request"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {"Email "}
                        <mark
                          className="ip-todo"
                          title="Add this in scripts/render-info-pages.py"
                        >
                          {"Support email"}
                        </mark>
                        {" or message us on WhatsApp at "}
                        <mark
                          className="ip-todo"
                          title="Add this in scripts/render-info-pages.py"
                        >
                          {"WhatsApp number"}
                        </mark>
                        {
                          " with your order number. For defects, include clear photos. We will guide you through the next steps."
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="timelines"
                    aria-labelledby="timelines-title"
                  >
                    <h3 id="timelines-title">{"Refund timelines"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "Approved refunds go back to your original payment method within 5–7 working days. Your bank may take a little longer to show it. We cannot refund to a different account."
                        }
                      </p>
                    </div>
                  </section>
                </div>
              </section>
              <section
                className="fq-topic"
                aria-labelledby="policy-help-heading"
              >
                <header className="fq-side">
                  <span className="ip-ic fq-topic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"></path>
                    </svg>
                  </span>
                  <h2 id="policy-help-heading">{"More help"}</h2>
                  <p>{"Questions about this policy."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="policy-contact"
                    aria-labelledby="policy-contact-title"
                  >
                    <h3 id="policy-contact-title">{"Contact us"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {"Questions about this policy? Email "}
                        <mark
                          className="ip-todo"
                          title="Add this in scripts/render-info-pages.py"
                        >
                          {"Support email"}
                        </mark>
                        {" or message us on WhatsApp at "}
                        <mark
                          className="ip-todo"
                          title="Add this in scripts/render-info-pages.py"
                        >
                          {"WhatsApp number"}
                        </mark>
                        {"."}
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="common-questions"
                    aria-labelledby="common-questions-title"
                  >
                    <h3 id="common-questions-title">{"Invitation help"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {"Visit "}
                        <Link href="/help/">{"Questions & answers"}</Link>
                        {
                          " for help choosing, personalising, saving and sharing your invitation."
                        }
                      </p>
                    </div>
                  </section>
                </div>
              </section>
            </div>
            <p className="fq-policy-updated">
              {"Last updated 4 November 2026"}
            </p>
          </div>
        </section>{" "}
      </main>
    </SiteShell>
  );
}
