// vendored from obsidian-kit@0.178.0, src/apps/health-vitals/core/view-model.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { ActivityDay, HealthCache } from "./types";
import { describeMetric, type Category } from "./metric-catalog";
import { resolveRange, rollupDaily, type RangeKey, type RollupPoint, type Granularity } from "./rollup";
import { buildChartGeometry, buildOverlayGeometry, buildStackGeometry, type ChartDims, type ChartGeometry, type OverlayGeometry, type StackGeometry } from "./chart-geometry";
import { rollupSleepStages, STAGE_ORDER, type StageKey } from "./sleep-stages";
import { computeStats, headlineValue, showsLatest } from "./series-stats";
import { formatByPolicy, formatAxisTick, formatTickLabel, formatDuration, formatValue } from "./format";
import type { Policy } from "./types";
import { t } from "../../../kit/i18n";
import { localeTag } from "../strings";

export interface TileVM { id: string; name: string; category: Category; valueText: string; dateText?: string; spark: ChartGeometry; }
export interface OverviewVM {
  favorites: TileVM[];
  sections: Array<{ category: Category; categoryLabel: string; tiles: TileVM[] }>;
}
export interface StatRow { label: string; value: string; }
export interface AxisVM {
  x: Array<{ leftPct: number; label: string }>;
  y: Array<{ topPct: number; label: string }>;
}
export interface TableVM {
  headers: string[];
  rows: string[][];     // locale-formatiert — Anzeige und Markdown
  rowsRaw: string[][];  // rohe Zahlen mit Punkt — CSV
}
/** Die zweite Serie eines Vergleichs: Linie mit Strichmuster und Marken, rechte Achse. */
export interface OverlayVM {
  id: string; name: string; unit: string;
  geom: OverlayGeometry;
  /** Beschriftung der rechten Achse, `topPct` wie bei `AxisVM.y`. */
  axisY: Array<{ topPct: number; label: string }>;
}
export interface DetailVM {
  id: string; name: string; unit: string; empty: boolean;
  rangeLabel: string; chart: ChartGeometry; stats: StatRow[];
  axis: AxisVM; table: TableVM;
  /** Nur im Vergleich (zweite Metrik gewählt und im Zeitraum mit mindestens einem Wert). */
  overlay?: OverlayVM;
  /** Several devices recorded the same time on a day in the range: the number may differ from the Health app. */
  severalDevices?: true;
}

/** Metriken, die als zweite Serie zur Wahl stehen: alle mit Daten außer der ersten, nach Name. */
export function compareChoices(cache: HealthCache, exceptId: string): Array<{ id: string; name: string }> {
  return Object.entries(cache.metrics)
    .filter(([id, s]) => id !== exceptId && Object.keys(s.daily).length > 0)
    .map(([id, s]) => ({ id, name: describeMetric(id, s.policy).name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const EMPTY_TABLE: TableVM = { headers: [], rows: [], rowsRaw: [] };
const EMPTY_AXIS: AxisVM = { x: [], y: [] };

function colDateKey(g: Granularity): string {
  if (g === "week") return "table.colWeek";
  if (g === "month") return "table.colMonth";
  return "table.colDate";
}

/** Die Einheit steht im Kopf, nie in der Zelle: sonst wiederholt sie sich
 *  hundertfach und macht die Werte für Weiterverarbeitung unbrauchbar.
 *
 *  Ausnahme `duration`: Dort trägt die Zelle selbst schon "7h 12m", eine
 *  Kopfzeile "(min)" darüber widerspräche dem sichtbaren Inhalt. */
function withUnit(label: string, unit: string, policy: Policy): string {
  return unit && policy !== "duration" ? `${label} (${unit})` : label;
}

function fmtCell(n: number | undefined, policy: Policy): string {
  return n === undefined ? "—" : formatByPolicy(n, "", policy);
}

/** Rohwert fürs CSV: Punkt-Dezimaltrenner, drei Nachkommastellen. formatValue
 *  liefert auf Deutsch "1.234,5" — das zerlegt eine komma-getrennte CSV-Zelle,
 *  und selbst gequotet liest eine Tabellenkalkulation den Wert als Text. */
function rawCell(n: number | undefined): string {
  return n === undefined ? "" : String(Math.round(n * 1000) / 1000);
}

function buildTable(points: RollupPoint[], policy: Policy, unit: string, g: Granularity): TableVM {
  const dateCol = t(colDateKey(g));
  if (policy === "measure") {
    return {
      headers: [
        dateCol,
        withUnit(t("stat.avg"), unit, policy),
        withUnit(t("stat.min"), unit, policy),
        withUnit(t("stat.max"), unit, policy),
      ],
      rows: points.map((p) => [p.key, fmtCell(p.value, policy), fmtCell(p.min, policy), fmtCell(p.max, policy)]),
      rowsRaw: points.map((p) => [p.key, rawCell(p.value), rawCell(p.min), rawCell(p.max)]),
    };
  }
  return {
    headers: [dateCol, withUnit(t("table.colValue"), unit, policy)],
    rows: points.map((p) => [p.key, fmtCell(p.value, policy)]),
    rowsRaw: points.map((p) => [p.key, rawCell(p.value)]),
  };
}

export const CATEGORY_ORDER: Category[] = ["activity", "heart", "body", "sleep", "nutrition", "other"];

/** Kachel-Memo, gekeyt auf die Cache-Identität. `tileFor` rollt die vollständige Historie
 *  einer Metrik auf und baut daraus die Sparkline-Geometrie — bei ~60 Metriken lief das
 *  bislang bei JEDEM Übersicht-Render komplett neu, also auch bei jedem Favoriten-Toggle
 *  und jeder Rückkehr auf den Tab. Das Ergebnis hängt aber nur an (cache, id, dims), nicht
 *  an den Favoriten: die ändern ausschließlich, in welchen Topf eine fertige Kachel fällt.
 *
 *  WeakMap auf dem Cache-Objekt: Ein Import ersetzt den Cache durch ein neues Objekt, damit
 *  verfehlt jeder Lookup den alten Eintrag (korrekte Invalidierung) und der alte Teilbaum
 *  wird einsammelbar — kein Eviktions-Handling nötig. Die Kachel-Texte kommen aus `t()`;
 *  ein Sprachwechsel verlangt in diesem Plugin ohnehin einen Obsidian-Neustart, der das
 *  Modul samt Memo neu lädt. */
const tileMemo = new WeakMap<HealthCache, Map<string, TileVM>>();

/** Dims gehören in den Schlüssel, obwohl heute nur ein Aufrufer mit einer festen Größe
 *  existiert: Sie stecken in der zurückgegebenen Geometrie, ein zweiter Aufrufer mit
 *  anderen Maßen bekäme sonst still die fremde Sparkline. */
function tileKey(id: string, d: ChartDims): string {
  return `${id}|${d.width}x${d.height}+${d.padding}`;
}

function tileFor(cache: HealthCache, id: string, sparkDims: ChartDims): TileVM {
  let byKey = tileMemo.get(cache);
  if (!byKey) { byKey = new Map(); tileMemo.set(cache, byKey); }
  const key = tileKey(id, sparkDims);
  const hit = byKey.get(key);
  if (hit) return hit;
  const tile = computeTile(cache, id, sparkDims);
  byKey.set(key, tile);
  return tile;
}

function computeTile(cache: HealthCache, id: string, sparkDims: ChartDims): TileVM {
  const series = cache.metrics[id];
  if (!series) throw new Error(`no series for ${id}`);
  const info = describeMetric(id, series.policy);
  const range = cache.dateRange ?? { from: "0000-01-01", to: "9999-12-31" };
  const r = resolveRange("all", range);
  const points = rollupDaily(series.daily, series.policy, r);
  const stats = computeStats(series.daily, series.policy, r);
  const headline = headlineValue(stats, info.category) ?? 0;
  const day = showsLatest(series.policy, info.category) ? stats.lastDay : undefined;
  return {
    ...(day === undefined ? {} : { dateText: new Date(`${day}T00:00:00Z`).toLocaleDateString(localeTag(), { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "UTC" }) }),
    id, name: info.name, category: info.category,
    valueText: formatByPolicy(headline, series.unit, series.policy),
    spark: buildChartGeometry(points, info.chartKind, sparkDims),
  };
}

export function buildOverviewVM(cache: HealthCache, favorites: string[], sparkDims: ChartDims): OverviewVM {
  const favSet = new Set(favorites);
  const ids = Object.keys(cache.metrics);
  const favTiles = ids.filter((id) => favSet.has(id)).map((id) => tileFor(cache, id, sparkDims));

  const byCat = new Map<Category, TileVM[]>();
  for (const id of ids) {
    if (favSet.has(id)) continue;
    const tile = tileFor(cache, id, sparkDims);
    const list = byCat.get(tile.category) ?? [];
    list.push(tile);
    byCat.set(tile.category, list);
  }
  const sections = CATEGORY_ORDER
    .filter((c) => byCat.has(c))
    .map((category) => ({
      category,
      categoryLabel: t("category." + category),
      tiles: (byCat.get(category) as TileVM[]).sort((a, b) => a.name.localeCompare(b.name, localeTag())),
    }));
  return { favorites: favTiles, sections };
}

export function buildDetailVM(
  cache: HealthCache, metricId: string, range: RangeKey, dims: ChartDims,
  opts: { granularity?: Granularity; compareId?: string | null } = {},
): DetailVM {
  const series = cache.metrics[metricId];
  if (!series || !cache.dateRange) {
    return {
      id: metricId, name: metricId, unit: "", empty: true, rangeLabel: "",
      chart: buildChartGeometry([], "line", dims), stats: [],
      axis: EMPTY_AXIS, table: EMPTY_TABLE,
    };
  }
  const info = describeMetric(metricId, series.policy);
  const r = { ...resolveRange(range, cache.dateRange), ...(opts.granularity ? { granularity: opts.granularity } : {}) };
  const points = rollupDaily(series.daily, series.policy, r);
  const chart = buildChartGeometry(points, info.chartKind, dims, { granularity: r.granularity });
  // Die Prozentumrechnung passiert hier, damit die Obsidian-Schicht keine
  // Koordinatenrechnung enthält. Die Wochenlinien bleiben bewusst außen vor:
  // sie werden IM SVG gezeichnet und brauchen viewBox-Einheiten.
  const axis: AxisVM = {
    x: chart.xTicks.map((tick) => ({
      leftPct: (tick.x / dims.width) * 100,
      label: formatTickLabel(points[tick.i]?.key ?? "", r.granularity),
    })),
    y: chart.yTicks.map((tick) => ({
      topPct: (tick.y / dims.height) * 100,
      label: formatAxisTick(tick.value, "", series.policy),
    })),
  };
  const table = buildTable(points, series.policy, series.unit, r.granularity);
  const s = computeStats(series.daily, series.policy, r);
  const stats: StatRow[] = series.policy === "measure"
    ? [
        { label: t("stat.avg"), value: s.avg !== undefined ? formatByPolicy(s.avg, series.unit, series.policy) : "—" },
        { label: t("stat.min"), value: s.min !== undefined ? formatByPolicy(s.min, series.unit, series.policy) : "—" },
        { label: t("stat.max"), value: s.max !== undefined ? formatByPolicy(s.max, series.unit, series.policy) : "—" },
        { label: t("stat.last"), value: s.last !== undefined ? formatByPolicy(s.last, series.unit, series.policy) : "—" },
      ]
    : [
        { label: t("stat.avgPerDay"), value: s.avgPerDay !== undefined ? formatByPolicy(s.avgPerDay, series.unit, series.policy) : "—" },
        { label: t("stat.maxDay"), value: s.maxDay !== undefined ? formatByPolicy(s.maxDay, series.unit, series.policy) : "—" },
        { label: t("stat.total"), value: s.total !== undefined ? formatByPolicy(s.total, series.unit, series.policy) : "—" },
      ];
  const rangeLabel = points.length ? `${points[0]?.key ?? ""} – ${points[points.length - 1]?.key ?? ""}` : "";
  const vm: DetailVM = { id: metricId, name: info.name, unit: series.unit, empty: points.length === 0, rangeLabel, chart, stats, axis, table };
  if (Object.entries(series.daily).some(([day, b]) => day >= r.from && day <= r.to && "raw" in b)) vm.severalDevices = true;
  const second = opts.compareId && opts.compareId !== metricId ? cache.metrics[opts.compareId] : undefined;
  if (second && opts.compareId && points.length > 0) {
    // Dieselben Buckets wie die erste Serie (derselbe aufgelöste Zeitraum und dieselbe Granularität),
    // sonst stünden die x-Positionen nicht übereinander.
    const geom = buildOverlayGeometry(points, info.chartKind, rollupDaily(second.daily, second.policy, r), dims);
    if (geom.markers.length > 0) {
      vm.overlay = {
        id: opts.compareId, name: describeMetric(opts.compareId, second.policy).name, unit: second.unit, geom,
        axisY: geom.yTicks.map((tick) => ({
          topPct: (tick.y / dims.height) * 100,
          label: formatAxisTick(tick.value, "", second.policy),
        })),
      };
    }
  }
  return vm;
}

/** Schwelle, ab der die Hinweiszeile erscheint: mehr als die Hälfte der Nächte
 *  ohne Phasen-Aufschlüsselung. Darunter ist der graue Anteil ein Randfall, den
 *  die Legende trägt; darüber prägt er das Bild und braucht die Einordnung. */
const UNSPECIFIED_NOTE_THRESHOLD = 0.5;

export interface SleepStagesVM {
  empty: boolean;
  chart: StackGeometry;
  axis: AxisVM;
  /** Nur die Phasen, die im Zeitraum wirklich vorkommen — in Stapelreihenfolge. */
  legend: Array<{ stage: StageKey; label: string }>;
  /** Einordnung, wenn unbestimmte Nächte überwiegen; sonst `null`. */
  note: string | null;
  stats: StatRow[];
}

const EMPTY_STAGES_VM = (dims: ChartDims): SleepStagesVM => ({
  empty: true, chart: buildStackGeometry([], dims), axis: EMPTY_AXIS,
  legend: [], note: null, stats: [],
});

export function buildSleepStagesVM(
  cache: HealthCache, range: RangeKey, dims: ChartDims,
): SleepStagesVM {
  if (!cache.sleepStages || !cache.dateRange) return EMPTY_STAGES_VM(dims);
  const r = resolveRange(range, cache.dateRange);
  const rollup = rollupSleepStages(cache.sleepStages, r);
  if (rollup.points.length === 0) return EMPTY_STAGES_VM(dims);

  const chart = buildStackGeometry(rollup.points, dims, { granularity: r.granularity });
  const axis: AxisVM = {
    x: chart.xTicks.map((tick) => ({
      leftPct: (tick.x / dims.width) * 100,
      label: formatTickLabel(rollup.points[tick.i]?.key ?? "", r.granularity),
    })),
    y: chart.yTicks.map((tick) => ({
      topPct: (tick.y / dims.height) * 100,
      label: formatDuration(tick.value),
    })),
  };

  // Die Legende folgt den Daten, nicht der Typdefinition: Vier Einträge unter einem
  // einfarbigen Chart behaupten eine Aufschlüsselung, die das Gerät nie geliefert hat.
  const present = new Set<StageKey>();
  for (const stack of chart.stacks) for (const seg of stack.segments) present.add(seg.stage);
  const legend = STAGE_ORDER.filter((s) => present.has(s))
    .map((stage) => ({ stage, label: t("stage." + stage) }));

  const note = rollup.unspecifiedShare > UNSPECIFIED_NOTE_THRESHOLD
    ? t("sleep.stagesNote", Math.round(rollup.unspecifiedShare * 100))
    : null;

  const awakeAvg = rollup.points.reduce((sum, p) => sum + p.awakeAvg * p.nights, 0) / rollup.nights;
  const stats: StatRow[] = [{ label: t("stat.awakeAvg"), value: formatDuration(awakeAvg) }];

  return { empty: false, chart, axis, legend, note, stats };
}

// --- Aktivitätsringe ----------------------------------------------------------

export type RingId = "move" | "exercise" | "stand";
export interface RingVM {
  id: RingId;
  label: string;
  /** „412 kcal" — der Wert als Text, damit der Ring nicht allein über Farbe und Bogen spricht. */
  value: string;
  goal: string;
  /** Anteil am Ziel, 0 … 1 für den Bogen (über 1 gekappt); die Prozentzahl steht in `percent`. */
  fraction: number;
  percent: number;
  closed: boolean;
}
export interface ActivityVM {
  /** Der jüngste Tag mit Ringen. */
  day: string;
  rings: RingVM[];
  /** An wie vielen der letzten `windowDays` Tage mit Daten alle drei Ringe geschlossen waren. */
  reachedDays: number;
  windowDays: number;
}

/** Die Zahl der jüngsten Tage mit Ringen, über die die Zielerreichung zählt. */
export const ACTIVITY_WINDOW = 30;

/** A day counts as reached when all three rings met their goal of that day. */
export const allRingsClosed = (a: ActivityDay): boolean =>
  a.moveKcal >= a.moveGoalKcal && a.exerciseMin >= a.exerciseGoalMin && a.standHours >= a.standGoalHours;

function ring(id: RingId, label: string, value: number, goal: number, unit: string): RingVM {
  const ratio = goal > 0 ? value / goal : 0;
  return {
    id, label,
    value: formatValue(value, unit), goal: formatValue(goal, unit),
    fraction: Math.max(0, Math.min(1, ratio)),
    percent: Math.round(ratio * 100),
    closed: ratio >= 1,
  };
}

/** Ringe des jüngsten Tages plus Zielerreichung der letzten Tage; `null`, wenn der Export keine
 *  ActivitySummary trägt (dann entfällt die Karte ganz, statt Nullen zu zeigen). */
export function buildActivityVM(cache: HealthCache): ActivityVM | null {
  const days = Object.keys(cache.activity ?? {}).sort();
  if (days.length === 0 || !cache.activity) return null;
  const latest = days[days.length - 1] ?? "";
  const a = cache.activity[latest];
  if (!a) return null;
  const window = days.slice(-ACTIVITY_WINDOW);
  const reachedDays = window.filter((d) => {
    const x = cache.activity![d];
    return x !== undefined && allRingsClosed(x);
  }).length;
  return {
    day: latest,
    rings: [
      ring("move", t("ring.move"), a.moveKcal, a.moveGoalKcal, "kcal"),
      ring("exercise", t("ring.exercise"), a.exerciseMin, a.exerciseGoalMin, "min"),
      ring("stand", t("ring.stand"), a.standHours, a.standGoalHours, "h"),
    ],
    reachedDays,
    windowDays: window.length,
  };
}
