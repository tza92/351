"""Match Select footer spacing without moving the original tray boundary."""
import asyncio
import re
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width': 1000, 'height': 900}, reduced_motion='reduce')
        await page.goto((ROOT / 'index.html').as_uri())
        frame = page.frame_locator('.app-frame')
        await frame.locator('.app').wait_for()
        await frame.locator('.add-button').click()
        original_frame = await page.locator('.app-frame').bounding_box()
        original_tray = await frame.locator('#add-tray').bounding_box()
        original_floor = await frame.locator('#add-tray').evaluate('el => getComputedStyle(el).minHeight')
        await frame.locator('[data-add-type="meal"]').click()
        chooser = await frame.locator('#add-tray').bounding_box()
        assert abs(chooser['height'] - original_tray['height']) < 1
        await frame.locator('.add-tray-close').click()
        await frame.locator('.app').evaluate("() => location.hash = 'menu'")
        await frame.locator('.menu-food').filter(
            has=frame.locator('.food-name', has_text='Fresh Cooked Eggs')
        ).locator('.food-add').click()
        add = frame.locator('.add-tray-more')
        await expect(add).to_be_visible()
        await expect(page.locator('.screen')).to_have_class(re.compile('quick-add-open'))
        await page.wait_for_timeout(100)
        await frame.locator('.add-tray-save').click()
        await frame.locator('.add-button').click()
        await frame.locator('[data-add-type="log"]').click()
        await frame.locator('[data-added-kind="meal"]').click()
        select = frame.locator('.add-tray-added-cancel')
        await expect(select).to_be_visible()
        await expect(page.locator('.screen')).not_to_have_class(re.compile('quick-add-open'))
        await page.wait_for_timeout(100)
        added_frame = await page.locator('.app-frame').bounding_box()
        assert added_frame == original_frame, (added_frame, original_frame)
        tray_bounds = await frame.locator('#add-tray').bounding_box()
        assert abs(tray_bounds['y'] + tray_bounds['height'] - original_tray['y'] - original_tray['height']) < 1
        assert await frame.locator('#add-tray').evaluate('el => getComputedStyle(el).minHeight') == original_floor
        select_bounds = await select.bounding_box()
        bottom_gap = tray_bounds['y'] + tray_bounds['height'] - select_bounds['y'] - select_bounds['height']
        list_bounds = await frame.locator('#add-tray-added-items').bounding_box()
        top_gap = select_bounds['y'] - list_bounds['y'] - list_bounds['height']
        gaps = await select.evaluate('''button => {
            const tray = button.closest('#add-tray');
            const list = tray.querySelector('#add-tray-added-items').getBoundingClientRect();
            const bounds = button.getBoundingClientRect();
            return { top: bounds.top - list.bottom, bottom: tray.getBoundingClientRect().bottom - bounds.bottom };
        }''')
        assert abs(gaps['top'] - 18) < 1 and abs(gaps['bottom'] - 22) < 1, gaps
        summary_color = await frame.locator('.dashboard .macro-card').evaluate('el => getComputedStyle(el).backgroundColor')
        assert await select.evaluate('el => getComputedStyle(el).backgroundColor') == summary_color
        await page.screenshot(path=str(ROOT / '.dev/added-select-footer.png'))
        await frame.locator('.add-tray-back').click()
        await expect(page.locator('.screen')).not_to_have_class(re.compile('quick-add-open'))
        print('PASS: original frame, tray bottom and minimum preserved; Select footer has 18px above and 22px below; Home summary gray.')
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
