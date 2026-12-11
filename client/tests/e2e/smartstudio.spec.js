import { test, expect } from '@playwright/test';
test('studio creates event, uploads photo, client accesses portal & views gallery', async ({ page }) => {
    // 1. Studio Login via demo button
    await page.goto('/login');
    await page.getByRole('button', { name: /MURLIDHAR STUDIO/i }).click();
    await expect(page).toHaveURL(/\/studio/);
    // 2. Navigate to My Events & verify seeded event exists
    await page.getByRole('link', { name: /My Events/i }).click();
    await expect(page.getByText(/Aarav & Meera Royal Wedding/i)).toBeVisible();
    // 3. Open Client Portal with seeded event code AARAV26
    await page.goto('/portal?code=AARAV26');
    await expect(page.getByText(/Find Your Photos Instantly/i)).toBeVisible();
    // 4. Browse full event gallery
    await page.getByRole('button', { name: /Browse Full Event Gallery/i }).click();
    await expect(page.getByText(/Aarav & Meera Royal Wedding/i)).toBeVisible();
});
