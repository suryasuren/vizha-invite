# Help pages: shared Questions & answers theme

Keep the approved Help theme: burgundy header, cream background, topic icons, topic columns, fonts and responsive spacing. About uses narrative sections; policy pages use descriptive headings and open document text. Only Questions & answers uses answer cards.

- [x] About Vizha: story, designs, languages and family shortlisting in open narrative sections.
- [x] Shipping & delivery: policy overview, digital delivery, printed cards and receiving an order.
- [x] Returns & refunds: changes, cancellations, issues and refund requests.
- [x] Terms & conditions: using Vizha, orders, approvals, rights and responsibilities.
- [x] Privacy policy: information use, browser storage, data handling and user controls.
- [x] Replace question headings, quotation marks and answer-card boxes with descriptive document sections.
- [x] Remove the separate guide layouts, tabs and their unused styles/scripts.
- [x] Keep the previously removed availability banner off About.
- [x] Preserve the 22 Shipping, Refunds and Terms clauses; Privacy was subsequently rewritten at the user’s request. Existing privacy anchor IDs remain available.
- [x] Preserve the approved Questions & answers HTML byte-for-byte.
- [x] Compare shared header and topic styles at 1440, 768, 390 and 320 pixels: exact matches across all five pages.
- [x] Verify responsive layouts: no horizontal overflow, broken images, missing internal anchors or browser exceptions.
- [x] Verify all five distinct content-link destinations return HTTP 200.
- [x] Verify privacy clearing honours cancellation and preserves unrelated storage in a disposable browser profile.
- [x] Review desktop and mobile screenshots and run the production build.

Validation script: `ui-checks/help-redesign/verify.mjs`.
Section markers on About and policy pages use contextual icons instead of step numbers; Questions & answers retains its approved numbering.

Current screenshots and results: `ui-checks/help-redesign/document-theme/`.
The earlier `final/` and `faq-theme/` screenshots document superseded designs.

Shipping, Refunds and Terms business placeholders remain unchanged. Privacy uses clearly labelled fictional contact details requested by the user, with reserved .example email addresses. Hosting, processing locations and retention periods remain explicitly unconfirmed.


## Privacy content revision — 4 November 2026

- [x] Audit the editor, login preview, shortlist sharing, local/session storage, location requests and local server.
- [x] Replace the short privacy draft with coverage of current services, collection, purposes, storage, location, sharing, processing locations, security, retention, children, rights, complaints and changes.
- [x] Correct the seven-day state suggestion description: expiry stops use but does not itself delete the stored entry.
- [x] Describe automatic location prompts and refreshes where permission was already granted, and distinguish browser-provider location processing.
- [x] Remove unsupported payment-provider and complaint-response promises; distinguish current features from future services.
- [x] Label fictional contact details and the policy’s draft status. Do not invent vendors, operational controls or production retention periods.
- [x] Verify privacy controls, login-preview network behavior, responsive layouts, internal links and production build.
- [x] Confirm the other five Help page HTML files are unchanged by this privacy revision.
- [ ] Before publication: confirm the legal operator, replace sample contacts, verify hosting/support providers and countries, and set actual retention periods.
- [ ] Before publication: obtain legal review of applicability, complaint handling and operational privacy measures; a policy alone does not establish compliance.

Primary references reviewed:
- [MeitY DPDP Rules, 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf): notice content and rights procedures, subject to the Rules’ phased commencement.
- [MeitY commencement notification G.S.R. 843(E)](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf): provisions commence in stages; substantive notice/rights provisions are not all effective on this review date.

Privacy-specific screenshots and network/storage verification: `ui-checks/privacy-policy/`.
The network check covers the local privacy and login preview journeys, not a production hosting audit.

Privacy now uses a full-width sequential document: the left topic column and its decorative icons are removed. All policy content and section anchors are retained.

Browser storage now uses a visual summary and five labelled rows with visible retention information, replacing the dense table. The Manage saved data link reaches #rights by keyboard. Reviewed at 1440, 768, 390 and 320 pixels; all other privacy sections remain unchanged. Screenshots: `ui-checks/privacy-policy/storage-design/`.

Latest storage presentation: a brief introduction, five plain bullet points and an inline data-controls link. Removed the visual summary, icons and retention columns at the user’s request. Desktop/mobile screenshots: `ui-checks/privacy-policy/storage-simple-*.png`.

About now uses five full-width, sequential story sections, with no left topic column. It includes the confirmed Bhavani, Erode location, clearer heading hierarchy, fine dividers and collection/help links. Verified at 1440, 768, 390 and 320 pixels; other Help pages unchanged. Screenshots: `ui-checks/help-redesign/about-single-column-*.png`.

Shipping & delivery now uses the same compact single-column reading layout as About. All seven policy clauses, availability notice and contact/help sections remain intact. Desktop and mobile verified.
