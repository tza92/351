"""Canceling Added Meals selection changes controls without bouncing the tray."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        for engine in (p.chromium, p.webkit):
            browser = await engine.launch()
            for embedded in (False, True):
                for grouped in (False, True):
                    page = await browser.new_page(viewport={'width': 1000 if embedded else 390, 'height': 900})
                    await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
                    await page.goto((ROOT / ('index.html' if embedded else 'app/index.html')).as_uri())
                    frame = page.frame_locator('.app-frame') if embedded else page
                    await frame.locator('.app').evaluate('''(_, grouped) => {
                        const date = document.querySelector('.app').dataset.selectedDate;
                        for (let i = 0; i < 2; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {detail: {
                            date, key: `row-${i}`, quantity: 1, kind: 'meal', food: {
                                name: `Row ${i}`, meal: 'Breakfast', serving: '1 serving',
                                ...(grouped ? {ingredientGroup: {station: 'omelette', name: 'Omelette'}} : {})
                            }
                        }}));
                    }''', grouped)
                    await frame.locator('.add-button').click()
                    await frame.locator('[data-add-type="log"]').click()
                    await frame.locator('[data-added-kind="meal"]').click()
                    tray = frame.locator('#add-tray')
                    await page.wait_for_timeout(300)
                    original = await tray.evaluate('el => ({top: el.getBoundingClientRect().top, height: el.getBoundingClientRect().height})')
                    for cancel in ('click', 'escape'):
                        await tray.locator('.add-tray-added-cancel').click()
                        await page.wait_for_timeout(300)
                        await tray.evaluate('''tray => {
                            window.cancelSamples = [];
                            window.samplingCancel = true;
                            const sample = () => {
                                if (!window.samplingCancel) return;
                                window.cancelSamples.push(tray.getBoundingClientRect().top);
                                requestAnimationFrame(sample);
                            };
                            sample();
                        }''')
                        if cancel == 'click':
                            await tray.locator('.add-tray-close').click()
                        else:
                            await page.keyboard.press('Escape')
                        await page.wait_for_timeout(350)
                        samples = await tray.evaluate('() => { window.samplingCancel = false; return cancelSamples; }')
                        assert len(samples) > 3 and max(samples) - min(samples) < .75, (engine.name, embedded, grouped, cancel, samples)
                        bounds = await tray.evaluate('el => ({top: el.getBoundingClientRect().top, height: el.getBoundingClientRect().height})')
                        assert abs(bounds['height'] - original['height']) < 1, (original, bounds)
                        await expect(tray.locator('.add-tray-added-cancel')).to_be_visible()
                        await expect(tray.locator('.add-tray-item')).to_have_count(2)
                    print(f'PASS {engine.name} {"preview" if embedded else "standalone"}, grouped={grouped}: two-item cancel/Escape keeps the top fixed on every frame')
                    await page.close()
            await browser.close()


asyncio.run(main())
