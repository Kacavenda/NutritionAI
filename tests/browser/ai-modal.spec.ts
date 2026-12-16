import { test, expect } from '@playwright/test';
test('AI overlay preserves manual form and scroll, has no orb, and explains missing connection', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/nutrition'); await page.getByRole('button', { name: 'Otvori moj dnevnik', exact: true }).click();
  await page.getByRole('button', { name: 'Ručni unos', exact: true }).click();
  const name = page.getByRole('textbox', { name: 'Naziv', exact: true }); await name.fill('Nesačuvan obrok');
  const scroll = page.getByTestId('screen-scroll').filter({ visible: true }); await scroll.evaluate((element) => { element.scrollTop = 120; });
  const position = await scroll.evaluate((element) => element.scrollTop);
  await page.getByTestId('ai-orb').filter({ visible: true }).click();
  await expect(page.getByText('Tvoj AI asistent', { exact: true })).toBeVisible();
  await expect(page.getByTestId('ai-orb').filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText(/Poveži svog asistenta|Prijavi se za razgovor/)).toBeVisible();
  await page.getByRole('textbox', { name: 'Poruka AI asistentu' }).fill('Popio sam 500 ml vode.');
  await page.screenshot({ path: 'docs/screenshots/ai-unconfigured.png' });
  await page.getByRole('button', { name: 'Zatvori AI razgovor' }).click();
  await expect(name).toHaveValue('Nesačuvan obrok'); expect(await scroll.evaluate((element) => element.scrollTop)).toBe(position);
});
