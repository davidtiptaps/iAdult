import { describe, expect, it } from 'vitest';
import {
  addMaintenanceRule, completeService, editRule, editService, getVehicleSummary, logOdometer, MAINTENANCE_PRESETS, projectUsageDue, rulesOf,
} from '../../src/vehicles.js';

const TODAY = '2026-12-10';

describe('usage projection', () => {
  const readings = [{ date: '2026-09-11', value: 10000 }, { date: '2026-12-10', value: 12700 }]; // 30 mi/day
  it('estimates the date from the 90-day average', () => {
    expect(projectUsageDue({ nextOdometer: 13000 }, readings, TODAY)).toBe('2026-12-20');
    expect(projectUsageDue({ nextOdometer: 12000 }, readings, TODAY)).toBe(TODAY);
  });
  it('returns null with too little data', () => {
    expect(projectUsageDue({ nextOdometer: 13000 }, [readings[1]!], TODAY)).toBeNull();
    expect(projectUsageDue({ nextOdometer: 13000 }, [{ date: '2026-01-01', value: 1 }, { date: '2026-02-01', value: 9 }], TODAY)).toBeNull();
  });
});

describe('vehicle rules', () => {
  const base = logOdometer(logOdometer({}, 10000, '2026-09-11', TODAY), 12700, TODAY, TODAY);
  const withOil = addMaintenanceRule(base, MAINTENANCE_PRESETS.oil!, TODAY, 'r1');
  it('adds a rule starting from today and the odometer', () => {
    const r = rulesOf(withOil)[0]!;
    expect(r).toMatchObject({ lastOdometer: 12700, nextOdometer: 17700, nextDate: '2027-06-10' });
  });
  it('whichever comes first wins, and dueDate is derived', () => {
    const near = addMaintenanceRule(base, { name: 'Oil change', everyMonths: 6, everyMiles: 300 }, TODAY, 'r2');
    const s = getVehicleSummary(near, TODAY);
    expect(s.next?.title).toBe('Oil change in 10 days');
    expect(s.next?.subtitle).toContain('whichever first');
    expect(near.dueDate).toBe(s.next?.dueDate);
  });
  it('completing a service logs history and restarts the interval', () => {
    const done = completeService(withOil, 'r1', { date: TODAY, odometer: 12800, cost: 60, notes: 'synthetic' }, TODAY);
    expect(done.history).toHaveLength(1);
    expect(rulesOf(done)[0]).toMatchObject({ lastOdometer: 12800, nextOdometer: 17800 });
    expect(done.odometer).toBe(12800);
  });
  it('insurance renewal feeds dueDate and bad readings are ignored', () => {
    expect(logOdometer({}, -5, TODAY)).toEqual({});
    const d = logOdometer({ insuranceRenewal: '2026-12-20' }, 5, TODAY, TODAY);
    expect(d.dueDate).toBe('2026-12-20');
  });
});

describe('newVehicleData', () => {
  it('keeps filled fields, logs the first odometer reading and derives the due date', async () => {
    const { newVehicleData } = await import('../../src/vehicles.js');
    const d = newVehicleData({ make: ' Toyota ', model: 'Camry', year: '2019', plate: 'ABC123', odometer: '42000', insuranceRenewal: '2027-03-01' }, '2026-12-15');
    expect(d).toMatchObject({ make: 'Toyota', model: 'Camry', year: '2019', plate: 'ABC123', odometer: 42000, insuranceRenewal: '2027-03-01', dueDate: '2027-03-01' });
  });
  it('drops blank or invalid fields', async () => {
    const { newVehicleData } = await import('../../src/vehicles.js');
    expect(newVehicleData({ make: ' ', year: '19', odometer: 'abc', insuranceRenewal: 'soon' }, '2026-12-15')).toEqual({});
  });
});

describe('things', () => {
  it('builds asset data and links items by thingId', async () => {
    const { newThingData, linkedItems } = await import('../../src/things.js');
    expect(newThingData({ kind: 'Appliance', brand: ' LG ', warrantyEnd: '2027-05-01', serial: '' })).toEqual({ kind: 'Appliance', brand: 'LG', warrantyEnd: '2027-05-01', dueDate: '2027-05-01' });
    expect(newThingData({ kind: 'bogus' })).toEqual({ kind: 'Other' });
    const items = [{ id: 'a', data: { thingId: 't' } }, { id: 'b', data: {} }, { id: 'c', data: { thingId: 't' }, deletedAt: 'x' }];
    expect(linkedItems(items, 't').map((i) => i.id)).toEqual(['a']);
  });
});

describe('editing maintenance', () => {
  const base = addMaintenanceRule(logOdometer({}, 10000, '2026-12-01', TODAY), MAINTENANCE_PRESETS.oil!, TODAY, 'r1');
  it('editRule moves last date and miles and reschedules', () => {
    const out = editRule(base, 'r1', { lastDate: '2026-06-01', lastOdometer: 8000 }, TODAY);
    const r = rulesOf(out)[0]!;
    expect(r.lastDate).toBe('2026-06-01');
    expect(r.nextDate).toBe('2026-12-01');
    expect(r.nextOdometer).toBe(13000);
  });
  it('editService changes the entry and the rule follows when it is the newest', () => {
    const done = completeService(base, 'r1', { date: '2026-12-05', odometer: 10500, cost: 40 }, TODAY);
    const out = editService(done, 0, { date: '2026-12-03', odometer: 10400, cost: 45 }, TODAY);
    expect((out.history as { date: string; cost: number }[])[0]).toMatchObject({ date: '2026-12-03', cost: 45 });
    expect(rulesOf(out)[0]!.lastDate).toBe('2026-12-03');
    expect(rulesOf(out)[0]!.nextOdometer).toBe(15400);
  });
  it('ignores bad dates and unknown entries', () => {
    expect(editRule(base, 'r1', { lastDate: 'nope' }, TODAY)).toBe(base);
    expect(editService(base, 3, { date: '2026-12-03' }, TODAY)).toBe(base);
  });
});
