// vendored from obsidian-kit@0.171.2, src/apps/health-vitals/index.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Health Vitals als App im Kit (Welle 42): Apple-Health-Exporte streamend einlesen, zu Tageswerten verdichten und im Vault ansehen — Dashboard (Übersicht, Detail, Workouts), Codeblock `health-vitals`, Befehl für die Daily Note und Aktionen am Obsidian-CLI.
 *  Das Plugin im Repo trägt nur Manifest, `main.ts` (Klasse `extends Plugin`, ruft `mountHealthVitals`), `styles.css` (`HEALTH_VITALS_CSS` aus `./styles`, `HUB_CSS`, `COLLAPSIBLE_CSS`) und Doku.
 *  Braucht das npm-Paket `fflate` im Plugin (Entpacken von `Export.zip`). Kein Export über das Haupt-Barrel; vendort wird `src/apps/health-vitals/` nach `src/vendor/kit-app/health-vitals/`. */
import type { Plugin } from "obsidian";
import { HealthVitalsApp } from "./obsidian/app";
import { watchExternalSettings } from "../../kit-obsidian/external-settings";
import { START_OVER } from "./strings";

export { HealthVitalsApp } from "./obsidian/app";
export { VIEW_TYPE_DASHBOARD, type DashboardHost, type ExportFormat } from "./obsidian/dashboard-view";
export { HEALTH_VITALS_STRINGS, HEALTH_VITALS_STRINGS_EN, HEALTH_VITALS_STRINGS_DE } from "./strings";

/** Die Methoden, die `mountHealthVitals` am Plugin-Objekt bereitstellt (die Naht für GUI-Smoke und Aufnahme-Treiber). */
const SEAM = [
  "loadPluginData", "getFavorites", "toggleFavorite", "setFavorite", "getExportFolder", "setExportFolder", "getExportFormat", "setExportFormat",
  "getCollapsed", "setCollapsed", "readCache", "loadCache", "writeCache", "onCacheChanged", "createImportController", "pickExport",
] as const;

export type HealthVitalsSeam = Pick<HealthVitalsApp, (typeof SEAM)[number]>;

/** Lädt `data.json` und registriert Texte, Ansicht, Codeblock, Befehle, Einstellungs-Tab, Ribbon und CLI-Aktionen. Aufrufort: `onload`. */
export async function mountHealthVitals(plugin: Plugin): Promise<HealthVitalsApp> {
  const app = new HealthVitalsApp(plugin);
  Object.defineProperties(plugin, Object.fromEntries(SEAM.map((name) => [name, { value: (app[name] as (...args: unknown[]) => unknown).bind(app), configurable: true }])));
  // Vor dem ersten loadData: Sync vom anderen Gerät neu einlesen (Kit `external-settings`). `data` ist privat, gelesen wird es nur zum Vergleich.
  const external = watchExternalSettings(plugin, () => (app as unknown as { data: unknown }).data, (data) => app.reloadSettings(data), { startOver: START_OVER });
  await external.start(() => app.load());
  return app;
}
