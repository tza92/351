"""Review trays expand before scrolling, keep their footer, and shrink on removal."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390):
            for route, pending_count in (('regular', 1), ('quick', 1), ('regular', 2), ('quick', 2)):
                page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
                await page.goto((ROOT / 'app/index.html').as_uri())
                await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (let i = 0; i < 9; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                        detail: {date, key: `expand-${i}`, quantity: 1, food: {name: `Saved breakfast ${i}`, meal: 'Breakfast', serving: '1 serving'}, kind: 'meal'}
                    }));
                }''')
                if route == 'regular':
                    await page.locator('.add-button').click()
                    await page.locator('[data-add-type="meal"]').click()
                    await page.locator('[data-add-meal="Breakfast"]').click()
                else:
                    await page.evaluate("location.hash = 'menu'")
                await page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Fresh Cooked Eggs')).locator('.food-add').click()
                tray = page.locator('#add-tray')
                if pending_count == 2:
                    await tray.locator('.add-tray-more').click()
                    await page.locator('.menu-food').filter(has=page.locator('.food-name', has_text='Scrambled Eggs')).locator('.food-add').click()
                content = tray.locator('.add-tray-review-content')
                initial = (await tray.bounding_box())['height']
                content_bounds = await content.bounding_box()
                saved_cards = tray.locator('.add-tray-other .add-tray-item')
                first = await saved_cards.nth(0).bounding_box()
                fold = content_bounds['y'] + content_bounds['height']
                assert abs(fold - first['y'] - first['height'] / 2) < 2, (route, pending_count, fold, first)
                await tray.locator('#add-tray-title').hover()
                await page.mouse.wheel(0, 120)
                await page.wait_for_timeout(100)
                expanded = (await tray.bounding_box())['height']
                assert expanded > initial + 50, (route, initial, expanded)
                assert await content.evaluate('el => el.scrollTop') == 0
                for _ in range(2):
                    await page.wait_for_timeout(250)
                    await page.mouse.wheel(0, 1000)
                    await page.wait_for_timeout(60)
                assert await content.evaluate('el => el.scrollTop') > 0
                assert await tray.locator('.add-tray-more').evaluate('''el => {
                    const r = el.getBoundingClientRect();
                    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
                }''')
                await page.wait_for_timeout(250)
                await page.mouse.wheel(0, -2000)
                await page.wait_for_timeout(100)
                assert abs((await tray.bounding_box())['height'] - initial) < 2
                # Touch dragging uses the same expansion behavior.
                bounds = await tray.locator('#add-tray-title').bounding_box()
                x, y = bounds['x'] + 30, bounds['y'] + bounds['height'] / 2
                session = await page.context.new_cdp_session(page)
                await session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                await session.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y - 100}]})
                await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                assert (await tray.bounding_box())['height'] > initial + 50
                height_before_removal = (await tray.bounding_box())['height']
                for _ in range(8):
                    await tray.locator('.add-tray-other .add-tray-remove').first.click()
                assert (await tray.bounding_box())['height'] < height_before_removal
                await tray.locator('#add-tray-title').hover()
                await page.wait_for_timeout(250)
                await page.mouse.wheel(0, -2000)
                await page.wait_for_timeout(100)
                bounds = await saved_cards.first.bounding_box()
                content_bounds = await content.bounding_box()
                assert abs(content_bounds['y'] + content_bounds['height'] - bounds['y'] - bounds['height'] / 2) < 2
                assert not errors, errors
                print(f'PASS {width}px {route}, {pending_count} pending: half-card saved preview, expansion, scrolling, footer, shrink.')
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
