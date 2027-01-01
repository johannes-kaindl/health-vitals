// vendored from obsidian-kit@0.178.0, src/apps/health-vitals/obsidian/tabs/detail.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Notice } from "obsidian";
import type { HealthCache } from "../../core/types";
import type { RangeKey } from "../../core/rollup";
import type { DetailVM, TableVM } from "../../core/view-model";
import { buildDetailVM, buildSleepStagesVM, compareChoices } from "../../core/view-model";
import type { SleepStagesVM } from "../../core/view-model";
import { METRIC_SLEEP_ASLEEP } from "../../core/sleep-session";
import { renderChart, renderStackChart } from "../chart-render";
import type { DashboardView, ExportFormat } from "../dashboard-view";
import { collapsibleSection } from "../../../../kit-obsidian/collapsible";
import { t } from "../../../../kit/i18n";
import { exportFormatLabel } from "../../strings";
import { toCsv, toMarkdownTable } from "../../core/serialize";
import { buildExportName } from "../../core/export-path";
import { copyToClipboard } from "../../../../kit-obsidian/clipboard";
import { flashCopied } from "../../../../kit-obsidian/copy-button";
import { writeExport } from "../export-writer";
import { FolderSuggest } from "../../../../kit-obsidian/folder-suggest";
import { errorMessage } from "../../../../kit/error-message";

/** `compareId`: zweite Metrik im Vergleich; fehlt oder `null` heißt keine (der Standard). */
export interface DetailState { metricId: string | null; range: RangeKey; compareId?: string | null; }

const RANGES: RangeKey[] = ["1M", "3M", "1Y", "all"];
const CHART_DIMS = { width: 640, height: 260, padding: 24 };
const VALUES_KEY = "detail-values";

export function renderDetail(
  el: HTMLElement, cache: HealthCache, state: DetailState, onState: (s: DetailState) => void,
  view: DashboardView,
): void {
  if (!state.metricId) {
    const hint = el.createDiv({ cls: "ah-detail-hint" });
    hint.createSpan({ text: t("detail.pickMetric") });
    return;
  }
  const compareId = state.compareId && state.compareId !== state.metricId ? state.compareId : null;
  const vm = buildDetailVM(cache, state.metricId, state.range, CHART_DIMS, { compareId });

  const head = el.createDiv({ cls: "ah-detail-head" });
  head.createEl("h2", { text: vm.name });
  if (vm.rangeLabel) head.createSpan({ cls: "ah-detail-range", text: vm.rangeLabel });

  const tabs = el.createDiv({ cls: "ah-range-bar" });
  for (const rk of RANGES) {
    const btn = tabs.createEl("button", { text: t("range." + rk) });
    btn.addClass("ah-range-btn");
    if (rk === state.range) btn.addClass("is-active");
    btn.addEventListener("click", () => onState({ ...state, range: rk }));
  }
  renderComparePicker(el, cache, state, onState);

  if (vm.empty) {
    const hint = el.createDiv({ cls: "ah-detail-hint" });
    hint.createSpan({ text: t("detail.noData") });
  } else {
    const chartBox = el.createDiv({ cls: "ah-detail-chart" });
    renderChart(chartBox, vm.chart, { axis: vm.axis, overlay: vm.overlay });
    if (vm.overlay) renderCompareLegend(el, vm);
  }

  const stats = el.createDiv({ cls: "ah-stat-row" });
  for (const row of vm.stats) {
    const cell = stats.createDiv({ cls: "ah-stat-cell" });
    cell.createSpan({ cls: "ah-stat-label", text: row.label });
    cell.createSpan({ cls: "ah-stat-value", text: row.value });
  }

  if (vm.severalDevices) el.createEl("p", { cls: "ah-stage-note", text: t("detail.devices") });

  // Nur beim Schlaf selbst, nicht bei der Liegezeit: Der Stapel misst Schlafzeit,
  // der Balken darüber Liegezeit — zwei Höhen, die dasselbe zu messen scheinen und
  // es nicht tun. Fehlen Phasen im Zeitraum, entfällt die Sektion ganz.
  if (state.metricId === METRIC_SLEEP_ASLEEP) {
    const stagesVm = buildSleepStagesVM(cache, state.range, CHART_DIMS);
    if (!stagesVm.empty) renderStagesSection(el, stagesVm);
  }

  // Kein Export von nichts: ohne Punkte im Zeitraum entfällt die Sektion ganz.
  if (!vm.empty) renderValuesSection(el, vm, view);
}

/** Zweite Metrik wählen — „keine" ist der Standard. Ein natives <select>: tastaturbedienbar und
 *  für Screenreader benannt, ohne eigenen Baustein. */
function renderComparePicker(el: HTMLElement, cache: HealthCache, state: DetailState, onState: (s: DetailState) => void): void {
  const choices = compareChoices(cache, state.metricId ?? "");
  if (choices.length === 0) return;
  const row = el.createDiv({ cls: "ah-compare-row" });
  const id = "ah-compare-select";
  row.createEl("label", { cls: "ah-compare-label", text: t("compare.label"), attr: { for: id } });
  const select = row.createEl("select", { cls: "dropdown", attr: { id } });
  select.createEl("option", { text: t("compare.none"), attr: { value: "" } });
  for (const c of choices) {
    const opt = select.createEl("option", { text: c.name, attr: { value: c.id } });
    if (c.id === state.compareId) opt.setAttribute("selected", "");
  }
  select.addEventListener("change", () => onState({ ...state, compareId: select.value === "" ? null : select.value }));
}

/** Legende: welche Linie welche Serie ist und welche Achse zu ihr gehört. Die Form der Linie
 *  (Fläche/Balken gegen gestrichelt mit Marken) trägt die Zuordnung, nicht nur die Farbe. */
function renderCompareLegend(el: HTMLElement, vm: DetailVM): void {
  if (!vm.overlay) return;
  const legend = el.createDiv({ cls: "ah-legend ah-compare-legend" });
  const first = legend.createDiv({ cls: "ah-legend-item" });
  first.createSpan({ cls: "ah-legend-swatch ah-legend-first" });
  first.createSpan({ cls: "ah-legend-label", text: `${vm.name}${vm.unit ? ` (${vm.unit})` : ""} — ${t("compare.leftAxis")}` });
  const second = legend.createDiv({ cls: "ah-legend-item" });
  second.createSpan({ cls: "ah-legend-swatch ah-legend-second" });
  second.createSpan({ cls: "ah-legend-label", text: `${vm.overlay.name}${vm.overlay.unit ? ` (${vm.overlay.unit})` : ""} — ${t("compare.rightAxis")}` });
}

function renderValuesSection(el: HTMLElement, vm: DetailVM, view: DashboardView): void {
  const body = collapsibleSection(el, {
    title: `${t("table.title")} (${vm.table.rows.length})`,
    key: VALUES_KEY,
    defaultCollapsed: true,
    storage: view.host,
  });
  renderExportRow(body, vm, view);
  renderValuesTable(body, vm.table);
}

const FORMATS: ExportFormat[] = ["md", "csv"];

function serializeTable(vm: DetailVM, format: ExportFormat): string {
  return format === "csv"
    ? toCsv(vm.table.headers, vm.table.rowsRaw)
    : toMarkdownTable(vm.table.headers, vm.table.rows);
}

function renderExportRow(parent: HTMLElement, vm: DetailVM, view: DashboardView): void {
  const host = view.host;
  const row = parent.createDiv({ cls: "ah-export-row" });

  const copyBtn = row.createEl("button", { cls: "mod-cta ah-copy-btn", text: t("export.copy") });
  copyBtn.addEventListener("click", () => {
    const text = serializeTable(vm, host.getExportFormat());
    // Quittung am Knopf statt als Notice. Wieviel kopiert wurde, steht unverändert im
    // Sektionstitel („Werte (N)") direkt darüber — ein zweites Signal dafür wäre Rauschen.
    // Deshalb KEIN `copiedMessage`: das Kit hat dafür bewusst keinen Default, und ein
    // gesetztes ergäbe genau die Notice am Bildschirmrand, die hier nicht gewollt ist.
    // `failedMessage` dagegen MUSS gesetzt sein — sonst zeigt das Kit sein englisches
    // "Copy failed" statt der übersetzten Meldung. `void`, weil das Kit ein
    // Promise<boolean> liefert und dieser Klick-Handler synchron ist.
    void copyToClipboard(text, {
      onCopied: () => { flashCopied(copyBtn, t("export.copied"), t("export.copy")); },
      failedMessage: t("export.copyFailed"),
    });
  });

  const saveBtn = row.createEl("button", { text: t("export.save") });
  saveBtn.addEventListener("click", () => { void save(); });

  const formatBar = row.createDiv({ cls: "ah-range-bar" });
  for (const id of FORMATS) {
    const btn = formatBar.createEl("button", { text: exportFormatLabel(id) });
    btn.addClass("ah-range-btn");
    if (id === host.getExportFormat()) btn.addClass("is-active");
    btn.addEventListener("click", () => {
      host.setExportFormat(id);
      // Nur die Markierung umhängen statt neu zu rendern: ein Re-Render würde
      // den Fokus aus dem Ordner-Feld reißen, während man noch tippt.
      for (const el of Array.from(formatBar.children)) el.removeClass("is-active");
      btn.addClass("is-active");
    });
  }

  const folderRow = parent.createDiv({ cls: "ah-export-folder" });
  folderRow.createSpan({ cls: "ah-export-label", text: t("export.folder") });
  const input = folderRow.createEl("input", { attr: { type: "text", placeholder: "/" } });
  input.value = host.getExportFolder();
  new FolderSuggest(view.app, input);
  // Gespeichert wird beim Verlassen des Feldes, nicht bei jedem Tastenanschlag: Jeder
  // Setter schreibt data.json als Ganzes und unawaited weg — ein 17-Zeichen-Pfad löste
  // damit 17 nebenläufige Schreibvorgänge aus, deren Abschlussreihenfolge nicht garantiert
  // ist; gewinnt ein früherer, bleibt ein abgeschnittenes Präfix gespeichert.
  // "change" deckt Enter und Fokusverlust ab, "blur" zusätzlich den Weg über die
  // Suggest-Auswahl per Maus.
  const persistFolder = (): void => { host.setExportFolder(input.value); };
  input.addEventListener("change", persistFolder);
  input.addEventListener("blur", persistFolder);

  async function save(): Promise<void> {
    // Zwei schnelle Klicks lösen sonst parallel dieselbe Kollisionssuche in writeExport
    // aus, finden denselben freien Pfad und der zweite Lauf überschreibt den ersten —
    // "es wird nie überschrieben" gilt gegen Bestandsdateien, nicht gegen sich selbst.
    if (saveBtn.disabled) return;
    saveBtn.disabled = true;
    // Der Ordner kommt aus dem Feld, nicht aus dem Speicher: Wer tippt und sofort auf
    // Speichern klickt, hat den Wert noch nicht persistiert — gelten soll er trotzdem.
    const folder = input.value;
    persistFolder();
    const format = host.getExportFormat();
    const from = vm.table.rows[0]?.[0] ?? "";
    const to = vm.table.rows[vm.table.rows.length - 1]?.[0] ?? "";
    try {
      const path = await writeExport(
        view.app, folder, buildExportName(vm.name, from, to),
        format, serializeTable(vm, format),
      );
      new Notice(t("export.saved", path));
    } catch (err) {
      new Notice(t("export.saveFailed", errorMessage(err)));
    } finally {
      saveBtn.disabled = false;
    }
  }
}

export function renderValuesTable(parent: HTMLElement, table: TableVM): void {
  const wrap = parent.createDiv({ cls: "ah-table-wrap" });
  const el = wrap.createEl("table", { cls: "ah-table" });
  const headRow = el.createEl("thead").createEl("tr");
  for (const h of table.headers) headRow.createEl("th", { text: h });
  const tbody = el.createEl("tbody");
  for (const row of table.rows) {
    const tr = tbody.createEl("tr");
    for (const cell of row) tr.createEl("td", { text: cell });
  }
}

function renderStagesSection(el: HTMLElement, vm: SleepStagesVM): void {
  const box = el.createDiv({ cls: "ah-stages" });
  box.createEl("h3", { text: t("sleep.stagesTitle") });
  renderStackChart(box, vm);
  const stats = box.createDiv({ cls: "ah-stat-row" });
  for (const row of vm.stats) {
    const cell = stats.createDiv({ cls: "ah-stat-cell" });
    cell.createSpan({ cls: "ah-stat-label", text: row.label });
    cell.createSpan({ cls: "ah-stat-value", text: row.value });
  }
}
