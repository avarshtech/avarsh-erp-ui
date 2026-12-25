/**
 * An administrator whose session has expired comes back to the app: the login page, and no "Access denied".
 *
 * What this tests:
 *   - with the refresh cookie gone and the user still remembered by the browser, a reload ends at the login page
 *   - nothing is asked of the API without a session, so no permission error is shown over the login form
 */
import { test, expect } from '../../fixtures.js';

test('an expired session leads to the login page, without a permission error', async ({ authedPage: page }) => {
  await page.goto('/');
  await expect(page.locator('#main-content')).toBeVisible();

  const refused = [];
  page.on('response', (r) => { if (r.status() === 403) refused.push(new URL(r.url()).pathname); });
  await page.context().clearCookies();
  await page.reload();

  await expect(page.getByPlaceholder('Username')).toBeVisible();
  await expect(page.getByPlaceholder('Username')).toBeEditable();
  await page.waitForLoadState('networkidle');
  expect(refused, 'API calls refused for want of a session').toEqual([]);
  await expect(page.getByText('Access denied')).toHaveCount(0);
});
