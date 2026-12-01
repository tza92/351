"""Verify selecting saved meals defers removal until confirmation."""
import asyncio
import sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        engine = p.webkit if '--webkit' in sys.argv else p.chromium
        browser = await engine.launch()
        for width in (320, 390, 1024):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, has_touch=True, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate('''() => {
                const date = document.querySelector('.app').dataset.selectedDate;
                for (const [key, name, meal, kind, ingredientGroup] of [
                    ['chicken', 'Diced Chicken', 'Breakfast', 'meal', { name: 'Omelette', station: 'omelette' }],
                    ['cheese', 'Cheese', 'Breakfast', 'meal', { name: 'Omelette', station: 'omelette' }],
                    ['rice', 'Rice', 'Lunch', 'meal', null],
                    ['snack', 'Snack', 'Snack', 'snack', null],
                ]) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                    detail: { date, key, food: { name, meal, ingredientGroup, serving: '1 serving' }, quantity: 1, kind },
                }));
                document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                    detail: { date: '2026-01-01', key: 'chicken', food: {name: 'Diced Chicken', meal: 'Breakfast', serving: '1 serving'}, quantity: 1, kind: 'meal' },
                }));
            }''')
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="log"]').click()
            await page.locator('[data-added-kind="meal"]').click()
            tray = page.locator('#add-tray')
            action = tray.locator('.add-tray-added-cancel')
            confirm = tray.locator('.add-tray-confirm')
            await expect(action).to_have_text('Select')
            assert await action.locator('use').get_attribute('href') == '#select-items'
            saved = await page.evaluate("localStorage.getItem('nutrition-track-v1')")
            # A moved/cancelled press must not start selection later.
            remove = tray.get_by_role('button', name='Remove Diced Chicken', exact=True)
            await remove.dispatch_event('pointerdown', {
                'pointerId': 41, 'button': 0, 'isPrimary': True, 'clientX': 10, 'clientY': 10})
            await page.evaluate('''() => window.dispatchEvent(new PointerEvent('pointermove', {
                pointerId: 41, clientX: 40, clientY: 10
            }))''')
            await page.wait_for_timeout(550)
            await expect(tray.locator('#add-tray-title')).to_have_text('Added Meals')
            # Holding the minus enters selection, checks the held item exactly once,
            # and suppresses the release click without removing saved data.
            bounds = await remove.bounding_box()
            x, y = bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2
            if engine.name == 'chromium' and width == 390:
                session = await page.context.new_cdp_session(page)
                await session.send('Input.dispatchTouchEvent', {
                    'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
            else:
                await page.mouse.move(x, y)
                await page.mouse.down()
            await expect(tray.locator('#add-tray-title')).to_have_text('1 Selected')
            if engine.name == 'chromium' and width == 390:
                await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                await session.detach()
            else:
                await page.mouse.up()
            await expect(tray.locator('#add-tray-title')).to_have_text('1 Selected')
            await expect(tray.get_by_role('button', name='Deselect Diced Chicken', exact=True)).to_have_attribute('aria-pressed', 'true')
            assert await page.evaluate("localStorage.getItem('nutrition-track-v1')") == saved
            await tray.locator('.add-tray-close').click()
            await expect(tray.locator('#add-tray-title')).to_have_text('Added Meals')
            before = await tray.bounding_box()
            await action.click()
            await expect(page.locator('.bottom-nav')).not_to_be_visible()
            assert await page.locator('.bottom-nav').evaluate('el => el.inert')
            await expect(tray.locator('#add-tray-title')).to_have_text('0 Selected')
            await expect(tray.locator('.add-tray-added-filter')).not_to_be_visible()
            await expect(tray.locator('.add-tray-back')).not_to_be_visible()
            await expect(confirm).to_be_disabled()
            x_bounds = await tray.locator('.add-tray-close').bounding_box()
            check_bounds = await confirm.bounding_box()
            assert check_bounds['x'] > x_bounds['x']
            assert abs(check_bounds['y'] - x_bounds['y']) < 1
            after = await tray.bounding_box()
            assert abs(before['height'] - after['height']) < 1
            chicken = tray.locator('[aria-label="Select Diced Chicken"]')
            circle = await chicken.evaluate("el => ({border:getComputedStyle(el,'::before').borderWidth,background:getComputedStyle(el,'::before').backgroundColor})")
            assert circle == {'border': '3px', 'background': 'rgba(0, 0, 0, 0)'}, circle
            await chicken.click()
            await expect(tray.locator('#add-tray-title')).to_have_text('1 Selected')
            await expect(confirm).to_be_enabled()
            await expect(tray.locator('[aria-label="Deselect Diced Chicken"]')).to_have_attribute('aria-pressed', 'true')
            await expect(tray.locator('[aria-label="Deselect Diced Chicken"] .icon + .icon path')).to_have_attribute('d', 'M6 12h12')
            await expect(tray.locator('[aria-label="Deselect Diced Chicken"] use[href="#check"]')).to_have_count(0)
            assert await page.evaluate("localStorage.getItem('nutrition-track-v1')") == saved
            await tray.locator('[aria-label="Deselect Diced Chicken"]').click()
            await expect(confirm).to_be_disabled()
            await tray.locator('[aria-label="Select Cheese"]').click()
            await tray.locator('.add-tray-close').click()
            await expect(page.locator('.bottom-nav')).to_be_visible()
            await expect(tray.locator('#add-tray-title')).to_have_text('Added Meals')
            await expect(confirm).not_to_be_visible()
            await expect(tray.locator('[aria-label="Remove Cheese"]')).to_be_visible()
            assert await page.evaluate("localStorage.getItem('nutrition-track-v1')") == saved
            # The selected meal filter survives cancel and batch removal.
            await tray.locator('.add-tray-added-filter').click()
            await tray.locator('[data-added-meal="Breakfast"]').click()
            await action.click()
            await tray.locator('[aria-label="Select Diced Chicken"]').click()
            await page.keyboard.press('Escape')
            await expect(tray).to_be_visible()
            await expect(tray.locator('#add-tray-title')).to_have_text('Added Breakfast')
            assert await page.evaluate("localStorage.getItem('nutrition-track-v1')") == saved
            await action.click()
            await tray.locator('[aria-label="Select Diced Chicken"]').click()
            await tray.locator('[aria-label="Select Cheese"]').click()
            await expect(tray.locator('#add-tray-title')).to_have_text('2 Selected')
            assert await page.evaluate("localStorage.getItem('nutrition-track-v1')") == saved
            height_before_removal = (await tray.bounding_box())['height']
            await confirm.click()
            await expect(tray.locator('#add-tray-title')).to_have_text('Added Breakfast')
            await expect(tray.locator('.add-tray-ingredient-group')).to_have_count(0)
            assert (await tray.bounding_box())['height'] < height_before_removal, 'Confirmed removal must shrink the Added Meals tray'
            await expect(action).to_have_text('Select')
            saved_keys = await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).map(e => e.key)")
            assert 'chicken' not in saved_keys and 'cheese' not in saved_keys
            assert 'rice' in saved_keys and 'snack' in saved_keys
            assert await page.evaluate("window.nutritionTrack.getQuantity('2026-01-01', 'chicken')") == 1
            await tray.locator('.add-tray-added-filter').click()
            await tray.locator('[data-added-meal="All"]').click()
            await tray.get_by_role('button', name='Remove Rice', exact=True).click()
            assert await page.evaluate("nutritionTrack.getQuantity(document.querySelector('.app').dataset.selectedDate, 'rice')") == 0
            await tray.locator('.add-tray-close').click()
            await page.locator('.add-button').click()
            await expect(tray.locator('#add-tray-title')).to_have_text('Add to Today')
            await expect(confirm).not_to_be_visible()
            assert await tray.locator('#add-tray-title-label').evaluate("el => el.parentElement.tagName") == 'H2'
            assert not errors, errors
            await page.close()
        for motion in ('no-preference', 'reduce'):
            page = await browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion=motion)
            await page.goto((ROOT / 'app/index.html').as_uri())
            await page.evaluate("window.nutritionTrack.getEntries = () => [{key:'motion',name:'Saved meal',meal:'Breakfast',kind:'meal',quantity:1,serving:'1 serving'}]")
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="log"]').click()
            await page.locator('[data-added-kind="meal"]').click()
            await page.evaluate("Promise.all(document.querySelector('#add-tray').getAnimations({subtree:true}).map(a => a.finished.catch(() => {})))")
            result = await page.evaluate('''() => {
                const tray = document.querySelector('#add-tray');
                const height = tray.getBoundingClientRect().height;
                tray.querySelector('.add-tray-added-cancel').click();
                const animations = tray.querySelector('.add-tray-title-control').getAnimations();
                return { height, after: tray.getBoundingClientRect().height,
                    durations: animations.map(a => a.effect.getTiming().duration) };
            }''')
            assert abs(result['height'] - result['after']) < 1
            assert result['durations'] == ([220] if motion == 'no-preference' else []), result
            await page.evaluate("Promise.all(document.querySelector('#add-tray').getAnimations({subtree:true}).map(a => a.finished.catch(() => {})))")
            result = await page.evaluate('''() => {
                const tray = document.querySelector('#add-tray');
                tray.querySelector('.add-tray-close').click();
                return tray.querySelector('.add-tray-title-control').getAnimations().map(a => a.effect.getTiming().duration);
            }''')
            assert result == ([220] if motion == 'no-preference' else []), result
            # Interrupting an entry transition must not leave stale transforms or faded text.
            await page.evaluate('''() => {
                const tray = document.querySelector('#add-tray');
                tray.querySelector('.add-tray-added-cancel').click();
                tray.querySelector('.add-tray-close').click();
                tray.querySelector('.add-tray-added-cancel').click();
            }''')
            await page.evaluate("Promise.all(document.querySelector('#add-tray').getAnimations({subtree:true}).map(a => a.finished.catch(() => {})))")
            await expect(page.locator('#add-tray-title')).to_have_text('0 Selected')
            assert await page.locator('#add-tray-title-label').evaluate("el => getComputedStyle(el).opacity") == '1'
            await page.locator('.add-tray-close').click()
            await expect(page.locator('#add-tray-title')).to_have_text('Added Meals')
            await page.close()
        await browser.close()
    print(f'Added meal selection {engine.name} passed at 320, 390, and 1024px: hold selects once, cancelled hold, ordinary tap, batch removal, entry/exit motion and rapid switching.')


asyncio.run(main())
