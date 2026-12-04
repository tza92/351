"""Home meal actions open their add flow and save under the correct category."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            for kind in ('meal', 'snack', 'drink'):
                page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
                await page.goto((ROOT / 'app/index.html').as_uri())
                action = page.locator(f'[data-home-add="{kind}"]')
                await action.click()
                tray = page.locator('#add-tray')
                sheet = page.locator('#add-meal-dialog')
                food_name = {'meal': 'Fresh Cooked Eggs', 'snack': 'Smartfood White Cheddar', 'drink': 'Water'}[kind]
                if kind == 'meal':
                    await expect(tray.locator('#add-tray-meals')).to_be_visible()
                    await tray.locator('[data-add-meal="cancel"]').click()
                    await expect(tray.locator('#add-tray-types')).to_be_visible()
                    await tray.locator('.add-tray-close').click()
                    await expect(action).to_be_focused()
                    await action.click()
                    await page.locator('[data-add-meal="Breakfast"]').click()
                elif kind == 'snack':
                    await expect(sheet).to_be_visible()
                    await expect(tray.locator('#add-tray-meals')).not_to_be_visible()
                    await expect(sheet.locator('.add-meal-location')).to_have_text('Vending Machines')
                    await expect(sheet.locator('.add-meal-location')).to_be_enabled()
                    await expect(sheet.locator('#meal-picker-menu')).not_to_be_visible()
                    await sheet.get_by_role('button', name='Close snack menu').click()
                    await expect(tray.locator('#add-tray-types')).to_be_visible()
                    await tray.locator('.add-tray-close').click()
                    await expect(action).to_be_focused()
                    await page.locator('.add-button').click()
                    await tray.locator('[data-add-type="snack"]').click()
                await expect(sheet).to_be_visible()
                food = sheet.locator('.menu-food').filter(has=page.locator('.food-name', has_text=food_name)).first
                if kind == 'snack':
                    await sheet.get_by_role('button', name='Select items').click()
                await food.locator('.food-add').click()
                if kind == 'snack':
                    await sheet.get_by_role('button', name='Confirm 1 newly selected item').click()
                    await expect(tray.locator('#add-tray-title-label')).to_have_text('Add to Snacks')
                    for venue, name, drink in (
                        ('Dining Commons', 'Fresh Cooked Eggs', 'Water'),
                        ('Tim Hortons', 'Hash Brown', 'Caramel Toffee Latte'),
                        ('Starbucks', 'Rolled Steel-Cut Oatmeal', 'Caffè Americano'),
                    ):
                        await tray.locator('.add-tray-more').click()
                        await sheet.locator('.add-meal-location').click()
                        await sheet.locator(f'[data-location="{venue}"]').click()
                        await expect(sheet.locator('.add-meal-location-label')).to_have_text(venue)
                        await expect(sheet.locator('.food-name').and_(sheet.get_by_text(drink, exact=True))).to_have_count(0)
                        await sheet.get_by_role('button', name=f'Add {name}', exact=True).first.click()
                        await expect(tray.locator('#add-tray-title-label')).to_have_text('Add to Snacks')
                    await tray.locator('.add-tray-more').click()
                    await expect(sheet.locator('.add-meal-location')).to_have_text('Vending Machines')
                    await sheet.get_by_role('button', name='Close snack menu').click()
                await expect(tray).to_be_visible()
                await tray.locator('.add-tray-save').click()
                saved = await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate)")
                assert len(saved) == (4 if kind == 'snack' else 1), saved
                assert all(entry['kind'] == kind for entry in saved), saved
                if kind == 'snack':
                    assert all(entry['meal'] == 'Snack' for entry in saved), saved
                    assert {entry['name'] for entry in saved} == {
                        'Smartfood White Cheddar', 'Fresh Cooked Eggs', 'Hash Brown', 'Rolled Steel-Cut Oatmeal',
                    }, saved
                assert not errors, errors
                print(f'PASS {width}px {kind}: home action, picker, save category.')
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
