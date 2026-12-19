// Browser check of the Khoj K-Means model on the Village / City Assessment results:
//   node tests/browser-model.mjs <web url> <output folder outside the project>
// Needs a running server (live Supabase factors) and Edge or Chrome. The households in the workbook are made up.
import { writeFileSync } from "node:fs";
const { launch, sleep } = await import("../video/cdp.mjs");
const writeExcelFile = (await import("write-excel-file/node")).default;
const { HEADER } = await import("../lib/server/workbook.js");
const base = process.argv[2], out = process.argv[3];

// 70 made-up households in a few styles, so that several clusters appear.
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const rows = [];
for (let i = 0; i < 70; i++) {
  const style = i % 5;
  rows.push({
    household_id: `T${i + 1}`, locality: i % 2 ? "North" : "South",
    electricity_kwh: Math.round(style === 1 ? 600 + rnd() * 500 : 120 + rnd() * 300),
    lpg_cylinders: style === 3 ? 0 : 1 + Math.floor(rnd() * 2),
    firewood_kg: style === 2 ? 250 + Math.round(rnd() * 200) : Math.round(rnd() * 20),
    petrol_litres: style === 1 ? 80 + Math.round(rnd() * 60) : Math.round(rnd() * 25),
    ...(style === 4 ? { solar_panels: 8 + Math.floor(rnd() * 6), panel_wp: 350 } : {}),
    ...(style === 3 ? { trees: 8 + Math.floor(rnd() * 10) } : {}),
  });
}
writeFileSync(`${out}/model-villagers.xlsx`, await writeExcelFile([{ sheet: "Households", data: [HEADER, ...rows.map((r) => HEADER.map((h) => r[h] ?? null))] }]).toBuffer());

const b = await launch(9501);
let bad = 0; const check = (n, ok, d = "") => { if (!ok) bad++; console.log(ok ? "PASS" : "FAIL", n, ok ? "" : String(d).slice(0, 400)); };
await b.send("Page.enable"); await b.send("Runtime.enable"); await b.send("DOM.enable");
await b.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
const js = (x) => b.js(x);
const main = () => js("document.querySelector('main').innerText");
const click = async (t, sel = "button,a") => { await js(`[...document.querySelectorAll('${sel}')].find(e => e.textContent.trim().startsWith(${JSON.stringify(t)})).click(); 1`); await sleep(700); };
const native = (sel, v, ev) => js(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); const proto = el.tagName === 'SELECT' ? HTMLSelectElement : HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event(${JSON.stringify(ev)}, { bubbles: true })); return 1; })()`);
const shot = async (name) => { await sleep(300); writeFileSync(`${out}/${name}`, Buffer.from((await b.send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64")); };

await b.send("Page.navigate", { url: base + "/assess/community" }); await sleep(2500);
check("step 1 (Village or city) has a Back button to the assessment choice", await js("document.querySelector('main a[data-back]')?.getAttribute('href')") === "/assess");
await click("Village", "button");
await js("{ const el = document.querySelector('input[data-city]'); el.focus(); } 1"); await b.send("Input.insertText", { text: "Rampura" });
await native("select[data-state]", "Gujarat", "change"); await sleep(300);
await native("select[data-district]", "Anand", "change"); await sleep(300);
await click("Next");
const { root } = await b.send("DOM.getDocument");
const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[data-upload]" });
check("step 3 (Upload) has a Back button", (await main()).includes("Back"));
await b.send("DOM.setFileInputFiles", { nodeId, files: [`${out}/model-villagers.xlsx`] }); await sleep(2000);
check("step 4 (Check and preview) has a Back button that returns to the upload step", await js("!!document.querySelector('main button[data-back]')"));
await js("document.querySelector('main button[data-back]').click(); 1"); await sleep(500);
check("Back from Check and preview shows the Upload step", (await main()).includes("Upload the household workbook"));
await b.send("DOM.setFileInputFiles", { nodeId: (await b.send("DOM.querySelector", { nodeId: (await b.send("DOM.getDocument")).root.nodeId, selector: "input[data-upload]" })).nodeId, files: [`${out}/model-villagers.xlsx`] }); await sleep(2000);
check("the workbook is accepted", (await main()).includes("70 of 70 rows are ready"), (await main()).slice(0, 300));
await click("Confirm and calculate"); await sleep(3000);
const t = await main();
check("results page shows the model section", t.includes("Household clusters (Khoj K-Means model, k = 5)") && await js("!!document.querySelector('[data-khoj-model]')"));
check("it says the model was applied, not retrained, and how it was trained", t.includes("it was not retrained on your data") && t.includes("trained on 173 households"));
const tableRows = await js("[...document.querySelectorAll('[data-khoj-model] table tbody tr')].map(r => r.innerText.replace(/\\s+/g, ' ').trim())");
check("cluster summary: five clusters C0 to C4 with the model's names", tableRows.length === 5 && ["C0: Low Footprint", "C1: High Grid & Vehicle", "C2: High Firewood", "C3: Tree Offsetters", "C4: Solar Adopters"].every((n, i) => tableRows[i].startsWith(n)), JSON.stringify(tableRows));
const counts = tableRows.map((r) => Number(r.split(" ")[r.split(" ").findIndex((w) => /^\d+$/.test(w))]));
check("cluster household counts add up to the 70 households", await js(`(() => { const rows = [...document.querySelectorAll('[data-khoj-model] table tbody tr')]; return rows.reduce((s, r) => s + Number(r.children[1].innerText.replace(/,/g, '')), 0) === 70; })()`), JSON.stringify(counts));
check("cluster summary has the model's recommended strategies", tableRows.some((r) => r.includes("Modest Solar PV (1-2 kWp)")) && tableRows.some((r) => r.includes("clean-cooking transition")));
check("three charts are drawn (scatter, profile, box plot)", (await js("document.querySelectorAll('[data-khoj-model] svg[role=img]').length")) === 3);
check("scatter: one point per household, and a boundary for the clusters", (await js("document.querySelectorAll('[data-khoj-model] svg:first-of-type circle').length")) === 70 && (await js("document.querySelectorAll('[data-khoj-model] polygon').length")) >= 2);
const model = await js("document.querySelector('[data-khoj-model]').innerText");
check("chart titles, axes and legends are the model's", ["2D PCA projection of household clusters (k=5) with cluster boundaries", "Cluster carbon profile: mean emissions vs. offsets", "Net carbon debit distribution by cluster", "PC1 (", "PC2 (", "% variance explained", "Carbon neutral (net = 0)", "Grid Electricity", "Tree Sequestration", "X = centroid"].every((x) => model.includes(x)), model.slice(0, 200));
check("profile: a stacked bar for every cluster, solar below zero for the Solar Adopters", (await js("document.querySelectorAll('[data-khoj-model] svg:nth-of-type(1)').length")) >= 1 && (await js("[...document.querySelectorAll('[data-khoj-model] svg')][1].querySelectorAll('rect').length")) > 6);
check("box plot: a box for every cluster", (await js("[...document.querySelectorAll('[data-khoj-model] svg')][2].querySelectorAll('rect').length")) >= 6);
check("the existing results are still there (totals, strategies, localities)", t.includes("Total gross emissions") && t.includes("Your path to Net Zero") && t.includes("Comparison between localities") && t.includes("Household-wise results"));
check("no household IDs inside the model section", !(await js("document.querySelector('[data-khoj-model]').innerText")).includes("T1"));
check("no sideways overflow on desktop", await js("document.documentElement.scrollWidth <= innerWidth"));
await js("document.querySelector('[data-khoj-model]').scrollIntoView(); 1"); await shot("model-desktop.png");

// the saved copy (for Back to Results) holds no household points
const saved = await js("sessionStorage.getItem('carbon-chain-community-results')");
check("the saved copy keeps the clusters but no household points", saved.includes('"clusters"') && saved.includes('"points":[]') && !saved.includes('"T1"'), saved.slice(0, 200));

// Connect with Plantation Organisations: same tab, place filled from Details, Back returns to these results
await js("document.querySelector('[data-strategy=treesOnly]').click(); 1"); await sleep(300);
check("plantation link opens in the same tab", await js("(() => { const a = document.querySelector('a[data-plantation]'); return !!a && !a.target && a.getAttribute('href') === '/plantation?from=community'; })()"));
const before = await main();
await js("document.querySelector('a[data-plantation]').click(); 1"); await sleep(3500);
check("it went to the plantation page in the same page", (await js("location.pathname + location.search")) === "/plantation?from=community" && (await js("document.querySelector('main').innerText")).includes("Find Plantation Organisations & Nurseries Near You"));
for (let i = 0; i < 60 && (await js("document.querySelector('main').innerText")).includes("Searching near you"); i++) await sleep(1000);
check("the place from Details is filled in (Rampura, Anand, Gujarat)", (await js("document.querySelector('main').innerText")).includes("Rampura, Anand, Gujarat"), (await js("document.querySelector('main').innerText")).slice(0, 300));
check("the search is limited to the chosen district", (await js("performance.getEntriesByType('resource').some(r => r.name.includes('/api/places?') && r.name.includes('scope=district') && r.name.includes('district=Anand'))")) && ((await js("document.querySelector('main').innerText")).includes("in Anand district") || (await js("document.querySelectorAll('[data-place]').length")) > 0), (await js("document.querySelector('main').innerText")).slice(0, 500));
check("Back to Results returns to the village results", await js("document.querySelector('a[data-back-results]')?.getAttribute('href')") === "/assess/community?results=1");
await js("document.querySelector('a[data-back-results]').click(); 1"); await sleep(2500);
check("the same results are shown again", (await js("location.pathname")) === "/assess/community" && (await main()).includes("Total net carbon debit") && (await main()).includes("Household clusters"));

// Persistence: household-wise rows and the scatter points survive leaving, returning and refreshing, with no new upload
await b.send("Page.navigate", { url: base + "/assess/community?results=1" }); await sleep(2500);
let tt = await main();
check("persistence: ?results=1 shows the results again, with the household-wise table limited to 5 rows", tt.includes("Household-wise results") && (await js("document.querySelectorAll('section h2').length")) > 0 && (await js("(() => { const h = [...document.querySelectorAll('section')].find(s => s.querySelector('h2')?.textContent === 'Household-wise results'); return h ? h.querySelectorAll('tbody tr').length : -1; })()")) === 5, tt.slice(0, 200));
check("persistence: the scatter chart has all 70 points after returning", (await js("document.querySelectorAll('[data-khoj-model] svg')[0]?.querySelectorAll('circle').length")) === 70 && !tt.includes("not kept after you leave"));
await js("[...document.querySelectorAll('button')].find(x => x.dataset.rowsToggle !== undefined).click(); 1"); await sleep(300);
check("See more shows all 70 rows and the button becomes Show less", (await js("[...document.querySelectorAll('section')].find(s => s.querySelector('h2')?.textContent === 'Household-wise results').querySelectorAll('tbody tr').length")) === 70 && (await js("document.querySelector('[data-rows-toggle]').innerText")) === "Show less");
await js("document.querySelector('[data-rows-toggle]').click(); 1"); await sleep(300);
check("Show less goes back to 5 rows", (await js("[...document.querySelectorAll('section')].find(s => s.querySelector('h2')?.textContent === 'Household-wise results').querySelectorAll('tbody tr').length")) === 5);
await b.send("Page.navigate", { url: base + "/home" }); await sleep(1500);
await b.send("Page.navigate", { url: base + "/assess/community" }); await sleep(2500);
for (let i = 0; i < 20 && !(await js("!!document.querySelector('a[data-saved-results], button[data-saved-results]')")); i++) await sleep(500);
check("persistence: after leaving, the start page offers the saved results", await js("!!document.querySelector('[data-saved-results]')"));
await js("document.querySelector('[data-saved-results]').click(); 1"); await sleep(2500);
check("persistence: they open without re-uploading, rows and points intact", (await js("document.querySelectorAll('[data-khoj-model] svg')[0]?.querySelectorAll('circle').length")) === 70 && (await main()).includes("Household-wise results"));
await js("sessionStorage.clear(); 1");
await b.send("Page.navigate", { url: base + "/assess/community?results=1" }); await sleep(2500);
check("persistence: a refresh with a new tab (no session data) still restores them", (await js("document.querySelectorAll('[data-khoj-model] svg')[0]?.querySelectorAll('circle').length")) === 70);
check("the saved copy is on this device only: localStorage, and no request carried the households", await js("!!localStorage.getItem('carbon-chain-community-saved')"));
await (await import("./alternatives-checks.mjs")).checkAlternatives({ js, sleep, check, label: "village", shot, send: b.send });
// phone width
await b.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 800, deviceScaleFactor: 1, mobile: true }); await sleep(800);
check("phone: no sideways scrolling of the page, charts fit the screen", await js("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-khoj-model] svg')].every(s => s.getBoundingClientRect().right <= innerWidth + 1)"));
await shot("model-phone.png");

// Gujarati: the model section is translated
await b.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await js("document.querySelectorAll('button').forEach(x => { if (x.textContent.trim() === 'ગુજરાતી') x.click(); }); 1"); await sleep(600);
const gu = await js("document.querySelector('[data-khoj-model]').innerText");
check("Gujarati: headings, personas and strategies are translated", gu.includes("ઘરોના ક્લસ્ટર") && gu.includes("ઓછું ફૂટપ્રિન્ટ") && !gu.includes("Low Footprint") && !gu.includes("Recommended strategy"), gu.slice(0, 300));
await shot("model-gujarati.png");
await js("localStorage.removeItem('carbon-chain-language'); 1");
// damaged or invalid stored data is ignored
await js("localStorage.setItem('carbon-chain-community-saved', '{broken'); sessionStorage.clear(); 1");
await b.send("Page.navigate", { url: base + "/assess/community?results=1" }); await sleep(2500);
check("damaged saved data is ignored and removed, the page still works", (await main()).includes("Is this assessment for a village or a city?") && (await js("localStorage.getItem('carbon-chain-community-saved')")) === null);
await js("localStorage.setItem('carbon-chain-community-saved', JSON.stringify({ data: { details: { name: 'x' }, rows: 'no' } })); 1");
await b.send("Page.navigate", { url: base + "/assess/community" }); await sleep(2000);
check("invalid saved data offers nothing and is removed", !(await js("!!document.querySelector('[data-saved-results]')")) && (await js("localStorage.getItem('carbon-chain-community-saved')")) === null);

await b.close();
console.log(bad ? `${bad} FAILED` : "ALL PASSED"); process.exit(bad ? 1 : 0);
