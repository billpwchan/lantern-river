// The browser every check opens: the installed Google Chrome (or CHROME=/path), headless, drawing on the real card.
import { chromium } from 'playwright-core';

export const CHROME = process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' };
export const CHROME_ARGS = ['--headless=new', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])];

export async function launch({ width = 1920, height = 1080, dpr = 1, touch = false, args = CHROME_ARGS } = {}) {
  const browser = await chromium.launch({ headless: true, args, ...CHROME });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  // without Vite's socket a file saved meanwhile does not reload the page
  await page.addInitScript(() => { const WS = window.WebSocket; window.WebSocket = function (url, p) { return /vite-hmr|token=/.test(url) || p === 'vite-hmr' ? Object.assign(new EventTarget(), { readyState: 0, send() {}, close() {} }) : new WS(url, p); }; });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
  return { browser, context, page, errors, close: () => browser.close() };
}
