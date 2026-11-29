"""Back to Top has its own space below the final food card."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def check_bottom(page):
    content = page.locator('.menu-content')
    await content.evaluate('el => { el.scrollTop = el.scrollHeight; }')
    button = page.locator('.menu-back-to-top')
    await expect(button).to_be_visible()
    card = await page.locator('.menu-food:visible').last.bounding_box()
    action = await button.bounding_box()
    assert card['y'] + card['height'] <= action['y'] - 8, (card, action)
    await button.click()
    assert await content.evaluate('el => el.scrollTop') == 0


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate("location.hash = 'menu'")
            await check_bottom(page)
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await check_bottom(page)
            print(f'PASS {width}px: separate Back to Top space on the menu page and meal sheet; scroll to top works.')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
