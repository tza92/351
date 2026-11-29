"""Weekly plus opens the Add tray for the clicked date."""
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
            tray = page.locator('#add-tray')
            today = await page.locator('.app').get_attribute('data-today')
            day = page.locator(f'.week .day[data-date="{today}"]')
            await day.locator('.day-circle').click()
            await expect(tray).to_be_visible()
            await expect(tray.locator('#add-tray-title')).to_have_text('Add to Today')
            saved_button = tray.locator('[data-add-type="log"]')
            assert await saved_button.evaluate('el => getComputedStyle(el).opacity') == '0.55'
            await saved_button.click()
            await expect(saved_button.locator('span')).to_have_text('None Added!')
            await expect(tray.locator('#add-tray-types')).to_be_visible()
            await expect(saved_button.locator('span')).to_have_text('See Added', timeout=3000)
            assert await saved_button.evaluate('el => getComputedStyle(el).opacity') == '0.55'
            await tray.locator('.add-tray-close').click()
            await expect(day).to_be_focused()
            past = page.locator('.week .day').first
            date = await past.get_attribute('data-date')
            await past.locator('span').first.click()
            await expect(tray).not_to_be_visible()
            await expect(past.locator('.day-add')).to_be_visible()
            await past.locator('.day-circle').click()
            await expect(tray).to_be_visible()
            assert await page.locator('.app').get_attribute('data-selected-date') == date
            await expect(tray.locator('#add-tray-title')).not_to_have_text('Add to Today')
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Fresh Cooked Eggs')).locator('.food-add').click()
            await tray.locator('.add-tray-save').click()
            assert await page.evaluate('(date) => window.nutritionTrack.getEntries(date).length', date) == 1
            assert await page.evaluate('(date) => window.nutritionTrack.getEntries(date).length', today) == 0
            # Keyboard activation on a plus day opens the same date's tray.
            await past.focus()
            await page.keyboard.press('Enter')
            await expect(tray).to_be_visible()
            assert await saved_button.evaluate('el => !el.classList.contains("is-empty")')
            assert await page.locator('.app').get_attribute('data-selected-date') == date
            await tray.locator('.add-tray-close').click()
            await expect(past).to_be_focused()
            assert not errors, errors
            print(f'PASS {width}px: weekly plus, date selection, dated save, keyboard access, return focus.')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
