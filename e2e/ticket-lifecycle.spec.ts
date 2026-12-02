import { expect, test, type Page } from '@playwright/test';
import { loginAs } from './helpers/auth.ts';

async function setWaSelectValue(page: Page, selector: string, value: string): Promise<void> {
  await page.locator(selector).evaluate((el, next) => {
    const select = el as HTMLSelectElement;
    select.value = next;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function createTicket(page: Page, subject: string): Promise<number> {
  await page.getByRole('button', { name: 'Nytt ärende' }).click();
  await expect(page.getByRole('heading', { name: 'Nytt ärende' })).toBeVisible();

  await page.getByRole('button', { name: 'Ny kund' }).click();
  await page.locator('tk-customer-picker').getByLabel('Namn').fill('E2E Exempelsson');
  await page.locator('tk-customer-picker').getByLabel('E-post').fill('e2e@example.com');
  await page.getByRole('button', { name: 'Använd ny kund' }).click();

  await page.getByLabel('Ämne').fill(subject);
  await page.getByLabel('Beskrivning').fill('Playwright-flöde skapa → svara → lös → stäng.');
  await page.getByRole('combobox', { name: 'Grupp' }).click();
  await page.getByRole('option', { name: 'Support' }).click();
  await page.getByRole('button', { name: 'Skapa ärende' }).click();

  await expect(page).toHaveURL(/\/tickets\/\d+/);
  const match = page.url().match(/\/tickets\/(\d+)/);
  if (!match) throw new Error(`expected ticket URL, got ${page.url()}`);
  return Number(match[1]);
}

async function setStatus(page: Page, status: 'resolved' | 'closed'): Promise<void> {
  await setWaSelectValue(page, 'tk-ticket-sidebar wa-select[name="status"]', status);
  const label = status === 'resolved' ? 'Löst' : 'Stängd';
  await expect(page.locator('tk-ticket-view tk-status-badge').getByText(label)).toBeVisible();
}

/** In-memory OIDC session dies on full reload — stay inside the SPA. */
async function spaGoto(page: Page, path: string): Promise<void> {
  await page.evaluate((next) => {
    history.pushState(null, '', next);
    window.dispatchEvent(new Event('tk-navigate'));
  }, path);
}

test.describe('F3-06 handläggarflöde', () => {
  test('F3-06: skapa → svara → lös → stäng; agent2 ser ändringen live', async ({ browser }) => {
    const subject = `E2E faktura ${Date.now()}`;
    const reply = `Publikt svar ${Date.now()}`;

    const agent1 = await browser.newContext();
    const agent2 = await browser.newContext();
    const page1 = await agent1.newPage();
    const page2 = await agent2.newPage();

    try {
      await loginAs(page1, 'agent1');
      const number = await createTicket(page1, subject);
      await expect(page1.getByRole('heading', { name: subject })).toBeVisible();

      await loginAs(page2, 'agent2');
      await spaGoto(page2, `/tickets/${number}`);
      await expect(page2.getByRole('heading', { name: subject })).toBeVisible();

      const composer = page1.locator('tk-composer');
      await composer.locator('wa-textarea').locator('textarea').fill(reply);
      await composer.getByRole('button', { name: 'Skicka' }).click();
      await expect(page1.locator('tk-message').getByText(reply)).toBeVisible();

      // Live via SSE: agent2 must see the new message without navigating away.
      await expect(page2.locator('tk-message').getByText(reply)).toBeVisible();

      await page1.keyboard.press('a');
      await setStatus(page1, 'resolved');
      await expect(page2.locator('tk-ticket-view tk-status-badge').getByText('Löst')).toBeVisible();

      await setStatus(page1, 'closed');
      await expect(page2.locator('tk-ticket-view tk-status-badge').getByText('Stängd')).toBeVisible();
    } finally {
      await agent1.close();
      await agent2.close();
    }
  });
});
