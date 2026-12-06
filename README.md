# FirstRun

**Activation audits for onboarding flows.** Upload screenshots or a screen recording of a sign-up flow. FirstRun maps every step, scores the flow against the 10-dimension FirstRun Activation Framework with evidence from the screens, and produces a friction map, ranked experiments (ICE) and a tracking plan.

- Static web app. No server, no accounts, no database.
- By default the audit runs on the user's own Claude plan: FirstRun builds an audit-pack PDF (prompt + labelled screens) for a Claude chat and imports the JSON reply (`src/lib/auditPack.ts`, `src/lib/claudeChat.ts`).
- Optionally, users bring their own Anthropic API key. Calls then go from the browser straight to `api.anthropic.com`.
- Audits are stored in the user's browser (IndexedDB) and can be exported as Markdown, PDF or a JSON file.
- **No key? Run it in Claude.** From New audit, users download their numbered screens (a zip built in the browser), copy a prompt that carries the full framework into their own Claude chat, and paste the reply back. The JSON goes through the same normalizers as API runs (`src/lib/claudeChat.ts`), so the report, version compare and funnel overlay all work.
- **Predicted vs. observed.** On any report, users enter (or paste) how many people reached each step. FirstRun compares predicted friction with real drop-off, flags missed steps and blind spots, and re-ranks findings by real loss (`src/lib/funnel.ts`). Numbers never leave the browser.

### Product events (optional)

With `VITE_PLAUSIBLE_DOMAIN` set, `src/lib/track.ts` sends anonymous events with bucketed props only: `Claude handoff opened`, `Claude screens downloaded`, `Claude prompt copied`, `Claude opened`, `Claude result imported`, `Claude import failed`, `Funnel saved`, `Funnel cleared`. Add each as a custom-event goal in Plausible to see it.


## Security and privacy notes

- The API key is stored in `localStorage` (or `sessionStorage` if the user unticks "Remember on this device"). Anyone with access to that browser profile, or any script running on your domain, could read it. Do not add third-party scripts beyond the optional Plausible snippet.
- Screens are sent only to Anthropic. Recordings never leave the browser; only extracted stills are sent.
- Browser storage can be cleared by the user or the browser. Reports should be exported to be kept.
