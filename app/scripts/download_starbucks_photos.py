"""Download product artwork matched by ID/form from the official Canadian menu."""
import csv
import hashlib
import io
import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlparse

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / 'app/assets/foods'
MANIFEST = DEST / 'starbucks-sources.json'
MENU_URL = 'https://www.starbucks.ca/apiproxy/v1/ordering/menu'


def products(nodes):
    for node in nodes:
        yield from node.get('products', [])
        yield from products(node.get('children', []))


def get(url):
    response = requests.get(url, headers={'Accept-Language': 'en-CA'}, timeout=45)
    response.raise_for_status()
    return response


def main():
    menu = get(MENU_URL).json()
    index = {(str(p['productNumber']), p['formCode'].lower()): p for p in products(menu['menus'])}
    matched, missing = {}, []
    for filename in ('menu-items.csv', 'drink-items.csv'):
        with (ROOT / 'reports/starbucks' / filename).open(encoding='utf-8-sig', newline='') as source:
            for row in csv.DictReader(source):
                name = row['item']
                if name in matched or name in missing:
                    continue
                if row.get('product_number'):
                    key = (row['product_number'], row['form_code'].lower())
                else:
                    match = re.search(r'/product/(\d+)/([^/]+)', row['source_url'])
                    key = tuple(match.groups()) if match else None
                product = index.get(key)
                if not product or not product.get('imageURL'):
                    missing.append(name)
                    continue
                image_url = product['imageURL']
                assert urlparse(image_url).hostname == 'cloudassets.starbucks.com'
                matched[name] = {
                    'source': 'https://www.starbucks.ca/menu' + product['uri'],
                    'menuSource': MENU_URL, 'sourceProduct': product['name'],
                    'productNumber': product['productNumber'], 'formCode': product['formCode'],
                    'imageUrl': image_url,
                }
    # Each size shares its actual product's photo. Some products also share artwork.
    urls = sorted({item['imageUrl'] for item in matched.values()})

    def download(url):
        filename = 'starbucks-' + hashlib.sha256(url.encode()).hexdigest()[:16] + '.jpg'
        path = DEST / filename
        if not path.exists():
            data = get(url + '?wid=320&hei=320&fmt=jpeg&qlt=85').content
            with Image.open(io.BytesIO(data)) as photo:
                assert photo.width >= 100 and photo.height >= 100, url
                photo.convert('RGB').save(path, 'JPEG', quality=88, optimize=True)
        with Image.open(path) as photo:
            photo.verify()
        return url, filename

    with ThreadPoolExecutor(max_workers=6) as pool:
        downloaded = dict(pool.map(download, urls))
    for entry in matched.values():
        entry['image'] = downloaded[entry['imageUrl']]
    MANIFEST.write_text(json.dumps({'source': MENU_URL, 'products': matched, 'missing': missing},
                                   ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{len(matched)} products matched to {len(downloaded)} downloaded official images.', flush=True)
    print('Missing:', json.dumps(missing), flush=True)


if __name__ == '__main__':
    main()
