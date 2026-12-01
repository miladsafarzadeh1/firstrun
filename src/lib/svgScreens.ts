/**
 * Tiny SVG "screenshot" generator used for the built-in sample audit.
 * The sample product (Taskloom) is fictional.
 */

const W = 1280
const H = 800
const INK = '#1d1d1f'
const MUTED = '#6b6b73'
const LINE = '#e3e3e0'
const BRAND = '#4f46e5'
const BG = '#f7f7f5'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const FONT = `font-family="Inter, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif"`

export function t(x: number, y: number, s: string, size = 14, weight = 400, fill = INK, anchor: 'start' | 'middle' | 'end' = 'start') {
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${FONT}>${esc(s)}</text>`
}

function rect(x: number, y: number, w: number, h: number, fill = '#fff', stroke = LINE, r = 8, extra = '') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" ${extra}/>`
}

function logo(x: number, y: number) {
  return (
    `<rect x="${x}" y="${y - 16}" width="22" height="22" rx="6" fill="${BRAND}"/>` +
    `<rect x="${x + 5}" y="${y - 11}" width="5" height="12" rx="1.5" fill="#fff"/>` +
    `<rect x="${x + 12}" y="${y - 11}" width="5" height="7" rx="1.5" fill="#fff"/>` +
    t(x + 30, y, 'Taskloom', 17, 700)
  )
}

function header(right = '') {
  return rect(0, 0, W, 60, '#fff', LINE, 0) + logo(32, 38) + right
}

function button(x: number, y: number, w: number, label: string, primary = true, h = 44) {
  return (
    rect(x, y, w, h, primary ? BRAND : '#fff', primary ? BRAND : LINE, 10) +
    t(x + w / 2, y + h / 2 + 5, label, 15, 600, primary ? '#fff' : INK, 'middle')
  )
}

function field(x: number, y: number, w: number, label: string, value = '', placeholder = '', select = false) {
  return (
    t(x, y, label, 13, 600, INK) +
    rect(x, y + 8, w, 42, '#fff', LINE, 8) +
    t(x + 14, y + 35, value || placeholder, 14, 400, value ? INK : '#a1a1a8') +
    (select ? t(x + w - 22, y + 35, '▾', 14, 400, MUTED) : '')
  )
}

function card(x: number, y: number, w: number, h: number) {
  return rect(x, y, w, h, '#fff', LINE, 16, 'filter="url(#sh)"')
}

function frame(body: string) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><filter id="sh" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="6" stdDeviation="10" flood-color="#000" flood-opacity="0.06"/></filter></defs>` +
    `<rect width="${W}" height="${H}" fill="${BG}"/>` +
    body +
    `</svg>`
  )
}

export function toDataUrl(svg: string) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

function stepper(x: number, y: number, label: string) {
  return t(x, y, label, 12, 600, BRAND)
}

function sidebar(active: string) {
  const items = ['Home', 'My tasks', 'Projects', 'Inbox', 'Settings']
  let s = rect(0, 60, 220, H - 60, '#fff', LINE, 0)
  items.forEach((it, i) => {
    const y = 104 + i * 40
    if (it === active) s += rect(12, y - 24, 196, 34, '#eef0ff', '#eef0ff', 8)
    s += t(32, y - 2, it, 14, it === active ? 600 : 400, it === active ? BRAND : INK)
  })
  return s
}

function boardColumns(x0: number, y0: number, cols: { name: string; cards: { title: string; tag?: string; sample?: boolean; highlight?: boolean }[] }[]) {
  let s = ''
  cols.forEach((c, i) => {
    const x = x0 + i * 300
    s += rect(x, y0, 284, 470, '#f0f0ee', '#f0f0ee', 12)
    s += t(x + 16, y0 + 30, `${c.name}  ${c.cards.length}`, 13, 700, MUTED)
    c.cards.forEach((cd, j) => {
      const y = y0 + 48 + j * 92
      s += rect(x + 12, y, 260, 80, '#fff', cd.highlight ? BRAND : LINE, 10, cd.highlight ? 'stroke-width="2"' : '')
      s += t(x + 28, y + 30, cd.title, 14, 600, cd.sample ? MUTED : INK)
      if (cd.tag) {
        s += rect(x + 28, y + 44, cd.tag.length * 7 + 18, 22, cd.sample ? '#f4f4f2' : '#eef0ff', 'none', 11)
        s += t(x + 37, y + 59, cd.tag, 11, 600, cd.sample ? MUTED : BRAND)
      }
    })
  })
  return s
}

/* ----------------------------- Taskloom v1 ----------------------------- */

export function v1Landing() {
  const nav = t(900, 38, 'Product', 14, 500, MUTED) + t(980, 38, 'Pricing', 14, 500, MUTED) + t(1055, 38, 'Log in', 14, 500, MUTED) + button(1130, 16, 120, 'Start free', true, 32)
  return frame(
    header(nav) +
      t(W / 2, 180, 'Plan projects your team actually finishes', 44, 800, INK, 'middle') +
      t(W / 2, 222, 'Boards, timelines and docs in one place. Free for teams up to 10.', 18, 400, MUTED, 'middle') +
      button(W / 2 - 140, 256, 280, 'Start free — no card needed') +
      card(240, 350, 800, 400) +
      rect(260, 370, 760, 30, '#f4f4f2', 'none', 6) +
      [0, 1, 2].map((i) => rect(276 + i * 248, 420, 232, 310, '#f7f7f5', 'none', 10) + rect(288 + i * 248, 450, 208, 56, '#fff', LINE, 8) + rect(288 + i * 248, 516, 208, 56, '#fff', LINE, 8)).join(''),
  )
}

export function v1Signup() {
  const x = 420
  return frame(
    header() +
      card(380, 90, 520, 650) +
      t(x, 145, 'Create your account', 26, 700) +
      t(x, 172, 'Start your free Taskloom workspace', 14, 400, MUTED) +
      field(x, 210, 440, 'Full name', '', 'Jane Doe') +
      field(x, 280, 440, 'Work email', '', 'jane@company.com') +
      field(x, 350, 440, 'Password', '', '8+ characters') +
      field(x, 420, 210, 'Company size *', '', 'Select…', true) +
      field(x + 230, 420, 210, 'Your role *', '', 'Select…', true) +
      rect(x, 500, 18, 18, '#fff', '#b9b9bf', 4) +
      t(x + 28, 514, 'I agree to the Terms of Service and Privacy Policy', 13, 400, MUTED) +
      button(x, 545, 440, 'Create account') +
      t(x + 220, 625, 'Already have an account? Log in', 13, 400, MUTED, 'middle'),
  )
}

export function v1Verify() {
  const x = 420
  let boxes = ''
  for (let i = 0; i < 6; i++) boxes += rect(x + i * 76, 290, 60, 64, '#fff', LINE, 10)
  return frame(
    header() +
      card(380, 140, 520, 420) +
      t(x, 200, 'Check your inbox', 26, 700) +
      t(x, 232, 'We sent a 6-digit code to jane@company.com.', 14, 400, MUTED) +
      t(x, 254, 'Enter it below to verify your email.', 14, 400, MUTED) +
      boxes +
      button(x, 390, 440, 'Verify email') +
      t(x + 220, 480, "Didn't get it? Resend code", 13, 600, BRAND, 'middle'),
  )
}

export function v1Survey() {
  const opts = ['Marketing campaigns', 'Product roadmap', 'Client projects', 'Engineering sprints', 'Personal tasks', 'Other']
  let s = ''
  opts.forEach((o, i) => {
    const cx = 300 + (i % 3) * 230
    const cy = 230 + Math.floor(i / 3) * 110
    const sel = i === 0
    s += rect(cx, cy, 210, 90, sel ? '#eef0ff' : '#fff', sel ? BRAND : LINE, 12, sel ? 'stroke-width="2"' : '')
    s += t(cx + 20, cy + 52, o, 15, 600, sel ? BRAND : INK)
  })
  return frame(
    header() +
      t(W / 2, 150, 'What will you use Taskloom for?', 30, 700, INK, 'middle') +
      t(W / 2, 182, 'Select all that apply', 15, 400, MUTED, 'middle') +
      s +
      field(300, 480, 670, 'How did you hear about us? *', '', 'Select…', true) +
      button(300, 570, 670, 'Continue'),
  )
}

export function v1Workspace() {
  const x = 420
  const swatches = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#111827']
  return frame(
    header() +
      card(380, 90, 520, 640) +
      t(x, 145, 'Set up your workspace', 26, 700) +
      t(x, 172, 'This is where your team will plan and track work.', 14, 400, MUTED) +
      field(x, 210, 440, 'Workspace name *', 'Company') +
      field(x, 280, 440, 'Workspace URL *', 'taskloom.app/company') +
      t(x, 350, 'Logo', 13, 600) +
      rect(x, 360, 440, 90, '#fafaf9', '#c9c9cf', 10, 'stroke-dasharray="6 5"') +
      t(x + 220, 410, 'Drag a logo here or browse (PNG, SVG)', 13, 400, MUTED, 'middle') +
      t(x, 480, 'Theme color', 13, 600) +
      swatches.map((c, i) => `<circle cx="${x + 18 + i * 44}" cy="510" r="15" fill="${c}" ${i === 0 ? 'stroke="#1d1d1f" stroke-width="2"' : ''}/>`).join('') +
      button(x, 560, 440, 'Create workspace'),
  )
}

export function v1Invite() {
  const x = 420
  return frame(
    header() +
      card(380, 110, 520, 560) +
      t(x, 165, 'Taskloom is better with your team', 26, 700) +
      t(x, 192, 'Invite teammates to collaborate on projects.', 14, 400, MUTED) +
      field(x, 230, 440, 'Email address', '', 'teammate@company.com') +
      field(x, 300, 440, 'Email address', '', 'teammate@company.com') +
      field(x, 370, 440, 'Email address', '', 'teammate@company.com') +
      t(x, 450, '+ Add another', 13, 600, BRAND) +
      button(x, 480, 440, 'Send invites') +
      t(x + 220, 580, "I'll do this later", 11, 400, '#b0b0b6', 'middle'),
  )
}

export function v1Integrations() {
  const apps = ['Slack', 'Google Drive', 'GitHub', 'Jira']
  let s = ''
  apps.forEach((a, i) => {
    const cx = 300 + (i % 2) * 345
    const cy = 220 + Math.floor(i / 2) * 120
    s += rect(cx, cy, 325, 100, '#fff', LINE, 12)
    s += rect(cx + 20, cy + 28, 44, 44, '#f0f0ee', 'none', 10)
    s += t(cx + 80, cy + 47, a, 16, 700)
    s += t(cx + 80, cy + 69, 'Sync updates and files', 13, 400, MUTED)
    s += button(cx + 225, cy + 33, 82, 'Connect', false, 34)
  })
  return frame(
    header() +
      t(W / 2, 145, 'Connect your tools', 30, 700, INK, 'middle') +
      t(W / 2, 177, 'Taskloom works best when it talks to the apps you already use.', 15, 400, MUTED, 'middle') +
      s +
      button(300, 500, 670, 'Continue'),
  )
}

export function v1EmptyBoard() {
  return frame(
    header() +
      sidebar('Projects') +
      t(260, 112, 'Projects', 24, 700) +
      `<circle cx="750" cy="330" r="56" fill="#eef0ff"/>` +
      rect(722, 306, 56, 48, '#fff', BRAND, 8) +
      t(750, 440, 'No projects yet', 22, 700, INK, 'middle') +
      t(750, 470, 'Create your first project to get started.', 15, 400, MUTED, 'middle') +
      button(670, 500, 160, '+ New project') +
      `<rect x="0" y="0" width="${W}" height="${H}" fill="#000" opacity="0.38"/>` +
      rect(240, 150, 340, 170, '#fff', '#fff', 12) +
      t(262, 186, 'Welcome to Taskloom! 👋', 17, 700) +
      t(262, 214, 'This is your sidebar. Use it to move', 14, 400, MUTED) +
      t(262, 234, 'between Home, My tasks and Projects.', 14, 400, MUTED) +
      t(262, 290, '1 of 7', 13, 600, MUTED) +
      button(470, 266, 90, 'Next', true, 36) +
      t(420, 290, 'Skip tour', 13, 400, MUTED),
  )
}

export function v1FirstTask() {
  return frame(
    header() +
      sidebar('Projects') +
      t(260, 112, 'Spring campaign', 24, 700) +
      t(260, 136, 'Blank project', 13, 400, MUTED) +
      boardColumns(260, 160, [
        { name: 'To do', cards: [{ title: 'Draft launch email', tag: 'Marketing', highlight: true }] },
        { name: 'In progress', cards: [] },
        { name: 'Done', cards: [] },
      ]) +
      rect(980, 700, 270, 52, INK, INK, 10) +
      t(1000, 732, '✓  Task created', 14, 600, '#fff'),
  )
}

/* ----------------------------- Taskloom v2 ----------------------------- */

export function v2Signup() {
  const x = 420
  return frame(
    header() +
      card(380, 110, 520, 520) +
      t(x, 165, 'Start planning in 60 seconds', 26, 700) +
      t(x, 192, 'Free for teams up to 10. No card needed.', 14, 400, MUTED) +
      button(x, 225, 440, 'Continue with Google', false) +
      `<line x1="${x}" y1="300" x2="${x + 190}" y2="300" stroke="${LINE}"/>` +
      t(x + 220, 305, 'or', 13, 400, MUTED, 'middle') +
      `<line x1="${x + 250}" y1="300" x2="${x + 440}" y2="300" stroke="${LINE}"/>` +
      field(x, 335, 440, 'Work email', '', 'jane@company.com') +
      field(x, 405, 440, 'Password', '', '8+ characters') +
      button(x, 480, 440, 'Create account') +
      t(x + 220, 560, 'By continuing you agree to our Terms and Privacy Policy.', 12, 400, MUTED, 'middle'),
  )
}

export function v2Question() {
  const opts = ['Marketing campaign', 'Product launch', 'Client project', 'Something else']
  let s = ''
  opts.forEach((o, i) => {
    const cx = 260 + i * 195
    const sel = i === 0
    s += rect(cx, 240, 180, 200, sel ? '#eef0ff' : '#fff', sel ? BRAND : LINE, 14, sel ? 'stroke-width="2"' : '')
    s += rect(cx + 20, 262, 140, 90, sel ? '#fff' : '#f4f4f2', 'none', 8)
    s += rect(cx + 32, 276, 50, 14, sel ? '#c7c9ff' : '#e5e5e2', 'none', 4)
    s += rect(cx + 32, 298, 110, 14, sel ? '#e0e1ff' : '#ececea', 'none', 4)
    s += rect(cx + 32, 320, 80, 14, sel ? '#e0e1ff' : '#ececea', 'none', 4)
    s += t(cx + 20, 395, o, 15, 700, sel ? BRAND : INK)
    s += t(cx + 20, 418, i === 3 ? 'Start from a blank board' : 'Ready-made board', 12, 400, MUTED)
  })
  return frame(
    header() +
      stepper(260, 128, 'STEP 1 OF 2') +
      t(260, 170, 'What do you want to plan first?', 30, 700) +
      t(260, 202, "We'll set up a board for it — you can change it anytime.", 15, 400, MUTED) +
      s +
      button(260, 480, 765, 'Build my board'),
  )
}

export function v2Board() {
  return frame(
    header() +
      sidebar('Projects') +
      stepper(260, 92, 'STEP 2 OF 2') +
      t(260, 122, 'Marketing campaign', 24, 700) +
      rect(560, 98, 120, 32, '#fff', LINE, 8) +
      t(620, 119, 'Change template', 12, 600, MUTED, 'middle') +
      rect(260, 140, 885, 50, '#eef0ff', '#eef0ff', 10) +
      t(280, 171, 'We added example tasks to show how it works. Add your first real task to make it yours →', 14, 500, BRAND) +
      boardColumns(260, 205, [
        { name: 'To do', cards: [{ title: 'Example: Pick launch date', tag: 'Sample', sample: true }, { title: 'Example: Write brief', tag: 'Sample', sample: true }] },
        { name: 'In progress', cards: [{ title: 'Example: Design assets', tag: 'Sample', sample: true }] },
        { name: 'Done', cards: [] },
      ]) +
      rect(272, 425, 260, 46, '#fff', BRAND, 10, 'stroke-width="2"') +
      t(288, 454, '+ Add a task…', 14, 500, BRAND),
  )
}

export function v2Success() {
  return frame(
    header() +
      sidebar('Projects') +
      t(260, 112, 'Marketing campaign', 24, 700) +
      boardColumns(260, 140, [
        { name: 'To do', cards: [{ title: 'Draft launch email', tag: 'Marketing', highlight: true }, { title: 'Example: Pick launch date', tag: 'Sample', sample: true }] },
        { name: 'In progress', cards: [{ title: 'Example: Design assets', tag: 'Sample', sample: true }] },
      ]) +
      card(880, 140, 370, 330) +
      t(904, 180, 'Nice — your first task is on the board', 15, 700) +
      t(904, 210, 'Next steps', 12, 700, MUTED) +
      ['✓  Create your first task', '○  Set a due date — we’ll remind you', '○  Invite a teammate to this project', '○  Clear the example tasks'].map((s, i) => t(904, 242 + i * 30, s, 14, i === 0 ? 600 : 400, i === 0 ? '#10b981' : INK)).join('') +
      button(904, 380, 150, 'Remind me', true, 38) +
      t(1074, 404, 'Not now', 13, 400, MUTED) +
      rect(980, 700, 270, 52, INK, INK, 10) +
      t(1000, 732, '✓  Task created', 14, 600, '#fff'),
  )
}
