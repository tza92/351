"""Touch collapse after selection when iPhone visual and layout viewports differ."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = await engine.launch()
            for quick, inset in ((False, 0), (True, 0), (False, 100), (True, 100)):
                page = await browser.new_page(viewport={'width': 390, 'height': 844},
                                              is_mobile=True, has_touch=True, reduced_motion='reduce')
                await page.add_init_script("localStorage.clear()")
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri())
                if not quick:
                    await page.locator('.add-button').click()
                await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (let i = 0; i < 12; i++) {
                        document.dispatchEvent(new CustomEvent('nutrition:logchange', {detail: {
                            date, key: `saved-${i}`, quantity: 1, kind: 'meal',
                            food: {name: `Saved ${i}`, meal: 'Breakfast', serving: '1 serving'}
                        }}));
                    }
                    document.dispatchEvent(new CustomEvent('nutrition:mealpicked', {detail: {
                        date, key: 'pending', quantity: 1, kind: 'meal',
                        food: {name: 'Pending', meal: 'Breakfast', serving: '1 serving'}
                    }}));
                }''')
                tray = page.locator('#add-tray')
                original = await tray.evaluate('el => el.getBoundingClientRect().height')
                await tray.get_by_role('button', name='Remove Pending', exact=True).dispatch_event(
                    'pointerdown', {'button': 0, 'isPrimary': True, 'pointerId': 1})
                await expect(page.locator('#add-tray-title-label')).to_have_text('1 Selected')
                await tray.dispatch_event('pointerup', {'pointerId': 1})
                # Model the visible area reduced by Safari chrome or a keyboard.
                await page.evaluate('''inset => Object.defineProperty(visualViewport, 'height', {
                    configurable: true, get: () => innerHeight - inset
                })''', inset)

                async def swipe(distance):
                    await tray.evaluate('''(tray, distance) => {
                        const content = tray.querySelector('.add-tray-review-content');
                        const send = (type, y) => {
                            const event = new Event(type, {bubbles: true, cancelable: true});
                            const touch = {identifier: 1, clientX: 40, clientY: y};
                            event.touches = type === 'touchend' ? [] : [touch];
                            event.changedTouches = [touch];
                            content.dispatchEvent(event);
                        };
                        send('touchstart', 400);
                        const steps = Math.ceil(Math.abs(distance) / 20);
                        for (let i = 1; i <= steps; i++) send('touchmove', 400 - distance * i / steps);
                        send('touchend', 400 - distance);
                    }''', distance)

                for selecting in (True, False):
                    await swipe(500)
                    assert await tray.evaluate('el => el.getBoundingClientRect().height') > original + 1
                    await page.locator('.add-tray-review-content').evaluate('el => el.scrollTop = 200')
                    # Stop at the original height so this gesture doesn't proceed
                    # into the separate pull-to-dismiss action after collapsing.
                    expanded = await tray.evaluate('el => el.getBoundingClientRect().height')
                    await swipe(-(200 + expanded - original))
                    await expect(page.locator('.add-tray-review-content')).to_have_js_property('scrollTop', 0)
                    height = await tray.evaluate('el => el.getBoundingClientRect().height')
                    assert abs(height - original) < 1, (engine.name, quick, selecting, original, height)
                    if selecting:
                        await tray.locator('.add-tray-close').click()
                assert not errors, errors
                print(f'PASS {engine.name} {"quick" if quick else "regular"}, viewport inset {inset}px: touch returns to original height in selection and after cancellation')
                await page.close()
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
