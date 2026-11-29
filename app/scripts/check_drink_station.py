import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
NAMES = ['Water', 'Diet Pepsi', '7UP', 'Schweppes', 'Dr Pepper', 'Brisk', 'Cranberry',
         'Coffee (Ethical Bean)', 'Tea (Four O Clock)', 'Milk', 'Chocolate Milk', 'Hot Chocolate', 'Cream', 'Sugar']

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in (320, 390, 1024):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate("location.hash = 'menu'")
            for meal in ('Breakfast', 'Lunch', 'Dinner', 'All'):
                await page.locator('#menu-title .meal-picker-toggle').click()
                await page.locator(f'#meal-picker-menu [data-meal="{meal}"]').click()
                assert await page.locator('.station-chip').last.inner_text() == 'Drink Station'
                groups = page.locator('.menu-food-group')
                assert 'Drink Station' in await groups.last.locator('.menu-station-heading').inner_text()
                await page.locator('.station-chip[data-station="drink-station"]').click()
                expected_groups = 3 if meal == 'All' else 1
                await expect(groups).to_have_count(expected_groups)
                for group in await groups.all():
                    names = await group.locator('.food-name').all_text_contents()
                    assert sorted(names) == sorted(NAMES), names
            await page.locator('#menu-title .meal-picker-toggle').click()
            await page.locator('#meal-picker-menu [data-meal="Breakfast"]').click()
            images = page.locator('.menu-foods .food-thumbnail img')
            await expect(images).to_have_count(len(NAMES))
            await images.evaluate_all("images => images.forEach(image => image.loading = 'eager')")
            await page.wait_for_function("[...document.querySelectorAll('.menu-foods .food-thumbnail img')].every(image => image.complete && image.naturalWidth > 0)")
            if width == 320:
                await page.screenshot(path=str(ROOT / '.dev/drink-station-natural-menu-320.png'))
            coffee = page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Coffee (Ethical Bean)'))
            await coffee.locator('.food-info').click()
            await expect(page.locator('.nutrition-note')).to_contain_text('unavailable')
            await page.keyboard.press('Escape')
            await coffee.locator('.food-add').click()
            tray = page.locator('#add-tray')
            card = tray.locator('.add-tray-items .add-tray-ingredient-group')
            await expect(card.locator('h3')).to_have_text('Coffee & Tea')
            await expect(card.locator('.add-tray-item')).to_have_count(1)
            await card.locator('.add-tray-add-ingredient').click()
            sheet = page.locator('#add-meal-dialog')
            focused = sheet.locator('.is-focused-ingredients')
            await expect(focused).to_be_visible()
            await expect(focused.locator('.menu-ingredients-heading')).to_have_text('Coffee & Tea - pick your add-ins')
            assert sorted(await focused.locator('.food-name').all_text_contents()) == sorted(['Coffee (Ethical Bean)', 'Tea (Four O Clock)', 'Cream', 'Sugar'])
            cream = focused.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Cream'))
            await cream.locator('.food-add').click()
            sugar = focused.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Sugar'))
            await expect(sugar.locator('.food-serving')).to_have_text('1 tsp')
            await sugar.locator('.food-add').click()
            await sheet.locator('.add-meal-selection-done').click()
            await expect(card.locator('.add-tray-item')).to_have_count(3)
            await tray.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            assert sorted(entry['name'] for entry in saved) == ['Coffee (Ethical Bean)', 'Cream', 'Sugar'], saved
            assert all(entry['ingredientGroup']['name'] == 'Coffee & Tea' for entry in saved)
            assert all(entry['image'].startswith('drink-station-natural-') for entry in saved)
            # The normal meal tray exposes the same final station for each pill.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Lunch"]').click()
            await expect(sheet).to_be_visible()
            for meal in ('Breakfast', 'Lunch', 'Dinner'):
                await sheet.locator('#menu-title .meal-picker-toggle').click()
                await sheet.locator(f'#meal-picker-menu [data-meal="{meal}"]').click()
                assert await sheet.locator('.station-chip').last.inner_text() == 'Drink Station'
                await sheet.locator('.station-chip[data-station="drink-station"]').click()
                await expect(sheet.locator('.food-name')).to_have_count(len(NAMES))
            assert not errors, errors
            print(f'PASS {width}px: all meal menus and trays; {len(NAMES)} items; cream and sugar add-ins; save and nutrition fallback')
            await page.close()
        await browser.close()

asyncio.run(main())
