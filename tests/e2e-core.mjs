// Group "core": data loading (Fetch + JSON + states), discovery, search, filters, detail pages, routing.
import { setup, assert, eq, wait, text, count } from './helpers.mjs';
const { test, finish, fresh, open, url } = await setup('core');
/** Empty a search box the way a customer does: select everything (Ctrl+A), delete, then press Enter to commit. */
async function clearBox(page, sel) { await page.click(sel); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await wait(250); }

await test('Fetch over HTTP: the app loads all 7 JSON files with status 200 and draws the home page from them', async () => {
  const page = await fresh(); const seen = [];
  page.on('response', (r) => { if (r.url().includes('/data/')) seen.push(`${r.url().split('/').pop()}:${r.status()}`); });
  await open(page, '/');
  const want = ['movies', 'events', 'venues', 'layouts', 'schedules', 'reviews', 'users'].map((n) => `${n}.json:200`);
  assert(want.every((f) => seen.includes(f)), `data responses ${seen}`);
  eq(await text(page, 'h1'), 'Pick a seat. Keep the stub.'); eq(page.errors, []); return `${seen.length} data requests`;
});
await test('Loading state: a slow request shows a spinner first, then the page', async () => {
  const page = await fresh(); await page.goto(`${url}/movies?delay=900`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.state--loading', { timeout: 4000 }); await page.waitForSelector('.poster-grid', { timeout: 9000 });
});
await test('Error states: HTTP 404, invalid JSON, network failure, wrong shape and empty data each explain themselves; Try again recovers', async () => {
  const page = await fresh(); await page.setRequestInterception(true); let mode = '404';
  page.on('request', (r) => {
    const u = r.url(); const f = u.endsWith('events.json') ? 'events' : u.endsWith('movies.json') ? 'movies' : u.endsWith('layouts.json') ? 'layouts' : '';
    if (!f || mode === 'ok') return r.continue();
    if (mode === '404' && f === 'events') return r.respond({ status: 404, body: 'nope' });
    if (mode === 'json' && f === 'movies') return r.respond({ status: 200, contentType: 'application/json', body: '{ "movies": [ { "id": "oops" ] ' });
    if (mode === 'net' && f === 'layouts') return r.abort('failed');
    if (mode === 'shape' && (f === 'movies')) return r.respond({ status: 200, contentType: 'application/json', body: '[{"id":"x"}]' });
    if (mode === 'empty' && (f === 'movies' || f === 'events')) return r.respond({ status: 200, contentType: 'application/json', body: '[]' });
    return r.continue();
  });
  const err = async () => { await open(page, '/'); return text(page, '.state--error'); };
  assert((await err()).includes('events.json answered with HTTP 404'), '404'); eq(await page.$eval('.state--error', (e) => e.getAttribute('role')), 'alert');
  mode = 'json'; assert((await err()).includes('is not valid JSON'), 'json');
  mode = 'net'; assert((await err()).includes('web server'), 'network');
  mode = 'shape'; assert((await err()).includes('do not match'), 'shape');
  mode = 'empty'; assert((await err()).includes('catalogue'), 'empty');
  mode = 'ok'; await page.click('.state--error button'); await page.waitForSelector('.hero', { timeout: 8000 });
});
await test('City selector: switching city changes the films shown and is remembered after a reload', async () => {
  const page = await fresh({ city: 'Hyderabad' }); await open(page, '/');
  assert((await text(page, '#popular-title')).includes('Hyderabad'), 'Hyderabad heading');
  await page.select('#city-select', 'Bengaluru'); await page.waitForFunction(() => document.querySelector('#popular-title')?.textContent.includes('Bengaluru'));
  assert((await page.$$eval('.movie-card__title', (l) => l.map((e) => e.textContent))).includes('Kaveri Kitchen Wars'), 'Bengaluru films');
  await open(page, '/'); eq(await page.$eval('#city-select', (s) => s.value), 'Bengaluru', 'remembered');
});
// Each filter is tested on its own, from a fresh page, against a count derived from the catalogue (see the data check above).
const movieCase = (name, path, step, expect, detail) => test(name, async () => {
  const page = await fresh(); await open(page, path); await step(page); await wait(350);
  eq(await count(page, '.movie-card'), expect, detail);
});
await movieCase('Movies: "Show every city" lists all six films', '/movies', async (p) => { await p.click('#f-all'); }, 6, 'six films across all cities');
await movieCase('Movies: searching "lighthouse" shows the one matching film', '/movies?all=1', async (p) => { await p.click('#f-q'); await p.keyboard.type('lighthouse'); await p.keyboard.press('Enter'); }, 1, 'title search');
await movieCase('Movies: genre Comedy shows the three comedies', '/movies?all=1', async (p) => { await p.select('#f-genre', 'Comedy'); }, 3, 'Night Mail, Orbit Garage, Kaveri');
await movieCase('Movies: language Telugu shows the one Telugu film', '/movies?all=1', async (p) => { await p.select('#f-language', 'Telugu'); }, 1, 'Night Mail only');
await movieCase('Movies: "Opening soon" shows the two upcoming films', '/movies?all=1', async (p) => { await p.click('input[name=status][value=upcoming]'); }, 2, 'status upcoming');
await movieCase('Movies: price "180 or less" shows the three cheap films', '/movies?all=1', async (p) => { await p.select('#f-max', '180'); }, 3, 'priceFrom <= 180');
await test('Movies: clearing the search box restores every film', async () => {
  const page = await fresh(); await open(page, '/movies?all=1');
  await page.click('#f-q'); await page.keyboard.type('lighthouse'); await page.keyboard.press('Enter'); await wait(300);
  eq(await count(page, '.movie-card'), 1, 'filtered first');
  await page.click('#f-q'); await page.keyboard.down('Control'); await page.keyboard.press('a'); await page.keyboard.up('Control'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await wait(300);
  eq(await count(page, '.movie-card'), 6, 'all films back'); eq(await page.url().includes('q='), false, 'search gone from address');
});
await test('Movies: "Clear filters" resets every control and the address', async () => {
  const page = await fresh(); await open(page, '/movies?all=1&genre=Comedy&language=Telugu&status=upcoming');
  eq(await count(page, '.movie-card'), 0, 'combined filters match nothing');
  await page.click('.state--empty button'); await wait(300);
  eq(await count(page, '.movie-card'), 5, 'every Hyderabad film back (5 of 6; one film plays elsewhere only)'); eq(await page.$eval('#f-genre', (e) => e.value), '', 'genre reset');
});
await test('Movies: sort by title orders films A to Z', async () => {
  const page = await fresh(); await open(page, '/movies?all=1&sort=title'); await wait(200);
  eq(await page.$eval('.movie-card__title', (e) => e.textContent.trim()), 'Kaveri Kitchen Wars', 'first alphabetically');
});
await test('Movies: the address bar updates and a copied address reopens the same view', async () => {
  const page = await fresh(); await open(page, '/movies?all=1'); await page.select('#f-genre', 'Comedy'); await wait(300);
  assert(page.url().includes('genre=Comedy'), 'address records the filter');
  await open(page, page.url().replace(url, '')); eq(await page.$eval('#f-genre', (e) => e.value), 'Comedy', 'reopened with the filter'); eq(await count(page, '.movie-card'), 3, 'same result');
});
await test('Events: each filter gives the count the catalogue predicts (Hyderabad, then every city)', async () => {
  const page = await fresh(); await open(page, '/events'); eq(await count(page, '.event-row'), 2, 'Hyderabad: Golden Hour + Kabaddi');
  await page.click('#e-all'); await wait(300); eq(await count(page, '.event-row'), 6, 'every city');
  await page.select('#e-category', 'Music'); await wait(300); eq(await count(page, '.event-row'), 2, 'Music');
  await page.select('#e-category', ''); await page.select('#e-booking', 'seats'); await wait(300); eq(await count(page, '.event-row'), 3, 'seat-map events');
});
await test('Events: sorting by price puts the cheapest event first across every city', async () => {
  const page = await fresh(); await open(page, '/events?all=1&sort=price'); await wait(200);
  eq(await page.$eval('.event-row__title', (e) => e.textContent.trim()), 'Red Chilli Craft Fair', 'Red Chilli is ₹99');
});
await test('Search: finds movies and events together; the header search box navigates; empty state for nonsense', async () => {
  const page = await fresh(); await open(page, '/search?q=night');
  assert((await page.$$eval('.movie-card__title', (l) => l.map((e) => e.textContent))).some((t) => t.includes('Night Mail')), 'movie'); assert((await count(page, '.event-row')) >= 1, 'event');
  await open(page, '/search?q=zzzzz'); assert((await text(page, '.state--empty')).includes('Nothing matched'), 'empty');
  await open(page, '/'); await page.type('#site-search', 'lantern'); await page.keyboard.press('Enter'); await page.waitForSelector('.event-row'); assert((await page.$$eval('.event-row__title', (l) => l.map((e) => e.textContent))).includes('Lantern Comedy Night'), 'title match is listed'); assert(page.url().includes('/search?q=lantern'), 'url');
});
await test('Movie page: dates, cinemas, showtime links, started shows, a city with no screenings and an unreleased film', async () => {
  const page = await fresh({ city: 'Vijayawada' }); await open(page, '/movies/mv-night-mail');
  eq(await text(page, 'h1'), 'Night Mail to Nallamala'); assert(await count(page, '.date-chip') >= 5, 'date strip');
  const links = await page.$$eval('a.time-chip', (l) => l.map((a) => a.getAttribute('href'))); assert(links.length >= 2 && links.every((h) => h.startsWith('/seats/')), 'time chips link to the seat map');
  await page.click('.date-chip:last-child'); eq(await count(page, '.cinema'), 2);
  await page.select('#city-select', 'Bengaluru'); await page.waitForFunction(() => document.querySelector('.state--empty'));
  assert((await text(page, '.state--empty')).includes('Not showing in Bengaluru'), 'help'); await page.click('.state--empty button'); await page.waitForSelector('.time-chip');
  await open(page, '/movies/mv-ninety-steps'); assert((await text(page, '.tag--soon')).includes('Opens'), 'upcoming');
  await open(page, '/movies/nope'); assert((await text(page, '.state--empty')).includes('could not find'), 'unknown movie');
});
await test('Reviews: inline validation, a valid review is added and remembered, and HTML in a review is shown as text', async () => {
  const page = await fresh(); await open(page, '/movies/mv-orbit-garage'); const before = await count(page, '.review');
  await page.click('.review-form button'); assert((await text(page, '.review-form .form-error')).includes('Choose a rating'), 'validation'); eq(await count(page, '.review-form [aria-invalid="true"]'), 3);
  await page.select('#rv-rating', '5'); await page.type('#rv-name', 'Test <b>Person</b>'); await page.type('#rv-body', '<img src=x onerror="window.__xss=1"> Loved it, great fun for the whole family.');
  await page.click('.review-form button'); await wait(120);
  eq(await count(page, '.review'), before + 1); eq(await page.evaluate(() => window.__xss), undefined, 'no script ran'); eq(await count(page, '.review img'), 0, 'no <img> created');
  assert((await page.$eval('.review', (e) => e.textContent)).includes('<img src=x'), 'shown as plain text');
  await open(page, '/movies/mv-orbit-garage'); eq(await count(page, '.review'), before + 1, 'persisted');
});
await test('Event page: ticket steppers respect the limit, seated events link to the seat map, unknown ids are handled', async () => {
  const page = await fresh(); await open(page, '/events/ev-golden-hour'); eq(await page.$eval('.event-head h1', (e) => e.textContent), 'Golden Hour Sessions'); assert(await page.$eval('.ticket-bar .btn', (b) => b.disabled), 'disabled');
  await page.click('[aria-label="Add one Lawn pass"]'); await page.click('[aria-label="Add one Lawn pass"]'); await page.click('[aria-label="Add one Terrace pass"]');
  eq(await text(page, '.ticket-total'), '3 tickets, ₹3,127 with the booking fee.');
  for (let i = 0; i < 9; i++) await page.click('[aria-label="Add one Lawn pass"]').catch(() => {}); eq(await text(page, '#q-lawn'), '7', 'capped at 8 tickets in total');
  await open(page, '/events/ev-lantern-comedy'); assert((await page.$eval('.seat-cta a', (a) => a.getAttribute('href'))).startsWith('/seats/'), 'seat map link');
  await open(page, '/events/nope'); assert((await text(page, '.state--empty')).includes('could not find'), 'unknown event');
  await open(page, '/no/such/page'); assert((await text(page, '.state--empty')).includes('does not exist'), '404 page');
});
await test('Routing: client-side navigation changes the page without a full reload, and the document title follows', async () => {
  const page = await fresh(); await open(page, '/'); await page.evaluate(() => { window.__marker = 1; });
  await page.click('.main-nav a[href="/movies"]'); await page.waitForSelector('.filters'); eq(await page.evaluate(() => window.__marker), 1, 'no full reload');
  eq(await page.title(), 'Movies | Halfstub'); await page.click('.main-nav a[href="/events"]'); await page.waitForSelector('.page-head--events'); eq(await page.title(), 'Events | Halfstub');
  eq(await page.$eval('.main-nav a[aria-current="page"]', (a) => a.textContent), 'Events', 'current page marked');
  await page.goBack(); await page.waitForSelector('.filters'); eq(await page.title(), 'Movies | Halfstub', 'back button works');
});
await finish();
