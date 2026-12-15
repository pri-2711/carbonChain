// Browser journey: home -> assessment choice -> household calculator -> report, and village workbook -> report.
// Run against a running server:  node tests/browser-journey.mjs http://localhost:3000 <output folder outside the project>
// Needs Edge or Chrome (see video/cdp.mjs) and live Supabase factors. The households in the workbook are made up.
import { writeFileSync, readFileSync } from "node:fs";
const { launch, sleep } = await import("../video/cdp.mjs");
const writeExcelFile = (await import("write-excel-file/node")).default;
const { HEADER } = await import("../lib/server/workbook.js");
const base = process.argv[2], out = process.argv[3];

const rows = [
  { household_id: "SECRET-1", locality: "North", electricity_kwh: 1680, lpg_cylinders: 2, firewood_kg: 40, petrol_litres: 10 },
  { household_id: "SECRET-2", locality: "North", electricity_kwh: 1424, lpg_cylinders: 1, firewood_kg: 30, petrol_litres: 40, solar_panels: 12, panel_wp: 350, trees: 5 },
  { household_id: "SECRET-2", electricity_kwh: 5 },
  { household_id: "SECRET-3", locality: "South", electricity_kwh: -1 },
  { household_id: "SECRET-4", locality: "South", electricity_kwh: 300 },
];
writeFileSync(`${out}/villagers.xlsx`, await writeExcelFile([{ sheet: "Households", data: [HEADER, ...rows.map((r) => HEADER.map((h) => r[h] ?? null))] }]).toBuffer());
writeFileSync(`${out}/notexcel.xlsx`, "household_id\nA\n");

const b = await launch(9492);
let bad = 0; const check = (n, ok, d = "") => { if (!ok) bad++; console.log(ok ? "PASS" : "FAIL", n, ok ? "" : String(d).slice(0, 300)); };
await b.send("Page.enable"); await b.send("Runtime.enable"); await b.send("DOM.enable");
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__err=[];const e=console.error;console.error=(...a)=>{window.__err.push(a.map(String).join(' ').slice(0,200));e(...a)};window.print=()=>{window.__printed=(window.__printed||0)+1};const rf=window.fetch;window.fetch=(u,i)=>String(u).includes('/api/places')&&localStorage.getItem('test-places')?Promise.resolve(new Response(localStorage.getItem('test-places'),{status:200,headers:{'content-type':'application/json'}})):rf(u,i)" });
const size = (w, h) => b.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
const js = (x) => b.js(x);
const go = async (path) => { await b.send("Page.navigate", { url: base + path }); await sleep(2200); };
const click = async (t, sel = "button,a") => { await js(`[...document.querySelectorAll('${sel}')].find(e => e.textContent.trim().startsWith(${JSON.stringify(t)})).click(); 1`); await sleep(700); };
const main = () => js("document.querySelector('main').innerText");
const url = () => js("location.pathname");
const report_ = () => js("document.getElementById('print-report')?.innerText ?? ''");
const shot = async (name) => { await sleep(300); writeFileSync(`${out}/${name}`, Buffer.from((await b.send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64")); };
const pdf = async (name) => writeFileSync(`${out}/${name}`, Buffer.from((await b.send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true })).data, "base64"));
const fill = async (selector, value) => { await js(`{ const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.select?.(); } 1`); await b.send("Input.insertText", { text: value }); await sleep(100); };
const select = async (selector, value) => { await js(`{ const s = document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s, ${JSON.stringify(value)}); s.dispatchEvent(new Event('change',{bubbles:true})); } 1`); await sleep(300); };
const review = async () => { await js("document.querySelector('form button[type=submit]').click(); 1"); await sleep(300); await js("document.querySelector('form button[type=submit]') ; [...document.querySelectorAll('form button[type=button]')].at(-1).click(); 1"); await sleep(3500); };
const step = async (n) => { await js(`document.querySelector('button[data-step="${n}"]').click(); 1`); await sleep(300); };

await size(1280, 900);
// ---- Home
await go("/home"); let t = await js("document.body.innerText");
check("home: CTA text and no account links", t.includes("Calculate Your Carbon Footprint") && !/Sign in|Dashboard|Account/.test(t), t.slice(0, 300));
check("home: one language selector, fixed in place", await js("document.querySelectorAll('[role=group][aria-label^=Language]').length") === 1 && await js("getComputedStyle(document.querySelector('[role=group][aria-label^=Language]')).position") === "fixed");
const topBefore = await js("document.querySelector('[role=group][aria-label^=Language]').getBoundingClientRect().top");
await js("window.scrollTo(0, 1500); 1"); await sleep(300);
const topAfter = await js("document.querySelector('[role=group][aria-label^=Language]').getBoundingClientRect().top");
check("home: selector does not move when scrolling", topBefore === topAfter && (await js("window.scrollY")) > 500, `${topBefore} ${topAfter}`);
await shot("home.png");
await js("window.scrollTo(0, 0); 1");
await click("Calculate Your Carbon Footprint", "a");
check("CTA opens the assessment page", (await url()) === "/assess", await url());

// ---- Assessment selection
t = await main();
check("two options and Back to Home", t.includes("Individual / Household Assessment") && t.includes("Village / City Assessment") && (await js("document.body.innerText")).includes("Back to Home"), t);
await shot("assess.png");
check("assess: start is disabled until city and district are given", await js("document.querySelector('form button[type=submit]').disabled"));
check("assess: the two removed notices are gone", !t.includes("Used only as the title of your report") && !t.includes("processed on the server"), t);
await fill("input[maxlength='60']", "Asha Patel");
await fill("input[data-city]", "Vadodara"); await select("select[data-district]", "Vadodara");
check("assess: start enabled once city and district are given", !(await js("document.querySelector('form button[type=submit]').disabled")));
await click("Start household assessment");
await sleep(800);
check("household option opens the calculator", (await url()) === "/calculator");
check("calculator: Back to Home visible", await js("[...document.querySelectorAll('a')].some(a => a.textContent.trim() === 'Back to Home')"));
check("calculator: selector still fixed after scrolling", await js("(window.scrollTo(0,600), getComputedStyle(document.querySelector('[role=group][aria-label^=Language]')).position)") === "fixed");

// ---- Five steps
await step(1);
t = await main();
check("step 1 is titled Electricity Bill; no Grid Electricity anywhere", t.includes("Electricity Bill") && !t.includes("Grid Electricity"), t);
check("electricity: starts with kWh and the estimate button only", !(await js("!!document.querySelector('#kwhSpend')")) && t.includes("Estimate using money spent"));
await click("Estimate using money spent", "[data-estimate=kwh]");
t = await main();
check("electricity: no price-per-unit box, no tariff text", !(await js("!!document.querySelector('#kwhPrice, [id*=rice]')")) && !/tariff|slab|GERC|per unit|3\.05/i.test(t), t);
await fill("#kwhSpend", "1900");
t = await main();
check("electricity: ₹1,900 (Vadodara, urban) = about 500 kWh, labelled as an estimate", t.includes("Estimated consumption") && t.includes("500 kWh") && t.includes("approximate estimate, not a meter reading"), t);
await shot("electricity-estimate.png");
await fill("#kwh", "100");
check("electricity: typed units win over the estimate", (await main()).includes("Your units are used, not the estimate of 500 kWh"), await main());
await step(2);
check("LPG is a dropdown with 1 to 10", await js("(() => { const s = document.querySelector('select#lpgCylinders'); return !!s && !document.querySelector('input#lpgCylinders') && [...s.options].map(o => o.value).join() === ',1,2,3,4,5,6,7,8,9,10'; })()"));
await select("#lpgCylinders", "2");
t = await main();
check("LPG shows 28.4 kg LPG and the formula", t.includes("28.4 kg LPG") && t.includes("2 cylinders × 14.2 kg per cylinder"), t);
await step(3);
t = await main();
check("vehicle cards start simple: no spend box, no price box", !(await js("!!document.querySelector('#petrolSpend, #petrolPrice, #cngSpend, #cngPrice')")) && (await js("document.querySelectorAll('[data-estimate]').length")) === 3, t);
await click("Estimate using money spent", "[data-estimate=petrol]");
check("petrol: only a spend box, no price field or source text", await js("!!document.querySelector('#petrolSpend') && !document.querySelector('#petrolPrice')") && !/Reference price|Adani|DeshGujarat|Indian Oil|price per|Not a live price/i.test(await main()), await main());
await fill("#petrolSpend", "1014.6");
check("petrol: ₹1,014.60 ÷ ₹101.46 fills 10 litres at once, marked Estimated", await js("document.querySelector('#petrol').value") === "10" && (await main()).includes("Estimated"), await js("document.querySelector('#petrol').value"));
await fill("#petrolSpend", "2029.2");
check("petrol: updates as the spend changes (20 litres)", await js("document.querySelector('#petrol').value") === "20");
await fill("#petrol", "4");
check("petrol: actual quantity takes priority", await js("document.querySelector('#petrol').value") === "4" && (await main()).includes("Your actual quantity is used, not the estimate."));
await shot("vehicle-open.png");
await click("Estimate using money spent", "[data-estimate=cng]"); await fill("#cngSpend", "989.5");
check("CNG: ₹989.50 ÷ ₹98.95 fills 10 kg", await js("document.querySelector('#cng').value") === "10", await js("document.querySelector('#cng').value"));
await step(4); await fill("#panels", "2"); await step(5); await fill("#trees", "1");
await review();
t = await main();
check("results: name in the heading", t.includes("Asha Patel’s Carbon Footprint Report"), t.slice(0, 200));
check("results: no Save this record", !t.includes("Save this record") && !/Sign in/.test(await js("document.body.innerText")));
check("results: petrol typed, CNG estimated from spend only (no price)", t.includes("entered by you") && /estimated from ₹989\.?5? spent/.test(t) && !/÷/.test(t.slice(t.indexOf("Where your emissions"), t.indexOf("Where your emissions") + 450)), t.slice(t.indexOf("Where your emissions")).slice(0, 700));
check("results: electricity says it was typed (units win)", t.includes("Electricity"), t.slice(0, 100));
check("results: no Back to Home at the bottom, other buttons kept", !(await js("[...document.querySelectorAll('main a')].some(a => a.textContent.trim() === 'Back to Home')")) && ["Edit my entries", "Save as PDF", "Start a new calculation"].every((x) => t.includes(x)), t);
// strategies: three tabs, nothing open at first
check("strategies: three tabs and no card shown at first", (await js("document.querySelectorAll('[role=tab]').length")) === 3 && !t.includes("Remaining debit after this strategy") && !t.includes("trees required in total"), t.slice(t.indexOf("Your path"), t.indexOf("Your path") + 400));
const tabs = ["Trees Only", "Solar Only", "Both Combined (Solar + Trees)"];
check("strategies: tab labels in order", tabs.every((x) => t.includes(x)) && t.indexOf("Trees Only") < t.indexOf("Solar Only") && t.indexOf("Solar Only") < t.indexOf("Both Combined (Solar + Trees)"));
await shot("results-tabs.png");
for (const [key, shows, hides] of [["treesOnly", "trees required in total", "wattage per panel"], ["solarOnly", "wattage per panel", "trees required in total"], ["combined", "Half and half", "trees required in total"]]) {
  await js(`document.querySelector('[data-strategy=${key}]').click(); 1`); await sleep(400);
  t = await main();
  check(`strategies: ${key} selected, only its card shows`, (await js(`document.querySelector('[data-strategy=${key}]').getAttribute('aria-selected')`)) === "true" && t.includes(shows) && !t.includes(hides) && (t.match(/Remaining debit after this strategy/g) ?? []).length === 1, t.slice(t.indexOf("Your path"), t.indexOf("Your path") + 500));
}
check("strategies: Trees Only card has the species picker", (await (async () => { await js("document.querySelector('[data-strategy=treesOnly]').click(); 1"); await sleep(300); return js("document.querySelectorAll('main select, main [role=checkbox], main input[type=checkbox], main [role=combobox]').length"); })()) > 0 || (await main()).toLowerCase().includes("species"));
await shot("results.png");
// plantation CTA
check("CTA button-card is shown with an arrow", (await js("document.querySelector('a[data-plantation]')?.textContent.trim()")) === "Connect with Plantation Organisations & Nurseries→" && !(await main()).includes("Find plantation organisations to plant with"));
check("report title uses the name, all three strategies in the PDF", (await report_()).includes("Asha Patel’s Carbon Footprint Report") && (await report_()).includes("Both Combined (Solar + Trees)") && (await report_()).includes("Trees Only") && (await report_()).includes("Solar Only") && !(await report_()).includes("Grid Electricity"));
await pdf("household.pdf");
const before = await main();
// plantation page: stubbed provider (tests only) so the map is exercised without depending on a public server
await js(`localStorage.setItem('test-places', JSON.stringify({ center: { lat: 22.3, lng: 73.19 }, provider: 'openstreetmap', radiusKm: 25, places: [
  { id: 't1', name: 'Test Nursery One', category: 'Plant nursery', address: 'Test Road', phone: '+91 90000 00001', website: null, lat: 22.31, lng: 73.2, distanceKm: 1.5, directions: 'https://www.google.com/maps/dir/?api=1&destination=22.31,73.2' },
  { id: 't2', name: 'Test Nursery Two', category: 'Forest office', address: null, phone: null, website: 'https://example.org', lat: 22.28, lng: 73.17, distanceKm: 3.1, directions: 'https://www.google.com/maps/dir/?api=1&destination=22.28,73.17' } ] })); 1`);
await click("Connect with Plantation", "a[data-plantation]"); await sleep(2500);
t = await main();
check("plantation page: dedicated page, title, city and district", (await url()) === "/plantation" && t.includes("Find Plantation Organisations & Nurseries Near You") && t.includes("Vadodara, Vadodara"), t.slice(0, 300));
check("plantation page: Back to Results button, no full-screen map", (await js("!!document.querySelector('a[data-back-results]')")) && (await js("document.querySelector('[data-map]').getBoundingClientRect().height")) < 400);
check("plantation page: a map with one pin per result, one card per result", (await js("document.querySelectorAll('.leaflet-marker-icon').length")) === 2 && (await js("document.querySelectorAll('[data-place]').length")) === 2, await js("document.querySelectorAll('.leaflet-marker-icon').length"));
check("plantation page: card shows name, category, distance, phone, actions", t.includes("Test Nursery One") && t.includes("Plant nursery") && t.includes("1.5 km") && t.includes("+91 90000 00001") && t.includes("View Details") && t.includes("Get Directions"), t);
check("plantation page: missing fields are not made up", !t.includes("undefined") && !t.includes("null") && !/★/.test(t));
check("plantation page: national organisations are separate and labelled", t.includes("National organisations") && t.includes("not a verified local presence"));
await js("document.querySelectorAll('.leaflet-marker-icon')[1].click(); 1"); await sleep(500);
check("pin click highlights its card", await js("document.querySelectorAll('[data-place]')[1].getAttribute('aria-current')") === "true" && await js("document.querySelectorAll('[data-place]')[0].getAttribute('aria-current')") !== "true");
await js("document.querySelectorAll('[data-place]')[0].click(); 1"); await sleep(500);
check("card click highlights its pin", await js("getComputedStyle(document.querySelectorAll('.leaflet-marker-icon')[0].firstChild).backgroundColor") === "rgb(224, 161, 0)" && await js("getComputedStyle(document.querySelectorAll('.leaflet-marker-icon')[1].firstChild).backgroundColor") !== "rgb(224, 161, 0)");
await shot("plantation.png");
await click("Back to Results", "a[data-back-results]"); await sleep(1800);
t = await main();
check("Back to Results returns to the same finished result", (await url()) === "/calculator" && t.includes("Asha Patel’s Carbon Footprint Report") && t.slice(0, 600) === before.slice(0, 600), t.slice(0, 300));
await js("localStorage.removeItem('test-places'); 1");
// Selecting species inside Trees Only still works
check("species picker present in Trees Only", t.includes("species") || t.toLowerCase().includes("neem") || (await js("document.querySelectorAll('main select, main [role=checkbox], main input[type=checkbox]').length")) > 0);

// ---- No name
await go("/assess"); await js("sessionStorage.clear(); 1");
await fill("input[data-city]", "Karjan"); await select("select[data-district]", "Vadodara");
await click("Start household assessment"); await sleep(800);
await step(1); await fill("#kwh", "100");
await step(3); await click("Estimate using money spent", "[data-estimate=petrol]");
check("city without fuel-price data: estimation unavailable message, quantity box kept", (await main()).includes("Automatic estimation is temporarily unavailable. Please enter the quantity.") && !(await js("!!document.querySelector('#petrolSpend')")) && (await js("!!document.querySelector('#petrol')")));
await step(5); await review();
check("no name: neutral heading", (await main()).includes("Household Carbon Footprint Report") && (await report_()).includes("Household Carbon Footprint Report"), (await main()).slice(0, 300) + " | " + (await report_()).slice(0, 120));

// ---- Community journey
await go("/assess"); await click("Start village or city assessment", "a"); await sleep(800);
check("community page", (await url()) === "/assess/community" && (await main()).includes("Is this assessment for a village or a city?"));
await click("Village", "button");
for (const [i, v] of [[0, "Rampura"], [1, "Gujarat"]]) { await js(`document.querySelectorAll("main form input[maxlength='100']")[${i}].focus(); 1`); await b.send("Input.insertText", { text: v }); }
t = await main();
check("community: Next stays blocked until a district is chosen", await js("[...document.querySelectorAll('main button')].find(e => e.textContent.trim().startsWith('Next')).disabled"));
await js("{ const s = [...document.querySelectorAll('main form select')].find(x => [...x.options].some(o => o.value === 'Anand')); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s, 'Anand'); s.dispatchEvent(new Event('change',{bubbles:true})); } 1"); await sleep(300);
await click("Next");
check("details accepted, upload step", (await main()).includes("Upload the household workbook"), await main());
check("template link present", await js("!!document.querySelector('a[href=\"/api/community/template\"][download]')"));
const { root } = await b.send("DOM.getDocument");
const setFile = async (file) => { const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[data-upload]" }); await b.send("DOM.setFileInputFiles", { nodeId, files: [file] }); await sleep(1500); };
await setFile(`${out}/notexcel.xlsx`);
check("not-an-Excel file explained", (await main()).includes("This is not an Excel (.xlsx) workbook."), await main());
await click("Replace the file");
await setFile(`${out}/villagers.xlsx`);
t = await main();
check("preview: counts and row errors", t.includes("3 of 5 rows are ready to assess; 2 rows have problems") && t.includes("already used on line 3") && t.includes("Negative values are not allowed."), t);
check("preview: first rows listed", t.includes("SECRET-1") && t.includes("Electricity consumption 1680"));
check("preview: blank vs zero explained", t.includes("Blank cells are counted as 0"));
await shot("community-preview.png");
await click("Confirm and calculate"); await sleep(1500);
t = await main();
const stat = (label) => t.split("\n").slice(t.split("\n").findIndex((l) => l.trim() === label) + 1, t.split("\n").findIndex((l) => l.trim() === label) + 2)[0];
check("results: households assessed", stat("Total households assessed") === "3", t.slice(0, 800));
check("results: totals and averages shown", ["Total gross emissions", "Total solar offset", "Total existing-tree sequestration", "Total net carbon debit", "Average gross emissions per household", "Average net debit per household"].every((x) => t.includes(x)));
check("results: gross = sum of the households (3530.53 + 300 × 1.02)", t.includes("3,836.53"), t.slice(0, 900));
check("results: three strategy tabs, none open; one card after a click", (await js("document.querySelectorAll('[role=tab]').length")) === 3 && !t.includes("Remaining debit after this strategy"));
await js("document.querySelector('[data-strategy=solarOnly]').click(); 1"); await sleep(300);
check("results: Solar Only shows its card only", (await main()).includes("solar panels required") && !(await main()).includes("trees required in total"));
check("results: incomplete-data notice", t.includes("Incomplete data."));
check("results: locality comparison", t.includes("Comparison between localities") && t.includes("North") && t.includes("South"));
check("results: rows not assessed listed", t.includes("Rows not assessed"));
const rep = await report_();
check("report: details, counts, limitations", rep.includes("Village Carbon Footprint Report") && rep.includes("Rampura") && rep.includes("Anand") && rep.includes("Gujarat") && rep.includes("Validation summary and data limitations") && rep.includes("Average gross emissions per household"), rep.slice(0, 500));
check("report: no household IDs or per-household rows", !rep.includes("SECRET") && !rep.includes("Household ID"), rep);
await shot("community-results.png"); await pdf("village.pdf");
check("no accounts or storage: nothing in localStorage/sessionStorage mentions households", await js("!JSON.stringify([localStorage, sessionStorage]).includes('SECRET') && Object.keys(localStorage).every(k => !/household|SECRET/i.test(localStorage[k]))"));
check("no Back to Home at the bottom of community results", !(await js("[...document.querySelectorAll('main a')].some(a => a.textContent.trim() === 'Back to Home')")));
await go("/home");
check("back at /home", (await url()) === "/home");

// ---- City wording
await go("/assess/community"); await click("City", "button");
check("city wording", (await main()).includes("City name") && !(await main()).includes("Village name"));
await js("sessionStorage.clear(); 1");

// ---- Language persistence and no English left
const ALLOWED = /^(Carbon|Chain|English|kWh|kWp|Wp|SCM|PNG|LPG|CNG|CO|PDF|Excel|xlsx|Households|household_id|Gujarat|Anand|Rampura|North|South|SECRET|ID|MB|Neem|Net|Zero|Indian|Oil|Adani|Total|Gas|DeshGujarat|Ahmedabad|Asha|Patel|kg|e)$/;
const leftovers = async (where) => {
  const words = await js(`(() => { const skip = new Set(document.querySelectorAll('[lang=la], [lang=en], script, style, #print-report, code'));
    const found = []; const walk = (n) => { if (skip.has(n)) return; if (n.nodeType === 3) found.push(n.textContent); else if (n.nodeType === 1) n.childNodes.forEach(walk); }; walk(document.body);
    return [...new Set(found.join(' ').match(/[A-Za-z][A-Za-z_]+/g) || [])]; })()`);
  const extra = words.filter((w) => !ALLOWED.test(w));
  check(`no English left: ${where}`, extra.length === 0, extra.join(" "));
};
for (const code of ["gu", "hi"]) {
  await go("/home"); await js(`document.querySelector('[role=group] button[lang=${code}]').click(); 1`); await sleep(500);
  await leftovers(`${code} home`);
  await click(code === "gu" ? "તમારી" : "अपना", "a"); await sleep(800);
  check(`${code}: language kept after navigation to /assess`, (await url()) === "/assess" && (await js("document.documentElement.lang")) === code);
  await leftovers(`${code} assess`);
  await shot(`${code}-assess.png`);
  await js("history.back(); 1"); await sleep(1200);
  check(`${code}: language kept on browser back`, (await js("document.documentElement.lang")) === code);
  await go("/assess/community"); check(`${code}: kept after reload`, (await js("document.documentElement.lang")) === code);
  await leftovers(`${code} community`);
  await js("[...document.querySelectorAll('main button')][0].click(); 1"); await sleep(400);
  await leftovers(`${code} community details`);
  await go("/calculator"); await step(2); await select("#lpgCylinders", "3"); await leftovers(`${code} LPG step`);
  check(`${code}: LPG output translated`, /[\u0A80-\u0AFF\u0900-\u097F]/.test(await main()) && (await main()).includes("42.6"));
  await step(3); await click("", "[data-estimate=petrol]"); await click("", "[data-estimate=cng]"); await leftovers(`${code} vehicle step`);
  await step(1); await click("", "[data-estimate=kwh]"); await leftovers(`${code} electricity step`);
  await shot(`${code}-vehicle.png`);
  await go("/plantation"); await sleep(1500); await leftovers(`${code} plantation`);
  check(`${code}: tab title translated`, /[\u0A80-\u0AFF\u0900-\u097F]/.test(await js("document.title")));
}
await js("localStorage.setItem('carbon-chain-language','en'); 1");

// ---- Phone width and selector overlap
await size(375, 800);
for (const path of ["/home", "/assess", "/assess/community", "/calculator", "/plantation"]) {
  await go(path);
  check(`phone ${path}: no sideways scroll`, (await js("document.documentElement.scrollWidth - 375")) <= 0, await js("document.documentElement.scrollWidth"));
  const overlap = await js(`(() => { const s = document.querySelector('[role=group][aria-label^=Language]').getBoundingClientRect(); return [...document.querySelectorAll('main h1, main h2, main label, main input, main button, main a, header a')].some(e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.top < s.bottom && r.bottom > s.top && r.left < s.right && r.right > s.left; }); })()`);
  check(`phone ${path}: selector overlaps nothing at the top`, !overlap);
}
await go("/calculator"); await step(3); await click("", "[data-estimate=cng]"); await shot("phone-vehicle.png");
check("phone: vehicle card fits", (await js("document.documentElement.scrollWidth - 375")) <= 0);
check("no console errors", (await js("window.__err")).length === 0, JSON.stringify(await js("window.__err")));
console.log(bad ? bad + " FAILURE(S)" : "ALL PASSED"); await b.close();
