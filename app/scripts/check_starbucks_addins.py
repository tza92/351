"""Image-free add-in rows stay inside the right Starbucks product card."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = await engine.launch()
            for width in (320, 390, 1100):
                page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
                await page.add_init_script("localStorage.clear(); localStorage.setItem('nutrition-track-v1', '{}')")
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri())
                await page.locator('.add-button').click()
                await page.locator('[data-add-type="meal"]').click()
                await page.locator('[data-add-meal="Breakfast"]').click()
                sheet = page.locator('#add-meal-dialog')
                await sheet.locator('.add-meal-location').click()
                await sheet.locator('[data-location="Starbucks"]').click()
                search = sheet.locator('#menu-search')

                def product(name):
                    return sheet.locator('.menu-product-card').filter(
                        has=page.get_by_role('heading', name=name, exact=True))

                def addin(card, name):
                    return card.locator('.menu-food--addin').filter(
                        has=page.locator('.food-name').get_by_text(name, exact=True))

                await search.fill('Caffè Americano')
                coffee = product('Caffè Americano')
                await coffee.locator('.menu-product-toggle').click()
                await expect(coffee.locator('.food-name')).to_have_text([
                    'Short', 'Tall', 'Grande', 'Venti', 'Sugar', 'Milk', 'Cream',
                    'Almond milk', 'Oat milk', 'Soy milk', 'Coconut milk'])
                await expect(coffee.locator('.food-thumbnail')).to_have_count(1)
                await expect(coffee.locator('.menu-food--addin .food-thumbnail, .menu-food--addin img')).to_have_count(0)
                await expect(coffee.locator('summary')).to_have_count(0)
                sugar = addin(coffee, 'Sugar')
                await sugar.locator('.food-info').click()
                nutrition = page.locator('#nutrition-dialog')
                await expect(nutrition.locator('.nutrition-content')).to_contain_text('Nutrition unavailable for this add-in portion')
                await expect(nutrition.locator('.nutrition-content')).not_to_contain_text('undefined')
                await nutrition.locator('.nutrition-close').click()
                await search.fill('almond milk')
                await expect(sheet.locator('.menu-product-card')).to_have_count(11)
                await expect(sheet.locator('.menu-food--size')).to_have_count(0)
                await expect(sheet.locator('.menu-food--addin')).to_have_count(11)
                await search.fill('Caffè Latte')
                await expect(sheet.locator('.menu-food--addin')).to_have_count(0)
                await search.fill('Caffè Americano')
                if width == 390:
                    await page.screenshot(path=str(ROOT / f'.dev/starbucks-addins-{engine.name}.png'))
                await sheet.locator('.add-meal-select').click()
                await coffee.get_by_role('button', name='Select Caffè Americano · Tall', exact=True).click()
                await addin(coffee, 'Sugar').locator('.food-quantity').click()
                await page.locator('#quantity-input').fill('2')
                await page.locator('.portion-save').click()
                await expect(addin(coffee, 'Sugar').locator('.food-serving')).to_have_text('1 tsp')
                await addin(coffee, 'Sugar').locator('.food-add').click()
                await addin(coffee, 'Almond milk').locator('.food-add').click()
                iced_coffee = product('Iced Caffè Americano')
                await iced_coffee.locator('.menu-product-toggle').click()
                await addin(iced_coffee, 'Almond milk').locator('.food-add').click()
                await expect(sheet.locator('.add-meal-selected-count')).to_have_text('4 New Selected')
                await sheet.locator('.add-meal-selection-done').click()
                await expect(page.locator('.add-tray-items .add-tray-item')).to_have_count(4)
                await expect(page.locator('.add-tray-items img')).to_have_count(4)
                await page.locator('.add-tray-save').click()
                saved = await page.evaluate('nutritionTrack.getEntries(document.querySelector(".app").dataset.selectedDate)')
                assert len(saved) == 4, saved
                assert len({item['key'] for item in saved}) == 4, saved
                by_name = {item['name']: item for item in saved}
                assert by_name['Caffè Americano · Sugar']['quantity'] == 2
                assert by_name['Caffè Americano · Almond milk']['serving'] == '15 ml'
                assert by_name['Iced Caffè Americano · Almond milk']['quantity'] == 1
                assert not errors, errors
                print(f'PASS {engine.name} {width}px: inline options, no images/extra section, search, quantities, multiselect and separate saved add-ins')
                await page.close()
            await browser.close()


asyncio.run(main())
