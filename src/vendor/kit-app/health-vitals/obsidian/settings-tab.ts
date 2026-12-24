// vendored from obsidian-kit@0.164.3, src/apps/health-vitals/obsidian/settings-tab.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Deklarativer Einstellungs-Tab (Floor 1.15.1): der Host zeichnet aus `getSettingDefinitions()`.
import { PluginSettingTab, type App, type Plugin, type SettingDefinitionItem } from "obsidian";
import { installSettingsOverviewRefresh, settingsOverviewDefinitions, type SettingsArea } from "../../../kit-obsidian/settings-overview";
import { debounced } from "../../../kit/debounce";
import { exportFormatLabel, getLang, t } from "../strings";
import type { DashboardHost } from "./dashboard-view";

/** Der Teil des Hosts, den die Einstellungen brauchen (Export-Ordner und -Format). */
export type SettingsHost = Pick<DashboardHost, "getExportFolder" | "setExportFolder" | "getExportFormat" | "setExportFormat">;

type Key = "exportFolder" | "exportFormat";

/** Wartezeit, bis ein getippter Ordnerpfad gespeichert wird. Jeder Setter schreibt data.json als
 *  Ganzes und unawaited (siehe tabs/detail.ts): je Tastenanschlag ein Schreibvorgang ließe
 *  nebenläufige Schreibvorgänge um die Reihenfolge laufen, und ein abgeschnittenes Präfix könnte
 *  gewinnen. */
const FOLDER_SAVE_DELAY_MS = 400;

export class HealthVitalsSettingTab extends PluginSettingTab {
  private readonly folderSave = debounced((v: string) => { this.host.setExportFolder(v); }, FOLDER_SAVE_DELAY_MS, window);

  constructor(app: App, plugin: Plugin, private readonly host: SettingsHost) {
    super(app, plugin);
    installSettingsOverviewRefresh(this, () => this.areas());
  }

  /** Beide Zeilen sind Ablage; ein einziger Bereich trägt keine Überschrift (Kit-Übersicht). */
  private areas(): SettingsArea[] {
    return [{
      kind: "storage",
      items: [
        {
          name: t("settings.exportFolder.name"),
          desc: t("settings.exportFolder.desc"),
          control: { type: "folder", key: "exportFolder", placeholder: "/" },
        },
        {
          name: t("settings.exportFormat.name"),
          desc: t("settings.exportFormat.desc"),
          control: {
            type: "dropdown", key: "exportFormat",
            options: { md: exportFormatLabel("md"), csv: exportFormatLabel("csv") },
          },
        },
      ] satisfies SettingDefinitionItem<Key>[],
    }];
  }

  getSettingDefinitions(): SettingDefinitionItem<Key>[] {
    // UI-STANDARD §8 „Hilfe-Zeile": immer das erste Element, die Übersicht setzt sie vor die Bereiche.
    return settingsOverviewDefinitions({ help: { repo: "health-vitals" }, areas: this.areas(), lang: getLang() }) as SettingDefinitionItem<Key>[];
  }

  getControlValue(key: string): unknown {
    return key === "exportFolder" ? this.host.getExportFolder() : this.host.getExportFormat();
  }

  setControlValue(key: string, value: unknown): void {
    if (key === "exportFormat") {
      this.host.setExportFormat(value === "csv" ? "csv" : "md");
      return;
    }
    if (key !== "exportFolder" || typeof value !== "string") return;
    this.folderSave.schedule(value);
  }

  hide(): void {
    this.folderSave.flush();
    super.hide();
  }
}
