// The plugin's commands at the Obsidian CLI, wired through the real `onload` against the kit mock (`runCli` stands in for the
// CLI). Vault and health values are invented. What only the real CLI can show is not claimed here.
import { beforeEach, describe, expect, it, vi } from "vitest";

// The kit mock has no YAML reader. This one knows flat `key: value` lines, which is all these notes hold, and throws on the rest.
vi.mock("obsidian", async () => ({
  ...(await import("../vendor/kit/obsidian-mock")),
  parseYaml: (yaml: string) => readFlatYaml(yaml),
}));

function readFlatYaml(yaml: string): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const line of yaml.split("\n").filter((l) => l.trim() !== "")) {
    const m = /^([\w-]+):\s*(.*)$/.exec(line);
    if (!m) throw new Error("bad yaml");
    out[m[1]] = /^-?\d+(\.\d+)?$/.test(m[2]) ? Number(m[2]) : m[2];
  }
  return Object.keys(out).length ? out : null;
}

import { Plugin, TFile, getFrontMatterInfo, makeFakeApp, runCli } from "../vendor/kit/obsidian-mock";
import AppleHealthPlugin from "../../src/main";
import { localDate } from "../../src/vendor/kit/local-stamp";
import { healthCliActions } from "../../src/obsidian/cli";
import { registerCliActions } from "../../src/vendor/kit-obsidian/cli-actions";
import { validateCliEnvelope, validateCliStatus } from "../../src/vendor/kit/cli-contract";
import type { HealthCache } from "../../src/core/types";

const COMMANDS = ["health-vitals:status", "health-vitals:metrics", "health-vitals:detail", "health-vitals:workouts", "health-vitals:daily-write"];
const MANIFEST = { id: "health-vitals", name: "Health Vitals", version: "9.9.9", dir: ".obsidian/plugins/health-vitals" };
const STEPS = "HKQuantityTypeIdentifierStepCount";
const HR = "HKQuantityTypeIdentifierRestingHeartRate";

const CACHE: HealthCache = {
  version: 5, sourceFile: "invented.zip", importedAt: "2026-03-10T08:00:00", recordCount: 40, skippedCount: 1,
  dateRange: { from: "2026-03-01", to: "2026-03-03" },
  metrics: {
    [STEPS]: { unit: "count", policy: "sum", daily: { "2026-03-01": { sum: 1111, count: 1 }, "2026-03-02": { sum: 2222, count: 1 }, "2026-03-03": { sum: 3333, count: 1 } } },
    [HR]: { unit: "count/min", policy: "measure", daily: { "2026-03-02": { min: 50, max: 60, avg: 55, count: 2 } } },
    SleepAsleep: { unit: "min", policy: "duration", daily: { "2026-03-02": { minutes: 450, count: 1 } } },
  },
  workouts: [
    { type: "HKWorkoutActivityTypeRunning", start: "2026-02-10T07:00", durationMin: 31, distanceKm: 5.5, energyKcal: 321 },
    { type: "HKWorkoutActivityTypeYoga", start: "2026-03-02T19:00", durationMin: 20 },
  ],
};

interface World { cache?: string | null; notes?: Record<string, string>; data?: unknown }

async function setup(world: World = {}) {
  const app = makeFakeApp();
  const notes = new Map<string, string>(Object.entries(world.notes ?? {}));
  const files = new Map<string, TFile>([...notes.keys()].map((p) => [p, new TFile(p)]));
  const writes: string[] = [];
  const cache = world.cache === undefined ? JSON.stringify(CACHE) : world.cache;
  app.vault.adapter.read = async () => { if (cache === null) throw new Error("ENOENT"); return cache; };
  app.vault.adapter.write = async (path: string) => { writes.push(path); };
  app.vault.getAbstractFileByPath = (path: string) => files.get(path) ?? null;
  app.vault.getFiles = () => [...files.values()];
  app.vault.read = async (file: TFile) => notes.get(file.path) ?? "";
  app.metadataCache.getFirstLinkpathDest = (name: string) => files.get(`Daily/${name}.md`) ?? files.get(`${name}.md`) ?? null;
  app.internalPlugins = { getPluginById: () => ({ instance: { options: { folder: "Daily", format: "YYYY-MM-DD" } } }) };
  app.fileManager.processFrontMatter = async (file: TFile, edit: (fm: Record<string, unknown>) => void) => {
    const text = notes.get(file.path) ?? "";
    const info = getFrontMatterInfo(text);
    const fm = (info.exists ? readFlatYaml(info.frontmatter) : null) ?? {};
    edit(fm);
    const block = Object.entries(fm).map(([k, v]) => `${k}: ${String(v)}`).join("\n");
    notes.set(file.path, `---\n${block}\n---\n${text.slice(info.contentStart)}`);
    writes.push(file.path);
  };
  const plugin = new AppleHealthPlugin(app as never, MANIFEST as never);
  const anyPlugin = plugin as unknown as { loadData: () => Promise<unknown>; saveData: (d: unknown) => Promise<void> };
  anyPlugin.loadData = async () => world.data ?? { favorites: [HR] };
  anyPlugin.saveData = async () => { writes.push("data.json"); };
  await plugin.onload();
  return { plugin, app, notes, writes };
}

type Envelope = { ok: boolean; effect?: string; paths?: string[]; dry_run?: boolean; planned?: { effect: string; paths: string[] }; data?: any; error?: { code: string; message: string; hint?: string } };

async function json(plugin: unknown, action: string, params: Record<string, string> = {}): Promise<Envelope> {
  const out = await runCli(plugin, `health-vitals:${action}`, { ...params, format: "json" });
  const envelope = JSON.parse(out) as Envelope;
  expect(validateCliEnvelope(envelope)).toEqual([]);
  return envelope;
}
const text = (plugin: unknown, action: string, params: Record<string, string> = {}) => runCli(plugin, `health-vitals:${action}`, params);

describe("registration", () => {
  it("binds the status command and the four actions, without a defect", async () => {
    const { plugin } = await setup();
    expect(Object.keys((plugin as unknown as { cliHandlers: object }).cliHandlers)).toEqual(COMMANDS);
    const fresh = new Plugin(makeFakeApp(), MANIFEST);
    const registered = registerCliActions(fresh as never, healthCliActions(plugin), { state: () => ({}) });
    expect(registered.defects).toEqual([]);
    expect(registered.commands).toEqual(COMMANDS);
  });

  it("loads where the app has no registerCliHandler", async () => {
    const proto = Plugin.prototype as unknown as { registerCliHandler?: unknown };
    const saved = proto.registerCliHandler;
    proto.registerCliHandler = undefined;
    try {
      const { plugin } = await setup();
      expect(plugin.getFavorites()).toEqual([HR]);
    } finally {
      proto.registerCliHandler = saved;
    }
  });
});

describe("status", () => {
  it("shows settings and, after a first read, counts and dates of the cache; never a measured value or the file name", async () => {
    const { plugin } = await setup();
    const before = await json(plugin, "status");
    expect(validateCliStatus(before)).toEqual([]);
    expect(before.data.state).toEqual({ cache: "not-read", favorite_count: 1, export_folder: "", export_format: "md", daily_note_folder: "Daily", daily_note_format: "YYYY-MM-DD" });
    await json(plugin, "metrics");
    const after = await json(plugin, "status");
    expect(validateCliStatus(after)).toEqual([]);
    expect(after.data.state).toMatchObject({ cache: "ok", data_from: "2026-03-01", data_to: "2026-03-03", record_count: 40, skipped_count: 1, metric_count: 3, workout_count: 2, has_activity_rings: false, has_sleep_stages: false });
    expect(JSON.stringify(after)).not.toMatch(/1111|2222|3333|invented\.zip/);
  });

  it("says missing after a read that found nothing, and ok after an import wrote the cache", async () => {
    const { plugin } = await setup({ cache: null });
    await json(plugin, "metrics");
    expect((await json(plugin, "status")).data.state.cache).toBe("missing");
    await plugin.writeCache(CACHE);
    expect((await json(plugin, "status")).data.state).toMatchObject({ cache: "ok", metric_count: 3 });
  });
});

describe("metrics", () => {
  it("lists favorites first with the headline value of the whole period, and writes nothing", async () => {
    const { plugin, writes } = await setup();
    const out = await json(plugin, "metrics");
    expect(out).toMatchObject({ ok: true, effect: "none", data: { total: 3, shown: 3 } });
    expect(out.data.metrics[0]).toEqual({ metric: HR, category: "heart", favorite: true, policy: "measure", unit: "count/min", headline: "average of the readings", value: 55 });
    expect(out.data.metrics.find((m: any) => m.metric === STEPS)).toMatchObject({ value: 2222, headline: "average per day with data" });
    expect(out.data.metrics.find((m: any) => m.metric === "SleepAsleep")).toMatchObject({ value: 450, unit: "min" });
    expect(writes).toEqual([]);
  });

  it("filters by category and favorites, and cuts to limit=", async () => {
    const { plugin } = await setup();
    expect((await json(plugin, "metrics", { category: "activity" })).data).toMatchObject({ total: 1, metrics: [{ metric: STEPS }] });
    expect((await json(plugin, "metrics", { favorites: "true" })).data).toMatchObject({ total: 1, metrics: [{ metric: HR }] });
    expect((await json(plugin, "metrics", { limit: "2" })).data).toMatchObject({ total: 3, shown: 2 });
  });

  it("cuts to 20 without limit=", async () => {
    const metrics = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`HKQuantityTypeIdentifierInvented${i}`, CACHE.metrics[STEPS]]));
    const { plugin } = await setup({ cache: JSON.stringify({ ...CACHE, metrics }) });
    expect((await json(plugin, "metrics")).data).toMatchObject({ total: 25, shown: 20 });
  });

  it("answers in text and refuses what it does not know", async () => {
    const { plugin } = await setup();
    expect(await text(plugin, "metrics")).toContain("3 of 3 metrics of the imported data");
    expect((await json(plugin, "metrics", { category: "mood" })).error?.code).toBe("usage");
    expect((await json(plugin, "metrics", { limit: "0" })).error?.code).toBe("usage");
    expect((await json(plugin, "metrics", { bogus: "1" })).error?.code).toBe("usage");
  });

  it("is refused without imported data and with an outdated cache", async () => {
    expect((await json((await setup({ cache: null })).plugin, "metrics")).error).toMatchObject({ code: "refused", message: "nothing has been imported yet" });
    expect((await json((await setup({ cache: JSON.stringify({ ...CACHE, version: 4 }) })).plugin, "metrics")).error?.message).toContain("older version");
  });
});

describe("detail", () => {
  it("gives the figures and the newest rows of a sum metric", async () => {
    const { plugin, writes } = await setup();
    const out = await json(plugin, "detail", { metric: "stepcount", limit: "2" });
    expect(out).toMatchObject({ ok: true, effect: "none", data: { metric: STEPS, range: "3M", granularity: "day", stats: { avg_per_day: 2222, max_day: 3333, total: 6666 }, rows_total: 3, rows_shown: 2 } });
    expect(out.data.rows).toEqual([{ period: "2026-03-02", value: 2222 }, { period: "2026-03-03", value: 3333 }]);
    expect(writes).toEqual([]);
  });

  it("gives average, minimum and maximum for measurements, by month over all", async () => {
    const { plugin } = await setup();
    const out = await json(plugin, "detail", { metric: HR, range: "ALL" });
    expect(out.data).toMatchObject({ range: "all", granularity: "month", stats: { avg: 55, min: 50, max: 60, last: 55 }, rows: [{ period: "2026-03", avg: 55, min: 50, max: 60 }] });
    expect(await text(plugin, "detail", { metric: HR })).toContain("range 3M");
  });

  it("names each way it can fail", async () => {
    const { plugin } = await setup();
    expect((await json(plugin, "detail")).error?.code).toBe("usage");
    expect((await json(plugin, "detail", { metric: "Nothing" })).error?.code).toBe("not-found");
    expect((await json(plugin, "detail", { metric: "StepCount", range: "2W" })).error?.code).toBe("usage");
    expect((await json(plugin, "detail", { metric: "StepCount", limit: "x" })).error?.code).toBe("usage");
    expect((await json(plugin, "detail", { metric: "StepCount", compare: HR })).error?.code).toBe("usage");
    expect((await json((await setup({ cache: null })).plugin, "detail", { metric: "StepCount" })).error?.code).toBe("refused");
  });
});

describe("workouts", () => {
  it("lists the newest workouts and months, cut to limit= and months=", async () => {
    const { plugin, writes } = await setup();
    const out = await json(plugin, "workouts", { limit: "1", months: "1" });
    expect(out).toMatchObject({ ok: true, effect: "none", data: { total: 2, recent_shown: 1, months_total: 2, months_shown: 1 } });
    expect(out.data.recent).toEqual([{ type: "HKWorkoutActivityTypeYoga", date: "2026-03-02", duration_min: 20, distance_km: null, energy_kcal: null }]);
    expect(out.data.months).toEqual([{ month: "2026-03", count: 1, distance_km: 0, energy_kcal: 0 }]);
    expect((await json(plugin, "workouts")).data).toMatchObject({ recent_shown: 2, months_shown: 2 });
    expect(writes).toEqual([]);
  });

  it("names each way it can fail", async () => {
    const { plugin } = await setup();
    expect((await json(plugin, "workouts", { months: "0" })).error?.code).toBe("usage");
    expect((await json(plugin, "workouts", { vault: "other" })).error?.code).toBe("usage");
    expect((await json((await setup({ cache: null })).plugin, "workouts")).error?.code).toBe("refused");
  });
});

/** A real call and a dry run. */
const BOTH: Record<string, string>[] = [{}, { "dry-run": "true" }];

describe("daily-write", () => {
  const NOTE = "Daily/2026-03-02.md";
  const day = "2026-03-02";
  const notes = { [NOTE]: "---\nmood: fine\n---\ntext\n", "Daily/2026-03-03.md": "plain\n", "Other.md": "other\n", "Daily/2026-03-09.md": "later\n" };
  let world: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => { world = await setup({ notes }); });

  it("plans without writing, then writes the planned note, then finds nothing to do", async () => {
    const { plugin, writes } = world;
    const planned = await json(plugin, "daily-write", { path: NOTE, day, "dry-run": "true" });
    expect(planned).toMatchObject({ ok: true, dry_run: true, planned: { effect: "changed", paths: [NOTE] }, data: { keys: ["health_steps", "health_sleep_h", "health_resting_hr"], values: { health_steps: 2222, health_sleep_h: 7.5, health_resting_hr: 55 } } });
    expect(writes).toEqual([]);
    const done = await json(plugin, "daily-write", { path: NOTE, day });
    expect(done).toMatchObject({ ok: true, effect: "changed", paths: [NOTE], data: { note: NOTE, day } });
    expect(world.notes.get(NOTE)).toContain("mood: fine\nhealth_steps: 2222");
    expect(writes).toEqual([NOTE]);
    expect(await json(plugin, "daily-write", { path: NOTE, day })).toMatchObject({ ok: true, effect: "unchanged", data: { keys: [] } });
    expect(writes).toEqual([NOTE]);
  });

  it("leaves a value that is there", async () => {
    world.notes.set(NOTE, "---\nhealth_steps: 7\n---\n");
    const done = await json(world.plugin, "daily-write", { path: NOTE, day });
    expect(done.data.keys).toEqual(["health_sleep_h", "health_resting_hr"]);
    expect(world.notes.get(NOTE)).toContain("health_steps: 7");
  });

  it("takes file= and a note without frontmatter", async () => {
    expect(await json(world.plugin, "daily-write", { file: "2026-03-03", day: "2026-03-03" })).toMatchObject({ ok: true, effect: "changed", paths: ["Daily/2026-03-03.md"] });
  });

  it("takes today without day=", async () => {
    const today = localDate(new Date());
    const path = `Daily/${today}.md`;
    const cache = { ...CACHE, metrics: { [STEPS]: { unit: "count", policy: "sum" as const, daily: { [today]: { sum: 9, count: 1 } } } } };
    const { plugin } = await setup({ cache: JSON.stringify(cache), notes: { [path]: "" } });
    expect(await json(plugin, "daily-write", { path })).toMatchObject({ ok: true, effect: "changed", data: { day: today } });
  });

  it.each([
    ["without a note", {}, "usage"],
    ["an unknown parameter", { path: NOTE, day, force: "true" }, "usage"],
    ["a note that is not there", { path: "Daily/2026-03-01.md", day: "2026-03-01" }, "not-found"],
    ["a note that is not the daily note of the day", { path: "Other.md", day }, "usage"],
    ["a day that is none", { path: NOTE, day: "2026-02-30" }, "usage"],
    ["a day without values", { path: "Daily/2026-03-09.md", day: "2026-03-09" }, "not-found"],
  ])("answers %s and writes nothing", async (_label, params, code) => {
    for (const extra of BOTH) {
      expect((await json(world.plugin, "daily-write", { ...params, ...extra })).error?.code).toBe(code);
    }
    expect(world.writes).toEqual([]);
  });

  it.each(["---\n- a list\n---\n", "---\nbroken line\n---\n"])("refuses a frontmatter it cannot read: %j", async (body) => {
    world.notes.set(NOTE, body);
    for (const extra of BOTH) {
      expect((await json(world.plugin, "daily-write", { path: NOTE, day, ...extra })).error?.code).toBe("refused");
    }
    expect(world.writes).toEqual([]);
  });

  it("is refused without imported data", async () => {
    const { plugin, writes } = await setup({ cache: null, notes });
    expect((await json(plugin, "daily-write", { path: NOTE, day })).error?.code).toBe("refused");
    expect(writes).toEqual([]);
  });
});
