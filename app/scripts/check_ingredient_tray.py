"""Browser checks for grouped ingredients and focused ingredient selection."""
import asyncio
import re
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        for width in (390, 320):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate("location.hash = 'menu'")
            ingredients = page.locator('.menu-ingredients').filter(has=page.locator('.menu-ingredients-heading', has_text='Omelette'))
            first_name = await ingredients.locator('.food-name').first.inner_text()
            await ingredients.locator('.food-add').first.click()
            tray = page.locator('#add-tray')
            card = tray.locator('.add-tray-ingredient-group')
            await expect(card.locator('h3')).to_have_text('Omelette')
            await expect(card.locator('.add-tray-item')).to_have_count(1)
            # One direct action: no redundant More disclosure above the pill.
            footer = card.locator('.add-tray-ingredient-actions')
            await expect(footer.locator('button')).to_have_count(1)
            await expect(footer.locator('button')).to_have_text('Add Ingredient')
            assert await footer.locator('use').get_attribute('href') == '#plus'
            # An earlier station filter must not hide the requested ingredient group.
            await tray.locator('.add-tray-more').click()
            await page.locator('.station-chip[data-station="rise-and-dine"]').click()
            await page.locator('.add-meal-close').click()
            await card.locator('.add-tray-add-ingredient').click()
            sheet = page.locator('#add-meal-dialog')
            await expect(sheet).to_have_class(re.compile('is-ingredient-focus'))
            focused = sheet.locator('.is-focused-ingredients')
            await expect(focused).to_be_visible()
            selected_names = await focused.locator('.menu-food:has(.food-add[aria-pressed="true"]) .food-name').all_text_contents()
            assert selected_names == [first_name], selected_names
            bounds = await focused.bounding_box()
            assert bounds['y'] >= 0 and bounds['y'] + bounds['height'] <= 844, bounds
            assert await sheet.locator('.is-unfocused-ingredients').first.evaluate('el => el.inert')
            before = await page.locator('.menu-content').evaluate('el => el.scrollTop')
            await focused.hover()
            await page.mouse.wheel(0, 500)
            await page.wait_for_timeout(150)
            assert await page.locator('.menu-content').evaluate('el => el.scrollTop') == before
            await focused.locator('.food-add[aria-pressed="false"]').first.click()
            await page.locator('.add-meal-selection-done').click()
            await expect(sheet).not_to_be_visible()
            await expect(card.locator('.add-tray-item')).to_have_count(2)
            await card.locator('.add-tray-add-ingredient').click()
            await focused.locator('.food-add[aria-pressed="false"]').first.click()
            await page.keyboard.press('Escape')
            await expect(sheet).not_to_be_visible()
            await expect(card.locator('.add-tray-item')).to_have_count(2)
            await expect(page.locator('.station-chip[data-station="rise-and-dine"]')).to_have_attribute('aria-pressed', 'true')
            await tray.locator('.add-tray-save').click()
            saved = await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate)")
            assert len(saved) == 2 and all(item['ingredientGroup']['name'] == 'Omelette' for item in saved)
            # Saved ingredients retain their card when another topping is added.
            await page.locator('.station-chip[data-station="all"]').click()
            await ingredients.locator('.food-add[aria-pressed="false"]').first.click()
            await expect(tray.locator('.add-tray-other .add-tray-ingredient-group .add-tray-item')).to_have_count(2)
            await expect(tray.locator('.add-tray-items .add-tray-ingredient-group .add-tray-item')).to_have_count(1)
            # The regular Add tray uses the same grouping and focused picker.
            await tray.locator('.add-tray-close').click()
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await ingredients.locator('.food-add[aria-pressed="false"]').first.click()
            await expect(tray).not_to_have_class(re.compile('is-quick-add'))
            await expect(tray.locator('.add-tray-items .add-tray-ingredient-group .add-tray-item')).to_have_count(1)
            await tray.locator('.add-tray-items .add-tray-add-ingredient').click()
            await expect(focused).to_be_visible()
            await focused.locator('.food-add[aria-pressed="false"]').first.click()
            await page.locator('.add-meal-selection-done').click()
            await expect(tray.locator('.add-tray-items .add-tray-ingredient-group .add-tray-item')).to_have_count(2)
            # The tray grows to show a full three-topping card without an inner scroller.
            await tray.locator('.add-tray-close').click()
            await page.reload()
            await ingredients.locator('.food-add[aria-pressed="false"]').first.click()
            await tray.locator('.add-tray-items .add-tray-add-ingredient').click()
            for _ in range(2):
                await focused.locator('.food-add[aria-pressed="false"]').first.click()
            await page.locator('.add-meal-selection-done').click()
            await expect(sheet).not_to_be_visible()
            await page.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            ingredient_action = tray.locator('.add-tray-items .add-tray-add-ingredient')
            assert await ingredient_action.evaluate('''el => {
                const r = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }'''), 'The full ingredient action must be visible without scrolling'
            assert await tray.locator('.add-tray-more').evaluate('''el => {
                const r = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }'''), 'Add More must remain visible'
            for area in ('.add-tray-items', '.add-tray-ingredient-items'):
                assert await tray.locator(area).evaluate('el => el.scrollHeight <= el.clientHeight')
            bounds = await tray.locator('.add-tray-ingredient-group').bounding_box()
            assert bounds['y'] >= 0 and bounds['y'] + bounds['height'] <= 844, bounds
            # Saved ingredient groups must not push the regular tray's footer off screen.
            await tray.locator('.add-tray-save').click()
            await page.set_viewport_size({'width': width, 'height': 568})
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Fresh Cooked Eggs')).locator('.food-add').click()
            await expect(sheet).not_to_be_visible()
            await page.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
            footer = tray.locator('.add-tray-more')
            assert await footer.evaluate('''el => {
                const r = el.getBoundingClientRect();
                return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }'''), 'Add More must stay visible with saved ingredients and a new item'
            for group_rows in await tray.locator('.add-tray-ingredient-items').all():
                assert await group_rows.evaluate('el => el.scrollHeight <= el.clientHeight')
            expanded_height = (await tray.bounding_box())['height']
            for _ in range(3):
                await tray.locator('.add-tray-other .add-tray-remove').first.click()
            remaining_height = (await tray.bounding_box())['height']
            assert remaining_height < expanded_height - 1, 'Removing saved ingredients must shrink the tray'
            minimum = await tray.evaluate('el => parseFloat(getComputedStyle(el).minHeight)')
            assert remaining_height >= minimum - 1, 'The tray must retain its normal minimum height'
            assert not errors, errors
            print(f'PASS {width}px: grouped ingredients, focused selection, scroll containment, cancellation, saved groups ({first_name}).')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
