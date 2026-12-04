"""Check published snack coverage, source switching, reference servings and saved snack context."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for width in (320, 390, 1100):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.clear(); localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate("location.hash = 'menu'")
            await expect(page.locator('#menu-source')).to_have_count(0)
            dining_names = await page.locator('.menu-foods .food-name').all_text_contents()
            assert dining_names
            # Other sources are reachable from the Menu page itself.
            main_picker = page.locator('#menu-title .meal-picker-toggle')
            for source in ('Vending Machines', 'Starbucks', 'Tim Hortons'):
                await main_picker.click()
                await page.locator('.menu-other-toggle').click()
                await expect(page.locator('#menu-dining-options')).not_to_be_visible()
                await expect(page.locator('[data-menu-location="Dining Commons"]')).to_be_focused()
                option = page.locator(f'[data-menu-location="{source}"]')
                if source == 'Vending Machines':
                    await page.locator('[data-menu-location="Dining Commons"]').press('ArrowDown')
                    await expect(option).to_be_focused()
                    await option.press('Enter')
                    await expect(page.locator('.menu-foods .menu-food')).to_have_count(34)
                    await page.locator('.menu-foods img').evaluate_all("images => Promise.all(images.map(image => { image.loading = 'eager'; return image.decode(); }))")
                    photos = await page.locator('.menu-foods img').evaluate_all("images => images.map(image => ({src: image.getAttribute('src'), width: image.naturalWidth}))")
                    assert len(photos) == 34 and all(photo['width'] == 320 and 'vending-' in photo['src'] for photo in photos), photos
                    await expect(main_picker).to_be_enabled()
                elif source == 'Starbucks':
                    await option.click()
                    await expect(page.locator('.menu-foods .menu-food:not(.menu-food--addin)')).to_have_count(283)
                    await expect(page.locator('.add-meal-location-empty')).not_to_be_visible()
                elif source == 'Tim Hortons':
                    await option.click()
                    await expect(page.locator('.menu-foods .menu-food')).to_have_count(31)
                    await expect(page.locator('.add-meal-location-empty')).not_to_be_visible()
                await expect(main_picker).to_be_focused()
                await expect(page.locator('#meal-picker-menu')).not_to_be_visible()
                await main_picker.click()
                if source == 'Vending Machines':
                    await expect(page.locator('[data-menu-machine]')).to_have_attribute('aria-checked', 'true')
                    await page.locator('[data-menu-machine]').click()
                    await expect(page.locator('#meal-picker-menu')).not_to_be_visible()
                    await main_picker.click()
                    await page.locator('.menu-vending-other').click()
                else:
                    await expect(page.locator(f'[data-menu-venue="{source}"]')).to_be_visible()
                    await expect(page.locator(f'[data-menu-venue="{source}"]')).to_have_text('All')
                    await expect(page.locator(f'[data-menu-venue="{source}"]')).to_have_attribute('aria-checked', 'true')
                    await expect(page.locator('#menu-other-options')).not_to_be_visible()
                    await page.locator('.menu-venue-other').click()
                await expect(option).to_have_attribute('aria-checked', 'true')
                await expect(page.locator('#menu-other-options > button').first).to_have_attribute('data-menu-location', source)
                await expect(option.locator('use')).to_have_attribute('href', '#expand-more')
                await option.click()
                await expect(page.locator('#menu-other-options')).not_to_be_visible()
                await page.locator('.menu-vending-other' if source == 'Vending Machines' else '.menu-venue-other').click()
                await expect(page.locator('#menu-other-options')).not_to_contain_text('Other')
                await page.locator('[data-menu-location="Dining Commons"]').click()
                await expect(page.locator('#menu-other-options')).not_to_be_visible()
                await expect(page.locator('.menu-other-toggle')).to_be_focused()
                await page.locator('#meal-picker-menu [data-meal="Breakfast"]').click()
                assert await page.locator('.menu-foods .food-name').all_text_contents() == dining_names
                await expect(page.locator('.add-meal-location-empty')).not_to_be_visible()
            assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            sheet = page.locator('#add-meal-dialog')
            await sheet.locator('.add-meal-location').click()
            await sheet.locator('[data-location="Vending Machines"]').click()
            await expect(page.locator('.menu-foods .menu-food')).to_have_count(34)
            names = await page.locator('.menu-foods .food-name').all_text_contents()
            assert len(set(names)) == 34
            assert names.count('Big Chewy Nerds') == 1
            assert sum('Veggie Straws' in name for name in names) == 1
            assert await page.locator('.station-chip').all_text_contents() == ['All', 'Snack Machine']
            assert await page.locator('.menu-calendar-toggle').is_hidden()
            assert not any('G&A' in name or 'JusFres' in name or 'Snickers ice cream' in name for name in names)
            generated = await page.evaluate('window.nutritionVending')
            assert sum(len(item['slots']) for item in generated['products']) == 39
            assert not {'2-3', '3-1'} & {slot for item in generated['products'] for slot in item['slots']}
            assert all(item['nutrition']['prototypePackage'] for item in generated['products'])
            assert not await page.get_by_text('Nutrition uses reference servings.', exact=False).count()
            smartfood = next(item for item in generated['products'] if item['productId'] == 'smartfood-white-cheddar')
            assert smartfood['nutrition']['calories'] == 252
            assert smartfood['nutrition']['servingGrams'] == 45

            await sheet.locator('#menu-search').fill('Smartfood')
            row = page.locator('.menu-foods .menu-food')
            await expect(row).to_have_count(1)
            await row.locator('[data-action="nutrition"]').click()
            panel = page.locator('#nutrition-dialog')
            await expect(panel).to_be_visible()
            await expect(panel.locator('.nutrition-serving')).to_contain_text('1 bag, 45g')
            await expect(panel.locator('.nutrition-content')).to_contain_text('Per package')
            await expect(panel.locator('.nutrition-ingredients')).to_have_count(0)
            await expect(panel.locator('.nutrition-content')).not_to_contain_text('Unavailable')
            assert (await panel.locator('a').get_attribute('href')).startswith('https://')
            await panel.locator('.nutrition-close').click()
            await row.locator('[data-action="edit"]').click()
            await expect(page.locator('#portion-unit-toggle')).to_be_disabled()
            await expect(page.locator('#portion-unit-value')).to_have_text('package')
            await page.locator('.portion-cancel').click()

            await row.locator('.food-add').click()
            tray = page.locator('#add-tray')
            await expect(tray).to_be_visible()
            await expect(tray.locator('#add-tray-title-label')).to_contain_text('Snacks')
            # Adding more returns to vending even though Dining Commons uses meal time filters.
            await tray.locator('.add-tray-more').click()
            await expect(sheet).to_be_visible()
            await expect(sheet.locator('.add-meal-location-label')).to_have_text('Vending Machines')
            await expect(sheet.locator('.menu-foods .menu-food')).to_have_count(34)
            await sheet.locator('#menu-search').fill('Mentos Rainbow')
            await sheet.locator('[data-action="nutrition"]').click()
            await expect(panel.locator('.nutrition-content')).not_to_contain_text('Unavailable')
            await expect(panel.locator('.nutrition-table tr').filter(has_text='Dietary Fiber')).to_have_count(0)
            await expect(panel.locator('.nutrition-table tr').filter(has_text='Total Fat')).to_contain_text('0 g')
            await expect(panel.locator('.nutrition-ingredients')).to_have_count(0)
            await panel.locator('.nutrition-close').click()
            await sheet.locator('.menu-foods .food-add').click()
            await expect(sheet).not_to_be_visible()
            await expect(tray.locator('.add-tray-items .add-tray-item')).to_have_count(2)
            await tray.locator('.add-tray-save').click()
            saved = await page.evaluate('window.nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
            assert len(saved) == 2, saved
            assert all(item['kind'] == 'snack' and item['meal'] == 'Snack' for item in saved), saved
            assert all(item['image'].startswith('vending-') for item in saved), saved
            mentos = next(item for item in saved if item['name'] == 'Mentos Rainbow')
            assert mentos['fibre'] is None and mentos['nutrients'].get('Dietary Fiber (g)') is None, mentos
            await page.evaluate("location.hash = 'track'")
            details = page.locator('#track-nutrient-details')
            await page.locator('.track-more').click()
            await expect(details.get_by_role('heading', name='Total carbohydrates')).to_have_count(0)
            sugars = details.locator('.track-macro-composition').filter(
                has=page.get_by_role('heading', name='Sugar Breakdown'))
            await expect(sugars.locator('.track-macro-bar')).to_be_visible()
            await expect(details.get_by_text('Fibre goal', exact=True)).to_have_count(0)
            assert 'NaN' not in await page.locator('.track-content').inner_text()
            await page.evaluate("location.hash = 'menu'")
            await page.locator('#menu-search').fill('')
            assert await page.locator('.menu-foods .food-name').all_text_contents() == dining_names
            await expect(page.locator('#menu-title .meal-picker-toggle')).to_be_enabled()
            await page.evaluate("document.dispatchEvent(new CustomEvent('nutrition:startadd', {detail:{kind:'snack'}}))")
            await expect(sheet).to_be_visible()
            await expect(sheet.locator('.add-meal-location-label')).to_have_text('Vending Machines')
            # A static catalogue is also available on a date with no dining menu.
            await page.evaluate("document.dispatchEvent(new CustomEvent('nutrition:datechange', {detail:{date:'2027-01-05'}}))")
            await expect(page.locator('.menu-foods .menu-food')).to_have_count(34)
            await page.locator('.station-chip[data-station="snack-machine"]').click()
            await expect(page.locator('.menu-foods .menu-food')).to_have_count(34)
            assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            await page.screenshot(path=str(ROOT / f'.dev/vending-menu-{width}.png'))
            await sheet.locator('.add-meal-close').click()
            await expect(sheet).not_to_be_visible()
            await expect(page.locator('#menu-source')).to_have_count(0)
            assert not errors, errors
            await page.close()
        await browser.close()
    print('Vending menu passed at 320, 390 and 1100 px: coverage, labels, units, tracking, add-more and source/date switching.')


if __name__ == '__main__':
    asyncio.run(main())
