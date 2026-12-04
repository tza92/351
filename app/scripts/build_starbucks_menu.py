"""Build the app catalogue from the researched Starbucks CSVs (no network calls)."""
import csv
import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'reports/starbucks'
OUTPUT = ROOT / 'app/src/data/starbucks.js'
EXCLUDED_FOODS = {
    'Beyond Meat, Cheddar & Egg Sandwich',
    'Southwest Potato, Black Bean & Egg Wrap',
}
# Match by drink name so every available size of each selection is included.
MENU_DRINKS = {
    # Hot Coffee & Espresso
    'Featured Blonde Roast - True North Blend',
    'Featured Medium Roast - Pike Place Roast',
    'Featured Starbucks Dark Roast Coffee',
    'Decaf Pike Place Roast',
    'Caffè Americano',
    'Caffè Latte',
    'Caramel Brûlé Latte',
    'Sugar Cookie Oat Latte',
    'Pumpkin Spice Latte',
    'Vanilla Protein Latte',
    'Starbucks Blonde Vanilla Latte',
    'Cappuccino',
    'Caffè Mocha',
    'Peppermint Mocha',
    'White Chocolate Mocha',
    'Caramel Macchiato',
    'Flat White',
    'Espresso',
    # Cold Coffee & Espresso
    'Cold Brew',
    'Pumpkin Cream Cold Brew',
    'Vanilla Sweet Cream Cold Brew',
    'Salted Caramel Cream Cold Brew',
    'Nondairy Vanilla Cold Brew',
    'Nitro Cold Brew',
    'Starbucks Iced Coffee Blend',
    'Iced Shaken Espresso',
    'Iced Brown Sugar Oat Shaken Espresso',
    'Iced Espresso',
    'Iced Caffè Americano',
    'Iced Caffè Latte',
    'Iced Pumpkin Spice Latte',
    'Iced Vanilla Protein Latte',
    'Iced Starbucks Blonde Vanilla Latte',
    'Iced Oat Latte',
    'Iced Caffè Mocha',
    'Iced White Chocolate Mocha',
    'Iced Caramel Macchiato',
    # Protein Beverages
    'Iced Protein Matcha',
    # Chai
    'Chai Latte',
    'Iced Chai Latte',
    'Gingerbread Chai',
    'Iced Pumpkin Cream Chai',
    # Matcha
    'Iced Matcha Latte',
    'Matcha Latte',
    'Iced Lavender Cream Matcha',
    # Hot Tea
    'Honey Citrus Mint Tea',
    'Mint Majesty Tea',
    'Earl Grey Tea',
    'London Fog Latte',
    # Iced Tea
    'Iced Black Tea',
    'Iced Green Tea',
    'Iced Peach Green Tea',
    'Iced Peach Green Tea Lemonade',
    'Iced Passion Tango Tea',
    # Refreshers
    'Strawberry Açaí Lemonade Refresher',
    'Mango Dragonfruit Lemonade Refresher',
    'Pink Drink',
    'Dragon Drink',
    'Strawberry Açaí Refresher',
    'Mango Dragonfruit Refresher',
    'Cool Lime Refresher',
    # Coffee Frappuccino
    'Caramel Ribbon Crunch Frappuccino Blended Beverage',
    'Caramel Frappuccino Blended Beverage',
    'Mocha Cookie Crumble Frappuccino Blended Beverage',
    'Mocha Frappuccino Blended Beverage',
    'Coffee Frappuccino Blended Beverage',
    # Crème Frappuccino
    'Vanilla Bean Crème',
    'Strawberry Crème',
    'Matcha Crème Frappuccino Blended Beverage',
    # Hot Chocolate, Lemonade & More
    'Hot Chocolate',
    'Peppermint Hot Chocolate',
    'Lemonade',
    # Bottled Beverages
    'EARTH Water - 500 mL',
    'Montellier Sparkling Water',
    'Kiju Organic Apple Juice',
}
NUTRIENTS = [
    ('calories_kcal', 'Calories', 'kcal'),
    ('protein_g', 'Protein (g)', 'g'),
    ('carbohydrates_g', 'Total Carbohydrates (g)', 'g'),
    ('fat_g', 'Total Fat (g)', 'g'),
    ('saturated_fat_g', 'Saturated Fat (g)', 'g'),
    ('trans_fat_g', 'Trans Fat (g)', 'g'),
    ('fibre_g', 'Dietary Fiber (g)', 'g'),
    ('sugar_g', 'Sugars (g)', 'g'),
    ('sodium_mg', 'Sodium (mg)', 'mg'),
    ('cholesterol_mg', 'Cholesterol (mg)', 'mg'),
]


def slug(value):
    ascii_text = unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', ascii_text.lower()).strip('-')


def number(value):
    return float(value) if value and value.strip() else None


def build():
    products, categories = [], {}
    photo_manifest = ROOT / 'app/assets/foods/starbucks-sources.json'
    photos = json.loads(photo_manifest.read_text(encoding='utf-8'))['products'] if photo_manifest.exists() else {}
    for filename, drink in [('menu-items.csv', False), ('drink-items.csv', True)]:
        with (SOURCE / filename).open(encoding='utf-8-sig', newline='') as source:
            for row in csv.DictReader(source):
                if drink and row['item'] not in MENU_DRINKS:
                    continue
                if not drink and row['item'] in EXCLUDED_FOODS:
                    continue
                category = row['category']
                station = 'starbucks-' + slug(category)
                meal = 'Drink' if drink else 'Breakfast' if category == 'All Day Breakfast' else 'Lunch'
                categories.setdefault(station, {'id': station, 'name': category, 'meal': meal})
                size = row.get('size', '')
                name = row['item'] + (f' · {size}' if size else '')
                serving = ', '.join(dict.fromkeys(filter(None, [size, row.get('serving_size', '')]))) if drink else '1 serving'
                nutrients = [[label, number(row[column]), unit] for column, label, unit in NUTRIENTS if row.get(column, '').strip()]
                facts = {
                    'name': name, 'portion': serving, 'calories': number(row['calories_kcal']),
                    'nutrients': nutrients, 'ingredients': '', 'allergens': [],
                    'sourceUrl': row['source_url'], 'starbucks': True,
                    'basis': row['nutrition_basis'], 'notes': row['notes'],
                    'estimated': 'estimate' in row['notes'].lower(),
                }
                if drink:
                    facts['caffeineMg'] = number(row.get('caffeine_mg'))
                    facts['caffeineMaxMg'] = number(row.get('caffeine_max_mg'))
                products.append({
                    'productId': slug(name), 'name': name, 'sourceName': row['item'],
                    'category': category, 'meal': meal, 'station': station,
                    'serving': serving, 'diets': [], 'meats': [], 'isBeverage': drink,
                    'source': row['source_url'], 'nutrition': facts,
                    **({'image': photos[row['item']]['image'], 'imageScale': 1.65} if row['item'] in photos else {}),
                })
    assert len({p['productId'] for p in products}) == len(products), 'Duplicate product IDs'
    missing_drinks = MENU_DRINKS - {p['sourceName'] for p in products if p['isBeverage']}
    assert not missing_drinks, f'Selected Starbucks drinks missing from source: {sorted(missing_drinks)}'
    assert all(p['nutrition']['calories'] is not None for p in products)
    catalogue = {'categories': list(categories.values()), 'products': products}
    OUTPUT.write_text('// Generated by app/scripts/build_starbucks_menu.py from researched local CSVs.\n'
                      + 'window.nutritionStarbucks = ' + json.dumps(catalogue, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
    print(f'Built {len(products)} Starbucks choices in {len(categories)} categories.')


if __name__ == '__main__':
    build()
