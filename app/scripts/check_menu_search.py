"""Menu search controls and scrolling with a reduced visual viewport."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def check_search(page):
    search = page.locator('#menu-search')
    clear = page.get_by_role('button', name='Clear search', exact=True)
    submit = page.locator('.menu-search-submit')
    await expect(clear).to_be_hidden()
    await expect(submit).to_be_hidden()
    await search.fill('Scrambled')
    await expect(clear).to_be_visible()
    await expect(submit).to_be_visible()
    bar_box = await page.locator('.menu-search').bounding_box()
    button_box = await submit.bounding_box()
    assert bar_box['height'] == 40, bar_box
    assert button_box['y'] - bar_box['y'] >= 6, (bar_box, button_box)
    assert (bar_box['y'] + bar_box['height']) - (button_box['y'] + button_box['height']) >= 6, (bar_box, button_box)
    top_gap = button_box['y'] - bar_box['y']
    bottom_gap = bar_box['y'] + bar_box['height'] - button_box['y'] - button_box['height']
    right_gap = bar_box['x'] + bar_box['width'] - button_box['x'] - button_box['width']
    assert max(top_gap, bottom_gap, right_gap) - min(top_gap, bottom_gap, right_gap) < 1, (top_gap, bottom_gap, right_gap)
    assert await page.locator('.menu-food:visible').count() > 0
    box = await clear.bounding_box()
    assert box['width'] >= 44 and box['height'] >= 28, box
    await submit.click()
    await expect(search).not_to_be_focused()
    await expect(search).to_have_value('Scrambled')
    await clear.click()
    await expect(search).to_have_value('')
    await expect(search).to_be_focused()
    await expect(clear).to_be_hidden()
    await expect(submit).to_be_hidden()
    await search.fill('   ')
    await expect(submit).to_be_hidden()
    await search.fill('nothing matches this food')
    await expect(page.locator('.menu-empty')).to_be_visible()
    await search.press('Enter')
    await expect(search).not_to_be_focused()
    await clear.click()
    await page.evaluate('''() => {
      window.visualViewport.height = 480;
      window.visualViewport.dispatchEvent(new Event('resize'));
    }''')
    await page.wait_for_timeout(100)
    content = page.locator('.menu-content')
    rect = await content.bounding_box()
    assert rect['y'] + rect['height'] <= 481, rect
    await content.evaluate('el => { el.scrollTop = el.scrollHeight; }')
    last = await page.locator('.menu-food:visible').last.bounding_box()
    assert last['y'] + last['height'] <= 480, last
    await search.press('Escape')
    await expect(search).not_to_be_focused()
    assert await content.evaluate('el => el.style.maxHeight') == ''
    assert await page.locator('#add-meal-dialog').evaluate('el => el.style.height') == ''
    await content.evaluate('el => { el.scrollTop = 0; }')
    assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390, 768):
            for sheet in (False, True):
                page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
                await page.add_init_script('''
                  const viewport = new EventTarget();
                  Object.assign(viewport, {height: innerHeight, offsetTop: 0, scale: 1});
                  Object.defineProperty(window, 'visualViewport', {configurable: true, value: viewport});
                ''')
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri())
                await page.evaluate("location.hash = 'menu'")
                if sheet:
                    await page.locator('.add-button').click()
                    await page.locator('[data-add-type="meal"]').click()
                    await page.locator('[data-add-meal="Breakfast"]').click()
                await check_search(page)
                assert not errors, errors
                print(f'PASS {width}px {"meal sheet" if sheet else "menu"}: clear target, live results, submit, Enter, Escape, empty state, keyboard viewport, last result, overflow.')
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
