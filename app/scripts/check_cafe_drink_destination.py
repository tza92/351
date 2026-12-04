"""Cafe drinks follow the meal/drinks picker destination, including batch adds."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = await engine.launch()
            for venue, name in [('Starbucks', 'Caffè Americano · Tall'), ('Tim Hortons', 'Caramel Toffee Latte')]:
                page = await browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
                await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri())
                await page.evaluate('''() => {
                    window.pickedCafeDrinks = [];
                    document.addEventListener('nutrition:mealpicked', event => pickedCafeDrinks.push(event.detail));
                }''')
                for destination in ('Breakfast', 'Lunch', 'Dinner', 'Drink'):
                    await page.evaluate('pickedCafeDrinks = []')
                    await page.locator('.add-button').click()
                    if destination == 'Drink':
                        await page.locator('[data-add-type="drink"]').click()
                    else:
                        await page.locator('[data-add-type="meal"]').click()
                        await page.locator(f'[data-add-meal="{destination}"]').click()
                    sheet = page.locator('#add-meal-dialog')
                    await sheet.locator('.add-meal-location').click()
                    await sheet.locator(f'[data-location="{venue}"]').click()
                    await sheet.locator('#menu-search').fill(name.split(' · ')[0])
                    if venue == 'Starbucks':
                        await sheet.get_by_role('button', name='Caffè Americano options', exact=True).click()
                    button = sheet.get_by_role('button', name=f'Add {name}', exact=True)
                    await expect(button).to_have_attribute('aria-pressed', 'false')
                    if destination in ('Lunch', 'Drink'):
                        await sheet.locator('.add-meal-select').click()
                        await sheet.get_by_role('button', name=f'Select {name}', exact=True).click()
                        if venue == 'Starbucks':
                            await sheet.get_by_role('button', name='Select Caffè Americano · Sugar', exact=True).click()
                        await sheet.locator('.add-meal-selection-done').click()
                    else:
                        await button.click()
                    await expect(sheet).not_to_be_visible()
                    kind = 'drink' if destination == 'Drink' else 'meal'
                    await expect(page.locator('#add-tray-title-label')).to_have_text(
                        'Add to Drinks' if destination == 'Drink' else f'Add to {destination}')
                    picked = await page.evaluate('pickedCafeDrinks')
                    assert picked and all(item['kind'] == kind and item['food']['meal'] == destination for item in picked), picked
                    await page.locator('.add-tray-save').click()
                    saved = await page.evaluate('nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
                    for item in picked:
                        entry = next(entry for entry in saved if entry['key'] == item['key'])
                        assert entry['kind'] == kind and entry['meal'] == destination, entry
                    entries = [entry for entry in saved if entry['name'] == name]
                    assert len(entries) == len({'Breakfast', 'Lunch', 'Dinner', 'Drink'} & {entry['meal'] for entry in entries})
                # Reopening a meal keeps its coffee selected, separate from Drinks.
                await page.locator('.add-button').click()
                await page.locator('[data-add-type="meal"]').click()
                await page.locator('[data-add-meal="Breakfast"]').click()
                await sheet.locator('.add-meal-location').click()
                await sheet.locator(f'[data-location="{venue}"]').click()
                await sheet.locator('#menu-search').fill(name.split(' · ')[0])
                if venue == 'Starbucks':
                    await sheet.get_by_role('button', name='Caffè Americano options', exact=True).click()
                await expect(sheet.get_by_role('button', name=f'Remove {name}, 1 serving added', exact=True)).to_have_attribute('aria-pressed', 'true')
                await sheet.locator('.add-meal-close').click()
                await page.locator('.add-tray-close').click()
                await page.evaluate("location.hash = 'menu'")
                await page.locator('#menu-title .meal-picker-toggle').click()
                await page.locator('.menu-other-toggle').click()
                await page.locator(f'[data-menu-location="{venue}"]').click()
                regular_name = 'Caffè Americano · Grande' if venue == 'Starbucks' else 'Vanilla Iced Latte'
                await page.locator('#menu-search').fill(regular_name.split(' · ')[0])
                if venue == 'Starbucks':
                    await page.get_by_role('button', name='Caffè Americano options', exact=True).click()
                await page.evaluate('pickedCafeDrinks = []')
                await page.get_by_role('button', name=f'Add {regular_name}', exact=True).click()
                picked = await page.evaluate('pickedCafeDrinks')
                assert picked[0]['kind'] == 'meal' and picked[0]['food']['meal'] == 'Breakfast', picked
                await page.locator('.add-tray-save').click()
                assert not errors, errors
                print(f'PASS {engine.name} {venue}: meal/drinks destinations, independent keys, single/batch adds, add-ins and tray labels')
                await page.close()
            await browser.close()


asyncio.run(main())
