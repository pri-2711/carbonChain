# Carbon Chain demo video

Final video: `out/carbon-chain-demo.mp4` (1920×1080, 30 fps, 88 seconds, H.264 with AAC audio).

## Method

1. `capture.mjs` drives the running application in headless Edge, checks its figures against the demonstration data, and saves screenshots, the app's own illustrations and its fonts to `assets/`.
2. `stage.html` is the animation timeline. It combines those captures with titles, counters and charts; `window.seek(seconds)` draws any moment.
3. `music.py` synthesises the soundtrack in code. It uses no samples or third-party music.
4. `render.mjs` captures the stage frame by frame and encodes it with ffmpeg.

## Rebuild

Needs Node 22 or later, Edge or Chrome (`BROWSER_PATH` to override), and Python with `numpy` and `imageio-ffmpeg` (or set `FFMPEG`). Run from the project folder:

```
npm run build
npm start                    # keep running, with .env.local set up
node video/capture.mjs       # in a second terminal
python video/music.py
node video/render.mjs        # about 5 minutes
node video/render.mjs --stills 5,48,70   # preview frames only
```

Capturing is needed only when the application changes. Editing text or timing needs only `render.mjs`.

## Timeline

| Seconds | Scene |
|---|---|
| 0–8 | Introduction |
| 8–16 | The problem |
| 16–30 | Calculator, filled in step by step |
| 30–45 | Results, breakdown and net debit |
| 45–65 | Three strategies |
| 65–78 | Tree growth forecast (data pending) |
| 78–88 | Closing |

## Demonstration data

800 kWh, 2 solar panels of 250 Wp, 120 SCM PNG, 12 kg firewood, 15 litres petrol, 12 trees. All other fields blank.

Screen content is captured from the application. Titles, the breakdown chart, the equation and the callout figures are motion graphics drawn for the video.
