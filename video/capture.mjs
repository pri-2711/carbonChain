// Captures the real application with the demonstration data. Start the app first (npm start).
//   node video/capture.mjs [baseUrl]
import { writeFileSync, readFileSync, readdirSync, copyFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { launch, sleep } from "./cdp.mjs";

const BASE = process.argv[2] ?? "http://localhost:3000";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const ASSETS = join(ROOT, "video/assets");
const DATA = { kwh: "800", panels: "2", wp: "250", png: "120", wood: "12", petrol: "15", trees: "12" };

// 1. The app's own numbers must match the script before anything is filmed.
const r = await (await fetch(`${BASE}/api/calculate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ values: DATA }) })).json();
const f = (n) => n.toFixed(2);
const { solarOnly: s, treesOnly: t, combined: c } = r.recommendations;
assert.deepEqual([f(r.gross), ...r.sources.map((x) => `${x.key}:${f(x.emissions)}`)],
  ["1097.10", "kwh:816.00", "png:225.60", "lpg:0.00", "wood:21.00", "petrol:34.50", "diesel:0.00", "cng:0.00"]);
assert.deepEqual([f(r.sequestration.solar), f(r.sequestration.trees), f(r.sequestration.total), f(r.net), Math.floor(r.progress * 100)], ["122.40", "60.00", "182.40", "914.70", 16]);
assert.deepEqual([f(Math.ceil(s.requiredKwp * 100) / 100), s.panels, s.panelWp, s.actualKwp, f(s.offset)], ["3.74", 15, 250, 3.75, "918.00"]);
assert.deepEqual([t.count, f(t.sequestration), f(t.surplus)], [183, "915.00", "0.30"]);
assert.deepEqual([c.solar.panels, c.solar.actualKwp, f(c.solar.offset), c.trees.count, f(c.trees.sequestration), f(c.offset), f(c.surplus)], [8, 2, "489.60", 92, "460.00", "949.60", "34.90"]);
console.log("figures verified against the running app");

// 2. Reuse the app's own self-hosted fonts.
const css = readdirSync(join(ROOT, ".next/static/chunks")).filter((n) => n.endsWith(".css")).map((n) => readFileSync(join(ROOT, ".next/static/chunks", n), "utf8")).join("\n");
const faces = (css.match(/@font-face\{[^}]*\}/g) ?? []).filter((x) => /font-family:(Inter|Manrope)[;}]/.test(x) && x.includes("url("));
const fontCss = faces.map((face) => face.replace(/url\(["']?\.\.\/media\/([^"')]+)["']?\)/g, (_, name) => {
  copyFileSync(join(ROOT, ".next/static/media", name), join(ASSETS, "fonts", name));
  return `url("fonts/${name}")`;
})).join("\n");
assert.ok(faces.length > 0, "no fonts found; run npm run build first");
writeFileSync(join(ASSETS, "fonts.css"), fontCss);

const b = await launch();
const size = (width, height, scale) => b.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
const go = async (path) => { await b.send("Page.navigate", { url: BASE + path }); await sleep(2500); };
const shot = async (name, clip) => {
  await sleep(350);
  const params = clip ? { captureBeyondViewport: true, clip: { ...clip, scale: 1 } } : {};
  writeFileSync(join(ASSETS, "shots", `${name}.png`), Buffer.from((await b.send("Page.captureScreenshot", params)).data, "base64"));
};
const click = async (label) => {
  const q = JSON.stringify(label);
  await b.js(`[...document.querySelectorAll('button,a')].find(e => e.textContent.trim() === ${q} || e.getAttribute('aria-label')?.startsWith(${q})).click(); 1`);
  await sleep(700);
};
const type = async (field, text) => b.js(`document.getElementById('${field}').focus(); 1`).then(() => b.send("Input.insertText", { text }));
const blur = () => b.js("document.activeElement.blur(); 1");

// 3. Onboarding and landing page, plus the illustrations themselves.
await size(1920, 1080, 1);
await go("/"); await shot("onboarding");
const svg = (selector) => b.js(`(() => { const s = document.querySelector('${selector}').cloneNode(true); s.setAttribute('xmlns','http://www.w3.org/2000/svg'); return s.outerHTML; })()`);
writeFileSync(join(ASSETS, "earth.svg"), await svg('[data-anim="background"] svg'));
writeFileSync(join(ASSETS, "logo.svg"), await svg('[data-anim="brand"] svg'));
await go("/home"); await shot("landing");

// 4. The calculator being filled in, one keystroke at a time.
await size(1440, 900, 1.5);
await go("/calculator");
const steps = [["kwh"], ["panels", "wp"], ["png", "wood"], ["petrol"], ["trees"]];
let frame = 0;
const record = (step) => shot(`calc-${step}-${String(frame++).padStart(2, "0")}`);
for (let i = 0; i < steps.length; i++) {
  frame = 0;
  await record(i + 1);
  for (const field of steps[i]) {
    for (const ch of DATA[field]) { await type(field, ch); await record(i + 1); }
  }
  await blur(); await record(i + 1);
  await click(i === 4 ? "Review" : "Next");
}
await shot("review");

// 5. Results, strategies and forecast.
await size(1440, 900, 2);
await click("Calculate My Carbon Footprint");
await sleep(3500);
const box = (expression) => b.js(`(() => { const r = (${expression}).getBoundingClientRect(); return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height }; })()`);
const heading = (text) => `[...document.querySelectorAll('main h1,main h2,main h3')].find(h => h.textContent.trim().startsWith(${JSON.stringify(text)}))`;
await shot("results-hero", await box(`${heading("Net Carbon Debit")}.closest('section')`));
await shot("results-totals", await box(`${heading("Gross emissions")}.closest('div.grid')`));
await shot("results-breakdown", await box(`${heading("Where your emissions")}.closest('section')`));
await shot("strategy-solar", await box(`${heading("Solar Only")}.closest('article')`));
await shot("strategy-trees", await box(`${heading("Trees Only")}.closest('article')`));
await shot("strategy-combined", await box(`${heading("Solar + Trees")}.closest('article')`));
await b.js("document.getElementById('seedlings').focus(); 1");
await b.send("Input.insertText", { text: "100" });
await blur(); await sleep(1500);
await shot("forecast", await box("document.querySelector('[aria-labelledby=forecast-title]')"));
await b.close();
console.log("captured");
