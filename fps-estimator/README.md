# FPScope — PC Game FPS Estimator

FPScope is a small, beginner-friendly website that estimates the FPS a PC will get in a game. Pick a game, CPU, GPU, RAM, resolution and graphics setting; it shows:

- an estimated FPS **range** (for example, `70–86 FPS`)
- a **rating**: Unplayable, Playable, Smooth or Very smooth
- the **bottleneck**: CPU or GPU
- a short, data-driven **upgrade suggestion**

It is plain HTML, CSS and JavaScript with no backend, no build step, no framework and no external libraries. All editable numbers live in **`data/estimator-data.json`**.

> **Important:** every CPU/GPU score, reference FPS limit, factor and result is a **placeholder** for demonstration. None of it is a measured benchmark. See [Verify the placeholder numbers](#4-verify-the-placeholder-numbers).

---

## 1. Run it on your PC

Project folder: `C:\Users\Ridam Raj\fps-estimator`

### Option A — VS Code + Live Server (recommended)

1. Open **VS Code**.
2. Choose **File → Open Folder…** and select `C:\Users\Ridam Raj\fps-estimator`.
3. Open the Extensions panel with `Ctrl + Shift + X`, search for **Live Server** (publisher: Ritwick Dey) and click **Install**. VS Code may already suggest it from `.vscode/extensions.json`.
4. In the Explorer panel, right-click **`index.html`** and choose **Open with Live Server**.
5. Your browser opens at an address like `http://127.0.0.1:5500/`. Edit files, save, and the page refreshes automatically.

### Option B — double-click the launcher

Double-click **`start-website.bat`** in the project folder. It uses Python (already installed on this PC) to start a tiny local server, opens a console window titled **“FPScope local server”**, and opens `http://localhost:8123/` in your browser. Close that console window to stop the server.

### Why not double-click `index.html` directly?

Browsers block a page opened from `file://` from reading a local JSON file. If you open `index.html` directly, FPScope shows a clear message instead of an estimate. Using Live Server or `start-website.bat` serves the folder over `http://localhost`, which lets the page read `data/estimator-data.json`.

### Quick sanity check

With the default selections you should see:

- **Game:** Cyberpunk 2077
- **CPU:** AMD Ryzen 5 5600 (placeholder score 100)
- **GPU:** NVIDIA GeForce RTX 3060 12GB (placeholder score 100)
- **RAM:** 16 GB · **Resolution:** 1080p · **Graphics:** High
- **Result:** `≈ 68–83 FPS`, rating **Smooth**, bottleneck **GPU**

Try changing resolution to 1440p or 4K, changing RAM to 8 GB, or typing `3060` / `Ryzen` / `Intel` into the searchable dropdowns.

---

## 2. Project structure

```text
fps-estimator/
├─ index.html                  Page structure and text
├─ css/
│  └─ styles.css               Dark gaming theme, responsive layout
├─ js/
│  ├─ calculator.js            Pure calculation + data validation
│  └─ app.js                   Dropdowns, inputs, rendering
├─ data/
│  └─ estimator-data.json      ← edit all numbers here
├─ assets/
│  └─ favicon.svg
├─ .vscode/
│  └─ extensions.json          Recommends Live Server
├─ start-website.bat           One-click local server (needs Python)
└─ README.md                   This guide
```

The site loads `data/estimator-data.json` with `fetch()`. The URL updates as you change inputs (for example `?game=cyberpunk-2077&cpu=amd-ryzen-5-5600&gpu=nvidia-rtx-3060-12gb&ram=16&resolution=1080p&settings=High`), so you can bookmark or share a build.

---

## 3. Edit the data

Open **`data/estimator-data.json`** in VS Code. It is ordinary JSON: use double quotes around names/keys, separate items with commas, and do not add comments. Save the file, then refresh the browser.

The file has four main parts:

| Part | What it controls |
| --- | --- |
| `meta` | Version, updated date, placeholder flag, reference parts, default selections |
| `model` | Range width, RAM/resolution/settings factors, rating tiers |
| `games` | 10 games with reference CPU and GPU FPS limits at 1080p High |
| `cpus` / `gpus` | 20 CPUs and 20 GPUs with performance scores (reference = 100) |

### 3.1 Add or edit a CPU

```json
{
  "id": "amd-ryzen-5-5600",
  "name": "AMD Ryzen 5 5600",
  "brand": "AMD",
  "score": 100,
  "cores": "6C / 12T",
  "year": 2022,
  "note": "Reference CPU (score = 100)",
  "placeholder": true
}
```

- `id` must be unique and is what URLs use. Lowercase letters, numbers and hyphens are easiest.
- `score` is relative to the reference CPU: reference = `100`. A score of `120` means 20% higher CPU-limited FPS in this model.
- `cores`, `year`, `note` are display/search hints only.
- To add a new CPU, copy an existing block, change the `id` and values, and put a comma between blocks.

### 3.2 Add or edit a GPU

```json
{
  "id": "nvidia-rtx-3060-12gb",
  "name": "NVIDIA GeForce RTX 3060 12GB",
  "brand": "NVIDIA",
  "score": 100,
  "vramGb": 12,
  "year": 2021,
  "note": "Reference GPU (score = 100)",
  "placeholder": true
}
```

- `score` is relative to the reference GPU: reference = `100`. A score of `150` means 50% higher GPU-limited FPS in this model.
- `vramGb` is shown in the dropdown as a hint; VRAM is **not** used in the formula.
- `note` is searchable, so words like “budget” or “flagship” help filtering.

### 3.3 Add or edit a game

```json
{
  "id": "cyberpunk-2077",
  "name": "Cyberpunk 2077",
  "genre": "Action RPG",
  "profile": "GPU-heavy",
  "referenceCpuLimit": 135,
  "referenceGpuLimit": 75,
  "placeholder": true
}
```

- `referenceCpuLimit` is the placeholder CPU ceiling (FPS) at 1080p High for the reference CPU.
- `referenceGpuLimit` is the placeholder GPU ceiling (FPS) at 1080p High for the reference GPU.
- `genre` and `profile` are shown and searchable in the Game dropdown. `profile` is just a label; the calculator does not read it.
- Global assumption stored in `meta.referenceTestProfile`: 1080p High, no upscaling, no ray tracing, no frame generation.

### 3.4 Reference parts (`meta.reference`)

```json
"reference": {
  "score": 100,
  "cpuId": "amd-ryzen-5-5600",
  "gpuId": "nvidia-rtx-3060-12gb"
}
```

The reference CPU and GPU **must** each have `"score": 100`, and `meta.reference.score` must also be `100`. The app checks this and shows a clear error if it is not true. To change the reference part, give the new part score `100`, rescale the other scores around it, and update `meta.reference.cpuId` / `gpuId`.

### 3.5 Defaults and version info

```json
"meta": {
  "version": "1.0.0",
  "updated": "2026-12-29",
  "isPlaceholder": true,
  "defaults": {
    "gameId": "cyberpunk-2077",
    "cpuId": "amd-ryzen-5-5600",
    "gpuId": "nvidia-rtx-3060-12gb",
    "ram": "16",
    "resolution": "1080p",
    "settings": "High"
  }
}
```

- `defaults` is what the **Reset** button restores and what loads when no URL parameters are present.
- `ram`, `resolution` and `settings` must match keys in `model.ramFactors`, `model.resolutionFactors` and `model.settingsFactors`.
- `updated` is shown in the page footer; use `YYYY-MM-DD`.
- `isPlaceholder` controls the wording of the result badge. Leave it `true` until you have actually replaced and verified the data.

### 3.6 Model factors and ratings

```json
"model": {
  "rangePercent": 10,
  "ramFactors": { "8": 0.88, "16": 1.0, "32": 1.0 },
  "resolutionFactors": { "1080p": 1.0, "1440p": 0.7, "4K": 0.4 },
  "settingsFactors": { "Low": 1.3, "Medium": 1.12, "High": 1.0 },
  "ratings": [
    { "id": "unplayable", "label": "Unplayable", "minFps": 0, "rangeText": "Under 30 FPS", "summary": "Too choppy for most players." },
    { "id": "playable", "label": "Playable", "minFps": 30, "rangeText": "30–59 FPS", "summary": "Playable, but not fully fluid." },
    { "id": "smooth", "label": "Smooth", "minFps": 60, "rangeText": "60–119 FPS", "summary": "Fluid for most players and displays." },
    { "id": "very-smooth", "label": "Very smooth", "minFps": 120, "rangeText": "120+ FPS", "summary": "High-refresh territory for competitive play." }
  ]
}
```

- `rangePercent: 10` means the result is shown as midpoint ±10%, rounded to whole FPS. Set it to `0` to show a single rounded number as both ends.
- `ramFactors` multiplies the final midpoint. Defaults are placeholders: 8 GB = ×0.88, 16 GB = ×1.00, 32 GB = ×1.00. Extra capacity above 16 GB usually does not raise average FPS by itself, so 32 GB is left at 1.00; change it only if your own fixed-hardware tests justify it.
- `resolutionFactors` and `settingsFactors` apply to the **GPU limit only**. Defaults are placeholders: 1440p ×0.70, 4K ×0.40, Low ×1.30, Medium ×1.12, High ×1.00.
- `ratings` must include a tier at `minFps: 0`. Keeping the tiers sorted from lowest to highest `minFps` is easiest to read; the calculator sorts a copy by `minFps` before picking the highest tier that the unrounded midpoint reaches. You can add more tiers; known color names are `unplayable`, `playable`, `smooth`, `very-smooth`. Any other `id` gets the lime fallback color.

### 3.7 Fixing mistakes

If the JSON has a syntax error or a missing/invalid field, the result panel shows an error explaining what to fix. Common issues:

- missing comma between two `{ ... }` blocks
- trailing comma before `]` or `}`
- single quotes instead of double quotes
- deleting an item that `meta.defaults` or `meta.reference` still points to
- changing a reference part’s score away from 100

In VS Code, open the Problems panel (`Ctrl + Shift + M`) to see JSON syntax errors underlined in the editor.

---

## 4. Verify the placeholder numbers

**No number in the shipped data file is a real benchmark.** The 10 games, 20 CPUs, 20 GPUs, factors and outputs are placeholders chosen to make the calculator demonstrable. Do not use them for buying decisions until you replace them with repeatable measurements or well-sourced review data.

### 4.1 General rules for a fair test

1. Fix the game version, preset, resolution, driver version, test route/scene and run duration. Change only one variable at a time.
2. Turn off upscaling (DLSS/FSR/XeSS), frame generation and ray tracing when filling the default 1080p High limits. If you want to model those, add separate games/profiles instead of mixing them in.
3. Run each test two or three times and record **average FPS** (optionally also 1% lows). Expect a few percent of run-to-run noise.
4. Record the average as your limit or score. Whole numbers are fine; the JSON accepts decimals.

### 4.2 Measure a game’s reference limits

With the reference CPU and reference GPU installed:

- **`referenceGpuLimit`**: use a scene/settings where the reference GPU is the constraint. If the reference CPU is slow enough to bottleneck the GPU, lower the load on the CPU or use a faster CPU for this specific GPU-limit test, and note what you did. At 1080p High this is the average FPS you record.
- **`referenceCpuLimit`**: use a fast GPU so the graphics card is not limiting. Run a CPU-heavy scene (or lower resolution/settings that expose CPU limits) and record average FPS as the CPU ceiling.

If the reference CPU cannot expose the GPU limit (or vice versa), use a faster known part for the isolating test and scale back using its score, or use a reputable review with matching conditions and cite it in your notes.

### 4.3 Score other CPUs and GPUs

Use the identical test conditions as the reference test, swapping only the part being scored:

```text
score = (part average FPS ÷ reference average FPS) × 100
```

Example (placeholder illustration): the reference GPU averages 75 FPS and another GPU averages 105 FPS in the same test. Its score becomes `(105 ÷ 75) × 100 = 140`.

A score is only meaningful for the games/workloads you tested. For a general score, test a mix of CPU-heavy and GPU-heavy scenes, or score per game. Because a single score is used across every game, mixing results from different resolutions/settings will make estimates less accurate.

### 4.4 Measure the factors

- **Resolution factor:** with the same CPU/GPU, test 1440p and 4K against 1080p in the same scene on a GPU-bound setup. `factor = higher-res FPS ÷ 1080p FPS`.
- **Settings factor:** test Low and Medium against High in the same scene, changing only preset. `factor = preset FPS ÷ High FPS`.
- **RAM factor:** keep the CPU, GPU, game and settings fixed, change only RAM capacity/speed, and compare average FPS. If you later add faster RAM or dual-channel vs single-channel, note that this simple model folds all memory effects into one capacity-based factor.

### 4.5 Where to find repeatable benchmark data

If you cannot test every part yourself, use reviews that publish game, preset, resolution, test system and test scene. Good sources include:

- [TechPowerUp GPU reviews](https://www.techpowerup.com/review/?category=Graphics+Cards) — consistent GPU test setups and game charts
- [Gamers Nexus](https://gamersnexus.net/) — detailed CPU/GPU reviews with test methodology
- [Hardware Unboxed](https://www.youtube.com/@Hardwareunboxed) — CPU/GPU gaming benchmark charts

Read the methodology first. Only compare numbers collected under the same conditions (same game patch, preset, resolution, no upscaling/RT unless stated, and a comparable scene).

### 4.6 Sanity-check the result

After editing:

1. Use **See the math** in the result panel to confirm each step with a calculator.
2. Check at least three known setups against independent reviews or your own runs.
3. Write down what you changed in `meta.updated` and keep your sources somewhere (a note in your repo or a separate spreadsheet).
4. Only set `"isPlaceholder": false` after every value has been verified or sourced.

---

## 5. How the estimate is calculated

For a selection `(game, CPU, GPU, RAM, resolution, settings)`:

```text
CPU limit  = referenceCpuLimit × (CPU score ÷ 100)
GPU limit  = referenceGpuLimit × (GPU score ÷ 100)
             × resolutionFactor × settingsFactor
Bottleneck = lower of CPU limit and GPU limit   (exact tie → GPU)
Midpoint   = Bottleneck × RAM factor
Range      = Midpoint × (1 ± rangePercent ÷ 100), rounded to whole FPS
Rating     = highest tier whose minFps ≤ Midpoint
```

Details:

- **CPU limit** is scaled only by CPU score. Resolution and graphics preset do not change it in this simple model.
- **GPU limit** is scaled by GPU score, resolution factor and settings factor.
- **Bottleneck** is `CPU` if the CPU limit is strictly lower, otherwise `GPU` (so an exact tie is reported as a GPU bottleneck, and the UI says the margins are almost identical when they are within 1%).
- **RAM factor** is applied after taking the lower limit. It lowers the midpoint and range, but does not change which part is named as the bottleneck.
- **Range** defaults to ±10% around the midpoint. Low and high are rounded to whole FPS; if rounding collapses a non-zero range to the same number, the high value is raised by 1.
- **Rating**: Unplayable under 30, Playable 30–59, Smooth 60–119, Very smooth 120+. The boundaries use the unrounded midpoint, so a midpoint of 59.8 is rated Playable even if the rounded range crosses 60.
- **Upgrade suggestion**: the calculator looks through the parts list, sorted by score, and finds the lowest-scoring part that should remove the current bottleneck at the selected resolution/settings (or the fastest available step if no part can fully remove it). It names the part and the placeholder score. It does not know prices, sockets, motherboard compatibility, power supply, case size or regional availability — check those before buying. When the RAM factor is below the 16 GB factor, a short RAM note is added.

Default example (all placeholders):

```text
Cyberpunk 2077, Ryzen 5 5600 (100), RTX 3060 12GB (100), 16 GB, 1080p, High
CPU limit  = 135 × (100 ÷ 100) = 135.0 FPS
GPU limit  = 75 × (100 ÷ 100) × 1.0 × 1.0 = 75.0 FPS
Lower      = 75.0 FPS → GPU bottleneck (44.4% lower than the CPU limit)
Midpoint   = 75.0 × 1.0 = 75.0 FPS
Range      = 75.0 ± 10% → 68–83 FPS → Smooth
```

That matches the page's default result: with 16 GB RAM, 1080p and High on the reference parts, Cyberpunk 2077 shows `68–83 FPS`. If you see something different in your browser, check whether the data file or URL parameters have been edited.

What the model does **not** include: DLSS/FSR/XeSS upscaling, frame generation, ray tracing, VRAM exhaustion, driver overhead, game patches, 1% lows/stutter, background apps, RAM speed/timings, CPU cache/thread scheduling, thermals/throttling, or game-specific frame caps. A range is still an estimate, not a guarantee.

---

## 6. Publish it for free

FPScope is a static site, so free static hosting works without any changes. No backend, database or build command is needed.

### Option A — Netlify Drop (fastest, no Git)

1. Go to [app.netlify.com/drop](https://app.netlify.com/drop).
2. Drag the whole `fps-estimator` folder onto the page.
3. Wait for the upload and open the `*.netlify.app` URL it gives you.
4. Sign up or log in if you want to keep the site and rename it. To update later, drag the folder again onto the same site’s **Deploys** page.

### Option B — GitHub Pages (free, no Git commands needed)

1. Create a free [GitHub](https://github.com/) account if you do not have one.
2. Click **+ → New repository**, name it `fps-estimator`, choose **Public**, and click **Create repository**.
3. On the empty repository page, click **uploading an existing file**.
4. Open your `fps-estimator` folder in File Explorer and drag these into the browser upload area:
   - `index.html`
   - `css` folder
   - `js` folder
   - `data` folder
   - `assets` folder
   - `README.md` (optional)
   - `start-website.bat` (optional; not used by the live site)
5. Click **Commit changes**.
6. In the repository, open **Settings → Pages**.
7. Under **Build and deployment**, set **Source** to **Deploy from a branch**, **Branch** to `main` and folder to `/ (root)`, then click **Save**.
8. Wait 1–3 minutes. The site appears at `https://YOUR-USERNAME.github.io/fps-estimator/`.

To update, open the file on GitHub, click the pencil icon, paste the new content and commit. GitHub Pages redeploys automatically.

### Option C — Cloudflare Pages or Vercel

Both have free static hosting tiers. Connect a GitHub repository or upload the folder, leave the build command empty, and set the output directory to the project root. Useful if you later want a custom domain or preview deployments.

### Publishing checklist

- [ ] The page loads on the live URL (not just locally) and shows an estimate.
- [ ] `data/estimator-data.json` is uploaded inside `data/` with the exact same filename and capitalization.
- [ ] The browser console has no 404 errors for `/data/estimator-data.json`, `/js/app.js`, `/js/calculator.js` or `/css/styles.css`.
- [ ] You are comfortable with the placeholder disclaimer still showing. If you have not verified the data, leave `isPlaceholder: true` and keep the warning copy.
- [ ] On a phone, check that the dropdowns open and the page does not scroll sideways.

---

## 7. Small customisations

All colors and fonts are CSS variables at the top of `css/styles.css` (`--accent`, `--bg`, `--font-display`, `--font-body`, etc.). Change `--accent` to re-theme the lime highlights; rating colors live near the “Result panel” section. Card copy lives in `index.html`; numbers and dropdown items live in `data/estimator-data.json`.

Useful browser tools while editing: open DevTools with `F12`, check the **Console** for errors, and use the **Network** tab to confirm `estimator-data.json` returns 200.

---

## 8. Troubleshooting

| Problem | Fix |
| --- | --- |
| Result panel says “Open FPScope through a local server” | Use Live Server or `start-website.bat`; do not open `index.html` by double-clicking. |
| “The data file has a JSON error” | Check commas, double quotes and brackets in `data/estimator-data.json`. VS Code’s Problems panel (`Ctrl + Shift + M`) helps. |
| “The data file needs a small fix” | Read the list in the result panel: it names the missing field, duplicate id, bad factor or broken reference. |
| Dropdown input is disabled or page keeps loading | Make sure `data/estimator-data.json`, `js/calculator.js` and `js/app.js` exist and their paths match the folders. Hard-refresh with `Ctrl + F5`. |
| `start-website.bat` says Python was not found | Use VS Code + Live Server instead, or install Python from python.org and tick “Add python.exe to PATH”. |
| Port 8123 is already in use | Close the old “FPScope local server” window first, or change `set "PORT=8123"` in `start-website.bat`. |
| Published site shows old numbers | Hard-refresh (`Ctrl + F5`) or check that the new `data/estimator-data.json` was committed/deployed. Some hosts cache briefly. |
| A game or part I need is missing | Copy an existing block in the JSON, give it a unique `id`, and fill in the fields. No JavaScript changes are needed. |

---

## 9. Honest limitations

FPScope is a transparent toy model for learning and quick comparisons, not a benchmarking lab. It uses one CPU score and one GPU score per part, ignoring game-specific behaviour, memory, drivers and settings that hit the CPU. Treat every result as a **placeholder estimate, not a guarantee**, and verify before spending money.
