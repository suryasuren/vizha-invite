import Link from "next/link";

import { SiteShell } from "@/components/site/SiteShell";

export function TermsView() {
  return (
    <SiteShell active="/terms/">
      <main id="main" className="ip" data-info-page="terms">
        {" "}
        <section className="ip-hero">
          {" "}
          <div className="container">
            {" "}
            <nav className="ip-crumbs" aria-label="Breadcrumb">
              <Link href="/">{"Home"}</Link>
              <span aria-hidden="true">{"/"}</span>
              <span>{"Terms & conditions"}</span>
            </nav>{" "}
            <h1>{"Terms & conditions"}</h1>{" "}
            <p className="ip-lead">
              {
                "The terms that apply when you use Vizha Invites or place an order."
              }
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
                          "These terms govern your use of Vizha Invites and any orders you place. By using the site you agree to them."
                        }
                      </p>
                    </div>
                  </section>
                </div>
              </section>
              <section
                className="fq-topic"
                aria-labelledby="using-vizha-heading"
              >
                <header className="fq-side">
                  <span className="ip-ic fq-topic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"></path>
                      <path d="M14 2v6h6M8 13h8M8 17h5"></path>
                    </svg>
                  </span>
                  <h2 id="using-vizha-heading">{"Using Vizha Invites"}</h2>
                  <p>{"The agreement between you and us."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="who"
                    aria-labelledby="who-title"
                  >
                    <h3 id="who-title">{"Who you are contracting with"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {"Vizha Invites is operated by "}
                        <mark
                          className="ip-todo"
                          title="Add this in scripts/render-info-pages.py"
                        >
                          {"Company legal name"}
                        </mark>
                        {", "}
                        <mark
                          className="ip-todo"
                          title="Add this in scripts/render-info-pages.py"
                        >
                          {"Registered address"}
                        </mark>
                        {
                          '. In these terms "we" and "us" mean that company, and "you" means the person using the site or placing an order.'
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="acceptance"
                    aria-labelledby="acceptance-title"
                  >
                    <h3 id="acceptance-title">{"Acceptance of terms"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "By using this website or placing an order you accept these terms and our "
                        }
                        <Link href="/privacy/">{"Privacy policy"}</Link>
                        {". If you do not agree, please do not use the site."}
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="accounts"
                    aria-labelledby="accounts-title"
                  >
                    <h3 id="accounts-title">{"Accounts"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "You do not need an account to browse, preview, personalise or save designs in this browser. Signing in is required for account cart synchronisation, purchase history and checkout. Keep your email account secure and never share your verification code. You are responsible for activity on your account."
                        }
                      </p>
                    </div>
                  </section>
                </div>
              </section>
              <section
                className="fq-topic"
                aria-labelledby="placing-orders-heading"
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
                  <h2 id="placing-orders-heading">{"Orders & approvals"}</h2>
                  <p>{"What to know before you pay."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="orders"
                    aria-labelledby="orders-title"
                  >
                    <h3 id="orders-title">{"Orders & payment"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "Prices are shown in Indian Rupees (₹). The cart shows the item subtotal, GST and final total before payment. The server confirms the payable amount before opening Razorpay Standard Checkout. Only simulated Test Mode payments are currently supported."
                        }
                      </p>
                      <p className="lg-soon">
                        <b>{"Live ordering opens soon."}</b>
                        {
                          " Test payments do not charge real money, start live fulfilment or constitute a paid live order."
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="proof"
                    aria-labelledby="proof-title"
                  >
                    <h3 id="proof-title">{"Preview & approval"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "Before you pay, you see a full-size preview of your personalised invitation. Please check every name, date, time, venue and language carefully. The invitation you approve and pay for is the one we deliver."
                        }
                      </p>
                      <p>
                        {
                          "Printed cards, when available, will be printed only after you approve the final proof. Once approved, the proof is final and is sent to print."
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="cancellation"
                    aria-labelledby="cancellation-title"
                  >
                    <h3 id="cancellation-title">{"Cancellation"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "You can cancel before paying at no cost. Digital invitations cannot be cancelled once delivered. Printed orders cannot be cancelled once production has begun. See "
                        }
                        <Link href="/refunds/">{"Returns & refunds"}</Link>
                        {"."}
                      </p>
                    </div>
                  </section>
                </div>
              </section>
              <section
                className="fq-topic"
                aria-labelledby="design-rights-heading"
              >
                <header className="fq-side">
                  <span className="ip-ic fq-topic-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6Z"></path>
                      <path d="m9 12 2 2 4-4"></path>
                    </svg>
                  </span>
                  <h2 id="design-rights-heading">
                    {"Rights & responsibilities"}
                  </h2>
                  <p>{"Using our designs and service."}</p>
                </header>
                <div className="ip-document-content">
                  <section
                    className="ip-document-section"
                    id="ip"
                    aria-labelledby="ip-title"
                  >
                    <h3 id="ip-title">{"Design & intellectual property"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "Our designs, artwork, illustrations and motifs remain the intellectual property of Vizha Invites. When you buy an invitation you receive a licence to use your personalised invitation for your own celebration. You may not resell the design or use it for other events or businesses."
                        }
                      </p>
                      <p>
                        {
                          "Any text, photos or logos you add must be yours to use, and you keep ownership of them."
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="liability"
                    aria-labelledby="liability-title"
                  >
                    <h3 id="liability-title">{"Liability"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          'Our service is provided on an "as is" basis. To the extent permitted by law, our total liability for any order is limited to the amount you paid for that order.'
                        }
                      </p>
                    </div>
                  </section>
                  <section
                    className="ip-document-section"
                    id="law"
                    aria-labelledby="law-title"
                  >
                    <h3 id="law-title">{"Governing law"}</h3>
                    <div className="ip-document-copy">
                      <p>
                        {
                          "These terms are governed by the laws of India. Any disputes are subject to the jurisdiction of the courts of "
                        }
                        <mark
                          className="ip-todo"
                          title="Add this in scripts/render-info-pages.py"
                        >
                          {"City, State"}
                        </mark>
                        {"."}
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
