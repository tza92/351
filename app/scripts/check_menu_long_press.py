"""Check long-press selection, cancellation, and normal taps in the menu tray."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def open_menu(page):
    await page.goto((ROOT / 'app/index.html').as_uri())
    await page.locator('.add-button').click()
    await page.locator('[data-add-type="meal"]').click()
    await page.locator('[data-add-meal="Breakfast"]').click()
    button = page.locator('.food-add:visible').first
    await button.scroll_into_view_if_needed()
    bounds = await button.bounding_box()
    return button, bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            page = await browser.new_page(viewport={'width': width, 'height': 844},
                                          has_touch=True, reduced_motion='reduce')
            await page.add_init_script("localStorage.clear()")
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            sheet = page.locator('#add-meal-dialog')
            count = page.locator('.add-meal-selected-count')
            for press in ('left', 'touch'):
                touch = press == 'touch'
                button, x, y = await open_menu(page)
                session = await page.context.new_cdp_session(page)
                if touch:
                    await session.send('Input.dispatchTouchEvent', {
                        'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                else:
                    await page.mouse.move(x, y)
                    await page.mouse.down(button=press)
                await expect(count).to_have_text('1 New Selected')
                if touch:
                    await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                else:
                    await page.mouse.up(button=press)
                await expect(sheet).to_have_class('add-meal-dialog is-selecting')
                await expect(button).to_have_attribute('aria-pressed', 'true')
                await expect(count).to_have_text('1 New Selected')
                await page.locator('.food-add:visible').nth(1).click()
                await expect(count).to_have_text('2 New Selected')
                await session.detach()

            button, x, y = await open_menu(page)
            await page.mouse.move(x, y)
            await page.mouse.down(button='right')
            await page.wait_for_timeout(600)
            await page.mouse.up(button='right')
            await expect(page.locator('.add-meal-select')).to_be_visible()
            assert await button.evaluate('''el => el.dispatchEvent(new MouseEvent(
                'contextmenu', {bubbles: true, cancelable: true, button: 2}))''')

            button, x, y = await open_menu(page)
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.mouse.move(x, y + 20)
            await page.wait_for_timeout(600)
            await expect(page.locator('.add-meal-select')).to_be_visible()
            await page.mouse.move(1, 1)
            await page.mouse.up()

            button, x, y = await open_menu(page)
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.dispatch_event('.food-add:visible', 'pointercancel', {'pointerId': 1})
            await page.wait_for_timeout(600)
            await expect(page.locator('.add-meal-select')).to_be_visible()
            await page.mouse.move(1, 1)
            await page.mouse.up()

            button, _, _ = await open_menu(page)
            await button.click()
            await expect(sheet).not_to_be_visible()
            await expect(page.locator('#add-tray')).to_be_visible()
            assert not errors, errors
            print(f'PASS {width}px: left/touch hold, right-click unchanged, release, selection, cancellation, quick tap')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
