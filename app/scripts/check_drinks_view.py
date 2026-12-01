"""Check the drinks picker, shared station ordering, and saved drink context."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in (320, 390):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="drink"]').click()
            sheet = page.locator('#add-meal-dialog')
            await expect(sheet).to_be_visible()
            # Closing an untouched picker must not create an empty review.
            await sheet.locator('.add-meal-close').click()
            await expect(page.locator('#add-tray-types')).to_be_visible()
            await expect(page.locator('#add-tray-review')).not_to_be_visible()
            await page.locator('[data-add-type="drink"]').click()
            # Cafe location changes preserve Drinks and hide food categories/results.
            for venue, catalogue in [('Starbucks', 'nutritionStarbucks'), ('Tim Hortons', 'nutritionTimHortons')]:
                await sheet.locator('.add-meal-location').click()
                await sheet.locator(f'[data-location="{venue}"]').click()
                await expect(sheet.locator('.menu-foods')).to_have_attribute('aria-label', f'{venue} drinks')
                categories = await page.evaluate(f'window.{catalogue}.categories')
                for category in categories:
                    await expect(sheet.locator(f'.station-chip[data-station="{category["id"]}"]')).to_have_count(1 if category['meal'] == 'Drink' else 0)
                expected = await page.evaluate(f'window.{catalogue}.products.filter(food => food.isBeverage).length')
                await expect(sheet.locator('.menu-food:not(.menu-food--addin)')).to_have_count(expected)
                await sheet.locator('#menu-search').fill('sandwich')
                await expect(sheet.locator('.menu-food')).to_have_count(0)
                await sheet.locator('#menu-search').fill('')
            await sheet.locator('.add-meal-location').click()
            await sheet.locator('[data-location="Vending Machines"]').click()
            await expect(sheet.locator('.menu-foods')).to_have_attribute('aria-label', 'Vending Machine drinks')
            await expect(sheet.locator('.menu-food')).to_have_count(0)
            await expect(sheet.locator('[data-station="snack-machine"]')).to_have_count(0)
            await expect(sheet.locator('.menu-empty')).to_be_visible()
            await expect(sheet.locator('.menu-empty')).to_have_text('No vending machine drinks available yet.')
            # Closing an empty vending picker returns to the add choices.
            await sheet.locator('.add-meal-close').click()
            await expect(page.locator('#add-tray-types')).to_be_visible()
            await page.locator('[data-add-type="drink"]').click()
            await expect(sheet.locator('.meal-picker-label')).to_have_text('All Drinks')
            groups = sheet.locator('.menu-food-group')
            await expect(groups.first.locator('.menu-station-toggle')).to_have_text('Drink Station')
            await expect(sheet.locator('[id$="drink-station-content"]')).to_have_count(1)
            assert await sheet.locator('.station-chip').nth(1).inner_text() == 'Drink Station'
            names = await sheet.locator('.food-name').all_text_contents()
            assert len(names) == len(set(names)), names
            assert names[0] == 'Water' and len(names) > 14, names
            assert all('Smoothie' in name for name in names[14:]), names
            assert all('Breakfast' in heading for heading in await groups.locator('.menu-station-toggle').all_text_contents() if heading != 'Drink Station')
            if width == 390:
                await page.screenshot(path=str(ROOT / '.dev/all-drinks-top.png'))
                await sheet.locator('.menu-content').evaluate('el => el.scrollTop = el.scrollHeight')
                await page.screenshot(path=str(ROOT / '.dev/all-drinks-smoothies.png'))
            for meal, count in [('Lunch', 14), ('Breakfast', len(names)), ('All', len(names))]:
                await sheet.locator('#menu-title .meal-picker-toggle').click()
                await sheet.locator(f'#meal-picker-menu [data-meal="{meal}"]').click()
                await expect(sheet.locator('.food-name')).to_have_count(count)
                assert 'Drink Station' in await groups.first.locator('.menu-station-toggle').inner_text()
            water = sheet.locator('.menu-food').filter(has=page.get_by_text('Water', exact=True))
            await water.locator('.food-add').click()
            tray = page.locator('#add-tray')
            await expect(sheet).not_to_be_visible()
            await expect(tray.locator('#add-tray-title-label')).to_have_text('Add to Drinks')
            await tray.locator('.add-tray-more').click()
            await expect(sheet.locator('.meal-picker-label')).to_have_text('All Drinks')
            smoothie = sheet.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Smoothie')).first
            smoothie_name = await smoothie.locator('.food-name').inner_text()
            await smoothie.locator('.food-add').click()
            await expect(sheet).not_to_be_visible()
            await expect(tray.locator('.add-tray-items .add-tray-item')).to_have_count(2)
            await tray.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            assert sorted(entry['name'] for entry in saved) == sorted(['Water', smoothie_name]), saved
            assert all(entry['kind'] == 'drink' for entry in saved), saved
            # A drink saved through this view is available from Track's Drinks group.
            await page.evaluate("location.hash = 'track'")
            await page.locator('.track-drinks .track-add').click()
            await expect(sheet.locator('.meal-picker-label')).to_have_text('All Drinks')
            await expect(groups.first.locator('.menu-station-toggle')).to_have_text('Drink Station')
            await sheet.locator('.add-meal-close').click()
            await tray.locator('.add-tray-close').click()
            # Home's drink entry uses the same picker.
            await page.evaluate("location.hash = 'home'")
            await page.locator('[data-home-add="drink"]').click()
            await expect(sheet.locator('.meal-picker-label')).to_have_text('All Drinks')
            coffee = sheet.locator('.menu-food').filter(has=page.get_by_text('Coffee (Ethical Bean)', exact=True))
            await coffee.locator('.food-add').click()
            card = tray.locator('.add-tray-items .add-tray-ingredient-group')
            await card.locator('.add-tray-add-ingredient').click()
            focused = sheet.locator('.is-focused-ingredients')
            await expect(focused).to_be_visible()
            await focused.locator('.menu-food').filter(has=page.get_by_text('Sugar', exact=True)).locator('.food-add').click()
            await sheet.locator('.add-meal-selection-done').click()
            await expect(card.locator('.add-tray-item')).to_have_count(2)
            await tray.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            assert all(entry['kind'] == 'drink' for entry in saved), saved
            # Returning to the normal menu restores its original station ordering.
            await page.evaluate("location.hash = 'menu'")
            await expect(page.locator('.station-chip').last).to_have_text('Drink Station')
            assert not errors, errors
            print(f'PASS {width}px: Drink Station once and first; published smoothies; all drink entry points; Add More; add-ins; save as Drinks; restore normal menu')
            await page.close()
        await browser.close()

asyncio.run(main())
