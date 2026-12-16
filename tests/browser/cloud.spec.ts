import { test, expect } from '@playwright/test';

test('live project readiness from the signed-out app sends no journal data', async ({ page }) => {
  test.skip(process.env.NUTRITIONAI_CHECK_LIVE !== '1', 'Opt-in read-only project check');
  const external: string[] = [];
  await page.route('https://**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return route.continue();
    external.push(url.pathname);
    if (!url.hostname.endsWith('.supabase.co') || url.pathname !== '/rest/v1/rpc/nutritionai_status' ||
        request.postData() !== '{}') return route.abort();
    return route.continue();
  });
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Proveri vezu sa bazom' }).click();
  await expect(page.getByText('Veza sa bazom je potvrđena.')).toBeVisible({ timeout: 16000 });
  await expect(page.getByRole('button', { name: 'Sačuvaj ciljeve u bazi' })).toHaveCount(0);
  expect(external).toEqual(['/rest/v1/rpc/nutritionai_status']);
});
