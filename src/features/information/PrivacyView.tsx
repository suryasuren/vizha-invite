import Link from "next/link";

import { SiteShell } from "@/components/site/SiteShell";

export function PrivacyView() {
  return (
    <SiteShell active="/privacy/">
      <main id="main" className="ip" data-info-page="privacy">
        {" "}
        <section className="ip-hero">
          {" "}
          <div className="container">
            {" "}
            <nav className="ip-crumbs" aria-label="Breadcrumb">
              <Link href="/">{"Home"}</Link>
              <span aria-hidden="true">{"/"}</span>
              <span>{"Privacy policy"}</span>
            </nav>{" "}
            <h1>{"Privacy policy"}</h1>{" "}
            <p className="ip-lead">
              {"Your information, how it is handled and the choices you have."}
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
                      "This policy describes the information handled by the current Vizha Invites website, why it is used, and the choices available to you. It distinguishes information kept in your browser from information sent to us or a service provider."
                    }
                  </p>
                  <p>
                    <strong>{"Draft for review."}</strong>
                    {
                      " Contact details marked “sample” are fictional. The legal operator, real contact details, hosting arrangements and retention periods must be confirmed before publication."
                    }
                  </p>
                  <p>{"Last reviewed: 4 November 2026."}</p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="operator"
                aria-labelledby="operator-title"
              >
                <h2 id="operator-title">{"Who this policy covers"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Vizha Invites (“we”, “us” or “our”) provides invitation designs and personalisation previews. This policy explains how information is handled when you browse this website, save or personalise designs, use optional location features, or contact us."
                    }
                  </p>
                  <p>
                    {
                      "It covers our handling of personal information, meaning information that identifies you or another person. It does not govern independent websites, browsers, messaging apps or services you choose to use."
                    }
                  </p>
                  <p>
                    <strong>{"Business address:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Fictional sample; replace before publication"
                    >
                      {
                        "No. 10, Example Street, Bhavani, Erode, Tamil Nadu, India (sample)"
                      }
                    </mark>
                    {". "}
                    <strong>{"Privacy contact:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Fictional sample; replace before publication"
                    >
                      {"privacy@vizha.example (sample)"}
                    </mark>
                    {"."}
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="service-status"
                aria-labelledby="service-status-title"
              >
                <h2 id="service-status-title">{"Services available today"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "You can browse designs, create previews and save a shortlist or working draft in your browser. Email sign-in sends a six-digit code through Resend, valid for five minutes. Verified users can create an account and save their name, email, mobile number, state and WhatsApp number. Signed-in carts and purchase history are stored on our server. Google sign-in is currently disabled. Staging access is limited to approved test email addresses."
                    }
                  </p>
                  <p>
                    {
                      "You can download watermarked invitation proofs and editable project backups. Razorpay Test Mode checkout is available for simulated digital-invitation payments. Selecting Pay sends the selected invitation snapshots and your contact and optional invoice details to our server, where test order records are encrypted. Your name, email, mobile number and payment amount are shared with Razorpay to open its hosted checkout. We do not receive card numbers, CVVs, bank passwords or UPI credentials. Test payments do not charge real money, start live delivery or unlock final downloads."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="collect"
                aria-labelledby="collect-title"
              >
                <h2 id="collect-title">
                  {"Information handled by the website"}
                </h2>
                <div className="ip-document-copy">
                  <p>
                    <strong>{"Information you enter."}</strong>
                    {
                      " The editor uses names, wording, dates, times, venues and other details you enter. Working drafts remain in this browser. When you save an invitation to a signed-in cart or submit it for checkout, its committed snapshot is sent to our server and can include personalised text and artwork. Email sign-in sends your email address and code to our server for verification. We store account profiles and session records; we do not use a sign-in password."
                    }
                  </p>
                  <p>
                    <strong>{"Preferences and activity."}</strong>
                    {
                      " Your saved design identifiers, language choice and optional state suggestion are used locally. Search and filter choices are used to show matching designs; some navigation choices, such as language or design identifiers, can appear in a page URL."
                    }
                  </p>
                  <p>
                    <strong>{"Connection information."}</strong>
                    {
                      " When you access a hosted website, its server receives your IP address and requested page or file. It may also receive browser information and a referring page, depending on your browser settings. Hosting or security logs may retain these details and request times. This is separate from your locally saved invitation wording."
                    }
                  </p>
                  <p>
                    <strong>{"Messages you send us."}</strong>
                    {
                      " If you contact us through a support channel, we receive your contact details, message and any attachments you choose to send. Please include only what is needed and do not send passwords, payment credentials or unnecessary identity documents."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="use"
                aria-labelledby="use-title"
              >
                <h2 id="use-title">{"Purposes and your choices"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "We use information to display and personalise invitation previews, remember your choices, respond to enquiries, maintain the website, investigate misuse and meet applicable legal obligations. Each browser-storage purpose is described below."
                    }
                  </p>
                  <p>
                    {
                      "Optional location access depends on your browser permission. You can decline it and choose a language or state yourself. If we need your consent for a new use of personal information, we will explain that use and ask before starting it. Reading this policy or continuing to browse is not blanket consent to unrelated uses."
                    }
                  </p>
                  <p>
                    {
                      "The current website does not run advertising trackers, behavioural advertising, third-party analytics or automated eligibility decisions. We do not sell your personal information or use invitation wording for advertising or AI-model training."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="cookies"
                aria-labelledby="cookies-title"
              >
                <h2 id="cookies-title">{"Cookies and browser storage"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Necessary HttpOnly cookies maintain your sign-in and payment sessions. Sign-in sessions expire after seven days unless renewed through use; signing out revokes the current session. Saved design shortlists, preferences and working drafts remain browser-local. Signed-in cart snapshots are also saved to your account."
                    }
                  </p>
                  <ul className="privacy-storage-simple">
                    <li>
                      <strong>{"Saved designs:"}</strong>
                      {
                        " Your favourites stay in this browser until you remove them or clear site data."
                      }
                    </li>
                    <li>
                      <strong>{"Personalisation drafts:"}</strong>
                      {
                        " Your names, wording, date, time, venue and age are saved for each design and language until you replace or clear them. Drafts do not expire automatically."
                      }
                    </li>
                    <li>
                      <strong>{"Language preference:"}</strong>
                      {
                        " Your chosen language stays saved until you change or clear it. Without a saved choice, we can use your browser’s language."
                      }
                    </li>
                    <li>
                      <strong>{"State suggestion:"}</strong>
                      {
                        " Your selected or detected state, how it was chosen and when it was saved are used for up to seven days after saving or refreshing. An expired entry may remain stored until replaced or cleared. Precise coordinates are not saved."
                      }
                    </li>
                    <li>
                      <strong>{"Location prompt:"}</strong>
                      {
                        " A record that we have already asked for location lasts for the tab’s session. It may last longer if your browser restores that session."
                      }
                    </li>
                  </ul>
                  <p>
                    <Link href="/privacy/#rights">
                      {"Manage or clear your saved data"}
                    </Link>
                    {
                      ", or use your browser’s site-data settings. Blocking storage may stop drafts and favourites from being saved."
                    }
                  </p>
                  <p>
                    {
                      "Saved designs, personalized cart items, editor drafts, optimised photo copies, uploaded fonts and preferences use local storage; the location-prompt record and guest checkout details (name, email, WhatsApp number, country and region, optional WhatsApp update preference, optional GST invoice details, any printed-card delivery address, and payment preference) use session storage in this tab. Selecting Pay sends a copy of the selected invitations and checkout details to the payment server. A necessary HttpOnly cookie identifies your payment session for up to 30 days; a recent order reference is kept in local storage so payment status can be recovered. Encrypted server records are retained for test-payment reconciliation and are not removed by clearing browser storage. Named studio copies, recovery snapshots and original uploaded photo files use IndexedDB on this device until you remove them or clear this site’s data. Those originals remain on your device; a selected invitation snapshot can include artwork when submitted for test checkout. Removing an item from the cart does not erase its editing draft or an existing server order. Fonts, artwork and state-boundary files are served with this website, without external font or map services."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="location"
                aria-labelledby="location-title"
              >
                <h2 id="location-title">{"Optional location access"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "The site may ask for browser location permission on your first visit in a browsing session when no state is known, or when you choose the location control. If permission has already been granted, a location-derived suggestion may refresh on later visits. A manual language or state choice takes priority."
                    }
                  </p>
                  <p>
                    {
                      "Our code compares the returned coordinates with a local map of Indian state boundaries in your browser. It does not upload or persist precise coordinates; it saves only the matched state, selection method and timestamp. Your browser or operating system may use its own location service under its provider’s privacy policy."
                    }
                  </p>
                  <p>
                    {
                      "Revoke location permission in your browser’s site settings to prevent further location access. Clearing saved Vizha data does not revoke that permission. You can continue browsing and select a state or language manually."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="third-parties"
                aria-labelledby="third-parties-title"
              >
                <h2 id="third-parties-title">
                  {"Sharing and service providers"}
                </h2>
                <div className="ip-document-copy">
                  <p>
                    <strong>{"Website delivery and support."}</strong>
                    {
                      " Hosting providers handle connection information needed to serve the site. Resend receives your email address and sign-in code to deliver verification messages. Razorpay receives the checkout details described above. If you contact us by email or messaging, that service handles the message under its own terms. We limit information shared for our services to what is needed for the stated purpose."
                    }
                  </p>
                  <p>
                    <strong>{"Hosting provider:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Add this in scripts/render-info-pages.py"
                    >
                      {"Hosting provider — to be confirmed"}
                    </mark>
                    {"."}
                  </p>
                  <p>
                    <strong>{"Sharing you initiate."}</strong>
                    {
                      " The shortlist-sharing feature passes design names, occasion and language labels, and a collection link to your device’s share sheet or clipboard. It does not include your personalised draft wording. The recipients and apps you choose control the information you share with them; we cannot remove their copies."
                    }
                  </p>
                  <p>
                    <strong>{"Legal requirements."}</strong>
                    {
                      " We may disclose information we actually hold where required by law, a valid legal request or court order, or where lawfully necessary to address fraud, security threats or legal claims. Locally saved drafts are not available to us merely because they exist in your browser."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="transfers"
                aria-labelledby="transfers-title"
              >
                <h2 id="transfers-title">{"Where information is processed"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Local drafts and preferences are processed in your browser. Connection logs and messages sent to us may be processed where the hosting or communication providers operate. We do not claim that all information remains in India."
                    }
                  </p>
                  <p>
                    <strong>
                      {"Hosting and support processing locations:"}
                    </strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Add this in scripts/render-info-pages.py"
                    >
                      {"Processing countries — to be confirmed"}
                    </mark>
                    {"."}
                  </p>
                  <p>
                    {
                      "Where we arrange processing outside India, we must meet the transfer requirements that apply at that time. An independent app you select for sharing or messaging also has its own processing locations and privacy practices."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="security"
                aria-labelledby="security-title"
              >
                <h2 id="security-title">{"Security and shared devices"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "The current editor limits server-side exposure by keeping drafts in your browser. Browser storage is not a password-protected vault: someone with access to the same device and browser profile may be able to view your drafts and saved choices. Clear site data after using a shared device and keep your browser and device secure."
                    }
                  </p>
                  <p>
                    {
                      "No website, transmission or storage system can be guaranteed completely secure. If a security incident involves personal information under our control, we will investigate and take appropriate action, including notifications where required by applicable law. Report suspected exposure through the privacy contact below; do not include passwords or unnecessary sensitive details."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="retention"
                aria-labelledby="retention-title"
              >
                <h2 id="retention-title">{"How long information is kept"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "The browser-storage periods are listed above. Removing a design from your shortlist does not also erase its personalisation draft. Local drafts have no automatic expiry, and clearing them is not reversible through a Vizha account. Your browser may independently remove site data."
                    }
                  </p>
                  <p>
                    {
                      "For information sent to us or recorded by our providers, retention depends on its purpose, the time needed to resolve an enquiry or dispute, and applicable legal obligations. Information should be deleted or anonymised once no longer needed, unless a lawful retention requirement applies."
                    }
                  </p>
                  <p>
                    <strong>{"Server logs:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Add this in scripts/render-info-pages.py"
                    >
                      {"Server-log retention period — to be confirmed"}
                    </mark>
                    {". "}
                    <strong>{"Support records:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Add this in scripts/render-info-pages.py"
                    >
                      {"Support-record retention period — to be confirmed"}
                    </mark>
                    {"."}
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="children"
                aria-labelledby="children-title"
              >
                <h2 id="children-title">
                  {"Children and other people’s information"}
                </h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "Vizha Invites is intended for adults arranging celebrations. A birthday or family invitation may include a child’s name or age. Only include another person’s information when you have the necessary permission or authority; for a child, a parent or lawful guardian should make that decision."
                    }
                  </p>
                  <p>
                    {
                      "The current editor keeps these details in your browser. Please avoid unnecessary private details and use the privacy contact if you believe a child’s information has been sent to us improperly. Before adding a feature that collects children’s personal information on our servers, we must put in place the parental-consent and other safeguards required by applicable law."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="rights"
                aria-labelledby="rights-title"
              >
                <h2 id="rights-title">{"Your controls and requests"}</h2>
                <div className="ip-document-copy">
                  <p>
                    <strong>{"On this browser."}</strong>
                    {
                      " Edit your wording in the invitation editor, change your language or state preference, or remove saved designs. The button below clears Vizha’s saved designs, drafts, project copies, recovery snapshots, original uploads, preferences and location-prompt record for this website in this browser profile. Refresh other open Vizha tabs afterwards."
                    }
                  </p>
                  <div className="ip-clear">
                    <button
                      type="button"
                      className="ip-btn ip-btn-clear"
                      data-clear-local=""
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"></path>
                      </svg>
                      {" Clear Vizha data in this browser"}
                    </button>
                    <p
                      className="ip-clear-status"
                      role="status"
                      aria-live="polite"
                    ></p>
                  </div>
                  <p>
                    {
                      "This does not delete information from another browser, server logs, support messages or copies shared with others. It also does not change browser location permissions. Contact us separately about information we hold."
                    }
                  </p>
                  <p>
                    <strong>{"Requests to us."}</strong>
                    {" Write to "}
                    <mark
                      className="ip-todo"
                      title="Fictional sample; replace before publication"
                    >
                      {"privacy@vizha.example (sample)"}
                    </mark>
                    {
                      " to request access to, correction of or deletion of information we hold about you, or to withdraw consent for a consent-based use. Tell us which information or interaction your request concerns and how to reply. We may ask for proportionate information to verify your identity; do not send identity documents unless specifically needed."
                    }
                  </p>
                  <p>
                    {
                      "We will handle requests under the laws that apply to the relevant processing. Where a request is limited by a legal obligation, another person’s rights or information we do not hold, we will explain the limitation. Withdrawing consent does not change the lawfulness of earlier processing and may affect a feature that needs that information."
                    }
                  </p>
                  <p>
                    {
                      "Rights under India’s Digital Personal Data Protection Act, 2023, including applicable access, correction, erasure, grievance and nomination rights, apply as their provisions come into force and to the processing they cover. You may also have rights under other laws applicable to you."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="grievance"
                aria-labelledby="grievance-title"
              >
                <h2 id="grievance-title">{"Privacy contact and complaints"}</h2>
                <div className="ip-document-copy">
                  <p>
                    <strong>{"Trading name:"}</strong>
                    {" Vizha Invites."}
                    <br />
                    <strong>{"Privacy enquiries:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Fictional sample; replace before publication"
                    >
                      {"privacy@vizha.example (sample)"}
                    </mark>
                    <br />
                    <strong>{"Grievance contact:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Fictional sample; replace before publication"
                    >
                      {"Arun Kumar (sample)"}
                    </mark>
                    <br />
                    <strong>{"Grievance email:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Fictional sample; replace before publication"
                    >
                      {"grievance@vizha.example (sample)"}
                    </mark>
                    <br />
                    <strong>{"Postal address:"}</strong>{" "}
                    <mark
                      className="ip-todo"
                      title="Fictional sample; replace before publication"
                    >
                      {
                        "No. 10, Example Street, Bhavani, Erode, Tamil Nadu, India (sample)"
                      }
                    </mark>
                  </p>
                  <p>
                    {
                      "Describe the issue, the information concerned and any earlier correspondence. We will review your complaint and respond within the period required by applicable law. You may approach the appropriate authority where a legal complaint mechanism is available; any complaint to the Data Protection Board of India is subject to the relevant provisions being in force and applicable, including the requirement to first use our grievance process where prescribed."
                    }
                  </p>
                </div>
              </section>
              <section
                className="ip-document-section"
                id="updates"
                aria-labelledby="updates-title"
              >
                <h2 id="updates-title">{"Changes to this policy"}</h2>
                <div className="ip-document-copy">
                  <p>
                    {
                      "We will update this page when our services, information handling or applicable requirements change, and revise the date below. Material changes will be brought to your attention through an appropriate website notice or other available channel. Where a new purpose requires consent, we will ask for it rather than treating a policy update as consent."
                    }
                  </p>
                  <p>
                    {"For help using the current website, visit "}
                    <Link href="/help/">{"Questions & answers"}</Link>
                    {
                      ". This privacy policy explains information handling; order and refund conditions are described separately in the relevant policies."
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
