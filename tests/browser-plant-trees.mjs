// Browser check of "Plant trees with an organisation": node tests/browser-plant-trees.mjs http://localhost:3199 <output folder>
// Needs a running production server (live Supabase factors for the household result) and Edge or Chrome.
import { writeFileSync } from "node:fs";
const { launch, sleep } = await import("../video/cdp.mjs");
const base = process.argv[2], out = process.argv[3];
const b = await launch(9494);
let bad = 0; const check = (n, ok, d = "") => { if (!ok) bad++; console.log(ok ? "PASS" : "FAIL", n, ok ? "" : String(d).slice(0, 400)); };
await b.send("Page.enable"); await b.send("Runtime.enable");
// Record every request the page makes, and stand in for the phone's share sheet.
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__shared=[];navigator.share=(d)=>{window.__shared.push(d);return Promise.resolve()};
  {const rf=window.fetch;window.fetch=function(u,i){try{const l=JSON.parse(sessionStorage.getItem('fetch-log')||'[]');l.push({u:String(u&&u.url||u),m:(i&&i.method)||'GET',b:i&&i.body?String(i.body).slice(0,200):''});sessionStorage.setItem('fetch-log',JSON.stringify(l))}catch(e){}return rf.apply(this,arguments)}}` });
const js = (x) => b.js(x);
const size = (w, h) => b.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
const go = async (path) => { await b.send("Page.navigate", { url: base + path }); await sleep(2000); };
const main = () => js("document.querySelector('main').innerText");
const url = () => js("location.pathname + location.search");
const shot = async (name) => { await sleep(300); writeFileSync(`${out}/${name}`, Buffer.from((await b.send("Page.captureScreenshot", { captureBeyondViewport: true })).data, "base64")); };
const click = async (sel) => { await js(`document.querySelector(${JSON.stringify(sel)}).click(); 1`); await sleep(500); };
const typeInto = async (selector, value) => { await js(`{ const el = document.querySelector(${JSON.stringify(selector)}); el.focus(); el.select?.(); } 1`); await b.send("Input.insertText", { text: value }); await sleep(150); };
const setNative = (selector, value, event) => js(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); const proto = el.tagName === 'SELECT' ? HTMLSelectElement : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement; Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })(); 1`).then(() => sleep(150));
const f = (name) => `[data-f=${name}]`;
const englishLeft = (skipSel) => js(`(() => { const skip = [...document.querySelectorAll(${JSON.stringify(skipSel)})]; const found = []; const walk = (n) => { if (skip.includes(n)) return; if (n.nodeType === 3) found.push(n.textContent); else if (n.nodeType === 1) n.childNodes.forEach(walk); }; walk(document.querySelector('main')); return [...new Set(found.join(' ').match(/[A-Za-z][A-Za-z]+/g) || [])]; })()`);

await size(1280, 900);
// ---- 1. Home entry point
await go("/home");
let t = await js("document.querySelector('[data-plant-card]')?.innerText ?? ''");
check("home: card with title, description, Find organisations and a count", t.includes("Plant trees with an organisation") && t.includes("Discover organisations, participate in plantation drives, and keep track of the trees you plant.") && t.includes("Find organisations") && t.includes("0 plantation drives planned"), t);
await click("[data-find-orgs]"); await sleep(800);
check("home: the button opens /plant-trees", (await url()) === "/plant-trees", await url());

// ---- 2. Directory
t = await main();
check("directory: no strategy note without a strategy", !(await js("!!document.querySelector('[data-strategy-note]')")));
check("directory: reminder is shown", t.includes("Please contact the organisation and confirm availability and details before visiting or participating."));
const groups = await js("[...document.querySelectorAll('[data-group]')].map(g => [g.querySelector('h2').textContent, [...g.querySelectorAll('[data-org] h3')].map(h => h.textContent)])");
check("directory: five organisations under the right headings, in order", JSON.stringify(groups) === JSON.stringify([["In and around Rajkot", ["Sadbhavna Vrudhashram"]], ["Across Gujarat", ["Gujarat Forest Department — Social Forestry"]], ["Across India", ["Grow-Trees.com", "SankalpTaru Foundation", "Ek Ped Maa Ke Naam"]]]), JSON.stringify(groups));
const names = (id) => js(`(async () => { document.querySelector('[data-filter=${id}]').click(); await new Promise(r => setTimeout(r, 300)); return [...document.querySelectorAll('[data-org]')].map(o => o.dataset.org).sort(); })()`);
check("filter: All", (await names("all")).length === 5);
check("filter: Saplings", JSON.stringify(await names("saplings")) === '["gujarat-social-forestry"]');
check("filter: Plants for you", JSON.stringify(await names("plants-for-you")) === '["grow-trees","sankalptaru"]');
check("filter: Plantation drives", JSON.stringify(await names("drives")) === '["ek-ped-maa-ke-naam","gujarat-social-forestry","sadbhavna"]');
check("filter: Online tracking", JSON.stringify(await names("tracking")) === '["grow-trees","sankalptaru"]');
check("filter: the pressed filter is marked and shown tags match", await js("document.querySelector('[data-filter=tracking]').getAttribute('aria-pressed') === 'true' && [...document.querySelectorAll('[data-org]')].every(o => o.querySelector('[data-tag=tracking]'))"));
await click("[data-filter=all]");
check("cards show name, type, area, location, activity, tags", await js("(() => { const c = document.querySelector('[data-org=sankalptaru]').innerText; return ['SankalpTaru Foundation','Non-governmental organisation','Area:','Location:','Dehradun','Main activity:','Plants for you','Online tracking'].every(x => c.includes(x)); })()"));
check("no prices anywhere on the directory", !/₹|Rs\.? ?\d|price/i.test(await main()));
await shot("plant-directory.png");

// ---- 3. Profiles
const open = async (id) => { await go(`/plant-trees/organisation?id=${id}`); return main(); };
t = await open("sankalptaru");
check("profile (SankalpTaru): call, website, map, tracking, no email, no WhatsApp", await js("(() => { const q = (s) => document.querySelector(s); return q('[data-call]').getAttribute('href') === 'tel:+917409999111' && q('[data-website]').href.startsWith('https://sankalptaru.org/') && q('[data-map]').getAttribute('href').startsWith('geo:0,0?q=') && !q('[data-email]') && !/WhatsApp/.test(q('#contact').innerText) && !!q('[data-tracking-link]'); })()"), t.slice(0, 400));
check("profile (SankalpTaru): tracking section explains and does not overstate", t.includes("Following your trees") && t.includes("e-Forest link") && t.includes("does not share individual tree growth updates"));
t = await open("gujarat-social-forestry");
check("profile (Gujarat Forest): three phone numbers with labels, email, no tracking section", (await js("document.querySelectorAll('[data-call]').length")) === 3 && t.includes("Gujarat Forest helpline (24 hours)") && (await js("document.querySelector('[data-email]').getAttribute('href')")) === "mailto:apccf.fst.sf@gmail.com" && !t.includes("Following your trees"), t.slice(0, 300));
t = await open("sadbhavna");
check("profile (Sadbhavna): only website and map; no invented phone or email", (await js("!document.querySelector('[data-call]') && !document.querySelector('[data-email]') && !!document.querySelector('[data-website]') && !!document.querySelector('[data-map]')")) && t.includes("Not confirmed"), t.slice(0, 300));
t = await open("ek-ped-maa-ke-naam");
check("profile (Ek Ped Maa Ke Naam): website only, no map (no location), flagged as not fully verified", (await js("!document.querySelector('[data-map]') && !document.querySelector('[data-call]') && !!document.querySelector('[data-website]')")) && t.includes("PIB and USOF pages returned an access error"));
await go("/plant-trees/organisation?id=grow-trees");
check("profile (Grow-Trees): two phones, email, tracking wording is the website's own", (await js("document.querySelectorAll('[data-call]').length")) === 2 && (await main()).includes("Track the impact through Dashboard and Satellite-Based Monitoring"));
await js("document.querySelector('[data-sources] summary').click(); 1"); await sleep(300);
check("profile: collapsible Sources with name, URL and date checked", await js("(() => { const d = document.querySelector('[data-sources]'); return d.open && d.innerText.includes('Date checked: 15 December 2026') && !!d.querySelector('a[href^=\"https://grow-trees.com\"]'); })()"));
await shot("plant-profile.png");
await go("/plant-trees/organisation?id=nobody");
check("profile: unknown organisation shows a clear message", await js("!!document.querySelector('[data-no-org]')"));

// message from a profile
await go("/plant-trees/organisation?id=grow-trees");
await click("[data-write-message]");
const msg = await js("document.querySelector('[data-message]').value");
check("profile: a ready-made editable message addressed to the organisation", msg.startsWith("Hello Grow-Trees.com,") && msg.includes("Carbon Chain"), msg);
await typeInto("[data-message]", "EDITED MESSAGE");
const edited = await js("document.querySelector('[data-message]').value");
const mailHref = await js("document.querySelector('[data-send-email]').getAttribute('href')");
check("profile: the message can be edited and the email link carries the edit and the public address", edited === "EDITED MESSAGE" && decodeURIComponent(mailHref).includes("EDITED MESSAGE") && mailHref.startsWith("mailto:info@grow-trees.com?subject="), mailHref);
await click("[data-share]");
const shared = await js("window.__shared");
check("profile: Share… hands the message to the device's share sheet", shared.length === 1 && shared[0].text === edited, JSON.stringify(shared));
check("profile: WhatsApp share opens wa.me with the message and no phone number", (await js("document.querySelector('[data-share-whatsapp]').getAttribute('href')")) === "https://wa.me/?text=EDITED%20MESSAGE");

// ---- 4. Drives
await go("/plant-trees?tab=drives");
t = await main();
check("drives: reminder, empty state, local-only note", t.includes("Newly planted saplings are not included in your carbon results. Only established trees count, once they have grown and you enter them in the Tree count step.") && !!(await js("!!document.querySelector(\'[data-no-drives]\')")) && t.includes("kept only on this device"));
await click("[data-plan-drive]"); await sleep(600);
check("form: opens", (await url()) === "/plant-trees/drive?new=1");
await click("[data-save-drive]");
check("form: empty form is refused with a clear message", (await js("document.querySelector('[data-error=form]')?.textContent")) === "Enter at least a name, a date, a place or a number of saplings.");
check("form: species has exactly the seven options (plus 'not chosen')", JSON.stringify(await js("[...document.querySelector('[data-f=species]').options].map(o => o.value).filter(Boolean)")) === JSON.stringify(["Neem", "Banyan", "Peepal", "False Ashoka (Mast Tree)", "Mango", "Indian Almond (Badam)", "Date Palm"]));
check("form: organisation lists the five and On our own", JSON.stringify(await js("[...document.querySelector('[data-f=org]').options].map(o => o.textContent)")) === JSON.stringify(["Sadbhavna Vrudhashram", "Gujarat Forest Department — Social Forestry", "Grow-Trees.com", "SankalpTaru Foundation", "Ek Ped Maa Ke Naam", "On our own"]));
check("form: the day field is a calendar date picker", (await js("document.querySelector('[data-f=date]').type")) === "date");
await typeInto(f("name"), "Van Mahotsav"); await setNative(f("date"), "2027-07-05", "input"); await typeInto(f("place"), "Race Course, Rajkot"); await typeInto(f("saplings"), "abc");
await setNative(f("species"), "Peepal", "change"); await setNative(f("org"), "gujarat-social-forestry", "change"); await typeInto(f("notes"), "Bring water");
await click("[data-save-drive]");
check("form: an invalid count is explained and nothing entered is lost", (await js("document.querySelector('[data-error=saplings]')?.textContent")).includes("whole number") && (await js("document.querySelector('[data-f=name]').value")) === "Van Mahotsav" && (await js("document.querySelector('[data-f=notes]').value")) === "Bring water" && (await js("document.querySelector('[data-f=species]').value")) === "Peepal");
await typeInto(f("saplings"), "60");
await click("[data-save-drive]"); await sleep(800);
check("form: a valid drive is saved and its page opens", /^\/plant-trees\/drive\?id=/.test(await url()), await url());
t = await main();
check("detail: shows name, date, place, saplings, species, organisation, status", ["Van Mahotsav", "5 July 2027", "Race Course, Rajkot", "60", "Peepal", "Gujarat Forest Department — Social Forestry", "Planned"].every((x) => t.includes(x)), t.slice(0, 500));
check("detail: carbon reminder shown", t.includes("Newly planted saplings are not included in your carbon results."));
await shot("plant-drive.png");

// edit
await click("[data-change-plan]"); await sleep(500);
check("edit: opens with the saved values", (await js("document.querySelector('[data-f=name]').value")) === "Van Mahotsav" && (await js("document.querySelector('[data-f=saplings]').value")) === "60" && (await js("document.querySelector('[data-f=date]').value")) === "2027-07-05");
await typeInto(f("place"), "Aji Dam, Rajkot");
await click("[data-save-drive]"); await sleep(800);
check("edit: the change is saved", (await main()).includes("Aji Dam, Rajkot") && !(await main()).includes("Race Course"));

// share the plan, send to the organisation
await click("[data-share-plan]");
const plan = await js("document.querySelector('[data-message]').value");
check("share the plan: a ready-made volunteer message with the entered details", plan.startsWith("Hello,") && ["Drive: Van Mahotsav", "Date: 5 July 2027", "Place: Aji Dam, Rajkot", "Saplings: 60", "Species: Peepal", "Notes: Bring water"].every((x) => plan.includes(x)), plan);
await click("[data-share]");
check("share the plan: opens the device share sheet", (await js("window.__shared.length")) === 1 && (await js("window.__shared[0].text")) === plan);
await click("[data-send-to]");
const toOrg = await js("document.querySelector('[data-message]').value");
check("send it to: message addressed to the organisation, email to its public address", toOrg.startsWith("Hello Gujarat Forest Department — Social Forestry,") && (await js("document.querySelector('[data-send-email]').getAttribute('href')")).startsWith("mailto:apccf.fst.sf@gmail.com?subject="), toOrg);

// ---- 5. After the drive
await click("[data-mark-planted]"); // count is prefilled with the planned 60, date with today
check("after: marking planted records the planted count and date", (await js("document.querySelector('[data-planted-summary]')?.textContent ?? ''")).startsWith("60 saplings planted on"), await main());
check("after: status shows Planted", (await js("document.querySelector('[data-status]').dataset.status")) === "planted");
await click("[data-back-to-planned]");
check("back to planned: returns to planned and keeps the planting record", (await js("document.querySelector('[data-status]').dataset.status")) === "planned" && !!(await js("!!document.querySelector(\'[data-earlier-record]\')")) && (await main()).includes("Aji Dam"));
await typeInto(f("plantedCount"), "70");
await click("[data-mark-planted]");
check("after: more planted than planned shows a warning and does not save yet", !!(await js("!!document.querySelector(\'[data-warn-more]\')")) && (await js("document.querySelector('[data-status]').dataset.status")) === "planned");
await typeInto(f("plantedCount"), "40");
await click("[data-mark-planted]");
check("after: 40 planted is saved", (await js("document.querySelector('[data-planted-summary]')?.textContent ?? ''")).startsWith("40 saplings planted"));
// survival checks
await typeInto(f("alive"), "45");
await click("[data-add-check]");
check("survival: more alive than planted is refused", (await js("document.querySelector('[data-error=alive]')?.textContent")) === "Alive cannot be more than the number planted." && (await js("document.querySelectorAll('[data-check]').length")) === 0);
await typeInto(f("alive"), "36"); await setNative(f("checkDate"), "2020-01-01", "input"); await click("[data-add-check]");
check("survival: a check before the planting date is refused", (await js("document.querySelector('[data-error=date]')?.textContent")).includes("before the planting date"));
await setNative(f("checkDate"), "2099-06-01", "input"); await click("[data-add-check]");
await typeInto(f("alive"), "30"); await setNative(f("checkDate"), "2099-03-01", "input"); await click("[data-add-check]");
const listed = await js("[...document.querySelectorAll('[data-check]')].map(c => c.innerText.split('\\n')[0])");
check("survival: checks are listed oldest to newest with percentages", listed.length === 2 && listed[0].includes("30 alive") && listed[0].includes("75%") && listed[1].includes("36 alive") && listed[1].includes("90%"), JSON.stringify(listed));
check("survival: latest check shows number alive and percentage of those planted", (await js("document.querySelector('[data-latest-alive]').textContent")) === "36 alive" && (await js("document.querySelector('[data-latest-percent]').textContent")) === "90%");
check("survival: status shows Alive at last check", (await js("document.querySelector('[data-status]').dataset.status")) === "alive");
await click("[data-remove-check]");
check("survival: removing asks first", !!(await js("!!document.querySelector(\'[data-confirm-overlay]\')")));
await click("[data-confirm-cancel]");
check("survival: cancel keeps both checks", (await js("document.querySelectorAll('[data-check]').length")) === 2 && !(await js("!!document.querySelector(\'[data-confirm-overlay]\')")));
await js("document.querySelectorAll('[data-remove-check]')[0].click(); 1"); await sleep(300); await click("[data-confirm-yes]");
check("survival: confirming removes that check only", (await js("document.querySelectorAll('[data-check]').length")) === 1);
await shot("plant-after.png");

// ---- 6. Persistence, listing and delete
await js("location.reload(); 1"); await sleep(2200);
check("persistence: the drive and its records are still there after a refresh", (await main()).includes("Van Mahotsav") && (await js("document.querySelector('[data-planted-summary]')?.textContent.startsWith('40 saplings')")));
check("storage: held in this browser's localStorage", await js("JSON.parse(localStorage.getItem('carbon-chain-plantation-drives')).length === 1"));
await go("/plant-trees/drive?new=1&org=sankalptaru");
check("organisation page 'Plan a drive' preselects the organisation", (await js("document.querySelector('[data-f=org]').value")) === "sankalptaru");
await typeInto(f("name"), "Second drive"); await click("[data-save-drive]"); await sleep(800);
await go("/plant-trees?tab=drives");
const order = await js("[...document.querySelectorAll('[data-drive]')].map(a => a.innerText.split('\\n')[0])");
check("list: newest first, with status text", order[0] === "Second drive" && order[1] === "Van Mahotsav" && (await main()).includes("Alive at last check") && (await main()).includes("Planned"), JSON.stringify(order));
await go("/home");
check("home: the count follows the saved drives", (await js("document.querySelector('[data-drive-count]').textContent")).startsWith("2 plantation drives planned"));
await go("/plant-trees?tab=drives");
await click("[data-drive]"); await sleep(800);
await click("[data-delete-drive]");
check("delete: asks for confirmation and deletes nothing yet", !!(await js("!!document.querySelector(\'[data-confirm-overlay]\')")) && (await js("JSON.parse(localStorage.getItem('carbon-chain-plantation-drives')).length")) === 2);
await click("[data-confirm-cancel]");
check("delete: cancel keeps the drive", (await js("JSON.parse(localStorage.getItem('carbon-chain-plantation-drives')).length")) === 2);
await click("[data-delete-drive]"); await click("[data-confirm-yes]"); await sleep(900);
check("delete: confirming removes only that drive and returns to the list", (await url()).startsWith("/plant-trees?tab=drives") && (await js("JSON.parse(localStorage.getItem('carbon-chain-plantation-drives')).length")) === 1);

// ---- 7. Damaged storage
await js("localStorage.setItem('carbon-chain-plantation-drives', '{broken'); 1");
await go("/plant-trees?tab=drives");
check("storage: damaged data does not crash the page and is explained", (await main()).includes("Plan a drive") && !!(await js("!!document.querySelector(\'[data-storage-warning]\')")));
await js("localStorage.removeItem('carbon-chain-plantation-drives'); 1");

// ---- 8. Nothing goes to a server
const log = await js("JSON.parse(sessionStorage.getItem('fetch-log') || '[]')");
check("privacy: no POST and no /api call was made while using the feature", log.every((r) => r.m === "GET" && !r.u.includes("/api/")), JSON.stringify(log.filter((r) => r.m !== "GET" || r.u.includes("/api/"))));
check("privacy: no request carries a drive name or place", !JSON.stringify(log).match(/Van%20Mahotsav|Van Mahotsav|Aji|Second/));

// ---- 9. Results entry points and carbon separation
await go("/home");
const made = await js(`(async () => { const values = { kwh: '1500', lpg: '8', petrol: '10' }; const r = await fetch('/api/calculate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values }) }); const result = await r.json(); sessionStorage.setItem('carbon-chain-results', JSON.stringify({ values, autoFilled: [], result, extras: {} })); sessionStorage.setItem('carbon-chain-profile', JSON.stringify({ name: '', state: 'Gujarat', district: 'Vadodara', city: 'Vadodara', settlement: { type: 'urban', basis: 'district' } })); return { trees: result.recommendations.treesOnly.count, combined: result.recommendations.combined.trees.count, net: result.net, gross: result.gross, seq: result.sequestration }; })()`);
check("results: the server result has tree requirements to hand over", made.trees > 0 && made.combined > 0, JSON.stringify(made));
await go("/calculator?results=1");
await js("document.querySelector('[data-strategy=treesOnly]').click(); 1"); await sleep(400);
check("results: Trees Only shows 'Plant with an organisation'", (await js("document.querySelectorAll('[role=tabpanel]:not([hidden]) [data-plant-with]').length")) === 1);
await js("document.querySelector('[role=tabpanel]:not([hidden]) [data-plant-with]').click(); 1"); await sleep(1500);
t = await main();
check("results → Trees Only: opens the page with the strategy's established-tree number", (await url()).startsWith(`/plant-trees?trees=${made.trees}`) && t.includes(`you need ${made.trees.toLocaleString("en-US")} established trees. Newly planted saplings count only after they have grown and you enter them in the Tree count step.`), `${await url()} ${t.slice(0, 300)}`);
await go("/calculator?results=1");
await js("document.querySelector('[data-strategy=combined]').click(); 1"); await sleep(400);
check("results: the tree half of Solar + Trees has the button, once", (await js("document.querySelectorAll('[role=tabpanel]:not([hidden]) [data-plant-with]').length")) === 1);
await js("document.querySelector('[role=tabpanel]:not([hidden]) [data-plant-with]').click(); 1"); await sleep(1500);
t = await main();
check("results → Solar + Trees: opens with the combined plan's tree number", (await url()).startsWith(`/plant-trees?trees=${made.combined}`) && t.includes(`you need ${made.combined.toLocaleString("en-US")} established trees`), `${await url()} ${t.slice(0, 300)}`);
// carbon separation: a planted drive changes nothing in the household result
await js(`localStorage.setItem('carbon-chain-plantation-drives', JSON.stringify([{ id: 'x1', name: 'Big', date: '', place: '', saplings: 5000, species: 'Neem', org: 'own', notes: '', createdAt: 1, planted: true, plantedCount: 5000, plantedDate: '2026-12-01', checks: [{ id: 'c1', alive: 5000, date: '2026-12-10' }] }])); 1`);
const after = await js(`(async () => { const s = JSON.parse(sessionStorage.getItem('carbon-chain-results')); const r = await (await fetch('/api/calculate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ values: s.values }) })).json(); return { net: r.net, gross: r.gross, trees: r.recommendations.treesOnly.count, seq: r.sequestration }; })()`);
check("separation: 5,000 planted saplings change no carbon figure, requirement or the Tree count", after.net === made.net && after.gross === made.gross && after.trees === made.trees && JSON.stringify(after.seq) === JSON.stringify(made.seq));
await go("/calculator?results=1");
check("separation: the results page is unchanged by drives", (await main()).includes("Your path to Net Zero") && !(await main()).includes("5,000"));

// ---- 10. Mobile and languages
await size(390, 800);
await go("/plant-trees");
check("mobile: no sideways scroll on the directory", await js("document.documentElement.scrollWidth <= innerWidth"));
await go("/plant-trees/organisation?id=gujarat-social-forestry");
check("mobile: no sideways scroll on a profile", await js("document.documentElement.scrollWidth <= innerWidth"));
await shot("plant-mobile-profile.png");
await go("/plant-trees/drive?new=1");
check("mobile: no sideways scroll on the form", await js("document.documentElement.scrollWidth <= innerWidth"));
await size(1280, 900);
for (const code of ["gu", "hi"]) {
  await go("/plant-trees");
  await js(`document.querySelector('[role=group] button[lang=${code}]').click(); 1`); await sleep(500);
  const left = await englishLeft("[lang=en], script, style");
  check(`${code}: directory page is translated (only organisation facts stay English)`, left.length === 0, left.join(" "));
  await go("/plant-trees?tab=drives"); await click("[data-plan-drive]"); await sleep(600);
  const formLeft = await englishLeft("[lang=en], option, script, style");
  check(`${code}: drive form is translated`, formLeft.length === 0, formLeft.join(" "));
  check(`${code}: species names are translated`, /[઀-૿ऀ-ॿ]/.test(await js("document.querySelector('[data-f=species]').options[3].textContent")));
}
await js("localStorage.setItem('carbon-chain-language','en'); localStorage.removeItem('carbon-chain-plantation-drives'); 1");
await b.close();
console.log(bad ? `${bad} FAILURE(S)` : "ALL PASSED");
process.exit(bad ? 1 : 0);
