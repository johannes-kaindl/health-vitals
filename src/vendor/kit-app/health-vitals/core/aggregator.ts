// vendored from obsidian-kit@0.171.2, src/apps/health-vitals/core/aggregator.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { round2 } from "../../../kit/num";
import { ruleFor, type Rule } from "./aggregation-policy";
import { localDay, durationMinutes } from "./apple-date";
import { DaySum } from "./day-sum";
import type { HealthEvent } from "./health-parser";
import { SleepCollector, SLEEP_TYPE, METRIC_SLEEP_ASLEEP, METRIC_SLEEP_IN_BED } from "./sleep-session";
import type { ActivityDay, DayBucket, HealthCache, MetricSeries, SleepStageDay, WorkoutEntry } from "./types";

interface MeasureAcc { min: number; max: number; sum: number; count: number; }
interface DurAcc { minutes: number; count: number; }
type Acc = MeasureAcc | DaySum | DurAcc;

interface SeriesAcc { unit: string; rule: Rule; daily: Map<string, Acc>; /** Unit `%`: the readings of each source, until it is known how that source counts. */ percent?: Map<string, PercentSource>; }

interface PercentSource { top: number; daily: Map<string, MeasureAcc>; }

const STAND_HOUR_TYPE = "HKCategoryTypeIdentifierAppleStandHour";
/** Früher als Apple Health selbst existiert (2014): ein Epoch-Artefakt wie "1969-12-30", kein Tag. */
const EARLIEST_PLAUSIBLE_DAY = "2000-01-01";
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** HealthKit keeps a percentage as a share from 0 to 1 (`percentUnit` in `HKUnit.h`), some apps write 95 all the same. Which of the two a source does is told by
 *  its highest value in this metric; a 0.5 next to a 95 is half a percent. The margin is for a share that was rounded to just above 1. */
const HIGHEST_SHARE = 1.1;

function addReading(daily: Map<string, MeasureAcc>, day: string, value: number): void {
  const acc = daily.get(day);
  if (!acc) { daily.set(day, { min: value, max: value, sum: value, count: 1 }); return; }
  acc.min = Math.min(acc.min, value);
  acc.max = Math.max(acc.max, value);
  acc.sum += value;
  acc.count++;
}

/** Adds the readings of all sources of a percentage to `all`, on one scale. */
function addPercentages(all: Map<string, MeasureAcc>, sources: Iterable<PercentSource>): void {
  for (const { top, daily } of sources) {
    const scale = (n: number): number => (top <= HIGHEST_SHARE ? Number((n * 100).toPrecision(12)) : n);
    for (const [day, own] of daily) {
      const acc = all.get(day);
      if (!acc) { all.set(day, { min: scale(own.min), max: scale(own.max), sum: scale(own.sum), count: own.count }); continue; }
      acc.min = Math.min(acc.min, scale(own.min));
      acc.max = Math.max(acc.max, scale(own.max));
      acc.sum += scale(own.sum);
      acc.count += own.count;
    }
  }
}

export class Aggregator {
  private series = new Map<string, SeriesAcc>();
  private workouts: WorkoutEntry[] = [];
  private activity: Record<string, ActivityDay> = {};
  private sleep = new SleepCollector();
  private recordCount = 0;
  private skippedCount = 0;
  private minDay: string | null = null;
  private maxDay: string | null = null;
  /** One string per source. A name cut out of a chunk of the export would keep that chunk in memory, once per day and metric. */
  private readonly sourceNames = new Map<string, string>();

  add(e: HealthEvent): void {
    if (e.kind === "summary") {
      // Ein Tag vor 2000 ist das Epoch-Artefakt (erstes Element eines echten Exports trägt
      // 1969-12-30 mit lauter Nullen): kein Tag, und ein Ziel von 0 trägt keinen Ring.
      if (e.day < EARLIEST_PLAUSIBLE_DAY || e.moveGoalKcal <= 0 || e.exerciseGoalMin <= 0 || e.standGoalHours <= 0) return;
      this.activity[e.day] = {
        moveKcal: round2(e.moveKcal), moveGoalKcal: round2(e.moveGoalKcal),
        exerciseMin: round2(e.exerciseMin), exerciseGoalMin: round2(e.exerciseGoalMin),
        standHours: round2(e.standHours), standGoalHours: round2(e.standGoalHours),
      };
      this.touchDay(e.day);
      return;
    }
    if (e.kind === "workout") {
      // Optionale Felder nur setzen, wenn sie da sind: `distanceKm: undefined` landet
      // zwar nicht im JSON, macht aber jeden `toEqual`-Vergleich im Test brüchig.
      const entry: WorkoutEntry = {
        type: e.activityType,
        start: e.startDate.slice(0, 16).replace(" ", "T"),
      };
      if (e.duration !== undefined) entry.durationMin = e.duration;
      if (e.distanceKm !== undefined) entry.distanceKm = e.distanceKm;
      if (e.energyKcal !== undefined) entry.energyKcal = e.energyKcal;
      this.workouts.push(entry);
      this.touchDay(localDay(e.startDate));
      return;
    }
    // Schlaf verlässt hier den generischen Weg. Sein Tagesaggregat ist keine Summe
    // von Record-Dauern, sondern die Vereinigung überlappender Intervalle je Nacht —
    // das lässt sich erst bilden, wenn alle Records gelesen sind (siehe sleep-session).
    if (e.type === SLEEP_TYPE) {
      // Falsy statt `=== null`: Ein Aufrufer, der das Feld gar nicht setzt, liefert
      // `undefined` — und der Typecheck deckt Testdateien nicht ab (tsconfig
      // `include` steht auf `src/**`), fängt so einen Aufrufer also nicht.
      if (!e.categoryValue) {
        this.skippedCount++;
        return;
      }
      this.recordCount++;
      this.sleep.add({
        categoryValue: e.categoryValue,
        startDate: e.startDate,
        endDate: e.endDate,
      });
      // Bewusst KEIN touchDay hier: Der Tagesbereich soll die Nächte spiegeln, die
      // die Vereinigung am Ende tatsächlich ausgibt — ein Record mit kaputtem
      // Zeitstempel wird dort verworfen und darf den Bereich nicht vorher aufziehen.
      return;
    }

    if (e.type === STAND_HOUR_TYPE) {
      // Jede Stunde trägt einen Record, auch die Leerlauf-Stunde ("Idle"). Als Dauer
      // gezählt ergäbe das 24 Stunden jeden Tag; gesucht ist die Zahl der Stehstunden.
      e = { ...e, value: e.categoryValue?.endsWith("Stood") ? 1 : 0, unit: "h", categoryValue: null };
    }
    const rule = ruleFor(e.type);
    if (rule !== "duration" && e.value === null) {
      this.skippedCount++;
      return;
    }
    this.recordCount++;
    const day = localDay(e.startDate);
    this.touchDay(day);

    let s = this.series.get(e.type);
    if (!s) { s = { unit: e.unit, rule, daily: new Map() }; this.series.set(e.type, s); }
    if (!s.unit && e.unit) s.unit = e.unit;

    if (rule === "sum" || rule === "deviceSum") {
      const acc = (s.daily.get(day) as DaySum) ?? new DaySum(rule === "deviceSum");
      acc.add(this.sourceName(e.source), e.value as number, e.startDate, e.endDate);
      s.daily.set(day, acc);
    } else if (rule === "measure" && e.unit === "%") {
      const value = e.value as number;
      const name = this.sourceName(e.source);
      s.percent ??= new Map();
      let source = s.percent.get(name);
      if (!source) { source = { top: value, daily: new Map() }; s.percent.set(name, source); }
      source.top = Math.max(source.top, value);
      addReading(source.daily, day, value);
    } else if (rule === "measure") {
      addReading(s.daily as Map<string, MeasureAcc>, day, e.value as number);
    } else {
      const acc = (s.daily.get(day) as DurAcc) ?? { minutes: 0, count: 0 };
      acc.minutes += durationMinutes(e.startDate, e.endDate);
      acc.count++;
      s.daily.set(day, acc);
    }
  }

  private sourceName(name: string): string {
    const known = this.sourceNames.get(name);
    if (known !== undefined) return known;
    this.sourceNames.set(name, name);
    return name;
  }

  private touchDay(day: string): void {
    if (!DAY_RE.test(day) || day < EARLIEST_PLAUSIBLE_DAY) return;
    if (this.minDay === null || day < this.minDay) this.minDay = day;
    if (this.maxDay === null || day > this.maxDay) this.maxDay = day;
  }

  finalize(meta: { sourceFile: string; importedAt: string }): HealthCache {
    const metrics: Record<string, MetricSeries> = {};
    for (const [type, s] of this.series) {
      const daily: Record<string, DayBucket> = {};
      if (s.percent) addPercentages(s.daily as Map<string, MeasureAcc>, s.percent.values());
      for (const [day, acc] of s.daily) {
        if (acc instanceof DaySum) {
          daily[day] = acc.finalize(s.unit);
        } else if (s.rule === "measure") {
          const m = acc as MeasureAcc;
          daily[day] = { min: m.min, max: m.max, avg: round2(m.sum / m.count), count: m.count };
        } else {
          const d = acc as DurAcc;
          daily[day] = { minutes: round2(d.minutes), count: d.count };
        }
      }
      metrics[type] = { unit: s.unit, policy: s.rule === "deviceSum" ? "sum" : s.rule, daily };
    }

    // Schlaf als zwei gleichrangige Serien: tatsächlich geschlafene Zeit und
    // Liegezeit. Keine der beiden ist "der" Schlafwert — sie beantworten
    // verschiedene Fragen und weichen regelmäßig um eine Stunde voneinander ab.
    const nights = this.sleep.finalize();
    if (nights.length > 0) {
      const asleep: Record<string, DayBucket> = {};
      const inBed: Record<string, DayBucket> = {};
      const stages: Record<string, SleepStageDay> = {};
      for (const n of nights) {
        this.touchDay(n.day);
        if (n.asleepMin > 0) asleep[n.day] = { minutes: round2(n.asleepMin), count: n.count };
        if (n.inBedMin > 0) inBed[n.day] = { minutes: round2(n.inBedMin), count: n.count };
        stages[n.day] = {
          core: round2(n.stages.core),
          deep: round2(n.stages.deep),
          rem: round2(n.stages.rem),
          unspecified: round2(n.stages.unspecified),
          awake: round2(n.awakeMin),
        };
      }
      if (Object.keys(asleep).length > 0) {
        metrics[METRIC_SLEEP_ASLEEP] = { unit: "min", policy: "duration", daily: asleep };
      }
      if (Object.keys(inBed).length > 0) {
        metrics[METRIC_SLEEP_IN_BED] = { unit: "min", policy: "duration", daily: inBed };
      }
      this.sleepStages = stages;
    }

    return {
      version: 6,
      sourceFile: meta.sourceFile,
      importedAt: meta.importedAt,
      recordCount: this.recordCount,
      skippedCount: this.skippedCount,
      dateRange: this.minDay && this.maxDay ? { from: this.minDay, to: this.maxDay } : null,
      metrics,
      workouts: this.workouts,
      sleepStages: this.sleepStages,
      ...(Object.keys(this.activity).length > 0 ? { activity: this.activity } : {}),
    };
  }

  /** Phasen je Nacht — für den gestapelten Balken, nicht als eigene Metriken. */
  private sleepStages: Record<string, SleepStageDay> = {};
}
