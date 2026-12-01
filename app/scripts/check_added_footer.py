"""Match Select footer spacing without moving the original tray boundary."""
import asyncio
import re
import sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await (p.webkit if '--webkit' in sys.argv else p.chromium).launch()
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
        await select.click()
        await expect(page.locator('.screen')).to_have_class(re.compile('quick-add-open'))
        await expect(frame.locator('.bottom-nav')).not_to_be_visible()
        await expect(page.locator('.safe-area-bottom')).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
        await expect(page.locator('.home-indicator')).to_be_visible()
        await page.wait_for_timeout(100)
        selection_bounds = await frame.locator('#add-tray').bounding_box()
        assert abs(selection_bounds['y'] - tray_bounds['y']) < 1, (selection_bounds, tray_bounds)
        assert await frame.locator('#add-tray').evaluate('''tray => {
            const list = tray.querySelector('#add-tray-added-items');
            return Math.abs(list.getBoundingClientRect().bottom - tray.getBoundingClientRect().bottom) < 1;
        }'''), 'Selection list must fill the tray behind the home indicator'
        assert await page.locator('.app-content').evaluate('''el =>
            Math.abs(el.getBoundingClientRect().bottom - el.closest('.screen').getBoundingClientRect().bottom) < 1
        '''), 'The preview must not reserve a bottom strip during selection'
        await frame.locator('.add-tray-close').click()
        await expect(page.locator('.screen')).not_to_have_class(re.compile('quick-add-open'))
        await page.wait_for_timeout(100)
        assert await page.locator('.app-frame').bounding_box() == original_frame
        await frame.locator('.add-tray-back').click()
        await expect(page.locator('.screen')).not_to_have_class(re.compile('quick-add-open'))
        print('PASS: normal footer/frame preserved; selection list extends behind the home indicator with a stable top; cancel restores the frame.')
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
