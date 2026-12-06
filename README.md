# FirstRun

**Activation audits for onboarding flows.** Upload screenshots or a screen recording of a sign-up flow. FirstRun maps every step, scores the flow against the 10-dimension FirstRun Activation Framework with evidence from the screens, and produces a friction map, ranked experiments (ICE) and a tracking plan.

- Static web app. No server, no accounts, no database.
- By default the audit runs on the user's own Claude plan: FirstRun builds an audit-pack PDF (prompt + labelled screens) for a Claude chat and imports the JSON reply (`src/lib/auditPack.ts`, `src/lib/claudeChat.ts`).
- Optionally, users bring their own Anthropic API key. Calls then go from the browser straight to `api.anthropic.com`.
- Audits are stored in the user's browser (IndexedDB) and can be exported as Markdown, PDF or a JSON file.
- **Free path, full loop.** The audit pack goes into the user's Claude chat and the JSON reply is pasted back. It goes through the same normalizers as API runs (`src/lib/pipeline.ts`), so the report, version compare and funnel overlay all work. Without a key, "Re-score" after editing the flow map and "Re-evaluate with my feedback" become one follow-up message for the same chat; the reply updates the audit in place (`ClaudeFollowUp`, `applyChatUpdate`). If a reply is cut off, FirstRun offers a ready-made "send the full JSON" message.
- **Samples.** A real audit of Toggl's public sign-up (30 screens, recorded 6 Dec 2026, personal details blurred) loads on demand from `public/samples/toggl-v1.json`; `src/lib/sampleToggl.ts` holds the small summary the landing page and audit list use. Taskloom (fictional, v1 and v2) lives in `src/lib/sample.ts`.
- **Predicted vs. observed.** On any report, users enter (or paste) how many people reached each step. FirstRun compares predicted friction with real drop-off, flags missed steps and blind spots, and re-ranks findings by real loss (`src/lib/funnel.ts`). Numbers never leave the browser.
- **The Activation Index** (`#/library`). Published audits are static JSON files in `public/library/`. **Export → Publish to the library** downloads a cleaned copy (smaller screenshots; no funnel numbers, feedback or history) to add by pull request. `scripts/build-library-index.mjs` writes `public/library/index.json` before `dev` and `build`. The nav link appears with one entry; the landing section with three.

### Analytics (optional)

`src/lib/track.ts` supports GoatCounter (`VITE_GOATCOUNTER_CODE`) or Plausible (`VITE_PLAUSIBLE_DOMAIN`), set as GitHub repository variables for the deploy workflow. Page views are normalized so audit IDs never leave the browser (`/audit/:id`; samples and public library slugs are kept).

Events are sent as `ev: <name>` with bucketed props only. The one to watch is **`ev: Audit completed`**, sent for both paths with `method=api-key|claude-chat`. Others: `Audit started`, `Audit failed`, `Audit updated`, `Claude handoff opened`, `Claude pack downloaded`, `Claude prompt copied`, `Claude opened`, `Claude follow-up copied`, `Claude import failed`, `Sample opened`, `Funnel saved`, `Report exported`, `Reminder added`, `Library audit opened`.

GoatCounter drops hits from cloud and datacenter IPs, so visits through a VPN that exits from a cloud provider aren't counted.

## Security and privacy notes

- The API key is stored in `localStorage` (or `sessionStorage` if the user unticks "Remember on this device"). Anyone with access to that browser profile, or any script running on your domain, could read it. Do not add third-party scripts beyond the optional GoatCounter or Plausible script.
- Screens are sent only to Anthropic (or, on the free path, into the user's own Claude chat). Recordings never leave the browser; only extracted stills are sent.
- Browser storage can be cleared by the user or the browser. Reports should be exported to be kept.
