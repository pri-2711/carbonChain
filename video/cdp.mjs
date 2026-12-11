// Minimal headless Edge/Chrome driver over the DevTools protocol (no packages needed).
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch(port = 9411) {
  const exe = process.env.BROWSER_PATH ?? [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ].find(existsSync);
  const profile = mkdtempSync(join(tmpdir(), "cc-video-"));
  const proc = spawn(exe, ["--headless=new", "--hide-scrollbars", "--force-color-profile=srgb", "--allow-file-access-from-files",
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"]);
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); } catch {}
  }
  if (!target) throw new Error("Browser did not start");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id) pending.get(m.id)?.(m); });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const n = ++id;
    const timer = setTimeout(() => reject(new Error(`Timed out: ${method}`)), 60000);
    pending.set(n, (m) => { clearTimeout(timer); pending.delete(n); m.error ? reject(new Error(m.error.message)) : resolve(m.result); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const js = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const close = async () => { proc.kill(); await sleep(800); try { rmSync(profile, { recursive: true, force: true }); } catch {} };
  await send("Page.enable");
  await send("Runtime.enable");
  return { send, js, close };
}
