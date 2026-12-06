import { analyticsProvider } from '../lib/track'

export function Privacy() {
  const analytics = analyticsProvider
  return (
    <div className="page narrow stack" style={{ ['--gap' as string]: '18px' }}>
      <h2>Privacy</h2>
      <p className="lead">FirstRun is a static web page. There is no FirstRun server, database or account.</p>

      <h3>What happens to your screenshots</h3>
      <p>
        Images and recordings are processed in your browser. Recordings are turned into still screens locally; the video itself is never
        uploaded anywhere by FirstRun.
      </p>
      <p>
        <b>By default</b> (audit free with your Claude account), FirstRun builds the audit pack PDF in your browser and you download it. You
        drop it into your own Claude chat, so it is handled under your Claude account and its terms. FirstRun only sees the result you paste
        back, and stores it in this browser.
      </p>
      <p>
        <b>With an API key</b> (optional), the screens are sent from your browser directly to Anthropic's API, and Anthropic's{' '}
        <a href="https://www.anthropic.com/legal/commercial-terms" target="_blank" rel="noreferrer">
          commercial terms
        </a>{' '}
        and{' '}
        <a href="https://www.anthropic.com/legal/privacy" target="_blank" rel="noreferrer">
          privacy policy
        </a>{' '}
        apply to that request.
      </p>

      <h3>What is stored, and where</h3>
      <p>
        Audits, including screenshots and results, are saved in your browser's IndexedDB storage on this device. If you add an API key, it is
        saved in this browser's local storage, or only for the current tab if you turn off "Remember on this device". Delete everything at any
        time from Settings, or by clearing site data in your browser.
      </p>

      <h3>Funnel numbers</h3>
      <p>
        Step counts you add for the predicted vs. observed comparison are stored with the audit in this browser and included when you
        export it. They are never sent anywhere, including to Anthropic.
      </p>

      <h3>Analytics</h3>
      <p>
        {analytics
          ? `This deployment counts page views and a few anonymous product events (for example "prompt copied" or "audit completed") with ${analytics === 'goatcounter' ? 'GoatCounter' : 'Plausible'}, a cookie-free analytics tool. Pages are recorded by type, never by audit ID, and events carry no audit content, product names, numbers you enter, screenshots or API keys.`
          : 'This deployment does not use analytics.'}
      </p>

      <h3>Product Hunt badge</h3>
      <p>
        Since FirstRun launched on Product Hunt, the home page shows Product Hunt's badge. The image loads from Product Hunt's servers, so
        they see your IP address. The request is sent without a referrer and carries nothing about your audits.
      </p>

      <h3>Be careful with sensitive screens</h3>
      <p>
        Onboarding flows can show personal data. Use a test account, and blur or crop anything you would not send to a third-party API.
      </p>
    </div>
  )
}
