// vendored from obsidian-kit@0.151.0, src/apps/health-vitals/obsidian/cli.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// The plugin's actions at the Obsidian CLI (`health-vitals:<name>`), under the contract of the kit (`cli-actions`).
// Each action translates parameters into the call the surface makes and the result into an answer; the work itself is in
// `core/` and `daily-note.ts`. The answers are English, carry numbers instead of formatted text and do not go through the
// plugin's i18n. They hold health data: every list is cut to a limit, and the status shows no measured value.
import type { App } from "obsidian";
import { describeMetric, type Category } from "../core/metric-catalog";
import { resolveMetricId } from "../core/block-spec";
import { resolveRange, type RangeKey } from "../core/rollup";
import { computeStats, headlineValue, type SeriesStats } from "../core/series-stats";
import { rollupSleepStages, STAGE_ORDER } from "../core/sleep-stages";
import type { HealthCache, Policy } from "../core/types";
import { allRingsClosed, buildDetailVM, buildOverviewVM, CATEGORY_ORDER } from "../core/view-model";
import { summarizeWorkouts } from "../core/workout-summary";
import { CliActionError, cliNumberParam, cliStateText, type CliOutcome } from "../../../kit/cli-contract";
import { localDate } from "../../../kit/local-stamp";
import { cliTargetNote, type CliAction, type CliCall } from "../../../kit-obsidian/cli-actions";
import { dailyNotePath } from "../../../kit-obsidian/daily-notes";
import type { CacheRead } from "./codeblock";
import { dailyConfig, previewDailyValues, writeDailyValues } from "./daily-note";

/** What the actions ask of the plugin. */
export interface CliHost {
  readCache(): Promise<CacheRead>;
  getFavorites(): string[];
  setFavorite(id: string, on: boolean): Promise<void>;
  getExportFolder(): string;
  getExportFormat(): string;
}

const METRICS_LIMIT = 20;
const ROWS_LIMIT = 14;
const WORKOUTS_LIMIT = 10;
const MONTHS_LIMIT = 6;
const MAX_LIMIT = 1000;
/** The view models also compute chart geometry; the answers drop it, so the size does not matter. */
const DIMS = { width: 640, height: 160, padding: 20 };
const RANGES: readonly RangeKey[] = ["1M", "3M", "1Y", "all"];

/** What the status says about the cache: counts and dates, no measured value. */
export function cacheFacts(read: CacheRead): Record<string, unknown> {
  const cache = read.cache;
  if (!cache) return { cache: read.state };
  return {
    cache: read.state,
    imported_at: cliStateText(String(cache.importedAt)),
    ...(cache.dateRange ? { data_from: cliStateText(cache.dateRange.from), data_to: cliStateText(cache.dateRange.to) } : {}),
    record_count: cache.recordCount,
    skipped_count: cache.skippedCount,
    metric_count: Object.keys(cache.metrics ?? {}).length,
    workout_count: cache.workouts?.length ?? 0,
    has_activity_rings: cache.activity !== undefined,
    has_sleep_stages: Object.keys(cache.sleepStages ?? {}).length > 0,
  };
}

/** What `health-vitals:status` shows. `seen` is what the last read of the cache file found; the status itself reads no file. */
export function cliState(app: App, host: CliHost, seen: Record<string, unknown> | null): Record<string, unknown> {
  const daily = dailyConfig(app);
  return {
    ...(seen ?? { cache: "not-read" }),
    favorite_count: host.getFavorites().length,
    export_folder: cliStateText(host.getExportFolder()),
    export_format: cliStateText(host.getExportFormat()),
    daily_note_folder: cliStateText(daily.folder),
    daily_note_format: cliStateText(daily.format),
  };
}

async function importedData(host: CliHost): Promise<HealthCache> {
  const read = await host.readCache();
  if (read.cache) return read.cache;
  if (read.state === "outdated") {
    throw new CliActionError("refused", "the imported data was written by an older version of the plugin", "Run the import again in the dashboard.");
  }
  throw new CliActionError("refused", "nothing has been imported yet", "Choose an export in the dashboard of the plugin.");
}

const limitOf = (call: CliCall, name: string, fallback: number): number =>
  cliNumberParam(call.values, name, { fallback, min: 1, max: MAX_LIMIT, whole: true });

const round3 = (n: number | undefined): number | null => (n === undefined ? null : Math.round(n * 1000) / 1000);
const cell = (raw: string | undefined): number | null => (raw === undefined || raw === "" ? null : Number(raw));
const shown = (count: number, total: number, word: string): string => `${count} of ${total} ${word}${total === 1 ? "" : "s"}`;
const withUnit = (value: number | null, unit: string): string => (value === null ? "-" : unit ? `${value} ${unit}` : String(value));
/** Duration series carry minutes, whatever unit the export named. */
const unitOf = (policy: Policy, unit: string): string => (policy === "duration" ? "min" : unit);

function categoryOf(value: string | undefined): Category | null {
  if (value === undefined) return null;
  const hit = CATEGORY_ORDER.find((c) => c === value.toLowerCase());
  if (hit) return hit;
  throw new CliActionError("usage", `unknown category "${value}"`, `category= is one of ${CATEGORY_ORDER.join(", ")}.`);
}

async function listMetrics(host: CliHost, call: CliCall): Promise<CliOutcome> {
  const category = categoryOf(call.values.category);
  const onlyFavorites = call.flags.favorites === true;
  const limit = limitOf(call, "limit", METRICS_LIMIT);
  const cache = await importedData(host);
  const favorites = host.getFavorites();
  // The order of the overview: favorites first, then the categories.
  const overview = buildOverviewVM(cache, favorites, DIMS);
  const tiles = [...overview.favorites, ...overview.sections.flatMap((s) => s.tiles)]
    .filter((tile) => (category === null || tile.category === category) && (!onlyFavorites || favorites.includes(tile.id)));
  const metrics = tiles.slice(0, limit).map((tile) => {
    const series = cache.metrics[tile.id];
    if (!series) throw new Error(`no series for ${tile.id}`);
    const stats = cache.dateRange ? computeStats(series.daily, series.policy, resolveRange("all", cache.dateRange)) : null;
    return {
      metric: tile.id,
      category: tile.category,
      favorite: favorites.includes(tile.id),
      policy: series.policy,
      unit: unitOf(series.policy, series.unit),
      headline: series.policy === "measure" ? "average of the readings" : "average per day with data",
      value: round3(stats ? headlineValue(stats) : undefined),
    };
  });
  const filter = [onlyFavorites ? "favorites" : "", category ?? ""].filter((s) => s !== "").join(", ");
  return {
    summary: `${shown(metrics.length, tiles.length, "metric")} of the imported data${filter ? ` (${filter})` : ""}, over the whole period.`,
    details: metrics.map((m) => `${m.metric} (${m.category}${m.favorite ? ", favorite" : ""}): ${withUnit(m.value, m.unit)}, ${m.headline}`),
    effect: "none",
    data: { total: tiles.length, shown: metrics.length, metrics },
  };
}

function statsData(s: SeriesStats): Record<string, number | null> {
  return s.policy === "measure"
    ? { avg: round3(s.avg), min: round3(s.min), max: round3(s.max), last: round3(s.last) }
    : { avg_per_day: round3(s.avgPerDay), max_day: round3(s.maxDay), total: round3(s.total) };
}

function rangeOf(value: string | undefined): RangeKey {
  if (value === undefined) return "3M";
  const hit = RANGES.find((r) => r.toLowerCase() === value.toLowerCase());
  if (hit) return hit;
  throw new CliActionError("usage", `unknown range "${value}"`, `range= is one of ${RANGES.join(", ")}.`);
}

async function showDetail(host: CliHost, call: CliCall): Promise<CliOutcome> {
  const range = rangeOf(call.values.range);
  const limit = limitOf(call, "limit", ROWS_LIMIT);
  const cache = await importedData(host);
  const name = call.values.metric ?? "";
  const id = resolveMetricId(cache, name);
  if (id === null || !cache.dateRange) {
    throw new CliActionError("not-found", `the imported data has no metric "${name}"`, "health-vitals:metrics lists the metrics.");
  }
  const series = cache.metrics[id];
  if (!series) throw new Error(`no series for ${id}`);
  const window = resolveRange(range, cache.dateRange);
  const stats = statsData(computeStats(series.daily, series.policy, window));
  // The rows the detail tab saves as CSV: oldest first, numbers unformatted.
  const all = buildDetailVM(cache, id, range, DIMS).table.rowsRaw;
  const rows = all.slice(-limit).map((r) => series.policy === "measure"
    ? { period: r[0], avg: cell(r[1]), min: cell(r[2]), max: cell(r[3]) }
    : { period: r[0], value: cell(r[1]) });
  const unit = unitOf(series.policy, series.unit);
  return {
    summary: `${id}, range ${range} (${window.from} to ${window.to}, by ${window.granularity}): the newest ${shown(rows.length, all.length, "row")}.`,
    details: [
      ...Object.entries(stats).map(([k, v]) => `${k}: ${withUnit(v, unit)}`),
      ...rows.map((r) => Object.values(r).map((v) => (v === null ? "-" : String(v))).join("  ")),
    ],
    effect: "none",
    data: {
      metric: id, category: describeMetric(id, series.policy).category, policy: series.policy, unit, range,
      from: window.from, to: window.to, granularity: window.granularity, stats,
      rows_total: all.length, rows_shown: rows.length, rows,
    },
  };
}

async function listWorkouts(host: CliHost, call: CliCall): Promise<CliOutcome> {
  const limit = limitOf(call, "limit", WORKOUTS_LIMIT);
  const monthLimit = limitOf(call, "months", MONTHS_LIMIT);
  const cache = await importedData(host);
  const summary = summarizeWorkouts(cache.workouts, limit);
  const months = summary.monthly.slice(-monthLimit).map((m) => ({ month: m.key, count: m.value, distance_km: m.distanceKm, energy_kcal: m.energyKcal }));
  const recent = summary.recent.map((w) => ({
    type: w.type, date: w.date,
    duration_min: round3(w.durationMin), distance_km: round3(w.distanceKm), energy_kcal: round3(w.energyKcal),
  }));
  return {
    summary: `The newest ${shown(recent.length, cache.workouts.length, "workout")} and ${shown(months.length, summary.monthly.length, "month")} of the imported data.`,
    details: [
      ...months.map((m) => `${m.month}: ${m.count} workouts, ${m.distance_km} km, ${m.energy_kcal} kcal`),
      ...recent.map((w) => `${w.date} ${w.type}: ${withUnit(w.duration_min, "min")}, ${withUnit(w.distance_km, "km")}, ${withUnit(w.energy_kcal, "kcal")}`),
    ],
    effect: "none",
    data: { total: cache.workouts.length, recent_shown: recent.length, recent, months_total: summary.monthly.length, months_shown: months.length, months },
  };
}

async function listActivity(host: CliHost, call: CliCall): Promise<CliOutcome> {
  const limit = limitOf(call, "limit", ROWS_LIMIT);
  const cache = await importedData(host);
  const all = Object.entries(cache.activity ?? {}).sort(([a], [b]) => a.localeCompare(b));
  if (all.length === 0) {
    throw new CliActionError("not-found", "the imported data holds no activity rings", "The export carries them only with an Apple Watch; import a newer export in the dashboard.");
  }
  const days = all.slice(-limit).map(([day, a]) => ({
    day,
    move_kcal: round3(a.moveKcal), move_goal_kcal: round3(a.moveGoalKcal),
    exercise_min: round3(a.exerciseMin), exercise_goal_min: round3(a.exerciseGoalMin),
    stand_hours: round3(a.standHours), stand_goal_hours: round3(a.standGoalHours),
    all_reached: allRingsClosed(a),
  }));
  const reached = days.filter((d) => d.all_reached).length;
  return {
    summary: `The newest ${shown(days.length, all.length, "day")} with activity rings; all three goals reached on ${reached} of them.`,
    details: days.map((d) => `${d.day}: move ${d.move_kcal}/${d.move_goal_kcal} kcal, exercise ${d.exercise_min}/${d.exercise_goal_min} min, stand ${d.stand_hours}/${d.stand_goal_hours} h`),
    effect: "none",
    data: { total: all.length, shown: days.length, all_reached_days: reached, days },
  };
}

async function showSleepStages(host: CliHost, call: CliCall): Promise<CliOutcome> {
  const range = rangeOf(call.values.range);
  const limit = limitOf(call, "limit", ROWS_LIMIT);
  const cache = await importedData(host);
  if (Object.keys(cache.sleepStages ?? {}).length === 0 || !cache.sleepStages || !cache.dateRange) {
    throw new CliActionError("not-found", "the imported data holds no sleep stages", "Import an export with sleep records in the dashboard.");
  }
  const window = resolveRange(range, cache.dateRange);
  const rollup = rollupSleepStages(cache.sleepStages, window);
  const rows = rollup.points.slice(-limit).map((p) => ({
    period: p.key,
    nights: p.nights,
    ...Object.fromEntries(STAGE_ORDER.map((s) => [`${s}_min`, round3(p.stages[s])])),
    awake_min: round3(p.awakeAvg),
  }));
  return {
    summary: `Sleep stages, range ${range} (${window.from} to ${window.to}, by ${window.granularity}): the newest ${shown(rows.length, rollup.points.length, "row")}, minutes per night on average.`,
    details: rows.map((r) => Object.entries(r).map(([k, v]) => `${k}=${String(v)}`).join("  ")),
    effect: "none",
    data: {
      range, from: window.from, to: window.to, granularity: window.granularity,
      nights: rollup.nights, unspecified_only_share: round3(rollup.unspecifiedShare),
      rows_total: rollup.points.length, rows_shown: rows.length, rows,
    },
  };
}

/** `favorite`, both halves. A metric the imported data no longer holds can still be removed, under the id it is stored with. */
async function setFavorite(host: CliHost, call: CliCall, preview: boolean): Promise<CliOutcome> {
  const wanted = call.values.state?.toLowerCase();
  if (wanted !== "on" && wanted !== "off") throw new CliActionError("usage", `"${call.values.state}" is neither on nor off`, "state=on or state=off.");
  const on = wanted === "on";
  const name = call.values.metric ?? "";
  const favorites = host.getFavorites();
  const id = !on && favorites.includes(name) ? name : resolveMetricId(await importedData(host), name);
  if (id === null) throw new CliActionError("not-found", `the imported data has no metric "${name}"`, "health-vitals:metrics lists the metrics.");
  const data = { metric: id, favorite: on };
  if (favorites.includes(id) === on) return { summary: `${id} ${on ? "already is" : "is not"} a favorite.`, effect: "unchanged", data };
  if (!preview) await host.setFavorite(id, on);
  const verb = on ? (preview ? "Would add" : "Added") : preview ? "Would remove" : "Removed";
  return { summary: `${verb} ${id} ${on ? "to" : "from"} the favorites.`, effect: "changed", data };
}

/** `day=` as a moment of that local day (noon, so that no change of the clock moves it); without it, now. */
function dayOf(value: string | undefined): Date {
  if (value === undefined) return new Date();
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (parts) {
    const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]), 12);
    if (localDate(date) === value) return date;
  }
  throw new CliActionError("usage", `"${value}" is not a day`, "day= is a date of the calendar, YYYY-MM-DD.");
}

const noValues = (day: string): CliActionError =>
  new CliActionError("not-found", `the imported data holds no value for ${day}`, "Give another day=, or import a newer export in the dashboard.");
const unreadable = (path: string): CliActionError =>
  new CliActionError("refused", `the frontmatter of ${path} cannot be read; nothing was written`, "Repair the block in the note first.");
const noNote = (path: string): CliActionError =>
  new CliActionError("not-found", `there is no note at ${path}`, "The plugin never creates a daily note; create it first.");
const upToDate = (path: string, day: string): CliOutcome =>
  ({ summary: `${path} already has every health value of ${day}.`, effect: "unchanged", data: { note: path, day, keys: [] } });
const fields = (n: number): string => `${n} health field${n === 1 ? "" : "s"}`;

/** Both halves of `daily-write`: the note named has to be the daily note of the day; then what a write would do, without writing. */
async function plannedDaily(host: CliHost, call: CliCall): Promise<{ date: Date; day: string; cache: HealthCache; outcome: CliOutcome }> {
  const date = dayOf(call.values.day);
  const day = localDate(date);
  const note = cliTargetNote(call);
  const expected = dailyNotePath(dailyConfig(call.app), date);
  if (note.path !== expected) {
    throw new CliActionError("usage", `${note.path} is not the daily note of ${day}`, `The daily note of that day is ${expected} (core plugin "Daily notes"); name it, or give the day= it belongs to.`);
  }
  const cache = await importedData(host);
  const preview = await previewDailyValues(call.app, cache, date);
  if (preview.status === "no-values") throw noValues(preview.day);
  if (preview.status === "no-note") throw noNote(preview.path);
  if (preview.status === "unreadable") throw unreadable(preview.path);
  const outcome: CliOutcome = preview.status === "nothing-new"
    ? upToDate(preview.path, day)
    : {
      summary: `Would add ${fields(preview.keys.length)} of ${day} to the frontmatter of ${preview.path}.`,
      details: preview.keys.map((k) => `${k}: ${preview.values[k]}`),
      effect: "changed",
      paths: [preview.path],
      data: { note: preview.path, day, keys: preview.keys, values: preview.values },
    };
  return { date, day, cache, outcome };
}

async function writeDaily(host: CliHost, call: CliCall): Promise<CliOutcome> {
  const { date, day, cache, outcome } = await plannedDaily(host, call);
  // Nothing to add: the note is not even opened for writing.
  if (outcome.effect === "unchanged") return outcome;
  const result = await writeDailyValues(call.app, cache, date);
  if (result.status === "no-values") throw noValues(result.day);
  if (result.status === "no-note") throw noNote(result.path);
  if (result.status === "unreadable") throw unreadable(result.path);
  if (result.status === "nothing-new") return upToDate(result.path, day);
  return {
    summary: `Added ${fields(result.keys.length)} of ${day} to the frontmatter of ${result.path}.`,
    details: result.keys,
    effect: "changed",
    paths: [result.path],
    data: { note: result.path, day, keys: result.keys },
  };
}

/** The actions of this plugin. */
export function healthCliActions(host: CliHost): CliAction[] {
  return [
    {
      name: "metrics",
      description: "List the metrics of the imported health data with their headline value over the whole period, favorites first. Personal data; cut to limit=.",
      writes: false,
      params: [
        { name: "category", value: "<name>", description: `Only one category: ${CATEGORY_ORDER.join(", ")}.` },
        { name: "favorites", description: "Only the favorites." },
        { name: "limit", value: "<n>", description: `Most metrics listed (default ${METRICS_LIMIT}, at most ${MAX_LIMIT}).` },
      ],
      run: (call) => listMetrics(host, call),
    },
    {
      name: "detail",
      description: "Show one metric: its figures over a range and the newest rows of its value table. Personal data; cut to limit=.",
      writes: false,
      params: [
        { name: "metric", value: "<id>", description: "The metric, as identifier or short form (StepCount).", required: true },
        { name: "range", value: "<range>", description: `The range, ending at the newest imported day: ${RANGES.join(", ")} (default 3M).` },
        { name: "limit", value: "<n>", description: `Most rows, the newest ones (default ${ROWS_LIMIT}, at most ${MAX_LIMIT}).` },
      ],
      run: (call) => showDetail(host, call),
    },
    {
      name: "workouts",
      description: "List the newest workouts and the monthly sums of the imported health data. Personal data; cut to limit= and months=.",
      writes: false,
      params: [
        { name: "limit", value: "<n>", description: `Most workouts, the newest ones (default ${WORKOUTS_LIMIT}, at most ${MAX_LIMIT}).` },
        { name: "months", value: "<n>", description: `Most months, the newest ones (default ${MONTHS_LIMIT}, at most ${MAX_LIMIT}).` },
      ],
      run: (call) => listWorkouts(host, call),
    },
    {
      name: "activity",
      description: "List the activity rings of the newest days: move, exercise and stand with the goal of that day. Personal data; cut to limit=.",
      writes: false,
      params: [{ name: "limit", value: "<n>", description: `Most days, the newest ones (default ${ROWS_LIMIT}, at most ${MAX_LIMIT}).` }],
      run: (call) => listActivity(host, call),
    },
    {
      name: "sleep-stages",
      description: "Show the sleep stages over a range: average minutes per night of deep, core, REM, unspecified and awake. Personal data; cut to limit=.",
      writes: false,
      params: [
        { name: "range", value: "<range>", description: `The range, ending at the newest imported day: ${RANGES.join(", ")} (default 3M).` },
        { name: "limit", value: "<n>", description: `Most rows, the newest ones (default ${ROWS_LIMIT}, at most ${MAX_LIMIT}).` },
      ],
      run: (call) => showSleepStages(host, call),
    },
    {
      name: "daily-write",
      description: "Add the health values of a day to the frontmatter of that day's daily note: only the plugin's health_* fields that are missing, existing values stay. "
        + "The note has to exist; the other lines of the note stay as they are.",
      writes: true,
      dryRun: true,
      scope: ["path", "file"],
      params: [{ name: "day", value: "<YYYY-MM-DD>", description: "The day (default today)." }],
      preview: async (call) => (await plannedDaily(host, call)).outcome,
      run: (call) => writeDaily(host, call),
    },
    {
      name: "favorite",
      description: "Set or remove a metric as a favorite of the dashboard, like the star on its tile. Changes only the settings of the plugin, no note.",
      writes: true,
      dryRun: true,
      stateOnly: true,
      params: [
        { name: "metric", value: "<id>", description: "The metric, as identifier or short form (StepCount).", required: true },
        { name: "state", value: "<on|off>", description: "on makes it a favorite, off removes it.", required: true },
      ],
      preview: (call) => setFavorite(host, call, true),
      run: (call) => setFavorite(host, call, false),
    },
  ];
}
