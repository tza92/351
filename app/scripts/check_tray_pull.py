"""Tray content pulls yield to scrolling, preserve taps, and settle on release."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in ('chromium', 'webkit'):
            browser = await getattr(p, engine).launch()
            for width in (320, 390):
                page = await browser.new_page(viewport={'width': width, 'height': 844}, has_touch=True)
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri())
                tray = page.locator('#add-tray')

                async def open_tray():
                    await page.locator('.add-button').click()
                    await page.wait_for_timeout(300)

                async def mouse_pull(target, distance, pause=45, steps=5):
                    r = await target.bounding_box()
                    x, y = r['x'] + r['width'] / 2, r['y'] + r['height'] / 2
                    await page.mouse.move(x, y)
                    await page.mouse.down()
                    for i in range(1, steps + 1):
                        await page.mouse.move(x, y + distance * i / steps)
                        await page.wait_for_timeout(pause)
                        assert await page.evaluate('getSelection().toString()') == '', 'Tray dragging selected text'
                    await page.mouse.up()
                    await page.wait_for_timeout(320)

                async def jitter_pull(target):
                    samples = await target.evaluate('''async target => {
                        const tray = target.closest('.add-tray');
                        const bounds = target.getBoundingClientRect();
                        const x = bounds.left + Math.min(30, bounds.width / 2);
                        const y = bounds.top + 15;
                        const samples = [];
                        const send = (type, distance) => {
                            const event = new Event(type, {bubbles: true, cancelable: true});
                            const touch = {identifier: 7, clientX: x, clientY: y + distance};
                            event.touches = type === 'touchcancel' ? [] : [touch];
                            event.changedTouches = [touch];
                            target.dispatchEvent(event);
                            return event;
                        };
                        send('touchstart', 0);
                        // Small initial reversal, then one uninterrupted downward swipe.
                        for (const distance of [-2, 0, 2, 5, 10, 18, 26]) {
                            const event = send('touchmove', distance);
                            const offset = new DOMMatrixReadOnly(getComputedStyle(tray).transform).m42;
                            samples.push({distance, claimed: event.defaultPrevented, offset});
                            await new Promise(resolve => setTimeout(resolve, 20));
                        }
                        send('touchcancel', 26);
                        return samples;
                    }''')
                    assert all(sample['claimed'] for sample in samples), samples
                    assert samples[-1]['offset'] > samples[-2]['offset'] > 0, samples
                    await page.wait_for_timeout(320)
                    assert await tray.evaluate('el => el.open && !el.style.transform')

                await open_tray()
                top = (await tray.bounding_box())['y']
                meal = tray.locator('[data-add-type="meal"]')
                await jitter_pull(meal)
                await jitter_pull(tray.locator('#add-tray-title'))
                await mouse_pull(meal, 30)
                assert await tray.evaluate('el => el.open')
                assert abs((await tray.bounding_box())['y'] - top) < 1
                await expect(tray.locator('#add-tray-types')).to_be_visible()
                await meal.click()
                await expect(tray.locator('#add-tray-meals')).to_be_visible()
                await page.wait_for_timeout(300)
                await mouse_pull(tray.locator('#add-tray-title'), 120)
                assert not await tray.evaluate('el => el.open')

                await open_tray()
                await mouse_pull(tray.locator('#add-tray-title'), 35, pause=1, steps=1)
                assert not await tray.evaluate('el => el.open')

                if engine == 'chromium':
                    session = await page.context.new_cdp_session(page)

                    async def touch_pull(target, distance, pause=45):
                        r = await target.bounding_box()
                        x, y = r['x'] + r['width'] / 2, r['y'] + 15
                        await session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                        for i in range(1, 7):
                            await session.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y + distance * i / 6}]})
                            await page.wait_for_timeout(pause)
                        await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                        await page.wait_for_timeout(320)

                    await open_tray()
                    await touch_pull(tray.locator('[data-add-type="meal"]'), 30)
                    assert await tray.evaluate('el => el.open')
                    assert abs((await tray.bounding_box())['y'] - top) < 1
                    await expect(tray.locator('#add-tray-types')).to_be_visible()
                    await touch_pull(tray.locator('#add-tray-title'), 120)
                    assert not await tray.evaluate('el => el.open')

                    await page.evaluate('''() => {
                        const date = document.querySelector('.app').dataset.selectedDate;
                        for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                            detail: {date, key: `pull-${i}`, quantity: 1, food: {name: `Saved meal ${i}`, meal: 'Breakfast', serving: '1 serving'}, kind: 'meal'}
                        }));
                    }''')
                    await open_tray()
                    await tray.locator('[data-add-type="log"]').tap()
                    await tray.locator('[data-added-kind="meal"]').tap()
                    await page.wait_for_timeout(300)
                    content = tray.locator('#add-tray-added-items')
                    await content.evaluate('el => el.scrollTop = 180')
                    before = await content.evaluate('el => el.scrollTop')
                    await touch_pull(content, 40)
                    assert await tray.evaluate('el => el.open')
                    assert await content.evaluate('el => el.scrollTop') < before
                    assert await tray.evaluate("el => !el.style.transform")
                    await content.evaluate('el => el.scrollTop = 0')
                    await touch_pull(content, 120)
                    assert not await tray.evaluate('el => el.open')
                await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    document.dispatchEvent(new CustomEvent('nutrition:mealpicked', {detail: {
                        date, key: 'jitter-food', quantity: 1, kind: 'meal',
                        food: {name: 'Jitter food', meal: 'Breakfast', serving: '1 serving'}
                    }}));
                }''')
                await page.wait_for_timeout(320)
                await jitter_pull(tray.locator('.add-tray-item').first)
                assert not errors, errors
                print(f'PASS {engine} {width}px: content pulls, spring return, flick, taps' + (', touch and scrolling' if engine == 'chromium' else ''))
                await page.close()
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
