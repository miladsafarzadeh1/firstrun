# FirstRun

**Activation audits for onboarding flows.** Upload screenshots or a screen recording of a sign-up flow. FirstRun maps every step, scores the flow against the 10-dimension FirstRun Activation Framework with evidence from the screens, and produces a friction map, ranked experiments (ICE) and a tracking plan.

- Static web app. No server, no accounts, no database.
- Users bring their own Anthropic API key. Calls go from the browser straight to `api.anthropic.com`.
- Audits are stored in the user's browser (IndexedDB) and can be exported as Markdown, PDF or a JSON file.

---

## Run it locally

Requires Node.js 20+.

```bash
npm install
npm run dev          # http://localhost:5173
```

- Open `http://localhost:5173/?mock=1` to run the whole flow with example results and no API key. Mock mode lasts until the tab is closed.
- The sample audits (Taskloom v1 and v2) are built in and work without a key.

Production build:

```bash
npm run build        # outputs to dist/
npm run preview      # serves dist/ on http://localhost:4173
```

## Configuration

Copy `.env.example` to `.env` and set:

| Variable | Required | What it does |
|---|---|---|
| `VITE_SITE_URL` | Yes, for launch | Your public URL with no trailing slash, e.g. `https://firstrun.app`. Used for the social share image (`og.png`). |
| `VITE_PLAUSIBLE_DOMAIN` | No | Enables cookie-free page-view analytics with Plausible. The Privacy page updates automatically. |
| `VITE_PLAUSIBLE_SRC` | No | Custom Plausible script URL if you self-host it. |

Set the same variables in your hosting provider's dashboard; they are read at build time.

---

## Deploy

The build is plain static files in `dist/`. Routing uses `#/` hashes, so no server rewrites are needed and it works on any static host or sub-path.

### Option A: Vercel (simplest)
1. Push this folder to a GitHub repo.
2. In Vercel, choose **Add New → Project**, import the repo.
3. Framework preset: **Vite**. Build command `npm run build`, output `dist`.
4. Add `VITE_SITE_URL` under **Environment Variables**, then deploy.
5. Add your custom domain under **Settings → Domains**.

### Option B: Cloudflare Pages
1. Push to GitHub.
2. Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
3. Build command `npm run build`, output directory `dist`, add `VITE_SITE_URL`.
4. Deploy, then attach a custom domain.

### Option C: GitHub Pages (free, no extra account)
1. Push to a GitHub repo.
2. **Settings → Pages → Source: GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables**: add `VITE_SITE_URL` (e.g. `https://<username>.github.io/<repo>`).
4. The included workflow `.github/workflows/deploy.yml` builds and publishes on every push to `main`.

### Option D: Netlify (drag and drop)
Run `npm run build` and drag the `dist/` folder onto app.netlify.com/drop. Set `VITE_SITE_URL` in `.env` before building.

> **Access from Iran:** the app itself is static and can be served from anywhere, but each user's browser must reach `api.anthropic.com`. Users in regions Anthropic does not serve will need a supported connection. Test your hosting domain from your own network before launch.

---

## Pre-launch checklist

Do these with a **real API key**. The mock mode only proves the UI works.

- [ ] Run 3 real audits: your own product, one well-known SaaS, one mobile app (portrait screenshots).
- [ ] Run one audit from a screen recording (MP4 from macOS/QuickTime and one WebM).
- [ ] Disagree with a finding and use **Re-evaluate with my feedback**.
- [ ] Use **Audit a new version** and check the comparison section.
- [ ] Export Markdown, PDF (print) and the JSON file; import the JSON in another browser.
- [ ] Try a wrong key, then remove the key and check the error messages.
- [ ] Check the site on a phone.
- [ ] Share your URL in a private Slack/Telegram chat to confirm the preview image appears.
- [ ] Compare the costs shown in the report with your Anthropic console usage.

---

## How it works

```
src/
  lib/
    rubric.ts      The FirstRun Activation Framework (10 dimensions + 0–3 anchors)
    prompts.ts     System prompts and JSON tool schemas for the 3 stages
    pipeline.ts    Stage 1 map → stage 2 score → stage 3 plan, plus validation/normalisation
    anthropic.ts   Browser fetch client (CORS header, retries, friendly errors)
    images.ts      Image resizing/slicing and in-browser video frame extraction
    runner.ts      Runs stages outside React so navigation never kills an audit
    storage.ts     IndexedDB persistence, import/export
    sample.ts      Built-in Taskloom sample audits (fictional product)
    mock.ts        ?mock=1 responses
    export.ts      Markdown report, teardown post, JSON export
  pages/           Landing, Audits, New audit, Audit (map review / running / report), Settings, Privacy
  components/      Lane (friction map), finding and experiment cards, screen viewer, UI kit
```

**Stage 1 — Map.** All screens go to Claude with a forced `record_flow_map` tool call. It returns steps (grouped screens, action, fields, decisions, time, value moment) and inferred context with confidence. The user reviews and edits this before anything is scored.

**Stage 2 — Score.** Screens plus the confirmed map go back with the rubric. `record_audit` returns 10 dimension scores, evidence-linked findings, per-step friction, strengths, limitations and, for a re-audit, the status of each previous finding. User disagreements are passed in on re-evaluation.

**Stage 3 — Plan.** Text-only call. `record_plan` returns experiments (hypothesis, metric, guardrail, ICE), a tracking plan and an activation definition.

Every model response is validated: unknown step or screen IDs are dropped, all 10 dimensions are guaranteed, scores are clamped, findings are re-ranked and renumbered.

### Changing the framework
Edit `DIMENSIONS` in `src/lib/rubric.ts`. The prompts, scoring, report and landing page all read from it.

### Models
Defaults to `claude-sonnet-5-5`. Users can pick Opus 5.5, Haiku 5.5 or enter any model ID in Settings. Prices used for estimates live in `src/lib/settings.ts`; update them if Anthropic's pricing changes.

---

## Security and privacy notes

- The API key is stored in `localStorage` (or `sessionStorage` if the user unticks "Remember on this device"). Anyone with access to that browser profile, or any script running on your domain, could read it. Do not add third-party scripts beyond the optional Plausible snippet.
- Screens are sent only to Anthropic. Recordings never leave the browser; only extracted stills are sent.
- Browser storage can be cleared by the user or the browser. Reports should be exported to be kept.
