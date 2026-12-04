"""Verify Starbucks coverage, grouped sizes, size-specific nutrition and tracking."""
import asyncio
import json
import sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    manifest = json.loads((ROOT / 'app/assets/foods/starbucks-sources.json').read_text(encoding='utf-8'))
    assert len(manifest['products']) == 209
    assert set(manifest['missing']) == {'Beyond Meat, Cheddar & Egg Sandwich', 'Southwest Potato, Black Bean & Egg Wrap'}
    async with async_playwright() as p:
        engine = p.webkit if '--webkit' in sys.argv else p.chromium
        browser = await engine.launch(headless=True)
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
            rows = page.locator('.menu-foods .menu-food:not(.menu-food--addin)')
            await expect(rows).to_have_count(283)
            products = await page.evaluate('window.nutritionStarbucks.products')
            assert len({product['sourceName'] for product in products if product['isBeverage']}) == 75
            for product in products:
                photo = manifest['products'].get(product['sourceName'])
                assert product.get('image') == (photo['image'] if photo else None), product['name']
                if photo:
                    assert photo['imageUrl'].startswith('https://cloudassets.starbucks.com/')
            await expect(page.locator('.menu-foods .food-thumbnail img')).to_have_count(90)
            await expect(page.locator('.menu-station-content > .menu-food-list > li')).to_have_count(90)
            await expect(page.locator('.menu-product-toggle[aria-expanded="true"]')).to_have_count(0)
            await expect(rows.locator('.food-thumbnail--placeholder')).to_have_count(0)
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
            await page.locator('[data-station="starbucks-bottled-beverages"]').click()
            bottles = page.locator('.menu-station-content > .menu-food-list > .menu-food')
            await expect(bottles.locator('.food-name')).to_have_text([
                'EARTH Water - 500 mL', 'Montellier Sparkling Water', 'Kiju Organic Apple Juice'])
            await expect(bottles.locator('.food-serving')).to_have_text(['500 ml', '355 ml', '200 ml'])
            await expect(bottles.locator('.food-quantity:visible')).to_have_count(3)
            await expect(bottles.locator('.food-add:visible')).to_have_count(3)
            await expect(page.locator('.menu-foods .menu-product-toggle')).to_have_count(0)
            await page.locator('[data-station="starbucks-all-day-lunch"]').click()
            await expect(rows).to_have_count(5)
            await page.locator('[data-station="all"]').click()
            search = page.locator('#menu-search')
            await search.fill('Chocolate Cream Cold Brew')
            await expect(rows).to_have_count(0)
            await search.fill('Caffè Americano')
            assert await rows.count() >= 4
            americano = page.locator('.menu-product-card').filter(has=page.locator('.menu-product-title', has_text='Caffè Americano')).filter(has_not=page.locator('.menu-product-title', has_text='Iced'))
            await expect(americano).to_have_count(1)
            await expect(americano.locator('.food-thumbnail img')).to_have_count(1)
            toggle = americano.locator('.menu-product-toggle')
            options = americano.locator('.menu-product-sizes')
            await expect(toggle).to_have_attribute('aria-expanded', 'false')
            await expect(options).not_to_be_visible()
            await toggle.click()
            await expect(toggle).to_have_attribute('aria-expanded', 'true')
            await expect(americano.locator('.menu-product-heading')).to_have_css('background-color', 'rgb(61, 63, 67)')
            assert await toggle.get_attribute('aria-controls') == await options.get_attribute('id')
            await toggle.click()
            await expect(options).not_to_be_visible()
            await expect(americano.locator('.menu-product-heading')).to_have_css('background-color', 'rgb(46, 47, 49)')
            await expect(americano.locator('.menu-product-title')).to_be_visible()
            await search.fill('Caffè American')
            await expect(americano.locator('.menu-product-toggle')).to_have_attribute('aria-expanded', 'false')
            await americano.locator('.menu-product-toggle').focus()
            await americano.locator('.menu-product-toggle').press('Enter')
            await expect(options).to_be_visible()
            await page.emulate_media(reduced_motion='no-preference')
            # Reverse a closing animation immediately, then finish another close.
            await americano.evaluate('''card => {
                const toggle = card.querySelector('.menu-product-toggle');
                const sizes = card.querySelector('.menu-product-sizes');
                toggle.click();
                if (!sizes.getAnimations().length || !sizes.inert) throw new Error('Missing collapse animation');
                toggle.click();
                if (sizes.inert) throw new Error('Reopened options remain inert');
            }''')
            await options.evaluate('element => Promise.all(element.getAnimations().map(animation => animation.finished))')
            await expect(toggle).to_have_attribute('aria-expanded', 'true')
            await toggle.click()
            await options.evaluate('element => Promise.all(element.getAnimations().map(animation => animation.finished))')
            await expect(options).not_to_be_visible()
            await toggle.press('Enter')
            await options.evaluate('element => Promise.all(element.getAnimations().map(animation => animation.finished))')
            await expect(options).to_be_visible()
            await page.emulate_media(reduced_motion='reduce')
            await expect(americano.locator('.menu-food--size .food-name')).to_have_text(['Short', 'Tall', 'Grande', 'Venti'])
            short = americano.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Short'))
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
            await expect(page.locator('#add-tray')).to_be_visible()
            await expect(page.locator('.add-tray-items img').first).to_be_visible()
            await page.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            item = next(item for item in saved if item['name'] == 'Caffè Americano · Short')
            assert item['kind'] == 'meal' and item['meal'] == 'Breakfast' and item['quantity'] == 2 and item['calories'] == 4, item
            assert item['serving'] == 'Short, 236 ml'
            assert item['image'] == manifest['products']['Caffè Americano']['image']
            await page.evaluate("location.hash = 'menu'")
            for removed_food in ('Beyond Meat', 'Southwest Potato'):
                await search.fill(removed_food)
                await expect(rows).to_have_count(0)
            await search.fill('')
            # The meal sheet must return lunch items to the tray even when opened for breakfast.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            sheet = page.locator('#add-meal-dialog')
            await sheet.locator('.add-meal-location').click()
            await sheet.locator('[data-location="Starbucks"]').click()
            await sheet.locator('#menu-search').fill('Kiju Organic Apple Juice')
            await expect(sheet.locator('.menu-food .food-add')).to_be_visible()
            await expect(sheet.locator('.menu-product-toggle')).to_have_count(0)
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
            await expect(rows).to_have_count(283)
            await page.screenshot(path=str(ROOT / f'.dev/starbucks-menu-{width}.png'))
            # Sizes remain independent when selected together from one shared card.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await sheet.locator('.add-meal-location').click()
            await sheet.locator('[data-location="Starbucks"]').click()
            await sheet.locator('#menu-search').fill('Caffè Americano')
            sizes = sheet.locator('.menu-product-card').filter(has=page.locator('.menu-product-title', has_text='Caffè Americano')).filter(has_not=page.locator('.menu-product-title', has_text='Iced'))
            await expect(sizes.locator('.menu-product-toggle')).to_have_attribute('aria-expanded', 'false')
            await sizes.locator('.menu-product-toggle').click()
            await sheet.locator('.add-meal-select').click()
            await sizes.get_by_role('button', name='Select Caffè Americano · Tall', exact=True).click()
            await sizes.get_by_role('button', name='Select Caffè Americano · Grande', exact=True).click()
            grande = sizes.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Grande'))
            await grande.locator('.food-quantity').click()
            await page.locator('#quantity-input').fill('3')
            await page.locator('.portion-save').click()
            await expect(grande.locator('.food-serving')).to_have_text('473 ml')
            for label in ('Cream', 'Milk'):
                await sizes.get_by_role('button', name=f'Select Caffè Americano · {label}', exact=True).click()
            await expect(sheet.locator('.add-meal-selected-count')).to_have_text('4 New Selected')
            await sheet.locator('.add-meal-selection-done').click()
            await expect(page.locator('.add-tray-items .add-tray-item')).to_have_count(4)
            group = page.locator('.add-tray-items .add-tray-ingredient-group')
            await expect(group).to_have_count(1)
            await expect(group.locator('.add-tray-ingredient-heading')).to_have_text('Caffè Americano')
            await expect(group.locator('.add-tray-ingredient-heading')).not_to_be_visible()
            await expect(group.locator('.add-tray-item img')).to_have_count(4)
            assert sorted(await group.locator('.add-tray-item strong').all_text_contents()) == sorted(['Caffè Americano', 'Caffè Americano', 'Milk', 'Cream'])
            assert (await group.locator('.add-tray-item strong').all_text_contents())[:2] == ['Caffè Americano', 'Caffè Americano']
            await expect(group.locator('.add-tray-item').first.locator('p')).to_contain_text('Tall, 354 ml')
            assert await group.locator('.add-tray-item img').evaluate_all('images => images.every(image => image.getAttribute("src") === images[0].getAttribute("src"))')
            await group.locator('.add-tray-add-ingredient').click()
            await expect(sheet).to_be_visible()
            await expect(sheet.locator('.add-meal-location-label')).to_have_text('Starbucks')
            await expect(sheet.locator('#menu-search')).to_have_value('Caffè Americano')
            await sheet.get_by_role('button', name='Select Caffè Americano · Sugar', exact=True).click()
            await sheet.locator('.add-meal-selection-done').click()
            await expect(sheet).not_to_be_visible()
            await expect(group.locator('.add-tray-item img')).to_have_count(5)
            await page.locator('.add-tray-save').click()
            saved = await page.evaluate("window.nutritionTrack.getEntries('2027-01-05')")
            assert len(saved) == 5, saved
            assert len({entry['ingredientGroup']['station'] for entry in saved}) == 1
            assert all(entry['image'] == manifest['products']['Caffè Americano']['image'] for entry in saved)
            await page.evaluate("location.hash = 'track'")
            combo = page.locator('.track-combo').filter(has=page.locator('.track-combo-title', has_text='Caffè Americano'))
            await expect(combo.locator('.track-combo-title')).not_to_be_visible()
            titles = await combo.locator('.track-food strong').all_text_contents()
            assert titles[:2] == ['Caffè Americano', 'Caffè Americano'], titles
            assert set(titles[2:]) == {'Cream', 'Milk', 'Sugar'}, titles
            await expect(combo.locator('.track-food img')).to_have_count(5)
            servings = await combo.locator('.track-food-serving').all_text_contents()
            assert any('Tall, 354 ml' in text for text in servings[:2]), servings
            assert any('Grande, 473 ml' in text for text in servings[:2]), servings
            for size, quantity, serving in [('Tall', 1, '354 ml'), ('Grande', 3, '473 ml')]:
                entry = next(item for item in saved if item['name'] == f'Caffè Americano · {size}')
                assert entry['quantity'] == quantity and entry['serving'] == f'{size}, {serving}', entry
            assert not errors, errors
            await page.close()
        await browser.close()
    print(f'Starbucks {engine.name} passed at 320, 390 and 1100 px: shared product cards, size multiselect/quantities, nutrition, images, saved tracking and dates.')


asyncio.run(main())
