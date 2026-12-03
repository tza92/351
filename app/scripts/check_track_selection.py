"""Track delete holds, cancellation, batch deletion, and ordinary taps."""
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
                page = await browser.new_page(
                    viewport={'width': width, 'height': 844},
                    has_touch=True, reduced_motion='no-preference' if '--motion' in sys.argv else 'reduce')
                await page.add_init_script('''if (!sessionStorage.getItem('track-test-ready')) {
                    localStorage.clear(); sessionStorage.setItem('track-test-ready', 'true');
                }''')
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.goto((ROOT / 'app/index.html').as_uri() + '#track')
                await page.evaluate('''() => {
                    const date = document.querySelector('.app').dataset.selectedDate;
                    for (let i = 0; i < 3; i++) document.dispatchEvent(new CustomEvent('nutrition:logchange', {
                        detail: { date, key: `test-${i}`, quantity: 1, kind: 'meal',
                            food: { name: `Test food ${i}`, meal: 'Lunch', serving: '1 serving' } }
                    }));
                }''')
                buttons = page.locator('.track-content').locator('.track-delete')
                initial_count = await buttons.count()
                await expect(page.locator('.track-selection-done use')).to_have_attribute('href', '#check')
                async def check_quantity_highlights(selected_count):
                    await expect(page.locator('.track-delete[aria-pressed="true"]')).to_have_count(selected_count)
                    await expect(page.locator('.track-edit.has-added')).to_have_count(0)
                    assert await page.locator('.track-delete[aria-pressed="true"]').evaluate_all('''buttons =>
                        buttons.every(button => getComputedStyle(button, '::before').borderTopColor === 'rgba(0, 0, 0, 0)')
                    '''), 'Selected buttons must fade directly to red without a light border flash'
                    assert await buttons.evaluate_all('''buttons => buttons.every(button => {
                        const quantity = button.closest('.track-food').querySelector('.track-edit');
                        const a = button.getBoundingClientRect();
                        const b = quantity.getBoundingClientRect();
                        const surface = getComputedStyle(button, '::before');
                        const quantitySurface = getComputedStyle(quantity, '::before');
                        const sameTransition = (a, b) => ['transitionProperty', 'transitionDuration',
                            'transitionDelay', 'transitionTimingFunction'].every(property => a[property] === b[property]);
                        const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.2;
                        if (!surface.transitionDuration.split(',').every(value => parseFloat(value) === duration)) return false;
                        if (!sameTransition(getComputedStyle(button), getComputedStyle(quantity))
                            || !sameTransition(surface, quantitySurface)) {
                            return false;
                        }
                        return a.width === b.width && a.height === b.height && a.y === b.y
                            && ['top', 'right', 'bottom', 'left', 'borderRadius'].every(
                                property => surface[property] === quantitySurface[property]);
                    })'''), 'Quantity and trash controls must match in size, alignment, and fade timing'
                    assert await buttons.locator('use').evaluate_all(
                        "icons => icons.every(icon => icon.getAttribute('href') === '#delete')"
                    ), 'Track selection controls must keep the trashcan icon'
                    assert await page.locator('.track-edit').evaluate_all('''buttons => buttons.every(button => {
                        const selecting = button.closest('.track-content').classList.contains('is-selecting');
                        const reference = document.createElement('span');
                        reference.style.background = 'var(--icon-surface)';
                        button.append(reference);
                        const matches = button.disabled === selecting
                            && (!selecting || [button, ...button.querySelectorAll('*')].every(
                                element => getComputedStyle(element).cursor === 'default'))
                            && getComputedStyle(button, '::before').backgroundColor === getComputedStyle(reference).backgroundColor;
                        reference.remove();
                        if (selecting) button.click();
                        return matches;
                    })'''), 'Quantities must stay neutral and editing must be disabled during multiselect'
                    await expect(page.locator('#track-edit-dialog')).not_to_be_visible()

                await check_quantity_highlights(0)
                session = await page.context.new_cdp_session(page)
                count = page.locator('.track-content').locator('.track-selection-count')

                async def hold():
                    await buttons.first.scroll_into_view_if_needed()
                    bounds = await buttons.first.bounding_box()
                    layout = await page.evaluate('''() => {
                        const content = document.querySelector('.track-content');
                        return {
                            height: content.scrollHeight, scrollTop: content.scrollTop,
                            summaryTop: content.querySelector('.track-macro-card').getBoundingClientRect().top,
                            barHeight: content.querySelector('.track-header').offsetHeight,
                            dateTop: content.querySelector('.track-date-row').getBoundingClientRect().top,
                        };
                    }''')
                    x = bounds['x'] + bounds['width'] / 2
                    y = bounds['y'] + bounds['height'] / 2
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {
                            'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                    else:
                        await page.mouse.move(x, y)
                        await page.mouse.down()
                    await expect(count).to_have_text('1 Selected')
                    await check_quantity_highlights(1)
                    await expect(page.locator('.bottom-nav')).not_to_be_visible()
                    assert await page.locator('.bottom-nav').evaluate('el => el.inert')
                    assert await page.evaluate('''before => {
                        const content = document.querySelector('.track-content');
                        return content.scrollHeight === before.height
                            && Math.abs(content.scrollTop - before.scrollTop) < 1
                            && Math.abs(content.querySelector('.track-macro-card').getBoundingClientRect().top - before.summaryTop) < 1
                            && getComputedStyle(content.querySelector('.track-report')).transform === 'none';
                    }''', layout), 'Selection must preserve report size and position'
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    else:
                        await page.mouse.up()
                    await expect(count).to_have_text('1 Selected')
                    await expect(buttons).to_have_count(initial_count)
                    await page.evaluate('''() => Promise.all(document.getAnimations().map(
                        animation => animation.finished.catch(() => {})))''')
                    bar = await page.locator('.track-content').locator('.track-selection-bar').bounding_box()
                    assert abs(bar['y']) < 1 and abs(bar['height'] - layout['barHeight']) < 1, bar
                    controls = await page.locator('.track-content').locator('.track-selection-done').bounding_box()
                    assert abs(controls['y'] + controls['height'] / 2 - bar['height'] / 2) < 1
                    assert await page.evaluate('''() => {
                        const pairs = [
                            ['.menu-selection-bar', '.track-selection-bar', ['padding', 'gap']],
                            ['.menu-selection-count', '.track-selection-count', ['fontSize', 'fontWeight', 'lineHeight']],
                            ['.menu-selection-done', '.track-selection-done', ['width', 'height', 'borderRadius']],
                            ['.menu-selection-done .icon', '.track-selection-done .icon', ['width', 'height']],
                        ];
                        return pairs.every(([menu, track, properties]) => {
                            const a = getComputedStyle(document.querySelector(menu));
                            const b = getComputedStyle(document.querySelector(track));
                            return properties.every(property => a[property] === b[property]);
                        });
                    }''')
                    await expect(page.locator('.track-content').locator('.track-date-picker')).to_be_visible()
                    await expect(page.locator('.track-content').locator('.track-previous')).to_be_visible()
                    await expect(page.locator('.track-content').locator('.track-next')).to_be_visible()
                    await expect(page.locator('.track-content').locator('.track-period')).not_to_be_visible()
                    assert await page.locator('.track-content').locator('.track-date-row').evaluate(
                        "element => getComputedStyle(element).position === 'static'")
                    date_row = await page.locator('.track-content').locator('.track-date-row').bounding_box()
                    assert abs(date_row['y'] - layout['dateTop']) < 1
                    assert bar['width'] <= width, bar
                    for selector in ('.track-selection-cancel', '.track-selection-done'):
                        bounds = await page.locator('.track-content').locator(selector).bounding_box()
                        assert bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= width, bounds

                await hold()
                if width == 390 and not touch:
                    await page.set_viewport_size({'width': width, 'height': 480})
                    assert await page.evaluate('''() => {
                        const content = document.querySelector('.track-content');
                        const bar = content.querySelector('.track-selection-bar');
                        const date = content.querySelector('.track-date-row');
                        content.scrollTop = 0;
                        const y = bar.getBoundingClientRect().height / 2;
                        const dateBounds = date.getBoundingClientRect();
                        content.scrollTop = dateBounds.top + dateBounds.height / 2 - y;
                        const scrolled = date.getBoundingClientRect();
                        const topmost = document.elementFromPoint(innerWidth / 2, y);
                        return scrolled.top < y && scrolled.bottom > y
                            && Boolean(topmost?.closest('.track-selection'));
                    }'''), 'The report date must scroll underneath the selection bar'
                    await page.set_viewport_size({'width': width, 'height': 844})
                await buttons.nth(1).click()
                await expect(count).to_have_text('2 Selected')
                await check_quantity_highlights(2)
                await page.locator('.track-content').locator('.track-selection-cancel').click()
                await check_quantity_highlights(0)
                await expect(page.locator('.track-content').locator('.track-selection-bar')).not_to_be_visible()
                await expect(page.locator('.track-content').locator('.track-date-picker')).to_be_visible()
                await expect(page.locator('.track-content').locator('.track-header')).to_be_visible()
                assert await page.locator('.track-content').locator('.track-date-row').evaluate(
                    "element => getComputedStyle(element).position === 'sticky'")
                await expect(buttons).to_have_count(initial_count)
                if width == 390:
                    await page.set_viewport_size({'width': width, 'height': 480})
                    await buttons.first.scroll_into_view_if_needed()
                    await page.evaluate('''() => {
                        const content = document.querySelector('.track-content');
                        content.scrollTop = Math.max(content.scrollTop,
                            content.querySelector('.track-header').offsetHeight + 8);
                    }''')
                    await expect(page.locator('.track-content .track-date-row')).to_have_class('track-date-row is-stuck')
                    date_bounds = await page.locator('.track-content .track-date-row').bounding_box()
                    assert abs(date_bounds['y']) < 1, date_bounds
                    pinned_layout = await page.locator('.track-content').evaluate('''content => ({
                        scrollTop: content.scrollTop, height: content.scrollHeight,
                        summaryTop: content.querySelector('.track-macro-card').getBoundingClientRect().top,
                    })''')
                    bounds = await buttons.first.bounding_box()
                    x, y = bounds['x'] + bounds['width'] / 2, bounds['y'] + bounds['height'] / 2
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {
                            'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
                    else:
                        await page.mouse.move(x, y)
                        await page.mouse.down()
                    await expect(count).to_have_text('1 Selected')
                    await expect(page.locator('.track-content')).to_have_class('track-content is-selecting is-selecting-date')
                    assert await page.locator('.track-content').evaluate('''(content, before) => {
                        const date = content.querySelector('.track-date-row');
                        return getComputedStyle(date).position === 'sticky'
                            && content.querySelector('.track-selection').parentElement === date
                            && content.scrollHeight === before.height
                            && content.scrollTop === before.scrollTop
                            && Math.abs(content.querySelector('.track-macro-card').getBoundingClientRect().top - before.summaryTop) < 1
                            && getComputedStyle(content.querySelector('.track-report')).transform === 'none';
                    }''', pinned_layout), 'Pinned selection must only fade, with no scroll or layout movement'
                    await expect(page.locator('.track-content .track-date-picker')).not_to_be_visible()
                    if touch:
                        await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    else:
                        await page.mouse.up()
                    await expect(count).to_have_text('1 Selected')
                    bar = await page.locator('.track-content .track-selection-bar').bounding_box()
                    assert abs(bar['y']) < 1 and abs(bar['height'] - date_bounds['height']) < 1, bar
                    assert await page.evaluate('''() => Boolean(document.elementFromPoint(
                        innerWidth / 2, 30)?.closest('.track-selection'))''')
                    await page.locator('.track-content').evaluate('element => { element.scrollTop = 0; }')
                    await expect(page.locator('.track-content')).to_have_class('track-content is-selecting')
                    await expect(page.locator('.track-content .track-date-picker')).to_be_visible()
                    await expect(count).to_have_text('1 Selected')
                    await page.evaluate('''() => Promise.all(document.getAnimations().map(
                        animation => animation.finished.catch(() => {})))''')
                    assert await page.locator('.track-content').evaluate('''content => {
                        const header = content.querySelector('.track-header');
                        const selection = content.querySelector('.track-selection');
                        const bar = selection.querySelector('.track-selection-bar');
                        const date = content.querySelector('.track-date-row');
                        return selection.parentElement === header
                            && Math.abs(bar.getBoundingClientRect().height - header.offsetHeight) < 1
                            && date.getBoundingClientRect().top >= header.offsetHeight
                            && getComputedStyle(bar).animationName === 'none';
                    }'''), 'Returning to the top must restore the date row and use the taller header without replaying the fade'
                    await page.locator('.track-content').evaluate(
                        '(element, scrollTop) => { element.scrollTop = scrollTop; }', pinned_layout['scrollTop'])
                    await expect(page.locator('.track-content')).to_have_class('track-content is-selecting is-selecting-date')
                    await expect(page.locator('.track-content .track-date-picker')).not_to_be_visible()
                    await expect(count).to_have_text('1 Selected')
                    if '--motion' in sys.argv:
                        assert await page.locator('.track-content .track-selection-cancel').evaluate('''button => {
                            const content = button.closest('.track-content');
                            const row = content.querySelector('.track-date-row');
                            const before = row.getBoundingClientRect();
                            button.click();
                            const selection = content.querySelector('.track-selection');
                            const after = row.getBoundingClientRect();
                            return selection.classList.contains('is-closing') && !selection.hidden
                                && selection.inert && selection.parentElement === row
                                && selection.querySelector('.track-selection-count').textContent === '1 Selected'
                                && Math.abs(before.top - after.top) < 1
                                && Math.abs(before.height - after.height) < 1
                                && selection.getAnimations({subtree: true}).some(animation =>
                                    animation.effect.getKeyframes().at(-1).opacity === '0');
                        }'''), 'Closing must fade the existing selection in place without clearing its count or moving the date row'
                    else:
                        await page.locator('.track-content .track-selection-cancel').click()
                    await expect(page.locator('.track-content .track-selection-bar')).not_to_be_visible()
                    await expect(page.locator('.track-content .track-date-picker')).to_be_visible()
                    await expect(buttons).to_have_count(initial_count)
                    await page.set_viewport_size({'width': width, 'height': 844})
                    await page.locator('.track-content').evaluate('element => { element.scrollTop = 0; }')
                await hold()
                await buttons.first.click()
                await expect(count).to_have_text('0 Selected')
                await check_quantity_highlights(0)
                await expect(page.locator('.track-content').locator('.track-selection-done')).to_be_disabled()
                await page.keyboard.press('Escape')
                await expect(page.locator('.track-content').locator('.track-selection-bar')).not_to_be_visible()
                await hold()
                await buttons.nth(1).click()
                await page.locator('.track-content').locator('.track-selection-done').click()
                await expect(buttons).to_have_count(initial_count - 2)
                await expect(page.locator('.track-content').locator('.track-selection-bar')).not_to_be_visible()
                await buttons.first.click()
                await expect(buttons).to_have_count(initial_count - 3)
                await page.reload()
                await expect(buttons).to_have_count(initial_count - 3)
                assert not errors, errors
                print(f'PASS {width}px {"touch" if touch else "mouse"}: hold, cancel, deselect, Escape, confirm, tap, persistence')
                await session.detach()
                await page.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
