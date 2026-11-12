"""Render original collection concepts as the homepage's no-JavaScript fallback."""
from pathlib import Path
from html import escape
import json
import math
import re

ROOT = Path(__file__).resolve().parent.parent
snapshot = json.loads((ROOT / 'assets/catalogue.json').read_text())
products = {product['id']: product for product in snapshot['products']}
featured = [products[pid] for pid in snapshot['featuredIds'] if pid in products]


def svg(name):
    return f'<svg aria-hidden="true"><use href="#i-{name}"/></svg>'


def card(product):
    occasion_names = {'wedding':'Wedding','engagement':'Engagement','reception':'Reception','birthday':'Birthday','baby-shower':'Baby shower','housewarming':'Housewarming','naming':'Naming ceremony','ear-piercing':'Kaathani Vizha','save-the-date':'Save the date','manjal-neerattu-vizha':'Manjal Neerattu Vizha'}
    occasion = escape(occasion_names.get(next(iter(product.get('categories', [])), ''), 'Celebration'))
    title = escape(product['name'])
    url = escape(product['url'], quote=True)
    image = escape(product['image'], quote=True)
    amount = product.get('price')
    if isinstance(amount, (int, float)) and not isinstance(amount, bool) and 0 <= amount < float('inf'):
        formatted = f'{amount:,.2f}'.removesuffix('.00')
        price = f'<small>Price</small><strong>₹{formatted}</strong>'
    else:
        price = '<small>Price</small><span>Coming soon</span>'
    return f'''<article class="product-card" data-product="{product['id']}"><div class="product-art"><span class="product-language">{escape(product["languageLabel"])}</span><a href="{url}" data-preview="{product['id']}" aria-label="View {title}"><img src="{image}" alt="{title}" width="600" height="900" loading="lazy" decoding="async"></a><button class="save-button" data-save="{product['id']}" aria-pressed="false" aria-label="Save {title}">{svg('heart')}</button></div><div class="product-details"><div class="product-meta"><span>{occasion}</span><span>E-invitation</span></div><h3><a href="{url}" data-preview="{product['id']}">{title}</a></h3><div class="product-bottom"><span class="product-price">{price}</span><a href="{url}" data-preview="{product['id']}" aria-label="View {title}">View preview <span class="preview-arrow">{svg('up-right')}</span></a></div></div></article>'''


def gallery_card(product, index=0):
    title = escape(product['name'])
    image = escape(product['image'], quote=True)
    language = escape(product['languageLabel'])
    names = {'wedding':'Wedding','engagement':'Engagement','reception':'Reception','birthday':'Birthday','baby-shower':'Baby shower','housewarming':'Housewarming','naming':'Naming ceremony','ear-piercing':'Kaathani Vizha','save-the-date':'Save the date','manjal-neerattu-vizha':'Manjal Neerattu Vizha'}
    occasion = escape(names.get(product['categories'][0], 'Celebration'))
    pid = product['id']
    price = f"₹{product['price']:g}" if isinstance(product.get('price'), (int,float)) else 'Coming soon'
    loading = 'fetchpriority="high"' if index == 0 else 'loading="lazy"'
    return f'''<article class="product-card ec-card" data-product="{pid}"><a class="ec-art" href="/studio/?design={pid}" data-preview="{pid}" aria-label="Preview {title}"><img src="{image}" alt="{title}" width="600" height="900" {loading} decoding="async"></a><div class="ec-caption"><span class="ec-price">{price}</span><a class="ec-preview" href="/studio/?design={pid}" data-preview="{pid}" aria-label="Preview {title}">Preview {svg('arrow')}</a><button type="button" class="ec-save" data-save="{pid}" aria-pressed="false" aria-label="Save {title}">{svg('heart')}</button></div></article>'''


for filename in ['index.html', 'e-invitations.html']:
    page = ROOT / filename
    visible = [products[pid] for pid in snapshot['homeFeaturedIds'] if pid in products] if filename == 'index.html' else [products[pid] for pid in dict.fromkeys([1101,1105,1107,1201] + snapshot['homeFeaturedIds'] + snapshot['featuredIds']) if pid in products]
    if filename == 'e-invitations.html':
        def price_order(product):
            price = product.get('price')
            return -price if isinstance(price, (int, float)) and not isinstance(price, bool) and math.isfinite(price) else float('inf')
        visible.sort(key=price_order)
    html = page.read_text()
    markup = '<!-- PRODUCTS:START -->\n' + '\n'.join((gallery_card(product, i) if filename == 'e-invitations.html' else card(product)) for i, product in enumerate(visible)) + '\n<!-- PRODUCTS:END -->'
    html, count = re.subn(r'<!-- PRODUCTS:START -->[\s\S]*?<!-- PRODUCTS:END -->', lambda _: markup, html)
    if count != 1 and not (filename == 'index.html' and 'id="featured-rail"' in html):
        raise ValueError('Expected exactly one homepage product block')
    embedded = '<script type="application/json" id="featured-data">' + json.dumps(featured, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    html, count = re.subn(r'<script type="application/json" id="featured-data">[\s\S]*?</script>', lambda _: embedded, html)
    if count != 1:
        raise ValueError('Expected exactly one embedded catalogue fallback')
    html = re.sub(r'(data-catalogue-count>)[^<]*', lambda m: m[1] + str(len(products)), html)
    html = re.sub(r'(data-featured-total>)[^<]*', lambda m: m[1] + str(len(products)), html)
    celebrations = {'birthday','ear-piercing','housewarming','naming','baby-shower','manjal-neerattu-vizha'}
    for category in ['all', 'wedding', 'engagement', 'celebrations']:
        total = sum(category == 'all' or (bool(celebrations.intersection(product['categories'])) if category == 'celebrations' else category in product['categories']) for product in products.values())
        html = re.sub(r'(data-(?:collection-count|occasion-total)="' + category + r'">)[^<]*', lambda m: m[1] + str(total), html)

    html = re.sub(r'(id="collection-summary"[^>]*>)[^<]*', lambda m: m[1] + f'{len(featured)} original designs · All occasions · All languages', html)
    for category in {category for product in products.values() for category in product['categories']}:
        total = sum(category in product['categories'] for product in products.values())
        html = re.sub(r'(data-occasion-count="' + re.escape(category) + r'">)[^<]*',
                      lambda m: m[1] + str(total) + (' design' if total == 1 else ' designs'), html)
    page.write_text(html)
    print(f'Rendered {len(visible)} cards in {filename}.')

# Shared informational pages embed the catalogue for previews and saved designs too.
for filename in ['help/index.html', 'shipping/index.html', 'about/index.html', 'privacy/index.html', 'terms/index.html', 'refunds/index.html']:
    page = ROOT / filename
    html = page.read_text()
    html = re.sub(r'<script type="application/json" id="featured-data">[\s\S]*?</script>', lambda _: embedded, html)
    html = re.sub(r'(data-catalogue-count>)[^<]*', lambda m: m[1] + str(len(products)), html)
    page.write_text(html)
