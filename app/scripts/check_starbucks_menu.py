"""Verify Starbucks coverage, size-specific nutrition and saved tracking in Chromium."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    manifest = json.loads((ROOT / 'app/assets/foods/starbucks-sources.json').read_text(encoding='utf-8'))
    assert len(manifest['products']) == 209
    assert set(manifest['missing']) == {'Beyond Meat, Cheddar & Egg Sandwich', 'Southwest Potato, Black Bean & Egg Wrap'}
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
            await page.locator('[data-menu-location="Starbucks"]').click()
            rows = page.locator('.menu-foods .menu-food')
            await expect(rows).to_have_count(651)
            products = await page.evaluate('window.nutritionStarbucks.products')
            for product in products:
                photo = manifest['products'].get(product['sourceName'])
                assert product.get('image') == (photo['image'] if photo else None), product['name']
                if photo:
                    assert photo['imageUrl'].startswith('https://cloudassets.starbucks.com/')
            await expect(rows.locator('.food-thumbnail img')).to_have_count(649)
            await expect(rows.locator('.food-thumbnail--placeholder')).to_have_count(2)
            # Decode every image, including lazy images below the viewport.
            await page.locator('.menu-foods img').evaluate_all('''images => Promise.all(images.map(async image => {
                image.loading = 'eager';
                await image.decode();
                if (!image.naturalWidth) throw new Error('Broken product image: ' + image.src);
            }))''')
            await expect(page.locator('.station-chip')).to_have_count(15)
            await expect(page.locator('.menu-calendar-toggle')).not_to_be_visible()
            await expect(page.locator('.menu-foods')).to_have_attribute('aria-label', 'Starbucks food and drinks')
            assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            await page.locator('[data-station="starbucks-all-day-lunch"]').click()
            await expect(rows).to_have_count(5)
            await page.locator('[data-station="all"]').click()
            search = page.locator('#menu-search')
            await search.fill('Caffè Americano')
            assert await rows.count() >= 4
            short = rows.filter(has=page.locator('.food-name', has_text='Caffè Americano · Short')).filter(has_not=page.locator('.food-name', has_text='Iced'))
            await short.locator('[data-action="nutrition"]').click()
            panel = page.locator('#nutrition-dialog')
            await expect(panel.locator('.nutrition-serving')).to_contain_text('Short, 236 ml')
            await expect(panel.locator('.nutrition-calories')).to_contain_text('4')
            await expect(panel.locator('.nutrition-content')).to_contain_text('Caffeine: 75 mg')
            assert (await panel.locator('a').get_attribute('href')).startswith('https://www.starbucks.ca/')
            await panel.locator('.nutrition-close').click()
            await short.locator('[data-action="edit"]').click()
            await expect(page.locator('#portion-unit-toggle')).to_be_disabled()
            await page.locator('#quantity-input').fill('2')
            await page.locator('.portion-save').click()
            await short.locator('.food-add').click()
            await expect(page.locator('#add-tray')).to_be_visible()
            await expect(page.locator('.add-tray-items img').first).to_be_visible()
            await page.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            item = next(item for item in saved if item['name'] == 'Caffè Americano · Short')
            assert item['kind'] == 'drink' and item['quantity'] == 2 and item['calories'] == 4, item
            assert item['serving'] == 'Short, 236 ml'
            assert item['image'] == manifest['products']['Caffè Americano']['image']
            await page.evaluate("location.hash = 'menu'")
            await search.fill('Beyond Meat')
            await expect(rows).to_have_count(1)
            await rows.locator('[data-action="nutrition"]').click()
            await expect(panel.locator('.nutrition-content')).to_contain_text('Per estimated serving')
            await expect(panel.locator('.nutrition-content')).to_contain_text('Prototype estimate')
            await panel.locator('.nutrition-close').click()
            await search.fill('')
            # The meal sheet must return lunch items to the tray even when opened for breakfast.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            sheet = page.locator('#add-meal-dialog')
            await sheet.locator('.add-meal-location').click()
            await sheet.locator('[data-location="Starbucks"]').click()
            await sheet.locator('#menu-search').fill('Crispy Grilled Cheese')
            await sheet.locator('.food-add').click()
            await expect(sheet).not_to_be_visible()
            await expect(page.locator('.add-tray-items')).to_contain_text('Crispy Grilled Cheese')
            await page.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            cheese = next(item for item in saved if item['name'] == 'Crispy Grilled Cheese on Sourdough')
            assert cheese['meal'] == 'Lunch' and cheese['kind'] == 'meal', cheese
            await search.fill('')
            await page.evaluate("document.dispatchEvent(new CustomEvent('nutrition:datechange', {detail:{date:'2027-01-05'}}))")
            await expect(rows).to_have_count(651)
            await page.screenshot(path=str(ROOT / f'.dev/starbucks-menu-{width}.png'))
            assert not errors, errors
            await page.close()
        await browser.close()
    print('Starbucks passed at 320, 390 and 1100 px: photo coverage/loading, categories, sizes, nutrition, estimates, tray/track images and dates.')


asyncio.run(main())
