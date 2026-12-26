// vendored from obsidian-kit@0.171.2, src/apps/health-vitals/obsidian/tabs/import.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { ButtonComponent } from "obsidian";
import { canAbort } from "../../core/import-state";
import type { ImportPhase, ImportState } from "../../core/import-state";
import { t } from "../../../../kit/i18n";
import { localeTag } from "../../strings";
import type { HealthCache } from "../../core/types";

export interface ImportActions {
  choose(): void;
  abort(): void;
  /** Back to the dashboard; only there while it still has the data of an earlier import. */
  back?: () => void;
}

const PHASE_KEY: Record<ImportPhase, string> = {
  unzipping: "import.phase.unzipping",
  parsing: "import.phase.parsing",
  writing: "import.phase.writing",
};

/** Rendert den Import-Screen für den gegebenen Zustand. Ersetzt den Inhalt von `el`. */
export function renderImport(el: HTMLElement, state: ImportState, actions: ImportActions, outdated = false): void {
  el.empty();
  const box = el.createDiv({ cls: "ah-empty ah-import" });
  const keepOld = (): void => {
    const { back } = actions;
    if (!back) return;
    box.createEl("p", { text: t("import.oldKept") });
    new ButtonComponent(box).setButtonText(t("import.back")).onClick(back);
  };

  if (state.status === "running") {
    box.createEl("h3", { text: t("import.running.title") });
    box.createEl("p", { cls: "ah-import-file", text: state.fileName });
    box.createEl("p", { cls: "ah-import-phase", text: t(PHASE_KEY[state.phase]) });
    box.createEl("p", {
      cls: "ah-import-count",
      text: state.records > 0 ? t("import.records", state.records.toLocaleString(localeTag())) : "…",
    });
    if (canAbort(state)) {
      new ButtonComponent(box).setButtonText(t("import.cancel")).onClick(() => { actions.abort(); });
    }
    return;
  }

  if (state.status === "failed") {
    box.createEl("h3", { text: t("import.failed.title") });
    box.createEl("p", { cls: "ah-import-error", text: state.message });
    new ButtonComponent(box).setButtonText(t("import.retry")).setCta()
      .onClick(() => { actions.choose(); });
    keepOld();
    return;
  }

  if (state.status === "aborted") {
    box.createEl("h3", { text: t("import.aborted.title") });
    box.createEl("p", { text: t("import.aborted.body") });
    new ButtonComponent(box).setButtonText(t("import.choose")).setCta()
      .onClick(() => { actions.choose(); });
    keepOld();
    return;
  }

  // idle / done-ohne-Cache
  if (outdated) {
    box.createEl("h3", { text: t("import.outdated.title") });
    for (const key of ["import.outdated.why", "import.outdated.notes"]) box.createEl("p", { text: t(key) });
  } else {
    box.createEl("h3", { text: t("import.idle.title") });
  }
  box.createEl("p", { text: t("import.idle.body") });
  new ButtonComponent(box).setButtonText(t("import.choose")).setCta()
    .onClick(() => { actions.choose(); });
}

/** Top line of the overview: how old the data is, and the way to a newer export. */
export function renderImportBar(el: HTMLElement, cache: HealthCache, importNew: () => void): void {
  const bar = el.createDiv({ cls: "ah-import-bar" });
  const on = new Date(cache.importedAt).toLocaleDateString(localeTag());
  bar.createSpan({ cls: "ah-import-age", text: cache.dateRange ? t("import.age", on, cache.dateRange.to) : t("import.ageOnly", on) });
  new ButtonComponent(bar).setButtonText(t("import.new")).onClick(importNew);
}
