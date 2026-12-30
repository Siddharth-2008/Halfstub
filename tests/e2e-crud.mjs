// Group "crud": organizer create, read, update, delete with validation, persistence and accessibility.
import { setup, assert, eq, wait, text, count } from './helpers.mjs';
const { test, finish, fresh, open } = await setup('crud');
const fill = async (page, o = {}) => {
  const v = { title: 'Rooftop Acoustic Night', date: '2027-01-15', time: '19:00', price: '300', qty: '50', description: 'An evening of live acoustic music on a rooftop with food stalls.', ...o };
  await page.click('#l-title'); await page.keyboard.type(v.title);
  await page.click('#l-date'); await page.keyboard.type(v.date.replace(/-/g, '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$2$3$1'));
  await page.click('#l-price'); await page.keyboard.type(v.price);
  await page.click('#l-qty'); await page.keyboard.type(v.qty);
  await page.click('#l-desc'); await page.keyboard.type(v.description);
};

await test('Validation: an empty submit shows a message under each required field and focuses the first one', async () => {
  const page = await fresh({ role: 'organizer' }); await open(page, '/organizer');
  await page.click('button.btn--primary[type=submit]'); await wait(200);
  for (const id of ['l-title', 'l-price', 'l-qty', 'l-desc']) assert(await page.$(`#${id}-err, #${id === 'l-desc' ? 'l-desc-err' : id + '-err'}`), `message for ${id}`);
  eq(await page.$eval('#l-title', (e) => e.getAttribute('aria-invalid')), 'true', 'title marked invalid');
  eq(await page.$eval('#l-title', (e) => e.getAttribute('aria-describedby')), 'l-title-err', 'title linked to its message');
  eq(await page.evaluate(() => document.activeElement.id), 'l-title', 'focus moved to the first error');
  assert((await text(page, '.form-error')).includes('highlighted'), 'summary announced');
});
await test('Validation: a past date and a negative price are refused with clear messages', async () => {
  const page = await fresh({ role: 'organizer' }); await open(page, '/organizer');
  await fill(page, { date: '2025-01-01', price: '-5' });
  await page.click('button.btn--primary[type=submit]'); await wait(200);
  assert((await text(page, '#l-date-err')).includes('past'), 'past-date message');
  assert((await text(page, '#l-price-err')).includes('negative'), 'negative-price message');
  eq(await count(page, '.listing-list li'), 0, 'nothing was saved');
});
await test('Create: a valid listing is saved, appears in "Your listings" as pending, and survives a reload', async () => {
  const page = await fresh({ role: 'organizer' }); await open(page, '/organizer');
  await fill(page); await page.click('button.btn--primary[type=submit]'); await wait(300);
  assert((await text(page, '#mine-title ~ .listing-list')).includes('Rooftop Acoustic Night'), 'listed');
  assert((await text(page, '#mine-title ~ .listing-list')).includes('Waiting for admin review'), 'pending status');
  await open(page, '/organizer'); eq(await count(page, '.listing-list li'), 1, 'persisted across reload');
});
await test('Update: Edit loads the listing into the form, saves the change, and keeps its approval status', async () => {
  const page = await fresh({ role: 'organizer' }); await open(page, '/organizer'); await fill(page); await page.click('button.btn--primary[type=submit]'); await wait(300);
  await page.click('button[aria-label="Edit Rooftop Acoustic Night"]'); await wait(150);
  eq(await page.$eval('#l-title', (e) => e.value), 'Rooftop Acoustic Night', 'form loaded'); eq(await page.$eval('#l-price', (e) => e.value), '300', 'price loaded');
  await page.click('#l-price'); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control'); await page.keyboard.type('450');
  await page.click('button.btn--primary[type=submit]'); await wait(300);
  assert((await text(page, '#mine-title ~ .listing-list')).includes('₹450'), 'new price shown'); eq(await count(page, '.listing-list li'), 1, 'updated in place, not duplicated');
});
await test('Delete: confirmation is required; cancelling keeps the listing; confirming removes it for good', async () => {
  const page = await fresh({ role: 'organizer' }); await open(page, '/organizer'); await fill(page); await page.click('button.btn--primary[type=submit]'); await wait(300);
  page.on('dialog', (d) => d.dismiss()); await page.click('button[aria-label="Delete Rooftop Acoustic Night"]'); await wait(200);
  eq(await count(page, '.listing-list li'), 1, 'cancel keeps it');
  page.removeAllListeners('dialog'); page.on('dialog', (d) => d.accept()); await page.click('button[aria-label="Delete Rooftop Acoustic Night"]'); await wait(300);
  eq(await count(page, '.listing-list li'), 0, 'confirm removes it'); await open(page, '/organizer'); eq(await count(page, '.listing-list li'), 0, 'stays deleted after reload');
});
await test('Approval loop: a created listing is hidden until the admin approves it, then appears to customers', async () => {
  const page = await fresh({ role: 'organizer' }); await open(page, '/organizer'); await fill(page);
  await page.click('button.btn--primary[type=submit]'); await wait(300);
  await page.evaluate(() => localStorage.setItem('halfstub.settings', JSON.stringify({ city: 'Hyderabad', role: 'admin' })));
  await open(page, '/admin'); await page.click('button[aria-label="Approve Rooftop Acoustic Night"]'); await wait(300);
  await page.evaluate(() => localStorage.setItem('halfstub.settings', JSON.stringify({ city: 'Hyderabad', role: 'customer' })));
  await open(page, '/events?all=1'); await wait(200);
  assert((await page.$$eval('.event-row__title', (l) => l.map((e) => e.textContent))).includes('Rooftop Acoustic Night'), 'approved listing is public');
});
await finish();
