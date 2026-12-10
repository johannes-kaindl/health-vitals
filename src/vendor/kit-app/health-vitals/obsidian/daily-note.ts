// vendored from obsidian-kit@0.145.0, src/apps/health-vitals/obsidian/daily-note.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { getFrontMatterInfo, parseYaml, type App, type TFile } from "obsidian";
import { dailyValues } from "../core/daily-values";
import type { HealthCache } from "../core/types";
import { isRecord } from "../../../kit/is-record";
import { mergeMissing } from "../../../kit/merge-missing";
import { localDate } from "../../../kit/local-stamp";
import { DAILY_NOTES_DEFAULTS, dailyNotePath, readDailyNotesConfig, type DailyNotesConfig } from "../../../kit-obsidian/daily-notes";

export type DailyWriteResult =
  | { status: "written"; path: string; keys: string[] }
  | { status: "nothing-new"; path: string }
  | { status: "no-note"; path: string }
  | { status: "no-values"; day: string };

/** Was ein Schreiben jetzt täte; `unreadable`: das Frontmatter der Notiz lässt sich nicht als Felder lesen. */
export type DailyPreview =
  | { status: "written"; path: string; keys: string[]; values: Record<string, number> }
  | { status: "nothing-new"; path: string }
  | { status: "no-note"; path: string }
  | { status: "no-values"; day: string }
  | { status: "unreadable"; path: string };

/** Ordner und Format, nach denen der Pfad der Daily Note entsteht. */
export function dailyConfig(app: App): DailyNotesConfig {
  return readDailyNotesConfig(app) ?? DAILY_NOTES_DEFAULTS;
}

type DailyTarget =
  | { status: "ready"; path: string; file: TFile; values: Record<string, number> }
  | { status: "no-note"; path: string }
  | { status: "no-values"; day: string };

/** Der gemeinsame Anfang von Schreiben und Vorschau: gibt es Werte für den Tag, und gibt es die Notiz? */
function dailyTarget(app: App, cache: HealthCache, now: Date): DailyTarget {
  const day = localDate(now);
  const values = dailyValues(cache, day);
  if (Object.keys(values).length === 0) return { status: "no-values", day };
  const path = dailyNotePath(dailyConfig(app), now);
  const file = app.vault.getFileByPath(path);
  return file === null ? { status: "no-note", path } : { status: "ready", path, file, values };
}

/**
 * Schreibt die Tageswerte des Caches in die Daily Note von `now`. Legt keine Notiz an, fasst nur
 * die eigenen `health_*`-Felder an und lässt vorhandene Werte stehen (`processFrontMatter`
 * schreibt das Frontmatter, nicht den Text darunter).
 */
export async function writeDailyValues(app: App, cache: HealthCache, now: Date): Promise<DailyWriteResult> {
  const target = dailyTarget(app, cache, now);
  if (target.status !== "ready") return target;
  const { path, file, values } = target;
  let keys: string[] = [];
  await app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
    keys = mergeMissing(fm, values);
  });
  return keys.length > 0 ? { status: "written", path, keys } : { status: "nothing-new", path };
}

/** Was {@link writeDailyValues} jetzt täte; liest nur. Dieselbe Entscheidung (`mergeMissing`), auf einer Kopie der Felder. */
export async function previewDailyValues(app: App, cache: HealthCache, now: Date): Promise<DailyPreview> {
  const target = dailyTarget(app, cache, now);
  if (target.status !== "ready") return target;
  const { path, file, values } = target;
  const info = getFrontMatterInfo(await app.vault.read(file));
  let fields: unknown = null;
  if (info.exists) {
    try {
      fields = parseYaml(info.frontmatter);
    } catch {
      return { status: "unreadable", path };
    }
  }
  if (fields !== null && fields !== undefined && !isRecord(fields)) return { status: "unreadable", path };
  const keys = mergeMissing({ ...(isRecord(fields) ? fields : {}) }, values);
  if (keys.length === 0) return { status: "nothing-new", path };
  return { status: "written", path, keys, values: Object.fromEntries(keys.map((k) => [k, values[k] ?? 0])) };
}
