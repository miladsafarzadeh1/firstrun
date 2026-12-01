# FirstRun

**Activation audits for onboarding flows.** Upload screenshots or a screen recording of a sign-up flow. FirstRun maps every step, scores the flow against the 10-dimension FirstRun Activation Framework with evidence from the screens, and produces a friction map, ranked experiments (ICE) and a tracking plan.

- Static web app. No server, no accounts, no database.
- Users bring their own Anthropic API key. Calls go from the browser straight to `api.anthropic.com`.
- Audits are stored in the user's browser (IndexedDB) and can be exported as Markdown, PDF or a JSON file.


## Security and privacy notes

- The API key is stored in `localStorage` (or `sessionStorage` if the user unticks "Remember on this device"). Anyone with access to that browser profile, or any script running on your domain, could read it. Do not add third-party scripts beyond the optional Plausible snippet.
- Screens are sent only to Anthropic. Recordings never leave the browser; only extracted stills are sent.
- Browser storage can be cleared by the user or the browser. Reports should be exported to be kept.
