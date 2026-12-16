import { STAGES } from "@/config/workflow";
import type { Appointment, Job, LeadSource, Peril, Person } from "@/domain/types";

/**
 * Clearly fake demo data: fictional people, streets and 555 phone numbers
 * around the Kansas City metro. Built relative to "now" so days-in-stage
 * and alerts look the same whenever the demo is opened.
 */

export const PEOPLE: Person[] = [
  { id: "s-jr", name: "Jordan Reyes", initials: "JR" },
  { id: "s-ak", name: "Alyssa Kim", initials: "AK" },
  { id: "s-tb", name: "Tyler Brooks", initials: "TB" },
  { id: "c-dm", name: "Dana Mercer", initials: "DM" },
  { id: "c-ca", name: "Chris Alvarez", initials: "CA" },
  { id: "o-lp", name: "Luis Peña", initials: "LP" },
  { id: "o-ns", name: "Nina Shah", initials: "NS" },
];

export const SETTERS = PEOPLE.filter((p) => p.id.startsWith("s-"));
export const CLOSERS = PEOPLE.filter((p) => p.id.startsWith("c-"));
export const CARRIERS = ["State Farm", "USAA", "Allstate", "Farmers", "Travelers", "Liberty Mutual", "Nationwide"];

const NAMES = [
  "Derek Holloway", "Priya Natarajan", "Calvin Brooks", "Renee Dubois", "Hector Salinas", "Grace Whitaker",
  "Angela Ruiz", "Marcus Lee", "Paul Jennings", "Tasha Greene", "Victor Osei",
  "Sandra Whitfield", "Tom Park", "Irene Kowalski", "Darnell Hayes",
  "Maria Gonzalez", "James Okafor", "Hannah Cole", "Lucas Meyer", "Fatima Rahman", "Brent Collins", "Joy Nakamura",
  "Robert Vance", "Linh Tran", "Owen Fitzgerald", "Carla Mendes", "Sean Gallagher",
  "Gary Whitman", "Monica Reed", "Ethan Lowe", "Keisha Grant",
  "Denise Carter", "Omar Haddad", "Bill Sorensen", "Amy Castillo",
  "Beth Simmons", "Kevin Ortiz", "Rachel Stein", "Dale Pruitt", "Nora Ellis",
];

const STREETS = [
  "Cedar Elm Dr", "Copper Hollow Ct", "Ridgeview Rd", "Willow Bend Ln", "Stonebridge Way", "Pecan Grove Ct",
  "Bluebonnet Trl", "Lakeshore Bend", "Silver Sage Ct", "Prairie View Ln", "Mesquite Run", "Briar Glen Dr",
  "Oak Hollow Dr", "Ranch Gate Rd", "Fox Run Ct", "Meadowlark Ln", "Juniper Way", "Sycamore Pass",
  "Hawthorn Ridge", "Bramble Ct",
];

const CITIES: { city: string; state: "KS" | "MO"; area: string }[] = [
  { city: "Overland Park", state: "KS", area: "913" },
  { city: "Olathe", state: "KS", area: "913" },
  { city: "Lenexa", state: "KS", area: "913" },
  { city: "Shawnee", state: "KS", area: "913" },
  { city: "Leawood", state: "KS", area: "913" },
  { city: "Lee's Summit", state: "MO", area: "816" },
  { city: "Independence", state: "MO", area: "816" },
  { city: "Blue Springs", state: "MO", area: "816" },
  { city: "Liberty", state: "MO", area: "816" },
  { city: "Kansas City", state: "MO", area: "816" },
];

/** Jobs per stage, in stage order (40 in all). */
const PER_STAGE = [6, 5, 4, 7, 5, 4, 4, 5];

const LEAD_SOURCES: LeadSource[] = ["Door knock", "Door knock", "Referral", "GoHighLevel", "Website"];

const DAY = 86_400_000;

export function makeSeed(now: Date): { jobs: Job[]; appointments: Appointment[] } {
  const ago = (days: number, hours = 0) => new Date(now.getTime() - days * DAY - hours * 3_600_000).toISOString();
  const jobs: Job[] = [];
  let n = 0;

  STAGES.forEach((stage, s) => {
    for (let k = 0; k < PER_STAGE[s]; k++, n++) {
      const reqs = stage.requirements.map((r) => r.key);
      // A third of each column is ready, a third part-done, a third not started.
      const pattern = k % 3;
      const completed = pattern === 0 ? reqs : pattern === 1 && reqs.length > 1 ? reqs.slice(0, 1) : [];
      const where = CITIES[(n * 7) % CITIES.length];
      const daysIn = s === 0 && completed.length === 0 ? 1 : 1 + ((k * 5 + s * 3) % 9);
      const rcv = 1_150_000 + ((n * 137_000) % 1_350_000);
      const id = `TR-${1020 + n}`;
      const entered = ago(daysIn, 2);
      const claimNumber = s === 0 && completed.length === 0 ? null : `${10 + (n % 80)}-${(n * 7919) % 9000 + 1000}-K${n % 10}`;

      jobs.push({
        id,
        homeowner: {
          name: NAMES[n],
          phone: `(${where.area}) 555-01${String(n).padStart(2, "0")}`,
          lastResponseAt: ago(n % 2 === 0 ? 0 : 1, 3),
        },
        property: { street: `${1200 + ((n * 373) % 7800)} ${STREETS[n % STREETS.length]}`, city: where.city, state: where.state },
        carrier: CARRIERS[(n * 3) % CARRIERS.length],
        claimNumber,
        peril: (n % 4 === 3 ? "Wind" : "Hail") as Peril,
        leadSource: LEAD_SOURCES[n % LEAD_SOURCES.length],
        setterId: SETTERS[n % SETTERS.length].id,
        closerId: CLOSERS[n % CLOSERS.length].id,
        stage: stage.key,
        stageEnteredAt: entered,
        history: STAGES.slice(0, s + 1).map((st, i) => ({ stage: st.key, enteredAt: ago(daysIn + (s - i) * 5, 2), movedBy: "c-dm" })),
        completed,
        rcvCents: rcv,
        // Past Supplementing (or with "50% of RCV" ticked) at least half is collected; earlier, an ACV check.
        collectedCents: s > 3 || completed.includes("rcv_50") ? Math.round(rcv * (s >= 5 ? 0.6 : 0.55)) : s === 3 ? Math.round(rcv * 0.3) : 0,
        updatedAt: ago(n % 3, 1),
      });
    }
  });

  const byName = (name: string) => {
    const j = jobs.find((x) => x.homeowner.name === name);
    if (!j) throw new Error(`seed: ${name} missing`);
    return j;
  };

  // A few hand-set jobs so every alert type shows in the demo.
  const derek = byName("Derek Holloway");
  Object.assign(derek, { claimNumber: null, completed: [], stageEnteredAt: ago(5, 2) }); // claim # follow-up overdue

  const maria = byName("Maria Gonzalez"); // the showcase job keeps the id used in the designs
  const holder = jobs.find((j) => j.id === "TR-1047");
  if (holder && holder !== maria) holder.id = maria.id; // swap ids so they stay unique
  Object.assign(maria, {
    id: "TR-1047",
    property: { street: "2418 Cedar Elm Dr", city: "Lee's Summit", state: "MO" },
    carrier: "State Farm",
    setterId: "s-jr",
    closerId: "c-dm",
    completed: ["supplement_sent"],
    stageEnteredAt: ago(9, 2),
    rcvCents: 1_840_000,
    collectedCents: 600_000,
  });

  const james = byName("James Okafor");
  Object.assign(james, { completed: ["supplement_sent", "shingle_color"], stageEnteredAt: ago(12, 2) }); // stuck
  james.homeowner.lastResponseAt = ago(3, 1); // no reply

  const beth = byName("Beth Simmons");
  Object.assign(beth, { completed: [], stageEnteredAt: ago(18, 2) }); // stuck in Invoice

  byName("Tasha Greene").homeowner.lastResponseAt = ago(2, 4); // no reply

  // Keep each job's stage history in line with its (possibly hand-set) days in stage.
  for (const j of jobs) {
    const last = new Date(j.stageEnteredAt).getTime();
    const order = STAGES.findIndex((st) => st.key === j.stage);
    j.history = STAGES.slice(0, order + 1).map((st, i) => ({
      stage: st.key,
      enteredAt: new Date(last - (order - i) * 5 * DAY).toISOString(),
      movedBy: i <= 1 ? (j.closerId ?? "") : "o-lp",
    }));
  }

  // Today's appointments.
  const today = (h: number, m = 0) => {
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const appointments: Appointment[] = [
    { id: "a1", jobId: byName("Angela Ruiz").id, type: "Adjuster", at: today(9, 30), assigneeId: "c-dm" },
    { id: "a2", jobId: maria.id, type: "Color pick", at: today(11), assigneeId: "c-dm" },
    { id: "a3", jobId: byName("Gary Whitman").id, type: "Delivery", at: today(14), assigneeId: "o-lp" },
    { id: "a4", jobId: byName("Priya Natarajan").id, type: "Inspection", at: today(16, 30), assigneeId: "c-ca" },
  ];

  return { jobs, appointments };
}
