// Group "rbac": route protection and role-based navigation. Each check starts from a fresh browser.
import { setup, assert, eq, wait, text } from './helpers.mjs';
const { test, finish, fresh, open } = await setup('rbac');

await test('Route guard: a customer typing /admin is redirected home and never sees the admin screen', async () => {
  const page = await fresh({ role: 'customer' }); await open(page, '/admin');
  eq(new URL(page.url()).pathname, '/', 'redirected to home'); assert(!(await page.$('#users-title')), 'no admin content rendered');
});
await test('Route guard: a customer typing /organizer is redirected home', async () => {
  const page = await fresh({ role: 'customer' }); await open(page, '/organizer');
  eq(new URL(page.url()).pathname, '/', 'redirected'); assert(!(await page.$('#new-title')), 'no organizer content');
});
await test('Route guard: an organizer can open /organizer but not /admin', async () => {
  const page = await fresh({ role: 'organizer' }); await open(page, '/organizer');
  eq(new URL(page.url()).pathname, '/organizer', 'organizer stays on the dashboard'); assert(await page.$('#new-title'), 'dashboard rendered');
  await open(page, '/admin'); eq(new URL(page.url()).pathname, '/', 'admin still blocked');
});
await test('Route guard: an admin can open /admin; the admin user list renders', async () => {
  const page = await fresh({ role: 'admin' }); await open(page, '/admin');
  eq(new URL(page.url()).pathname, '/admin', 'stays on admin'); assert(await page.$('#users-title'), 'user management rendered');
});
await test('Navigation: the Organizer and Admin links appear only for their roles', async () => {
  const page = await fresh({ role: 'customer' }); await open(page, '/');
  eq(await count(page, '.main-nav a[href="/organizer"]'), 0, 'no organizer link for a customer');
  await page.select('#role-select', 'organizer'); await wait(300);
  eq(await count(page, '.main-nav a[href="/organizer"]'), 1, 'organizer link for an organizer');
  eq(await count(page, '.main-nav a[href="/admin"]'), 0, 'no admin link for an organizer');
});
await test('Role switch: changing the header role takes effect on the current page and is remembered', async () => {
  const page = await fresh({ role: 'customer' }); await open(page, '/admin'); eq(new URL(page.url()).pathname, '/', 'blocked first');
  await page.select('#role-select', 'admin'); await wait(400);
  eq(new URL(page.url()).pathname, '/admin', 'admin page reached after switching'); await open(page, '/admin'); eq(await page.$eval('#role-select', (s) => s.value), 'admin', 'remembered');
});
await finish();
function count(page, sel) { return page.$$eval(sel, (l) => l.length); }
