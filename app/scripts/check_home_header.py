"""Home header survives an unavailable first CSS measurement and still collapses."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = await engine.launch()
            for width in (320, 390):
                for initial_height in (None, '', 'invalid'):
                    page = await browser.new_page(viewport={'width': width, 'height': 660})
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    if initial_height is not None:
                        await page.add_init_script('''(() => {
                            const original = window.getComputedStyle;
                            window.getComputedStyle = function(element, pseudo) {
                                const style = original.call(window, element, pseudo);
                                if (!element.matches('.app')) return style;
                                return new Proxy(style, {
                                    get(target, key) {
                                        if (key === 'getPropertyValue') return name => {
                                            if (name === '--top-header-height' && !window.headerReadInjected) {
                                                window.headerReadInjected = true;
                                                window.headerFirstSync = document.querySelector('.week').getAttribute('aria-hidden');
                                                return INITIAL_HEIGHT;
                                            }
                                            return target.getPropertyValue(name);
                                        };
                                        const value = Reflect.get(target, key, target);
                                        return typeof value === 'function' ? value.bind(target) : value;
                                    }
                                });
                            };
                        })();'''.replace('INITIAL_HEIGHT', repr(initial_height)))
                    await page.goto((ROOT / 'app/index.html').as_uri())
                    if initial_height is not None:
                        assert await page.evaluate('window.headerReadInjected === true && window.headerFirstSync === null')
                    async def header_state():
                        return await page.evaluate('''() => {
                            const css = selector => getComputedStyle(document.querySelector(selector));
                            return {
                                title: parseFloat(css('.today-title').fontSize),
                                week: Number(css('.week').opacity),
                                expanded: Number(css('.week-label-expanded').opacity),
                                range: Number(css('.week-label-range').opacity),
                                height: parseFloat(css('.today-header').height),
                            };
                        }''')
                    state = await header_state()
                    assert state['title'] >= 28 and state['week'] == 1 and state['expanded'] == 1, state
                    assert state['height'] == 133, state
                    await page.locator('.dashboard').evaluate('e => e.scrollTop = 100')
                    await page.wait_for_function("document.querySelector('.app').style.getPropertyValue('--header-progress') === '1'")
                    state = await header_state()
                    assert state['title'] == 24 and state['week'] == 0 and state['range'] == 1, state
                    await page.locator('.dashboard').evaluate('e => e.scrollTop = 0')
                    await page.wait_for_function("document.querySelector('.app').style.getPropertyValue('--header-progress') === '0'")
                    assert (await header_state())['week'] == 1
                    await page.locator('.today-title').click()
                    assert await page.locator('#calendar-dropdown').is_visible()
                    assert not errors, errors
                    print(f'PASS {engine.name} {width}px first height={initial_height!r}: startup, collapse, expand, calendar')
                    await page.close()
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
