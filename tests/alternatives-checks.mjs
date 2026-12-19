// Shared browser checks for the Algae and Basalt flowcharts under "Your path to Net Zero".
// Used by browser-journey.mjs (household) and browser-model.mjs (village or city).
export async function checkAlternatives({ js, sleep, check, label, shot, send }) {
  const sel = (k) => `document.querySelector('[data-alternative=${k}]')`;
  const inFlow = (expr) => js(`(() => { const f = document.querySelector('[data-alt-flow]'); return ${expr}; })()`);
  const hasDevanagari = (s) => /[ऀ-ॿ]/.test(s), hasGujarati = (s) => /[઀-૿]/.test(s);
  const strategyBefore = await js("document.querySelector('[data-strategy=treesOnly]').getAttribute('aria-selected') + document.querySelector('[data-strategy=combined]').getAttribute('aria-selected')");

  check(`${label}: Algae and Basalt buttons sit beneath the three strategies`, await js("(() => { const a = document.querySelector('[data-alternative=algae]'), b = document.querySelector('[data-alternative=basalt]'), c = document.querySelector('[data-strategy=combined]'); return !!a && !!b && a.getBoundingClientRect().top > c.getBoundingClientRect().bottom - 1 && [...document.querySelectorAll('[data-strategy]')].length === 5; })()"));
  for (const kind of ["algae", "basalt"]) {
    await js(`${sel(kind)}.click(); 1`); await sleep(500);
    const steps = await js("document.querySelectorAll('[data-flow-step]').length");
    check(`${label}/${kind}: flowchart shows 8 steps, each with its own flat illustration`, steps === 8 && (await js("[...document.querySelectorAll('[data-flow-step] svg')].length")) === 8);
    const warn = await inFlow("f.querySelector('[role=note]').innerText");
    check(`${label}/${kind}: safety caveat shown`, kind === "algae" ? /Never drink, seal tightly or release outdoors/.test(warn) && /not verified net-zero/.test(warn) : /Use tested rock and expert advice/.test(warn) && /varies/.test(warn) && /transport/.test(warn), warn);
    check(`${label}/${kind}: the three strategy cards are hidden while the flowchart is open`, !(await js("document.querySelector('[role=tabpanel]:not([hidden])')?.innerText.includes('Remaining debit after this strategy') ?? false")));
    await shot(`${label}-${kind}-flow.png`);

    // every step opens a floating panel with explanation, procedure and precautions
    let allOpen = true, allImg = true;
    for (let n = 1; n <= 8; n++) {
      await js(`document.querySelector('[data-flow-step="${n}"]').click(); 1`); await sleep(250);
      const p = await js("(() => { const d = document.querySelector('[data-step-panel]'); return d ? { text: d.innerText, h: d.querySelectorAll('h4').length, li: d.querySelectorAll('li').length, imgs: d.querySelectorAll('svg').length, pos: getComputedStyle(d.parentElement).position } : null; })()");
      if (!p || p.h !== 2 || p.li < 2 || p.pos !== "fixed") allOpen = false;
      if (p && p.imgs < 1) allImg = false;
    }
    check(`${label}/${kind}: all 8 steps open a floating panel with procedure and precautions`, allOpen);
    check(`${label}/${kind}: each panel shows the step illustration`, allImg);
    await js("document.querySelector('[data-step-close]').click(); 1"); await sleep(250);
    check(`${label}/${kind}: close button hides the panel`, !(await js("!!document.querySelector('[data-step-panel]')")));

    // navigation
    await js("document.querySelector('[data-flow-step=\"1\"]').click(); 1"); await sleep(250);
    check(`${label}/${kind}: Previous is disabled on step 1`, await js("document.querySelector('[data-step-prev]').disabled"));
    await js("document.querySelector('[data-step-next]').click(); 1"); await sleep(200);
    check(`${label}/${kind}: Next goes to step 2`, (await js("document.querySelector('[data-step-panel] header').innerText")).includes("Step 2 of 8"));
    await js("document.querySelector('[data-step-prev]').click(); 1"); await sleep(200);
    check(`${label}/${kind}: Previous goes back to step 1`, (await js("document.querySelector('[data-step-panel] header').innerText")).includes("Step 1 of 8"));
    await js("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); 1"); await sleep(250);
    check(`${label}/${kind}: Escape closes the panel`, !(await js("!!document.querySelector('[data-step-panel]')")));
    await js("document.querySelector('[data-flow-step=\"8\"]').click(); 1"); await sleep(250);
    check(`${label}/${kind}: Next is disabled on step 8`, await js("document.querySelector('[data-step-next]').disabled"));
    await shot(`${label}-${kind}-panel.png`);
    await js("document.querySelector('[data-step-close]').click(); 1"); await sleep(250);

    // languages: titles, panel text and buttons change, with no English left over and no mixed scripts
    const en = await inFlow("f.innerText");
    for (const [code, bad, good] of [["gu", hasDevanagari, hasGujarati], ["hi", hasGujarati, hasDevanagari]]) {
      await js(`document.querySelector('[role=group][aria-label^=Language] button[lang=${code}]').click(); 1`); await sleep(500);
      const flow = await inFlow("f.innerText");
      check(`${label}/${kind}/${code}: flowchart text is translated, with no mixed scripts`, good(flow) && !bad(flow) && flow !== en, flow.slice(0, 200));
      check(`${label}/${kind}/${code}: Close flowchart button is translated`, !(await inFlow("f.querySelector('[data-alt-close]').innerText")).includes("Close flowchart"));
      await js("document.querySelector('[data-flow-step=\"3\"]').click(); 1"); await sleep(250);
      const panel = await js("document.querySelector('[data-step-panel]').innerText");
      check(`${label}/${kind}/${code}: panel (heading, explanation, procedure, precautions, buttons) is translated`, good(panel) && !bad(panel) && !/Procedure|Precautions|Previous step|Next step|Step 3 of/.test(panel), panel.slice(0, 300));
      if (code === "hi") await shot(`${label}-${kind}-hi-panel.png`);
      await js("document.querySelector('[data-step-close]').click(); 1"); await sleep(200);
    }
    await js("document.querySelector('[role=group][aria-label^=Language] button[lang=en]').click(); 1"); await sleep(400);
    await js("document.querySelector('[data-alt-close]').click(); 1"); await sleep(300);
    check(`${label}/${kind}: closing the flowchart returns to the strategies`, !(await js("!!document.querySelector('[data-alt-flow]')")) && (await js("[...document.querySelectorAll('[data-strategy]')].length")) === 5);
  }
  if (send) await checkPanelScroll({ js, sleep, check, label, shot, send });
  check(`${label}: the three strategies and their selection are untouched`, (await js("document.querySelector('[data-strategy=treesOnly]').getAttribute('aria-selected') + document.querySelector('[data-strategy=combined]').getAttribute('aria-selected')")) === strategyBefore);
}

// Real input events (not scrollTop assignments): mouse wheel / touchpad scroll and touch drag, on a short laptop and a phone.
async function checkPanelScroll({ js, sleep, check, label, shot, send }) {
  const info = () => js("(() => { const d = document.querySelector('[data-step-panel]'); const r = d.getBoundingClientRect(); const h = d.querySelector('header').getBoundingClientRect(); return { top: d.scrollTop, max: d.scrollHeight - d.clientHeight, h: r.height, vh: innerHeight, cx: r.left + r.width / 2, cy: r.top + r.height / 2, hy: h.top + h.height / 2, hx: h.left + 40, winY: scrollY, htmlOv: getComputedStyle(document.documentElement).overflow, closeVisible: (() => { const c = d.querySelector('[data-step-close]').getBoundingClientRect(); return c.top >= r.top && c.bottom <= r.bottom; })() }; })()");
  const sizes = [["laptop", 1280, 460, false], ["phone", 390, 640, true]];
  for (const [name, w, h, mobile] of sizes) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
    await send("Emulation.setTouchEmulationEnabled", { enabled: mobile });
    for (const kind of ["algae", "basalt"]) {
      await js(`document.querySelector('[data-alternative=${kind}]').click(); 1`); await sleep(400);
      await js("document.querySelector('[data-flow-step=\"8\"]').scrollIntoView({ block: 'center' }); 1"); await sleep(200);
      await js("document.querySelector('[data-flow-step=\"3\"]').click(); 1"); await sleep(400);
      let i = await info();
      const winBefore = i.winY;
      check(`${label}/${kind}/${name}: panel fits the viewport and has overflowing content`, i.h <= i.vh * 0.9 + 1 && i.max > 20, JSON.stringify(i));
      check(`${label}/${kind}/${name}: the overlay covers exactly the viewport (not laid out inside the page)`, await js("(() => { const r = document.querySelector('[data-step-overlay]').getBoundingClientRect(); return r.top === 0 && r.left === 0 && r.width === innerWidth && r.height === innerHeight; })()"));
      check(`${label}/${kind}/${name}: only one scroll container inside the panel`, await js("[...document.querySelector('[data-step-panel]').querySelectorAll('*')].filter(e => ['auto','scroll'].includes(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).length === 0"));
      if (!mobile) {
        // touchpad / wheel: over the body, then over the header
        await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: i.cx, y: i.cy, deltaX: 0, deltaY: 120 }); await sleep(300);
        let j = await info();
        check(`${label}/${kind}/${name}: wheel / touchpad over the content scrolls the panel`, j.top > 0, JSON.stringify(j));
        await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: i.hx, y: i.hy, deltaX: 0, deltaY: 600 }); await sleep(400);
        j = await info();
        check(`${label}/${kind}/${name}: wheel over the header also scrolls, reaching the bottom`, Math.abs(j.top - j.max) <= 2 && j.winY === winBefore, JSON.stringify(j));
        check(`${label}/${kind}/${name}: header and close button stay visible while scrolled`, j.closeVisible);
        await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: i.cx, y: i.cy, deltaX: 0, deltaY: -2000 }); await sleep(400);
        check(`${label}/${kind}/${name}: scrolling back up reaches the top`, (await info()).top === 0);
        await js("document.querySelector('[data-step-panel]').focus(); 1");
        await send("Input.dispatchKeyEvent", { type: "keyDown", key: "PageDown", code: "PageDown", windowsVirtualKeyCode: 34 }); await sleep(400);
        check(`${label}/${kind}/${name}: keyboard (Page Down) scrolls the panel`, (await info()).top > 0);
      } else {
        const drag = async (y0, y1) => {
          await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: i.cx, y: y0 }] });
          for (let k = 1; k <= 10; k++) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: i.cx, y: y0 + ((y1 - y0) * k) / 10 }] }); await sleep(16); }
          await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(500);
        };
        await drag(i.cy + 150, i.cy - 150);
        let j = await info();
        check(`${label}/${kind}/${name}: touch drag scrolls the panel`, j.top > 0 && j.winY === winBefore, JSON.stringify(j));
        for (let k = 0; k < 4; k++) await drag(i.cy + 150, i.cy - 150);
        j = await info();
        check(`${label}/${kind}/${name}: touch reaches the bottom; header and close button stay visible`, Math.abs(j.top - j.max) <= 3 && j.closeVisible, JSON.stringify(j));
      }
      check(`${label}/${kind}/${name}: the page behind did not scroll`, (await info()).winY === winBefore);
      await shot(`${label}-${kind}-${name}-scrolled.png`);
      await js("document.querySelector('[data-step-close]').click(); 1"); await sleep(300);
      check(`${label}/${kind}/${name}: page scrolling is restored after closing`, (await js("getComputedStyle(document.documentElement).overflow")) !== "hidden" && !(await js("!!document.querySelector('[data-step-panel]')")));
      await js("document.querySelector('[data-alt-close]').click(); 1"); await sleep(300);
    }
  }
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
}
