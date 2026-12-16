import { addDays, addMonths, daysBetween, isYmd } from './reminders.js';

/**
 * Vehicle items keep everything in `item.data` (pure functions, date-only, same answers in app and server):
 *   year, plate, odometer, readings [{date,value}], insuranceRenewal "YYYY-MM-DD",
 *   maintenance [Rule], history [Service], dueDate (derived: soonest of the rules and insurance).
 * Usage-based rules ("every 5,000 mi") are turned into a projected date from the last 90 days of readings.
 */
export interface Reading { date: string; value: number }
export interface MaintenanceRule {
  id: string;
  name: string;
  everyMonths?: number;
  everyMiles?: number;
  lastDate: string;
  lastOdometer?: number;
  nextDate?: string;
  nextOdometer?: number;
}
export interface Service { ruleId: string; name: string; date: string; odometer?: number; cost?: number; notes?: string }
export interface RuleTemplate { name: string; everyMonths?: number; everyMiles?: number }

export const MAINTENANCE_PRESETS: Record<string, RuleTemplate> = {
  oil: { name: 'Oil change', everyMonths: 6, everyMiles: 5000 },
  tires: { name: 'Tire rotation', everyMonths: 6, everyMiles: 6000 },
  inspection: { name: 'Inspection', everyMonths: 12 },
  registration: { name: 'Registration', everyMonths: 12 },
  insurance: { name: 'Insurance', everyMonths: 12 },
};

export const USAGE_WINDOW_DAYS = 90;
type Data = Record<string, unknown>;

const readingsOf = (d: Data): Reading[] =>
  (Array.isArray(d.readings) ? (d.readings as Reading[]) : []).filter((r) => r && isYmd(r.date) && Number.isFinite(r.value));
export const rulesOf = (d: Data): MaintenanceRule[] => (Array.isArray(d.maintenance) ? (d.maintenance as MaintenanceRule[]) : []);
export const historyOf = (d: Data): Service[] => (Array.isArray(d.history) ? (d.history as Service[]) : []);
export const odometerOf = (d: Data): number | null => (typeof d.odometer === 'number' && Number.isFinite(d.odometer) ? d.odometer : null);

/** Appends a reading and makes the latest one the current odometer. Bad values are ignored. */
export function logOdometer(data: Data, value: number, date: string, today = date): Data {
  if (!Number.isFinite(value) || value < 0 || !isYmd(date)) return data;
  const readings = [...readingsOf(data).filter((r) => r.date !== date), { date, value }].sort((a, b) => a.date.localeCompare(b.date));
  const out = { ...data, readings, odometer: readings[readings.length - 1]!.value };
  return withDerived(out, today);
}

/** Average distance per day over the last 90 days (needs two readings in the window), else null. */
export function averagePerDay(readings: Reading[], today: string): number | null {
  const from = addDays(today, -USAGE_WINDOW_DAYS);
  const inWin = readings.filter((r) => r.date >= from && r.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (inWin.length < 2) return null;
  const a = inWin[0]!;
  const b = inWin[inWin.length - 1]!;
  const days = daysBetween(a.date, b.date);
  const miles = b.value - a.value;
  return days > 0 && miles > 0 ? miles / days : null;
}

/** Estimated date a mileage target is reached, from average use. Null with too little data. */
export function projectUsageDue(rule: Pick<MaintenanceRule, 'nextOdometer'>, readings: Reading[], today: string): string | null {
  if (rule.nextOdometer == null || readings.length === 0) return null;
  const avg = averagePerDay(readings, today);
  if (!avg) return null;
  const current = [...readings].sort((a, b) => a.date.localeCompare(b.date)).pop()!.value;
  const left = rule.nextOdometer - current;
  return addDays(today, left <= 0 ? 0 : Math.ceil(left / avg));
}

function scheduleNext(rule: MaintenanceRule): MaintenanceRule {
  return {
    ...rule,
    nextDate: rule.everyMonths ? addMonths(rule.lastDate, rule.everyMonths) : undefined,
    nextOdometer: rule.everyMiles != null && rule.lastOdometer != null ? rule.lastOdometer + rule.everyMiles : undefined,
  };
}

export interface RuleDue {
  rule: MaintenanceRule;
  /** The date that counts: earliest of the calendar date and the projected mileage date. */
  dueDate: string;
  basis: 'date' | 'miles';
  milesLeft: number | null;
}
export function ruleDue(rule: MaintenanceRule, data: Data, today: string): RuleDue | null {
  const projected = projectUsageDue(rule, readingsOf(data), today);
  const odo = odometerOf(data);
  const milesLeft = rule.nextOdometer != null && odo != null ? Math.max(0, rule.nextOdometer - odo) : null;
  const byMiles = milesLeft === 0 ? today : projected;
  const cands: { d: string; b: 'date' | 'miles' }[] = [];
  if (rule.nextDate) cands.push({ d: rule.nextDate, b: 'date' });
  if (byMiles) cands.push({ d: byMiles, b: 'miles' });
  const first = cands.sort((a, b) => a.d.localeCompare(b.d))[0];
  return first ? { rule, dueDate: first.d, basis: first.b, milesLeft } : null;
}

export function addMaintenanceRule(data: Data, tpl: RuleTemplate, today: string, id: string): Data {
  const rule = scheduleNext({
    id,
    name: tpl.name,
    ...(tpl.everyMonths ? { everyMonths: tpl.everyMonths } : {}),
    ...(tpl.everyMiles ? { everyMiles: tpl.everyMiles } : {}),
    lastDate: today,
    ...(odometerOf(data) != null ? { lastOdometer: odometerOf(data)! } : {}),
  });
  return withDerived({ ...data, maintenance: [...rulesOf(data), rule] }, today);
}

/** Records the service, then restarts the rule's interval from the completion date and odometer. */
export function completeService(
  data: Data,
  ruleId: string,
  info: { date: string; odometer?: number; cost?: number; notes?: string },
  today: string,
): Data {
  const rule = rulesOf(data).find((r) => r.id === ruleId);
  if (!rule || !isYmd(info.date)) return data;
  const entry: Service = { ruleId, name: rule.name, date: info.date, ...(info.odometer != null ? { odometer: info.odometer } : {}), ...(info.cost != null ? { cost: info.cost } : {}), ...(info.notes ? { notes: info.notes } : {}) };
  const odo = info.odometer ?? odometerOf(data) ?? undefined;
  const next = scheduleNext({ ...rule, lastDate: info.date, ...(odo != null ? { lastOdometer: odo } : {}) });
  let out: Data = { ...data, history: [entry, ...historyOf(data)], maintenance: rulesOf(data).map((r) => (r.id === ruleId ? next : r)) };
  if (info.odometer != null) out = logOdometer(out, info.odometer, info.date, today);
  return withDerived(out, today);
}

/** Changes when a maintenance item was last done (date and/or mileage) and restarts its schedule from there. */
export function editRule(data: Data, ruleId: string, info: { lastDate: string; lastOdometer?: number }, today: string): Data {
  const rule = rulesOf(data).find((r) => r.id === ruleId);
  if (!rule || !isYmd(info.lastDate)) return data;
  const { lastOdometer: _o, ...base } = rule;
  void _o;
  const next = scheduleNext({ ...base, lastDate: info.lastDate, ...(info.lastOdometer != null ? { lastOdometer: info.lastOdometer } : {}) });
  return withDerived({ ...data, maintenance: rulesOf(data).map((r) => (r.id === ruleId ? next : r)) }, today);
}

/** Edits one service history entry (by position). If it is the newest for its item, the item's schedule follows it. */
export function editService(
  data: Data,
  index: number,
  info: { date: string; odometer?: number; cost?: number; notes?: string },
  today: string,
): Data {
  const hist = historyOf(data);
  const old = hist[index];
  if (!old || !isYmd(info.date)) return data;
  const entry: Service = { ruleId: old.ruleId, name: old.name, date: info.date, ...(info.odometer != null ? { odometer: info.odometer } : {}), ...(info.cost != null ? { cost: info.cost } : {}), ...(info.notes ? { notes: info.notes } : {}) };
  const history = hist.map((h, i) => (i === index ? entry : h));
  let out: Data = { ...data, history };
  const newest = history.filter((h) => h.ruleId === old.ruleId).reduce((a, b) => (b.date > a.date ? b : a));
  if (newest === entry) {
    const rule = rulesOf(out).find((r) => r.id === old.ruleId);
    if (rule) {
      const { lastOdometer: _o, ...base } = rule;
      void _o;
      const next = scheduleNext({ ...base, lastDate: entry.date, ...(entry.odometer != null ? { lastOdometer: entry.odometer } : {}) });
      out = { ...out, maintenance: rulesOf(out).map((r) => (r.id === old.ruleId ? next : r)) };
    }
  }
  if (info.odometer != null) out = logOdometer(out, info.odometer, info.date, today);
  return withDerived(out, today);
}

export interface VehicleSummary {
  next: { ruleId: string; title: string; subtitle: string; dueDate: string; progress: number } | null;
  due: RuleDue[];
}
export function getVehicleSummary(data: Data, today: string, locale = 'en-US'): VehicleSummary {
  const due = rulesOf(data).map((r) => ruleDue(r, data, today)).filter((d): d is RuleDue => !!d).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const f = due[0];
  if (!f) return { next: null, due };
  const days = daysBetween(today, f.dueDate);
  const title = `${f.rule.name} ${days < 0 ? `overdue ${-days} day${days === -1 ? '' : 's'}` : days === 0 ? 'due today' : `in ${days} day${days === 1 ? '' : 's'}`}`;
  const date = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(`${f.dueDate}T00:00:00Z`));
  const subtitle = f.milesLeft != null && f.rule.nextDate ? `${f.milesLeft.toLocaleString(locale)} mi or ${date}, whichever first` : f.milesLeft != null ? `${f.milesLeft.toLocaleString(locale)} mi left` : date;
  const total = f.rule.everyMonths ? daysBetween(f.rule.lastDate, addMonths(f.rule.lastDate, f.rule.everyMonths)) : 180;
  const progress = Math.max(0, Math.min(1, 1 - days / total));
  return { next: { ruleId: f.rule.id, title, subtitle, dueDate: f.dueDate, progress }, due };
}

/** Keeps `dueDate` (what Today, the digest and notices read) equal to the soonest vehicle deadline. */
export function withDerived(data: Data, today: string): Data {
  const dates = rulesOf(data).map((r) => ruleDue(r, data, today)?.dueDate).filter((d): d is string => !!d);
  if (isYmd(data.insuranceRenewal)) dates.push(data.insuranceRenewal);
  const { dueDate: _drop, ...rest } = data;
  void _drop;
  return dates.length ? { ...rest, dueDate: dates.sort()[0] } : rest;
}

export interface NewVehicle { make?: string; model?: string; year?: string; plate?: string; odometer?: string; insuranceRenewal?: string }

/** The data blob for a brand-new vehicle: blank fields are left out, bad numbers/dates are ignored. */
export function newVehicleData(f: NewVehicle, today: string): Data {
  let data: Data = {};
  for (const k of ['make', 'model', 'plate'] as const) if (f[k]?.trim()) data[k] = f[k]!.trim();
  if (f.year?.trim() && /^\d{4}$/.test(f.year.trim())) data.year = f.year.trim();
  if (f.insuranceRenewal && isYmd(f.insuranceRenewal)) data.insuranceRenewal = f.insuranceRenewal;
  if (f.odometer?.trim() && Number.isFinite(+f.odometer) && +f.odometer >= 0) data = logOdometer(data, +f.odometer, today, today);
  return withDerived(data, today);
}
