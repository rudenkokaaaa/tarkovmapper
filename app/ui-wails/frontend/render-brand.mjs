import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const svg = await readFile(new URL('../../website/public/knight-mark.svg', import.meta.url), 'utf8');
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
await page.setContent(`<html><body style="margin:0;background:transparent"><div style="width:512px;height:512px">${svg}</div></body></html>`);
await page.locator('svg').screenshot({ path: fileURLToPath(new URL('../../website/public/knight-mark.png', import.meta.url)), omitBackground: true });
await browser.close();
