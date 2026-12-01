"""Long-hold removal selection in Add to Meal, across pending and saved items."""
import asyncio
import sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for width in (320, 390, 1024):
            for touch in (False, True):
                page = await browser.new_page(viewport={'width': width, 'height': 844}, has_touch=True,
                                              reduced_motion='no-preference' if '--motion' in sys.argv else 'reduce')
                await page.add_init_script("localStorage.clear(); localStorage.setItem('nutrition-track-v1', '{}')")
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri())
                await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    const food = name => ({ name, meal: 'Breakfast', serving: '1 serving' });
                    for (const [key, name] of [['shared', 'Saved rice'], ['saved-cheese', 'Saved cheese']]) {
                        document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                            detail: {date, key, food: food(name), quantity: 1, kind: 'meal'}
                        }));
                    }
                    document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                        detail: { date: '2026-01-01', key: 'shared', food: food('Other date'), quantity: 1, kind: 'meal' }
                    }));
                    for (const [key, name, grouped] of [['shared', 'Pending rice', false],
                            ['pending-egg', 'Pending egg', true], ['pending-onion', 'Pending onion', true]]) {
                        document.dispatchEvent(new CustomEvent('nutrition:mealpicked', {
                            detail: { date, key, quantity: 1, kind: 'meal', food: {
                                ...food(name), ...(grouped ? {ingredientGroup: { name: 'Omelette', station: 'omelette' }} : {})
                            } }
                        }));
                    }
                }''')
                tray = page.locator('#add-tray')
                rows = tray.locator('#add-tray-review .add-tray-item')
                count = tray.locator('#add-tray-title-label')
                confirm = tray.locator('.add-tray-confirm')
                session = await page.context.new_cdp_session(page)

                async def quantities():
                    return await page.evaluate('''() => {
                        const date = document.querySelector('.app').dataset.selectedDate;
                        return [nutritionDraft.getQuantity(date, 'shared'), nutritionDraft.getQuantity(date, 'pending-egg'),
                            nutritionTrack.getQuantity(date, 'shared'), nutritionTrack.getQuantity(date, 'saved-cheese'),
                            nutritionTrack.getQuantity('2026-01-01', 'shared')];
                    }''')

                async def hold(name):
                    button = tray.get_by_role('button', name=f'Remove {name}', exact=True)
                    await button.scroll_into_view_if_needed()
                    bounds = await button.bounding_box()
                    x, y = bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2
                    before = await tray.bounding_box()
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {
                            'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                    else:
                        await page.mouse.move(x, y)
                        await page.mouse.down()
                    await expect(count).to_have_text('1 Selected')
                    await expect(page.locator('.bottom-nav')).not_to_be_visible()
                    assert await confirm.evaluate('element => element.getAnimations({subtree: true}).length === 0'), 'The confirmation checkmark must stay unanimated'
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    else:
                        await page.mouse.up()
                    await expect(count).to_have_text('1 Selected')
                    await expect(rows).to_have_count(5)
                    await expect(tray.locator('.add-tray-save')).not_to_be_visible()
                    await expect(tray.locator('.add-tray-more')).not_to_be_visible()
                    after = await tray.bounding_box()
                    assert abs(before['height'] - after['height']) < 1, (before, after)
                    assert abs(before['y'] - after['y']) < 1, (before, after)
                    assert await tray.evaluate('''el => {
                        const content = el.querySelector('.add-tray-review-content');
                        return getComputedStyle(el.querySelector('.add-tray-actions')).display === 'none'
                            && Math.abs(content.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom) < 1;
                    }'''), 'Selection content must reach the tray bottom without an empty footer'
                    assert await tray.evaluate('''el => {
                        const content = el.querySelector('.add-tray-review-content');
                        const previous = content.scrollTop;
                        content.scrollTop = content.scrollHeight;
                        const lastCard = [...content.querySelectorAll('.add-tray-item')].at(-1);
                        const gap = content.getBoundingClientRect().bottom - lastCard.getBoundingClientRect().bottom;
                        content.scrollTop = previous;
                        return gap >= 23;
                    }'''), 'The last card must scroll fully above the home indicator with space after it'
                    assert await quantities() == [1, 1, 1, 1, 1]

                await expect(rows).to_have_count(5)
                await hold('Pending rice')
                await tray.get_by_role('button', name='Select Pending egg', exact=True).click()
                await tray.get_by_role('button', name='Select Saved rice', exact=True).click()
                await expect(count).to_have_text('3 Selected')
                await tray.locator('.add-tray-close').click()
                await expect(rows).to_have_count(5)
                await expect(page.locator('.bottom-nav')).to_be_visible()
                await expect(tray.locator('.add-tray-save')).to_be_visible()
                assert await tray.locator('.add-tray-save').evaluate('element => element.getAnimations({subtree: true}).length === 0')
                assert await quantities() == [1, 1, 1, 1, 1]

                await hold('Saved rice')
                await tray.get_by_role('button', name='Deselect Saved rice', exact=True).click()
                await expect(count).to_have_text('0 Selected')
                await expect(confirm).to_be_disabled()
                circle = await tray.get_by_role('button', name='Select Pending egg', exact=True).evaluate(
                    "el => getComputedStyle(el, '::before').borderColor")
                assert circle == 'rgb(85, 86, 91)', circle
                await page.keyboard.press('Escape')
                await expect(tray).to_be_visible()
                await expect(confirm).not_to_be_visible()
                assert await quantities() == [1, 1, 1, 1, 1]

                await hold('Pending rice')
                await tray.get_by_role('button', name='Select Pending egg', exact=True).click()
                await tray.get_by_role('button', name='Select Saved rice', exact=True).click()
                await confirm.click()
                await expect(rows).to_have_count(2)
                assert await quantities() == [0, 0, 0, 1, 1]
                await expect(tray.locator('.add-tray-save')).to_be_visible()
                await expect(tray.locator('.add-tray-more')).to_be_visible()
                await tray.get_by_role('button', name='Remove Pending onion', exact=True).click()
                await expect(tray).not_to_be_visible()
                # Removing the last pending item in a batch returns to meal choices,
                # even with saved items here and a pending draft for another meal.
                await page.locator('.add-button').click()
                await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (const meal of ['Lunch', 'Breakfast']) {
                        document.dispatchEvent(new CustomEvent('nutrition:mealpicked', {
                            detail: { date, key: `last-${meal}`, quantity: 1, kind: 'meal',
                                food: { name: `Last ${meal}`, meal, serving: '1 serving' } }
                        }));
                    }
                }''')
                button = tray.get_by_role('button', name='Remove Last Breakfast', exact=True)
                await button.dispatch_event('pointerdown', {'button': 0, 'isPrimary': True, 'pointerId': 1})
                await expect(count).to_have_text('1 Selected')
                await tray.dispatch_event('pointerup', {'pointerId': 1})
                await confirm.click()
                await expect(tray).to_be_visible()
                await expect(tray.locator('#add-tray-meals')).to_be_visible()
                await expect(count).to_have_text('Add Meal')
                await expect(tray.locator('#add-tray-review')).not_to_be_visible()
                await expect(confirm).not_to_be_visible()
                assert 'is-review-anchored' not in (await tray.get_attribute('class')).split()
                assert await quantities() == [0, 0, 0, 1, 1]
                assert await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    return nutritionDraft.getQuantity(date, 'last-Breakfast') === 0
                        && nutritionDraft.getQuantity(date, 'last-Lunch') === 1;
                }''')
                assert not errors, errors
                print(f'PASS {width}px {"touch" if touch else "mouse"}: hold once, cancel, Escape, zero selected, mixed batch removal, quick tap')
                await session.detach()
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
