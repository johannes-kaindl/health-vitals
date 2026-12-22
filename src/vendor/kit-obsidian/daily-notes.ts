// vendored from obsidian-kit@0.160.0, src/obsidian/daily-notes.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { normalizePath } from "obsidian";
import { callableMoment } from "./moment";

/** Ordner und Datumsformat des Kern-Plugins „Daily notes“. */
export interface DailyNotesConfig { folder: string; format: string }

/** Was das Kern-Plugin selbst annimmt, wenn nichts gesetzt ist: Vault-Wurzel und `YYYY-MM-DD`. */
export const DAILY_NOTES_DEFAULT_FORMAT = "YYYY-MM-DD";
export const DAILY_NOTES_DEFAULTS: Readonly<DailyNotesConfig> = Object.freeze({ folder: "", format: DAILY_NOTES_DEFAULT_FORMAT });

/** Ordner und Format des Kern-Plugins „Daily notes“, oder `null`, wenn es (oder seine interne API) nicht erreichbar ist. Wirft nie.
 *
 *  Die API (`app.internalPlugins`) ist intern und undokumentiert, deshalb defensiv gelesen: jedes fehlende Zwischenglied und jede
 *  Ausnahme ergibt `null`. `null` sagt „nicht lesbar“ — ein Plugin, das die Werte nur übernehmen will, wenn es sie gibt (kuro-gamification
 *  beim Erst-Start), prüft darauf; ein Plugin, das immer einen Pfad braucht (health-vitals), nimmt `?? DAILY_NOTES_DEFAULTS`.
 *
 *  Ist das Kern-Plugin lesbar, aber ein Wert ungesetzt, gilt, was Obsidian selbst annimmt: Ordner leer (Vault-Wurzel), Format
 *  `YYYY-MM-DD`. Beide Werte sind getrimmt; ein Nicht-String zählt als ungesetzt.
 *
 *  **Grenze:** gelesen wird nur das Kern-Plugin. Ist das Community-Plugin „Periodic Notes“ aktiv, kann dessen Einstellung (`periodic-notes/daily-notes.json`)
 *  von der des Kern-Plugins abweichen; beide Träger (health-vitals, kuro-gamification) hatten diese Lücke schon. */
export function readDailyNotesConfig(app: unknown): DailyNotesConfig | null {
  try {
    const internal = (app as {
      internalPlugins?: { getPluginById?: (id: string) => { instance?: { options?: { folder?: unknown; format?: unknown } } } | null };
    } | null | undefined)?.internalPlugins;
    const options = internal?.getPluginById?.("daily-notes")?.instance?.options;
    if (options === undefined || options === null || typeof options !== "object") return null;
    const folder = typeof options.folder === "string" ? options.folder.trim() : "";
    const format = typeof options.format === "string" && options.format.trim() !== "" ? options.format.trim() : DAILY_NOTES_DEFAULT_FORMAT;
    return { folder, format };
  } catch {
    return null;
  }
}

/** Vault-Pfad der Daily Note von `date` (Ortszeit): `<Ordner>/<Datum im Format>.md`, normalisiert. Das Format darf Schrägstriche tragen
 *  (`YYYY/MM/YYYY-MM-DD`); dann entstehen Unterordner. Ein leeres Format fällt auf den Default (wie Obsidian). */
export function dailyNotePath(config: DailyNotesConfig, date: Date): string {
  const format = config.format.trim() === "" ? DAILY_NOTES_DEFAULT_FORMAT : config.format;
  const name = callableMoment(date).format(format);
  const folder = config.folder.trim();
  return normalizePath(folder === "" ? `${name}.md` : `${folder}/${name}.md`);
}

/** Umkehrung von {@link dailyNotePath}: das Datum (Ortszeit) der Daily Note unter dem Vault-Pfad `path`, oder `null`, wenn der Pfad keine
 *  ist (keine `.md`-Datei, außerhalb des Ordners, Name passt nicht). Gelesen wird **streng** nach dem Format (`13-14-2026` ist kein Datum):
 *  zuerst der Pfad unter dem Ordner (Formate mit Unterordnern wie `YYYY/MM/DD`), dann der Dateiname allein (eine Note, die in einem
 *  Unterordner abgelegt wurde). Ein leeres Format fällt auf den Default.
 *
 *  Gilt ebenso für Wochennotizen (`{ folder, format: "GGGG-[W]WW" }`): das Ergebnis ist ein Tag der Woche, die ISO-Woche liefert
 *  `callableMoment(date).format("GGGG-[W]WW")` (Wochenjahr `GGGG`, sonst rutscht der Jahreswechsel in die falsche Woche). */
export function dailyNoteDate(config: DailyNotesConfig, path: string): Date | null {
  const format = config.format.trim() === "" ? DAILY_NOTES_DEFAULT_FORMAT : config.format;
  const normalized = normalizePath(path);
  if (!normalized.endsWith(".md")) return null;
  const folder = config.folder.trim() === "" ? "" : normalizePath(config.folder.trim());
  const prefix = folder === "" || folder === "/" ? "" : `${folder}/`;
  if (!normalized.startsWith(prefix)) return null;
  const rel = normalized.slice(prefix.length, -".md".length);
  for (const name of [rel, rel.slice(rel.lastIndexOf("/") + 1)]) {
    const parsed = callableMoment(name, format, true);
    if (parsed.isValid()) return parsed.toDate();
  }
  return null;
}
