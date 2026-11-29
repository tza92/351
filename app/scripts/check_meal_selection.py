"""Browser regression checks for meal selection. Requires Python Playwright/Chromium."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        for width in (390, 320):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            sheet = page.locator('#add-meal-dialog')
            count = page.locator('.add-meal-selected-count')
            done = page.locator('.add-meal-selection-done')
            close = page.locator('.add-meal-close')
            select = page.locator('.add-meal-select')
            foods = page.locator('.menu-food')
            eggs = foods.filter(has=page.locator('.food-name', has_text='Fresh Cooked Eggs'))
            scrambled = foods.filter(has=page.locator('.food-name', has_text='Scrambled Eggs'))
            await expect(select).to_be_visible()
            station_toggle = page.locator('.menu-station-toggle[data-station-id="rise-and-dine"]').first
            station_icon = station_toggle.locator('.icon')
            assert await station_icon.evaluate("el => getComputedStyle(el).backgroundColor") == 'rgba(0, 0, 0, 0)'
            assert await station_icon.evaluate("el => getComputedStyle(el).width") == '24px'
            await station_toggle.click()
            await expect(station_toggle).to_have_attribute('aria-expanded', 'false')
            assert await station_icon.evaluate("el => getComputedStyle(el).transform") == 'matrix(-1, 0, 0, -1, 0, 0)'
            await station_toggle.click()
            await expect(station_toggle).to_have_attribute('aria-expanded', 'true')
            await page.evaluate('document.fonts.ready')
            location = page.locator('.add-meal-location')
            label = page.locator('.add-meal-location-label')
            chevron = location.locator('.title-chevron')
            baseline = await label.evaluate('el => parseFloat(getComputedStyle(el).fontSize)')
            caret = await chevron.bounding_box()
            long_name = 'Test Location — The Extremely Long Coffee House and Dining Commons'
            for name in ('Starbucks', 'Renaissance Coffee', long_name, 'Dining Commons'):
                await location.click()
                await page.locator(f'#add-meal-location-menu [data-location="{name}"]').click()
                size = await label.evaluate('el => parseFloat(getComputedStyle(el).fontSize)')
                assert 20 <= size <= baseline + .05, (name, size, baseline)
                if name in ('Starbucks', 'Dining Commons'):
                    assert abs(size - baseline) < .05, (name, size, baseline)
                if name == long_name:
                    assert abs(size - 20) < .05
                    assert await label.evaluate('el => el.scrollWidth > el.clientWidth && getComputedStyle(el).textOverflow === "ellipsis"')
                bounds = await chevron.bounding_box()
                if name == 'Starbucks':
                    assert bounds['x'] < caret['x'], (name, bounds, caret)
                title_bounds = await label.bounding_box()
                assert abs(bounds['x'] - title_bounds['x'] - title_bounds['width'] - 4) < .1
                assert bounds['x'] + bounds['width'] < (await select.bounding_box())['x']
                assert abs(bounds['y'] + bounds['height'] / 2 - title_bounds['y'] - title_bounds['height'] / 2) < 1
                assert await label.evaluate('el => el.scrollWidth <= el.clientWidth || parseFloat(getComputedStyle(el).fontSize) <= 20.05'), await label.evaluate('el => ({name: el.textContent, width: el.clientWidth, scroll: el.scrollWidth, font: getComputedStyle(el).font, gap: getComputedStyle(el.parentElement).gap})')
            assert await page.locator('.add-meal-location-label').evaluate('el => el.scrollWidth <= el.clientWidth'), 'Dining Commons must fit without truncation'
            assert (await close.bounding_box())['x'] > (await select.bounding_box())['x']
            await select.click()
            await expect(page.locator('.add-meal-location-picker')).not_to_be_visible()
            await expect(count).to_have_text('0 New Selected')
            await expect(done).to_be_disabled()
            assert await done.evaluate("el => getComputedStyle(el).backgroundColor") == 'rgb(75, 76, 81)'
            assert await eggs.locator('.food-add').evaluate("el => getComputedStyle(el, '::before').backgroundColor") == 'rgba(0, 0, 0, 0)'
            assert await eggs.locator('.food-add').evaluate("el => getComputedStyle(el, '::before').borderWidth") == '3px'
            assert await eggs.locator('.food-add').evaluate("el => getComputedStyle(el).color") == 'rgb(240, 240, 242)'
            assert await eggs.locator('.food-add .icon').first.evaluate("el => getComputedStyle(el).opacity") == '0'
            await eggs.locator('.food-add').click()
            await expect(sheet).to_be_visible()
            await expect(count).to_have_text('1 New Selected')
            await expect(eggs.locator('.food-add')).to_have_attribute('aria-pressed', 'true')
            assert await eggs.locator('.food-add').evaluate("el => getComputedStyle(el, '::before').backgroundColor") == 'rgb(255, 36, 66)'
            await eggs.locator('.food-add').click()
            await expect(count).to_have_text('0 New Selected')
            await expect(done).to_be_disabled()
            await eggs.locator('.food-add').click()
            await page.locator('#menu-search').fill('Scrambled')
            await scrambled.locator('.food-add').click()
            await expect(count).to_have_text('2 New Selected')
            await page.locator('#menu-search').fill('Fresh Cooked Eggs')
            await expect(eggs.locator('.food-add')).to_have_attribute('aria-pressed', 'true')
            await eggs.locator('.food-quantity').click()
            await page.locator('#quantity-input').fill('3')
            await page.locator('#portion-dialog form').evaluate('el => el.requestSubmit()')
            await expect(count).to_have_text('2 New Selected')
            assert await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).length") == 0
            assert await page.evaluate("window.nutritionDraft.getQuantity(document.querySelector('.app').dataset.selectedDate, 'Breakfast:rise-and-dine:Fresh Cooked Eggs:1 each:each')") == 0
            header = await page.locator('.add-meal-heading').bounding_box()
            for target in (count, done, close):
                bounds = await target.bounding_box()
                assert bounds['x'] >= header['x'] and bounds['x'] + bounds['width'] <= header['x'] + header['width'], bounds
            assert await page.locator('.add-meal-heading').evaluate('el => el.scrollWidth <= el.clientWidth')
            await done.click()
            await expect(sheet).not_to_be_visible()
            await expect(page.locator('.add-tray-items .add-tray-item')).to_have_count(2)
            assert await page.evaluate("window.nutritionDraft.getQuantity(document.querySelector('.app').dataset.selectedDate, 'Breakfast:rise-and-dine:Fresh Cooked Eggs:1 each:each')") == 3
            await page.locator('.add-tray-more').click()
            await expect(count).not_to_be_visible()
            await expect(eggs.locator('.food-add')).to_have_attribute('aria-pressed', 'true')
            await select.click()
            await expect(eggs.locator('.food-add')).to_be_enabled()
            await expect(eggs.locator('.food-add')).to_have_attribute('aria-pressed', 'true')
            assert await eggs.locator('.food-add').evaluate("el => getComputedStyle(el).opacity") == '1'
            await expect(count).to_have_text('0 New Selected')
            await expect(done).to_be_disabled()
            for control in (eggs.locator('.food-add'), eggs.locator('.food-quantity')):
                assert await control.evaluate("el => getComputedStyle(el, '::before').backgroundColor") == 'rgb(153, 57, 67)'
                assert await control.evaluate("el => getComputedStyle(el).color") == 'rgb(184, 184, 184)'
            await eggs.locator('.food-add').click()
            await expect(count).to_have_text('0 New Selected')
            await expect(done).to_be_enabled()
            await close.click()
            await expect(sheet).to_be_visible()
            await expect(count).not_to_be_visible()
            await select.click()
            await expect(count).to_have_text('0 New Selected')
            await page.keyboard.press('Escape')
            await expect(sheet).to_be_visible()
            await expect(count).not_to_be_visible()
            # Selections survive switching meals, without writing until confirmation.
            await select.click()
            await page.locator('.food-add[aria-pressed="false"]').first.click()
            await page.locator('[aria-controls="meal-picker-menu"]').click()
            await page.locator('#meal-picker-menu [data-meal="Lunch"]').click()
            await page.locator('.food-add:not(:disabled)').first.click()
            await expect(count).to_have_text('2 New Selected')
            await done.click()
            await expect(page.locator('.add-tray-items .add-tray-item')).to_have_count(1)
            await expect(page.locator('#add-tray-title')).to_have_text('Add to Lunch')
            await page.locator('.add-tray-save').click()
            assert await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).length") == 1
            await page.locator('.add-button').click()
            await expect(page.locator('#add-tray-title')).to_have_text('Add to Breakfast')
            await expect(page.locator('.add-tray-items .add-tray-item')).to_have_count(3)
            await page.locator('.add-tray-save').click()
            assert await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).length") == 4
            # A cancelled removal preserves saved entries; confirmation applies it.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await select.click()
            await eggs.locator('.food-add').click()
            await expect(eggs.locator('.food-add')).to_have_attribute('aria-pressed', 'false')
            await close.click()
            assert await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).length") == 4
            await expect(eggs.locator('.food-add')).to_have_attribute('aria-pressed', 'true')
            await select.click()
            await eggs.locator('.food-add').click()
            await done.click()
            assert await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).length") == 3
            await expect(page.locator('#add-tray-review')).to_be_visible()
            await expect(page.locator('#add-tray-title')).to_have_text('Add to Breakfast')
            await expect(page.locator('.add-tray-other-items .add-tray-item')).to_have_count(2)
            # Zero selected can still confirm removal of saved and pending items.
            await page.locator('.add-tray-more').click()
            await eggs.locator('.food-add').click()
            await page.locator('.add-tray-more').click()
            await select.click()
            checked = page.locator('.food-add[aria-pressed="true"]')
            while await checked.count():
                await checked.first.click()
            await expect(count).to_have_text('0 New Selected')
            await expect(done).to_be_enabled()
            await done.click()
            assert await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).length") == 1
            assert await page.evaluate("window.nutritionDraft.getQuantity(document.querySelector('.app').dataset.selectedDate, 'Breakfast:rise-and-dine:Fresh Cooked Eggs:1 each:each')") == 0
            await expect(page.locator('#add-tray-review')).to_be_visible()
            await expect(page.locator('#add-tray-title')).to_have_text('Add to Breakfast')
            await expect(page.locator('.add-tray-empty')).to_have_text('No new items selected.')
            await expect(page.locator('.add-tray-more')).to_be_visible()
            await expect(page.locator('.add-tray-more')).to_have_text('Add More')
            # Quick add offers the same action and keeps its draft while adding more.
            await page.locator('.add-tray-close').click()
            await page.evaluate("location.hash = 'menu'")
            await page.locator('.food-add[aria-pressed="false"]').first.click()
            quick_tray = page.locator('#add-tray.is-quick-add')
            await expect(quick_tray).to_be_visible()
            more = page.locator('.add-tray-more')
            await expect(more).to_be_visible()
            await expect(more).to_have_text('Add More')
            action_bounds = await more.bounding_box()
            tray_bounds = await quick_tray.bounding_box()
            assert action_bounds['y'] + action_bounds['height'] <= tray_bounds['y'] + tray_bounds['height'] - 20
            await more.click()
            await expect(sheet).to_be_visible()
            await page.locator('.food-add[aria-pressed="false"]').first.click()
            await expect(sheet).not_to_be_visible()
            await expect(quick_tray.locator('.add-tray-items .add-tray-item')).to_have_count(2)
            await expect(more).to_be_visible()
            assert not errors, errors
            print(f'PASS {width}px: muted/accent controls, counts, search, quantity edits, batch commit, cancellation, saved items, cross-meal selections, header fit.')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
