"""Added Meals starts at four items and expands before scrolling its list."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            for grouped in (False, True):
                page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
                await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
                await page.goto((ROOT / 'app/index.html').as_uri())
                await page.evaluate('''grouped => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                        detail: { date, key: `added-${i}`, quantity: 1, kind: 'meal', food: {
                            name: `Food ${i}`, meal: 'Breakfast', serving: '1 serving',
                            ingredientGroup: grouped ? { name: 'Omelette', station: 'omelette' } : undefined,
                        } },
                    }));
                    document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                        detail: { date, key: 'single-lunch', quantity: 1, kind: 'meal',
                            food: { name: 'Lunch item', meal: 'Lunch', serving: '1 serving' } },
                    }));
                }''', grouped)
                await page.locator('.add-button').click()
                baseline = (await page.locator('#add-tray').bounding_box())['height']
                await page.locator('[data-add-type="log"]').click()
                await page.locator('[data-added-kind="meal"]').click()
                tray = page.locator('#add-tray')
                content = page.locator('#add-tray-added-items')
                initial = (await tray.bounding_box())['height']
                bounds = await content.bounding_box()
                fourth = await content.locator('.add-tray-item').nth(3).bounding_box()
                assert abs(bounds['y'] + bounds['height'] - fourth['y'] - fourth['height']) < 2
                assert await content.evaluate("el => getComputedStyle(el).scrollbarWidth === 'none'")
                await tray.locator('#add-tray-title').hover()
                await page.mouse.wheel(0, 100)
                await page.wait_for_timeout(100)
                assert (await tray.bounding_box())['height'] > initial + 50
                assert await content.evaluate('el => el.scrollTop') == 0
                await page.wait_for_timeout(250)
                await page.mouse.wheel(0, 2000)
                await page.wait_for_timeout(250)
                assert abs((await tray.bounding_box())['height'] - 844 * .86) < 2
                await page.mouse.wheel(0, 400)
                await page.wait_for_timeout(100)
                assert await content.evaluate('el => el.scrollTop') > 0
                assert await tray.locator('.add-tray-added-cancel').evaluate('''el => {
                    const r = el.getBoundingClientRect();
                    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
                }''')
                await page.wait_for_timeout(250)
                await page.mouse.wheel(0, -3000)
                await page.wait_for_timeout(100)
                assert abs((await tray.bounding_box())['height'] - initial) < 2
                # Touch scrolling expands the same tray before moving its list.
                session = await page.context.new_cdp_session(page)
                bounds = await tray.locator('#add-tray-title').bounding_box()
                x, y = bounds['x'] + 20, bounds['y'] + bounds['height'] / 2
                await session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                await session.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y - 100}]})
                await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                assert (await tray.bounding_box())['height'] > initial + 50
                await tray.locator('.add-tray-added-filter').click()
                await tray.locator('[data-added-meal="Lunch"]').click()
                assert abs((await tray.bounding_box())['height'] - baseline) < 1
                print(f'PASS {width}px, grouped={grouped}: four initial items, expansion limit, scrolling, footer, collapse, touch.')
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
