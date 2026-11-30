"""Sample every animation frame while the phone review switches selection modes."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for quick in (True, False):
            page = await browser.new_page(viewport={'width': 1000, 'height': 900})
            await page.add_init_script("localStorage.setItem('nutrition-track-v1', '{}')")
            await page.goto((ROOT / 'index.html').as_uri())
            frame = page.frame_locator('.app-frame')
            app = frame.locator('.app')
            await app.wait_for()
            if not quick:
                await frame.locator('.add-button').click()
            await app.evaluate('''() => {
                const date = document.querySelector('.app').dataset.selectedDate;
                for (let i = 0; i < 3; i++) {
                    document.dispatchEvent(new CustomEvent('nutrition:mealpicked', { detail: {
                        date, key: `ingredient-${i}`, quantity: 1, kind: 'meal', food: {
                            name: `Ingredient ${i}`, meal: 'Breakfast', serving: '1 serving',
                            ingredientGroup: { name: 'Omelette', station: 'omelette' }
                        }
                    }}));
                }
            }''')
            await app.evaluate('''() => Promise.all(document.getAnimations().map(
                animation => animation.finished.catch(() => {})))''')
            await page.wait_for_timeout(100)
            tray = frame.locator('#add-tray')

            async def begin_sampling():
                await tray.evaluate('''tray => {
                    window.reviewTopSamples = [];
                    window.sampleReviewTop = true;
                    const sample = () => {
                        if (!window.sampleReviewTop) return;
                        window.reviewTopSamples.push(tray.getBoundingClientRect().top);
                        requestAnimationFrame(sample);
                    };
                    sample();
                }''')

            async def check_samples(label):
                await page.wait_for_timeout(350)
                samples = await tray.evaluate('''() => {
                    window.sampleReviewTop = false;
                    return window.reviewTopSamples;
                }''')
                assert len(samples) > 3, samples
                assert max(samples) - min(samples) < 0.75, (label, samples)

            button = frame.get_by_role('button', name='Remove Ingredient 0', exact=True)
            await button.scroll_into_view_if_needed()
            bounds = await button.bounding_box()
            await page.mouse.move(bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2)
            await begin_sampling()
            await page.mouse.down()
            await expect(frame.locator('#add-tray-title-label')).to_have_text('1 Selected')
            await page.mouse.up()
            await check_samples('enter selection')
            await expect(frame.locator('.add-tray-ingredient-actions')).not_to_be_visible()
            await begin_sampling()
            await frame.locator('.add-tray-close').click()
            await expect(frame.locator('.add-tray-more')).to_be_visible()
            await check_samples('cancel selection')
            await expect(frame.locator('.add-tray-ingredient-actions')).to_be_visible()
            print(f'PASS {"quick" if quick else "regular"} review: top stays fixed on every sampled frame entering and leaving selection')
            await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
