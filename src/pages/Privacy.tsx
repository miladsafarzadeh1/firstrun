export function Privacy() {
  const analytics = !!import.meta.env.VITE_PLAUSIBLE_DOMAIN
  return (
    <div className="page narrow stack" style={{ ['--gap' as string]: '18px' }}>
      <h2>Privacy</h2>
      <p className="lead">FirstRun is a static web page. There is no FirstRun server, database or account.</p>

      <h3>What happens to your screenshots</h3>
      <p>
        Images and recordings are processed in your browser. Recordings are turned into still screens locally; the video itself is never
        uploaded. When you run an audit, the screens are sent from your browser directly to Anthropic's API using your own API key, and
        Anthropic's{' '}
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
        Audits, including screenshots and results, are saved in your browser's IndexedDB storage on this device. Your API key is saved in
        this browser's local storage, or only for the current tab if you turn off "Remember on this device". Delete everything at any time
        from Settings, or by clearing site data in your browser.
      </p>

      <h3>Analytics</h3>
      <p>
        {analytics
          ? 'This deployment counts page views with Plausible, a cookie-free analytics tool. It does not record screenshots, audit content, or your API key.'
          : 'This deployment does not use analytics.'}
      </p>

      <h3>Be careful with sensitive screens</h3>
      <p>
        Onboarding flows can show personal data. Use a test account, and blur or crop anything you would not send to a third-party API.
      </p>
    </div>
  )
}
