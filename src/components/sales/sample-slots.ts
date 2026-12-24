/**
 * SAMPLE inspection times for the front-end preview of "Add a lead".
 * When the form is connected, these come from each closer's GoHighLevel calendar
 * (its free slots), and booking creates the appointment there.
 */

export const SAMPLE_CLOSERS = ["Aiden Price", "Brandon Hunter"] as const;

const TIMES = ["8:00 AM", "9:30 AM", "11:00 AM", "12:30 PM", "2:00 PM", "3:30 PM", "5:00 PM"];

export type Day = { key: string; weekday: string; day: string; month: string; long: string };

/** The next `count` days that aren't Sundays, starting tomorrow. */
export function nextDays(from: Date, count = 10): Day[] {
  const out: Day[] = [];
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (out.length < count) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0) continue;
    out.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      weekday: d.toLocaleDateString("en-US", { weekday: "short" }),
      day: String(d.getDate()),
      month: d.toLocaleDateString("en-US", { month: "short" }),
      long: d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }),
    });
  }
  return out;
}

function hash(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** Times for one closer on one day; about a third are already booked (same answer every time). */
export function sampleSlots(closer: string, dayKey: string): { time: string; open: boolean }[] {
  return TIMES.map((time) => ({ time, open: hash(`${closer}|${dayKey}|${time}`) % 3 !== 0 }));
}
