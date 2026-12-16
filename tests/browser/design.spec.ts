import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark'] as const) {
  test(`${theme}: redesigned screens, weight tooltip and history controls`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.clock.install({ time: new Date('2026-10-14T10:00:00Z') });
    for (const route of [
      '/',
      '/weight',
      '/settings',
      '/nutrition',
      '/hydration',
      '/ai',
      '/ai-modal',
      '/entry',
      '/goals',
      '/ai-settings',
    ]) {
      await page.goto(route);
      await expect(page.getByRole('heading').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const name = route.slice(1) || 'home';
      // The AI profile can contain personal context. Keep it out of screenshots.
      if (route !== '/ai-settings') {
        await page.screenshot({ path: `docs/screenshots/ios-${name}-${theme}.png` });
      }
      if (route === '/nutrition' || route === '/hydration') {
        await page.getByRole('button', { name: 'Istorija unosa' }).click();
        await page.getByRole('button', { name: '30 dana' }).click();
        await expect(page.getByText(/1\/30/)).toBeVisible();
        if (route === '/nutrition') await page.getByRole('button', { name: 'UH', exact: true }).click();
        await expect(page.getByText(/Za trend su potrebna/)).toBeVisible();
      }
      if (route === '/weight') {
        const chart = page.getByRole('button', { name: /Jutarnji trend/ });
        await chart.click({ position: { x: 8, y: 60 } });
        await expect(page.getByText('08.10. · 93,4 kg')).toBeVisible();
        await chart.click({ position: { x: 180, y: 60 } });
        await expect(page.getByText('11.10. · 92,9 kg')).toBeVisible();
      }
      if (route === '/ai-modal') {
        await page.goto('/nutrition');
        await page.getByRole('button', { name: 'Otvori moj dnevnik' }).click();
        await expect(page.getByRole('button', { name: 'Dodaj hranu' })).toBeVisible();
      }
      await page.setViewportSize({ width: 320, height: 640 });
      await expect(page.getByRole('heading').first()).toBeVisible();
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth), { message: route })
        .toBeLessThanOrEqual(320);
      await page.setViewportSize({ width: 440, height: 956 });
    }
    expect(errors).toEqual([]);
  });
}
