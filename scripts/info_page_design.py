"""Story and policy documents using the shared Help page theme."""
from html import escape


def content_section(key, title, body, heading_level=3):
    return (f'<section class="ip-document-section" id="{key}" aria-labelledby="{key}-title">'
            f'<h{heading_level} id="{key}-title">{escape(title)}</h{heading_level}><div class="ip-document-copy">{body}</div></section>')


def topic(marker, key, title, note, sections):
    return (f'<section class="fq-topic" aria-labelledby="{key}-heading">'
            f'<header class="fq-side"><span class="ip-ic fq-topic-icon" aria-hidden="true">{marker}</span>'
            f'<h2 id="{key}-heading">{escape(title)}</h2><p>{escape(note)}</p></header>'
            f'<div class="ip-document-content">{"".join(sections)}</div></section>')


def page_body(groups, updated='', linear=False):
    date = f'<p class="fq-policy-updated">Last updated {escape(updated)}</p>' if updated else ''
    layout = 'ip-document-list' if linear else 'ip-document-topics'
    return f'<section class="ip-body ip-document"><div class="container fq-wrap"><div class="{layout}">{"".join(groups)}</div>{date}</div></section>'


def about_design(catalogue, scripts, icons):
    total = len(catalogue['products'])
    occasions = len({c for p in catalogue['products'] for c in p['categories']})
    return page_body([
        content_section('who-we-are', 'Invitations with South Indian roots',
            '<p>Based in Bhavani, Erode, Vizha Invites creates original invitations for weddings, engagements and the family milestones that bring everyone together.</p>'
            '<p id="our-belief">In our families, an invitation is read aloud, shared with relatives and kept long after the day. We believe it should feel as personal as the celebration itself.</p>', heading_level=2),
        content_section('original-artwork', 'Designed for your celebrations',
            '<p>Our designs, illustrations and motifs are created for Vizha. Every invitation starts with our artwork and becomes part of your story.</p>'
            '<p id="family-occasions">From Muhurtham and Valaikaapu to Griha pravesam, we design for the moments families celebrate together: weddings, engagements, birthdays, baby showers, housewarmings and more.</p>'
            f'<p id="our-collection">Our collection brings together <strong>{total} original designs across {occasions} occasions</strong>.</p>', heading_level=2),
        content_section('six-languages', 'In the language your family loves',
            '<p>Every design previews in <strong>Tamil, Telugu, Kannada, Malayalam, Hindi and English</strong>. Each script uses a typeface made for it.</p>'
            '<p id="preview-language">Open a design and switch its language before you choose. Then personalise the names, date, venue and wording to make it your own.</p>', heading_level=2),
        content_section('family-shortlist', 'Choose together',
            '<p>Save your favourite designs with the heart button, then share your shortlist with family. Decide together before personalising your invitation.</p>', heading_level=2),
        content_section('getting-started', 'Find your invitation',
            '<p>Explore by occasion or language and find a design for your celebration.</p>'
            '<div class="ip-about-actions"><a class="ip-about-browse" href="/e-invitations.html">Explore invitations</a>'
            '<a class="ip-about-help" href="/help/">Questions &amp; answers</a></div>', heading_level=2),
    ], linear=True)


TOPIC_ICONS = {
    'email-delivery': 'mail', 'printed-delivery': 'print', 'receiving-order': 'pin',
    'changes': 'edit', 'putting-right': 'check', 'refund-process': 'card',
    'using-vizha': 'document', 'placing-orders': 'card', 'design-rights': 'shield',
    'privacy-service': 'document', 'privacy-sharing': 'family',
    'privacy-families': 'family', 'privacy-updates': 'edit',
    'your-information': 'eye', 'on-your-device': 'device',
    'looking-after-data': 'shield', 'your-choices': 'settings',
}


GROUPS = {
    'shipping': [
        ('email-delivery', 'E-invitations', 'Delivered to your inbox.', ['digital']),
        ('printed-delivery', 'Printed cards', 'From your approval to production.', ['approval', 'timelines', 'charges']),
        ('receiving-order', 'Receiving your order', 'Where we deliver and how to follow it.', ['areas', 'tracking', 'delays']),
    ],
    'refunds': [
        ('changes', 'Changes & cancellations', 'Before you pay or approve.', ['before', 'personalised']),
        ('putting-right', 'Putting things right', 'When something needs our attention.', ['defects', 'digital']),
        ('refund-process', 'Requesting a refund', 'What to send and what happens next.', ['request', 'timelines']),
    ],
    'terms': [
        ('using-vizha', 'Using Vizha Invites', 'The agreement between you and us.', ['who', 'acceptance', 'accounts']),
        ('placing-orders', 'Orders & approvals', 'What to know before you pay.', ['orders', 'proof', 'cancellation']),
        ('design-rights', 'Rights & responsibilities', 'Using our designs and service.', ['ip', 'liability', 'law']),
    ],
    'privacy': [
        ('privacy-service', 'About Vizha', 'The service this notice applies to.', ['operator', 'service-status']),
        ('your-information', 'Your information', 'What is handled and for what purpose.', ['collect', 'use']),
        ('on-your-device', 'In your browser', 'Saved choices and optional location.', ['cookies', 'location']),
        ('privacy-sharing', 'Sharing & providers', 'Who receives information and where.', ['third-parties', 'transfers']),
        ('looking-after-data', 'Protecting information', 'Security and retention.', ['security', 'retention']),
        ('privacy-families', 'Family information', 'Children and people in your invitations.', ['children']),
        ('your-choices', 'Your choices', 'Controls, requests and complaints.', ['rights', 'grievance']),
        ('privacy-updates', 'Policy updates', 'Keeping this notice current.', ['updates']),
    ],
}


def policy_design(slug, title, lead, intro, sections, extra, contact, updated, icons):
    if slug in ('privacy', 'shipping'):
        content = [content_section('policy-scope', 'Scope', f'<p>{intro}</p>', heading_level=2)]
        if extra:
            content.append(content_section('policy-availability', 'Current availability', extra, heading_level=2))
        content.extend(content_section(key, heading, body, heading_level=2) for key, heading, body in sections)
        if slug == 'shipping':
            content.extend([
                content_section('policy-contact', 'Contact us', f'<p>{contact}</p>', heading_level=2),
                content_section('common-questions', 'Invitation help', '<p>Visit <a href="/help/">Questions &amp; answers</a> for help choosing, personalising, saving and sharing your invitation.</p>', heading_level=2),
            ])
        return page_body(content, updated, linear=True)
    by_id = {key:(heading,body) for key,heading,body in sections}
    groups = [topic(icons['document'], 'policy-overview', 'About this policy', 'The essentials before you begin.', [
        content_section('policy-scope', 'Scope', f'<p>{intro}</p>'),
        *([content_section('policy-availability', 'Current availability', extra)] if extra else []),
    ])]
    for key, heading, note, ids in GROUPS[slug]:
        content=[]
        for sid in ids:
            original_heading, body = by_id[sid]
            content.append(content_section(sid, original_heading, body))
        groups.append(topic(icons[TOPIC_ICONS[key]], key, heading, note, content))
    groups.append(topic(icons['support'], 'policy-help', 'More help', 'Questions about this policy.', [
        content_section('policy-contact', 'Contact us', f'<p>{contact}</p>'),
        content_section('common-questions', 'Invitation help', '<p>Visit <a href="/help/">Questions &amp; answers</a> for help choosing, personalising, saving and sharing your invitation.</p>'),
    ]))
    return page_body(groups, updated)
