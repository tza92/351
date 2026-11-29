"""Verify confirmation protects three or more pending items on tray exit."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(headless=True)
        for width in (320, 390):
            page = await browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'app/index.html').as_uri())
            tray = page.locator('#add-tray')
            guard = page.locator('#add-tray-exit-dialog')
            for amount in (1, 2, 3):
                await page.locator('.add-button').click()
                await page.locator('[data-add-type="meal"]').click()
                await page.locator('[data-add-meal="Breakfast"]').click()
                await page.locator('.add-meal-select').click()
                for index in range(amount):
                    await page.locator('.food-add').nth(index).click()
                await page.locator('.add-meal-selection-done').click()
                if amount < 3:
                    await tray.locator('.add-tray-back').click()
                    await expect(guard).not_to_be_visible()
                    await expect(tray.locator('#add-tray-meals')).to_be_visible()
                    await tray.locator('[data-add-meal="Breakfast"]').click()
                    await expect(page.locator('.food-add[aria-pressed="true"]')).to_have_count(0)
                    await page.locator('.add-meal-select').click()
                    for index in range(amount):
                        await page.locator('.food-add').nth(index).click()
                    await page.locator('.add-meal-selection-done').click()
                await tray.locator('.add-tray-close').click()
                if amount < 3:
                    await expect(tray).not_to_be_visible()
                    await expect(guard).not_to_be_visible()
                    continue
                await expect(guard).to_be_visible()
                await expect(guard.locator('p')).to_contain_text('3 unsaved items')
                await guard.get_by_role('button', name='Stay', exact=True).click()
                await expect(guard).not_to_be_visible()
                await expect(tray.locator('.add-tray-items .add-tray-item')).to_have_count(3)
                # Back is guarded before leaving the item review.
                await tray.locator('.add-tray-back').click()
                await expect(guard).to_be_visible()
                await guard.get_by_role('button', name='Stay', exact=True).click()
                await expect(guard).not_to_be_visible()
                await expect(tray.locator('#add-tray-review')).to_be_visible()
                await expect(tray.locator('.add-tray-items .add-tray-item')).to_have_count(3)
                # Escape opens the warning; Escape on the warning means Stay.
                await page.keyboard.press('Escape')
                await expect(guard).to_be_visible()
                await expect(guard.get_by_role('button', name='Stay', exact=True)).to_be_visible()
                await page.keyboard.press('Escape')
                await expect(guard).not_to_be_visible()
                await expect(tray).to_be_visible()
                # Clicking the backdrop is protected too.
                await page.mouse.click(1, 1)
                await expect(guard).to_be_visible()
                await guard.get_by_role('button', name='Exit', exact=True).click()
                await expect(tray).not_to_be_visible()
                await expect(guard).not_to_be_visible()
                await page.locator('.add-button').click()
                await expect(tray.locator('#add-tray-types')).to_be_visible()
                await tray.locator('.add-tray-close').click()
            # Exit via Back discards even one pending item and returns to meal choices.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await page.locator('.add-meal-select').click()
            for index in range(1):
                await page.locator('.food-add').nth(index).click()
            await page.locator('.add-meal-selection-done').click()
            await tray.locator('.add-tray-back').click()
            await expect(guard).not_to_be_visible()
            await expect(tray.locator('#add-tray-meals')).to_be_visible()
            await tray.locator('[data-add-meal="Breakfast"]').click()
            await expect(page.locator('#add-meal-dialog')).to_be_visible()
            await expect(page.locator('.food-add').first).to_have_attribute('aria-pressed', 'false')
            await page.locator('.add-meal-close').click()
            await tray.locator('.add-tray-close').click()
            await expect(tray).not_to_be_visible()
            await expect(guard).not_to_be_visible()
            # Other tray views never show this confirmation.
            await page.locator('.add-button').click()
            await tray.locator('[data-add-type="log"]').click()
            await expect(tray.locator('[data-add-type="log"] span')).to_have_text('None Added!')
            await expect(tray.locator('#add-tray-types')).to_be_visible()
            await tray.locator('.add-tray-close').click()
            await expect(tray).not_to_be_visible()
            await expect(guard).not_to_be_visible()
            # Saving three items must not prompt or discard the saved entries.
            await page.locator('.add-button').click()
            await page.locator('[data-add-type="meal"]').click()
            await page.locator('[data-add-meal="Breakfast"]').click()
            await page.locator('.add-meal-select').click()
            for index in range(3):
                await page.locator('.food-add').nth(index).click()
            await page.locator('.add-meal-selection-done').click()
            await tray.locator('.add-tray-save').click()
            await expect(tray).not_to_be_visible()
            await expect(guard).not_to_be_visible()
            assert await page.evaluate("window.nutritionTrack.getEntries(document.querySelector('.app').dataset.selectedDate).length") == 3
            assert not errors, errors
            print(f'PASS {width}px: threshold, Stay, Exit, Escape, backdrop, clearing drafts, save bypass.')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
