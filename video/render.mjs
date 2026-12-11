// Renders stage.html frame by frame into MP4 and adds the music.
//   node video/render.mjs            full video
//   node video/render.mjs --stills 4,12,20    PNG stills at those seconds
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync, existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { launch } from "./cdp.mjs";

const DIR = fileURLToPath(new URL(".", import.meta.url));
const FPS = 30, DURATION = 75;
const stills = process.argv[2] === "--stills" ? process.argv[3].split(",").map(Number) : null;

const b = await launch(9412);
await b.send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await b.send("Page.navigate", { url: pathToFileURL(join(DIR, "stage.html")).href });
for (let i = 0; i < 100 && !(await b.js("document.readyState === 'complete' && !!window.ready")); i++) await new Promise((r) => setTimeout(r, 100));
await b.js("window.ready");
const draw = (t) => b.js(`window.seek(${t}); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))`);

if (stills) {
  for (const t of stills) {
    await draw(t);
    writeFileSync(join(DIR, "out", `still-${t}.png`), Buffer.from((await b.send("Page.captureScreenshot", {})).data, "base64"));
  }
} else {
  const ffmpeg = process.env.FFMPEG ?? execFileSync("python", ["-c", "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())"]).toString().trim();
  const music = join(DIR, "assets/music.wav");
  if (!existsSync(music)) throw new Error("Run: python video/music.py");
  const out = join(DIR, "out/carbon-chain-demo.mp4");
  const enc = spawn(ffmpeg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-i", "-", "-i", music,
    "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-color_range", "tv", "-c:a", "aac", "-b:a", "192k",
    "-af", "loudnorm=I=-18:TP=-2", "-ar", "48000", "-t", String(DURATION), "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((resolve, reject) => enc.on("close", (code) => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve())));
  for (let i = 0; i < FPS * DURATION; i++) {
    await draw(i / FPS);
    const jpg = Buffer.from((await b.send("Page.captureScreenshot", { format: "jpeg", quality: 95 })).data, "base64");
    if (!enc.stdin.write(jpg)) await new Promise((r) => enc.stdin.once("drain", r));
    if (i % 300 === 0) console.log(`frame ${i}/${FPS * DURATION}`);
  }
  enc.stdin.end();
  await done;
  console.log("wrote", out);
}
await b.close();
