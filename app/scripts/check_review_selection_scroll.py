"""Selection trays resize normally, but finish upward list scrolling first."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for selecting_added in (False, True):
            page = await browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True, reduced_motion='reduce')
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate('''() => {
                const date = document.querySelector('.app').dataset.selectedDate;
                for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                    detail: {date, key:`saved-${i}`, quantity:1, kind:'meal',
                        food:{name:`Saved food ${i}`, meal:'Breakfast', serving:'1 serving'}}
                }));
            }''')
            if selecting_added:
                await page.locator('.add-button').click()
                await page.locator('[data-add-type="log"]').click()
                await page.locator('[data-added-kind="meal"]').click()
                await page.locator('.add-tray-added-cancel').click()
                content = page.locator('#add-tray-added-items')
            else:
                await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (let i = 0; i < 3; i++) document.dispatchEvent(new CustomEvent('nutrition:mealpicked', {
                        detail:{date,key:`pending-${i}`,quantity:1,kind:'meal',
                            food:{name:`Pending food ${i}`,meal:'Breakfast',serving:'1 serving'}}
                    }));
                }''')
                button = page.get_by_role('button', name='Remove Pending food 0', exact=True)
                await button.scroll_into_view_if_needed()
                bounds = await button.bounding_box()
                await page.mouse.move(bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2)
                await page.mouse.down()
                await expect(page.locator('#add-tray-title-label')).to_have_text('1 Selected')
                await page.mouse.up()
                content = page.locator('.add-tray-review-content')
            tray = page.locator('#add-tray')
            before = await tray.bounding_box()

            bounds = await content.bounding_box()
            await page.mouse.move(bounds['x'] + 20, bounds['y'] + bounds['height'] / 2)
            await page.mouse.wheel(0, 5000)
            await page.wait_for_timeout(220)
            expanded = await tray.bounding_box()
            assert expanded['height'] > before['height'] + 1, (before, expanded)
            await page.mouse.wheel(0, 5000)
            await expect(content).to_have_js_property('scrollTop', await content.evaluate('el => el.scrollHeight - el.clientHeight'))
            await page.mouse.wheel(0, -80)
            await page.wait_for_timeout(50)
            assert await content.evaluate('el => el.scrollTop > 0 && el.scrollTop < el.scrollHeight - el.clientHeight')
            assert abs((await tray.bounding_box())['height'] - expanded['height']) < 1
            await page.mouse.wheel(0, -5000)
            await expect(content).to_have_js_property('scrollTop', 0)
            assert abs((await tray.bounding_box())['height'] - expanded['height']) < 1, 'Reaching the first item must not shrink the tray in the same scroll event'
            await page.mouse.wheel(0, -5000)
            await page.wait_for_function('initial => document.querySelector("#add-tray").getBoundingClientRect().height <= initial + 1', arg=before['height'])
            collapsed = await tray.bounding_box()
            # Exercise the touch path in both directions too.
            session = await page.context.new_cdp_session(page)
            touch_heights = []
            for start, end in ((.7, .3), (.3, .7)):
                bounds = await content.bounding_box()
                x = bounds['x'] + 20
                await session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [
                    {'x': x, 'y': bounds['y'] + bounds['height'] * start}]})
                await session.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [
                    {'x': x, 'y': bounds['y'] + bounds['height'] * end}]})
                await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                touch_heights.append((await tray.bounding_box())['height'])
            assert touch_heights[0] > collapsed['height'] + 1, touch_heights
            assert touch_heights[1] < touch_heights[0] - 1, touch_heights
            await content.dispatch_event('keydown', {'key': 'End'})
            assert (await tray.bounding_box())['height'] > collapsed['height'] + 1
            await content.dispatch_event('keydown', {'key': 'Home'})
            assert (await tray.bounding_box())['height'] <= collapsed['height'] + 1
            print(f'PASS {"View Added" if selecting_added else "Add to Meal"}: wheel, touch, and keyboard resize normally; upward list scrolling finishes before collapse')
            await session.detach()
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
