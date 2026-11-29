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
                if kind == 'meal':
                    await expect(tray.locator('#add-tray-meals')).to_be_visible()
                    await tray.locator('[data-add-meal="cancel"]').click()
                    await expect(tray.locator('#add-tray-types')).to_be_visible()
                    await tray.locator('.add-tray-close').click()
                    await expect(action).to_be_focused()
                    await action.click()
                    await page.locator('[data-add-meal="Breakfast"]').click()
                else:
                    await expect(page.locator('.menu-content')).to_be_visible()
                    assert await page.evaluate('location.hash') == '#menu'
                await page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Fresh Cooked Eggs')).locator('.food-add').click()
                await expect(tray).to_be_visible()
                await tray.locator('.add-tray-save').click()
                saved = await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate)")
                assert len(saved) == 1 and saved[0]['kind'] == kind, saved
                assert not errors, errors
                print(f'PASS {width}px {kind}: home action, picker, save category.')
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
