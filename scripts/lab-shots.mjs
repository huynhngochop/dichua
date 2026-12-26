// Chụp trang thử hình (lab.html) bằng Chromium không màn hình — CI job "lab-shots".
// Cần: vite dev đang chạy ở LAB_URL (mặc định http://localhost:5174) và gói playwright.
// node scripts/lab-shots.mjs <thư-mục-ra>
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const out = process.argv[2] ?? 'lab-shots';
const base = process.env.LAB_URL ?? 'http://localhost:5174';
mkdirSync(out, { recursive: true });

const phone = { width: 412, height: 860 };
const wide = { width: 1100, height: 520 };
// [tên ảnh, tham số trang, khung]
const SHOTS = [
  ['01-tuong-phat-dt', 'view=inside&zoom=0.62&env=0&q=low', phone],
  ['01b-mat-tuong-dt', 'view=inside&zoom=0.8&dy=0.75&env=0&q=low', phone],
  ['01c-mat-tuong-web', 'view=inside&zoom=0.8&dy=0.75&q=high', phone],
  ['02-tuong-phat-web', 'view=inside&zoom=0.62&q=high', phone],
  ['03-chanh-dien-dt', 'view=hall&env=0&q=low', phone],
  ['04-cong-dt', 'view=gate&env=0&q=low', phone],
  ['05-san-dt', 'view=court&env=0&q=low', phone],
  ['06-tu-the', 'mode=poses&env=0&q=low', wide],
  ['07-tu-the-gan', 'mode=poses&env=0&q=low&cx=0.5&cy=1.1&cz=3.2', wide],
  ['07b-lay-ben', 'mode=poses&set=lay&env=0&q=low&yaw=1.5708&cx=0&cy=1.2&cz=6.5', wide],
  ['07c-lay-xien', 'mode=poses&set=lay&env=0&q=low&yaw=0.9&cx=1&cy=1.6&cz=5.5', wide],
  ['08-cam-hoa', 'view=hall&env=0&q=low&act=hold&wait=420', phone],
  ['09-quy-lay', 'view=hall&zoom=0.6&env=0&q=low&act=kneel&wait=420', phone],
  ['10-quan-am-dt', 'view=guanyin&zoom=0.5&env=0&q=low', phone],
  ['11-tinh-giang-dt', 'slug=tinh-giang&view=inside&zoom=0.62&env=0&q=low', phone],
  ['12-ky-vien-dt', 'slug=tuong-an&view=inside&zoom=0.62&env=0&q=low', phone],
];

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const log = [];
let bad = 0;
// LAB_ONLY="01,08" ⇒ chỉ chụp các ảnh có tiền tố đó
const only = (process.env.LAB_ONLY ?? '').split(',').filter(Boolean);
for (const [name, params, vp] of SHOTS) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => log.push(`${name}: lỗi trang ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && log.push(`${name}: ${m.text()}`));
  const t0 = Date.now();
  try {
    const q = params.includes('mode=') ? params : `mode=temple&${params}`;
    await page.goto(`${base}/lab.html?${q}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 240000 });
    const err = await page.evaluate(() => window.__error);
    if (err) {
      bad++;
      log.push(`${name}: ${err}`);
    }
    await page.screenshot({ path: `${out}/${name}.png` });
    log.push(`${name}: ${Date.now() - t0} ms, ${await page.evaluate(() => window.__stats ?? '')}`);
  } catch (e) {
    bad++;
    log.push(`${name}: KHÔNG CHỤP ĐƯỢC ${e.message}`);
  }
  await page.close();
}
await browser.close();
writeFileSync(`${out}/log.txt`, log.join('\n') + '\n');
console.log(log.join('\n'));
process.exit(bad ? 1 : 0);
