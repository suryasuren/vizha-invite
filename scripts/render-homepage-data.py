"""Render original collection concepts as the homepage's no-JavaScript fallback."""
from pathlib import Path
from html import escape
import json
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


for filename in ['index.html', 'e-invitations.html']:
    page = ROOT / filename
    visible = [products[pid] for pid in snapshot['homeFeaturedIds'] if pid in products] if filename == 'index.html' else featured
    html = page.read_text()
    markup = '<!-- PRODUCTS:START -->\n' + '\n'.join(card(product) for product in visible) + '\n<!-- PRODUCTS:END -->'
    html, count = re.subn(r'<!-- PRODUCTS:START -->[\s\S]*?<!-- PRODUCTS:END -->', lambda _: markup, html)
    if count != 1:
        raise ValueError('Expected exactly one homepage product block')
    embedded = '<script type="application/json" id="featured-data">' + json.dumps(featured, ensure_ascii=False).replace('</', '<\\/') + '</script>'
    html, count = re.subn(r'<script type="application/json" id="featured-data">[\s\S]*?</script>', lambda _: embedded, html)
    if count != 1:
        raise ValueError('Expected exactly one embedded catalogue fallback')
    html = re.sub(r'(data-catalogue-count>)[^<]*', lambda m: m[1] + str(len(products)), html)
    html = re.sub(r'(id="collection-summary"[^>]*>)[^<]*', lambda m: m[1] + f'{len(featured)} original designs · All occasions · All languages', html)
    for category in {category for product in products.values() for category in product['categories']}:
        total = sum(category in product['categories'] for product in products.values())
        html = re.sub(r'(data-occasion-count="' + re.escape(category) + r'">)[^<]*',
                      lambda m: m[1] + str(total) + (' design' if total == 1 else ' designs'), html)
    page.write_text(html)
    print(f'Rendered {len(visible)} cards in {filename}.')
