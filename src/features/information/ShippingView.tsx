import Link from "next/link";

import { SiteShell } from "@/components/site/SiteShell";

export function ShippingView() {
  return (
    <SiteShell active="/shipping/">
      <main id="main" className="ip" data-info-page="shipping">
        {" "}
        <section className="ip-hero">
          {" "}
          <div className="container">
            {" "}
            <nav className="ip-crumbs" aria-label="Breadcrumb">
              <Link href="/">{"Home"}</Link>
              <span aria-hidden="true">{"/"}</span>
              <span>{"Shipping & delivery"}</span>
            </nav>{" "}
            <h1>{"Shipping & delivery"}</h1>{" "}
            <p className="ip-lead">
              {
                "How your invitation reaches you: by email for e-invitations, and by courier for printed cards."
              }
            </p>{" "}
          </div>{" "}
        </section>
        <section className="ip-body ip-document">
          <div className="container fq-wrap">
            <div className="ip-document-list">
              <section
                className="ip-document-section"
                id="policy-scope"
                aria-labelledby="policy-scope-title"
              >
                <h2 id="policy-scope-title">{"Scope"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "How and when your invitations are delivered, digitally and, for printed cards, across India."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="policy-availability"
                aria-labelledby="policy-availability-title"
              >
                <h2 id="policy-availability-title">{"Current availability"}</h2>
                <div className="ip-document-copy">
                  <p className="lg-soon">
                    <b>{"Opening soon."}</b>
                    {
                      " E-invitation checkout currently uses Razorpay Test Mode. Test payments do not start delivery. Live delivery and printed cards are planned; the delivery terms below apply once those services are available."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="digital"
                aria-labelledby="digital-title"
              >
                <h2 id="digital-title">{"Digital delivery"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "E-invitations involve no physical shipment. Your finished invitation is sent to the email address you give at checkout as soon as payment succeeds, and always within 24 hours."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="approval"
                aria-labelledby="approval-title"
              >
                <h2 id="approval-title">{"Dispatch after proof approval"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Printed cards go into production only after you approve your final proof, so nothing is printed until it is exactly right."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="timelines"
                aria-labelledby="timelines-title"
              >
                <h2 id="timelines-title">{"Timelines"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Production begins once you approve the proof. Before printing, we confirm production and delivery dates with you based on quantity and destination. Tell us your event date and we will tell you honestly whether we can meet it."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="charges"
                aria-labelledby="charges-title"
              >
                <h2 id="charges-title">{"Shipping charges"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Shipping for printed cards is quoted with your order, based on quantity and delivery pincode. Ask us for an estimate before you order and we will confirm it in writing."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="areas"
                aria-labelledby="areas-title"
              >
                <h2 id="areas-title">{"Serviceable areas"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "We deliver printed cards across India. Remote pincodes may take longer, and we will contact you if there is any problem with your address."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="tracking"
                aria-labelledby="tracking-title"
              >
                <h2 id="tracking-title">{"Courier partners & tracking"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Printed orders are sent by courier. We share dispatch and tracking details with you as soon as your parcel leaves us."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="delays"
                aria-labelledby="delays-title"
              >
                <h2 id="delays-title">{"Delays"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Festival rushes, weather and other events outside our control can occasionally cause delays. We will always keep you informed if your order is affected."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="policy-contact"
                aria-labelledby="policy-contact-title"
              >
                <h2 id="policy-contact-title">{"Contact us"}</h2>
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
                <h2 id="common-questions-title">{"Invitation help"}</h2>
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
            <p className="fq-policy-updated">
              {"Last updated 4 November 2026"}
            </p>
          </div>
        </section>{" "}
      </main>
    </SiteShell>
  );
}
