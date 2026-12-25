// vendored from obsidian-kit@0.171.0, src/apps/health-vitals/obsidian/daily-note.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { getFrontMatterInfo, parseYaml, type App, type TFile } from "obsidian";
import { dailyValues } from "../core/daily-values";
import type { HealthCache } from "../core/types";
import { isRecord } from "../../../kit/is-record";
import { localDate } from "../../../kit/local-stamp";
import { patchFrontmatter } from "../../../kit/frontmatter-patch";
import { editNote } from "../../../kit-obsidian/edit-note";
import { DAILY_NOTES_DEFAULTS, dailyNotePath, readDailyNotesConfig, type DailyNotesConfig } from "../../../kit-obsidian/daily-notes";

export type DailyWriteResult =
  | { status: "written"; path: string; keys: string[] }
  | { status: "nothing-new"; path: string }
  | { status: "no-note"; path: string }
  | { status: "no-values"; day: string }
  | { status: "unreadable"; path: string };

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

type DailyPatch = { status: "ready"; content: string; keys: string[] } | { status: "unreadable" };

/**
 * Der Notiztext mit den fehlenden Tageswerten, und welche Schlüssel dafür neu sind. „Vorhanden“ heißt: der Schlüssel steht im
 * Block, egal mit welchem Wert. `patchFrontmatter` hängt nur an und lässt jede andere Zeile byte-gleich — Listen in Klammerform
 * und YAML-Kommentare der fremden Notiz bleiben, was `processFrontMatter` nicht konnte (es schreibt den Block neu). Eine Notiz
 * ohne Block bekommt einen. Ein Block, den Obsidian nicht als Felder liest, wird nicht angefasst.
 */
function patchDaily(text: string, values: Record<string, number>): DailyPatch {
  const info = getFrontMatterInfo(text);
  if (info.exists) {
    try {
      const fields: unknown = parseYaml(info.frontmatter);
      if (fields !== null && fields !== undefined && !isRecord(fields)) return { status: "unreadable" };
    } catch {
      return { status: "unreadable" };
    }
  }
  let content = text;
  const keys: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    // Ein Schlüssel je Aufruf: so steht fest, welche neu sind.
    const patched = patchFrontmatter(content, { ensure: { [key]: value }, create: true });
    if (!patched.ok) return { status: "unreadable" };
    if (patched.changed) keys.push(key);
    content = patched.content;
  }
  return { status: "ready", content, keys };
}

/**
 * Schreibt die Tageswerte des Caches in die Daily Note von `now`. Legt keine Notiz an, fasst nur
 * die eigenen `health_*`-Felder an und lässt vorhandene Werte und den Rest der Notiz stehen ({@link patchDaily}).
 * Steht nichts zu schreiben an, wird die Notiz nicht geschrieben. Die Daily Note ist oft offen: `editNote` ändert sie dann im Editor;
 * kommt die Änderung nicht auf die Platte, wirft es mit dem Namen der Notiz.
 */
export async function writeDailyValues(app: App, cache: HealthCache, now: Date): Promise<DailyWriteResult> {
  const target = dailyTarget(app, cache, now);
  if (target.status !== "ready") return target;
  const { path, file, values } = target;
  // `editNote` darf mehrmals rechnen; es zählt der letzte Durchgang.
  const seen: { last: DailyPatch } = { last: { status: "unreadable" } };
  await editNote(app, file, (text) => {
    const patch = patchDaily(text, values);
    seen.last = patch;
    return patch.status === "ready" && patch.keys.length > 0 ? patch.content : null;
  });
  const { last } = seen;
  if (last.status === "unreadable") return { status: "unreadable", path };
  return last.keys.length > 0 ? { status: "written", path, keys: last.keys } : { status: "nothing-new", path };
}

/** Was {@link writeDailyValues} jetzt täte; liest nur. */
export async function previewDailyValues(app: App, cache: HealthCache, now: Date): Promise<DailyPreview> {
  const target = dailyTarget(app, cache, now);
  if (target.status !== "ready") return target;
  const { path, file, values } = target;
  const planned = patchDaily(await app.vault.read(file), values);
  if (planned.status === "unreadable") return { status: "unreadable", path };
  const { keys } = planned;
  if (keys.length === 0) return { status: "nothing-new", path };
  return { status: "written", path, keys, values: Object.fromEntries(keys.map((k) => [k, values[k] ?? 0])) };
}
