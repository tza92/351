"""The tray underneath the menu is ready before its exit animation reveals it."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            page = await browser.new_page(viewport={'width': width, 'height': 844})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate('''() => {
                window.menuReturns = [];
                const snapshot = () => {
                    const tray = document.querySelector('#add-tray');
                    return { height: tray.offsetHeight,
                        title: tray.querySelector('#add-tray-title-label').textContent,
                        review: !tray.querySelector('#add-tray-review').hidden };
                };
                document.addEventListener('nutrition:mealpickerclosing', () => {
                    window.beforeMenuReturn = snapshot();
                });
                document.addEventListener('nutrition:mealpickerclose', () => {
                    window.menuReturns.push({ before: window.beforeMenuReturn, after: snapshot() });
                });
            }''')
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await page.locator('.add-meal-close').click()
            await expect(page.locator('#add-meal-dialog')).not_to_be_visible()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await page.locator('.menu-food').filter(
                has=page.locator('.food-name', has_text='Fresh Cooked Eggs')
            ).locator('.food-add').click()
            await expect(page.locator('#add-meal-dialog')).not_to_be_visible()
            await page.locator('.add-tray-more').click()
            await page.locator('.add-meal-close').click()
            await expect(page.locator('#add-meal-dialog')).not_to_be_visible()
            returns = await page.evaluate('window.menuReturns')
            assert len(returns) == 3, returns
            assert all(result['before'] == result['after'] for result in returns), returns
            await expect(page.locator('#add-tray-title')).to_be_focused()
            assert not errors, errors
            print(f'PASS {width}px: empty return, picked-food review, Add More return; stable destination with motion enabled.')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
