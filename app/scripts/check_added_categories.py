"""Meals, Snacks and Drinks share the updated See Added list and selection flow."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = await engine.launch()
            for kind, meal in [('meal', 'Breakfast'), ('snack', 'Snack'), ('drink', 'Drink')]:
                page = await browser.new_page(viewport={'width': 1000, 'height': 900}, has_touch=True)
                await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'index.html').as_uri())
                frame = page.frame_locator('.app-frame')
                await frame.locator('.app').evaluate('''(_, {kind, meal}) => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (let i = 0; i < 12; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {detail: {
                        date, key: `${kind}-${i}`, quantity: 1, kind,
                        food: {name: `Item ${i}`, meal, serving: '1 serving'}
                    }}));
                    document.dispatchEvent(new CustomEvent('nutrition:logchange', {detail: {
                        date: '2026-01-01', key: `${kind}-0`, quantity: 1, kind,
                        food: {name: 'Other date', meal, serving: '1 serving'}
                    }}));
                }''', {'kind': kind, 'meal': meal})
                await frame.locator('.add-button').click()
                await frame.locator('[data-add-type="log"]').click()
                await frame.locator(f'[data-added-kind="{kind}"]').click()
                tray = frame.locator('#add-tray')
                content = tray.locator('#add-tray-added-items')
                action = tray.locator('.add-tray-added-cancel')
                await expect(action).to_have_text('Select')
                if kind == 'meal':
                    await expect(tray.locator('.add-tray-added-filter')).to_be_visible()
                else:
                    await expect(tray.locator('.add-tray-added-filter')).not_to_be_visible()
                await page.wait_for_timeout(300)
                title = await tray.locator('#add-tray-title-label').text_content()
                top = await tray.evaluate('el => el.getBoundingClientRect().top')
                await action.click()
                await expect(tray.locator('#add-tray-title-label')).to_have_text('0 Selected')
                await expect(frame.locator('.bottom-nav')).not_to_be_visible()
                await expect(page.locator('.safe-area-bottom')).to_have_css('background-color', 'rgba(0, 0, 0, 0)')
                assert await tray.evaluate('el => Math.abs(el.querySelector("#add-tray-added-items").getBoundingClientRect().bottom - el.getBoundingClientRect().bottom) < 1')
                await tray.locator('.add-tray-close').click()
                await page.wait_for_timeout(300)
                assert abs(await tray.evaluate('el => el.getBoundingClientRect().top') - top) < 1
                # Long press on the minus selects the held item for every category.
                button = content.locator(f'[data-added-key="{kind}-0"]')
                await button.dispatch_event('pointerdown', {'button': 0, 'isPrimary': True, 'pointerId': 1})
                await expect(tray.locator('#add-tray-title-label')).to_have_text('1 Selected')
                await tray.dispatch_event('pointerup', {'pointerId': 1})
                await content.get_by_role('button', name='Select Item 1', exact=True).click()
                await tray.locator('.add-tray-confirm').click()
                await expect(content.locator('.add-tray-item')).to_have_count(10)
                await expect(tray.locator('#add-tray-title-label')).to_have_text(title)
                assert await frame.locator('.app').evaluate('(el, kind) => nutritionTrack.getQuantity("2026-01-01", `${kind}-0`)', kind) == 1
                await page.wait_for_timeout(300)
                await tray.locator('#add-tray-title').hover()
                await page.mouse.wheel(0, 2000)
                await page.wait_for_timeout(250)
                expanded = await tray.evaluate('el => el.getBoundingClientRect().height')
                await content.evaluate('el => el.scrollTop = 100')
                await content.locator(f'[data-added-key="{kind}-2"]').evaluate('el => el.click()')
                await page.wait_for_timeout(300)
                assert abs(await tray.evaluate('el => el.getBoundingClientRect().height') - expanded) < 1
                assert abs(await content.evaluate('el => el.scrollTop') - 100) < 1
                assert not errors, errors
                print(f'PASS {engine.name} {kind}: shared Select/hold, indicator overlay, stable cancel, scoped batch deletion and preserved expansion/scroll')
                await page.close()
            await browser.close()


asyncio.run(main())
