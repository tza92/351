"""Keep meal reviews separate and discard drafts when leaving via Back."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Lunch"]').click()
            soup = page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Cream of Mushroom Soup'))
            await soup.locator('.food-add').click()
            tray = page.locator('#add-tray')
            title = tray.locator('#add-tray-title')
            rows = tray.locator('.add-tray-items .add-tray-item')
            await expect(title).to_have_text('Add to Lunch')
            await expect(rows).to_have_count(1)
            await expect(rows.first).to_contain_text('Cream of Mushroom Soup')
            await tray.locator('.add-tray-back').click()
            guard = page.locator('#add-tray-exit-dialog')
            await expect(guard).not_to_be_visible()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Scrambled Eggs')).locator('.food-add').click()
            await expect(title).to_have_text('Add to Breakfast')
            await expect(rows).to_have_count(1)
            await expect(rows.first).to_contain_text('Scrambled Eggs')
            await tray.locator('.add-tray-save').click()
            saved = await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate)")
            assert [(entry['meal'], entry['name']) for entry in saved] == [('Breakfast', 'Scrambled Eggs')]
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Lunch"]').click()
            await expect(page.locator('#add-meal-dialog')).to_be_visible()
            await expect(soup.locator('.food-add')).to_have_attribute('aria-pressed', 'false')
            await soup.locator('.food-add').click()
            await expect(title).to_have_text('Add to Lunch')
            await expect(rows).to_have_count(1)
            await expect(rows.first).to_contain_text('Cream of Mushroom Soup')
            await expect(tray.locator('.add-tray-other-items .add-tray-item')).to_have_count(0)
            await tray.locator('.add-tray-save').click()
            saved = await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate)")
            assert len(saved) == 2 and {entry['meal'] for entry in saved} == {'Lunch', 'Breakfast'}
            assert not errors, errors
            print(f'PASS {width}px: separate Lunch/Breakfast reviews, Back discards drafts, save scoped to visible meal.')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
