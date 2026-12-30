// Unit tests for the pure logic. They run against the COMPILED JavaScript in site/js.
// Run with:  npm run test:m3:unit   (which builds first)
import test from 'node:test';
const eq = (a, b, msg = '') => assert.deepEqual(a, b, msg);
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { buildSeats, simulatedAvailability, toViews, isSelectable } from '../.build/core/services/seatmap.js';
import { suggestSeats, runsInRow, seatScore, explainNoResult, recommendEvents } from '../.build/core/services/recommend.js';
import { addListing, setListingStatus, allEvents, readListings, toEvent } from '../.build/core/services/listings.js';
import { calcTotals, seatLines, createHold, findHold, confirmBooking, bookedSeatIds, heldByOthers, readBookings, cancelBooking, newRef, remainingMs, releaseHold, MAX_SEATS } from '../.build/core/services/booking.js';
import { filterMovies, filterEvents, defaultMovieCriteria, defaultEventCriteria, movieCriteriaFrom } from '../.build/core/services/filters.js';
import { loadJson, loadCatalog, DataLoadError } from '../.build/core/services/api.js';
import { isMovie } from '../.build/core/services/catalog.js';
import { resolveShow, makeShowId, parseShowId, showsForMovie, eventShowId, nextDates } from '../.build/core/services/shows.js';
import { makeQrMatrix } from '../.build/core/services/qr.js';
import { Store, store, tabId } from '../.build/core/services/storage.js';

const site = new URL('../public/', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, site), 'utf8'));
const fromDisk = (override = {}) => async (u) => {
  if (override[u]) return new Response(override[u], { status: 200 });
  try { return new Response(readFileSync(new URL(u, site), 'utf8'), { status: 200 }); } catch { return new Response('nope', { status: 404 }); }
};
const catalog = await loadCatalog('data/', fromDisk());
const layouts = Object.fromEntries(catalog.layouts.map((l) => [l.id, l]));
const showId = makeShowId({ subjectId: 'mv-night-mail', venueId: 'vn-kanaka', date: '2026-12-14', time: '1600', screen: 3 });
const show = resolveShow(catalog, showId);
const std = layouts['hall-standard'];
const grid = () => buildSeats(std, show);
const allFree = (g = grid()) => toViews(g, { booked: new Set(), blocked: new Set(), held: new Set(), selected: new Set() });
const clear = () => ['holds', 'bookings', 'holdSeconds'].forEach((k) => store.remove(k));

test('seat model: standard hall has 120 unique seats in 10 rows', () => {
  const g = grid();
  assert.equal(g.length, 10); assert.equal(g.flat().length, 120);
  assert.equal(new Set(g.flat().map((s) => s.id)).size, 120);
});
test('seat model: the aisle splits each row into two blocks, and prices follow the category', () => {
  const rowC = grid()[2];
  assert.deepEqual([...new Set(rowC.map((s) => s.block))], [0, 1]);
  assert.equal(rowC[5].block, 0); assert.equal(rowC[6].block, 1);
  assert.equal(grid()[0][0].price, 150); assert.equal(rowC[0].price, 220); assert.equal(grid()[9][0].price, 320);
});
test('seat model: evening shows add the surcharge to every seat', () => {
  const evening = resolveShow(catalog, makeShowId({ subjectId: 'mv-night-mail', venueId: 'vn-kanaka', date: '2026-12-14', time: '1845', screen: 1 }));
  assert.ok(evening); assert.equal(evening.surcharge, 20);
  assert.equal(buildSeats(std, evening)[2][0].price, 240);
});
test('seat model: simulated availability is repeatable, differs between shows, and never books a blocked seat', () => {
  const a = simulatedAvailability(show, std, grid()), b = simulatedAvailability(show, std, grid());
  assert.deepEqual([...a.booked].sort(), [...b.booked].sort());
  const other = resolveShow(catalog, makeShowId({ subjectId: 'mv-night-mail', venueId: 'vn-kanaka', date: '2026-12-14', time: '1030', screen: 2 }));
  assert.ok(other, 'second show exists');
  assert.notDeepEqual([...a.booked].sort(), [...simulatedAvailability(other, std, buildSeats(std, other)).booked].sort());
  for (const id of a.blocked) assert.ok(!a.booked.has(id));
  assert.ok(a.booked.size > 5 && a.booked.size < 80, `booked ${a.booked.size}`);
});
test('seat status: blocked beats booked beats held beats selected', () => {
  const v = toViews(grid(), { booked: new Set(['A1', 'A2']), blocked: new Set(['A1']), held: new Set(['A2', 'A3']), selected: new Set(['A3', 'A4']) });
  assert.deepEqual(v[0].slice(0, 5).map((s) => s.status), ['unavailable', 'booked', 'held', 'selected', 'available']);
  assert.ok(!isSelectable(v[0][0]) && !isSelectable(v[0][1]) && isSelectable(v[0][3]));
});

test('recommend: groups are consecutive, in one row and one block (never across the aisle)', () => {
  const lookup = new Map(allFree().flat().map((s) => [s.id, s]));
  for (const focus of ['centre', 'balanced', 'front', 'back']) {
    for (const s of suggestSeats(allFree(), { count: 4, focus, together: true }, 3)) {
      const seats = s.seatIds.map((id) => lookup.get(id));
      assert.equal(new Set(seats.map((x) => x.row)).size, 1);
      assert.equal(new Set(seats.map((x) => x.block)).size, 1);
      seats.slice(1).forEach((x, i) => assert.equal(x.number, seats[i].number + 1));
    }
  }
});
test('recommend: the best balanced pair is in the middle rows near the centre of a 12-seat row', () => {
  const [best] = suggestSeats(allFree(), { count: 2, focus: 'balanced', together: true });
  assert.ok('DEFG'.includes(best.seatIds[0][0]), `expected a middle row, got ${best.seatIds[0][0]}`);
  const nums = best.seatIds.map((id) => Number(id.slice(1)));
  assert.ok(nums.every((n) => n >= 4 && n <= 9), `expected central seats, got ${nums}`);
  assert.match(best.summary, /central view/); assert.ok(best.reasons.length >= 2);
});
test('recommend: focus changes the row (front vs back)', () => {
  const front = suggestSeats(allFree(), { count: 2, focus: 'front', together: true })[0].seatIds[0][0];
  const back = suggestSeats(allFree(), { count: 2, focus: 'back', together: true })[0].seatIds[0][0];
  assert.ok(front < back, `front ${front} should be before back ${back}`);
});
test('recommend: taken, held and unavailable seats are never suggested', () => {
  const taken = new Set(['E5', 'E6', 'E7', 'E8', 'F5', 'F6', 'F7', 'F8']);
  const v = toViews(grid(), { booked: taken, blocked: new Set(), held: new Set(['D6', 'D7']), selected: new Set() });
  const found = suggestSeats(v, { count: 2, focus: 'balanced', together: true }, 5);
  assert.ok(found.length > 0);
  for (const s of found) for (const id of s.seatIds) assert.ok(!taken.has(id) && !['D6', 'D7'].includes(id), `${id} must not be suggested`);
});
test('recommend: two free seats split by the aisle are NOT a pair, but ARE the two best single seats', () => {
  const free = new Set(['E6', 'E7']);
  const v = toViews(grid(), { booked: new Set(grid().flat().map((s) => s.id).filter((id) => !free.has(id))), blocked: new Set(), held: new Set(), selected: new Set() });
  assert.deepEqual(suggestSeats(v, { count: 2, focus: 'balanced', together: true }), []);
  assert.equal(suggestSeats(v, { count: 2, focus: 'balanced', together: false })[0].seatIds.length, 2);
  assert.match(explainNoResult({ count: 2, focus: 'balanced', together: true, maxPrice: 200 }), /No 2 seats together are free.*price limit/);
});
test('recommend: price cap, category filter and wheelchair spaces', () => {
  const capped = suggestSeats(allFree(), { count: 2, focus: 'balanced', together: true, maxPrice: 150 });
  assert.ok(capped.length > 0 && capped.every((s) => s.seatIds.every((id) => 'AB'.includes(id[0]))));
  const premium = suggestSeats(allFree(), { count: 2, focus: 'balanced', together: true, category: 'premium' });
  assert.ok(premium.length > 0 && premium.every((s) => s.seatIds.every((id) => 'HIJ'.includes(id[0]))));
  const all = suggestSeats(allFree(), { count: 3, focus: 'back', together: true }, 30).flatMap((s) => s.seatIds);
  assert.ok(!all.includes('J1') && !all.includes('J12'), 'wheelchair spaces are not suggested');
  assert.deepEqual(suggestSeats(allFree(), { count: 2, focus: 'balanced', together: true, maxPrice: 100 }), []);
});
test('recommend: scoring rules behave', () => {
  const g = grid();
  assert.ok(seatScore(g[4][5], 'balanced') > seatScore(g[4][0], 'balanced'), 'centre beats edge');
  assert.ok(seatScore(g[4][5], 'balanced') > seatScore(g[0][5], 'balanced'), 'middle row beats first row');
  assert.equal(runsInRow(allFree()[2], { count: 2, focus: 'balanced', together: true }).length, 2, 'one run per block');
});

test('prices: lines group by category and totals add the fee once', () => {
  const lines = seatLines([grid()[2][4], grid()[2][5], grid()[0][0]]);
  assert.deepEqual(lines.map((l) => [l.label, l.qty, l.unitPrice]), [['Prime', 2, 220], ['Front', 1, 150]]);
  assert.deepEqual(calcTotals(lines), { subtotal: 590, fee: 30, total: 620 });
  assert.deepEqual(calcTotals([]), { subtotal: 0, fee: 0, total: 0 });
  assert.equal(MAX_SEATS, 8);
});
const snap = () => ({ kind: 'movie', title: 'Night Mail to Nallamala', venueName: 'Kanaka Screens Multiplex', city: 'Vijayawada', startsAt: show.startsAt, screenLabel: 'Screen 1', image: '', imageAlt: '' });
test('holds: a hold counts down, expires, and is released by confirming', () => {
  clear(); const t0 = 1_000_000;
  const hold = createHold({ showId, seatIds: ['C5', 'C6'], lines: seatLines([grid()[2][4], grid()[2][5]]), snapshot: snap() }, t0);
  assert.equal(remainingMs(hold, t0), 8 * 60 * 1000); assert.equal(remainingMs(hold, t0 + 60_000), 7 * 60 * 1000);
  assert.equal(confirmBooking(hold, { name: 'A', email: 'a@example.com' }, 'upi', t0 + 9 * 60_000).ok, false, 'expired holds cannot be confirmed');
  const r = confirmBooking(hold, { name: 'A', email: 'a@example.com' }, 'upi', t0 + 60_000);
  assert.ok(r.ok); assert.match(r.value.ref, /^HS-[A-Z2-9]{6}$/); assert.equal(r.value.totals.total, 470);
  assert.equal(findHold(hold.id), undefined, 'hold released after booking');
  assert.deepEqual([...bookedSeatIds(showId)].sort(), ['C5', 'C6']);
  assert.equal(JSON.parse(r.value.qrPayload).ref, r.value.ref);
});
test('holds: other tabs see held seats; a second booking for the same seat is refused; cancelling frees seats', () => {
  clear(); const t0 = 5_000_000;
  const lines = seatLines([grid()[2][4]]);
  const mine = createHold({ showId, seatIds: ['C5'], lines, snapshot: snap() }, t0);
  assert.equal(heldByOthers(showId, t0).size, 0, 'my own hold is not "held by others"');
  store.set('holds', [...store.get('holds', []), { ...mine, id: 'hother', ownerTab: 'someone-else', seatIds: ['D5'] }]);
  assert.deepEqual([...heldByOthers(showId, t0)], ['D5']);
  assert.equal(heldByOthers(showId, t0 + 9 * 60_000).size, 0, 'expired holds stop blocking seats');
  const first = confirmBooking(mine, { name: 'A', email: 'a@example.com' }, 'upi', t0 + 1000);
  assert.ok(first.ok);
  const again = createHold({ showId, seatIds: ['C5'], lines, snapshot: snap() }, t0 + 2000);
  const second = confirmBooking(again, { name: 'B', email: 'b@example.com' }, 'upi', t0 + 3000);
  assert.equal(second.ok, false); assert.match(second.error, /C5/);
  assert.ok(cancelBooking(first.value.ref)); assert.equal(bookedSeatIds(showId).size, 0);
  releaseHold(again.id);
});
test('refs look right and are unique over many draws', () => {
  const refs = new Set(Array.from({ length: 500 }, () => newRef())); assert.ok(refs.size > 495);
  assert.ok(readBookings().length >= 1);
});

test('filters: search, genre, language, city, price and sort, without changing the input', () => {
  const copy = JSON.stringify(catalog.movies);
  const by = (o) => filterMovies(catalog.movies, { ...defaultMovieCriteria, ...o }).map((m) => m.title);
  assert.equal(by({}).length, 6); assert.deepEqual(by({ q: 'lighthouse' }), ['The Lighthouse Does Not Answer']);
  assert.deepEqual(by({ language: 'Kannada' }), ['Kaveri Kitchen Wars']); assert.equal(by({ city: 'Guntur' }).length, 1);
  assert.deepEqual(by({ status: 'upcoming' }).sort(), ['Ninety Steps Down', 'Seventh Monsoon']);
  assert.equal(by({ maxPrice: 170 }).length, 2); assert.equal(by({ genre: 'Comedy' }).length, 3); assert.equal(by({ q: 'zzz' }).length, 0);
  assert.equal(by({ sort: 'popular' })[0], 'Night Mail to Nallamala'); assert.equal(by({ sort: 'title' })[0], 'Kaveri Kitchen Wars'); assert.equal(by({ sort: 'runtime' })[0], 'Orbit Garage');
  assert.equal(JSON.stringify(catalog.movies), copy, 'filtering must not change the original');
});
test('filters: events by city, price, booking style, dates and sort', () => {
  const by = (o) => filterEvents(catalog.events, { ...defaultEventCriteria, ...o }).map((e) => e.title);
  assert.equal(by({}).length, 6); assert.deepEqual(by({ city: 'Bengaluru' }).sort(), ['Lantern Comedy Night', 'Strings and Mridangam']);
  assert.equal(by({ booking: 'seats' }).length, 3); assert.equal(by({ maxPrice: 200 }).length, 2);
  assert.equal(by({})[0], 'Lantern Comedy Night'); assert.equal(by({ from: '2027-01-01', to: '2027-01-31' }).length, 3);
  assert.equal(by({ sort: 'price' })[0], 'Red Chilli Craft Fair');
});
test('filters: criteria parsed from a URL ignore bad values', () => {
  const c = movieCriteriaFrom(new URLSearchParams('city=Atlantis&sort=hacks&max=abc&genre=Comedy'));
  assert.equal(c.city, ''); assert.equal(c.sort, 'popular'); assert.equal(c.maxPrice, null); assert.equal(c.genre, 'Comedy');
});

test('shows: ids round-trip and made-up ones are rejected', () => {
  assert.deepEqual(parseShowId(showId), { subjectId: 'mv-night-mail', venueId: 'vn-kanaka', date: '2026-12-14', time: '1600', screen: 3 });
  assert.ok(show); assert.equal(show.layoutId, 'hall-standard'); assert.equal(show.startsAt, '2026-12-14T16:00:00+05:30');
  assert.equal(parseShowId('nonsense'), null); assert.equal(resolveShow(catalog, 'sh~mv-night-mail~vn-kanaka~2026-12-14~1601~3'), null);
  assert.equal(resolveShow(catalog, 'sh~mv-night-mail~vn-spindle~2026-12-14~1600~1'), null, 'right time, wrong screen for that cinema');
  assert.equal(resolveShow(catalog, makeShowId({ subjectId: 'mv-ninety-steps', venueId: 'vn-bluebird', date: '2026-12-14', time: '1030', screen: 1 })), null, 'before release date');
  assert.equal(resolveShow(catalog, 'sh~mv-nope~vn-kanaka~2026-12-14~1600~3'), null);
});
test('shows: event shows resolve, and groups list cinemas for a city and date', () => {
  const ev = catalog.events.find((e) => e.id === 'ev-lantern-comedy');
  const s = resolveShow(catalog, eventShowId(ev)); assert.ok(s); assert.equal(s.layoutId, 'event-lantern'); assert.equal(s.kind, 'event');
  assert.equal(resolveShow(catalog, eventShowId(catalog.events.find((e) => e.id === 'ev-golden-hour'))), null, 'general admission has no seat map');
  const groups = showsForMovie(catalog, 'mv-night-mail', 'Vijayawada', '2026-12-14');
  assert.deepEqual(groups.map((g) => g.venue.name).sort(), ['Bridge Street Talkies', 'Kanaka Screens Multiplex']);
  assert.ok(groups.every((g) => g.shows.length === 4)); assert.equal(nextDates(Date.parse('2026-12-11T20:00:00Z'), 3)[0], '2026-12-12', 'IST date rolls over');
});

test('fetch + JSON: success, HTTP error, network error, invalid JSON and wrong shape each give a distinct error kind', async () => {
  const isList = (v) => Array.isArray(v);
  assert.deepEqual(await loadJson('a.json', isList, async () => new Response(JSON.stringify([{ id: 'x' }]), { status: 200 })), [{ id: 'x' }]);
  const kind = (fetcher) => loadJson('a.json', isList, fetcher).then(() => 'ok', (e) => (e instanceof DataLoadError ? e.kind : 'other'));
  assert.equal(await kind(async () => new Response('', { status: 404 })), 'http');
  assert.equal(await kind(async () => { throw new TypeError('Failed to fetch'); }), 'network');
  assert.equal(await kind(async () => new Response('{ "broken": ', { status: 200 })), 'parse');
  assert.equal(await kind(async () => new Response('{"a":1}', { status: 200 })), 'shape');
  const e503 = await loadJson('a.json', isList, async () => new Response('', { status: 503 })).catch((e) => e); assert.equal(e503.status, 503);
});
test('fetch + JSON: the catalogue loads, rejects broken data, and an invalid JSON file fails as "parse"', async () => {
  assert.equal(catalog.movies.length, 6); assert.equal(catalog.events.length, 6); assert.equal(catalog.layouts.length, 6);
  const bad = await loadCatalog('data/', fromDisk({ 'data/movies.json': '{ "movies": [ { "id": "oops", "title": "Missing closing brace" ] ' })).catch((e) => e);
  assert.ok(bad instanceof DataLoadError); assert.equal(bad.kind, 'parse');
  const wrong = await loadCatalog('data/', fromDisk({ 'data/movies.json': '[{"id":"m1"}]' })).catch((e) => e); assert.equal(wrong.kind, 'shape');
  const empty = await loadCatalog('data/', fromDisk({ 'data/movies.json': '[]', 'data/events.json': '[]' })).catch((e) => e); assert.equal(empty.kind, 'empty');
  assert.ok(isMovie(read('data/movies.json')[0]) && !isMovie({ id: 1 }));
});
test('storage: survives corrupt JSON, wrong shapes and a full disk', () => {
  const backing = new Map(); const s = new Store({ getItem: (k) => backing.get(k) ?? null, setItem: (k, v) => backing.set(k, v), removeItem: (k) => backing.delete(k) }, 'x.');
  assert.equal(s.get('a', 5), 5); s.set('a', { n: 1 }); assert.deepEqual(s.get('a', null), { n: 1 });
  backing.set('x.a', '{not json'); assert.equal(s.get('a', 'fallback'), 'fallback');
  backing.set('x.b', '"a string"'); assert.deepEqual(s.get('b', [], (v) => Array.isArray(v)), []);
  const full = new Store({ getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem: () => {} });
  assert.equal(full.set('k', 1), false); assert.match(tabId(), /^t[a-z0-9]+$/);
});

test('QR: the matrix is square and decodes back to the exact ticket text', () => {
  const payload = JSON.stringify({ app: 'HALFSTUB', demo: true, ref: 'HS-ABC234', title: 'Night Mail to Nallamala', venue: 'Kanaka Screens Multiplex', starts: '2026-12-14T13:15:00+05:30', items: ['C5', 'C6'] });
  const m = makeQrMatrix(payload); assert.ok(m.length >= 21 && m.every((r) => r.length === m.length));
  const scale = 6, quiet = 4, side = (m.length + quiet * 2) * scale, data = new Uint8ClampedArray(side * side * 4).fill(255);
  m.forEach((row, r) => row.forEach((dark, c) => { if (!dark) return; for (let y = 0; y < scale; y++) for (let x = 0; x < scale; x++) { const i = (((r + quiet) * scale + y) * side + (c + quiet) * scale + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; } }));
  const decoded = jsQR(data, side, side); assert.ok(decoded, 'jsQR could decode the code'); assert.equal(decoded.data, payload);
  assert.notDeepEqual(makeQrMatrix('a'), makeQrMatrix('b'));
});

test('event recommendations: your city first, then taste, finished events dropped, each with a reason', () => {
  const t = Date.parse('2026-12-11T10:00:00+05:30');
  const [first, second] = recommendEvents(catalog.events, [], catalog.movies, 'Hyderabad', t, 3);
  assert.equal(first.event.title, 'Golden Hour Sessions'); assert.equal(first.reason, 'Happening in Hyderabad.');
  const booked = [{ snapshot: { kind: 'movie', title: 'Night Mail to Nallamala' } }];
  const withTaste = recommendEvents(catalog.events, booked, catalog.movies, 'Hyderabad', t, 4);
  const comedy = withTaste.find((p) => p.event.category === 'Comedy');
  assert.ok(comedy, 'a comedy event is recommended after booking a comedy film'); assert.equal(comedy.reason, 'Because you booked a comedy film.');
  const later = recommendEvents(catalog.events, [], catalog.movies, 'Hyderabad', Date.parse('2026-12-20T10:00:00+05:30'), 6);
  assert.ok(!later.some((p) => p.event.title === 'Golden Hour Sessions'), 'an event that has ended is not recommended'); assert.ok(second.score <= first.score);
});
test('listings: a new listing is hidden until an admin approves it, then behaves like any event', () => {
  store.remove('listings'); const t = Date.parse('2026-12-11T10:00:00+05:30');
  const l = addListing({ title: 'Rooftop Gig', category: 'Music', city: 'Hyderabad', venueId: 'vn-marigold-lawns', date: '2026-12-30', time: '19:00', price: 300, quantity: 50, description: 'x'.repeat(40), organizer: 'Demo Organizer' }, t);
  assert.equal(l.status, 'pending'); assert.equal(allEvents(catalog).length, 6, 'pending listings are not shown to customers');
  setListingStatus(l.id, 'published'); const events = allEvents(catalog); assert.equal(events.length, 7);
  const e = events.find((x) => x.id === l.id); assert.equal(e.booking, 'tickets'); assert.equal(e.tiers[0].price, 300); assert.equal(e.start, '2026-12-30T19:00:00+05:30');
  setListingStatus(l.id, 'rejected'); assert.equal(allEvents(catalog).length, 6, 'rejecting hides it again');
  assert.equal(readListings()[0].status, 'rejected'); assert.equal(toEvent(readListings()[0]).city, 'Hyderabad'); store.remove('listings');
});

/* ======================= Module 4 additions: the 3D hall geometry, view metrics and keyboard navigation ======================= */
import { placeSeats, HALL } from '../.build/core/hall.js';
import { describeView } from '../.build/core/viewinfo.js';
import { moveSeat } from '../.build/core/seatnav.js';

const hallFor = (layoutId, showSurcharge = 0) => {
  const layout = layouts[layoutId]; const s = { ...show, surcharge: showSurcharge, layoutId };
  const seats = buildSeats(layout, s); return { layout, seats, hall: placeSeats(seats, layout) };
};
test('hall: every seat of every layout gets a unique position, and none overlap', () => {
  for (const id of Object.keys(layouts)) {
    const { seats, hall } = hallFor(id);
    assert.equal(hall.placements.length, seats.flat().length, `${id}: one placement per seat`);
    const ps = hall.placements;
    let minGap = Infinity;
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      if (Math.abs(ps[i].y - ps[j].y) > 0.5) continue;                       // different steps cannot overlap
      minGap = Math.min(minGap, Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z));
    }
    assert.ok(minGap > 0.55, `${id}: seats are at least 0.55 m apart (closest ${minGap.toFixed(2)} m)`);
  }
});
test('hall: rows rise toward the back, get further from the screen, and every seat faces the screen', () => {
  const { seats, hall } = hallFor('hall-standard');
  const centre = (r) => hall.byId.get(seats[r][5].id);
  for (let r = 1; r < seats.length; r++) {
    assert.ok(centre(r).y > centre(r - 1).y, 'each row stands higher than the one in front');
    assert.ok(centre(r).z > centre(r - 1).z, 'each row is further from the screen');
    assert.ok(Math.abs(centre(r).z - centre(r - 1).z - HALL.rowPitch) < 0.2, 'rows are one pitch apart');
  }
  for (const p of hall.placements) {
    const facing = { x: -Math.sin(p.rotY), z: -Math.cos(p.rotY) };            // the direction the seat points
    const toCentre = { x: 0 - p.x, z: -HALL.centreDepth - p.z };              // toward the centre of the rows' circle (behind the screen)
    const len = Math.hypot(toCentre.x, toCentre.z), dot = (facing.x * toCentre.x + facing.z * toCentre.z) / len;
    assert.ok(dot > 0.999, `${p.id} faces the screen (alignment ${dot.toFixed(4)})`);
  }
});
test('hall: the layout is left-right symmetric, the aisle gap shows, and the screen fits the front row', () => {
  const { seats, hall } = hallFor('hall-standard');
  const a = hall.byId.get('E1'), b = hall.byId.get('E12'); assert.ok(Math.abs(a.x + b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6, 'E1 and E12 mirror each other');
  const gap = hall.byId.get('E7').x - hall.byId.get('E6').x, normal = hall.byId.get('E6').x - hall.byId.get('E5').x;
  assert.ok(gap > normal + 0.7, `the aisle is visible (${gap.toFixed(2)} m against ${normal.toFixed(2)} m)`);
  assert.ok(hall.screen.width > 6 && hall.screen.width < (hall.bounds.maxX - hall.bounds.minX) + 1, 'screen is wide but not wider than the hall');
  assert.ok(seats.length === 10 && hall.bounds.maxZ > hall.bounds.minZ);
});
test('view from a seat: distance grows toward the back, centre seats are centred, and the summary is plain English', () => {
  const { seats, hall } = hallFor('hall-standard'); const info = (id) => { const s = seats.flat().find((x) => x.id === id); return describeView(s, hall.byId.get(id)); };
  assert.ok(info('A6').distanceM < info('E6').distanceM && info('E6').distanceM < info('J6').distanceM, 'further back means further from the screen');
  assert.ok(Math.abs(info('E6').offsetSeats) <= 0.5 && info('E1').offsetSeats < -4, 'E6 is central, E1 is far left');
  assert.ok(info('E6').angleDeg < info('E1').angleDeg, 'edge seats look from a wider angle');
  assert.match(info('E6').summary, /view:/); assert.ok(['Excellent', 'Good'].includes(info('E6').quality) && info('A1').quality !== 'Excellent');
});
test('keyboard navigation: arrows, Home, End and Ctrl+Home/End move through the seat grid and stop at the edges', () => {
  const g = grid();
  assert.equal(moveSeat(g, 'E5', 'ArrowRight'), 'E6'); assert.equal(moveSeat(g, 'E5', 'ArrowLeft'), 'E4');
  assert.equal(moveSeat(g, 'E5', 'ArrowDown'), 'F5'); assert.equal(moveSeat(g, 'E5', 'ArrowUp'), 'D5');
  assert.equal(moveSeat(g, 'E5', 'Home'), 'E1'); assert.equal(moveSeat(g, 'E5', 'End'), 'E12');
  assert.equal(moveSeat(g, 'E5', 'Home', true), 'A5'); assert.equal(moveSeat(g, 'E5', 'End', true), 'J5');
  assert.equal(moveSeat(g, 'A1', 'ArrowLeft'), 'A1', 'stays at the left edge'); assert.equal(moveSeat(g, 'J12', 'ArrowDown'), 'J12', 'stays at the last row');
  assert.equal(moveSeat(g, 'E5', 'x'), null, 'unhandled keys return null'); assert.equal(moveSeat(g, 'Z9', 'ArrowLeft'), null, 'unknown seat');
});

/* ======================= Review 3/4 additions: listing validation and CRUD ======================= */
import { validateListing, hasErrors } from '../.build/core/services/listingRules.js';
import { updateListing, deleteListing } from '../.build/core/services/listings.js';
const good = { title: 'Rooftop Gig', category: 'Music', venueId: 'vn-marigold-lawns', date: '2027-01-10', time: '19:00', price: '300', qty: '50', description: 'x'.repeat(40) };
test('validation: a complete listing has no errors', () => {
  eq(validateListing(good, '2026-12-01'), {}, 'no messages'); assert(!hasErrors(validateListing(good, '2026-12-01')));
});
test('validation: every required field is checked and names its problem', () => {
  const e = validateListing({ title: 'ab', category: '', venueId: '', date: '', time: '', price: '', qty: '', description: 'short' }, '2026-12-01');
  for (const k of ['title', 'category', 'venueId', 'date', 'time', 'price', 'qty', 'description']) assert(e[k], `missing message for ${k}`);
});
test('validation: past dates, negative and non-integer numbers, and over-limit values are rejected', () => {
  assert(validateListing({ ...good, date: '2026-11-01' }, '2026-12-01').date.includes('past'), 'past date');
  assert(validateListing({ ...good, price: '-5' }, '2026-12-01').price, 'negative price');
  assert(validateListing({ ...good, price: '60000' }, '2026-12-01').price, 'price over the limit');
  assert(validateListing({ ...good, qty: '2.5' }, '2026-12-01').qty, 'fractional tickets');
  assert(validateListing({ ...good, qty: '0' }, '2026-12-01').qty, 'zero tickets');
  assert(validateListing({ ...good, description: 'x'.repeat(401) }, '2026-12-01').description, 'description too long');
});
test('CRUD: create, read, update and delete persist, and unknown ids are reported', () => {
  store.remove('listings');
  const l = addListing({ title: 'Test Gig', category: 'Music', city: 'Hyderabad', venueId: 'vn-marigold-lawns', date: '2027-01-10', time: '19:00', price: 300, quantity: 50, description: 'x'.repeat(40), organizer: 'Demo' }, 1000);
  eq(readListings().length, 1, 'created');
  assert(updateListing(l.id, { title: 'Test Gig Renamed', price: 350 }), 'updated');
  const after = readListings()[0]; eq(after.title, 'Test Gig Renamed'); eq(after.price, 350); eq(after.status, 'pending', 'status kept by update');
  assert(!updateListing('nope', { title: 'x' }), 'unknown id not updated');
  assert(deleteListing(l.id), 'deleted'); eq(readListings().length, 0, 'gone'); assert(!deleteListing(l.id), 'second delete reports nothing to delete');
});
