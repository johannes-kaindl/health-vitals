// vendored from obsidian-kit@0.178.0, src/apps/health-vitals/styles.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Die eigenen Regeln der App. Reines Literal: das Plugin erzeugt `styles.css` daraus (zusammen mit `HUB_CSS` und `COLLAPSIBLE_CSS`). Nur Theme-Variablen, Präfix `ah-`; keine Backticks in Kommentaren.
import { DROPDOWN_MEASURE_CSS } from "../../kit-obsidian/dropdown-measure";
export const HEALTH_VITALS_CSS = DROPDOWN_MEASURE_CSS + `
/* Health Vitals — Dashboard. Nur Theme-Variablen, Präfix ah-. */
.ah-dashboard { padding: var(--size-4-2); }

.ah-tile-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: var(--size-4-2); }
.ah-tile { background: var(--background-secondary); border: 1px solid var(--background-modifier-border); border-radius: var(--radius-m); padding: var(--size-4-2); cursor: pointer; }
.ah-tile:hover { background: var(--background-modifier-hover); }
.ah-tile-head { display: flex; justify-content: space-between; align-items: center; }
.ah-tile-name { font-size: var(--font-ui-small); color: var(--text-muted); }
.ah-tile-star { cursor: pointer; color: var(--text-faint); }
/* Kachel und Stern sind per Tastatur erreichbar (role=button + tabindex) — ohne sichtbaren
   Fokus wäre nicht erkennbar, welches der beiden gerade dran ist. Der Stern liegt in der
   Kachel, deshalb hier ein eigener, enger anliegender Ring statt eines gemeinsamen. */
.ah-tile:focus-visible, .ah-tile-star:focus-visible {
  outline: 2px solid var(--interactive-accent);
  outline-offset: 2px;
  border-radius: var(--radius-s);
}
.ah-tile-value { font-size: var(--font-ui-large); font-weight: var(--font-bold); color: var(--text-normal); margin: var(--size-4-1) 0; }
.ah-tile-date { font-size: var(--font-ui-smaller); color: var(--text-muted); margin-bottom: var(--size-4-1); }
.ah-tile-spark svg { width: 100%; height: 36px; display: block; }

.ah-cat { margin-top: var(--size-4-3); }
.ah-cat-summary { cursor: pointer; color: var(--text-normal); font-weight: var(--font-semibold); padding: var(--size-4-1) 0; }
.ah-fav-section h3, .ah-cat + h3 { color: var(--text-normal); }

.ah-range-bar { display: flex; gap: var(--size-4-1); margin: var(--size-4-2) 0; }
.ah-range-btn { color: var(--text-muted); }
.ah-range-btn.is-active { color: var(--text-on-accent); background: var(--interactive-accent); }

.ah-compare-row { display: flex; align-items: center; gap: var(--size-4-2); margin: var(--size-4-2) 0; }
.ah-compare-label { font-size: var(--font-ui-small); color: var(--text-muted); }
.ah-legend-first { background-color: var(--interactive-accent); }
.ah-legend-second {
  flex: none; width: 2.2em; height: 0; border-radius: 0;
  border-top: 2px dashed var(--text-normal);
}
.ah-detail-head { display: flex; align-items: baseline; gap: var(--size-4-2); }
.ah-detail-range { color: var(--text-faint); font-size: var(--font-ui-small); }
.ah-detail-hint { color: var(--text-muted); padding: var(--size-4-4); text-align: center; }

/* Ein Chart bringt seine Masse selbst mit — sie haengen an der Klasse, die jedes
   Chart traegt, nicht am Container, in dem es gerade steckt. Vorher stand die Regel
   auf .ah-detail-chart; der Workouts-Tab musste diese Klasse deshalb mitbenutzen,
   obwohl er nicht der Detail-Tab ist, und das Phasen-Chart mit eigenem Container
   rechnete korrekt, hatte aber keine Flaeche. Die Sparkline ueberschreibt die Hoehe
   bewusst (.ah-tile-spark svg, hoehere Spezifitaet). */
.ah-chart { width: 100%; height: auto; display: block; }
.ah-chart-line { stroke: var(--interactive-accent); stroke-width: 2; fill: none; }
.ah-chart-band { fill: var(--interactive-accent); opacity: 0.15; }
.ah-chart-bar { fill: var(--interactive-accent); }
.ah-chart-grid { stroke: var(--background-modifier-border); stroke-width: 1; }

.ah-stat-row { display: flex; gap: var(--size-4-4); margin-top: var(--size-4-3); flex-wrap: wrap; }
.ah-stat-cell { display: flex; flex-direction: column; }
.ah-stat-label { font-size: var(--font-ui-smaller); color: var(--text-muted); }
.ah-stat-value { font-size: var(--font-ui-medium); color: var(--text-normal); }

.ah-workout-list { display: flex; flex-direction: column; }
.ah-workout-row {
  display: grid;
  grid-template-columns: 1fr auto auto auto auto;
  gap: var(--size-4-3);
  align-items: baseline;
  padding: var(--size-4-1) 0;
  border-bottom: 1px solid var(--background-modifier-border);
}
/* Aktivitätsringe (Übersicht). Wert, Ziel und Prozent stehen als Text, der Bogen ist nur eine Aussage. */
.ah-rings { margin-bottom: var(--size-4-4); }
.ah-rings-head { display: flex; align-items: baseline; gap: var(--size-4-2); }
.ah-rings-row { display: flex; flex-wrap: wrap; gap: var(--size-4-6); margin-top: var(--size-4-2); }
.ah-ring { display: flex; flex-direction: column; align-items: center; min-width: 7em; }
.ah-ring-figure { line-height: 0; }
.ah-ring-track { stroke: var(--background-modifier-border); }
.ah-ring-arc { stroke: var(--interactive-accent); }
.ah-ring.is-closed .ah-ring-label { font-weight: var(--font-semibold); }
.ah-ring-label { font-size: var(--font-ui-small); color: var(--text-normal); margin-top: var(--size-4-1); }
.ah-ring-value { font-size: var(--font-ui-medium); color: var(--text-normal); }
.ah-ring-goal { font-size: var(--font-ui-smaller); color: var(--text-muted); }
.ah-rings-reached { font-size: var(--font-ui-small); color: var(--text-muted); margin-top: var(--size-4-2); }
/* Codeblock in einer Notiz: Meldungen stehen als Zeile im Block, nie als Notice. */
.ah-block { margin: var(--size-4-2) 0; }
.ah-block-msg { font-size: var(--font-ui-small); padding: var(--size-4-1) 0; }
.ah-block-msg.is-error { color: var(--text-error); }
.ah-block-msg.is-warn { color: var(--text-muted); }
.ah-workout-type {
  color: var(--text-normal);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ah-workout-date, .ah-workout-dur { color: var(--text-muted); }
/* Zahlenspalten rechtsbündig und mit gleich breiten Ziffern: sonst tanzen die Werte
   von Zeile zu Zeile und die Spalte ist nicht mehr überfliegbar. */
.ah-workout-dist, .ah-workout-kcal {
  text-align: right;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
.ah-workout-total {
  margin: var(--size-4-2) 0 var(--size-4-4);
  color: var(--text-muted);
  font-size: var(--font-ui-small);
}

.ah-empty { text-align: center; padding: var(--size-4-6); color: var(--text-muted); }

/* --- Import-Screen ---------------------------------------------------- */
.ah-import p { max-width: 40em; margin-inline: auto; }
.ah-import-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--size-4-2); margin-bottom: var(--size-4-3); }
.ah-import-age { font-size: var(--font-ui-small); color: var(--text-muted); }
.ah-import .ah-import-file {
  font-family: var(--font-monospace);
  color: var(--text-muted);
}
.ah-import .ah-import-phase { color: var(--text-muted); }
.ah-import .ah-import-count {
  font-size: var(--font-ui-large);
  font-variant-numeric: tabular-nums;
}
.ah-import .ah-import-error { color: var(--text-error); }

/* --- Chart-Achsen (Slice 3c) --- */
.ah-chart-frame {
  display: grid;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto auto;
  /* Zwei Werte (Zeilenlücke 0, Spaltenlücke X) statt der spaltenspezifischen Einzel-
     eigenschaft: gleiche Wirkung, und der Store-Scanner wertet deren Namen als Hinweis
     auf mehrspaltigen Textsatz, obwohl hier ein Grid steht. Der Name wird deshalb auch
     in diesem Kommentar nicht ausgeschrieben — ob der Scanner CSS parst oder nur nach
     Zeichenketten sucht, ist von außen nicht erkennbar, und eine Warnung, die auf einen
     Kommentar zeigt, der die Warnung erklärt, wäre kaum zu diagnostizieren. */
  gap: 0 var(--size-4-2);
}
/* Breite kommt pro Render aus chart-render.ts als --ah-axis-width (an die längste
   Beschriftung angepasst, siehe Kommentar dort); ohne Wert gilt auto mit dem
   Mindestmaß als Fallback, solange kein Tick vorliegt. Die Lage jeder Beschriftung
   kommt ebenso als --ah-tick-top bzw. --ah-tick-left. */
.ah-axis-y { position: relative; min-width: 1ch; width: var(--ah-axis-width, auto); }
.ah-axis-x { position: relative; height: 1.6em; }
/* Vergleich: dritte Spalte für die rechte Achse der zweiten Serie. */
.ah-chart-frame-dual { grid-template-columns: auto 1fr auto; }
.ah-axis-y2 { position: relative; min-width: 1ch; width: var(--ah-axis-width, auto); }
.ah-axis-y2 .ah-axis-label { left: 0; transform: translateY(-50%); }
/* Zweite Serie: Strichmuster plus Marken, nicht nur eine andere Farbe. */
.ah-chart-line2 {
  stroke: var(--text-normal); stroke-width: 2; fill: none;
  stroke-dasharray: 6 4; vector-effect: non-scaling-stroke;
}
.ah-chart-marker {
  stroke: var(--text-normal); stroke-width: 5; stroke-linecap: square;
  vector-effect: non-scaling-stroke;
}
.ah-axis-label {
  position: absolute;
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
  white-space: nowrap;
}
.ah-axis-y .ah-axis-label { right: 0; transform: translateY(-50%); }
.ah-axis-y .ah-axis-label, .ah-axis-y2 .ah-axis-label { top: var(--ah-tick-top, auto); }
.ah-axis-x .ah-axis-label { left: var(--ah-tick-left, auto); transform: translateX(-50%); }
/* Gestrichelt statt nur blasser: Die Wochenmarkierung trägt eigene Bedeutung, das
   Gitter ist bloße Lesehilfe. Der erste Entwurf gab ihr dieselbe Farbe wie dem Gitter
   und dazu halbe Deckkraft — im Smoke-Test war sie dadurch nicht auffindbar, obwohl
   nachweislich jede einzelne Linie an der richtigen Stelle gezeichnet wurde. Ein
   Unterschied in der Form (Strichmuster) trägt auch dort, wo ein Unterschied in der
   Stärke untergeht: zwischen 92 Balken, in fremden Themes, bei Farbfehlsichtigkeit. */
.ah-chart-week { stroke: var(--text-faint); stroke-width: 1; stroke-dasharray: 4 4; }

/* --- Werte-Tabelle (Slice 3c) --- */
.ah-table-wrap { max-height: 22em; overflow: auto; }
.ah-table { width: 100%; border-collapse: collapse; font-size: var(--font-ui-small); }
.ah-table th, .ah-table td {
  text-align: left;
  padding: var(--size-4-1) var(--size-4-2);
  border-bottom: 1px solid var(--background-modifier-border);
}
.ah-table th { color: var(--text-muted); font-weight: var(--font-semibold); position: sticky; top: 0; background: var(--background-primary); }
.ah-table tr:hover td { background: var(--background-modifier-hover); }

/* --- Export-Zeile (Slice 3c) --- */
.ah-export-row {
  display: flex; align-items: center; gap: var(--size-4-2);
  flex-wrap: wrap; margin-bottom: var(--size-4-2);
}
.ah-export-folder {
  display: flex; align-items: center; gap: var(--size-4-2);
  margin-bottom: var(--size-4-2);
}
.ah-export-folder input { flex: 1; min-width: 12ch; }
.ah-export-label { color: var(--text-muted); font-size: var(--font-ui-small); }

/* Kopier-Quittung: Der Knopf trägt für 1500 ms einen anderen Text (flashCopied des Kits). Die Mindestbreite ist
   großzügiger als das längste Label und verhindert, dass er beim Textwechsel die Breite
   ändert und die Nachbarknöpfe verschiebt — genau in dem Moment, in dem der Blick auf ihm
   liegt. Sie hängt an einer eigenen Klasse statt an .ah-export-row button: In derselben
   Zeile stehen die Format-Umschalter MD/CSV, die von einer Mindestbreite für ein
   Acht-Zeichen-Wort grotesk auseinandergezogen würden.
   Die Farbe kommt zum geänderten Text hinzu, sie trägt den Zustand nicht allein
   (UI-STANDARD §8). */
.ah-copy-btn { min-width: 12ch; }
.ah-copy-btn.is-copied {
  background: var(--background-modifier-success);
  color: var(--text-normal);
}

/* Schlafphasen — gestapelte Balken.
   Eine Regel je Phase faerbt Segment (fill) UND Legenden-Swatch (background-color):
   Die Legende ist nur dann eine, wenn sie exakt die Farbe des Charts zeigt; zwei
   getrennte Deklarationen laufen beim naechsten Eingriff auseinander.
   Die Farbwahl folgt der Schlaftiefe (blau → cyan → violett) und laesst die
   unbestimmte Zeit bewusst neutral: sie ist keine Phase, sondern deren Fehlen. */
.ah-stage-deep { fill: var(--color-blue); background-color: var(--color-blue); }
/* Kern traegt keine reine Akzentvariable, sondern eine mit der Textfarbe abgedunkelte:
   --color-cyan allein kam in hellen Belegungen auf 1:2,29 gegen den Hintergrund und
   verfehlte damit WCAG 1.4.11 (verlangt 3:1) — gemessen im vanilla Vault, nicht geschaetzt
   (docs/SMOKE.md). Der Beimischung liegt dieselbe Gattungsregel zugrunde wie unten bei
   unspecified: eine Textvariable schuldet Kontrast zum Grund, eine Akzentvariable nicht.
   Der Anteil 75 % ist der groesste, der in ALLEN vier Belegungen (Standard/Kuro x hell/
   dunkel) ueber 3:1 bleibt (3,55 hell, 10,9 dunkel) — und er haelt den Farbton, sodass
   die Reihe blau -> tuerkis -> violett weiterhin die Schlaftiefe erzaehlt. Weniger Cyan
   verbessert den Kontrast, laesst die Phase aber ins Grau von unspecified laufen: bei
   65 % faellt der Farbabstand unter Deuteranopie von 6,8 auf 2,4. */
.ah-stage-core {
  fill: color-mix(in srgb, var(--color-cyan) 75%, var(--text-normal));
  background-color: color-mix(in srgb, var(--color-cyan) 75%, var(--text-normal));
}
.ah-stage-rem { fill: var(--color-purple); background-color: var(--color-purple); }
/* Unbestimmt bleibt neutral, muss aber sichtbar sein — bei „Alles" sind zwei Drittel
   der Flaeche diese Farbe. Zuerst stand hier --background-modifier-border: gemessen
   1,06:1 gegen den Hintergrund, also gar nichts. Eine Rahmenvariable ist fuer duenne
   Linien gedacht und schuldet keinem Theme Kontrast zur Flaeche; eine Textvariable
   schuldet ihn, sonst waere das Theme unlesbar. --text-faint schied aus, weil es in
   manchen Themes exakt --color-blue ist (in Kuro beides #6272a4) und dann mit „Tief"
   kollidiert. */
.ah-stage-unspecified {
  fill: var(--text-muted);
  background-color: var(--text-muted);
}

.ah-stages { margin-top: var(--size-4-6); }
.ah-stages h3 { margin-bottom: var(--size-4-2); }

.ah-legend {
  display: flex;
  flex-wrap: wrap;
  gap: var(--size-4-3);
  margin-top: var(--size-4-2);
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}
.ah-legend-item { display: flex; align-items: center; gap: var(--size-4-1); }
.ah-legend-swatch {
  width: var(--size-4-3);
  height: var(--size-4-3);
  border-radius: var(--radius-s);
}

.ah-stage-note {
  margin-top: var(--size-4-2);
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}
`;
