"""Added Meals removals preserve expansion/scroll and allow interrupting resize."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = await engine.launch()
            for embedded in (False, True):
                page = await browser.new_page(viewport={'width': 1000 if embedded else 390, 'height': 900}, has_touch=True)
                await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / ('index.html' if embedded else 'app/index.html')).as_uri())
                frame = page.frame_locator('.app-frame') if embedded else page
                app = frame.locator('.app')
                await app.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {detail: {
                        date, key: `saved-${i}`, quantity: 1, kind: 'meal', food: {
                            name: `Saved ${i}`, meal: 'Breakfast', serving: '1 serving',
                            ...(i < 4 ? {ingredientGroup: {name: 'Omelette', station: 'omelette'}} : {})
                        }
                    }}));
                }''')
                await frame.locator('.add-button').click()
                await frame.locator('[data-add-type="log"]').click()
                await frame.locator('[data-added-kind="meal"]').click()
                tray = frame.locator('#add-tray')
                content = frame.locator('#add-tray-added-items')
                await page.wait_for_timeout(300)
                await tray.locator('#add-tray-title').hover()
                await page.mouse.wheel(0, 2000)
                await page.wait_for_timeout(250)
                height = await tray.evaluate('el => el.getBoundingClientRect().height')
                await content.evaluate('el => el.scrollTop = 180')
                await content.locator('[data-added-key="saved-0"]').evaluate('el => el.click()')
                await page.wait_for_timeout(300)
                assert abs(await tray.evaluate('el => el.getBoundingClientRect().height') - height) < 1
                assert abs(await content.evaluate('el => el.scrollTop') - 180) < 1

                # Rapid removals retarget from the current visible height. A wheel
                # gesture while the tray is shrinking must take control immediately.
                for i in range(1, 8):
                    await content.locator(f'[data-added-key="saved-{i}"]').evaluate('el => el.click()')
                await page.wait_for_timeout(40)
                assert await tray.evaluate('''el => el.getAnimations().some(a =>
                    a.effect.getKeyframes().some(frame => frame.height))''')
                bounds = await tray.bounding_box()
                x, y = bounds['x'] + 20, bounds['y'] + bounds['height'] - 100
                if engine.name == 'chromium':
                    session = await page.context.new_cdp_session(page)
                    await session.send('Input.dispatchTouchEvent', {
                        'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                    await session.send('Input.dispatchTouchEvent', {
                        'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y + 60}]})
                    await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    await session.detach()
                else:
                    await page.mouse.move(x, y)
                    await page.mouse.wheel(0, -100)
                await page.wait_for_timeout(40)
                assert await tray.evaluate('''el => !el.getAnimations().some(a =>
                    a.effect.getKeyframes().some(frame => frame.height))''')
                interrupted = await tray.evaluate('el => el.getBoundingClientRect().height')
                await page.wait_for_timeout(280)
                assert abs(await tray.evaluate('el => el.getBoundingClientRect().height') - interrupted) < 1

                # Batch removal exits selection and restores the indicator space.
                await tray.locator('.add-tray-added-cancel').click()
                await page.wait_for_timeout(300)
                for i in range(8, 10):
                    await content.locator(f'[data-added-key="saved-{i}"]').evaluate('el => el.click()')
                await tray.evaluate('''tray => {
                    window.removalSamples = [];
                    window.samplingRemoval = true;
                    const sample = () => {
                        if (!window.samplingRemoval) return;
                        const r = tray.getBoundingClientRect();
                        window.removalSamples.push({top: r.top, height: r.height});
                        requestAnimationFrame(sample);
                    };
                    sample();
                }''')
                await tray.locator('.add-tray-confirm').evaluate('el => el.click()')
                await page.wait_for_timeout(300)
                samples = await tray.evaluate('''() => {
                    window.samplingRemoval = false;
                    return window.removalSamples;
                }''')
                assert len(samples) > 3, samples
                assert all(b['top'] >= a['top'] - 1 for a, b in zip(samples, samples[1:])), samples
                await expect(content.locator('.add-tray-item')).to_have_count(2)

                await content.locator('[data-added-key="saved-10"]').evaluate('el => el.click()')
                await expect(content.locator('.add-tray-item')).to_have_count(1)
                assert not errors, errors
                print(f'PASS {engine.name} {"preview" if embedded else "standalone"}: expansion/scroll preserved, batch shrink is monotonic, gestures interrupt adjustment')
                await page.close()
            await browser.close()


asyncio.run(main())
