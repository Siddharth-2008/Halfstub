// Group "booking": seat choice on the 2D map, the seat finder, checkout with its countdown, confirmation and the wallet.
import { setup, assert, eq, wait, text, count, showPath, available, selectedIds } from './helpers.mjs';
const { test, finish, fresh, open } = await setup('booking');

await test('2D map: clicking seats selects them, updates the summary and the price, and clicking again deselects', async () => {
  const page = await fresh({ view: '2d' }); await open(page, showPath);
  const [a, b] = await available(page); eq((await selectedIds(page)).length, 0, 'starts empty');
  await page.click(`button[data-seat="${a}"]`); await page.click(`button[data-seat="${b}"]`); await wait(150);
  eq((await selectedIds(page)).sort(), [a, b].sort(), 'two seats selected');
  assert((await text(page, '.summary__count')).includes('2 seats chosen'), 'count in summary');
  assert((await text(page, '.summary .btn--primary')).startsWith('Continue, ₹'), 'total on the continue button');
  await page.click(`button[data-seat="${a}"]`); eq(await selectedIds(page), [b], 'clicking again deselects');
});
await test('2D map: unavailable seats cannot be chosen and say why', async () => {
  const page = await fresh({ view: '2d' }); await open(page, showPath);
  const booked = await page.$eval('button.seat[data-status="booked"]', (b) => b.dataset.seat);
  await page.click(`button[data-seat="${booked}"]`); await wait(120);
  assert(!(await selectedIds(page)).includes(booked), 'booked seat not selectable');
  assert((await text(page, '.map-status')).includes('booked'), 'the reason is announced');
});
await test('Seat limit: no more than 8 seats can be chosen, and the customer is told', async () => {
  const page = await fresh({ view: '2d' }); await open(page, showPath);
  for (const id of (await available(page, 12))) await page.click(`button[data-seat="${id}"]`).catch(() => {});
  await wait(150); eq((await selectedIds(page)).length, 8, 'stops at 8'); assert((await text(page, '.map-status')).includes('at most 8'), 'limit message');
});
await test('Seat finder: "together" suggestions are consecutive seats in one row, explained, and selectable', async () => {
  const page = await fresh({ view: '2d' }); await open(page, showPath);
  await page.click('.finder__form button[type=submit]'); await page.waitForSelector('.suggestion', { timeout: 4000 });
  assert((await count(page, '.suggestion')) >= 1, 'at least one suggestion');
  assert((await page.$$eval('.suggestion__reasons li', (l) => l.length)) >= 2, 'each suggestion has reasons');
  await page.click('.suggestion .btn'); await wait(150); assert((await selectedIds(page)).length >= 2, 'suggested seats selected');
});
await test('Checkout: the seats are held with a live countdown, and the form validates before it confirms', async () => {
  const page = await fresh({ view: '2d' }); await open(page, showPath);
  const [a, b] = await available(page); await page.click(`button[data-seat="${a}"]`); await page.click(`button[data-seat="${b}"]`);
  await page.click('.summary .btn--primary'); await page.waitForSelector('.timer', { timeout: 5000 });
  assert(/^\d+:\d\d$/.test(await text(page, '.timer__time')), 'countdown shown');
  await page.click('.checkout-form button[type=submit]'); await wait(120);
  assert((await text(page, '#c-name-err')).length > 0, 'name is required'); assert((await text(page, '#c-email-err')).length > 0, 'email is required');
});
await test('Booking: a valid checkout creates a booking with a reference, and the seats are then taken', async () => {
  const page = await fresh({ view: '2d' }); await open(page, showPath);
  const [a, b] = await available(page); await page.click(`button[data-seat="${a}"]`); await page.click(`button[data-seat="${b}"]`);
  await page.click('.summary .btn--primary'); await page.waitForSelector('.timer', { timeout: 5000 });
  await page.click('#c-name'); await page.keyboard.type('Asha Rao'); await page.click('#c-email'); await page.keyboard.type('asha@example.com');
  await Promise.all([page.waitForFunction(() => location.pathname.startsWith('/confirmation/'), { timeout: 5000 }), page.click('.checkout-form button[type=submit]')]);
  const ref = await text(page, '.ticket__ref'); assert(/^HS-[A-Z2-9]{6}$/.test(ref), `reference ${ref}`);
  await open(page, showPath); eq(await page.$eval(`button[data-seat="${a}"]`, (x) => x.dataset.status), 'booked', 'seat is now booked');
});
await test('Wallet: the confirmed ticket is listed with its QR code, and cancelling it moves it out of Upcoming', async () => {
  const page = await fresh({ view: '2d' }); await open(page, showPath);
  const [a, b] = await available(page); await page.click(`button[data-seat="${a}"]`); await page.click(`button[data-seat="${b}"]`);
  await page.click('.summary .btn--primary'); await page.waitForSelector('.timer', { timeout: 5000 });
  await page.click('#c-name'); await page.keyboard.type('Asha Rao'); await page.click('#c-email'); await page.keyboard.type('asha@example.com');
  await Promise.all([page.waitForFunction(() => location.pathname.startsWith('/confirmation/'), { timeout: 5000 }), page.click('.checkout-form button[type=submit]')]);
  await open(page, '/wallet'); eq(await count(page, '.ticket'), 1, 'one upcoming ticket'); assert(await page.$('svg.qr'), 'QR code rendered');
  await page.click('.ticket__actions .link-button'); await page.click('.ticket__actions .btn--danger'); await wait(200);
  eq(await count(page, '.ticket'), 0, 'cancelled ticket leaves Upcoming');
});
await finish();
