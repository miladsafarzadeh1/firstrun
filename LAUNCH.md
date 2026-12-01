# FirstRun — Product Hunt launch kit

Everything you need to fill in the Product Hunt form, plus the plan around it. Edit the voice so it sounds like you.

---

## The listing

**Name:** FirstRun

**Tagline** (pick one; keep under 60 characters)
1. Find the friction in your onboarding before users do
2. AI activation audits for your sign-up flow
3. Screenshots in, onboarding experiment plan out

**Description** (about 250 characters)
> Upload screenshots or a recording of your onboarding. FirstRun maps each step, scores it on 10 activation principles with evidence from your screens, and gives you ranked experiments and a tracking plan. Free, runs in your browser, uses your own Claude key.

**Topics:** Design Tools, User Experience, SaaS, Growth Hacking, Artificial Intelligence

**Pricing:** Free (users pay Anthropic directly for API usage, typically $0.15–$0.40 per audit with Sonnet 5.5)

**Links:** your deployed URL; optionally the GitHub repo if you open-source it

**Gallery** (in this order; files in `launch/gallery/`, 1270×760)
1. `01-hero.png` — the promise and the Taskloom friction map
2. `02-report.png` — score, verdict and friction map in a real report
3. `03-map-review.png` — "Check the map before FirstRun judges it" (the trust moment)
4. `04-finding.png` — an evidence-linked finding with Agree / Disagree
5. `05-experiments.png` — experiments ranked by ICE and the tracking plan
6. `06-compare.png` — v1 → v2 comparison: 33 → 87, findings resolved

**Thumbnail:** use `public/favicon.svg` exported at 240×240, or the flag mark on white.

---

## Maker's first comment (draft)

> Hey Product Hunt 👋
>
> I'm Milad, a product designer. At Toggl Track I worked on onboarding, activation and retention, and the most useful thing I did over and over was a boring one: walk through the sign-up flow screen by screen and ask the same ten questions. Does the user know what they'll get? How much setup comes before any real use? Do the survey answers actually change anything? What brings them back tomorrow?
>
> FirstRun turns that checklist into a tool.
>
> **How it works**
> 1. Upload screenshots or a screen recording of your onboarding.
> 2. FirstRun shows you how it read the flow (steps, where value lands, what it assumed about your product) and asks you to fix anything wrong *before* it judges.
> 3. You get a score out of 100, findings tied to exact screens, a friction map, experiments ranked by ICE, and the events to track them.
> 4. Disagree with a finding, say why, and it re-evaluates. Ship changes, upload v2, and see what improved.
>
> **Why bring-your-own-key?** No server means your screenshots never touch mine. They go from your browser straight to Anthropic. It also means I can keep it free.
>
> **What it isn't:** analytics. It finds *likely* friction from what's on screen; your funnel data confirms it. Every report says so.
>
> There's a sample audit you can open without a key. I'd love your honest take, especially if you disagree with a finding on your own flow. That's the feature I'm most curious about.

---

## Likely questions and short answers

**"Isn't this just ChatGPT with a prompt?"**
The model is one part. The rest: a fixed 10-dimension rubric with written anchors so scores are comparable, a flow-map review step before scoring, evidence requirements on every finding, validation of every response, re-evaluation with your feedback, and version-to-version comparison.

**"Why should I trust the findings?"**
You shouldn't, blindly. Each finding links to the screen it's based on and shows a confidence level. Low-confidence findings are labelled. Disagree and it re-evaluates.

**"Is my data safe?"**
There is no FirstRun backend. Screens go from your browser to Anthropic's API with your key. Audits are stored in your browser only.

**"Why do I need an API key?"**
It keeps the tool free and private. A typical audit costs a few tens of cents. A sample report works without a key.

**"Mobile apps?"**
Yes. Upload phone screenshots or a screen recording.

---

## Launch plan

**2–3 weeks before**
- Deploy, run the pre-launch checklist in `README.md` with a real key.
- Publish 1–2 public teardowns per week on LinkedIn using the "Copy teardown post" export (well-known SaaS products; critique the flow, not the team). This builds an audience that already knows the tool on launch day.
- Create your Product Hunt "coming soon" page and follow relevant makers. Comment genuinely on other launches.
- Line up 10–20 people who have actually used it and will leave a real comment (not just an upvote).

**Launch day**
- Schedule for 12:01 a.m. Pacific time (PH's daily reset); check what that is in Mashhad and plan your sleep.
- Post the first comment immediately.
- Reply to every comment within the hour, all day.
- Share once on LinkedIn, X and relevant communities with a specific angle ("I audited 10 SaaS onboardings; here's what most get wrong") rather than "please upvote".

**Week after**
- Write the case study: problem, framework, agentic UX decisions (map review, evidence, confidence, disagree-and-re-evaluate, version diff), launch numbers, what you'd change.
- Ask the first 20 users for a 15-minute call.

---

## LinkedIn launch post (draft)

> I just launched FirstRun on Product Hunt.
>
> It's the onboarding audit I used to do by hand, turned into a tool: upload screenshots or a recording of a sign-up flow, and it maps every step, scores it on 10 activation principles with evidence from the screens, and hands you experiments ranked by ICE with the events to measure them.
>
> Two design decisions I care about:
> 1. It shows you how it read your flow before it judges anything. If the map is wrong, everything after it would be wrong.
> 2. You can disagree with any finding, say why, and it re-evaluates with your context.
>
> Free, runs in your browser, uses your own Claude API key. Your screenshots never touch my server, because there isn't one.
>
> Link in the comments. I'd love your toughest feedback.

---

## Demo video script (about 45 seconds)

1. (0–5s) Landing hero: "Find what stands between new users and their first win."
2. (5–12s) Drop a screen recording into New audit; screens appear.
3. (12–20s) Map review: correct the activation event chip, mark the first-value step.
4. (20–30s) Report: score, friction map, scroll through one finding; click a screen chip.
5. (30–38s) Disagree with a finding, type a reason, re-evaluate.
6. (38–45s) v1 → v2 comparison: 33 → 87. End on the URL.

Record with a real key on a real product, or with `?mock=1` and the sample data if you only need the UI.

---

## Things to decide before launch

- **License.** If you put the code on GitHub, choose a license (MIT is the most permissive; "all rights reserved" if you want to keep it closed).
- **Domain.** A short `.app` or `.so` domain reads well on Product Hunt.
- **Analytics.** Set `VITE_PLAUSIBLE_DOMAIN` if you want launch numbers for the case study.
- **Feedback channel.** Add an email or form link to the footer (`src/App.tsx`) so users can reach you.
