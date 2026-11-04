#!/usr/bin/env python3
"""Render the Help & policy pages (/help/, /about/, /shipping/, /refunds/, /terms/, /privacy/) from index.html.

Each page reuses the home page's head, header, dialogs, footer and scripts, so search,
saved designs, previews and the mobile menu keep working. Only <main> is replaced.
Re-run after changing the home page header or footer:  npm run render:pages
"""
import json
import sys
from info_page_design import about_design, policy_design
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HOME = (ROOT / 'index.html').read_text(encoding='utf-8')
CATALOGUE = json.loads((ROOT / 'assets/catalogue.json').read_text(encoding='utf-8'))
DESIGNS = len(CATALOGUE['products'])
OCCASIONS = len({c for p in CATALOGUE['products'] for c in p['categories']})

PAGES = [
    ('help', 'Questions & answers'),
    ('about', 'About Vizha'),
    ('shipping', 'Shipping & delivery'),
    ('refunds', 'Returns & refunds'),
    ('terms', 'Terms & conditions'),
    ('privacy', 'Privacy'),
]


def icon(paths):
    return f'<svg viewBox="0 0 24 24" aria-hidden="true">{paths}</svg>'


I = {
    'document': icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
    'edit': icon('<path d="m16 3 5 5M4 20l5-1L21 7a3.5 3.5 0 0 0-5-5L4 14Z"/>'),
    'support': icon('<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>'),
    'settings': icon('<path d="M4 6h4m4 0h8M4 12h10m4 0h2M4 18h2m4 0h10"/><circle cx="10" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>'),
    'lotus': icon('<path d="M12 20c-4.5 0-8-2.6-8-6 2.6 0 5 1 6.5 2.6M12 20c4.5 0 8-2.6 8-6-2.6 0-5 1-6.5 2.6M12 20c-2-2-3-4.5-3-7.5S10.2 7 12 4c1.8 3 3 5.5 3 8.5s-1 5.5-3 7.5Z"/>'),
    'type': icon('<path d="M4 7V5h16v2M9 19h6M12 5v14"/>'),
    'brush': icon('<path d="M4 20c2.5 0 4-1.5 4-3.5a2.5 2.5 0 0 0-5 0c0 1-.5 2-1 2.5"/><path d="m10.5 14.5 9-9a2.1 2.1 0 0 0-3-3l-9 9"/>'),
    'family': icon('<circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20v-1.5A4.5 4.5 0 0 1 7.5 14h1A4.5 4.5 0 0 1 13 18.5V20M14 20v-1a3.5 3.5 0 0 1 3.5-3.5h0A3.5 3.5 0 0 1 21 19v1"/>'),
    'device': icon('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>'),
    'shield': icon('<path d="M12 3 5 6v5.5c0 4.4 3 8 7 9.5 4-1.5 7-5.1 7-9.5V6Z"/><path d="m9 12 2 2 4-4"/>'),
    'user-off': icon('<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a7 7 0 0 1 11-5.7M16 17l5 5M21 17l-5 5"/>'),
    'pin': icon('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    'check': icon('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    'eye': icon('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'),
    'card': icon('<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>'),
    'mail': icon('<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3 6.5 9 6.5 9-6.5"/>'),
    'print': icon('<path d="M7 8V3.5h10V8M7 17H4.5A1.5 1.5 0 0 1 3 15.5v-6A1.5 1.5 0 0 1 4.5 8h15A1.5 1.5 0 0 1 21 9.5v6a1.5 1.5 0 0 1-1.5 1.5H17"/><rect x="7" y="14" width="10" height="6.5" rx="1"/>'),
    'search': icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>'),
    'trash': icon('<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>'),
}

ARROW = '<svg aria-hidden="true"><use href="#i-arrow"/></svg>'


def hero(slug, crumb, title, lead, extra=''):
    current = ' aria-current="page"'
    tabs = ''.join(
        '<a href="/%s/"%s>%s</a>' % (s, current if s == slug else '', label.replace('&', '&amp;'))
        for s, label in PAGES)
    return f'''<section class="ip-hero">
  <div class="container">
    <nav class="ip-crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><span>{crumb}</span></nav>
    <h1>{title}</h1>
    <p class="ip-lead">{lead}</p>{extra}
  </div>
</section>'''


def end_band(title, copy, primary=('Browse designs', '/e-invitations.html'), secondary=None):
    second = f'<a class="ip-btn ip-btn-ghost" href="{secondary[1]}">{secondary[0]}</a>' if secondary else ''
    return f'''<section class="ip-end">
  <div class="container ip-end-inner">
    <div><h2>{title}</h2><p>{copy}</p></div>
    <div class="ip-end-actions"><a class="ip-btn ip-btn-light" href="{primary[1]}">{primary[0]} {ARROW}</a>{second}</div>
  </div>
</section>'''


# ---------------------------------------------------------------- Questions & answers
FAQ = [
    ('choose', 'Choosing a design', [
        ('How do I find a design?',
         'Use <b>Shop by occasion</b> on the home page, or open <a href="/e-invitations.html">All e-invitations</a> and filter by occasion and language.'),
        ('Can I see a design in my language?',
         'Yes. Open any design and switch between Tamil, Telugu, Kannada, Malayalam, Hindi and English.'),
        ('Are the designs original?',
         'Yes. Every design is made by Vizha Invites.'),
    ]),
    ('personalise', 'Personalising', [
        ('How do I add our names and details?',
         'Open a design and tap <b>Personalise</b>. Edit the names, date, time, venue and wording. The preview updates as you type.'),
        ('Will my changes be saved?',
         'Yes, automatically, in this browser. Use the same device and browser to continue later.'),
        ('Can I make it in two languages?',
         'Yes. Switch the language and personalise again. Each language keeps its own draft.'),
    ]),
    ('saving', 'Saving & sharing', [
        ('How do I save a design?',
         'Tap the heart on the design. Your saved designs are under the heart icon at the top of the home page.'),
        ('How do I share my shortlist with family?',
         'Open <b>Saved designs</b> and tap <b>Share shortlist</b>.'),
    ]),
    ('ordering', 'Ordering & payment', [
        ('How do I order?',
         'Online ordering is opening soon. Until then you can preview, personalise and save designs.'),
        ('How much does it cost?',
         'The price is shown on each design, in rupees.'),
        ('Do I need an account?',
         'No. You can do everything without signing in.'),
    ]),
    ('delivery', 'Delivery', [
        ('How will I get my invitation?',
         'By email, once ordering opens.'),
        ('Do you offer printed cards?',
         'Not yet. They are coming soon.'),
    ]),
]


FAQ_ICONS = {'choose': 'search', 'personalise': 'brush', 'saving': 'family', 'ordering': 'card', 'delivery': 'mail'}


FAQ_NOTES = {'choose': 'Finding the one you love.', 'personalise': 'Making it yours.', 'saving': 'Deciding together.', 'ordering': 'Price and payment.', 'delivery': 'Getting your invitation.'}


def help_page():
    groups = ''
    for n, (key, title, items) in enumerate(FAQ, 1):
        cards = ''.join(f'<article class="ip-q fq-card"><h3>{q}</h3><p>{a}</p></article>' for q, a in items)
        groups += (f'<section class="fq-topic" data-faq-group="{key}" aria-labelledby="faq-{key}">'
                   f'<header class="fq-side"><span class="fq-num" aria-hidden="true">{n:02d}</span>'
                   f'<h2 id="faq-{key}">{title.replace("&", "&amp;")}</h2><p>{FAQ_NOTES[key]}</p></header>'
                   f'<div class="fq-cards">{cards}</div></section>')
    search = f'<label class="ip-search">{I["search"]}<input type="search" id="faq-search" placeholder="Search questions" aria-label="Search questions" autocomplete="off"></label>'
    body = f"""<section class="ip-body fq">
  <div class="container fq-wrap">
    <div class="ip-faq">{groups}</div>
    <div class="ip-faq-empty" hidden><h2>No matching questions</h2><p>Try a different word.</p><button type="button" class="ip-btn ip-btn-ghost" data-faq-reset>Show all questions</button></div>
  </div>
</section>"""
    return hero('help', 'Questions &amp; answers', 'Questions &amp; answers',
                'Quick answers to common questions.') + body


# ---------------------------------------------------------------- About
ABOUT_SCRIPTS = [
    ('ta', 'தமிழ்', 'திருமண அழைப்பிதழ்'),
    ('te', 'తెలుగు', 'వివాహ ఆహ్వానం'),
    ('kn', 'ಕನ್ನಡ', 'ಮದುವೆ ಆಮಂತ್ರಣ'),
    ('ml', 'മലയാളം', 'വിവാഹ ക്ഷണം'),
    ('hi', 'हिन्दी', 'विवाह निमंत्रण'),
    ('en', 'English', 'Wedding invitation'),
]


def about_page():
    return hero('about', 'About Vizha', 'About Vizha',
                'Our story, our designs and the celebrations we create for.') + about_design(CATALOGUE, ABOUT_SCRIPTS, I)


# ---------------------------------------------------------------- Business details
# Fill these in once; every policy page uses them. Unfilled values render as highlighted blanks.
BUSINESS = {
    'legal_name': '',        # e.g. "Vizha Invites Private Limited"
    'address': '',           # registered address
    'email': '',             # support email
    'whatsapp': '',          # e.g. "+91 98765 43210"
    'grievance_name': '',    # Grievance Officer's name
    'grievance_email': '',   # Grievance Officer's email
    'jurisdiction': '',      # e.g. "Chennai, Tamil Nadu"
    # Confirm these against the production services before publishing the privacy policy.
    'hosting_provider': '',
    'processing_locations': '',
    'log_retention': '',
    'support_retention': '',
}
BLANKS = {
    'legal_name': 'Company legal name', 'address': 'Registered address', 'email': 'Support email',
    'whatsapp': 'WhatsApp number', 'grievance_name': 'Grievance Officer name', 'grievance_email': 'Grievance Officer email',
    'jurisdiction': 'City, State',
    'hosting_provider': 'Hosting provider — to be confirmed',
    'processing_locations': 'Processing countries — to be confirmed',
    'log_retention': 'Server-log retention period — to be confirmed',
    'support_retention': 'Support-record retention period — to be confirmed',
}


def biz(key):
    value = BUSINESS.get(key, '').strip()
    if value:
        return value.replace('&', '&amp;')
    return f'<mark class="ip-todo" title="Add this in scripts/render-info-pages.py">{BLANKS[key]}</mark>'


UPDATED = '4 November 2026'


def contact_line():
    return f'Questions about this policy? Email {biz("email")} or message us on WhatsApp at {biz("whatsapp")}.'


def legal_page(slug, title, lead, intro, sections, extra_after_intro=''):
    safe_title = title.replace('&', '&amp;')
    return hero(slug, safe_title, safe_title, lead) + policy_design(slug, title, lead, intro, sections, extra_after_intro, contact_line(), UPDATED, I)


SOON = '<p class="lg-soon"><b>Ordering opens soon.</b> {}</p>'


# ---------------------------------------------------------------- Privacy policy
# Reviewed against the implementation and MeitY's notified rules on 4 November 2026.
# DPDP commencement is phased; do not present future rights as already effective:
# https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf
# https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf
# Sample contact information is deliberately fictional and must not be published as real.
PRIVACY_SAMPLES = {
    # Bhavani, Erode is user-confirmed; the street/door number remains fictional.
    'address': 'No. 10, Example Street, Bhavani, Erode, Tamil Nadu, India',
    'email': 'privacy@vizha.example',
    'grievance_name': 'Arun Kumar',
    'grievance_email': 'grievance@vizha.example',
}


def privacy_detail(key):
    if BUSINESS.get(key, '').strip():
        return biz(key)
    if key in PRIVACY_SAMPLES:
        return (f'<mark class="ip-todo" title="Fictional sample; replace before publication">'
                f'{PRIVACY_SAMPLES[key]} (sample)</mark>')
    return biz(key)


def privacy_page():
    storage_items = [
        ('Saved designs', 'Your favourites stay in this browser until you remove them or clear site data.'),
        ('Personalisation drafts', 'Your names, wording, date, time, venue and age are saved for each design and language until you replace or clear them. Drafts do not expire automatically.'),
        ('Language preference', 'Your chosen language stays saved until you change or clear it. Without a saved choice, we can use your browser’s language.'),
        ('State suggestion', 'Your selected or detected state, how it was chosen and when it was saved are used for up to seven days after saving or refreshing. An expired entry may remain stored until replaced or cleared. Precise coordinates are not saved.'),
        ('Location prompt', 'A record that we have already asked for location lasts for the tab’s session. It may last longer if your browser restores that session.'),
    ]
    storage_list = ''.join(f'<li><strong>{name}:</strong> {description}</li>' for name, description in storage_items)
    storage_guide = (
        '<p>This website does not set cookies. It saves a few things in your browser to remember your choices. These do not sync to a Vizha account or cloud backup.</p>'
        f'<ul class="privacy-storage-simple">{storage_list}</ul>'
        '<p><a href="/privacy/#rights">Manage or clear your saved data</a>, or use your browser’s site-data settings. Blocking storage may stop drafts and favourites from being saved.</p>'
        '<p>Saved designs, editor drafts, optimised photo copies, uploaded fonts and preferences use local storage; the location-prompt record uses session storage. Named studio copies, recovery snapshots and original uploaded photo files use IndexedDB on this device until you remove them or clear this site’s data. They are not uploaded to us. Editable backups and watermarked proofs you download are files on your device; clearing site data does not remove those files. Fonts, artwork and state-boundary files are served with this website, without external font or map services.</p>'
    )
    clear_control = (f'<div class="ip-clear"><button type="button" class="ip-btn ip-btn-clear" data-clear-local>'
                     f'{I["trash"]} Clear Vizha data in this browser</button>'
                     '<p class="ip-clear-status" role="status" aria-live="polite"></p></div>')
    sections = [
        ('operator', 'Who this policy covers',
         '<p>Vizha Invites (“we”, “us” or “our”) provides invitation designs and personalisation previews. This policy explains how information is handled when you browse this website, save or personalise designs, use optional location features, or contact us.</p>'
         '<p>It covers our handling of personal information, meaning information that identifies you or another person. It does not govern independent websites, browsers, messaging apps or services you choose to use.</p>'
         f'<p><strong>Business address:</strong> {privacy_detail("address")}. <strong>Privacy contact:</strong> {privacy_detail("email")}.</p>'),
        ('service-status', 'Services available today',
         '<p>You can browse designs, create previews and save a shortlist or draft in your browser. The login and account screens are demonstrations: they do not create a real account, send a verification email or synchronise your information with a server.</p>'
         '<p>You can download watermarked invitation proofs and editable project backups. Checkout, payment processing, order fulfilment and unwatermarked final invitation downloads are not active. We do not currently collect payment-card details, UPI credentials, delivery addresses or guest lists through a checkout. Before introducing these services, we will update this policy and provide the relevant notices at the point of collection.</p>'),
        ('collect', 'Information handled by the website',
         '<p><strong>Information you enter.</strong> The editor uses the names, wording, date, time, venue and age you choose to enter to create your preview. These drafts are stored in this browser; the current editor does not upload them to us. The login demonstration uses your entered email and preview code within the page, without sending them to us or saving them in the site’s persistent storage.</p>'
         '<p><strong>Preferences and activity.</strong> Your saved design identifiers, language choice and optional state suggestion are used locally. Search and filter choices are used to show matching designs; some navigation choices, such as language or design identifiers, can appear in a page URL.</p>'
         '<p><strong>Connection information.</strong> When you access a hosted website, its server receives your IP address and requested page or file. It may also receive browser information and a referring page, depending on your browser settings. Hosting or security logs may retain these details and request times. This is separate from your locally saved invitation wording.</p>'
         '<p><strong>Messages you send us.</strong> If you contact us through a support channel, we receive your contact details, message and any attachments you choose to send. Please include only what is needed and do not send passwords, payment credentials or unnecessary identity documents.</p>'),
        ('use', 'Purposes and your choices',
         '<p>We use information to display and personalise invitation previews, remember your choices, respond to enquiries, maintain the website, investigate misuse and meet applicable legal obligations. Each browser-storage purpose is described below.</p>'
         '<p>Optional location access depends on your browser permission. You can decline it and choose a language or state yourself. If we need your consent for a new use of personal information, we will explain that use and ask before starting it. Reading this policy or continuing to browse is not blanket consent to unrelated uses.</p>'
         '<p>The current website does not run advertising trackers, behavioural advertising, third-party analytics or automated eligibility decisions. We do not sell your personal information or use invitation wording for advertising or AI-model training.</p>'),
        ('cookies', 'Cookies and browser storage',
         storage_guide),
        ('location', 'Optional location access',
         '<p>The site may ask for browser location permission on your first visit in a browsing session when no state is known, or when you choose the location control. If permission has already been granted, a location-derived suggestion may refresh on later visits. A manual language or state choice takes priority.</p>'
         '<p>Our code compares the returned coordinates with a local map of Indian state boundaries in your browser. It does not upload or persist precise coordinates; it saves only the matched state, selection method and timestamp. Your browser or operating system may use its own location service under its provider’s privacy policy.</p>'
         '<p>Revoke location permission in your browser’s site settings to prevent further location access. Clearing saved Vizha data does not revoke that permission. You can continue browsing and select a state or language manually.</p>'),
        ('third-parties', 'Sharing and service providers',
         '<p><strong>Website delivery and support.</strong> Hosting providers necessarily handle the connection information needed to serve the site. If you contact us by email or messaging, that service handles the message under its own terms. We limit information shared for our services to what is needed for the stated purpose.</p>'
         f'<p><strong>Hosting provider:</strong> {privacy_detail("hosting_provider")}.</p>'
         '<p><strong>Sharing you initiate.</strong> The shortlist-sharing feature passes design names, occasion and language labels, and a collection link to your device’s share sheet or clipboard. It does not include your personalised draft wording. The recipients and apps you choose control the information you share with them; we cannot remove their copies.</p>'
         '<p><strong>Legal requirements.</strong> We may disclose information we actually hold where required by law, a valid legal request or court order, or where lawfully necessary to address fraud, security threats or legal claims. Locally saved drafts are not available to us merely because they exist in your browser.</p>'),
        ('transfers', 'Where information is processed',
         '<p>Local drafts and preferences are processed in your browser. Connection logs and messages sent to us may be processed where the hosting or communication providers operate. We do not claim that all information remains in India.</p>'
         f'<p><strong>Hosting and support processing locations:</strong> {privacy_detail("processing_locations")}.</p>'
         '<p>Where we arrange processing outside India, we must meet the transfer requirements that apply at that time. An independent app you select for sharing or messaging also has its own processing locations and privacy practices.</p>'),
        ('security', 'Security and shared devices',
         '<p>The current editor limits server-side exposure by keeping drafts in your browser. Browser storage is not a password-protected vault: someone with access to the same device and browser profile may be able to view your drafts and saved choices. Clear site data after using a shared device and keep your browser and device secure.</p>'
         '<p>No website, transmission or storage system can be guaranteed completely secure. If a security incident involves personal information under our control, we will investigate and take appropriate action, including notifications where required by applicable law. Report suspected exposure through the privacy contact below; do not include passwords or unnecessary sensitive details.</p>'),
        ('retention', 'How long information is kept',
         '<p>The browser-storage periods are listed above. Removing a design from your shortlist does not also erase its personalisation draft. Local drafts have no automatic expiry, and clearing them is not reversible through a Vizha account. Your browser may independently remove site data.</p>'
         '<p>For information sent to us or recorded by our providers, retention depends on its purpose, the time needed to resolve an enquiry or dispute, and applicable legal obligations. Information should be deleted or anonymised once no longer needed, unless a lawful retention requirement applies.</p>'
         f'<p><strong>Server logs:</strong> {privacy_detail("log_retention")}. <strong>Support records:</strong> {privacy_detail("support_retention")}.</p>'),
        ('children', 'Children and other people’s information',
         '<p>Vizha Invites is intended for adults arranging celebrations. A birthday or family invitation may include a child’s name or age. Only include another person’s information when you have the necessary permission or authority; for a child, a parent or lawful guardian should make that decision.</p>'
         '<p>The current editor keeps these details in your browser. Please avoid unnecessary private details and use the privacy contact if you believe a child’s information has been sent to us improperly. Before adding a feature that collects children’s personal information on our servers, we must put in place the parental-consent and other safeguards required by applicable law.</p>'),
        ('rights', 'Your controls and requests',
         '<p><strong>On this browser.</strong> Edit your wording in the invitation editor, change your language or state preference, or remove saved designs. The button below clears Vizha’s saved designs, drafts, project copies, recovery snapshots, original uploads, preferences and location-prompt record for this website in this browser profile. Refresh other open Vizha tabs afterwards.</p>' + clear_control +
         '<p>This does not delete information from another browser, server logs, support messages or copies shared with others. It also does not change browser location permissions. Contact us separately about information we hold.</p>'
         f'<p><strong>Requests to us.</strong> Write to {privacy_detail("email")} to request access to, correction of or deletion of information we hold about you, or to withdraw consent for a consent-based use. Tell us which information or interaction your request concerns and how to reply. We may ask for proportionate information to verify your identity; do not send identity documents unless specifically needed.</p>'
         '<p>We will handle requests under the laws that apply to the relevant processing. Where a request is limited by a legal obligation, another person’s rights or information we do not hold, we will explain the limitation. Withdrawing consent does not change the lawfulness of earlier processing and may affect a feature that needs that information.</p>'
         '<p>Rights under India’s Digital Personal Data Protection Act, 2023, including applicable access, correction, erasure, grievance and nomination rights, apply as their provisions come into force and to the processing they cover. You may also have rights under other laws applicable to you.</p>'),
        ('grievance', 'Privacy contact and complaints',
         f'<p><strong>Trading name:</strong> Vizha Invites.<br><strong>Privacy enquiries:</strong> {privacy_detail("email")}<br><strong>Grievance contact:</strong> {privacy_detail("grievance_name")}<br><strong>Grievance email:</strong> {privacy_detail("grievance_email")}<br><strong>Postal address:</strong> {privacy_detail("address")}</p>'
         '<p>Describe the issue, the information concerned and any earlier correspondence. We will review your complaint and respond within the period required by applicable law. You may approach the appropriate authority where a legal complaint mechanism is available; any complaint to the Data Protection Board of India is subject to the relevant provisions being in force and applicable, including the requirement to first use our grievance process where prescribed.</p>'),
        ('updates', 'Changes to this policy',
         '<p>We will update this page when our services, information handling or applicable requirements change, and revise the date below. Material changes will be brought to your attention through an appropriate website notice or other available channel. Where a new purpose requires consent, we will ask for it rather than treating a policy update as consent.</p>'
         '<p>For help using the current website, visit <a href="/help/">Questions &amp; answers</a>. This privacy policy explains information handling; order and refund conditions are described separately in the relevant policies.</p>'),
    ]
    draft_note = ('<p><strong>Draft for review.</strong> Contact details marked “sample” are fictional. The legal operator, real contact details, hosting arrangements and retention periods must be confirmed before publication.</p>')
    intro = ('This policy describes the information handled by the current Vizha Invites website, why it is used, and the choices available to you. It distinguishes information kept in your browser from information sent to us or a service provider.</p>'
             + draft_note + '<p>Last reviewed: 4 November 2026.')
    return legal_page('privacy', 'Privacy policy', 'Your information, how it is handled and the choices you have.', intro, sections)


# ---------------------------------------------------------------- Terms & conditions
def terms_page():
    sections = [
        ('who', 'Who you are contracting with',
         f'<p>Vizha Invites is operated by {biz("legal_name")}, {biz("address")}. In these terms "we" and "us" mean that company, and "you" means the person using the site or placing an order.</p>'),
        ('acceptance', 'Acceptance of terms',
         '<p>By using this website or placing an order you accept these terms and our <a href="/privacy/">Privacy policy</a>. If you do not agree, please do not use the site.</p>'),
        ('accounts', 'Accounts',
         '<p>You do not need an account to browse, preview, personalise or save designs. If you create an account in future, keep your phone number and email secure. You are responsible for activity on your account.</p>'),
        ('orders', 'Orders & payment',
         '<p>Prices are shown in Indian Rupees (₹) and include applicable taxes. Payments will be processed through a secure payment provider. We may cancel an order that appears fraudulent or was placed at an obviously incorrect price, and refund any amount paid.</p>'
         + SOON.format('Until then, no order or payment can be placed on this site.')),
        ('ip', 'Design & intellectual property',
         '<p>Our designs, artwork, illustrations and motifs remain the intellectual property of Vizha Invites. When you buy an invitation you receive a licence to use your personalised invitation for your own celebration. You may not resell the design or use it for other events or businesses.</p>'
         '<p>Any text, photos or logos you add must be yours to use, and you keep ownership of them.</p>'),
        ('proof', 'Preview & approval',
         '<p>Before you pay, you see a full-size preview of your personalised invitation. Please check every name, date, time, venue and language carefully. The invitation you approve and pay for is the one we deliver.</p>'
         '<p>Printed cards, when available, will be printed only after you approve the final proof. Once approved, the proof is final and is sent to print.</p>'),
        ('cancellation', 'Cancellation',
         '<p>You can cancel before paying at no cost. Digital invitations cannot be cancelled once delivered. Printed orders cannot be cancelled once production has begun. See <a href="/refunds/">Returns &amp; refunds</a>.</p>'),
        ('liability', 'Liability',
         '<p>Our service is provided on an "as is" basis. To the extent permitted by law, our total liability for any order is limited to the amount you paid for that order.</p>'),
        ('law', 'Governing law',
         f'<p>These terms are governed by the laws of India. Any disputes are subject to the jurisdiction of the courts of {biz("jurisdiction")}.</p>'),
    ]
    return legal_page('terms', 'Terms & conditions', 'The terms that apply when you use Vizha Invites or place an order.',
                      'These terms govern your use of Vizha Invites and any orders you place. By using the site you agree to them.', sections)


# ---------------------------------------------------------------- Returns & refunds
def refunds_page():
    sections = [
        ('personalised', 'Personalised & digital products',
         '<p>Every invitation is personalised for you, so e-invitations cannot be returned once delivered, and printed cards cannot be returned once the proof is approved.</p>'),
        ('before', 'Before you pay or approve',
         '<p>Nothing is charged until you pay, so you can change your mind freely while previewing. For printed cards, you can cancel any time before approving your proof for a full refund. Just message us with your order number.</p>'),
        ('defects', 'Printing defects & transit damage',
         '<p>If printed cards arrive with a printing defect or are damaged in transit, we will reprint them free of charge or refund you. Please tell us within 48 hours of delivery and include clear photos.</p>'),
        ('timelines', 'Refund timelines',
         '<p>Approved refunds go back to your original payment method within 5–7 working days. Your bank may take a little longer to show it. We cannot refund to a different account.</p>'),
        ('request', 'How to raise a request',
         f'<p>Email {biz("email")} or message us on WhatsApp at {biz("whatsapp")} with your order number. For defects, include clear photos. We will guide you through the next steps.</p>'),
        ('digital', 'Digital products',
         '<p>E-invitations are non-refundable once delivered, except where there is an error on our side that we cannot correct. If the delivered invitation does not match the preview you approved, contact us and we will put it right.</p>'),
    ]
    return legal_page('refunds', 'Returns & refunds', 'When returns, reprints and refunds apply.',
                      'Because our invitations are personalised for you, this policy explains when returns, reprints and refunds apply.', sections,
                      SOON.format('This policy applies to orders placed once checkout is live.'))


# ---------------------------------------------------------------- Shipping & delivery
def shipping_page():
    sections = [
        ('digital', 'Digital delivery',
         '<p>E-invitations involve no physical shipment. Your finished invitation is sent to the email address you give at checkout as soon as payment succeeds, and always within 24 hours.</p>'),
        ('approval', 'Dispatch after proof approval',
         '<p>Printed cards go into production only after you approve your final proof, so nothing is printed until it is exactly right.</p>'),
        ('timelines', 'Timelines',
         '<p>Production begins once you approve the proof. Before printing, we confirm production and delivery dates with you based on quantity and destination. Tell us your event date and we will tell you honestly whether we can meet it.</p>'),
        ('charges', 'Shipping charges',
         '<p>Shipping for printed cards is quoted with your order, based on quantity and delivery pincode. Ask us for an estimate before you order and we will confirm it in writing.</p>'),
        ('areas', 'Serviceable areas',
         '<p>We deliver printed cards across India. Remote pincodes may take longer, and we will contact you if there is any problem with your address.</p>'),
        ('tracking', 'Courier partners & tracking',
         '<p>Printed orders are sent by courier. We share dispatch and tracking details with you as soon as your parcel leaves us.</p>'),
        ('delays', 'Delays',
         '<p>Festival rushes, weather and other events outside our control can occasionally cause delays. We will always keep you informed if your order is affected.</p>'),
    ]
    note = '<p class="lg-soon"><b>Opening soon.</b> E-invitation checkout is being set up, and printed cards are planned. These terms apply once each is available.</p>'
    return legal_page('shipping', 'Shipping & delivery', 'How your invitation reaches you: by email for e-invitations, and by courier for printed cards.',
                      'How and when your invitations are delivered, digitally and, for printed cards, across India.', sections, note)



CONTENT = {
    'help': (help_page, 'Questions & answers', 'Answers about choosing, personalising, saving and sharing Vizha Invites designs.'),
    'about': (about_page, 'About Vizha', 'Vizha Invites is an invitation boutique with South Indian roots, making original designs in six languages.'),
    'shipping': (shipping_page, 'Shipping & delivery', 'How Vizha Invites e-invitations and printed cards are delivered.'),
    'refunds': (refunds_page, 'Returns & refunds', 'When returns, reprints and refunds apply to Vizha Invites orders.'),
    'terms': (terms_page, 'Terms & conditions', 'The terms that apply when you use Vizha Invites or place an order.'),
    'privacy': (privacy_page, 'Privacy policy', 'What Vizha Invites collects, how we use it and the choices you have.'),
}


def render(slug):
    build, title, description = CONTENT[slug]
    page = HOME
    page = re.sub(r'<title>[^<]*</title>', f'<title>{title.replace("&", "&amp;")} · Vizha Invites</title>', page, count=1)
    page = re.sub(r'<meta name="description" content="[^"]*">', f'<meta name="description" content="{description}">', page, count=1)
    # Resolve every relative asset/product path from the site root
    page = page.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<base href="/">', 1) if '<meta charset="utf-8">' in page else page.replace('<head>', '<head>\n<base href="/">', 1)
    page = page.replace('href="#main"', f'href="/{slug}/#main"')
    page = page.replace('<a href="/" aria-current="page">', '<a href="/">')
    page = page.replace('<link rel="stylesheet" href="assets/how-it-works.css">', '<link rel="stylesheet" href="assets/how-it-works.css">\n<link rel="stylesheet" href="assets/info-pages.css">', 1)
    page = page.replace('<script src="assets/hero-show.js" defer></script>', '<script src="assets/info-pages.js" defer></script>', 1)
    # Mark the current page in the footer
    page = page.replace(f'<a href="/{slug}/">', f'<a href="/{slug}/" aria-current="page">', 1)
    # These pages stand alone: no announcement strip or site navigation bar
    page = re.sub(r'<div class="announcement vz-announcement">.*?</div>\s*<header class="site-header.*?</header>', '', page, count=1, flags=re.S)
    page = page.replace('<body data-page="home">', '<body data-page="home" class="ip-standalone">', 1)
    page_class = 'ip'
    main = f'<main id="main" class="{page_class}" data-info-page="{slug}">\n{build()}\n</main>'
    page = re.sub(r'<main id="main">.*?</main>', lambda _: main, page, count=1, flags=re.S)
    out = ROOT / slug / 'index.html'
    out.parent.mkdir(exist_ok=True)
    out.write_text(page, encoding='utf-8')
    print(f'Rendered /{slug}/')


def render_redirect(old, new):
    out = ROOT / old / 'index.html'
    out.parent.mkdir(exist_ok=True)
    out.write_text(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Moved · Vizha Invites</title><meta http-equiv="refresh" content="0; url=/{new}/"><link rel="canonical" href="/{new}/"></head><body><p>This page has moved to <a href="/{new}/">/{new}/</a>.</p></body></html>\n', encoding='utf-8')
    print(f'Redirect /{old}/ -> /{new}/')


if __name__ == '__main__':
    assert '<base href="/">' not in HOME
    requested = sys.argv[1:] or list(CONTENT)
    for slug in requested:
        if slug not in CONTENT:
            raise SystemExit(f'Unknown page: {slug}')
        render(slug)
    if not sys.argv[1:]:
        render_redirect('printing', 'shipping')
