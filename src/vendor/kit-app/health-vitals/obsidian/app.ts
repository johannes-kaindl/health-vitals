// vendored from obsidian-kit@0.171.2, src/apps/health-vitals/obsidian/app.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Notice, normalizePath, type Plugin } from "obsidian";
import { readTextOrPrev, replaceTextSafely } from "../../../kit-obsidian/replace-file-safely";
import type { HealthCache } from "../core/types";
import { METRIC_SLEEP_ASLEEP } from "../core/sleep-session";
import type { ImportState } from "../core/import-state";
import { ImportController } from "./import-controller";
import { pickFile } from "../../../kit-obsidian/file-dialog";
import { DashboardView, VIEW_TYPE_DASHBOARD, type DashboardHost, type ExportFormat } from "./dashboard-view";
import { initPluginLanguage } from "../../../kit-obsidian/plugin-language";
import { createSignal } from "../../../kit/typed-emitter";
import { validateSettings, oneOf, check, arrayThen, isPlainObject } from "../../../kit/settings_schema";
import { registerHealthBlock, type CacheRead } from "./codeblock";
import { writeDailyValues } from "./daily-note";
import { cacheFacts, cliState, healthCliActions } from "./cli";
import { registerCliActions } from "../../../kit-obsidian/cli-actions";
import { pluginDir } from "../../../kit-obsidian/plugin-dir";
import { openMainView } from "../../../kit-obsidian/sidebar-view";
import { HealthVitalsSettingTab } from "./settings-tab";
import { t, HEALTH_VITALS_STRINGS } from "../strings";
import { errorMessage } from "../../../kit/error-message";

const CACHE_FILE = "health-cache.json";
/** Muss mit `HealthCache["version"]` übereinstimmen — ältere Caches werden verworfen. */
const CACHE_VERSION = 6;

interface PluginData {
  favorites: string[];
  exportFolder: string;
  exportFormat: ExportFormat;
  collapsed: Record<string, boolean>;
}
const DEFAULT_DATA: PluginData = {
  favorites: [], exportFolder: "", exportFormat: "md", collapsed: {},
};

/**
 * Der Schlaf-Favorit zeigte auf den Apple-Identifier, den es seit Cache-Version 2
 * nicht mehr gibt. Ohne Umschreiben verschwände die Kachel wortlos, und der Stern
 * ließe sich nicht einmal neu setzen — die alte ID taucht in keiner Liste mehr auf.
 * Ziel ist `SleepAsleep`: Wer „Schlaf" favorisiert hat, meinte die geschlafene Zeit,
 * nicht die Zeit im Bett.
 */
function migrateFavorites(favorites: readonly string[]): string[] {
  const out: string[] = [];
  for (const id of favorites) {
    const mapped = id === "HKCategoryTypeIdentifierSleepAnalysis" ? METRIC_SLEEP_ASLEEP : id;
    if (!out.includes(mapped)) out.push(mapped);
  }
  return out;
}

export class HealthVitalsApp implements DashboardHost {
  private readonly cacheChanges = createSignal({ onListenerError: (e) => { console.error("health-vitals: a cache subscriber failed", e); } });
  /** Was der letzte Zugriff auf den Cache fand (Zählwerte, kein Messwert): der Statusbefehl am CLI liest selbst keine Datei. */
  private cacheSeen: Record<string, unknown> | null = null;
  private data: PluginData = validateSettings(DEFAULT_DATA, null);

  private settingTab: HealthVitalsSettingTab | null = null;

  constructor(readonly plugin: Plugin) {}

  /** Einmal aus `onload`: liest `data.json`, meldet Sprache, Ansicht, Codeblock, Befehle, Einstellungs-Tab, Ribbon und die Aktionen am CLI an. */
  async load(): Promise<void> {
    const plugin = this.plugin;
    await this.loadPluginData();

    // Die Sprache vor jedem sichtbaren Text: Obsidian liest Befehlsnamen nur beim Registrieren.
    initPluginLanguage({ strings: HEALTH_VITALS_STRINGS });

    plugin.registerView(VIEW_TYPE_DASHBOARD, (leaf) => new DashboardView(leaf, this));

    registerHealthBlock(plugin, this);

    plugin.addCommand({
      id: "open-dashboard",
      name: t("cmd.openDashboard"),
      callback: () => { void this.activateView(); },
    });
    plugin.addCommand({
      id: "import-export",
      name: t("cmd.import"),
      callback: () => { void this.importCommand(); },
    });
    plugin.addCommand({
      id: "write-daily-values",
      name: t("cmd.writeDaily"),
      callback: () => { void this.writeDailyValuesCommand(); },
    });
    this.settingTab = new HealthVitalsSettingTab(this.app, plugin, this);
    plugin.addSettingTab(this.settingTab);
    plugin.addRibbonIcon("heart-pulse", t("ribbon.tooltip"), () => { void this.activateView(); });
    registerCliActions(plugin, healthCliActions(this), { state: () => cliState(this.app, this, this.cacheSeen) });
  }

  private get app(): Plugin["app"] { return this.plugin.app; }

  /** Block-Host: ein Block meldet sich an, solange er in einer Notiz steht. */
  onCacheChanged(cb: () => void): () => void {
    return this.cacheChanges.on(cb);
  }

  /** Bewusst ausgelöst, nie automatisch: schreibt in eine Notiz, die dem Nutzer gehört. */
  private async writeDailyValuesCommand(): Promise<void> {
    const cache = await this.loadCache();
    if (!cache) { new Notice(t("daily.noCache")); return; }
    try {
      const r = await writeDailyValues(this.app, cache, new Date());
      switch (r.status) {
        case "written": new Notice(t("daily.written", r.keys.length, r.path)); break;
        case "nothing-new": new Notice(t("daily.nothingNew", r.path)); break;
        case "no-note": new Notice(t("daily.noNote", r.path)); break;
        case "no-values": new Notice(t("daily.noValues", r.day)); break;
        case "unreadable": new Notice(t("daily.unreadable", r.path)); break;
      }
    } catch (err) {
      new Notice(t("daily.failed", errorMessage(err)));
    }
  }

  // --- Persistence ---
  async loadPluginData(stored?: unknown): Promise<void> {
    // Feldweise Prüfung statt eines Spreads, plus frischer Klon jedes Defaults: beides
    // rechnet seit Kit 0.27.0 `vendor/kit/settings_schema.ts` (Begründung im Modulkopf
    // dort — data.json liegt im Vault des Nutzers, und eine geteilte Referenz auf die
    // Modul-Vorlage überlebt einen Dev-Hot-Reload). `exportFolder` bekommt bewusst KEINEN
    // Schema-Eintrag: die generische Bauform-Prüfung gegen den Default "" ist bitgleich
    // die frühere `typeof === "string"`-Zeile.
    this.data = validateSettings(DEFAULT_DATA, stored ?? await this.plugin.loadData(), {
      favorites: arrayThen((xs) => migrateFavorites(xs as string[])),
      exportFormat: oneOf(["md", "csv"]),
      collapsed: check(isPlainObject),
    });
  }

  /** data.json kam von außen (Sync): derselbe Prüfweg wie beim Start; abhängige Zustände und der Einstellungs-Tab ziehen nach. */
  async reloadSettings(data: Record<string, unknown>): Promise<void> {
    await this.loadPluginData(data);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD)) {
      if (leaf.view instanceof DashboardView) leaf.view.refreshOverview();
    }
    this.settingTab?.update();
  }

  /** Pfad des Caches im eigenen Plugin-Ordner (`manifest.dir`, sonst `<configDir>/plugins/<id>`: Kit `pluginDir`). */
  private cachePath(): string {
    return normalizePath(`${pluginDir(this.plugin)}/${CACHE_FILE}`);
  }

  // --- DashboardHost ---
  getFavorites(): string[] { return this.data.favorites; }

  async toggleFavorite(id: string): Promise<void> {
    const i = this.data.favorites.indexOf(id);
    if (i >= 0) this.data.favorites.splice(i, 1);
    else this.data.favorites.push(id);
    await this.plugin.saveData(this.data);
  }

  /** Setzt statt umzukehren (der Weg des CLI) und zeichnet offene Dashboards nach, wie es der Stern in der Ansicht tut. */
  async setFavorite(id: string, on: boolean): Promise<void> {
    if (this.data.favorites.includes(id) === on) return;
    await this.toggleFavorite(id);
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD)) {
      if (leaf.view instanceof DashboardView) leaf.view.refreshOverview();
    }
  }

  getExportFolder(): string { return this.data.exportFolder; }
  setExportFolder(v: string): void {
    this.data.exportFolder = v;
    void this.plugin.saveData(this.data);
  }

  getExportFormat(): ExportFormat { return this.data.exportFormat; }
  setExportFormat(f: ExportFormat): void {
    this.data.exportFormat = f;
    void this.plugin.saveData(this.data);
  }

  // Signatur von CollapsibleStorage vorgegeben: synchron, kein Promise. Das
  // Schreiben läuft deshalb bewusst als void-Aufruf nebenher — geht es schief,
  // ist die Folge ein nicht gemerkter Aufklappzustand, kein Datenverlust.
  getCollapsed(key: string): boolean | undefined { return this.data.collapsed[key]; }
  setCollapsed(key: string, collapsed: boolean): void {
    this.data.collapsed[key] = collapsed;
    void this.plugin.saveData(this.data);
  }

  /** Liest den Cache und sagt, WARUM keiner da ist: ein Codeblock in einer Notiz zeigt „noch nichts
   *  importiert" und „Import veraltet" mit verschiedenen Zeilen, das Dashboard nur eine Notice. */
  async readCache(): Promise<CacheRead> {
    const read = await this.readCacheFile();
    this.cacheSeen = cacheFacts(read);
    return read;
  }

  private async readCacheFile(): Promise<CacheRead> {
    try {
      const raw = await readTextOrPrev(this.app.vault.adapter, this.cachePath());
      if (raw === null) return { cache: null, state: "missing" };
      const cache = JSON.parse(raw) as HealthCache;
      // Ein Cache aus einer älteren Version kann Felder vermissen oder mit anderer
      // Semantik befüllt sein (bisherige Sprünge: Version 1→2 Schlafphasen-Fix,
      // 2→3 Workout-Kennzahlen, 3→4 Stehstunden zählen Stood-Records statt Dauer, 4→5 Aktivitätsringe aus ActivitySummary, 5→6 Tagessummen, Geräte und Prozente).
      // Umrechnen geht generell nicht: Was fehlt, lässt sich nicht rekonstruieren. Also
      // verwerfen und neu einlesen lassen — stillschweigend weiterzuverwenden hieße, den
      // Fehler zu konservieren.
      if (cache?.version !== CACHE_VERSION) return { cache: null, state: "outdated" };
      return { cache, state: "ok" };
    } catch {
      return { cache: null, state: "missing" };
    }
  }

  async loadCache(): Promise<HealthCache | null> {
    const r = await this.readCache();
    // Sichtbar machen: Ohne Hinweis stünde der Nutzer vor einem leeren Dashboard
    // und hielte das für Datenverlust statt für eine nötige Neuberechnung.
    if (r.state === "outdated") new Notice(t("notice.cacheOutdated"), 10000);
    return r.cache;
  }

  async writeCache(cache: HealthCache): Promise<void> {
    const written = await replaceTextSafely(this.app.vault.adapter, this.cachePath(), JSON.stringify(cache));
    if (!written.ok) throw new Error(written.message);
    this.cacheSeen = cacheFacts({ cache, state: "ok" });
    // Offene Notizen mit Codeblöcken zeigen sonst stumm alte Zahlen.
    this.cacheChanges.emit();
  }

  createImportController(onState: (s: ImportState) => void): ImportController {
    // Kein zusätzliches Notice bei "failed": Der Fehler erscheint bereits im
    // Import-Screen selbst — die Spec verlangt ausdrücklich "nicht als wegklickbare
    // Notice". Fix 3 (onClose bricht den Import ab) macht das frühere Argument, die
    // View könnte beim Fehlschlag bereits geschlossen sein, weitgehend hinfällig.
    return new ImportController(this, onState);
  }

  pickExport(): Promise<File | null> {
    return pickFile(activeDocument, ".zip,.xml");
  }

  private async activateView(): Promise<DashboardView | null> {
    const leaf = await openMainView(this.app.workspace, VIEW_TYPE_DASHBOARD);
    return leaf?.view instanceof DashboardView ? leaf.view : null;
  }

  private async importCommand(): Promise<void> {
    await (await this.activateView())?.importNew();
  }
}
