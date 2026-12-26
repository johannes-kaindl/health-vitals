// vendored from obsidian-kit@0.171.2, src/apps/health-vitals/core/day-sum.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// The total of one day. What was eaten, drunk or taken is the plain sum of its entries. Steps, distance and energy are recorded by several devices at once: the export holds every entry of every source, and adding them all counts a walk with
// phone and watch twice. The Health app picks one source per moment, by an order the export does not contain.
//
// Here the source with the highest total of the day leads. In each quarter of an hour it counts, unless another source has more than twice as much there: the
// walk without the watch, or the rest of the walk after the watch came off. Taking the highest value of each quarter instead would add up the errors of all
// devices: compared with what the Health app does (watch first, else phone), steps come out 2 % too high and energy 8 %, with this rule 0 % and 4 %
// (20,000 invented days, devices off by 3 % and 15 %). Sleep solves the same problem by merging intervals (`sleep-session`); that works for time, an amount needs a decision whose
// amount counts.
//
// - One source: the sum is the plain sum of its entries, to the last digit.
// - An entry over several quarters is spread over them in proportion. What runs past midnight stays with the day it began on, as before.
// - An entry longer than three hours (an app that writes one total for the day) says nothing about when. It counts whole or not at all.
import { round2 } from "../../../kit/num";
import { durationMinutes, localDay } from "./apple-date";
import type { SumBucket } from "./types";

const QUARTERS = 96;
const QUARTER_MIN = 15;
/** Slots of a day, by the point in time and not by the clock: when summer time ends, 02:15 comes twice, an hour apart. Two days long, so that
 *  the offset can differ by up to 24 hours within the day (a flight); every offset in use is a multiple of a quarter of an hour. */
const SLOTS = 192;
const LONG_MIN = 180;
/** So many times the amount of the leading source: then it was not worn, or not for all of the quarter. Two devices on the same walk differ by far less. */
const CLEARLY_MORE = 2;

interface LongEntry { slots: number[]; value: number; }

interface SourceDay { total: number; slots: Float32Array; long: LongEntry[]; }

const quarterOf = (minute: number): number => Math.min(QUARTERS - 1, Math.max(0, Math.floor(minute / QUARTER_MIN)));

/** Minutes since midnight on the clock of the entry; 0 if the time cannot be read. */
function clockMinute(stamp: string): number {
  const minute = Number(stamp.slice(11, 13)) * 60 + Number(stamp.slice(14, 16)) + Number(stamp.slice(17, 19)) / 60;
  return Number.isFinite(minute) ? minute : 0;
}

/** Quarters of an hour the clock of the entry is ahead of UTC (`+0100` → 4). */
function offsetQuarters(stamp: string): number {
  const minutes = Number(stamp.slice(21, 23)) * 60 + Number(stamp.slice(23, 25));
  if (!Number.isFinite(minutes)) return 0;
  return Math.round(minutes / QUARTER_MIN) * (stamp.charAt(20) === "-" ? -1 : 1);
}

/** Same day and same offset: the difference on the clock, without parsing two dates for every record of a large export. */
function minutesBetween(start: string, end: string): number {
  const plain = localDay(start) === localDay(end) && start.slice(20) === end.slice(20);
  return Math.max(0, plain ? clockMinute(end) - clockMinute(start) : durationMinutes(start, end));
}

/** A sum too small for two decimals (a vitamin in grams) keeps three digits instead of becoming 0. */
function roundSum(n: number, unit: string, exact: boolean): number {
  if (!exact && unit === "count") return Math.round(n);
  const rounded = round2(n);
  return rounded === 0 && n !== 0 ? Number(n.toPrecision(3)) : rounded;
}

export class DaySum {
  private readonly sources = new Map<string, SourceDay>();
  private plain = 0;
  private count = 0;

  /** `oncePerTime`: an overlap of two sources is the same movement recorded twice. */
  constructor(private readonly oncePerTime: boolean) {}

  add(source: string, value: number, start: string, end: string): void {
    this.count++;
    if (!this.oncePerTime) { this.plain += value; return; }
    let day = this.sources.get(source);
    if (!day) { day = { total: 0, slots: new Float32Array(SLOTS), long: [] }; this.sources.set(source, day); }
    day.total += value;

    const from = clockMinute(start);
    const length = minutesBetween(start, end);
    const first = quarterOf(from);
    // An entry that ends on the quarter does not touch the next one.
    const last = length > 0 ? Math.max(first, quarterOf(from + length - 1 / 120)) : first;
    const offset = offsetQuarters(start);
    const slotOf = (q: number): number => (q - offset + SLOTS) % SLOTS;
    if (length > LONG_MIN) {
      day.long.push({ slots: Array.from({ length: last - first + 1 }, (_, i) => slotOf(first + i)), value });
      return;
    }
    let rest = value;
    for (let q = first; q < last; q++) {
      const part = value * (((q + 1) * QUARTER_MIN - Math.max(from, q * QUARTER_MIN)) / length);
      day.slots[slotOf(q)] = (day.slots[slotOf(q)] ?? 0) + part;
      rest -= part;
    }
    day.slots[slotOf(last)] = (day.slots[slotOf(last)] ?? 0) + rest;
  }

  finalize(unit: string): SumBucket {
    const held = new Float32Array(SLOTS);
    let sum = this.plain;
    let all = 0;
    let exact = true;
    for (const day of [...this.sources.values()].sort((a, b) => b.total - a.total)) {
      const mine: Array<[slot: number, value: number]> = [];
      let kept = 0;
      let whole = true;
      day.slots.forEach((value, slot) => {
        if (value === 0) return;
        const before = held[slot] ?? 0;
        if (before > 0) whole = false;
        if (value <= CLEARLY_MORE * before) return;
        kept += value - before;
        mine.push([slot, value]);
      });
      for (const entry of day.long) {
        if (entry.slots.some((slot) => (held[slot] ?? 0) > 0)) { whole = false; continue; }
        kept += entry.value;
        // How much of it belongs to one quarter is unknown, so nothing replaces it.
        for (const slot of entry.slots) mine.push([slot, Infinity]);
      }
      for (const [slot, value] of mine) held[slot] = value;
      sum += whole ? day.total : kept;
      all += day.total;
      exact &&= whole;
    }
    const bucket: SumBucket = { sum: roundSum(sum, unit, exact), count: this.count };
    return exact ? bucket : { ...bucket, raw: round2(all) };
  }
}
