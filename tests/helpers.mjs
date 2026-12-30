// Shared helpers for the end-to-end tests: start the server and browser, run named checks, drive pages, sample pixels.
import { mkdirSync, writeFileSync } from 'node:fs';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { PNG } from 'pngjs';
import { startServer } from './server.mjs';
import { makeShowId, nextDates } from '../.build/core/services/shows.js';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
export const eq = (a, b, msg = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)} but got ${JSON.stringify(a)}`); };

export async function setup(group) {
  const { server, url } = await startServer();
  const browser = await puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: 'shell' });
  const results = [];
  async function test(name, fn) {
    try { const detail = await fn(); results.push({ name, ok: true, detail: detail ?? '' }); console.log(`PASS  ${name}${detail ? '  (' + detail + ')' : ''}`); }
    catch (e) { results.push({ name, ok: false, detail: e.message.split('\n')[0] }); console.log(`FAIL  ${name}  (${e.message.split('\n')[0]})`); }
  }
  async function finish() {
    await browser.close(); server.close();
    const failed = results.filter((r) => !r.ok).length;
    mkdirSync(new URL('./results/', import.meta.url).pathname, { recursive: true });
    writeFileSync(new URL(`./results/${group}.txt`, import.meta.url).pathname, results.map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  (' + r.detail + ')' : ''}`).join('\n') + `\n\n${results.length - failed}/${results.length} checks passed\n`);
    console.log(`\n[${group}] ${results.length - failed}/${results.length} checks passed`);
    process.exit(failed ? 1 : 0);
  }
  /** A fresh browser context (its own localStorage). `storage` pre-fills localStorage keys, with the 2D map as the default seat view. */
  async function fresh({ width = 1280, height = 900, city = 'Hyderabad', role = 'customer', storage = {}, view = '2d' } = {}) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.errors = [];
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errors.push(m.text()); });
    page.on('pageerror', (e) => page.errors.push('PAGEERROR ' + e.message));
    await page.setViewport({ width, height });
    await page.goto(`${url}/wallet`, { waitUntil: 'load' });
    await page.evaluate((city, role, storage, view) => { localStorage.setItem('halfstub.settings', JSON.stringify({ city, role })); localStorage.setItem('halfstub.seatView', JSON.stringify(view)); localStorage.setItem('halfstub.demoNow', JSON.stringify(Date.parse('2026-12-10T10:00:00+05:30'))); for (const [k, v] of Object.entries(storage)) localStorage.setItem('halfstub.' + k, JSON.stringify(v)); }, city, role, storage, view);
    return page;
  }
  const open = async (page, path) => {
    await page.goto(`${url}${path}`, { waitUntil: 'load' });
    await page.waitForFunction(() => !document.querySelector('.state--loading') && document.querySelector('main h1, main .state, main .hero, main .wrap'), { timeout: 20000 });
    await page.evaluate(() => document.fonts.ready); await wait(80);
  };
  return { url, browser, test, finish, fresh, open };
}

export const text = (page, sel) => page.$eval(sel, (e) => e.textContent.trim());
export const count = (page, sel) => page.$$eval(sel, (l) => l.length);
export const day = nextDates(Date.now(), 6)[3];
export const SHOW = makeShowId({ subjectId: 'mv-night-mail', venueId: 'vn-kanaka', date: day, time: '1600', screen: 3 });
export const showPath = `/seats/${encodeURIComponent(SHOW)}`;
export const available = (page, n = 100) => page.$$eval('button.seat[data-status="available"]', (l, n) => l.slice(0, n).map((b) => b.dataset.seat), n);
export const selectedIds = (page) => page.$$eval('button.seat[data-status="selected"]', (l) => l.map((b) => b.dataset.seat));

/** Open the 3D auditorium and wait until it has drawn at least one frame. */
export async function open3D(page, path = showPath) {
  await page.evaluate(() => localStorage.setItem('halfstub.seatView', '"3d"'));
  await page.goto(`${page.url().split('/').slice(0, 3).join('/')}${path}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__hs3d && window.__hs3d.frames() > 1, { timeout: 30000 });
  await page.$eval('.auditorium__canvas', (c) => c.scrollIntoView({ block: 'center' })); await wait(700);
}
export const seatXY = (page, id) => page.evaluate((id) => window.__hs3d?.seat(id), id);
export const camPos = (page) => page.evaluate(() => window.__hs3d.camera());

/** Read the colour of one pixel on the page (css coordinates) from a screenshot. */
export async function pixel(page, x, y) {
  const buf = await page.screenshot({ clip: { x: Math.max(0, Math.round(x) - 1), y: Math.max(0, Math.round(y) - 1), width: 3, height: 3 } });
  const png = PNG.sync.read(buf), i = (1 * png.width + 1) * 4;
  return { r: png.data[i], g: png.data[i + 1], b: png.data[i + 2] };
}
/** Count pixels in a box that look "orange" (the selected-seat colour). */
export async function orangeCount(page, x, y, half = 26) {
  const buf = await page.screenshot({ clip: { x: Math.max(0, x - half), y: Math.max(0, y - half), width: half * 2, height: half * 2 } });
  const png = PNG.sync.read(buf); let n = 0;
  for (let i = 0; i < png.data.length; i += 4) if (png.data[i] > 200 && png.data[i + 1] > 60 && png.data[i + 1] < 130 && png.data[i + 2] < 80) n++;
  return n;
}
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
