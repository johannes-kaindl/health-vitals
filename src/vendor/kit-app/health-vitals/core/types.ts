// vendored from obsidian-kit@0.178.0, src/apps/health-vitals/core/types.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { Policy } from "./aggregation-policy";
export type { Policy };

export interface SumBucket {
  sum: number;
  count: number;
  /** Only on a day on which several devices recorded the same time: the sum of all entries, which is what the plugin showed and wrote into daily notes before
   *  cache version 6. A value in a note that equals it came from that calculation. */
  raw?: number;
}
export interface MeasureBucket { min: number; max: number; avg: number; count: number; }
export interface DurationBucket { minutes: number; count: number; }
export type DayBucket = SumBucket | MeasureBucket | DurationBucket;

export interface MetricSeries {
  unit: string;
  policy: Policy;
  daily: Record<string, DayBucket>; // Key: "YYYY-MM-DD"
}

export interface WorkoutEntry {
  type: string;        // workoutActivityType
  start: string;       // "YYYY-MM-DDTHH:MM"
  /** Fehlt, wenn die Dauer im Export nicht lesbar war (Anzeige „—“, nie „0 min“). */
  durationMin?: number;
  /** Gesamtstrecke in km. Fehlt bei Workouts ohne Distanz (Yoga, Krafttraining). */
  distanceKm?: number;
  /** Aktiv verbrannte Energie in kcal, ohne Grundumsatz. */
  energyKcal?: number;
}

/** Vereinigte Minuten je Schlafphase einer Nacht. */
export interface SleepStageDay {
  core: number;
  deep: number;
  rem: number;
  unspecified: number;
  awake: number;
}

export interface HealthCache {
  /**
   * 1 → Schlaf als aufaddierte Record-Dauern (überzählt, bis zu 33,6 h/Tag).
   * 2 → Schlaf als vereinigte Intervalle je Nacht, in zwei Serien getrennt.
   * 3 → Workouts tragen Distanz und aktive Energie aus ihren WorkoutStatistics.
   * 4 → Stehstunden zählen die Stood-Records statt der Dauer jedes Stunden-Records.
   * 5 → `activity`: Ringe und Tagesziele aus den ActivitySummary-Elementen.
   * 6 → Tagessummen für alles, was Apple als Summe führt (vorher zeigten Nährwerte, Insulin und andere
   *     den Durchschnitt je Eintrag); Schritte, Strecken und Energie mehrerer Geräte zählen je Zeit einmal;
   *     Prozentwerte stehen als 97 statt 0,97.
   *
   * Die Anhebung ist die eigentliche Migration: Ein alter Cache lässt sich nicht
   * umrechnen, weil die fehlende Information beim Import weggeworfen wurde — bei
   * Version 1 die Unterscheidung Liegezeit/Phase, bei Version 2 die Kennzahlen der
   * Kindelemente, die der Parser damals gar nicht las. Er muss neu erzeugt werden;
   * ein stillschweigend weiterverwendeter Alt-Cache zeigte sonst dauerhaft leere
   * Kennzahlen, die wie „keine Distanz aufgezeichnet" aussehen.
   */
  version: 6;
  sourceFile: string;
  importedAt: string;
  recordCount: number;
  skippedCount: number;
  dateRange: { from: string; to: string } | null;
  metrics: Record<string, MetricSeries>;
  workouts: WorkoutEntry[];
  /** Key: "YYYY-MM-DD" (Aufwachtag). Fehlt in Caches, die keinen Schlaf enthalten. */
  sleepStages?: Record<string, SleepStageDay>;
  /** Key: "YYYY-MM-DD". Die drei Ringe samt Tagesziel; fehlt, wenn der Export keine ActivitySummary trägt. */
  activity?: Record<string, ActivityDay>;
}

/** Ein Tag der Aktivitätsringe. Das Ziel ist die Vorgabe des Nutzers an diesem Tag — aus den
 *  Record-Daten allein nicht rekonstruierbar, deshalb ein eigener Zweig statt einer Pseudo-Metrik. */
export interface ActivityDay {
  moveKcal: number; moveGoalKcal: number;
  exerciseMin: number; exerciseGoalMin: number;
  standHours: number; standGoalHours: number;
}
