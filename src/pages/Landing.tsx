import { Lane, LaneLegend } from '../components/Lane'
import { FindingCard } from '../components/report/FindingCard'
import { ExperimentCard } from '../components/report/ExperimentCard'
import { HeroReport } from '../components/HeroReport'
import { Icon } from '../components/ui'
import { DIMENSIONS } from '../lib/rubric'
import { getSample, SAMPLE_TOGGL_ID, SAMPLE_V1_ID } from '../lib/sample'
import { TOGGL_SAMPLE as T } from '../lib/sampleToggl'
import { scoreBand } from '../lib/rubric'
import { flowStats, formatDuration } from '../lib/pipeline'
import { analyzeFunnel, pct } from '../lib/funnel'
import { LibraryCard, useLibraryIndex } from './Library'
import './landing.css'

export function Landing() {
  const sample = getSample(SAMPLE_V1_ID)!
  const library = useLibraryIndex()
  const r = sample.result!
  const stats = flowStats(sample.steps)
  const fa = sample.funnel ? analyzeFunnel(sample.steps, r, sample.funnel) : null
  // One of each verdict, in flow order: the honest version of "how accurate is it".
  const teaserRows = fa
    ? (['missed', 'match', 'overstated'] as const)
        .map((v) => fa.segments.filter((x) => x.verdict === v).sort((a, b) => (v === 'overstated' ? a.share - b.share : b.share - a.share))[0])
        .filter(Boolean)
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
    : []

  return (
    <div className="landing">
      <section className="page hero">
        <div className="hero-top">
        <div className="hero-copy">
          <h1>Find what stands between new users and their first win.</h1>
          <p className="lead">
            Upload screenshots or a recording of your sign-up flow. Get a scored friction map, findings tied to exact screens, and the
            experiments to run next.
          </p>
          <div className="row hero-ctas">
            <a className="btn btn-cta btn-lg" href="#/new">
              <Icon name="plus" size={18} />
              Audit your onboarding, free
            </a>
            <a className="btn btn-lg" href={`#/audit/${SAMPLE_TOGGL_ID}`}>
              See a real audit: Toggl
            </a>
          </div>
          <p className="hero-alt small">
            Runs on your own Claude plan. No API key needed.{' '}
            <a href="#/new">See how →</a>
          </p>
          <p className="hero-cred small muted">
            Built by{' '}
            <a href="https://milaad.net" target="_blank" rel="noreferrer">
              Milad Safarzadeh
            </a>
            , ex-Toggl Track, where he worked on activation. Free. Your screens never touch a FirstRun server.
          </p>
        </div>
        <div className="hero-side">
          <HeroReport audit={sample} />
        </div>
        </div>

        <a className="hero-demo panel" href={`#/audit/${SAMPLE_V1_ID}`} aria-label="Open the Taskloom sample audit">
          <div className="spread" style={{ marginBottom: 18 }}>
            <div>
              <h3 style={{ fontSize: '1.05rem' }}>The whole flow, from sign-up to first value</h3>
              <p className="small muted">Every step of the Taskloom sample, coloured by friction. Select it to open the full report.</p>
            </div>
          </div>
          <Lane steps={sample.steps} screens={sample.screens} friction={r.friction} compact />
          <div className="stats" style={{ marginTop: 18 }}>
            <div className="stat">
              <b>{stats.stepsToValue}</b>
              <span>steps to first value</span>
            </div>
            <div className="stat">
              <b>{formatDuration(stats.secondsToValue)}</b>
              <span>estimated time to value</span>
            </div>
            <div className="stat">
              <b>{stats.fieldsToValue}</b>
              <span>fields before value</span>
            </div>
            <div className="stat">
              <b>{r.findings.filter((f) => f.severity === 'high').length}</b>
              <span>high-severity findings</span>
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <LaneLegend />
          </div>
        </a>
      </section>

      <section className="page band" id="toggl">
        <div className="case">
          <div className="case-text">
            <h2>A real audit: Toggl's new sign-up</h2>
            <p className="muted" style={{ marginTop: 10 }}>
              Toggl's new all-in-one app, signed up for as a brand-new user on 6 December 2026 and audited with the free Claude path.{' '}
              {T.screenCount} screens, {T.totalSteps} steps, {T.findings} findings, {T.experiments} experiments.
            </p>
            <div className="case-score">
              <b className={`num tone-${scoreBand(T.overall).tone}`}>{T.overall}</b>
              <span className="small">
                <b>{scoreBand(T.overall).label}</b>
                <span className="muted"> out of 100 · first value at step {T.stepsToValue}, after ~{formatDuration(T.secondsToValue)}</span>
              </span>
            </div>
            <p className="case-headline">{T.headline}</p>
            <ul className="case-findings">
              {T.topFindings.map((f) => (
                <li key={f.id}>
                  <span className={`tag tag-${f.severity}`}>{f.severity}</span>
                  <span>{f.title}</span>
                </li>
              ))}
            </ul>
            <p className="small" style={{ marginTop: 14 }}>
              <span className="muted">Start here: </span>
              <b>{T.startHere.title}</b> <span className="muted num">· {T.startHere.ice}/10 ICE</span>
            </p>
            <div className="row" style={{ marginTop: 22 }}>
              <a className="btn btn-primary" href={`#/audit/${SAMPLE_TOGGL_ID}`}>
                Read the Toggl audit
              </a>
            </div>
          </div>
          <a className="case-shot" href={`#/audit/${SAMPLE_TOGGL_ID}`} aria-label="Open the Toggl audit">
            <img src={`${import.meta.env.BASE_URL}samples/toggl-cover.jpg`} alt="Toggl's Reports page showing 0h and 'No logged time' while the first timer is running" loading="lazy" width={1200} height={657} />
            <span className="case-cap small">
              <b>F1 · high.</b> The checklist sends new users to Reports, which shows 0h and "No logged time" while their first timer runs.
            </span>
          </a>
        </div>
      </section>

      <section className="page band">
        <div className="section-head">
          <h2>How an audit works</h2>
        </div>
        <ol className="how">
          <li>
            <h4>Upload your flow</h4>
            <p className="muted">Screenshots in order, or a screen recording. FirstRun pulls the distinct screens out of a video right in your browser.</p>
          </li>
          <li>
            <h4>Drop one PDF into Claude</h4>
            <p className="muted">
              FirstRun packs the instructions and your screens into one PDF. Drag it into a Claude chat. It runs on your own Claude plan, with no
              API key.
            </p>
          </li>
          <li>
            <h4>Paste the result back</h4>
            <p className="muted">
              Copy Claude's JSON into FirstRun and get the full report: a score out of 100, findings tied to exact screens, a friction map,
              ranked experiments and a tracking plan.
            </p>
          </li>
          <li>
            <h4>Check it, then re-audit</h4>
            <p className="muted">
              Fix the flow map or dispute a finding and Claude re-scores it. Add your funnel numbers to see which predictions your users
              confirm. Ship changes, upload the new version, see what improved.
            </p>
          </li>
        </ol>
      </section>

      <section className="page band">
        <div className="section-head">
          <div>
            <h2>Every finding points at a screen</h2>
            <p className="muted" style={{ marginTop: 8 }}>
              No generic advice. Each finding cites the steps and screens it comes from, says how sure it is, and suggests a change you could
              ship this sprint. This one is from the sample report.
            </p>
          </div>
        </div>
        <div className="evidence-demo">
          <FindingCard finding={r.findings[0]} readOnly />
          <ExperimentCard experiment={r.experiments[0]} />
        </div>
      </section>

      <section className="page band">
        <div className="funnel-teaser">
          <div>
            <h2>Check it against your real funnel</h2>
            <p className="muted" style={{ marginTop: 10 }}>
              Paste your step counts from PostHog, Mixpanel, Amplitude or a spreadsheet. FirstRun shows where its predictions were right,
              where it missed, and which findings sit on real drop-off. Numbers never leave your browser.
            </p>
            <a className="btn" style={{ marginTop: 20 }} href={`#/audit/${SAMPLE_V1_ID}`}>
              See it in the sample
            </a>
          </div>
          {fa && (
            <div className="panel teaser-table" aria-label="Predicted vs. observed, from the sample audit">
              <div className="tt-head tiny muted">
                <span>Step</span>
                <span>Predicted</span>
                <span>Real drop-off</span>
                <span>Verdict</span>
              </div>
              {teaserRows.map((s) => (
                <div key={s.label} className="tt-row">
                  <b className="small">{s.label}</b>
                  <span>
                    <span className={`tag tag-${s.predicted}`}>{cap(s.predicted)}</span>
                  </span>
                  <span className="small num">
                    {pct(s.dropRate)} leave <span className="muted">· {pct(s.share)} of loss</span>
                  </span>
                  <span>
                    <span className={`tag ${VERDICT_CLASS[s.verdict]}`}>{VERDICT_LABEL[s.verdict]}</span>
                  </span>
                </div>
              ))}
              <p className="tiny muted" style={{ marginTop: 12 }}>
                From the Taskloom sample: FirstRun called setup right, missed email verification, and overstated the integrations step.
              </p>
            </div>
          )}
        </div>
      </section>

      {library && library.length >= 3 && (
        <section className="page band">
          <div className="section-head">
            <div>
              <h2>Browse real audits</h2>
              <p className="muted" style={{ marginTop: 8 }}>
                The Activation Index: onboarding audits of real products, published by the people who ran them.
              </p>
            </div>
            <a className="btn" href="#/library">
              See all {library.length}
            </a>
          </div>
          <div className="lib-grid">
            {library.slice(0, 3).map((e) => (
              <LibraryCard key={e.slug} e={e} />
            ))}
          </div>
        </section>
      )}

      <section className="page band">
        <div className="section-head">
          <div>
            <h2>The FirstRun activation framework</h2>
            <p className="muted" style={{ marginTop: 8 }}>
              Ten questions every onboarding has to answer. Each is scored 0–3 against written anchors, so scores mean the same thing from one
              audit to the next.
            </p>
          </div>
        </div>
        <dl className="framework">
          {DIMENSIONS.map((d) => (
            <div key={d.id}>
              <dt>{d.name}</dt>
              <dd className="muted">{d.question}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="page band">
        <div className="privacy-grid">
          <div>
            <h2>Your Claude, your browser</h2>
            <p className="muted" style={{ marginTop: 10 }}>
              FirstRun has no server and no accounts. The audit runs on your own Claude plan, in your own chat. If you have a Claude Platform
              API key, FirstRun can also call Claude directly from this page.
            </p>
          </div>
          <ul className="facts">
            <li>
              <b>Screens go one place.</b> To your own Claude chat, or with a key, straight from your browser to Anthropic's API. Nothing
              passes through FirstRun.
            </li>
            <li>
              <b>Audits stay on this device.</b> Reports are saved in your browser's storage. Export them as Markdown, PDF or a file you can
              import elsewhere.
            </li>
            <li>
              <b>No key required.</b> If you add one, it is stored only in this browser, and you can choose to clear it when the tab closes.
            </li>
          </ul>
        </div>
      </section>

      <section className="page band" id="teams">
        <div className="section-head">
          <div>
            <h2>For product teams</h2>
            <p className="muted" style={{ marginTop: 8 }}>
              No vendor to vet and no seats to buy. A few habits make it work well across a team.
            </p>
          </div>
        </div>
        <dl className="framework">
          <div>
            <dt>Give it its own key</dt>
            <dd className="muted">
              Create a Claude Platform workspace just for FirstRun and set a low monthly spend limit. Each person pastes that key; FirstRun shows
              the estimated cost before every run.
            </dd>
          </div>
          <div>
            <dt>Nothing new to security-review</dt>
            <dd className="muted">
              A static page with no backend and no accounts. Screens go from the browser to Anthropic under your organization's existing terms.
            </dd>
          </div>
          <div>
            <dt>Re-audit every release</dt>
            <dd className="muted">
              Start the next audit from the last one. FirstRun compares versions and marks each old finding resolved, improved, persisting or
              regressed.
            </dd>
          </div>
          <div>
            <dt>Bring the report to planning</dt>
            <dd className="muted">
              Export Markdown for Linear, Notion or GitHub, a PDF for the review, and the tracking plan as JSON for whoever owns analytics.
            </dd>
          </div>
        </dl>
      </section>

      <section className="page band">
        <div className="section-head">
          <h2>Questions</h2>
        </div>
        <div className="faq">
          <details>
            <summary>Does this replace my analytics?</summary>
            <p className="muted">
              No. FirstRun is a heuristic audit: it finds likely friction from what is on screen. Your funnel data tells you where people
              actually drop. Use the tracking plan in each report to measure the experiments it suggests.
            </p>
          </details>
          <details>
            <summary>What should I upload?</summary>
            <p className="muted">
              The path a brand-new user takes from your landing or sign-up page to their first meaningful result. Use a fresh account. 5 to 25
              screens works best. Recordings in MP4 or WebM up to 10 minutes are converted to screens in your browser.
            </p>
          </details>
          <details>
            <summary>What does it cost?</summary>
            <p className="muted">
              FirstRun is free. By default the audit runs in your own Claude chat and uses your Claude plan's usage, like any other chat. If
              you use a Claude Platform API key instead, Anthropic bills it directly: a typical audit of 10 to 25 screens costs about $0.15
              to $0.40 with Claude Sonnet 5.5.
            </p>
          </details>
          <details>
            <summary>Do I need an API key?</summary>
            <p className="muted">
              No. Upload your screens and FirstRun gives you one PDF with the instructions and your screens. Drop it into a Claude chat,
              paste the JSON it returns back into FirstRun, and you get the full report, friction map and funnel check. A Claude Platform API
              key is optional: it runs the audit right here and lets you re-evaluate findings in place.
            </p>
          </details>
          <details>
            <summary>What's an ICE score?</summary>
            <p className="muted">
              A common way growth teams rank experiments. Each experiment gets three scores from 1 to 10: impact (how much it should lift
              activation), confidence (how strong the evidence from your screens is) and ease (how cheap it is to build and ship). ICE is their
              average. FirstRun sorts experiments by it, so the top one is where to start.
            </p>
          </details>
          <details>
            <summary>How do I know the findings are right?</summary>
            <p className="muted">
              Add how many users reached each step, from PostHog, Mixpanel, Amplitude or a spreadsheet. FirstRun compares its predicted
              friction with your real drop-off, flags the steps it missed, and re-ranks findings by where users actually leave. The sample
              audit shows how this looks.
            </p>
          </details>
          <details>
            <summary>Can I audit a competitor's onboarding?</summary>
            <p className="muted">
              Yes, anything you can sign up for. Many teams start by auditing two competitors and their own flow side by side. If you publish a
              teardown, critique the flow, not the people who built it.
            </p>
          </details>
          <details>
            <summary>Who made this?</summary>
            <p className="muted">
              <a href="https://milaad.net" target="_blank" rel="noreferrer">
                Milad Safarzadeh
              </a>
              , a senior product designer who worked on onboarding, activation and retention at Toggl Track. The framework is the checklist he
              used in practice.
            </p>
          </details>
        </div>
      </section>

      <section className="page band closing">
        <h2>Audit your onboarding before your next sprint planning.</h2>
        <div className="row" style={{ marginTop: 20 }}>
          <a className="btn btn-cta btn-lg" href="#/new">
            <Icon name="plus" size={18} />
            Audit your onboarding
          </a>
          <a className="btn btn-lg btn-ghost" href={`#/audit/${SAMPLE_TOGGL_ID}`}>
            Read the Toggl audit first
          </a>
        </div>
      </section>
    </div>
  )
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const VERDICT_LABEL = { match: 'Confirmed', missed: 'Missed', overstated: 'Overstated' } as const
const VERDICT_CLASS = { match: 'verdict-match', missed: 'verdict-missed', overstated: 'verdict-over' } as const
