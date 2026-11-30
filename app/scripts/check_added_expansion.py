"""Added Meals previews its fourth item and expands before scrolling its list."""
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
                third = await content.locator('.add-tray-item').nth(2).bounding_box()
                fourth = await content.locator('.add-tray-item').nth(3).bounding_box()
                fold = bounds['y'] + bounds['height']
                assert third['y'] + third['height'] < fold
                assert abs(fold - fourth['y'] - fourth['height'] / 2) < 2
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
                await page.emulate_media(reduced_motion='no-preference')
                # Both growing and shrinking keep the bottom edge anchored.
                for meal, growing in [('All', True), ('Lunch', False)]:
                    await tray.locator('.add-tray-added-filter').click()
                    frames = await page.locator(f'[data-added-meal="{meal}"]').evaluate('''el => {
                        el.click();
                        const tray = document.querySelector('#add-tray');
                        const content = document.querySelector('#add-tray-added-items');
                        if (getComputedStyle(content).opacity !== '1' || content.getAnimations().length) {
                            throw new Error('Incoming content must remain opaque');
                        }
                        const snapshots = [...tray.querySelectorAll('[data-tray-snapshot]')];
                        if (snapshots.length !== 1 || snapshots.some(el => !el.inert || el.querySelector('[id]'))) {
                            throw new Error('Missing inert outgoing view or duplicate IDs');
                        }
                        const heading = tray.querySelector('.add-tray-title-control');
                        if (!heading.getAnimations().some(a => a.effect.getKeyframes()[0].opacity === '0')) {
                            throw new Error('Top bar must use a normal fade');
                        }
                        if (tray.querySelector('.add-tray-close').getAnimations().length
                            || tray.querySelector('.add-tray-heading').getAnimations().length) {
                            throw new Error('Persistent X must remain opaque');
                        }
                        if (snapshots.some(el => !el.parentElement.getAnimations().some(a => a.effect.getKeyframes()[1].opacity === '0'))) {
                            throw new Error('Outgoing layers must fade over incoming content');
                        }
                        if (snapshots.some(el => el.querySelector('.add-tray-added-cancel'))) {
                            throw new Error('Persistent footer must not be duplicated');
                        }
                        const animation = tray.getAnimations().find(a => a.effect.getKeyframes()[0].height);
                        const transitions = [animation, ...heading.getAnimations(),
                            ...snapshots.flatMap(el => el.parentElement.getAnimations())];
                        const timing = animation.effect.getTiming();
                        if (transitions.some(a => a.effect.getTiming().duration !== timing.duration
                            || a.effect.getTiming().easing !== timing.easing)) {
                            throw new Error('Tray height, top bar, and content must share transition timing');
                        }
                        return animation.effect.getKeyframes().map(frame => parseFloat(frame.height));
                    }''')
                    assert (frames[1] > frames[0]) == growing, frames
                    await page.wait_for_timeout(80)
                    during = await tray.bounding_box()
                    assert min(frames) < during['height'] < max(frames), (frames, during)
                    assert abs(during['y'] + during['height'] - 844) < 1
                    await page.wait_for_timeout(200)
                    assert abs((await tray.bounding_box())['height'] - frames[1]) < 1
                    assert await tray.locator('[data-tray-snapshot]').count() == 0
                # A filter refresh still fades when its height stays the same.
                await tray.locator('.add-tray-added-filter').click()
                assert await page.locator('[data-added-meal="Lunch"]').evaluate('''el => {
                    el.click();
                    return [...document.querySelectorAll('[data-tray-snapshot]')]
                        .some(el => el.isConnected && el.parentElement.getAnimations()
                            .some(a => a.effect.getKeyframes()[1].opacity === '0'));
                }''')
                print(f'PASS {width}px, grouped={grouped}: fourth item preview, expansion limit, scrolling, footer, collapse, touch.')
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
