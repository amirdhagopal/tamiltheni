import { test, expect } from '@playwright/test';

test.describe('Word List Manifest Segregation (?list=)', () => {
    test('Default (master) shows only published words and neutral branding', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('#homeSubtitle')).toContainText('Tamil Theni Practice');
        await expect(page.locator('#activeListBanner')).toBeHidden();
        await expect(page.locator('a[href="html/theni1.html"]')).toBeVisible();

        // Theni 1 master has only 2027 முதன்மை (800 words)
        await page.goto('/html/theni1.html');
        await expect(page.locator('#counter')).toHaveText('1 / 800');
        await expect(page.locator('.header-title')).toHaveText('தமிழ்த் தேனி 2027 - Theni 1');
        await expect(page.locator('#activeListRow')).toHaveCount(0);

        // Theni 5 master has only 2027 முதன்மை (250 words -> 50 pages)
        await page.goto('/html/theni5.html');
        await expect(page.locator('#counter')).toHaveText('1 / 50');
        await expect(page.locator('.word-text-ta').first()).toHaveText('நாய்');
    });

    test('?list=peoria loads Peoria branding, propagates links, and includes tie-breaker lists', async ({ page }) => {
        await page.goto('/?list=peoria');
        await expect(page.locator('#homeSubtitle')).toContainText('Peoria Tamil School');
        await expect(page.locator('#activeListBanner')).toBeVisible();
        await expect(page.locator('#activeListBanner')).toContainText('Peoria Tamil School');

        // Clicking Theni 1 preserves ?list=peoria
        const theni1Link = page.locator('a[href="html/theni1.html?list=peoria"]');
        await expect(theni1Link).toBeVisible();
        await theni1Link.click();

        await expect(page).toHaveURL(/\/html\/theni1\.html\?list=peoria/);
        await expect(page.locator('#counter')).toHaveText('1 / 3200');
        await expect(page.locator('.header-title')).toContainText('பியோரியா தமிழ்ப் பள்ளி');
        await expect(page.locator('#activeListRow')).toBeVisible();

        // Switching back to Official returns to master (800 words)
        await page.locator('.manifest-reset-link').click();
        await expect(page.locator('#counter')).toHaveText('1 / 800');
        await expect(page.locator('#activeListRow')).toHaveCount(0);
    });

    test('Unknown ?list= falls back gracefully to master', async ({ page }) => {
        await page.goto('/html/theni1.html?list=unknown_school_999');
        await expect(page.locator('#counter')).toHaveText('1 / 800');
        await expect(page.locator('#activeListRow')).toHaveCount(0);
    });
});
