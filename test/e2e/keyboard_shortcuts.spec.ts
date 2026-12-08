import { test, expect } from '@playwright/test';

test.describe('Keyboard Shortcuts', () => {
    test('Theni 1: T, 1, 2, A, S, R work and respect Help modal & modifier keys', async ({ page }) => {
        await page.goto('/html/theni1.html');
        await expect(page.locator('#slide-0')).toBeVisible();

        // Close initial open control panel
        await page.keyboard.press('Escape');
        await expect(page.locator('#controlPanel')).not.toHaveClass(/open/);

        // T toggles timer visibility
        const timerPill = page.locator('#timerPill');
        await expect(timerPill).toBeVisible();
        await page.keyboard.press('t');
        await expect(timerPill).toBeHidden();
        await page.keyboard.press('T');
        await expect(timerPill).toBeVisible();

        // 1 / 2 / A filter difficulty (D1 / D2 / All)
        await page.keyboard.press('1');
        await expect(page.locator('#slide-0 .difficulty-badge')).toHaveText('D1');

        await page.keyboard.press('2');
        await expect(page.locator('#slide-0 .difficulty-badge')).toHaveText('D2');

        await page.keyboard.press('a');
        await expect(page.locator('.pill-button.active', { hasText: 'All' })).toHaveCount(1);

        // S toggles shuffle on
        const shuffleBtn = page.locator('.action-button', { hasText: 'Shuffle' });
        await expect(shuffleBtn).not.toHaveClass(/active/);
        await page.keyboard.press('s');
        await expect(shuffleBtn).toHaveClass(/active/);

        // Advance one slide then press R to reset selection and index
        await page.keyboard.press('ArrowRight'); // reveal
        await expect(page.locator('#slide-0')).toHaveClass(/revealed/);
        await page.keyboard.press('ArrowRight'); // next slide
        await expect(page.locator('#slide-1')).toBeVisible();

        await page.keyboard.press('r');
        await expect(shuffleBtn).not.toHaveClass(/active/);
        await expect(page.locator('#slide-0')).toBeVisible();

        // Help modal suppresses module shortcuts
        await page.keyboard.press('?');
        await expect(page.locator('#keyboardHelpModal')).toHaveClass(/show/);
        await page.keyboard.press('t');
        await expect(timerPill).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('#keyboardHelpModal')).not.toHaveClass(/show/);

        // Modifier keys (Ctrl/Meta) must not trigger single-key shortcuts
        await page.evaluate(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', ctrlKey: true, bubbles: true }));
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true, bubbles: true }));
        });
        await expect(timerPill).toBeVisible();
        await expect(page.locator('#controlPanel')).not.toHaveClass(/open/);
    });

    test('Theni 2: G triggers sentence generation', async ({ page }) => {
        await page.goto('/html/theni2.html');
        await expect(page.locator('#card1En')).not.toBeEmpty();

        await page.keyboard.press('Escape');
        await expect(page.locator('#controlPanel')).not.toHaveClass(/open/);

        await page.keyboard.press('g');
        const aiBox = page.locator('.ai-result-box');
        await expect(aiBox).toHaveClass(/show/);
        await expect(aiBox).toContainText('API key not set');
    });

    test('Theni 5: S, R, T, K shortcuts work', async ({ page }) => {
        await page.goto('/html/theni5.html');
        await expect(page.locator('.word-item')).toHaveCount(5);

        await page.keyboard.press('Escape');
        await expect(page.locator('#controlPanel')).not.toHaveClass(/open/);

        // T toggles timer
        const timerPill = page.locator('#timerPill');
        await expect(timerPill).toBeVisible();
        await page.keyboard.press('t');
        await expect(timerPill).toBeHidden();
        await page.keyboard.press('t');
        await expect(timerPill).toBeVisible();

        // K toggles year color checkbox
        const colorCheckbox = page.locator('label', { hasText: 'Color' }).locator('input[type="checkbox"]');
        await expect(colorCheckbox).toBeChecked();
        await page.keyboard.press('k');
        await expect(colorCheckbox).not.toBeChecked();
        await page.keyboard.press('k');
        await expect(colorCheckbox).toBeChecked();

        // S toggles shuffle, R resets shuffle and page
        const shuffleBtn = page.locator('.action-button', { hasText: 'Shuffle' });
        await expect(shuffleBtn).not.toHaveClass(/active/);
        await page.keyboard.press('s');
        await expect(shuffleBtn).toHaveClass(/active/);

        await page.keyboard.press('ArrowRight');
        await expect(page.locator('#counter')).toContainText('2 /');

        await page.keyboard.press('r');
        await expect(shuffleBtn).not.toHaveClass(/active/);
        await expect(page.locator('#counter')).toContainText('1 /');
    });
});
