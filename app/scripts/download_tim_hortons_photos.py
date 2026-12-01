"""Download official Canadian Tim Hortons artwork for the 31 image-menu matches."""
import csv
import hashlib
import io
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

import requests
from PIL import Image
from normalize_tim_hortons_backgrounds import remove_white_backdrop

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / 'app/assets/foods'
MANIFEST = DEST / 'tim-hortons-sources.json'
API = 'https://czqk28jt.api.sanity.io/v2021-06-07/data/query/prod_th_ca'
QUERY = '''*[_type in ["item", "picker"] && defined(name.en) && defined(image)]
{_id, _type, name, image{asset->{_id,url},crop,hotspot}}'''
COMPLETE = {'guide_match', 'historical_guide_match', 'api_recipe_match'}
NAMES = {
    'Original Blend Coffee': 'Medium Coffee Original Blend',
    'Decaf Coffee': 'Medium Coffee Decaf',
    'Tea': 'Medium Specialty Tea',
    'French Vanilla': 'Medium French Vanilla',
    'Hot Chocolate': 'Medium Hot Chocolate',
    'Latte': 'Medium Latte',
    'Cappuccino': 'Medium Cappuccino',
    'Caramel Toffee Latte': 'Medium Caramel Toffee Latte',
    'Vanilla Iced Latte': 'Medium Vanilla Iced Latte',
    'Iced Capp': 'Medium Original Iced Capp',
    'Iced Capp Light': 'Medium Iced Capp Light',
    'Caramel Iced Capp': 'Medium Caramel Iced Capp',
    'Chocolate Creamy Chill': 'Medium Chocolate Creamy Chill',
    'Iced Coffee': 'Medium Iced Coffee',
    'Frozen Lemonade': 'Medium Frozen Lemonade',
    'Strawberry Smoothie': 'Strawberry Smoothie',
    '1% Chocolate Milk': 'Small 1% Chocolate Milk',
    '2% White Milk': 'Small 2% White Milk',
    'Bottled Water': 'Spring Water',
    'Steak & Egg Homestyle Biscuit': 'Steak & Egg Breakfast Sandwich',
    'Bacon English Muffin': 'Bacon English Muffin',
    'Sausage Homestyle Biscuit': 'Sausage Homestyle Biscuit NEED PLUs',
    'Bacon Homestyle Biscuit': 'Bacon Homestyle Biscuit',
    'Turkey Bacon Club': 'Turkey Bacon Club',
    'Roast Beef & Cheddar': 'Roast Beef & Cheddar Artisan Sandwich',
    'BLT': 'BLT Artisan Sandwich',
    'Bacon Grilled Cheese Melt': 'Bacon Grilled Cheese Melt',
    'Cream of Broccoli Soup': 'Regular Cream of Broccoli Soup',
    'Chili': 'Regular Chili',
    'Hash Brown': 'Hashbrown',
    'Potato Wedges': 'Potato Wedges',
}
# Keep the original standard product artwork when several records share a name.
IDS = {
    'Vanilla Iced Latte': 'item_30089',
    'Caramel Iced Capp': 'item_39525',
    'Bacon Grilled Cheese Melt': 'item_35680',
    'Turkey Bacon Club': 'item_42798',
    'Potato Wedges': 'item_26702',
}


def get(url, **kwargs):
    response = requests.get(url, timeout=45, **kwargs)
    response.raise_for_status()
    return response


def main():
    response = get(API, params={'query': QUERY})
    catalogue = response.json()['result']
    with (ROOT / 'reports/tim-hortons/image-extract-nutrition.csv').open(encoding='utf-8', newline='') as source:
        names = [row['item'] for row in csv.DictReader(source) if row['status'] in COMPLETE]
    assert set(names) == set(NAMES), 'Review image mappings when the published item list changes.'
    matched = {}
    for name in names:
        choices = [product for product in catalogue
                   if product['name']['en'].strip() == NAMES[name]
                   and (product.get('image') or {}).get('asset', {}).get('url')]
        assert choices, f'No official image for {name}'
        choices.sort(key=lambda product: ('/prod_th_ca/' not in product['image']['asset']['url'],
                                          product['_type'] != 'item', product['_id']))
        product = next((product for product in choices if product['_id'] == IDS.get(name)), choices[0])
        url = product['image']['asset']['url']
        assert urlparse(url).hostname == 'cdn.sanity.io' and '/czqk28jt/' in url
        matched[name] = {'source': 'https://www.timhortons.ca/menu', 'catalogueSource': response.url,
                         'sourceId': product['_id'], 'sourceProduct': product['name']['en'].strip(),
                         'imageUrl': url}

    def download(url):
        filename = 'tim-hortons-' + hashlib.sha256(url.encode()).hexdigest()[:16] + '.webp'
        path = DEST / filename
        if not path.exists():
            raw = get(url, params={'w': 480, 'auto': 'format'}).content
            with Image.open(io.BytesIO(raw)) as source:
                source = source.convert('RGBA')
                assert source.width >= 100 and source.height >= 100, url
                source.thumbnail((320, 320), Image.Resampling.LANCZOS)
                # Square padding preserves the complete product in existing cover thumbnails.
                square = Image.new('RGBA', (320, 320), (0, 0, 0, 0))
                square.alpha_composite(source, ((320 - source.width) // 2, (320 - source.height) // 2))
                square, _ = remove_white_backdrop(square, filename)
                square.save(path, 'WEBP', quality=90, method=6)
        with Image.open(path) as image:
            image.verify()
        return url, filename

    with ThreadPoolExecutor(max_workers=6) as pool:
        downloaded = dict(pool.map(download, sorted({entry['imageUrl'] for entry in matched.values()})))
    for entry in matched.values():
        entry['image'] = downloaded[entry['imageUrl']]
    MANIFEST.write_text(json.dumps({'source': 'https://www.timhortons.ca/menu', 'products': matched, 'missing': []},
                                   ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(matched)} Tim Hortons items matched to {len(downloaded)} official photos.')


if __name__ == '__main__':
    main()
