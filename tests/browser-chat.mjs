// Browser check of the Carbon Chain AI chat widget: node tests/browser-chat.mjs <web url> <output folder> [unavailable web url]
// Needs a production server and the chatbot backend (real answers), and Edge or Chrome.
// The optional third address is a second web server whose CARBON_CHAIN_AI_API_URL points at nothing
// (checks the "backend stopped" message without stopping the real backend).
import { writeFileSync } from "node:fs";
const { launch, sleep } = await import("../video/cdp.mjs");
const base = process.argv[2], out = process.argv[3], down = process.argv[4];
const b = await launch(9496);
let bad = 0; const check = (n, ok, d = "") => { if (!ok) bad++; console.log(ok ? "PASS" : "FAIL", n, ok ? "" : String(d).slice(0, 400)); };
await b.send("Page.enable"); await b.send("Runtime.enable");
// Records each /api/chat request body; window.__stub (set by a check) answers instead of the network.
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__bodies=[];window.__calls=[];window.__stub=null;
  {const rf=window.fetch;window.fetch=function(u,i){const s=String(u&&u.url||u);window.__calls.push(s);
  if(s.includes('/api/chat')){window.__bodies.push(JSON.parse(i.body));if(window.__stub){const st=window.__stub;return Promise.resolve(new Response(st.body,{status:st.status,headers:st.headers||{}}))}}
  return rf.apply(this,arguments)}}` });
const js = (x) => b.js(x);
const size = (w, h) => b.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
const go = async (url) => { await b.send("Page.navigate", { url }); await sleep(2000); };
const shot = async (name) => { await sleep(300); writeFileSync(`${out}/${name}`, Buffer.from((await b.send("Page.captureScreenshot")).data, "base64")); };
const panel = () => js("document.querySelector('[role=dialog]')?.innerText ?? ''");
const log = () => js("document.querySelector('[role=log]')?.innerText ?? ''");
const type = async (value) => { await js("{ const el = document.querySelector('[role=dialog] textarea'); el.focus(); el.select(); } 1"); await b.send("Input.insertText", { text: value }); await sleep(150); };
const send = async () => { await js("document.querySelector('[role=dialog] button[type=submit]').click(); 1"); await sleep(300); };
const waitFor = async (cond, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await js(cond)) return true; await sleep(400); } return false; };
const bubbles = (role) => js(`[...document.querySelectorAll('[role=log] > div')].filter(d => d.classList.contains(${JSON.stringify(role === "user" ? "justify-end" : "justify-start")})).map(d => d.innerText)`);
const open = async () => { await js("document.querySelector('button[aria-label=\"Chat with Carbon Chain AI\"]').click(); 1"); await sleep(400); };
const REFUSAL = "I'm Carbon Chain AI, your assistant for understanding household carbon footprints, emissions, sustainability and Net Zero solutions. I can help you with questions related to these topics. Please ask me something about your carbon footprint.";

await size(1280, 900);
await go(base + "/home");
check("button: on the page, labelled, closed", await js("(() => { const b = document.querySelector('button[aria-label=\"Chat with Carbon Chain AI\"]'); return !!b && b.getAttribute('aria-label') === 'Chat with Carbon Chain AI' && b.getAttribute('aria-expanded') === 'false' && !document.querySelector('[role=dialog]'); })()"));
check("button: fixed at the bottom right", await js("(() => { const r = document.querySelector('button[aria-label=\"Chat with Carbon Chain AI\"]').getBoundingClientRect(); return r.right > innerWidth - 40 && r.bottom > innerHeight - 40; })()"));
await open();
check("panel: opens as a dialog and the text box has focus", await js("!!document.querySelector('[role=dialog]') && document.activeElement === document.querySelector('[role=dialog] textarea')"));
check("panel: 1,000 character limit and a disabled Send while empty", await js("document.querySelector('[role=dialog] textarea').maxLength === 1000 && document.querySelector('[role=dialog] button[type=submit]').disabled"));
await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 }); await sleep(300);
check("Escape closes the panel and focus returns to the button", await js("!document.querySelector('[role=dialog]') && document.activeElement === document.querySelector('button[aria-label=\"Chat with Carbon Chain AI\"]')"));
await open();

// ---- real backend: a carbon question, then an unrelated one
await type("How can I reduce emissions from cooking?"); await send();
check("thinking state shown and Send disabled while waiting", await js("!!document.querySelector('[role=status]') && document.querySelector('[role=dialog] button[type=submit]').disabled") || (await bubbles("assistant")).length > 0);
check("carbon question gets a reply", await waitFor("document.querySelectorAll('[role=log] > div.justify-start').length > 0"), await log());
const answer = (await bubbles("assistant"))[0] ?? "";
check("the answer is a real answer, not the refusal", answer.length > 40 && answer !== REFUSAL, answer);
await shot("chat-answer.png");
let body = await js("window.__bodies[0]");
check("request: exactly message, history, conversationId, client", JSON.stringify(Object.keys(body).sort()) === JSON.stringify(["client", "conversationId", "history", "message"]), JSON.stringify(Object.keys(body)));
check("request: client and empty first history, no calculations", JSON.stringify(body.client) === JSON.stringify({ app: "carbon-chain-web", platform: "web", version: "1.0.0" }) && body.history.length === 0 && !("calculations" in body));
await type("write me a poem"); await send();
check("unrelated question is refused", await waitFor("document.querySelectorAll('[role=log] > div.justify-start').length > 1"));
check("the refusal is shown exactly as received", (await bubbles("assistant"))[1] === REFUSAL, (await bubbles("assistant"))[1]);
body = await js("window.__bodies[1]");
check("second request carries the delivered turns as history", body.history.length === 2 && body.history[0].role === "user" && body.history[1].role === "assistant" && body.history[1].content === answer && body.conversationId === (await js("window.__bodies[0].conversationId")), JSON.stringify(body.history).slice(0, 200));
await shot("chat-refusal.png");
check("only this app's /api/chat is called (no direct backend call)", await js("window.__calls.every(u => u === '/api/chat' || u.startsWith('/_next') || u.includes('/api/') === false || u.endsWith('/api/chat'))") && !(await js("window.__calls.some(u => u.includes('3001'))")));

// ---- plain text and error wording (the answers are stubbed here)
await js("document.querySelector('button[aria-label=\"New conversation\"], [role=dialog] header button').click(); 1"); await sleep(300);
await js(`window.__stub = { status: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reply: '<b>bold</b> **star**\\nsecond line <img src=x onerror=window.__xss=1>', type: 'answer' }) }; 1`);
await type("hello"); await send(); await waitFor("document.querySelectorAll('[role=log] > div.justify-start').length > 0", 5000);
check("reply is plain text: no HTML or Markdown rendered, line break kept", await js("(() => { const p = document.querySelector('[role=log] > div.justify-start p'); return !!p && p.textContent === '<b>bold</b> **star**\\nsecond line <img src=x onerror=window.__xss=1>' && !p.querySelector('b,img') && !window.__xss && getComputedStyle(p).whiteSpace === 'pre-wrap'; })()"));
const failure = async (status, headers, text) => {
  await js("document.querySelector('[role=dialog] header button').click(); 1"); await sleep(300);
  await js(`window.__stub = { status: ${status}, headers: ${JSON.stringify({ "Content-Type": "application/json", ...headers })}, body: JSON.stringify({ error: { code: 'x', message: 'SERVER-DETAIL-NEVER-SHOWN' } }) }; 1`);
  await type(text); await send(); await sleep(700);
  return await panel();
};
let p = await failure(400, {}, "bad one");
check("400: the app's own message, never the server's, and the text is kept", p.includes("This message could not be sent. Try rephrasing it or making it shorter.") && !p.includes("SERVER-DETAIL") && (await js("document.querySelector('[role=dialog] textarea').value")) === "bad one", p);
p = await failure(413, {}, "big one");
check("413: same message", p.includes("This message could not be sent. Try rephrasing it or making it shorter."), p);
p = await failure(429, { "Retry-After": "4" }, "many");
check("429: waiting message with a countdown, Try again disabled", p.includes("Too many messages in a short time. Please wait a moment and try again.") && /Try again in [1-4] s/.test(p) && await js("[...document.querySelectorAll('[role=alert] button')][0].disabled") && await js("document.querySelector('[role=dialog] button[type=submit]').disabled"), p);
await shot("chat-429.png");
await sleep(4500);
check("429: Try again is available after Retry-After", await js("(() => { const b = document.querySelector('[role=alert] button'); return !!b && !b.disabled && b.innerText === 'Try again'; })()"), await panel());
p = await failure(503, {}, "down");
check("503: the 'having trouble' message, never the server's", p.includes("Carbon Chain AI is having trouble right now. Please try again.") && !p.includes("SERVER-DETAIL") && p.includes("Try again"), p);
await js(`window.__stub = { status: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reply: 'Back again.', type: 'answer' }) }; 1`);
await js("document.querySelector('[role=alert] button').click(); 1"); await sleep(800);
check("Try again resends and the failed message is not duplicated or kept in history", (await bubbles("user")).filter((m) => m === "down").length === 1 && (await bubbles("assistant")).includes("Back again."), await log());
check("failed messages never reach history", await js("(() => { const last = window.__bodies[window.__bodies.length - 1]; return last.history.every(h => h.content !== 'bad one' && h.content !== 'many'); })()"));
await js("window.__stub = { status: 200, headers: {}, body: 'not json' }; 1");
await js("document.querySelector('[role=dialog] header button').click(); 1"); await sleep(300);
await type("x"); await send(); await sleep(600);
check("unreadable reply: the app's own message", (await panel()).includes("Carbon Chain AI sent a reply the app could not read. Please try again."), await panel());
await js("window.fetch = () => Promise.reject(new TypeError('network')); 1");
await js("document.querySelector('[role=alert] button').click(); 1"); await sleep(600);
check("network error: the connection message", (await panel()).includes("Could not reach Carbon Chain AI. Check your internet connection and try again."), await panel());

// ---- phone width
await go(base + "/calculator"); await size(390, 800); await go(base + "/calculator");
await open();
check("phone: panel and button inside the screen, no sideways scrolling", await js("(() => { const r = document.querySelector('[role=dialog]').getBoundingClientRect(); const bt = document.querySelector('button[aria-label=\"Chat with Carbon Chain AI\"]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && bt.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; })()"));
await shot("chat-phone.png");
check("phone: text box and Send reachable", await js("(() => { const r = document.querySelector('[role=dialog] button[type=submit]').getBoundingClientRect(); return r.bottom <= innerHeight && r.width >= 44; })()"));

// ---- Gujarati, Hindi
for (const [code, label] of [["gu", "કાર્બન ચેઇન AI સાથે ચેટ કરો"], ["hi", "कार्बन चेन AI से चैट करें"]]) {
  await js(`localStorage.setItem('carbon-chain-language', '${code}'); 1`); await go(base + "/home");
  check(`${code}: the button label is translated`, (await js("document.querySelector('button.chat-fab').getAttribute('aria-label')")) === label);
}
await js("localStorage.removeItem('carbon-chain-language'); 1");

// ---- backend unavailable (a second web server pointing at nothing)
if (down) {
  await size(1280, 900); await go(down + "/home"); await open();
  await type("What is a carbon footprint?"); await send(); await sleep(2500);
  p = await panel();
  check("backend unavailable: the 'having trouble' message and Try again", p.includes("Carbon Chain AI is having trouble right now. Please try again.") && p.includes("Try again"), p);
  await shot("chat-unavailable.png");
  const code = await js("fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{\"message\":\"hi\"}' }).then(r => r.status)");
  check("backend unavailable: the route answers 503", code === 503, code);
}
await b.close();
console.log(bad ? `${bad} FAILED` : "ALL PASSED"); process.exit(bad ? 1 : 0);
