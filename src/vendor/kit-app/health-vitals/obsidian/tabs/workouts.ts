// vendored from obsidian-kit@0.135.0, src/apps/health-vitals/obsidian/tabs/workouts.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { HealthCache } from "../../core/types";
import { summarizeWorkouts } from "../../core/workout-summary";
import { workoutTypeName } from "../../core/workout-catalog";
import { formatDuration, formatValue, formatTickLabel } from "../../core/format";
import { buildChartGeometry } from "../../core/chart-geometry";
import type { RollupPoint } from "../../core/rollup";
import { renderChart } from "../chart-render";
import { t } from "../../../../kit/i18n";

const CHART_DIMS = { width: 640, height: 160, padding: 20 };
const RECENT_LIMIT = 50;

export function renderWorkouts(el: HTMLElement, cache: HealthCache): void {
  const summary = summarizeWorkouts(cache.workouts, RECENT_LIMIT);

  if (cache.workouts.length === 0) {
    el.createDiv({ cls: "ah-detail-hint", text: t("workouts.emptyExport") });
    return;
  }

  el.createEl("h3", { text: t("workouts.perMonth") });
  const points: RollupPoint[] = summary.monthly.map((m) => ({ key: m.key, value: m.value }));
  const chartBox = el.createDiv({ cls: "ah-detail-chart" });
  renderChart(chartBox, buildChartGeometry(points, "bar", CHART_DIMS), { grid: true });

  // Der jüngste Monat mit Daten — er ist der letzte Balken des Charts, die Zeile
  // darunter liest sich als dessen Beschriftung.
  const latest = summary.monthly[summary.monthly.length - 1];
  if (latest) {
    el.createDiv({
      cls: "ah-workout-total",
      text: t(
        "workouts.total",
        formatTickLabel(latest.key, "month"),
        latest.value,
        latest.distanceKm > 0 ? formatValue(latest.distanceKm, "km") : t("workouts.noValue"),
        latest.energyKcal > 0 ? formatValue(latest.energyKcal, "kcal") : t("workouts.noValue"),
      ),
    });
  }

  el.createEl("h3", { text: t("workouts.recent") });
  const list = el.createDiv({ cls: "ah-workout-list" });
  for (const w of summary.recent) {
    const row = list.createDiv({ cls: "ah-workout-row" });
    const typeName = workoutTypeName(w.type);
    row.createSpan({ cls: "ah-workout-type", text: typeName, attr: { title: typeName } });
    row.createSpan({ cls: "ah-workout-date", text: w.date });
    row.createSpan({ cls: "ah-workout-dur", text: w.durationMin !== undefined ? formatDuration(w.durationMin) : t("workouts.noValue") });
    row.createSpan({
      cls: "ah-workout-dist",
      text: w.distanceKm !== undefined ? formatValue(w.distanceKm, "km") : t("workouts.noValue"),
    });
    row.createSpan({
      cls: "ah-workout-kcal",
      text: w.energyKcal !== undefined ? formatValue(w.energyKcal, "kcal") : t("workouts.noValue"),
    });
  }
}
