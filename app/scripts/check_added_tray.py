"""Check saved-item browsing stays inside the Add tray."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        for width in (320, 390, 1024):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate('''() => {
                const date = document.querySelector('.app').dataset.selectedDate;
                for (const [key, name, meal, kind] of [
                    ['test-meal', 'Test breakfast', 'Breakfast', 'meal'],
                    ['test-snack', 'Test snack', 'Snack', 'snack'],
                    ['test-drink', 'Test drink', 'Drink', 'drink'],
                ]) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                    detail: { date, key, food: { name, meal, serving: '1 serving' }, quantity: 2, kind },
                }));
                for (const [key, name, meal, ingredientGroup] of [
                    ['test-chicken', 'Diced Chicken', 'Breakfast', { name: 'Omelette', station: 'omelette' }],
                    ['test-cheese', 'Cheese', 'Breakfast', { name: 'Omelette', station: 'omelette' }],
                    ['test-lunch', 'Lunch rice', 'Lunch', null],
                    ['test-dinner', 'Dinner rice', 'Dinner', null],
                ]) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                    detail: { date, key, food: { name, meal, ingredientGroup, serving: '1 serving' }, quantity: 1, kind: 'meal' },
                }));
            }''')
            original_hash = await page.evaluate('location.hash')
            saved = await page.evaluate("localStorage.getItem('nutrition-track-v1')")
            await page.locator('.add-button').click()
            original_bounds = await page.locator('#add-tray').bounding_box()
            original_font = await page.locator('#add-tray-title').evaluate('el => getComputedStyle(el).fontSize')
            original_tile = await page.locator('[data-add-type="meal"]').bounding_box()
            assert await page.locator('#add-tray-title-label').evaluate("el => el.parentElement.tagName") == 'H2'
            assert await page.locator('#add-tray-title-label').evaluate("el => getComputedStyle(el).color") == 'rgb(240, 240, 242)'
            await expect(page.locator('.add-tray-added-filter')).not_to_be_visible()
            await page.locator('[data-add-type="log"]').click()
            tray = page.locator('#add-tray')
            added_bounds = await tray.bounding_box()
            added_tile = await tray.locator('[data-added-kind="meal"]').bounding_box()
            assert abs(original_bounds['height'] - added_bounds['height']) < 1
            assert abs(original_bounds['y'] - added_bounds['y']) < 1
            assert abs(original_tile['height'] - added_tile['height']) < 1
            await expect(tray.locator('[data-added-kind]')).to_have_count(3)
            await expect(tray.locator('.add-tray-close')).to_be_visible()
            await expect(tray.locator('.add-tray-added-cancel')).to_be_visible()
            for kind, name in [('meal', 'Test breakfast'), ('snack', 'Test snack'), ('drink', 'Test drink')]:
                await tray.locator(f'[data-added-kind="{kind}"]').click()
                await expect(tray.locator('#add-tray-added-items')).to_contain_text(name)
                await expect(tray.locator('.add-tray-save')).not_to_be_visible()
                await expect(tray.locator('.add-tray-more')).not_to_be_visible()
                await expect(tray.locator('#add-tray-added-items .add-tray-remove').first).to_be_visible()
                await expect(tray.locator('.add-tray-close')).to_be_visible()
                label_bounds = await tray.locator('#add-tray-title-label').bounding_box()
                close_bounds = await tray.locator('.add-tray-close').bounding_box()
                assert label_bounds['x'] + label_bounds['width'] <= close_bounds['x'] - 8
                assert await page.evaluate('location.hash') == original_hash
                bounds = await tray.locator('.add-tray-added-cancel').bounding_box()
                assert bounds['y'] + bounds['height'] <= 844
                assert await tray.evaluate('el => el.scrollWidth <= el.clientWidth')
                if kind == 'meal':
                    await tray.locator('.add-tray-close').click()
                    await page.locator('.add-button').click()
                    await tray.locator('[data-add-type="log"]').click()
                else:
                    await tray.locator('.add-tray-back').click()
            await tray.locator('.add-tray-added-cancel').click()
            await expect(tray).to_be_visible()
            await expect(tray.locator('#add-tray-types')).to_be_visible()
            assert await page.evaluate("localStorage.getItem('nutrition-track-v1')") == saved
            await expect(page.locator('#add-tray-types')).to_be_visible()
            await tray.locator('[data-add-type="meal"]').click()
            await tray.locator('[data-add-meal="cancel"]').click()
            await expect(tray.locator('#add-tray-types')).to_be_visible()
            await expect(tray).to_be_visible()
            for kind in ('snack', 'drink'):
                await tray.locator('[data-add-type="log"]').click()
                await tray.locator(f'[data-added-kind="{kind}"]').click()
                await expect(tray.locator('.add-tray-added-cancel')).to_have_text('Select')
                await tray.locator('.add-tray-added-cancel').click()
                await expect(tray.locator('#add-tray-title')).to_have_text('0 Selected')
                await tray.locator('.add-tray-close').click()
                await tray.locator('.add-tray-back').click()
                await tray.locator('.add-tray-back').click()
                await expect(tray.locator('#add-tray-types')).to_be_visible()
                await expect(tray).to_be_visible()
            await tray.locator('[data-add-type="log"]').click()
            await tray.locator('[data-added-kind="meal"]').click()
            await expect(tray.locator('#add-tray-title')).to_have_text('Added Meals')
            group = tray.locator('#add-tray-added-items .add-tray-ingredient-group')
            await expect(group.locator('h3')).to_have_text('Omelette')
            await expect(group.locator('.add-tray-item')).to_have_count(2)
            await expect(group).to_contain_text('Diced Chicken')
            await expect(group).to_contain_text('Breakfast')
            await expect(tray.locator('#add-tray-added-items')).to_contain_text('Lunch')
            await expect(tray.locator('#add-tray-added-items')).to_contain_text('Dinner')
            await expect(group.locator('.add-tray-add-ingredient')).to_have_count(0)
            meal_filter = tray.locator('.add-tray-added-filter')
            filter_bounds = await meal_filter.bounding_box()
            close_bounds = await tray.locator('.add-tray-close').bounding_box()
            title_bounds = await tray.locator('#add-tray-title').bounding_box()
            chevron_bounds = await tray.locator('.add-tray-title-chevron').bounding_box()
            assert abs(filter_bounds['y'] + filter_bounds['height'] / 2 - close_bounds['y'] - close_bounds['height'] / 2) < 1
            assert abs(title_bounds['y'] + title_bounds['height'] / 2 - chevron_bounds['y'] - chevron_bounds['height'] / 2) < 1
            assert close_bounds['x'] > filter_bounds['x'] + filter_bounds['width']
            assert title_bounds['height'] <= 36
            assert await tray.locator('#add-tray-title').evaluate('el => getComputedStyle(el).fontSize') == original_font
            await expect(tray.locator('.add-tray-back')).to_be_visible()
            await meal_filter.hover()
            assert await meal_filter.evaluate('''el => {
                const chevron = el.querySelector('.title-chevron').getBoundingClientRect();
                return el.getBoundingClientRect().right - chevron.right < 1;
            }'''), 'Hover surface must end at the chevron, without trailing empty space'
            await meal_filter.focus()
            await page.keyboard.press('ArrowDown')
            await expect(tray.locator('#add-tray-added-menu')).to_be_visible()
            check_style = await tray.locator('[data-added-meal="All"] svg').evaluate('el => ({ fill: getComputedStyle(el).fill, stroke: getComputedStyle(el).stroke })')
            assert check_style['fill'] != 'none' and check_style['stroke'] == 'none', check_style
            await page.keyboard.press('End')
            await expect(tray.locator('[data-added-meal="Dinner"]')).to_be_focused()
            await page.keyboard.press('Escape')
            await expect(tray.locator('#add-tray-added-menu')).not_to_be_visible()
            await expect(tray).to_be_visible()
            await expect(meal_filter).to_be_focused()
            for meal in ('Breakfast', 'Lunch', 'Dinner'):
                await meal_filter.click()
                assert await tray.locator('[data-added-meal="Dinner"]').evaluate('''el => {
                    const r = el.getBoundingClientRect();
                    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
                }'''), 'The full dropdown must remain visible even with a short saved list'
                await tray.locator(f'[data-added-meal="{meal}"]').click()
                await expect(tray.locator(f'[data-added-meal="{meal}"]')).to_have_attribute('aria-checked', 'true')
                await expect(tray.locator('#add-tray-title')).to_have_text(f'Added {meal}')
                await expect(tray.locator('#add-tray-added-items')).not_to_contain_text('Breakfast \u00b7')
                names = await tray.locator('#add-tray-added-items .add-tray-item strong').all_text_contents()
                if meal == 'Breakfast':
                    assert 'Diced Chicken' in names and 'Lunch rice' not in names
                else:
                    assert names == [f'{meal} rice'], names
            await meal_filter.click()
            await tray.locator('[data-added-meal="Breakfast"]').click()
            await group.locator('[aria-label="Remove Diced Chicken"]').click()
            await expect(group.locator('.add-tray-item')).to_have_count(1)
            await group.locator('[aria-label="Remove Cheese"]').click()
            await expect(group).to_have_count(0)
            saved_entries = await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate)")
            assert not any(entry['key'] in ('test-chicken', 'test-cheese') for entry in saved_entries)
            assert any(entry['key'] == 'test-lunch' for entry in saved_entries)
            await tray.locator('.add-tray-close').click()
            await expect(tray).not_to_be_visible()
            await expect(tray.locator('#add-tray-added-items > *')).to_have_count(0)
            await page.evaluate('''() => document.dispatchEvent(new CustomEvent('nutrition:mealpicked', {
                detail: { date: document.querySelector('.app').dataset.selectedDate,
                    key: 'audit-quick-add', quantity: 1,
                    food: { name: 'Quick add after browsing', meal: 'Lunch', serving: '1 serving' } },
            }))''')
            await expect(tray).to_have_class('add-tray is-review is-quick-add')
            await expect(tray.locator('.add-tray-items')).to_contain_text('Quick add after browsing')
            await expect(tray.locator('.add-tray-ingredient-group')).to_have_count(0)
            await tray.locator('.add-tray-close').click()
            await page.locator('.add-button').click()
            await tray.locator('[data-add-type="log"]').click()
            await tray.locator('.add-tray-back').click()
            await expect(page.locator('#add-tray-types')).to_be_visible()
            await tray.locator('[data-add-type="log"]').click()
            await page.evaluate("window.nutritionTrack.getEntries = () => []")
            for kind in ('meal', 'snack', 'drink'):
                category_bounds = await tray.bounding_box()
                category = tray.locator(f'[data-added-kind="{kind}"]')
                await category.click()
                await expect(category.locator('span')).to_have_text('None Added!')
                if kind == 'snack':
                    await expect(category.locator('span')).to_have_text('Snack', timeout=3000)
                assert await category.evaluate('el => el.classList.contains("is-empty")')
                await expect(tray.locator('#add-tray-added-items')).not_to_be_visible()
                assert await category.evaluate('el => el.scrollWidth <= el.clientWidth')
                empty_bounds = await tray.bounding_box()
                assert abs(category_bounds['height'] - empty_bounds['height']) < 1
                assert abs(category_bounds['y'] - empty_bounds['y']) < 1
                await expect(tray.locator('.add-tray-added-cancel')).to_be_visible()
                label_bounds = await tray.locator('#add-tray-title-label').bounding_box()
            await page.keyboard.press('Escape')
            await expect(tray).not_to_be_visible()
            assert not errors, errors
            await page.close()
        await browser.close()
    print('Added tray checks passed at 320, 390, and 1024px.')


asyncio.run(main())
