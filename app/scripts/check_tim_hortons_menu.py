"""Check original-image coverage, sourced servings and Tim Hortons tracking."""
import asyncio
import csv
import json
from pathlib import Path

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    manifest = json.loads((ROOT / 'app/assets/foods/tim-hortons-sources.json').read_text(encoding='utf-8'))
    assert len(manifest['products']) == 31 and manifest['missing'] == []
    with (ROOT / 'reports/tim-hortons/image-extract-nutrition.csv').open(encoding='utf-8', newline='') as source:
        expected = {row['item']: row for row in csv.DictReader(source)
                    if row['status'] in {'guide_match', 'historical_guide_match', 'api_recipe_match'}}
    assert len(expected) == 31
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in (320, 390, 1100):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script('localStorage.clear()')
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate("location.hash = 'menu'")
            await page.locator('#menu-title .meal-picker-toggle').click()
            await page.locator('.menu-other-toggle').click()
            await page.locator('[data-menu-location="Tim Hortons"]').click()
            rows = page.locator('.menu-foods .menu-food')
            await expect(rows).to_have_count(31)
            await expect(rows.locator('.food-thumbnail img')).to_have_count(31)
            await expect(rows.locator('.food-thumbnail--placeholder')).to_have_count(0)
            await rows.locator('img').evaluate_all('''images => Promise.all(images.map(async image => {
                image.loading = 'eager';
                await image.decode();
                if (!image.naturalWidth) throw new Error('Broken photo: ' + image.src);
            }))''')
            assert set(await rows.locator('.food-name').all_text_contents()) == set(expected)
            data = await page.evaluate('window.nutritionTimHortons')
            for product in data['products']:
                source = expected[product['name']]
                photo = manifest['products'][product['name']]
                assert product['image'] == photo['image']
                assert photo['imageUrl'].startswith('https://cdn.sanity.io/images/czqk28jt/')
                assert product['nutrition']['calories'] == float(source['calories_kcal'])
                facts = {name: value for name, value, _ in product['nutrition']['nutrients']}
                for column, name in [('protein_g', 'Protein (g)'), ('fat_g', 'Total Fat (g)'),
                                     ('carbohydrates_g', 'Total Carbohydrates (g)'), ('fibre_g', 'Dietary Fiber (g)')]:
                    assert facts[name] == float(source[column]), product['name']
            assert sum(product['nutrition']['historical'] for product in data['products']) == 6
            assert all('bun pictured is not included' in product['nutrition']['notes']
                       for product in data['products'] if product['name'] in ('Cream of Broccoli Soup', 'Chili'))
            await expect(page.locator('.station-chip')).to_have_count(12)
            await expect(page.locator('.menu-calendar-toggle')).not_to_be_visible()
            await expect(page.locator('.menu-foods')).to_have_attribute('aria-label', 'Tim Hortons food and drinks')
            await page.locator('[data-station="tim-hortons-breakfast"]').click()
            await expect(rows).to_have_count(5)
            await page.locator('[data-station="all"]').click()
            search = page.locator('#menu-search')
            await search.fill('Caramel Toffee Latte')
            await expect(rows).to_have_count(1)
            await rows.locator('[data-action="nutrition"]').click()
            panel = page.locator('#nutrition-dialog')
            await expect(panel.locator('.nutrition-serving')).to_contain_text('Medium')
            await expect(panel.locator('.nutrition-calories')).to_contain_text('300')
            await expect(panel.locator('.nutrition-content')).to_contain_text('Historical Canadian nutrition')
            assert await panel.locator('a').get_attribute('href') == expected['Caramel Toffee Latte']['source_url']
            await panel.locator('.nutrition-close').click()
            await search.fill('Vanilla Iced Latte')
            await rows.locator('[data-action="edit"]').click()
            await expect(page.locator('#portion-unit-toggle')).to_be_disabled()
            await expect(page.locator('#portion-unit-value')).to_have_text('Medium')
            await page.locator('#quantity-input').fill('2')
            await page.locator('.portion-save').click()
            await rows.locator('.food-add').click()
            await expect(page.locator('#add-tray')).to_be_visible()
            await expect(page.locator('.add-tray-items img').first).to_be_visible()
            await page.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            drink = next(item for item in saved if item['name'] == 'Vanilla Iced Latte')
            assert drink['kind'] == 'meal' and drink['meal'] == 'Breakfast' and drink['quantity'] == 2 and drink['calories'] == 210, drink
            assert drink['serving'] == 'Medium' and drink['macros'] == [33, 4.5, 8], drink
            assert drink['image'] == manifest['products']['Vanilla Iced Latte']['image']
            await page.evaluate("location.hash = 'menu'")
            # A lunch food chosen from a breakfast sheet must remain visible in review.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            sheet = page.locator('#add-meal-dialog')
            await sheet.locator('.add-meal-location').click()
            await sheet.locator('[data-location="Tim Hortons"]').click()
            await sheet.locator('#menu-search').fill('BLT')
            await sheet.locator('.food-add').click()
            await expect(sheet).not_to_be_visible()
            await expect(page.locator('.add-tray-items')).to_contain_text('BLT')
            await page.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            food = next(item for item in saved if item['name'] == 'BLT')
            assert food['meal'] == 'Lunch' and food['kind'] == 'meal' and food['calories'] == 490, food
            assert food['image'] == manifest['products']['BLT']['image']
            await search.fill('')
            await page.evaluate("document.dispatchEvent(new CustomEvent('nutrition:datechange', {detail:{date:'2027-01-05'}}))")
            await expect(rows).to_have_count(31)
            assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            await page.screenshot(path=str(ROOT / f'.dev/tim-hortons-menu-{width}.png'))
            assert not errors, errors
            await page.close()
        await browser.close()
    print('Tim Hortons passed at 320, 390 and 1100 px: all 31 photos load, exact nutrients, historical labels, quantities, tray/track images and dates.')


asyncio.run(main())
