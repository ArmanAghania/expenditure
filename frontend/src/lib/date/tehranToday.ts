// WR-03: the backend (upcoming.py, tasks.py) anchors every overdue/upcoming
// decision on an Asia/Tehran (UTC+3:30) day boundary so the dashboard, reminder
// scan, and overdue flip agree. Read-derived overdue chips on the client MUST
// use the SAME boundary -- `new Date().toISOString().slice(0,10)` is the UTC
// calendar day, which for the first ~3.5h of each Tehran day is still
// "yesterday" and would disagree with the very boundary this phase pins.
//
// Shared here so OccurrenceList, RecurringPage (and any future caller) cannot
// drift onto three different boundaries. `en-CA` yields an ISO "YYYY-MM-DD"
// string, matching the Gregorian wire format the API speaks.
const TEHRAN_ISO_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Tehran",
});

/** Today's Gregorian calendar day in Asia/Tehran as an ISO "YYYY-MM-DD" string.
 * `now` is injectable so callers/tests can pin a deterministic instant. */
export function tehranToday(now: Date = new Date()): string {
  return TEHRAN_ISO_FORMATTER.format(now);
}
