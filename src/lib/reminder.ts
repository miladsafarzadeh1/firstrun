/**
 * "Remind me to re-audit": a calendar file the user adds to their own calendar.
 * No server, no email: the reminder lives wherever they keep their schedule.
 */
import type { Audit } from './types'
import { download, slug } from './export'

const pad = (n: number) => String(n).padStart(2, '0')
const icsDate = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
const utcStamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
// RFC 5545 text escaping
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Fold lines at 75 octets as the spec asks (approximated by characters). */
const fold = (line: string) => line.match(/.{1,74}/g)!.join('\r\n ')

export function reauditLink(audit: Audit) {
  return `${window.location.origin}${window.location.pathname}#/new?from=${audit.id}`
}

export function buildReminderIcs(audit: Audit, days = 14, now = new Date()): string {
  const start = new Date(now)
  start.setDate(start.getDate() + days)
  start.setHours(10, 0, 0, 0)
  const end = new Date(start)
  end.setMinutes(30)
  const name = audit.context.productName.replace(/\s*\(sample\)$/, '')
  const link = reauditLink(audit)
  const desc =
    `Ship the changes from your FirstRun audit (v${audit.version}), then capture the new flow and audit it again to see what improved.\n\n` +
    `Open in the same browser you used for the audit (audits are stored there):\n${link}`
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FirstRun//Re-audit reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${audit.id}-reaudit-${start.getTime()}@firstrun`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${icsDate(start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${esc(`Re-audit ${name} onboarding (FirstRun)`)}`,
    `DESCRIPTION:${esc(desc)}`,
    `URL:${link}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Re-audit your onboarding',
    'TRIGGER:-PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadReminder(audit: Audit, days = 14) {
  download(`firstrun-reaudit-${slug(audit.context.productName)}.ics`, buildReminderIcs(audit, days), 'text/calendar')
}
