# Screen and component inventory

Evidence is from local production builds and disposable browser profiles. PASS is limited to the named test and its recorded conditions. FAIL means the stated check failed. NOT TESTED means no verification. BLOCKED means the stated environment or service is unavailable. **Overall release sign-off: BLOCKED.** Physical devices and field P75 data are unavailable; remaining failures are listed separately.

## Routes and screens

| Route | Source | Structural components | Static controls | Audited widths | Route smoke status |
| --- | --- | --- | --- | --- | --- |
| / | index.html | 21 | 68 | 1440, 390 | PASS/PASS |
| /e-invitations.html | e-invitations.html | 19 | 151 | 1440, 390 | PASS/PASS |
| /login/ | login/index.html | 12 | 14 | 1440, 390 | PASS/PASS |
| /account/ | account/index.html | 14 | 33 | 1440, 390 | PASS/PASS |
| /studio/ | studio/index.html | 14 | 32 | 1440, 390 | PASS/PASS |
| /help/ | help/index.html | 24 | 39 | 1440, 390 | PASS/PASS |
| /about/ | about/index.html | 19 | 39 | 1440, 390 | PASS/PASS |
| /printing/ | printing/index.html | 0 | 1 | 1440, 390 | PASS/PASS |
| /privacy/ | privacy/index.html | 30 | 40 | 1440, 390 | PASS/PASS |
| /shipping/ | shipping/index.html | 25 | 38 | 1440, 390 | PASS/PASS |
| /refunds/ | refunds/index.html | 34 | 38 | 1440, 390 | PASS/PASS |
| /terms/ | terms/index.html | 36 | 40 | 1440, 390 | PASS/PASS |

`/printing/` is an existing meta-refresh alias to `/shipping/`, not an independent functional screen. Account hash subviews: overview, saved, invitations, orders, settings. Studio query states: current 33 design IDs × six languages; no claim that all edit combinations were tested. Search/preview/language/format dialogs are dynamic states of their host pages.

## Reusable modules

| Module | Owned components | Verification |
| --- | --- | --- |
| account/account.js | Overview, saved, invitations, orders, settings; remove/undo, preferences, catalogue loading/retry. | See named suite records; unexercised controls NOT TESTED |
| app.js | Header, navigation drawer, search dialog, shortlist, invitation preview and language tabs, language/state settings, theme/finder dialogs, catalogue cards/occasion tabs, featured rail, toast, loading/error/empty states. | See named suite records; unexercised controls NOT TESTED |
| assets/info-pages.js | Policy table of contents, clear-local-data action; legacy FAQ filter/about rotator are not instantiated in current markup. | See named suite records; unexercised controls NOT TESTED |
| assets/invitation-preview.js | Six-language sample wording. | See named suite records; unexercised controls NOT TESTED |
| assets/invitation-typography.js | Per-template typography lookup. | See named suite records; unexercised controls NOT TESTED |
| assets/language-preferences.js | Browser language/state storage, geolocation and polygon lookup. | See named suite records; unexercised controls NOT TESTED |
| assets/nav-location.js | Header state chip and session prompt guard. | See named suite records; unexercised controls NOT TESTED |
| assets/network.js | Deduplicated bounded GET/body requests and failure recovery. | See named suite records; unexercised controls NOT TESTED |
| assets/performance.js | Official Web Vitals, bounded diagnostics and opt-in same-origin reporting. | See named suite records; unexercised controls NOT TESTED |
| assets/select-enhance.js | State and language listboxes, typeahead, pointer selection, keyboard navigation and nested Escape. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-advanced.js | Page/project management, imported files, clipboard, grouping/alignment, colour tools, drawing and confirmation dialogs. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-artwork.js | Artwork categories/search, favourites, incremental results, loading/error/retry. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-document.js | Document validation, template/layer rendering, browser draft storage. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-dom.js | Keyed DOM patching and preservation of input focus/selection. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-export.js | Proof PNG/JPEG/PDF, image/font embedding, QR scan verification and download dialog. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-inspector-controls.js | Inspector inputs, font picker and formatting controls. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-inspector.js | Selection inspector sections, contextual controls and toolbar. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-qr.js | QR payload validation, generation and appearance options. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-text.js | Text styles, wording, case, effects and text layout tools. | See named suite records; unexercised controls NOT TESTED |
| assets/studio-tools.js | Photo upload/library, crop/frame controls, QR forms, decorative elements. | See named suite records; unexercised controls NOT TESTED |
| assets/studio.js | Editor canvas, layer list, inspector, zoom, selection, drag/resize, undo/redo, autosave, language switching and preview. | See named suite records; unexercised controls NOT TESTED |
| assets/vendor/jsQR.js | Vendored encoder/decoder or Web Vitals library | See named suite records; unexercised controls NOT TESTED |
| assets/vendor/qrcode-generator.js | Vendored encoder/decoder or Web Vitals library | See named suite records; unexercised controls NOT TESTED |
| login/login.js | Login/create tabs, email/code validation, preview completion and resend cooldown. | See named suite records; unexercised controls NOT TESTED |

## Every static interactive element

Source lines and attributes below identify each element, including initially hidden ones. Discovery does not constitute a passing interaction test. Runtime labels and dynamically generated controls are also retained in `performance-results/{baseline,optimized}/report.json` and `source-inventory.json`.

### /

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 31 | a | href=#main | NOT TESTED individually; see route/component test evidence |
| 58 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 61 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 62 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 62 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 62 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 62 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 63 | button | data-open=saved; aria-label=Saved invitations | NOT TESTED individually; see route/component test evidence |
| 63 | a | href=/login/; aria-label=Log in to your account | NOT TESTED individually; see route/component test evidence |
| 63 | a | href=#collection; data-info=cart; aria-label=Shopping bag | NOT TESTED individually; see route/component test evidence |
| 63 | button | type=button; data-info=language; data-nav-location=None; aria-label=Your location: Tamil Nadu. Change state or language | NOT TESTED individually; see route/component test evidence |
| 63 | button | type=button; aria-label=Open navigation | NOT TESTED individually; see route/component test evidence |
| 66 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 66 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 66 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 81 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 87 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 88 | a | href=#invitation-steps | NOT TESTED individually; see route/component test evidence |
| 98 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=engagement | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=birthday | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=baby-shower | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=housewarming | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=ear-piercing | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=naming | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html?occasion=manjal-neerattu-vizha | NOT TESTED individually; see route/component test evidence |
| 104 | a | id=featured-see-all; href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 105 | button | type=button; data-home-occasion=all | NOT TESTED individually; see route/component test evidence |
| 105 | button | type=button; data-home-occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 105 | button | type=button; data-home-occasion=engagement | NOT TESTED individually; see route/component test evidence |
| 105 | button | type=button; data-home-occasion=celebrations | NOT TESTED individually; see route/component test evidence |
| 105 | button | type=button; data-rail-prev=None; aria-label=Previous design | NOT TESTED individually; see route/component test evidence |
| 106 | button | type=button; data-rail-next=None; aria-label=Next design | NOT TESTED individually; see route/component test evidence |
| 123 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 134 | button | type=button; data-open=saved | NOT TESTED individually; see route/component test evidence |
| 141 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 141 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 142 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 142 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 142 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 142 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 142 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 142 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 143 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 143 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 143 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 143 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 144 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 144 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 144 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 144 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 144 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 144 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 146 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 146 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 146 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 148 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 149 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 149 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

### /e-invitations.html

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 27 | a | href=#main | NOT TESTED individually; see route/component test evidence |
| 56 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 59 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 60 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 60 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 60 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 60 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 61 | button | data-open=saved; aria-label=Saved invitations | NOT TESTED individually; see route/component test evidence |
| 61 | a | href=/login/; aria-label=Log in to your account | NOT TESTED individually; see route/component test evidence |
| 61 | a | href=#collection; data-info=cart; aria-label=Shopping bag | NOT TESTED individually; see route/component test evidence |
| 61 | button | type=button; data-info=language; data-nav-location=None; aria-label=Your location: Tamil Nadu. Change state or language | NOT TESTED individually; see route/component test evidence |
| 61 | button | type=button; aria-label=Open navigation | NOT TESTED individually; see route/component test evidence |
| 64 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 64 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 64 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 79 | button | id=tab-all; role=tab; data-filter=all | NOT TESTED individually; see route/component test evidence |
| 80 | button | id=tab-wedding; role=tab; data-filter=wedding | NOT TESTED individually; see route/component test evidence |
| 81 | button | id=tab-engagement; role=tab; data-filter=engagement | NOT TESTED individually; see route/component test evidence |
| 82 | button | id=tab-celebrations; role=tab; data-filter=celebrations | NOT TESTED individually; see route/component test evidence |
| 89 | a | href=/studio/?design=1105; data-preview=1105; aria-label=Preview A Chettinad Promise | NOT TESTED individually; see route/component test evidence |
| 89 | a | href=/studio/?design=1105; data-preview=1105; aria-label=Preview A Chettinad Promise | NOT TESTED individually; see route/component test evidence |
| 89 | button | type=button; data-save=1105; aria-label=Save A Chettinad Promise | NOT TESTED individually; see route/component test evidence |
| 90 | a | href=/studio/?design=1201; data-preview=1201; aria-label=Preview Murugan · Peacock Grace | NOT TESTED individually; see route/component test evidence |
| 90 | a | href=/studio/?design=1201; data-preview=1201; aria-label=Preview Murugan · Peacock Grace | NOT TESTED individually; see route/component test evidence |
| 90 | button | type=button; data-save=1201; aria-label=Save Murugan · Peacock Grace | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/studio/?design=1205; data-preview=1205; aria-label=Preview Shiva · Kailash Dawn | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/studio/?design=1205; data-preview=1205; aria-label=Preview Shiva · Kailash Dawn | NOT TESTED individually; see route/component test evidence |
| 91 | button | type=button; data-save=1205; aria-label=Save Shiva · Kailash Dawn | NOT TESTED individually; see route/component test evidence |
| 92 | a | href=/studio/?design=1207; data-preview=1207; aria-label=Preview Shiva & Parvati · Lotus Blessings | NOT TESTED individually; see route/component test evidence |
| 92 | a | href=/studio/?design=1207; data-preview=1207; aria-label=Preview Shiva & Parvati · Lotus Blessings | NOT TESTED individually; see route/component test evidence |
| 92 | button | type=button; data-save=1207; aria-label=Save Shiva & Parvati · Lotus Blessings | NOT TESTED individually; see route/component test evidence |
| 93 | a | href=/studio/?design=1215; data-preview=1215; aria-label=Preview Krishna · Flute in the Garden | NOT TESTED individually; see route/component test evidence |
| 93 | a | href=/studio/?design=1215; data-preview=1215; aria-label=Preview Krishna · Flute in the Garden | NOT TESTED individually; see route/component test evidence |
| 93 | button | type=button; data-save=1215; aria-label=Save Krishna · Flute in the Garden | NOT TESTED individually; see route/component test evidence |
| 94 | a | href=/studio/?design=1216; data-preview=1216; aria-label=Preview Little Krishna · Butter & Blooms | NOT TESTED individually; see route/component test evidence |
| 94 | a | href=/studio/?design=1216; data-preview=1216; aria-label=Preview Little Krishna · Butter & Blooms | NOT TESTED individually; see route/component test evidence |
| 94 | button | type=button; data-save=1216; aria-label=Save Little Krishna · Butter & Blooms | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/studio/?design=1102; data-preview=1102; aria-label=Preview Banana Leaf Blessings | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/studio/?design=1102; data-preview=1102; aria-label=Preview Banana Leaf Blessings | NOT TESTED individually; see route/component test evidence |
| 95 | button | type=button; data-save=1102; aria-label=Save Banana Leaf Blessings | NOT TESTED individually; see route/component test evidence |
| 96 | a | href=/studio/?design=1010; data-preview=1010; aria-label=Preview Kannada Jasmine Wedding | NOT TESTED individually; see route/component test evidence |
| 96 | a | href=/studio/?design=1010; data-preview=1010; aria-label=Preview Kannada Jasmine Wedding | NOT TESTED individually; see route/component test evidence |
| 96 | button | type=button; data-save=1010; aria-label=Save Kannada Jasmine Wedding | NOT TESTED individually; see route/component test evidence |
| 97 | a | href=/studio/?design=1008; data-preview=1008; aria-label=Preview Welcome Home | NOT TESTED individually; see route/component test evidence |
| 97 | a | href=/studio/?design=1008; data-preview=1008; aria-label=Preview Welcome Home | NOT TESTED individually; see route/component test evidence |
| 97 | button | type=button; data-save=1008; aria-label=Save Welcome Home | NOT TESTED individually; see route/component test evidence |
| 98 | a | href=/studio/?design=1006; data-preview=1006; aria-label=Preview An Evening in Bloom | NOT TESTED individually; see route/component test evidence |
| 98 | a | href=/studio/?design=1006; data-preview=1006; aria-label=Preview An Evening in Bloom | NOT TESTED individually; see route/component test evidence |
| 98 | button | type=button; data-save=1006; aria-label=Save An Evening in Bloom | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/studio/?design=1203; data-preview=1203; aria-label=Preview Murugan & Valli · Garden Vows | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/studio/?design=1203; data-preview=1203; aria-label=Preview Murugan & Valli · Garden Vows | NOT TESTED individually; see route/component test evidence |
| 99 | button | type=button; data-save=1203; aria-label=Save Murugan & Valli · Garden Vows | NOT TESTED individually; see route/component test evidence |
| 100 | a | href=/studio/?design=1209; data-preview=1209; aria-label=Preview Little Murugan · Lotus Morning | NOT TESTED individually; see route/component test evidence |
| 100 | a | href=/studio/?design=1209; data-preview=1209; aria-label=Preview Little Murugan · Lotus Morning | NOT TESTED individually; see route/component test evidence |
| 100 | button | type=button; data-save=1209; aria-label=Save Little Murugan · Lotus Morning | NOT TESTED individually; see route/component test evidence |
| 101 | a | href=/studio/?design=1211; data-preview=1211; aria-label=Preview Little Shiva & Parvati · Garden Joy | NOT TESTED individually; see route/component test evidence |
| 101 | a | href=/studio/?design=1211; data-preview=1211; aria-label=Preview Little Shiva & Parvati · Garden Joy | NOT TESTED individually; see route/component test evidence |
| 101 | button | type=button; data-save=1211; aria-label=Save Little Shiva & Parvati · Garden Joy | NOT TESTED individually; see route/component test evidence |
| 102 | a | href=/studio/?design=1217; data-preview=1217; aria-label=Preview Christian · Lily Chapel | NOT TESTED individually; see route/component test evidence |
| 102 | a | href=/studio/?design=1217; data-preview=1217; aria-label=Preview Christian · Lily Chapel | NOT TESTED individually; see route/component test evidence |
| 102 | button | type=button; data-save=1217; aria-label=Save Christian · Lily Chapel | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/studio/?design=1202; data-preview=1202; aria-label=Preview Murugan · Vel Blessings | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/studio/?design=1202; data-preview=1202; aria-label=Preview Murugan · Vel Blessings | NOT TESTED individually; see route/component test evidence |
| 103 | button | type=button; data-save=1202; aria-label=Save Murugan · Vel Blessings | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/studio/?design=1208; data-preview=1208; aria-label=Preview Shiva & Parvati · Ivory Union | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/studio/?design=1208; data-preview=1208; aria-label=Preview Shiva & Parvati · Ivory Union | NOT TESTED individually; see route/component test evidence |
| 104 | button | type=button; data-save=1208; aria-label=Save Shiva & Parvati · Ivory Union | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/studio/?design=1212; data-preview=1212; aria-label=Preview Little Shiva & Parvati · Mountain Clouds | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/studio/?design=1212; data-preview=1212; aria-label=Preview Little Shiva & Parvati · Mountain Clouds | NOT TESTED individually; see route/component test evidence |
| 105 | button | type=button; data-save=1212; aria-label=Save Little Shiva & Parvati · Mountain Clouds | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/studio/?design=1101; data-preview=1101; aria-label=Preview Gopuram at Dawn | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/studio/?design=1101; data-preview=1101; aria-label=Preview Gopuram at Dawn | NOT TESTED individually; see route/component test evidence |
| 106 | button | type=button; data-save=1101; aria-label=Save Gopuram at Dawn | NOT TESTED individually; see route/component test evidence |
| 107 | a | href=/studio/?design=1213; data-preview=1213; aria-label=Preview Temple Courtyard · Morning Light | NOT TESTED individually; see route/component test evidence |
| 107 | a | href=/studio/?design=1213; data-preview=1213; aria-label=Preview Temple Courtyard · Morning Light | NOT TESTED individually; see route/component test evidence |
| 107 | button | type=button; data-save=1213; aria-label=Save Temple Courtyard · Morning Light | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/studio/?design=1204; data-preview=1204; aria-label=Preview Murugan & Valli · Golden Mandapam | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/studio/?design=1204; data-preview=1204; aria-label=Preview Murugan & Valli · Golden Mandapam | NOT TESTED individually; see route/component test evidence |
| 108 | button | type=button; data-save=1204; aria-label=Save Murugan & Valli · Golden Mandapam | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=/studio/?design=1206; data-preview=1206; aria-label=Preview Shiva · Sacred Bells | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=/studio/?design=1206; data-preview=1206; aria-label=Preview Shiva · Sacred Bells | NOT TESTED individually; see route/component test evidence |
| 109 | button | type=button; data-save=1206; aria-label=Save Shiva · Sacred Bells | NOT TESTED individually; see route/component test evidence |
| 110 | a | href=/studio/?design=1214; data-preview=1214; aria-label=Preview Temple Tank · Evening Lamps | NOT TESTED individually; see route/component test evidence |
| 110 | a | href=/studio/?design=1214; data-preview=1214; aria-label=Preview Temple Tank · Evening Lamps | NOT TESTED individually; see route/component test evidence |
| 110 | button | type=button; data-save=1214; aria-label=Save Temple Tank · Evening Lamps | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/studio/?design=1218; data-preview=1218; aria-label=Preview Christian · Cross & Roses | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/studio/?design=1218; data-preview=1218; aria-label=Preview Christian · Cross & Roses | NOT TESTED individually; see route/component test evidence |
| 111 | button | type=button; data-save=1218; aria-label=Save Christian · Cross & Roses | NOT TESTED individually; see route/component test evidence |
| 112 | a | href=/studio/?design=1220; data-preview=1220; aria-label=Preview Nikah · Moonlit Garden | NOT TESTED individually; see route/component test evidence |
| 112 | a | href=/studio/?design=1220; data-preview=1220; aria-label=Preview Nikah · Moonlit Garden | NOT TESTED individually; see route/component test evidence |
| 112 | button | type=button; data-save=1220; aria-label=Save Nikah · Moonlit Garden | NOT TESTED individually; see route/component test evidence |
| 113 | a | href=/studio/?design=1106; data-preview=1106; aria-label=Preview Little Murugan’s Birthday | NOT TESTED individually; see route/component test evidence |
| 113 | a | href=/studio/?design=1106; data-preview=1106; aria-label=Preview Little Murugan’s Birthday | NOT TESTED individually; see route/component test evidence |
| 113 | button | type=button; data-save=1106; aria-label=Save Little Murugan’s Birthday | NOT TESTED individually; see route/component test evidence |
| 114 | a | href=/studio/?design=1103; data-preview=1103; aria-label=Preview Together on the Oonjal | NOT TESTED individually; see route/component test evidence |
| 114 | a | href=/studio/?design=1103; data-preview=1103; aria-label=Preview Together on the Oonjal | NOT TESTED individually; see route/component test evidence |
| 114 | button | type=button; data-save=1103; aria-label=Save Together on the Oonjal | NOT TESTED individually; see route/component test evidence |
| 115 | a | href=/studio/?design=1104; data-preview=1104; aria-label=Preview Around the Sacred Fire | NOT TESTED individually; see route/component test evidence |
| 115 | a | href=/studio/?design=1104; data-preview=1104; aria-label=Preview Around the Sacred Fire | NOT TESTED individually; see route/component test evidence |
| 115 | button | type=button; data-save=1104; aria-label=Save Around the Sacred Fire | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=/studio/?design=1107; data-preview=1107; aria-label=Preview Our Little Rose | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=/studio/?design=1107; data-preview=1107; aria-label=Preview Our Little Rose | NOT TESTED individually; see route/component test evidence |
| 116 | button | type=button; data-save=1107; aria-label=Save Our Little Rose | NOT TESTED individually; see route/component test evidence |
| 117 | a | href=/studio/?design=1219; data-preview=1219; aria-label=Preview Nikah · Emerald Courtyard | NOT TESTED individually; see route/component test evidence |
| 117 | a | href=/studio/?design=1219; data-preview=1219; aria-label=Preview Nikah · Emerald Courtyard | NOT TESTED individually; see route/component test evidence |
| 117 | button | type=button; data-save=1219; aria-label=Save Nikah · Emerald Courtyard | NOT TESTED individually; see route/component test evidence |
| 118 | a | href=/studio/?design=1210; data-preview=1210; aria-label=Preview Little Murugan · Hilltop Joy | NOT TESTED individually; see route/component test evidence |
| 118 | a | href=/studio/?design=1210; data-preview=1210; aria-label=Preview Little Murugan · Hilltop Joy | NOT TESTED individually; see route/component test evidence |
| 118 | button | type=button; data-save=1210; aria-label=Save Little Murugan · Hilltop Joy | NOT TESTED individually; see route/component test evidence |
| 119 | a | href=/studio/?design=1108; data-preview=1108; aria-label=Preview One Wonderful Adventure | NOT TESTED individually; see route/component test evidence |
| 119 | a | href=/studio/?design=1108; data-preview=1108; aria-label=Preview One Wonderful Adventure | NOT TESTED individually; see route/component test evidence |
| 119 | button | type=button; data-save=1108; aria-label=Save One Wonderful Adventure | NOT TESTED individually; see route/component test evidence |
| 120 | a | href=/studio/?design=1002; data-preview=1002; aria-label=Preview The Royal Mandap | NOT TESTED individually; see route/component test evidence |
| 120 | a | href=/studio/?design=1002; data-preview=1002; aria-label=Preview The Royal Mandap | NOT TESTED individually; see route/component test evidence |
| 120 | button | type=button; data-save=1002; aria-label=Save The Royal Mandap | NOT TESTED individually; see route/component test evidence |
| 121 | a | href=/studio/?design=1007; data-preview=1007; aria-label=Preview Our Little Bloom | NOT TESTED individually; see route/component test evidence |
| 121 | a | href=/studio/?design=1007; data-preview=1007; aria-label=Preview Our Little Bloom | NOT TESTED individually; see route/component test evidence |
| 121 | button | type=button; data-save=1007; aria-label=Save Our Little Bloom | NOT TESTED individually; see route/component test evidence |
| 124 | button | type=button; data-open=saved | NOT TESTED individually; see route/component test evidence |
| 130 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 130 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 131 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 131 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 131 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 131 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 131 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 131 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 132 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 132 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 132 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 132 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 133 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 133 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 133 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 133 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 133 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 133 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 135 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 135 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 135 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 137 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 138 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 138 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

### /login/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 18 | a | href=#auth-title | NOT TESTED individually; see route/component test evidence |
| 27 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 31 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 45 | button | id=login-tab; role=tab; data-mode=login | NOT TESTED individually; see route/component test evidence |
| 46 | button | id=create-tab; role=tab; data-mode=create | NOT TESTED individually; see route/component test evidence |
| 55 | input | id=email; type=email | NOT TESTED individually; see route/component test evidence |
| 58 | button | type=submit | NOT TESTED individually; see route/component test evidence |
| 61 | button | type=button; id=change-email | NOT TESTED individually; see route/component test evidence |
| 65 | input | id=verification-code; type=text | NOT TESTED individually; see route/component test evidence |
| 67 | button | type=submit | NOT TESTED individually; see route/component test evidence |
| 69 | button | type=button; id=resend-code | NOT TESTED individually; see route/component test evidence |
| 75 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 76 | button | type=button; id=restart-login | NOT TESTED individually; see route/component test evidence |
| 80 | a | href=/#collection | NOT TESTED individually; see route/component test evidence |

### /account/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 13 | a | href=#page-title | NOT TESTED individually; see route/component test evidence |
| 25 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 25 | a | href=/#collection | NOT TESTED individually; see route/component test evidence |
| 25 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 28 | a | href=#overview; data-view=overview | NOT TESTED individually; see route/component test evidence |
| 28 | a | href=#saved; data-view=saved | NOT TESTED individually; see route/component test evidence |
| 28 | a | href=#invitations; data-view=invitations | NOT TESTED individually; see route/component test evidence |
| 28 | a | href=#orders; data-view=orders | NOT TESTED individually; see route/component test evidence |
| 28 | a | href=#settings; data-view=settings | NOT TESTED individually; see route/component test evidence |
| 28 | a | href=/#invite-finder | NOT TESTED individually; see route/component test evidence |
| 28 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 31 | a | href=/#collection | NOT TESTED individually; see route/component test evidence |
| 33 | a | href=/#collection | NOT TESTED individually; see route/component test evidence |
| 34 | a | href=#saved | NOT TESTED individually; see route/component test evidence |
| 34 | a | href=#invitations | NOT TESTED individually; see route/component test evidence |
| 34 | a | href=#orders | NOT TESTED individually; see route/component test evidence |
| 35 | a | href=#saved | NOT TESTED individually; see route/component test evidence |
| 36 | a | href=/#digital | NOT TESTED individually; see route/component test evidence |
| 36 | a | href=/#videos | NOT TESTED individually; see route/component test evidence |
| 36 | a | href=/#web-invites | NOT TESTED individually; see route/component test evidence |
| 36 | a | href=/#video-3d | NOT TESTED individually; see route/component test evidence |
| 36 | a | href=/#walk-in | NOT TESTED individually; see route/component test evidence |
| 38 | a | href=/#collection | NOT TESTED individually; see route/component test evidence |
| 39 | a | href=/#invite-finder | NOT TESTED individually; see route/component test evidence |
| 39 | a | href=#saved | NOT TESTED individually; see route/component test evidence |
| 40 | a | href=/#collection | NOT TESTED individually; see route/component test evidence |
| 41 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 41 | select | id=preferred-language | NOT TESTED individually; see route/component test evidence |
| 41 | button | type=submit | NOT TESTED individually; see route/component test evidence |
| 41 | a | id=browse-preference; href=/#collection | NOT TESTED individually; see route/component test evidence |
| 42 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 45 | button | id=undo-remove; type=button | NOT TESTED individually; see route/component test evidence |
| 45 | button | id=dismiss-undo; type=button; aria-label=Dismiss notification | NOT TESTED individually; see route/component test evidence |

### /studio/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 34 | a | href=#stage | NOT TESTED individually; see route/component test evidence |
| 36 | a | id=back-link; href=/e-invitations.html; aria-label=Back to design | NOT TESTED individually; see route/component test evidence |
| 37 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 39 | button | type=button; id=undo; aria-label=Undo | NOT TESTED individually; see route/component test evidence |
| 39 | button | type=button; id=redo; aria-label=Redo | NOT TESTED individually; see route/component test evidence |
| 40 | button | id=preview-button; type=button | NOT TESTED individually; see route/component test evidence |
| 44 | button | type=button; data-tab=layers | NOT TESTED individually; see route/component test evidence |
| 44 | button | type=button; data-tab=add | NOT TESTED individually; see route/component test evidence |
| 44 | button | type=button; data-tab=text | NOT TESTED individually; see route/component test evidence |
| 44 | button | type=button; data-tab=photos | NOT TESTED individually; see route/component test evidence |
| 44 | button | type=button; data-tab=qr | NOT TESTED individually; see route/component test evidence |
| 48 | button | type=button; id=add-text | NOT TESTED individually; see route/component test evidence |
| 50 | button | type=button; data-tab=photos | NOT TESTED individually; see route/component test evidence |
| 50 | button | type=button; data-tab=qr | NOT TESTED individually; see route/component test evidence |
| 51 | input | type=color; id=paper-colour | NOT TESTED individually; see route/component test evidence |
| 56 | button | type=button; id=upload-photo | NOT TESTED individually; see route/component test evidence |
| 57 | input | type=file; id=image-upload | NOT TESTED individually; see route/component test evidence |
| 58 | button | type=button; id=cancel-photo-replace | NOT TESTED individually; see route/component test evidence |
| 67 | select | id=qr-kind | NOT TESTED individually; see route/component test evidence |
| 69 | summary |  | NOT TESTED individually; see route/component test evidence |
| 70 | select | id=qr-body | NOT TESTED individually; see route/component test evidence |
| 71 | select | id=qr-frame | NOT TESTED individually; see route/component test evidence |
| 71 | select | id=qr-ball | NOT TESTED individually; see route/component test evidence |
| 72 | input | id=qr-colour; type=color | NOT TESTED individually; see route/component test evidence |
| 76 | button | type=submit; id=qr-generate | NOT TESTED individually; see route/component test evidence |
| 77 | button | type=button; id=qr-insert | NOT TESTED individually; see route/component test evidence |
| 78 | button | type=button; id=qr-new | NOT TESTED individually; see route/component test evidence |
| 82 | select | id=studio-language | NOT TESTED individually; see route/component test evidence |
| 87 | button | type=button; id=zoom-out; aria-label=Zoom out | NOT TESTED individually; see route/component test evidence |
| 87 | button | type=button; id=zoom-in; aria-label=Zoom in | NOT TESTED individually; see route/component test evidence |
| 87 | button | type=button; id=zoom-fit | NOT TESTED individually; see route/component test evidence |
| 92 | button | id=close-preview; aria-label=Close preview; type=button | NOT TESTED individually; see route/component test evidence |

### /help/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 63 | a | href=/help/#main | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 101 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 102 | button | type=button; data-faq-reset=None | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 109 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 110 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 110 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 110 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 110 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 113 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 113 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 113 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 115 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 116 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 116 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

### /about/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 63 | a | href=/about/#main | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 110 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 111 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

### /printing/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 1 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |

### /privacy/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 63 | a | href=/privacy/#main | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/privacy/#rights | NOT TESTED individually; see route/component test evidence |
| 99 | button | type=button; data-clear-local=None | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 110 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 111 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

### /shipping/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 63 | a | href=/shipping/#main | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 110 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 111 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

### /refunds/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 63 | a | href=/refunds/#main | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 110 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 111 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

### /terms/

| Source line | Element | Identifier / attributes | Verification |
| --- | --- | --- | --- |
| 63 | a | href=/terms/#main | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-reset=None | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 91 | a | href=#collection; data-info=cart | NOT TESTED individually; see route/component test evidence |
| 95 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 99 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/; aria-label=Vizha Invites home | NOT TESTED individually; see route/component test evidence |
| 103 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=/e-invitations.html?occasion=wedding | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 104 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/account/#saved | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 105 | a | href=#collection; data-info=how-it-works | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/about/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/shipping/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 106 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/privacy/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/terms/ | NOT TESTED individually; see route/component test evidence |
| 108 | a | href=/refunds/ | NOT TESTED individually; see route/component test evidence |
| 110 | button | data-close=None; aria-label=Close dialog | NOT TESTED individually; see route/component test evidence |
| 111 | button | data-close=None; aria-label=Close navigation | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/e-invitations.html | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=printed | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=videos | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=web-invites | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=#collection; data-info=language | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/account/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/login/ | NOT TESTED individually; see route/component test evidence |
| 111 | a | href=/help/ | NOT TESTED individually; see route/component test evidence |

## Dynamically generated controls

### account/account.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 52 |  | NOT TESTED unless named in test results |
| 57 | data-remove="${p.id}" | NOT TESTED unless named in test results |
| 82 |  | NOT TESTED unless named in test results |

### app.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 94 | data-preview="${p.id}", data-product="${p.id}", data-save="${p.id}" | NOT TESTED unless named in test results |
| 110 | data-info="language", data-preview-language="${key}", id="preview-language-label", id="preview-language-note", id="preview-tab-${key}", role="status", role="tab", role="tablist" | NOT TESTED unless named in test results |
| 125 | data-personalize="${p.id}", data-save="${p.id}", id="dialog-title", id="preview-invitation", role="tabpanel" | NOT TESTED unless named in test results |
| 213 | id="dialog-title" | NOT TESTED unless named in test results |
| 231 | id="dialog-title" | NOT TESTED unless named in test results |
| 235 |  | NOT TESTED unless named in test results |
| 253 | id="dialog-title", id="language-settings-form", id="locate-state", id="location-status", id="preferred-invitation-language", id="state-suggestion", id="use-state-suggestion", id="visitor-state", role="status" | NOT TESTED unless named in test results |
| 387 | data-index="${i}", data-rail-open="${p.id}", data-save="${p.id}" | NOT TESTED unless named in test results |
| 388 | data-index="${railItems.length}" | NOT TESTED unless named in test results |
| 498 | data-search-chip="baby shower", data-search-chip="birthday", data-search-chip="engagement", data-search-chip="english", data-search-chip="hindi", data-search-chip="housewarming", data-search-chip="tamil", data-search-chip="telugu", data-search-chip="wedding", id="dialog-title", id="invitation-search", id="sx-status", role="group", role="status" | NOT TESTED unless named in test results |
| 519 | data-preview="${p.id}", data-save="${p.id}" | NOT TESTED unless named in test results |
| 535 | data-search-term="${term}" | NOT TESTED unless named in test results |
| 536 | data-search-term="all", id="sx-occasions", id="sx-popular", role="list" | NOT TESTED unless named in test results |
| 542 |  | NOT TESTED unless named in test results |
| 543 | role="list" | NOT TESTED unless named in test results |
| 544 |  | NOT TESTED unless named in test results |
| 555 | data-personalize-language="${language}", data-personalize="${p.id}", data-preview="${p.id}", data-save="${p.id}" | NOT TESTED unless named in test results |
| 574 | id="dialog-title" | NOT TESTED unless named in test results |
| 578 | id="dialog-title", role="list" | NOT TESTED unless named in test results |
| 619 |  | NOT TESTED unless named in test results |
| 888 |  | NOT TESTED unless named in test results |
| 890 | data-finder-field="${field.id}", id="dialog-title", id="finder-picker-form" | NOT TESTED unless named in test results |
| 952 |  | NOT TESTED unless named in test results |
| 954 | id="dialog-title", id="theme-picker-form" | NOT TESTED unless named in test results |

### assets/select-enhance.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 1 |  | NOT TESTED unless named in test results |

### assets/studio-advanced.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 7 | data-tool="${action}" | NOT TESTED unless named in test results |
| 8 | id="${id}" | NOT TESTED unless named in test results |
| 9 | data-prop="${key}" | NOT TESTED unless named in test results |
| 10 | id="${id}" | NOT TESTED unless named in test results |
| 28 | data-tab="${id}" | NOT TESTED unless named in test results |
| 36 | data-mobile="canvas", data-mobile="properties", data-mobile="tools", id="dialog-close", id="project-import", id="selection-status", id="studio-dialog", id="studio-dialog-body", id="studio-dialog-heading", id="svg-import", role="status" | NOT TESTED unless named in test results |
| 65 | data-detail="${l.id}", data-wording="${esc(t)}" | NOT TESTED unless named in test results |
| 83 | data-prop="label" | NOT TESTED unless named in test results |
| 86 | data-prop="shadow", data-prop="vertical", id="font-search" | NOT TESTED unless named in test results |
| 93 | data-prop="aspectLocked", data-prop="positionLocked" | NOT TESTED unless named in test results |
| 97 | data-align="${a}", id="align-reference" | NOT TESTED unless named in test results |
| 191 | data-rich="${k}", data-tool="save-rich", id="rich-editor", role="textbox" | NOT TESTED unless named in test results |
| 195 | data-tool="load-font", id="custom-font", id="font-license", id="font-status", role="status" | NOT TESTED unless named in test results |
| 218 | data-tool="generate-guests", id="guest-confirm", id="guest-names", id="guest-progress", role="status" | NOT TESTED unless named in test results |

### assets/studio-artwork.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 11 | id="artwork-title", id="asset-back", id="asset-category", id="asset-collection", id="asset-count", id="asset-library", id="asset-load-status", id="asset-more", id="asset-search", role="status" | NOT TESTED unless named in test results |
| 17 | data-asset="${esc(m.id)}", data-tool="asset", data-tool="favourite" | NOT TESTED unless named in test results |
| 22 | data-artwork-action="reset" | NOT TESTED unless named in test results |
| 23 | data-artwork-category="${esc(c)}" | NOT TESTED unless named in test results |
| 45 | id="asset-retry" | NOT TESTED unless named in test results |

### assets/studio-document.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 87 | data-layer="${escapeHTML(l.id)}", role="button" | NOT TESTED unless named in test results |

### assets/studio-export.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 28 | id="export-checks", id="export-format", id="export-preview", id="export-scale", id="export-status", id="prepare-export", id="proof-confirm", id="save-export", id="share-export", role="status" | NOT TESTED unless named in test results |

### assets/studio-inspector-controls.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 11 | data-inspector-select="${select.id\|\|select.dataset.prop}", data-value="${v}" | NOT TESTED unless named in test results |
| 51 |  | NOT TESTED unless named in test results |
| 60 | data-inspector-command="wording" | NOT TESTED unless named in test results |
| 62 | data-inspector-command="qr-colour", id="inspector-qr-error", id="inspector-qr-ink", role="alert" | NOT TESTED unless named in test results |
| 72 | data-action="back", data-action="delete", data-action="duplicate", data-action="front", data-align="center", data-align="middle", data-inspector-command="edit", data-tool="align", id='studio-selection-tools' | NOT TESTED unless named in test results |
| 76 | id="inspector-font-list", id="inspector-font-query", id="inspector-font-status", id="studio-font-picker-title", id='studio-font-picker', role="status" | NOT TESTED unless named in test results |
| 78 | data-pick-font="${esc(o.name)}" | NOT TESTED unless named in test results |

### assets/studio-inspector.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 9 | data-tool="${action}" | NOT TESTED unless named in test results |
| 10 | data-prop="${key}" | NOT TESTED unless named in test results |
| 54 | data-prop="imageFit" | NOT TESTED unless named in test results |
| 56 | data-inspector-value="${key}" | NOT TESTED unless named in test results |

### assets/studio-text.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 19 | data-text-quick="body", data-text-quick="heading", data-text-quick="subheading", id="text-kind", id="text-language-links", id="text-languages", id="text-library", id="text-search" | NOT TESTED unless named in test results |
| 27 | data-text-jump="${code}" | NOT TESTED unless named in test results |
| 28 | data-text-language="${code}", data-text-preset="${p.id}" | NOT TESTED unless named in test results |
| 50 | data-prop="weight" | NOT TESTED unless named in test results |
| 51 | data-text-action="strike" | NOT TESTED unless named in test results |
| 54 | data-text-case="${v}", role="group" | NOT TESTED unless named in test results |
| 60 | id="text-opacity-slider" | NOT TESTED unless named in test results |
| 61 | data-prop="curve", data-prop="textPath" | NOT TESTED unless named in test results |
| 63 | data-prop="size", data-text-step="-1", data-text-step="1", id='text-font-size' | NOT TESTED unless named in test results |

### assets/studio-tools.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 8 | id="upload-search" | NOT TESTED unless named in test results |
| 13 | data-remove-photo="${i}", data-rename-photo="${i}", data-use-photo="${i}" | NOT TESTED unless named in test results |
| 52 | id="save-upload-name", id="upload-collection", id="upload-new-name" | NOT TESTED unless named in test results |
| 58 | id="qr-${key}" | NOT TESTED unless named in test results |
| 70 | id="qr-value" | NOT TESTED unless named in test results |

### assets/studio.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 37 | data-row="${l.id}", data-select="${l.id}", data-visibility="${l.id}" | NOT TESTED unless named in test results |
| 40 | data-prop="${prop}" | NOT TESTED unless named in test results |
| 44 | data-action="lock" | NOT TESTED unless named in test results |
| 47 | data-action="bold", data-action="edit-qr", data-action="italic", data-action="replace-photo", data-action="underline", data-prop="align", data-prop="font", data-prop="photoFit", data-prop="photoFrame", data-prop="text" | NOT TESTED unless named in test results |
| 48 | data-action="center", data-prop="aspectLocked" | NOT TESTED unless named in test results |
| 49 | data-action="back", data-action="delete", data-action="duplicate", data-action="front", data-action="lock" | NOT TESTED unless named in test results |
| 75 | data-decoration="${i}" | NOT TESTED unless named in test results |
| 238 |  | NOT TESTED unless named in test results |

### login/login.js

| Line | Generated identifiers | Individual status |
| --- | --- | --- |
| 3 | role="tab" | NOT TESTED unless named in test results |

## Exclusions and applicability

| Path | Reason |
| --- | --- |
| research/ | Reference repositories and archived designs; not shipped |
| output/ | Design artifacts; not shipped |
| assets/_hero-options.html | Unshipped design exploration |
| assets/hero-interactive.js | Not referenced by shipped HTML or build |
| assets/hero-show.js | Copied but not referenced by the current pages; source-reviewed, NOT TESTED |

No backend/database, authenticated session, checkout or server-side form exists. API references in the tests mean static catalogue/artwork resources. No table, infinite-scroll feed or context menu is present in current public markup. The 25 required per-screen categories and 481 specification statements are tracked in the CSV matrices linked from the test report.
