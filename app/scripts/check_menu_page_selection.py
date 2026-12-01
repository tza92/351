"""Main Menu long-press selection, cancellation, and batch confirmation."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            for touch in (False, True):
                page = await browser.new_page(viewport={'width': width, 'height': 844},
                                              has_touch=True, reduced_motion='reduce')
                await page.add_init_script('localStorage.clear()')
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri() + '#menu')
                count = page.locator('.menu-selection-count')
                buttons = page.locator('.food-add')
                session = await page.context.new_cdp_session(page)

                async def hold():
                    await buttons.first.scroll_into_view_if_needed()
                    bounds = await buttons.first.bounding_box()
                    x, y = bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {
                            'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                    else:
                        await page.mouse.move(x, y)
                        await page.mouse.down()
                    await expect(count).to_have_text('1 New Selected')
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    else:
                        await page.mouse.up()
                    await expect(count).to_have_text('1 New Selected')
                    await expect(page.locator('#add-meal-dialog')).not_to_be_visible()
                    await expect(page.locator('#add-tray')).not_to_be_visible()
                    await expect(page.locator('.bottom-nav')).not_to_be_visible()
                    assert await page.locator('.app').evaluate('el => getComputedStyle(el).getPropertyValue("--bottom-nav-height").trim()') == '0px'
                    bar = await page.locator('.menu-selection-bar').bounding_box()
                    assert abs(bar['y']) < 1, bar
                    title = page.locator('.menu-header > .title-row')
                    assert await title.evaluate('el => el.inert && getComputedStyle(el).opacity === "0"')
                    await expect(page.locator('.menu-station-heading').first).to_be_visible()

                await hold()
                await buttons.nth(1).click()
                await expect(count).to_have_text('2 New Selected')
                await page.locator('.menu-selection-cancel').click()
                await expect(page.locator('.food-add[aria-pressed="true"]')).to_have_count(0)
                await expect(page.locator('.menu-selection')).not_to_be_visible()
                await expect(page.locator('.bottom-nav')).to_be_visible()
                await hold()
                await buttons.first.click()
                await expect(count).to_have_text('0 New Selected')
                await expect(page.locator('.menu-selection-done')).to_be_disabled()
                await page.keyboard.press('Escape')
                await expect(page.locator('.menu-selection')).not_to_be_visible()
                await expect(page.locator('.bottom-nav')).to_be_visible()
                await hold()
                await buttons.nth(1).click()
                await page.locator('.menu-selection-done').click()
                await expect(page.locator('.menu-selection')).not_to_be_visible()
                await expect(page.locator('.bottom-nav')).to_be_visible()
                await expect(page.locator('.add-tray-items .add-tray-item')).to_have_count(2)
                assert not errors, errors
                print(f'PASS {width}px {"touch" if touch else "mouse"}: hold selects once, cancel, zero selected, Escape, confirm two items.')
                await session.detach()
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
