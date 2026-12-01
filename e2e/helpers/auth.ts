import type { Page } from '@playwright/test';

/** Keycloak realm lots: password equals username for demo users. */
export async function loginAs(page: Page, username: string, password = username): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Logga in' }).click();
  await page.locator('#username').waitFor({ state: 'visible' });
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  await page.locator('#kc-login').click();
  await page.getByRole('button', { name: 'Logga ut' }).waitFor({ state: 'visible' });
}
