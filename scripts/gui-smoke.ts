/**
 * GUI-Smoke-Treiber — fährt die Checkliste aus `docs/SMOKE.md` gegen ein **laufendes**
 * Obsidian statt von Hand (CORE-TEST-02 b).
 *
 * ## Warum es diesen Treiber gibt
 *
 * Am 2026-08-18 meldete der Hand-Smoke „das Schlafphasen-Chart ist leer". Dahinter lagen
 * drei unabhängige Fehler übereinander, die **286 grüne Unit-Tests strukturell nicht sehen
 * konnten**:
 *
 *   1. Die einzige SVG-Maßregel hing am Container `.ah-detail-chart` statt an der
 *      Chart-Klasse — die Elemente waren da und korrekt berechnet, hatten aber **keine
 *      Fläche**.
 *   2. `createSvg` setzt Klassen über `classList.add` und **wirft** bei zwei Klassen in
 *      *einem* String (anders als `createEl`/`createDiv`) — der Render brach am ersten
 *      Segment ab; alles danach fehlte.
 *   3. `--background-modifier-border` als Füllfarbe kam auf **1,06:1** gegen den
 *      Hintergrund — bei „Alles" zwei Drittel der Fläche, unsichtbar.
 *
 * Ein DOM-Test sieht Elemente, ein CSS-Text-Test sieht Deklarationen. *Fläche*,
 * *Abbruch-nach-Render* und *Kontrast* entstehen erst aus deren Kombination, und die gibt
 * es nur im echten Rendering. Genau diese drei sind deshalb der Maßstab der Prüfpunkte
 * unten — jeder von ihnen hätte einen der Fehler gefunden.
 *
 * ## Was der Treiber NICHT protokolliert
 *
 * **Keine Gesundheitswerte.** Der Vault, gegen den das läuft, trägt echte Daten. Ins
 * Protokoll gehen ausschließlich Struktur- und Darstellungsgrößen (Anzahl Segmente,
 * Kontrastverhältnisse, Farben, Maße) — nie Messwerte, Datumsangaben oder Metriknamen aus
 * dem Cache. Wer hier einen Prüfpunkt ergänzt, hält sich daran: ein Smoke-Protokoll wird
 * kopiert, gepastet und landet in Session-Logs.
 *
 * ## Voraussetzung
 *
 * Gelaufen wird in einer **Zweitinstanz** mit eigenem Profil und eigenem Port (Dach-AGENTS
 * § Staging-Vaults) — nie in der regulären Instanz, nie per Quit. Der Vault ist der
 * Staging-Vault `health-vitals` aus dem getrackten Fixture (`docs/images/fixture`, synthetische
 * Daten), **nie** der Arbeitsvault:
 *
 * Lauf: `tools/obsidian-cdp/messlauf.sh` (Dach, README § Messlauf in einem Aufruf) startet die Zweitinstanz, hält den Lock (`--exclusive focus`, davor, mit `export`)
 * und räumt auf; das Rezept steht nur dort. Für diesen Treiber: `REPO=health-vitals SETUP_MIT_PORT=1`.
 *
 * Weitere Läufe (als `SMOKE_ARGS`):
 *   --section phasen
 *
 * Besonderheiten dieses Treibers (aus dem früheren Rezept übernommen):
 *   Setup (`--setup`): Staging-Vault aus dem Fixture herstellen
 *
 * `--port` ist Pflicht (auch als `CDP_PORT` lesbar): ohne Angabe bricht der Treiber mit Exit 2
 * ab, statt auf die reguläre Instanz (9222) zu greifen. `--vault` hat den Default `health-vitals`.
 * Je Messlauf ein frischer Prozess.
 *
 * Bilanz in vier Zuständen (CORE-TEST-19, `tools/obsidian-cdp/bilanz.ts`): grün · rot ·
 * übersprungen · nichts gemessen. `PUNKTE` ist der Nenner; ein nie aufgezeichneter Punkt zählt
 * als „nichts gemessen“ und setzt Exit 1; mit `--section` ist die Soll-Liste die gewählte Sektion
 * (der Abschluss nennt „Teillauf: <Sektion>, N von M Punkten im Soll“), ein Abbruch ist Exit 2. „Übersprungen“ ist nur, was in dieser Lage nicht
 * anwendbar ist (kein sauberer Messplatz); ein Gegenstand, der nicht erreicht wurde, ist
 * „nichts gemessen“. Die `hinweis`-Zeilen (Messung ohne Urteil, fremdes Theme) bleiben
 * außerhalb der Bilanz.
 *
 * Das Dashboard braucht einen **importierten Cache** (`health-cache.json`); ohne ihn zeigt
 * es den Import-Screen und der Lauf bricht mit Ansage ab, statt rote Punkte zu melden.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";

import {
  Cdp,
  attachTo,
  beimAbbruch,
  bereiteInstanzVor,
  closeExtraLeaves,
  istAbgebrochen,
  klicke,
  openNote,
  pollUntil,
  requireVisible,
  schliesseEinstellungen,
} from "../../../tools/obsidian-cdp/cdp.js";
import { createBilanz, parseArgs, runDriver } from "../../../tools/obsidian-cdp/bilanz.js";
import { buildVault, requireEigenerBuild, stagingVaultDir } from "../../../tools/obsidian-cdp/vault.js";

const PLUGIN_ID = "health-vitals";
/** `VIEW_TYPE_DASHBOARD` aus src/vendor/kit-app/health-vitals/obsidian/dashboard-view.ts — historisch, bleibt (PROF-OBS-11). */
const VIEW_TYPE = "apple-health-dashboard";
/** `METRIC_SLEEP_ASLEEP` aus src/vendor/kit-app/health-vitals/core/sleep-session.ts. */
const METRIC_SLEEP = "SleepAsleep";

/**
 * WCAG 2.2, 1.4.11 (Non-text Contrast): Flächen, die Information tragen, brauchen 3:1
 * gegen ihre Umgebung. Die Schwelle ist **nicht** an den Ist-Zustand angepasst worden —
 * sie stammt aus der Norm, und der defekte Stand vom 2026-08-18 lag mit 1,06:1 eine
 * Größenordnung darunter.
 */
const KONTRAST_MIN = 3;

/** `UNSPECIFIED_NOTE_THRESHOLD` aus src/vendor/kit-app/health-vitals/core/view-model.ts. */
const NOTE_SCHWELLE = 0.5;

// --- Protokoll ---------------------------------------------------------------

const REPO_NAME = "health-vitals";

/** Soll-Liste (Nenner der Bilanz). Dynamisch benannte Punkte stehen ausgeschrieben, damit ein
 *  nie erreichter Punkt als „nichts gemessen“ zählt. */
const PUNKTE = [
  "Kein liegen gebliebenes abgeschaltetes Theme-CSS aus einem abgebrochenen frueheren Lauf",
  "Dashboard-Gerüst",
  "Tab-Wechsel wirkt sichtbar",
  "Sparkline hat Fläche",
  "Detail-Render wirft keine Ausnahme",
  "Detail-Chart hat Fläche",
  "Chart-Inhalt hat Fläche",
  "Achsenbeschriftung sichtbar",
  "x-Beschriftung überlappt nicht",
  "Wochenlinien qualitativ unterschieden",
  "Phasen-Szene herstellbar",
  "Phasen-Segmente gerendert",
  "Jedes Segment hat Fläche",
  "Render lief zu Ende",
  "Legende zeigt die Chart-Farbe",
  "Jedes Segment hat einen Tooltip",
  "Hinweiszeile folgt dem Anteil (All)",
  "Hinweiszeile folgt dem Anteil (1M)",
  "Farb-Szene herstellbar",
  "Standard dunkel: Phasenfarben haben Kontrast (≥ 3:1)",
  "Standard dunkel: Phasenfarben paarweise verschieden",
  "Standard hell: Phasenfarben haben Kontrast (≥ 3:1)",
  "Standard hell: Phasenfarben paarweise verschieden",
  "Werte-Szene herstellbar",
  "Werte-Tabelle sichtbar",
  "Workouts-Szene herstellbar",
  "Workouts — Monatssumme",
  "Workouts — Zeilenwerte gefuellt",
  "Einstellungen — Hilfe-Zeile steht zuerst",
  "Einstellungen — Export-Format bedienbar",
  "Ringe — drei Ringe mit Fläche und Text",
  "Vergleich — zweite Serie gestrichelt mit Marken",
  "Vergleich — rechte Achse und Legende",
  "Vergleich — „Keine“ entfernt die zweite Serie",
  "Codeblock — Chart hat Fläche",
  "Codeblock — Fehler stehen als Zeile im Block",
  "Import — altes Ergebnis: Ansage statt Dashboard",
  "Import — erster Export zeigt die Werte, zwei Geräte zählen einmal",
  "Import — zweiter Export aus der Übersicht ersetzt die Werte",
  "Import — Hinweis auf mehrere Geräte im Detail",
  "Import — abgeschnittener Export lässt die Daten stehen",
] as const;

/** Prüfpunkte je Abschnitt (Teilmenge von `PUNKTE`). Ein Teillauf mit `--section` bekommt als
 *  Soll-Liste genau diese Punkte plus den Vorlauf-Punkt; die übrigen sind „nicht verlangt“. */
const VORLAUF_PUNKT = PUNKTE[0];
const SEKTION_PUNKTE: Record<string, readonly (typeof PUNKTE)[number][]> = {
  geruest: ["Dashboard-Gerüst", "Tab-Wechsel wirkt sichtbar", "Sparkline hat Fläche"],
  detail: [
    "Detail-Render wirft keine Ausnahme", "Detail-Chart hat Fläche", "Chart-Inhalt hat Fläche",
    "Achsenbeschriftung sichtbar", "x-Beschriftung überlappt nicht", "Wochenlinien qualitativ unterschieden",
  ],
  phasen: [
    "Phasen-Szene herstellbar", "Phasen-Segmente gerendert", "Jedes Segment hat Fläche", "Render lief zu Ende",
    "Legende zeigt die Chart-Farbe", "Jedes Segment hat einen Tooltip",
    "Hinweiszeile folgt dem Anteil (All)", "Hinweiszeile folgt dem Anteil (1M)",
  ],
  farben: [
    "Farb-Szene herstellbar",
    "Standard dunkel: Phasenfarben haben Kontrast (≥ 3:1)", "Standard dunkel: Phasenfarben paarweise verschieden",
    "Standard hell: Phasenfarben haben Kontrast (≥ 3:1)", "Standard hell: Phasenfarben paarweise verschieden",
  ],
  werte: ["Werte-Szene herstellbar", "Werte-Tabelle sichtbar"],
  workouts: ["Workouts-Szene herstellbar", "Workouts — Monatssumme", "Workouts — Zeilenwerte gefuellt"],
  einstellungen: ["Einstellungen — Hilfe-Zeile steht zuerst", "Einstellungen — Export-Format bedienbar"],
  ringe: ["Ringe — drei Ringe mit Fläche und Text"],
  vergleich: ["Vergleich — zweite Serie gestrichelt mit Marken", "Vergleich — rechte Achse und Legende", "Vergleich — „Keine“ entfernt die zweite Serie"],
  codeblock: ["Codeblock — Chart hat Fläche", "Codeblock — Fehler stehen als Zeile im Block"],
  import: [
    "Import — altes Ergebnis: Ansage statt Dashboard", "Import — erster Export zeigt die Werte, zwei Geräte zählen einmal",
    "Import — zweiter Export aus der Übersicht ersetzt die Werte", "Import — Hinweis auf mehrere Geräte im Detail",
    "Import — abgeschnittener Export lässt die Daten stehen",
  ],
};

let bilanz = createBilanz({ punkte: PUNKTE });

// Dünne Hüllen: die dynamisch gebauten Namen kommen als `string`; `createBilanz` wirft zur
// Laufzeit bei einem Namen außerhalb von `PUNKTE`.
const record = (name: string, passed: boolean, detail: string): void =>
  bilanz.record(name as (typeof PUNKTE)[number], passed, detail);

/** Nicht anwendbar in dieser Lage (z. B. kein sauberer Messplatz) — zählt als übersprungen. */
const skipped = (name: string, reason: string): void =>
  bilanz.skipped(name as (typeof PUNKTE)[number], reason);

/** Der Gegenstand wurde nicht erreicht — zählt als „nichts gemessen“ (Exit 1), nicht als grün. */
const unmeasured = (name: string, reason: string): void =>
  bilanz.unmeasured(name as (typeof PUNKTE)[number], reason);

/** Eine Messung, die KEIN Urteil über den Prüfling erlaubt und deshalb nicht in die Bilanz
 *  geht. Sie steht trotzdem im Protokoll: der gemessene Wert ist echt, nur die
 *  Zurechnung fehlt (ein fremdes Theme belegt die Variablen, die unser CSS wählt). */
function hinweis(name: string, detail: string): void {
  console.log(`  · ${name} — ${detail}`);
}

// --- Farbrechnung (Node-Seite) ----------------------------------------------

/**
 * Eine computed-style-Farbe in Kanäle zerlegen.
 *
 * Zwei Schreibweisen, weil der Renderer beide liefert: `rgb(…)`/`rgba(…)` für einfache
 * Werte und **`color(srgb r g b [/ a])`** für alles, was aus `color-mix()` entsteht — mit
 * Kanälen im Bereich 0…1 statt 0…255. Ohne den zweiten Fall meldete der Kontrast-Prüfpunkt
 * am 2026-08-18 `?:1` für die Phase, die gerade auf `color-mix` umgestellt worden war: kein
 * Wert, also kein Beleg, also rot. Das war richtig — aber gemessen hätte er trotzdem werden
 * müssen.
 */
function parseColor(value: string | null): { r: number; g: number; b: number; a: number } | null {
  if (!value) return null;
  const modern = /color\(srgb\s+([^)]+)\)/.exec(value);
  if (modern) {
    const [kanaele, alpha] = modern[1].split("/");
    const parts = kanaele.trim().split(/\s+/).map(Number);
    if (parts.length < 3 || parts.slice(0, 3).some((n) => Number.isNaN(n))) return null;
    return {
      r: parts[0] * 255,
      g: parts[1] * 255,
      b: parts[2] * 255,
      a: alpha === undefined ? 1 : Number(alpha.trim()),
    };
  }
  const match = /rgba?\(([^)]+)\)/.exec(value);
  if (!match) return null;
  const parts = match[1].split(",").map((p) => Number(p.trim()));
  if (parts.length < 3 || parts.slice(0, 3).some((n) => Number.isNaN(n))) return null;
  return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
}

/** Relative Luminanz nach WCAG 2.x. */
function luminanz(c: { r: number; g: number; b: number }): number {
  const kanal = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * kanal(c.r) + 0.7152 * kanal(c.g) + 0.0722 * kanal(c.b);
}

/** Kontrastverhältnis zweier Farben, `null` wenn eine davon nicht lesbar ist.
 *  Teiltransparenz wird über den Hintergrund verrechnet — sonst meldete eine Fläche mit
 *  `opacity: 0.15` denselben Kontrast wie eine deckende. */
function kontrast(vordergrund: string | null, hintergrund: string | null): number | null {
  const vg = parseColor(vordergrund);
  const hg = parseColor(hintergrund);
  if (!vg || !hg) return null;
  const gemischt = {
    r: vg.r * vg.a + hg.r * (1 - vg.a),
    g: vg.g * vg.a + hg.g * (1 - vg.a),
    b: vg.b * vg.a + hg.b * (1 - vg.a),
  };
  const l1 = luminanz(gemischt);
  const l2 = luminanz(hg);
  const [hell, dunkel] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hell + 0.05) / (dunkel + 0.05);
}

/** Zwei Farben als „gleich" im Sinne einer Farbkollision. Nicht auf Zeichenkettengleichheit
 *  geprüft, weil `rgb(98, 114, 164)` und `rgba(98, 114, 164, 1)` dieselbe Farbe sind. */
function gleicheFarbe(a: string | null, b: string | null): boolean {
  const x = parseColor(a);
  const y = parseColor(b);
  if (!x || !y) return false;
  return x.r === y.r && x.g === y.g && x.b === y.b && Math.abs(x.a - y.a) < 0.01;
}

const rundung = (n: number): string => n.toFixed(2);

// --- Renderer-Bausteine ------------------------------------------------------

/**
 * Im Renderer: den effektiven Hintergrund eines Elements finden.
 *
 * `getComputedStyle(svg).backgroundColor` ist bei einem SVG-Kind praktisch immer
 * `rgba(0, 0, 0, 0)` — gegen diese „Farbe" gerechnet käme jede Fläche auf einen
 * Traumkontrast. Gefragt ist deshalb die erste deckende Farbe in der Elternkette, also
 * das, was der Nutzer tatsächlich hinter der Fläche sieht.
 */
const BG_HELFER = `
  const bgOf = (start) => {
    let node = start;
    while (node && node !== document.documentElement) {
      const c = getComputedStyle(node).backgroundColor;
      const m = /rgba?\\(([^)]+)\\)/.exec(c);
      if (m) {
        const parts = m[1].split(",").map((p) => Number(p.trim()));
        const alpha = parts.length > 3 ? parts[3] : 1;
        if (alpha > 0.99) return c;
      }
      node = node.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  };
`;

/** Im Renderer: das gerade sichtbare Dashboard-Panel. `:not(.is-hidden)` statt Index —
 *  die Reihenfolge der Tabs ist eine Annahme, die Sichtbarkeit ist die Sache selbst. */
const PANEL = `document.querySelector(".ah-dashboard .okit-hub-panel:not(.is-hidden)")`;

/** Alle Phasen-Klassen, die ein Element trägt (`ah-stage-deep` → `deep`). */
const STAGE_HELFER = `
  const stageOf = (el) =>
    [...el.classList].filter((c) => c.startsWith("ah-stage-") && c !== "ah-stage-note")
      .map((c) => c.slice("ah-stage-".length))[0] ?? null;
`;

// --- Szene -------------------------------------------------------------------

interface SzenenInfo {
  hatCache: boolean;
  breite: number;
}

async function oeffneDashboard(cdp: Cdp): Promise<SzenenInfo> {
  return cdp.evaluate<SzenenInfo>(`
    await app.commands.executeCommandById(${JSON.stringify(`${PLUGIN_ID}:open-dashboard`)});
    await new Promise((r) => setTimeout(r, 1200));
    const leaf = app.workspace.getLeavesOfType(${JSON.stringify(VIEW_TYPE)})[0];
    // Der Import-Screen ist kein Defekt, sondern eine fehlende Voraussetzung: ohne Cache
    // gibt es keine Tabs, und jeder Prüfpunkt wäre rot, ohne dass am Plugin etwas fehlt.
    // Die Klasse ah-dashboard sitzt AUF dem contentEl (renderRoot addet sie dort), nicht
    // darin — ein querySelector darauf findet nichts und meldete 0px Ansichtsbreite.
    const root = leaf?.view?.contentEl;
    return {
      hatCache: Boolean(root?.querySelector(".okit-hub-tabs")),
      breite: root ? Math.round(root.getBoundingClientRect().width) : 0,
    };
  `);
}

/**
 * Beide Sidebars einklappen — die Szene, in der gemessen wird, gehört hergestellt und
 * nicht vorgefunden.
 *
 * Gemessen am 2026-08-18 im Arbeits-Vault: bei 902 px Fensterbreite belegten die offenen
 * Sidebars 296 + 415 px, für das Dashboard blieben **123 px**. Ein Chart dieser Breite
 * bringt 137 Segmente auf 0,01 px² — „hat Fläche" wird dort zur Zufallsfrage, und was
 * gemessen wird, ist das Layout des Maintainers statt des Plugins.
 *
 * Rückgabe ist der Vorzustand für das `finally`.
 */
async function klappeSidebarsEin(cdp: Cdp): Promise<{ links: boolean; rechts: boolean }> {
  return cdp.evaluate<{ links: boolean; rechts: boolean }>(`
    const vorher = {
      links: Boolean(app.workspace.leftSplit?.collapsed),
      rechts: Boolean(app.workspace.rightSplit?.collapsed),
    };
    app.workspace.leftSplit?.collapse();
    app.workspace.rightSplit?.collapse();
    await new Promise((r) => setTimeout(r, 500));
    return vorher;
  `);
}

async function stelleSidebarsWiederHer(cdp: Cdp, vorher: { links: boolean; rechts: boolean }): Promise<void> {
  await cdp.evaluate(`
    const vorher = ${JSON.stringify(vorher)};
    if (!vorher.links) app.workspace.leftSplit?.expand();
    if (!vorher.rechts) app.workspace.rightSplit?.expand();
    return true;
  `);
}

/**
 * Detail-Tab auf eine Metrik stellen. Die Metrikwahl läuft über die View-API (Szene
 * herstellen), gemessen wird danach ausschließlich am DOM.
 *
 * Die Ausnahme des Prüflings wird **gefangen und zurückgegeben**, nicht durchgereicht:
 * Ein Render, der wirft, ist ein Befund und gehört als roter Punkt ins Protokoll — reicht
 * man ihn durch, reisst er stattdessen den ganzen Lauf ab und alle folgenden Punkte
 * bleiben ungemessen. Genau so verhielt sich Fehler 2 vom 2026-08-18 in der Gegenprobe:
 * `createSvg` warf am ersten Segment, und der Treiber meldete „Abbruch" statt „Render
 * wirft".
 */
async function zeigeMetrik(cdp: Cdp, metricId: string): Promise<{ ok: boolean; fehler: string | null }> {
  return cdp.evaluate<{ ok: boolean; fehler: string | null }>(`
    const leaf = app.workspace.getLeavesOfType(${JSON.stringify(VIEW_TYPE)})[0];
    if (!leaf) return { ok: false, fehler: "Dashboard-View nicht erreichbar" };
    try {
      leaf.view.openDetail(${JSON.stringify(metricId)});
    } catch (e) {
      await new Promise((r) => setTimeout(r, 300));
      return { ok: false, fehler: String(e && e.message ? e.message : e) };
    }
    await new Promise((r) => setTimeout(r, 600));
    return { ok: true, fehler: null };
  `);
}

/**
 * Szene herstellen und das Ergebnis als Prüfpunkt festhalten.
 *
 * Ein Fehlschlag wird IMMER protokolliert, auch in den Abschnitten, die das Herstellen
 * sonst still voraussetzen: Ohne Szene liefern die folgenden Messungen „übersprungen", und
 * eine Reihe von Skips liest sich hinterher wie Abdeckung. `auchGruen` steuert nur, ob der
 * gelungene Fall eine eigene Zeile bekommt — einmal reicht.
 */
async function stelleDetailHer(cdp: Cdp, name: string): Promise<boolean> {
  const r = await zeigeMetrik(cdp, METRIC_SLEEP);
  record(name, r.ok, r.fehler ?? "Render durchgelaufen");
  return r.ok;
}

/** Workouts-Tab öffnen. Wie `stelleDetailHer`: ein Fehlschlag wird protokolliert, damit
 *  eine Reihe von Skips hinterher nicht wie Abdeckung aussieht. */
async function stelleWorkoutsHer(cdp: Cdp): Promise<boolean> {
  const ok = await cdp.evaluate<boolean>(`
    const root = document.querySelector(".ah-dashboard");
    const tab = root?.querySelector(".okit-hub-tabs .okit-hub-tab[data-tab='workouts']");
    if (!tab) return false;
    tab.click();
    await new Promise((r) => setTimeout(r, 600));
    return !!${PANEL}?.querySelector(".ah-workout-list");
  `);
  record("Workouts-Szene herstellbar", ok === true, ok ? "Tab offen" : "kein `.ah-workout-list` im offenen Panel");
  return ok === true;
}

/** Zeitraum über die Schaltfläche wählen — der echte Weg des Nutzers.
 *  `index` folgt `RANGES` in src/vendor/kit-app/health-vitals/obsidian/tabs/detail.ts: 0=1M, 1=3M, 2=1Y, 3=Alles.
 *  Die **erste** `.ah-range-bar` im Panel ist die Zeitraum-Leiste; eine zweite gleicher
 *  Klasse steht in der Export-Zeile (MD/CSV). */
async function waehleZeitraum(cdp: Cdp, index: number): Promise<string | null> {
  return cdp.evaluate<string | null>(`
    const panel = ${PANEL};
    const bar = panel?.querySelector(".ah-range-bar");
    const btn = bar?.querySelectorAll(".ah-range-btn")[${index}];
    if (!btn) return null;
    btn.click();
    await new Promise((r) => setTimeout(r, 800));
    return btn.textContent;
  `);
}

// --- Abschnitt: Gerüst -------------------------------------------------------

async function pruefeGeruest(cdp: Cdp): Promise<void> {
  const tabs = await cdp.evaluate<{ tabs: number; panels: number } | null>(`
    const root = document.querySelector(".ah-dashboard");
    if (!root) return null;
    return {
      tabs: root.querySelectorAll(".okit-hub-tabs .okit-hub-tab").length,
      panels: root.querySelectorAll(".okit-hub-content .okit-hub-panel").length,
    };
  `);
  record(
    "Dashboard-Gerüst",
    tabs !== null && tabs.tabs === 3 && tabs.panels === 3,
    tabs === null ? "`.ah-dashboard` nicht im DOM" : `${tabs.tabs} Tabs, ${tabs.panels} Panels (erwartet 3/3)`,
  );

  // Tab-Wechsel am Effekt gemessen, nicht an der Klasse: `is-active`/`is-hidden` waren im
  // Defektfall vom 2026-08-18 durchgehend korrekt gesetzt — sichtbar war trotzdem nichts.
  const wechsel = await cdp.evaluate<{ sichtbar: number; hoehe: number; hatRange: boolean } | null>(`
    const root = document.querySelector(".ah-dashboard");
    if (!root) return null;
    const detailTab = root.querySelector(".okit-hub-tabs .okit-hub-tab[data-tab='detail']");
    if (!detailTab) return null;
    detailTab.click();
    await new Promise((r) => setTimeout(r, 600));
    const panels = [...root.querySelectorAll(".okit-hub-content .okit-hub-panel")];
    const offen = panels.filter((p) => p.getBoundingClientRect().height > 0);
    return {
      sichtbar: offen.length,
      hoehe: offen[0] ? Math.round(offen[0].getBoundingClientRect().height) : 0,
      hatRange: Boolean(offen[0]?.querySelector(".ah-range-bar, .ah-detail-hint")),
    };
  `);
  record(
    "Tab-Wechsel wirkt sichtbar",
    wechsel !== null && wechsel.sichtbar === 1 && wechsel.hoehe > 0 && wechsel.hatRange,
    wechsel === null
      ? "Detail-Tab nicht gefunden"
      : `${wechsel.sichtbar} Panel sichtbar, ${wechsel.hoehe}px hoch, Detail-Inhalt: ${wechsel.hatRange ? "ja" : "nein"}`,
  );
}

async function pruefeSparkline(cdp: Cdp): Promise<void> {
  const spark = await cdp.evaluate<{ w: number; h: number } | null>(`
    const root = document.querySelector(".ah-dashboard");
    // Erst zurück auf die Übersicht: Im ausgeblendeten Panel (display: none) misst
    // jede Bounding-Box 0 — der Punkt wäre rot, ohne dass an der Sparkline etwas fehlt.
    root?.querySelector(".okit-hub-tabs .okit-hub-tab[data-tab='overview']")?.click();
    await new Promise((r) => setTimeout(r, 500));
    const uebersicht = root?.querySelector(".okit-hub-content .okit-hub-panel:not(.is-hidden)");
    const svg = uebersicht?.querySelector(".ah-tile-spark svg");
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  `);
  if (spark === null) {
    unmeasured("Sparkline hat Fläche", "keine Kachel in der Übersicht (leerer Cache?)");
    return;
  }
  // Die Sparkline überschreibt die allgemeine Chart-Höhe bewusst (`.ah-tile-spark svg`,
  // höhere Spezifität). Sie ist damit der Punkt, an dem eine Umstellung der Maßregel
  // zuerst kippt — deshalb eigene Messung statt „irgendein SVG hat Fläche".
  record(
    "Sparkline hat Fläche",
    spark.w > 0 && spark.h > 0,
    `${spark.w}×${spark.h}px`,
  );
}

// --- Abschnitt: Detail-Chart -------------------------------------------------

async function pruefeDetailChart(cdp: Cdp): Promise<void> {
  const flaeche = await cdp.evaluate<{ w: number; h: number } | null>(`
    const svg = ${PANEL}?.querySelector(".ah-detail-chart .ah-chart");
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  `);
  if (flaeche === null) {
    record("Detail-Chart hat Fläche", false, "kein `.ah-detail-chart .ah-chart` im sichtbaren Panel");
    return;
  }
  // Fehler 1 vom 2026-08-18: Elemente da, Geometrie korrekt, Fläche 0.
  record("Detail-Chart hat Fläche", flaeche.w > 0 && flaeche.h > 0, `${flaeche.w}×${flaeche.h}px`);

  const inhalt = await cdp.evaluate<{ art: string; anzahl: number; minFlaeche: number } | null>(`
    const svg = ${PANEL}?.querySelector(".ah-detail-chart .ah-chart");
    if (!svg) return null;
    const bars = [...svg.querySelectorAll(".ah-chart-bar")];
    if (bars.length > 0) {
      const flaechen = bars.map((b) => {
        const r = b.getBoundingClientRect();
        return r.width * r.height;
      });
      return { art: "Balken", anzahl: bars.length, minFlaeche: Math.min(...flaechen) };
    }
    const line = svg.querySelector(".ah-chart-line");
    if (line) {
      const r = line.getBoundingClientRect();
      return { art: "Linie", anzahl: 1, minFlaeche: r.width * r.height };
    }
    return { art: "nichts", anzahl: 0, minFlaeche: 0 };
  `);
  record(
    "Chart-Inhalt hat Fläche",
    inhalt !== null && inhalt.anzahl > 0 && inhalt.minFlaeche > 0,
    inhalt === null ? "Chart fehlt" : `${inhalt.anzahl}× ${inhalt.art}, kleinste Fläche ${rundung(inhalt.minFlaeche)}px²`,
  );

  const achsen = await cdp.evaluate<{ yBreite: number; yLabels: number; xLabels: number; yLabelBreite: number } | null>(`
    const frame = ${PANEL}?.querySelector(".ah-detail-chart .ah-chart-frame");
    if (!frame) return null;
    const yCol = frame.querySelector(".ah-axis-y");
    const yLabels = [...frame.querySelectorAll(".ah-axis-y .ah-axis-label")];
    const xLabels = [...frame.querySelectorAll(".ah-axis-x .ah-axis-label")];
    return {
      yBreite: yCol ? Math.round(yCol.getBoundingClientRect().width) : 0,
      yLabels: yLabels.length,
      xLabels: xLabels.length,
      yLabelBreite: yLabels.length
        ? Math.round(Math.min(...yLabels.map((l) => l.getBoundingClientRect().width)))
        : 0,
    };
  `);
  // Die y-Spaltenbreite wird pro Render inline gesetzt (die Labels sitzen absolut und
  // tragen nichts zur Shrink-to-fit-Breite bei) — fällt diese Zeile weg, kollabiert die
  // Spalte auf den 1ch-Fallback und die Beschriftung überlappt das Chart.
  record(
    "Achsenbeschriftung sichtbar",
    achsen !== null && achsen.yBreite > 0 && achsen.yLabels > 0 && achsen.xLabels > 0 && achsen.yLabelBreite > 0,
    achsen === null
      ? "kein `.ah-chart-frame`"
      : `y-Spalte ${achsen.yBreite}px, ${achsen.yLabels} y-Labels (schmalstes ${achsen.yLabelBreite}px), ${achsen.xLabels} x-Labels`,
  );

  // Achsenbeschriftung, die sich selbst überlagert, ist gerendert und trotzdem unlesbar —
  // wieder ein Effekt aus der Kombination (Anzahl Ticks × Containerbreite × Schriftgröße),
  // den weder Geometrie- noch DOM-Test sehen kann. Gemessen wird in der hergestellten
  // Szene (Sidebars eingeklappt), nicht in einem beliebig schmalen Blatt.
  const ueberlappung = await cdp.evaluate<{ paare: number; anzahl: number; luecke: number } | null>(`
    const labels = [...(${PANEL}?.querySelectorAll(".ah-detail-chart .ah-axis-x .ah-axis-label") ?? [])];
    if (labels.length < 2) return null;
    const boxen = labels.map((l) => l.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    let paare = 0;
    let luecke = Infinity;
    for (let i = 0; i + 1 < boxen.length; i++) {
      const abstand = boxen[i + 1].left - boxen[i].right;
      if (abstand < 0) paare += 1;
      if (abstand < luecke) luecke = abstand;
    }
    return { paare, anzahl: boxen.length, luecke: Math.round(luecke) };
  `);
  if (ueberlappung === null) {
    unmeasured("x-Beschriftung überlappt nicht", "weniger als zwei x-Labels");
  } else {
    record(
      "x-Beschriftung überlappt nicht",
      ueberlappung.paare === 0,
      `${ueberlappung.anzahl} Labels, kleinster Abstand ${ueberlappung.luecke}px`
        + (ueberlappung.paare ? `, ${ueberlappung.paare} überlappende Paare` : ""),
    );
  }

  const wochen = await cdp.evaluate<{ anzahl: number; woche: string; gitter: string } | null>(`
    const svg = ${PANEL}?.querySelector(".ah-detail-chart .ah-chart");
    if (!svg) return null;
    const woche = svg.querySelector(".ah-chart-week");
    const gitter = svg.querySelector(".ah-chart-grid");
    return {
      anzahl: svg.querySelectorAll(".ah-chart-week").length,
      woche: woche ? getComputedStyle(woche).strokeDasharray : "",
      gitter: gitter ? getComputedStyle(gitter).strokeDasharray : "",
    };
  `);
  if (wochen === null || wochen.anzahl === 0) {
    unmeasured("Wochenlinien qualitativ unterschieden", "keine Wochenmarken im gewählten Zeitraum");
  } else {
    // Lehre aus Slice 3c: Ein Element mit eigener Aussage darf sich nicht nur quantitativ
    // (blasser, dünner) von der Hilfsgeometrie abheben, gegen die es sich abheben soll —
    // der Unterschied muss qualitativ sein. Gemessen wird deshalb das Strichmuster.
    const eigenes = wochen.woche !== "" && wochen.woche !== "none";
    record(
      "Wochenlinien qualitativ unterschieden",
      eigenes && wochen.woche !== wochen.gitter,
      `${wochen.anzahl} Linien, Strichmuster „${wochen.woche || "none"}" vs. Gitter „${wochen.gitter || "none"}"`,
    );
  }
}

// --- Abschnitt: Schlafphasen -------------------------------------------------

interface StageMessung {
  stage: string;
  fill: string;
  swatch: string | null;
  anzahl: number;
  flaeche: number;
}

interface PhasenMessung {
  segmente: number;
  minFlaeche: number;
  titel: number;
  leereTitel: number;
  legende: string[];
  xLabels: number;
  statZellen: number;
  hatNote: boolean;
  hintergrund: string;
  stages: StageMessung[];
}

async function messePhasen(cdp: Cdp): Promise<PhasenMessung | null> {
  return cdp.evaluate<PhasenMessung | null>(`
    ${BG_HELFER}
    ${STAGE_HELFER}
    const box = ${PANEL}?.querySelector(".ah-stages");
    if (!box) return null;
    const svg = box.querySelector(".ah-chart");
    if (!svg) return null;
    const segmente = [...svg.querySelectorAll(".ah-chart-stack")];

    const proStage = new Map();
    let minFlaeche = Infinity;
    for (const seg of segmente) {
      const r = seg.getBoundingClientRect();
      const flaeche = r.width * r.height;
      if (flaeche < minFlaeche) minFlaeche = flaeche;
      const stage = stageOf(seg);
      if (!stage) continue;
      const bisher = proStage.get(stage);
      if (bisher) {
        bisher.anzahl += 1;
        bisher.flaeche += flaeche;
      } else {
        const swatchEl = box.parentElement?.querySelector(
          ".ah-legend .ah-legend-swatch.ah-stage-" + stage,
        );
        proStage.set(stage, {
          stage,
          fill: getComputedStyle(seg).fill,
          swatch: swatchEl ? getComputedStyle(swatchEl).backgroundColor : null,
          anzahl: 1,
          flaeche,
        });
      }
    }

    const titel = [...svg.querySelectorAll(".ah-chart-stack > title")];
    return {
      segmente: segmente.length,
      minFlaeche: segmente.length ? minFlaeche : 0,
      titel: titel.length,
      leereTitel: titel.filter((t) => !t.textContent || !t.textContent.trim()).length,
      legende: [...box.parentElement.querySelectorAll(".ah-legend .ah-legend-swatch")]
        .map((el) => stageOf(el)).filter(Boolean),
      xLabels: box.querySelectorAll(".ah-axis-x .ah-axis-label").length,
      statZellen: box.querySelectorAll(".ah-stat-row .ah-stat-cell").length,
      hatNote: Boolean(box.parentElement.querySelector(".ah-stage-note")),
      hintergrund: bgOf(svg),
      stages: [...proStage.values()],
    };
  `);
}

/** Die Prüfpunkte, die für jede Theme-Variante gelten: Kontrast und Kollisionsfreiheit.
 *  `praefix` benennt die Variante im Protokoll. */
function pruefeFarben(m: PhasenMessung, praefix: string, verbindlich: boolean): void {
  const melde = (name: string, ok: boolean, detail: string): void => {
    if (verbindlich) record(name, ok, detail);
    else hinweis(name, `${detail} — ${ok ? "erfüllt" : "VERFEHLT"}, nicht in der Bilanz`);
  };
  const kontraste = m.stages.map((s) => ({ stage: s.stage, wert: kontrast(s.fill, m.hintergrund) }));
  const schlechteste = kontraste.reduce<{ stage: string; wert: number | null } | null>(
    (min, k) => (min === null || (k.wert !== null && min.wert !== null && k.wert < min.wert) ? k : min),
    null,
  );
  // Fehler 3 vom 2026-08-18: `--background-modifier-border` als Füllfarbe, 1,06:1.
  melde(
    `${praefix}Phasenfarben haben Kontrast (≥ ${KONTRAST_MIN}:1)`,
    kontraste.length > 0 && kontraste.every((k) => k.wert !== null && k.wert >= KONTRAST_MIN),
    kontraste.length === 0
      ? "keine Phase gemessen"
      : kontraste.map((k) => `${k.stage} ${k.wert === null ? "?" : rundung(k.wert)}:1`).join(", ")
        + (schlechteste?.wert != null ? ` (schwächste: ${schlechteste.stage})` : ""),
  );

  // `--text-faint` schied als Farbe für „unbestimmt" aus, weil es in Kuro exakt
  // `--color-blue` ist — Variablennamen sagen nichts über Kollisionsfreiheit. Ein Theme,
  // das zwei der benutzten Variablen gleich belegt, macht zwei Phasen ununterscheidbar,
  // ohne dass an diesem Repo etwas falsch wäre. Genau deshalb wird es gemessen.
  const kollisionen: string[] = [];
  for (let i = 0; i < m.stages.length; i++) {
    for (let j = i + 1; j < m.stages.length; j++) {
      if (gleicheFarbe(m.stages[i].fill, m.stages[j].fill)) {
        kollisionen.push(`${m.stages[i].stage}=${m.stages[j].stage}`);
      }
    }
  }
  melde(
    `${praefix}Phasenfarben paarweise verschieden`,
    m.stages.length > 0 && kollisionen.length === 0,
    kollisionen.length ? `Kollision: ${kollisionen.join(", ")}` : `${m.stages.length} Phasen, keine Kollision`,
  );
}

async function pruefePhasen(cdp: Cdp): Promise<PhasenMessung | null> {
  const m = await messePhasen(cdp);
  if (m === null) {
    unmeasured("Phasen-Segmente gerendert", "keine Phasen-Sektion im Zeitraum (Cache ohne Phasendaten?)");
    return null;
  }

  record("Phasen-Segmente gerendert", m.segmente > 0, `${m.segmente} Segmente`);

  // Fehler 1, an den Segmenten selbst: 226 korrekt berechnete Rechtecke mit Fläche 0.
  record(
    "Jedes Segment hat Fläche",
    m.segmente > 0 && m.minFlaeche > 0,
    `kleinste Segmentfläche ${rundung(m.minFlaeche)}px²`,
  );

  // Fehler 2: `createSvg` warf am ERSTEN Segment — alles danach fehlte, während die
  // vorher gebauten Teile (y-Achse, Gitter) tadellos dastanden. Ein Zähler auf die
  // Segmente allein hätte das gesehen, ein Zähler auf „Sektion vorhanden" nicht.
  // Deshalb: was NACH den Segmenten gebaut wird, muss vollständig da sein — und die
  // Legende führt genau die Phasen, die im Chart vorkommen.
  const imChart = [...new Set(m.stages.map((s) => s.stage))].sort();
  const inLegende = [...new Set(m.legende)].sort();
  const deckungsgleich = imChart.length > 0 && imChart.join(",") === inLegende.join(",");
  record(
    "Render lief zu Ende",
    deckungsgleich && m.xLabels > 0 && m.statZellen > 0,
    `Chart [${imChart.join(", ")}] vs. Legende [${inLegende.join(", ")}], `
      + `${m.xLabels} x-Labels, ${m.statZellen} Statistik-Zellen`,
  );

  // Die Legende ist nur dann eine, wenn sie exakt die Farbe des Charts zeigt: Segment
  // (`fill`) und Swatch (`background-color`) stehen in einer gemeinsamen Regel je Phase,
  // damit sie beim nächsten Eingriff nicht auseinanderlaufen. Hier wird das nachgemessen.
  const abweichend = m.stages.filter((s) => !gleicheFarbe(s.fill, s.swatch)).map((s) => s.stage);
  record(
    "Legende zeigt die Chart-Farbe",
    m.stages.length > 0 && abweichend.length === 0,
    abweichend.length ? `abweichend: ${abweichend.join(", ")}` : `${m.stages.length} Phasen deckungsgleich`,
  );

  // Die Farbe trägt die Zuordnung nur mit — jedes Segment nennt Phase und Dauer in einem
  // `<title>` (Tooltip und Screenreader, WCAG 1.4.1). Ein fehlender Titel ist unsichtbar,
  // solange niemand hovert.
  record(
    "Jedes Segment hat einen Tooltip",
    m.segmente > 0 && m.titel === m.segmente && m.leereTitel === 0,
    `${m.titel}/${m.segmente} Titel, davon ${m.leereTitel} leer`,
  );

  return m;
}

/**
 * Die Hinweiszeile folgt den Daten, nicht dem Zeitraum.
 *
 * Formuliert als **Äquivalenz**, nicht als erwarteter Zustand: Ob die Zeile stehen muss,
 * hängt vom Vault ab (am echten Export greift die Schwelle bei „Alles", bei „1J" nicht) —
 * ein Prüfpunkt mit nur einem richtigen Ausgang wäre hier dauerhaft rot oder dauerhaft
 * nichtssagend. Der Anteil wird aus den **gerenderten Flächen** gerechnet, also unabhängig
 * von der Rechnung im ViewModel; sonst prüfte der Punkt den Code gegen sich selbst.
 */
function pruefeHinweiszeile(m: PhasenMessung, zeitraum: string): void {
  // Erst den Gegenstand belegen, dann die Eigenschaft: Ohne Segmente ist der Anteil 0 und
  // die Zeile fehlt — die Äquivalenz wäre erfüllt und der Punkt grün, ausgerechnet im
  // Defektfall. In der Gegenprobe vom 2026-08-18 (Render-Abbruch, 0 Segmente) war er
  // genau deshalb einer von zwei grünen Punkten in einem durchgefallenen Lauf.
  if (m.segmente === 0) {
    record(
      `Hinweiszeile folgt dem Anteil (${zeitraum})`,
      false,
      "keine Segmente gerendert — der Anteil hat keinen Gegenstand",
    );
    return;
  }
  const gesamt = m.stages.reduce((s, x) => s + x.flaeche, 0);
  const unbestimmt = m.stages.find((s) => s.stage === "unspecified")?.flaeche ?? 0;
  const anteil = gesamt > 0 ? unbestimmt / gesamt : 0;
  const erwartet = anteil > NOTE_SCHWELLE;
  record(
    `Hinweiszeile folgt dem Anteil (${zeitraum})`,
    erwartet === m.hatNote,
    `${(anteil * 100).toFixed(1)} % unbestimmt, Zeile ${m.hatNote ? "da" : "nicht da"} (erwartet: ${erwartet ? "da" : "nicht da"})`,
  );
}

// --- Abschnitt: Theme-Gegenprobe --------------------------------------------

/** Body-Klasse tauschen statt `app.changeTheme`: Das schriebe nach
 *  `.obsidian/appearance.json` und machte aus einem system-folgenden Vault einen fest
 *  eingestellten. Die Klasse ist die flüchtigste Ebene mit derselben Wirkung auf die
 *  CSS-Variablen. */
async function setzeTheme(cdp: Cdp, dunkel: boolean): Promise<void> {
  await cdp.evaluate(`
    document.body.classList.toggle("theme-dark", ${String(dunkel)});
    document.body.classList.toggle("theme-light", ${String(!dunkel)});
    app.workspace.trigger("css-change");
    await new Promise((r) => setTimeout(r, ${istAbgebrochen() ? 0 : 500}));
    return true;
  `);
}

/**
 * Das Theme-CSS abschalten, ohne etwas zu schreiben.
 *
 * `app.customCss.setTheme("")` schriebe nach `.obsidian/appearance.json` und machte aus
 * dem eingestellten Theme des Maintainers dauerhaft „keins". Das Style-Element zu
 * deaktivieren hat dieselbe Wirkung auf die Variablen und überlebt keinen Neustart —
 * die flüchtigste Ebene mit demselben Effekt.
 */
async function setzeThemeCss(cdp: Cdp, an: boolean): Promise<void> {
  await cdp.evaluate(`
    const el = app.customCss?.styleEl;
    if (el) el.disabled = ${String(!an)};
    app.workspace.trigger("css-change");
    await new Promise((r) => setTimeout(r, ${istAbgebrochen() ? 0 : 400}));
    return true;
  `);
}

/**
 * Ist der Vault ein tauglicher Messplatz für Farben?
 *
 * Das Theme-CSS lässt sich abschalten (`styleEl.disabled`), CSS-Snippets und
 * Style-Settings **nicht** — die schreiben ihre Werte in eigene Style-Elemente und
 * überleben das. Eine „Standard"-Messung in einem so eingerichteten Vault misst dann
 * weiter fremde Belegungen und schreibt sie unserem CSS zu.
 *
 * Deshalb: Farben werden nur dort **verbindlich** gemessen, wo die Messung etwas über
 * das Plugin aussagt. Sonst übersprungen, mit Nennung des Hinderungsgrunds — nicht rot,
 * denn ein fremd belegtes `--color-cyan` ist kein Fehler dieses Repos.
 */
async function messplatzLage(cdp: Cdp): Promise<{ vanilla: boolean; grund: string }> {
  const lage = await cdp.evaluate<{ snippets: string[]; styleSettings: boolean }>(`
    return {
      snippets: [...(app.customCss?.enabledSnippets ?? [])],
      styleSettings: Boolean(app.plugins?.enabledPlugins?.has("obsidian-style-settings")),
    };
  `);
  const gruende: string[] = [];
  if (lage.snippets.length > 0) gruende.push(`${lage.snippets.length} aktive CSS-Snippets`);
  if (lage.styleSettings) gruende.push("Style-Settings-Plugin aktiv");
  return { vanilla: gruende.length === 0, grund: gruende.join(" + ") };
}

/**
 * Die Farbprüfung — verbindlich nur gegen Obsidians **Standardbelegung**.
 *
 * Die Trennung ist der Punkt: Unser CSS wählt Variablen, ein Theme belegt sie. Gegen die
 * Standardbelegung muss die Wahl tragen; was ein fremdes Theme daraus macht, kann kein
 * Plugin garantieren und gehört deshalb nicht in die Bilanz. Der Wert wird trotzdem
 * gemessen und als Hinweis protokolliert — er ist echt, nur nicht zurechenbar.
 */
const FARB_PUNKTE = [`Phasenfarben haben Kontrast (≥ ${KONTRAST_MIN}:1)`, "Phasenfarben paarweise verschieden"] as const;

async function pruefeFarbenInThemes(cdp: Cdp, warDunkel: boolean, themeName: string): Promise<void> {
  const platz = await messplatzLage(cdp);

  await setzeThemeCss(cdp, false);
  for (const dunkel of [true, false]) {
    await setzeTheme(cdp, dunkel);
    const m = await messePhasen(cdp);
    const name = dunkel ? "dunkel" : "hell";
    if (m === null || m.segmente === 0) {
      for (const was of FARB_PUNKTE) unmeasured(`Standard ${name}: ${was}`, "Phasen-Sektion nicht messbar");
      continue;
    }
    if (!platz.vanilla) {
      for (const was of FARB_PUNKTE) {
        skipped(
          `Standard ${name}: ${was}`,
          `kein sauberer Messplatz (${platz.grund}) — die Variablen sind auch ohne Theme-CSS fremd belegt. `
          + "Verbindlich messbar nur in einem vanilla Vault.",
        );
      }
      pruefeFarben(m, `Standard ${name}: `, false);
      continue;
    }
    pruefeFarben(m, `Standard ${name}: `, true);
  }

  await setzeThemeCss(cdp, true);
  for (const dunkel of [warDunkel, !warDunkel]) {
    await setzeTheme(cdp, dunkel);
    const m = await messePhasen(cdp);
    const name = dunkel ? "dunkel" : "hell";
    if (m === null || m.segmente === 0) continue;
    pruefeFarben(m, `Theme ${themeName} ${name}: `, false);
  }
  await setzeTheme(cdp, warDunkel);
}

// --- Abschnitt: Werte-Sektion ------------------------------------------------

async function pruefeWerteSektion(cdp: Cdp): Promise<void> {
  const werte = await cdp.evaluate<{ zeilen: number; hoehe: number; breite: number } | null>(`
    const panel = ${PANEL};
    const header = panel?.querySelector(".okit-collapsible-header");
    if (!header) return null;
    // Aufklappen nur, wenn zu — ein blinder Klick schlösse eine offene Sektion.
    const wrapVorher = panel.querySelector(".ah-table-wrap");
    if (!wrapVorher || wrapVorher.getBoundingClientRect().height === 0) {
      header.click();
      await new Promise((r) => setTimeout(r, 500));
    }
    const table = panel.querySelector(".ah-table");
    if (!table) return null;
    const r = table.getBoundingClientRect();
    return {
      zeilen: table.querySelectorAll("tbody tr").length,
      hoehe: Math.round(r.height),
      breite: Math.round(r.width),
    };
  `);
  if (werte === null) {
    unmeasured("Werte-Tabelle sichtbar", "keine Werte-Sektion (Zeitraum ohne Punkte?)");
    return;
  }
  record(
    "Werte-Tabelle sichtbar",
    werte.zeilen > 0 && werte.hoehe > 0 && werte.breite > 0,
    `${werte.zeilen} Zeilen, ${werte.breite}×${werte.hoehe}px`,
  );
}

// --- Abschnitt: Einstellungen --------------------------------------------------

/** Öffnet den Einstellungs-Tab des Plugins und liest seine Zeilen; schließt ihn danach wieder. */
async function pruefeEinstellungen(cdp: Cdp): Promise<void> {
  const messung = await cdp.evaluate<{ namen: string[]; hilfeKnoepfe: number; format: string | null; nachher: string | null } | null>(`
    app.setting.open();
    app.setting.openTabById(${JSON.stringify(PLUGIN_ID)});
    await new Promise((r) => setTimeout(r, 800));
    // Die Einstellungen öffnen in der Zweitinstanz ggf. als eigenes Pop-out-Fenster (Dach-AGENTS
    // § Staging-Vaults): ein \`document.querySelector\` im Hauptfenster sieht sie nicht. Der Tab
    // trägt sein Wurzelelement selbst.
    const inhalt = app.setting.activeTab?.id === ${JSON.stringify(PLUGIN_ID)} ? app.setting.activeTab.containerEl : null;
    if (!inhalt) return null;
    const zeilen = Array.from(inhalt.querySelectorAll(".setting-item"));
    const namen = zeilen.map((z) => z.querySelector(".setting-item-name")?.textContent ?? "");
    const hilfe = zeilen[0];
    const hilfeKnoepfe = hilfe ? hilfe.querySelectorAll("button, .clickable-icon").length : 0;
    const select = inhalt.querySelector("select");
    const format = select ? select.value : null;
    let nachher = null;
    if (select) {
      const ziel = select.value === "csv" ? "md" : "csv";
      select.value = ziel;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 300));
      nachher = (app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]).getExportFormat();
      // zurück auf den Ausgangswert
      select.value = format;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 300));
    }
    return { namen, hilfeKnoepfe, format, nachher: nachher === null ? null : nachher + "|" + (app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]).getExportFormat() };
  `);
  if (messung === null) {
    unmeasured("Einstellungen — Hilfe-Zeile steht zuerst", "Einstellungs-Tab nicht geöffnet");
    unmeasured("Einstellungen — Export-Format bedienbar", "Einstellungs-Tab nicht geöffnet");
    return;
  }
  record(
    "Einstellungen — Hilfe-Zeile steht zuerst",
    /^(Help|Hilfe)$/.test(messung.namen[0] ?? "") && messung.hilfeKnoepfe >= 2,
    `Zeilen: ${messung.namen.join(" | ")}; Knöpfe in Zeile 1: ${messung.hilfeKnoepfe}`,
  );
  const [gesetzt, zurueck] = (messung.nachher ?? "|").split("|");
  record(
    "Einstellungen — Export-Format bedienbar",
    messung.format !== null && gesetzt !== undefined && gesetzt !== messung.format && zurueck === messung.format,
    `Ausgang ${messung.format}, nach Wahl ${gesetzt}, zurückgesetzt ${zurueck}`,
  );
  await schliesseEinstellungen(cdp);
}

// --- Abschnitt: Aktivitätsringe (Übersicht) -----------------------------------

async function pruefeRinge(cdp: Cdp): Promise<void> {
  // Übersicht zeigen: der Tab-Wechsel hängt am Kit-Hub (`.okit-hub-tabs`), erster Tab ist die Übersicht.
  const m = await cdp.evaluate<{ ringe: number; flaechen: number[]; texte: number; leereAria: number } | null>(`
    const tabs = Array.from(document.querySelectorAll(".ah-dashboard .okit-hub-tabs [role=tab], .ah-dashboard .okit-hub-tabs button"));
    if (tabs[0]) tabs[0].click();
    await new Promise((r) => setTimeout(r, 600));
    const ringe = Array.from(document.querySelectorAll(".ah-dashboard .ah-ring"));
    if (ringe.length === 0) return null;
    return {
      ringe: ringe.length,
      flaechen: ringe.map((r) => { const b = r.querySelector(".ah-ring-svg")?.getBoundingClientRect(); return b ? Math.round(b.width * b.height) : 0; }),
      texte: ringe.filter((r) => /\\d/.test(r.querySelector(".ah-ring-value")?.textContent ?? "") && /%/.test(r.querySelector(".ah-ring-goal")?.textContent ?? "")).length,
      leereAria: ringe.filter((r) => !(r.querySelector(".ah-ring-figure")?.getAttribute("aria-label"))).length,
    };
  `);
  if (m === null) {
    unmeasured("Ringe — drei Ringe mit Fläche und Text", "keine Ringe in der Übersicht (Cache ohne ActivitySummary?)");
    return;
  }
  // Hover über jeden Ring: ein TypeError im Tooltip-Weg fiele sonst nirgends auf.
  const fehler: string[] = [];
  cdp.on("Runtime.exceptionThrown", (p) => fehler.push(JSON.stringify(p).slice(0, 300)));
  cdp.on("Runtime.consoleAPICalled", (p) => { const t = JSON.stringify(p); if (/TypeError/.test(t)) fehler.push(t.slice(0, 300)); });
  await cdp.send("Runtime.enable");
  const mitten = await cdp.evaluate<{ x: number; y: number }[]>(`
    return Array.from(document.querySelectorAll(".ah-dashboard .ah-ring")).map((r) => { r.scrollIntoView({ block: "center" }); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  `);
  for (const m2 of mitten) {
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: m2.x, y: m2.y });
    await new Promise((r) => setTimeout(r, 900));
  }
  const tooltip = await cdp.evaluate<string>(`return document.querySelector(".tooltip")?.textContent ?? "";`);
  console.log(`  Ringe: ${mitten.length} angefahren, Tooltip „${tooltip}“, TypeError/Ausnahmen: ${fehler.length}${fehler.length ? " " + fehler.join(" | ") : ""}`);
  if (fehler.length) { record("Ringe — drei Ringe mit Fläche und Text", false, `Fehler beim Hover: ${fehler.join(" | ")}`); return; }
  record(
    "Ringe — drei Ringe mit Fläche und Text",
    m.ringe === 3 && m.flaechen.every((f) => f > 0) && m.texte === 3 && m.leereAria === 0,
    `${m.ringe} Ringe, Flächen ${m.flaechen.join("/")} px², Text+Prozent ${m.texte}/3, ohne Namen ${m.leereAria}`,
  );
}

// --- Abschnitt: Zwei Metriken vergleichen ---------------------------------------

async function pruefeVergleich(cdp: Cdp): Promise<void> {
  const szene = await zeigeMetrik(cdp, "HKQuantityTypeIdentifierStepCount");
  if (!szene.ok) {
    for (const n of ["Vergleich — zweite Serie gestrichelt mit Marken", "Vergleich — rechte Achse und Legende", "Vergleich — „Keine“ entfernt die zweite Serie"]) {
      unmeasured(n, `Szene nicht herstellbar: ${szene.fehler}`);
    }
    return;
  }
  await waehleZeitraum(cdp, 1);
  const waehle = (wert: string): Promise<boolean> => cdp.evaluate<boolean>(`
    const sel = ${PANEL}?.querySelector("#ah-compare-select");
    if (!sel) return false;
    sel.value = ${JSON.stringify(wert)};
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 800));
    return true;
  `);
  const mitZweiter = await waehle("HKQuantityTypeIdentifierRestingHeartRate");
  const m = await cdp.evaluate<{ linie: number; strich: string; marken: number; markenGroesse: number; y2: number; y2Labels: string[]; legende: string[] } | null>(`
    const panel = ${PANEL};
    const linie = panel?.querySelectorAll(".ah-chart-line2");
    if (!linie || linie.length === 0) return null;
    const marken = panel.querySelectorAll(".ah-chart-marker");
    // Ein Null-Längen-Strich hat keine Bounding-Box (0×0): die Größe der Marke ist seine Strichstärke,
    // und stroke-linecap square macht daraus erst ein sichtbares Quadrat.
    const stil = marken[0] ? getComputedStyle(marken[0]) : null;
    return {
      linie: linie.length,
      strich: getComputedStyle(linie[0]).strokeDasharray,
      marken: marken.length,
      markenGroesse: stil && stil.strokeLinecap === "square" ? Math.round(parseFloat(stil.strokeWidth)) : 0,
      y2: Math.round(panel.querySelector(".ah-axis-y2")?.getBoundingClientRect().width ?? 0),
      y2Labels: Array.from(panel.querySelectorAll(".ah-axis-y2 .ah-axis-label")).map((e) => e.textContent ?? ""),
      legende: Array.from(panel.querySelectorAll(".ah-compare-legend .ah-legend-label")).map((e) => e.textContent ?? ""),
    };
  `);
  if (!mitZweiter || m === null) {
    unmeasured("Vergleich — zweite Serie gestrichelt mit Marken", "Auswahl oder zweite Linie nicht im DOM");
    unmeasured("Vergleich — rechte Achse und Legende", "Auswahl oder zweite Linie nicht im DOM");
  } else {
    record(
      "Vergleich — zweite Serie gestrichelt mit Marken",
      m.strich !== "none" && m.marken > 0 && m.markenGroesse > 0,
      `${m.linie} Abschnitt(e), Strichmuster „${m.strich}“, ${m.marken} Marken à ${m.markenGroesse}px`,
    );
    record(
      "Vergleich — rechte Achse und Legende",
      m.y2 > 0 && m.y2Labels.length === 3 && m.y2Labels.every((l) => l.length > 0) && m.legende.length === 2,
      `Achse ${m.y2}px, Labels ${m.y2Labels.join("/")}; Legende: ${m.legende.join(" | ")}`,
    );
  }
  const ohne = await waehle("");
  const rest = await cdp.evaluate<number>(`return ${PANEL}?.querySelectorAll(".ah-chart-line2, .ah-axis-y2, .ah-chart-marker").length ?? -1;`);
  record("Vergleich — „Keine“ entfernt die zweite Serie", ohne && rest === 0, `übrig: ${rest}`);
}

// --- Abschnitt: Codeblock in einer Notiz ---------------------------------------

const BLOCK_NOTE = "w22-codeblock-smoke.md";

async function pruefeCodeblock(cdp: Cdp): Promise<void> {
  const body = [
    "# Block-Smoke", "", "```health-vitals", "metric: StepCount", "range: 1Y", "```", "",
    "```health-vitals", "metric: GibtEsNicht", "```", "", "```health-vitals", "range: 2W", "```", "",
  ].join("\n");
  try {
    await openNote(cdp, BLOCK_NOTE, body, "preview");
    const bereit = await pollUntil<boolean>(
      cdp, `return document.querySelectorAll(".markdown-reading-view .ah-block .ah-block-msg, .markdown-reading-view .ah-block .ah-chart").length >= 3;`, 10_000,
    );
    const m = await cdp.evaluate<{ flaeche: number; zeilen: string[]; leere: number } | null>(`
      const bloecke = Array.from(document.querySelectorAll(".markdown-reading-view .ah-block"));
      if (bloecke.length === 0) return null;
      const chart = bloecke[0].querySelector(".ah-chart");
      const r = chart ? chart.getBoundingClientRect() : null;
      return {
        flaeche: r ? Math.round(r.width * r.height) : 0,
        zeilen: bloecke.slice(1).map((b) => Array.from(b.querySelectorAll(".ah-block-msg")).map((e) => e.textContent ?? "").join(" | ")),
        leere: bloecke.filter((b) => b.textContent.trim() === "").length,
      };
    `);
    if (!bereit || m === null) {
      unmeasured("Codeblock — Chart hat Fläche", "Blöcke nicht gerendert");
      unmeasured("Codeblock — Fehler stehen als Zeile im Block", "Blöcke nicht gerendert");
      return;
    }
    record("Codeblock — Chart hat Fläche", m.flaeche > 0, `${m.flaeche} px²`);
    record(
      "Codeblock — Fehler stehen als Zeile im Block",
      m.leere === 0 && m.zeilen.length === 2 && m.zeilen.every((z) => z.length > 10),
      `leere Blöcke: ${m.leere}; Zeilen: ${m.zeilen.join(" || ")}`,
    );
  } finally {
    await cdp.evaluate(`
      const f = app.vault.getAbstractFileByPath(${JSON.stringify(BLOCK_NOTE)});
      if (f) await app.vault.delete(f);
      return true;
    `);
  }
}

// --- Abschnitt: Workouts-Kennzahlen ------------------------------------------

async function pruefeWorkouts(cdp: Cdp): Promise<void> {
  const summe = await cdp.evaluate<{ da: boolean; text: string } | null>(`
    const panel = ${PANEL};
    const zeile = panel?.querySelector(".ah-workout-total");
    if (!zeile) return null;
    return { da: zeile.getBoundingClientRect().height > 0, text: zeile.textContent ?? "" };
  `);
  // Als Äquivalenz formuliert (wie Prüfpunkt 15): ob "km" in der Zeile steht, hängt vom
  // Vault ab — ein jüngster Monat mit nur Kraft/Yoga/HIIT zeigt dort korrekt "—". Verlangt
  // wird deshalb eine Ziffer ODER der Gedankenstrich, nicht die Einheit "km".
  record(
    "Workouts — Monatssumme",
    summe !== null && summe.da && (/\d/.test(summe.text) || summe.text.includes("—")),
    summe === null ? "`.ah-workout-total` nicht im DOM" : `sichtbar=${summe.da}, Text: ${summe.text}`,
  );

  // Am Text gemessen, nicht am Vorhandensein des Elements: Ein leerer Span hat dieselbe
  // Klasse wie ein gefüllter — genau der Fehlerfall vom 2026-08-18, bei dem alle Elemente
  // da waren und trotzdem nichts zu sehen war.
  const zellen = await cdp.evaluate<{ gesamt: number; gefuellt: number } | null>(`
    const panel = ${PANEL};
    const rows = [...(panel?.querySelectorAll(".ah-workout-row") ?? [])];
    if (rows.length === 0) return null;
    const spans = rows.flatMap((r) => [...r.querySelectorAll(".ah-workout-dist, .ah-workout-kcal")]);
    return {
      gesamt: spans.length,
      gefuellt: spans.filter((s) => (s.textContent ?? "").trim().length > 0).length,
    };
  `);
  record(
    "Workouts — Zeilenwerte gefuellt",
    zellen !== null && zellen.gesamt > 0 && zellen.gefuellt === zellen.gesamt,
    zellen === null ? "keine `.ah-workout-row` im DOM" : `${zellen.gefuellt}/${zellen.gesamt} Zellen mit Text`,
  );
}

// --- Abschnitt: Import -------------------------------------------------------

const QUANTITY = "HKQuantityTypeIdentifier";
const TAG = "2026-03-10";
/** Ein erfundener Eintrag am `TAG`, Zeiten als `HH:MM`. */
const eintrag = (typ: string, quelle: string, von: string, bis: string, wert: number, einheit = "count"): string =>
  `<Record type="${QUANTITY}${typ}" sourceName="${quelle}" unit="${einheit}" startDate="${TAG} ${von}:00 +0100" endDate="${TAG} ${bis}:00 +0100" value="${wert}"/>`;
const exportXml = (...eintraege: string[]): string => `<?xml version="1.0" encoding="UTF-8"?>\n<HealthData locale="de_DE">\n${eintraege.join("\n")}\n</HealthData>\n`;
/** Derselbe Weg, von Uhr und Telefon aufgezeichnet (1500 und 1450 Schritte), dazu eine Sauerstoffsättigung als Anteil. */
const VORMITTAG = [
  eintrag("StepCount", "Watch", "10:00", "10:15", 1500), eintrag("StepCount", "Phone", "10:00", "10:15", 1450),
  eintrag("OxygenSaturation", "Watch", "10:00", "10:00", 0.97, "%"),
];
/** Abends ein Weg nur mit dem Telefon. Damit hat das Telefon die höhere Tagessumme und zählt auch am Vormittag: 1450 + 850. */
const ABEND = eintrag("StepCount", "Phone", "17:00", "17:15", 850);

/** Legt fest, was der nächste Dateidialog des Plugins liefert. Der Dialog des Systems lässt sich von außen nicht bedienen; alles davor und danach ist der Weg des Nutzers. */
async function legeDateiBereit(cdp: Cdp, name: string, inhalt: Uint8Array): Promise<void> {
  await cdp.evaluate(`
    const bytes = Uint8Array.from(atob(${JSON.stringify(Buffer.from(inhalt).toString("base64"))}), (c) => c.charCodeAt(0));
    const proto = HTMLInputElement.prototype;
    window.__smokeKlick ??= proto.click;
    proto.click = function () {
      if (this.type !== "file") return window.__smokeKlick.call(this);
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], ${JSON.stringify(name)}));
      this.files = dt.files;
      this.dispatchEvent(new Event("change"));
    };
    return true;
  `);
}

const IMPORT_KNOPF = (text: string): string =>
  `Array.from(document.querySelectorAll(".ah-dashboard button")).find((b) => b.textContent === ${JSON.stringify(text)} && b.getBoundingClientRect().height > 0)`;

/** Der Text der Kachel einer Metrik in der Übersicht, `null` ohne Kachel. */
const KACHEL = (metrik: string): string => `(() => {
  const stern = Array.from(document.querySelectorAll(".ah-dashboard .ah-tile-star")).find((e) => e.dataset.metric === ${JSON.stringify(QUANTITY + metrik)});
  return stern?.closest(".ah-tile")?.querySelector(".ah-tile-value")?.textContent ?? null;
})()`;

/** Wartet, bis die Kachel `soll` als Zahl zeigt, und liefert den zuletzt gelesenen Text. */
async function warteAufKachel(cdp: Cdp, metrik: string, soll: string): Promise<string | null> {
  await pollUntil<boolean>(cdp, `return (${KACHEL(metrik)} ?? "").replace(/[^0-9.]/g, "") === ${JSON.stringify(soll)};`, 10_000);
  return cdp.evaluate<string | null>(`return ${KACHEL(metrik)};`);
}
const zahl = (text: string | null): string => (text ?? "").replace(/[^0-9.]/g, "");

/**
 * Liest erfundene Exporte über die echten Knöpfe ein. Läuft nur im Staging-Vault: Der Import überschreibt das eingelesene Ergebnis. Der Stand davor kommt am Ende zurück.
 * Die Zahlen im Protokoll stehen oben im Quelltext, es sind keine Gesundheitswerte.
 */
async function pruefeImport(cdp: Cdp): Promise<void> {
  const namen = SEKTION_PUNKTE.import;
  const pfad = await cdp.evaluate<{ cache: string; basis: string }>(`
    return { cache: app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}].manifest.dir + "/health-cache.json", basis: app.vault.adapter.basePath };
  `);
  if (pfad.basis !== stagingVaultDir(REPO_NAME)) {
    for (const name of namen) skipped(name, "nicht der Staging-Vault, das eingelesene Ergebnis bleibt unberührt");
    return;
  }
  const lies = (): Promise<string> => cdp.evaluate<string>(`return app.vault.adapter.read(${JSON.stringify(pfad.cache)});`);
  const neuOeffnen = async (): Promise<SzenenInfo> => {
    await cdp.evaluate(`app.workspace.detachLeavesOfType(${JSON.stringify(VIEW_TYPE)}); return true;`);
    return oeffneDashboard(cdp);
  };
  const vorher = await lies();
  try {
    // 1. Das Ergebnis einer früheren Version lässt sich nicht umrechnen: die Ansicht sagt es und bietet den Import an.
    await cdp.evaluate(`
      const alt = JSON.parse(await app.vault.adapter.read(${JSON.stringify(pfad.cache)}));
      alt.version -= 1;
      await app.vault.adapter.write(${JSON.stringify(pfad.cache)}, JSON.stringify(alt));
      return true;
    `);
    const alt = await neuOeffnen();
    const ansage = await cdp.evaluate<{ titel: string; knopf: boolean }>(`
      return { titel: document.querySelector(".ah-dashboard .ah-import h3")?.textContent ?? "", knopf: Boolean(${IMPORT_KNOPF("Choose export")}) };
    `);
    record(namen[0], !alt.hatCache && ansage.titel === "Please import your export again" && ansage.knopf, `Titel: ${ansage.titel || "(keiner)"}, Knopf: ${ansage.knopf ? "ja" : "nein"}`);

    // 2. Erster Export als .zip, mit der zweiten Datei, die Apple dazulegt.
    await legeDateiBereit(cdp, "Export.zip", zipSync({
      "apple_health_export/export_cda.xml": strToU8('<?xml version="1.0"?>\n<ClinicalDocument></ClinicalDocument>\n'),
      "apple_health_export/Export.xml": strToU8(exportXml(...VORMITTAG)),
    }));
    if (!(await klicke(cdp, IMPORT_KNOPF("Choose export"))).ok) return;
    const schritte = await warteAufKachel(cdp, "StepCount", "1500");
    const sauerstoff = await cdp.evaluate<string | null>(`return ${KACHEL("OxygenSaturation")};`);
    record(namen[1], zahl(schritte) === "1500" && Number(zahl(sauerstoff)) === 97, `Schritte: ${schritte ?? "keine Kachel"} (erwartet 1500, doppelt gezählt 2950), Sauerstoff: ${sauerstoff ?? "keine Kachel"} (erwartet 97)`);

    // 3. Der zweite Export kommt aus der Übersicht heraus; seine Datei trägt den Namen, den ein deutsches iPhone vergibt.
    await legeDateiBereit(cdp, "Export.zip", zipSync({ "apple_health_export/Exportieren.xml": strToU8(exportXml(...VORMITTAG, ABEND)) }));
    if (!(await klicke(cdp, IMPORT_KNOPF("Import new export"))).ok) return;
    const neu = await warteAufKachel(cdp, "StepCount", "2300");
    record(namen[2], zahl(neu) === "2300", `Schritte: ${neu ?? "keine Kachel"} (erwartet 2300, doppelt gezählt 3800)`);

    await zeigeMetrik(cdp, `${QUANTITY}StepCount`);
    const notiz = await cdp.evaluate<{ text: string; hoehe: number }>(`
      const p = Array.from(${PANEL}?.querySelectorAll(".ah-stage-note") ?? []).find((e) => e.textContent.startsWith("Several devices"));
      return { text: p?.textContent ?? "", hoehe: p ? Math.round(p.getBoundingClientRect().height) : 0 };
    `);
    record(namen[3], notiz.hoehe > 0, notiz.text === "" ? "kein Hinweis im Detail" : `${notiz.hoehe}px hoch`);

    // 4. Ein abgebrochener Download: die Datei endet mitten in einem Eintrag.
    const gut = await lies();
    await neuOeffnen();
    const ganz = exportXml(...VORMITTAG, ABEND);
    await legeDateiBereit(cdp, "Export.xml", strToU8(ganz.slice(0, ganz.indexOf('value="850"'))));
    if (!(await klicke(cdp, IMPORT_KNOPF("Import new export"))).ok) return;
    await pollUntil<boolean>(cdp, `return document.querySelector(".ah-dashboard .ah-import-error") !== null;`, 10_000);
    const fehler = await cdp.evaluate<string>(`return document.querySelector(".ah-dashboard .ah-import-error")?.textContent ?? "";`);
    const gleich = (await lies()) === gut;
    await klicke(cdp, IMPORT_KNOPF("Back to the dashboard"));
    const danach = await warteAufKachel(cdp, "StepCount", "2300");
    record(namen[4], fehler !== "" && gleich && zahl(danach) === "2300", `Meldung: ${fehler || "(keine)"}; Datei unverändert: ${gleich ? "ja" : "nein"}; Schritte danach: ${danach ?? "keine Kachel"}`);
  } finally {
    await cdp.evaluate(`
      if (window.__smokeKlick) { HTMLInputElement.prototype.click = window.__smokeKlick; delete window.__smokeKlick; }
      await app.vault.adapter.write(${JSON.stringify(pfad.cache)}, ${JSON.stringify(vorher)});
      return true;
    `);
    await neuOeffnen();
  }
}

// --- Abschnitte --------------------------------------------------------------

interface Section {
  key: string;
  title: string;
  run: (cdp: Cdp) => Promise<void>;
}

/** Zustand, den die Abschnitte untereinander weiterreichen. */
let themeWarDunkel = true;
let themeName = "(Standard)";

const SECTIONS: Section[] = [
  {
    key: "geruest",
    title: "Dashboard-Gerüst",
    run: async (cdp) => {
      await pruefeGeruest(cdp);
      await pruefeSparkline(cdp);
    },
  },
  {
    key: "detail",
    title: "Detail-Chart",
    run: async (cdp) => {
      await stelleDetailHer(cdp, "Detail-Render wirft keine Ausnahme");
      await waehleZeitraum(cdp, 1); // 3M — dort gibt es Wochenmarken
      await pruefeDetailChart(cdp);
    },
  },
  {
    key: "phasen",
    title: "Schlafphasen-Chart",
    run: async (cdp) => {
      await stelleDetailHer(cdp, "Phasen-Szene herstellbar");

      await waehleZeitraum(cdp, 3);
      const mAlles = await pruefePhasen(cdp);
      if (mAlles) pruefeHinweiszeile(mAlles, "All");
      else unmeasured("Hinweiszeile folgt dem Anteil (All)", "keine Phasen-Sektion im Zeitraum „Alles“");

      // Zweiter Zeitraum ausschliesslich für die Hinweiszeile: erst der Wechsel zwischen
      // einem Anteil über und einem unter der Schwelle zeigt, dass die Zeile den Daten
      // folgt und nicht bloss immer (oder nie) da ist.
      await waehleZeitraum(cdp, 0);
      const mKurz = await messePhasen(cdp);
      if (mKurz) pruefeHinweiszeile(mKurz, "1M");
      else unmeasured("Hinweiszeile folgt dem Anteil (1M)", "keine Phasen-Sektion im kurzen Zeitraum");
    },
  },
  {
    key: "farben",
    title: "Farben (verbindlich nur gegen die Standardbelegung)",
    run: async (cdp) => {
      await stelleDetailHer(cdp, "Farb-Szene herstellbar");
      await waehleZeitraum(cdp, 3);
      await pruefeFarbenInThemes(cdp, themeWarDunkel, themeName);
    },
  },
  {
    key: "werte",
    title: "Werte-Sektion",
    run: async (cdp) => {
      await stelleDetailHer(cdp, "Werte-Szene herstellbar");
      await waehleZeitraum(cdp, 0);
      await pruefeWerteSektion(cdp);
    },
  },
  {
    key: "workouts",
    title: "Workouts-Kennzahlen",
    run: async (cdp) => {
      if (!(await stelleWorkoutsHer(cdp))) return;
      await pruefeWorkouts(cdp);
    },
  },
  {
    key: "vergleich",
    title: "Zwei Metriken vergleichen",
    run: pruefeVergleich,
  },
  {
    key: "ringe",
    title: "Aktivitätsringe",
    run: pruefeRinge,
  },
  {
    key: "codeblock",
    title: "Codeblock in einer Notiz",
    run: pruefeCodeblock,
  },
  {
    key: "einstellungen",
    title: "Einstellungs-Tab",
    run: pruefeEinstellungen,
  },
  {
    // Zuletzt: der Abschnitt tauscht das eingelesene Ergebnis aus und stellt es danach wieder her.
    key: "import",
    title: "Export einlesen",
    run: pruefeImport,
  },
];

// --- Lauf --------------------------------------------------------------------

function setup(): void {
  const repoRoot = process.cwd();
  const vaultDir = stagingVaultDir(REPO_NAME);
  console.log(`Staging-Vault: ${vaultDir}`);
  for (const zeile of buildVault({
    repoRoot,
    vaultDir,
    fixtureDir: join(repoRoot, "docs/images/fixture"),
    generator: "make-health-cache.mjs",
    pluginId: PLUGIN_ID,
  })) {
    console.log(`  ${zeile}`);
  }
  console.log(
    "\nNaechster Schritt: Zweitinstanz mit eigenem Profil und Port auf diesen Vault starten (Dateikopf).\n"
    + "Vertrauensdialog und Restricted Mode erledigt der Treiber selbst.",
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const portText = args.value("port") ?? process.env.CDP_PORT;
  if (!portText || !Number.isInteger(Number(portText))) {
    throw new Error("--port <port> fehlt (oder CDP_PORT). Kein Default: 9222 ist die regulaere Instanz.");
  }
  const port = Number(portText);
  if (args.has("setup")) return setup();

  const vault = args.value("vault") ?? REPO_NAME;
  const sectionArg = args.value("section");

  const sections = sectionArg ? SECTIONS.filter((s) => s.key === sectionArg) : SECTIONS;
  if (sections.length === 0) {
    throw new Error(`Unbekannter --section ${sectionArg}. Bekannt: ${SECTIONS.map((s) => s.key).join(", ")}`);
  }
  if (sectionArg) {
    // Teillauf: die Soll-Liste ist die gewählte Sektion (plus Vorlauf-Punkt), nicht die volle Liste.
    const soll = [VORLAUF_PUNKT, ...(SEKTION_PUNKTE[sectionArg] ?? [])] as const;
    bilanz = createBilanz({ punkte: soll }) as unknown as typeof bilanz;
    console.log(`Teillauf: ${sectionArg}, ${soll.length} von ${PUNKTE.length} Punkten im Soll`);
  }

  console.log(`GUI-Smoke — Obsidian auf Port ${port}`);

  const cdp = await attachTo("workspace", port, vault);
  if (!cdp) {
    throw new Error(
      `Kein Obsidian-Fenster mit Workspace auf Port ${port} (Vault "${vault}"). `
      + "Läuft die Zweitinstanz mit `--remote-debugging-port` und ist der Staging-Vault eingetragen?",
    );
  }

  // Frisches Profil: Vertrauensdialog bestätigen, Restricted Mode aufheben, Plugin laden. Wirft
  // nicht; der Hinweis erklärt, warum ein Plugin fehlt, falls der Lauf unten abbricht.
  const instanz = await bereiteInstanzVor(cdp, { pluginIds: [PLUGIN_ID], nurVault: vault, sprache: "en" });
  console.log(`Instanz vorbereitet: ${instanz.hinweis}`);

  // Läuft dieser Lauf gegen den eigenen Stand? `manifest.version` ist dafür strukturell
  // blind: Store-Build und Repo-Build tragen dieselbe Nummer — ein veralteter eigener Deploy
  // erst recht. Genau das ist am 2026-08-28 passiert: die beiden Workout-Prüfpunkte meldeten
  // rot gegen eine `main.js` vom 18.08. (0.6.0-Stand), die `.ah-workout-total` und die beiden
  // Wert-Spans noch gar nicht kannte — das Feature kam einen Tag später mit Slice 5. Die
  // Punkte hatten recht, der Prüfling war der falsche.
  //
  // Der Pfad kommt aus der LAUFENDEN Instanz, nicht aus `stagingVaultDir()`: ein Treiber
  // dockt per `--vault` an jedes Fenster an, und geprüft wird, was gemessen wird.
  //
  // Steht VOR dem try, also bevor irgendein Zustand angefasst wird (data.json-Schnappschuss,
  // Sidebars, Theme) — ein Abbruch hier hinterlässt nichts zum Aufräumen.
  const ort = await cdp.evaluate<{ basePath: string; configDir: string }>(`
    return { basePath: app.vault.adapter.basePath, configDir: app.vault.configDir };
  `);
  const pluginDir = join(ort.basePath, ort.configDir, "plugins", PLUGIN_ID);
  requireEigenerBuild(
    join(pluginDir, "main.js"),
    // Der zweite Pfad ist hier nicht optional, sondern der ganze Punkt: ohne ihn bliebe nur
    // das `nosourcemap`-Suffix als Indiz — und das FEHLTE im Anlassfall, weil der Build kein
    // Store-Download war, sondern ein alter `npm run deploy`. Einarmig hätte der Guard
    // `ungeklaert` gewarnt und den Fehllauf durchgelassen.
    // Setzt voraus, dass `main.js` frisch gebaut ist (`npm run deploy` tut beides); `cwd`
    // ist das Repo-Root, weil npm-Scripts dort laufen und das Bundle dort abgelegt wird.
    join(process.cwd(), "main.js"),
  );

  // Ausserhalb des try, damit das `finally` beides auch nach einem Abbruch mitten im Lauf
  // zurückgibt: die Datei des Plugins UND die Body-Klassen des Themes.
  let dataVorher: string | null = null;
  let dataPfad: string | null = null;
  let warOffen = false;
  let sidebarsVorher: { links: boolean; rechts: boolean } | null = null;

  // Dieselbe Aufraeumarbeit wie im `finally` unten — als eigene Funktion, damit der
  // SIGINT/SIGTERM-Handler sie aufrufen kann, ohne Code zu duplizieren. Ein Ctrl-C mitten
  // im Lauf ueberspringt das `finally` NICHT (try/catch-Semantik), sondern beendet den
  // Node-Prozess sofort — ohne eigenen Handler blieben Theme-CSS abgeschaltet, Sidebars
  // verstellt und data.json im Smoke-Zustand stehen; der Nutzer sitzt dann vor einem
  // Obsidian ohne sein Theme.
  const cleanupState = async (): Promise<void> => {
    await setzeThemeCss(cdp, true).catch(() => undefined);
    await setzeTheme(cdp, themeWarDunkel).catch(() => undefined);
    if (sidebarsVorher !== null) {
      await stelleSidebarsWiederHer(cdp, sidebarsVorher).catch(() => undefined);
    }
    if (dataVorher !== null && dataPfad !== null) {
      const wieder = await cdp
        .evaluate<string>(`
          const pfad = ${JSON.stringify(dataPfad)};
          await app.vault.adapter.write(pfad, ${JSON.stringify(dataVorher)});
          await app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}]?.loadPluginData?.();
          return await app.vault.adapter.read(pfad);
        `)
        .catch(() => null);
      console.log(
        wieder === dataVorher
          ? "data.json: byte-gleich wiederhergestellt"
          : `data.json: ABWEICHUNG — bitte prüfen (${dataPfad})`,
      );
    }
    if (!warOffen) {
      await cdp
        .evaluate(`app.workspace.detachLeavesOfType(${JSON.stringify(VIEW_TYPE)}); return true;`)
        .catch(() => undefined);
    }
  };

  // Vor der ersten Mutation anmelden; derselbe Schritt laeuft im Normalweg (`zustand.schliesse()` im `finally`).
  // Ctrl-C/SIGTERM: Abbruch-Modul der Bruecke (Hauptzweig gesperrt, Schritt darf noch senden, danach Bilanz, Exit 130).
  const zustand = beimAbbruch(cleanupState, "Wirt-Zustand zuruecksetzen");

  try {
    // `requireVisible` holt das Fenster dieser Instanz nach vorn und emuliert den Fokus (Bruecke).
    await requireVisible(cdp);

    // Ein abgeschaltetes Theme-CSS (`styleEl.disabled === true`) ist unter normaler Nutzung
    // nie der Fall — nur `setzeThemeCss(cdp, false)` in diesem Treiber setzt es. Ein Rest aus
    // einem per SIGINT/SIGTERM abgebrochenen frueheren Lauf ist daran erkennbar, BEVOR
    // dieser Lauf selbst das CSS abschaltet. Ohne diesen Punkt saesse der Nutzer nach einem
    // Abbruch vor einem Obsidian ohne sein Theme, ohne dass ein spaeterer Lauf es meldet.
    const themeCssAus = await cdp.evaluate<boolean>(`return app.customCss?.styleEl?.disabled === true;`);
    record(
      "Kein liegen gebliebenes abgeschaltetes Theme-CSS aus einem abgebrochenen frueheren Lauf",
      !themeCssAus,
      themeCssAus
        ? "Theme-CSS war abgeschaltet und wurde wieder aktiviert — vermutlich Ctrl-C/Crash im vorigen Lauf vor dessen Aufraeumen; dieser Lauf faehrt normal weiter"
        : "Theme-CSS war aktiv",
    );
    if (themeCssAus) await setzeThemeCss(cdp, true);

    // Der eigene Fehlerkanal des Prüflings — ohne Mitschnitt meldet der Treiber
    // „Sektion fehlt", während die Ursache ungelesen daneben steht.
    const rendererFehler: string[] = [];
    await cdp.mitschnitt((zeile) => {
      if (/error|exception/i.test(zeile)) rendererFehler.push(zeile);
    });

    const vaultName = await cdp.evaluate<string>(`return app.vault.getName() ?? "";`);
    if (!vaultName) throw new Error("Obsidians `app` ist im Renderer nicht erreichbar.");
    console.log(`Vault: ${vaultName}\n`);

    // VOR dem Reload fragen, nicht danach: Der Reload räumt die Dashboard-Blätter selbst
    // ab, und ein danach gestelltes „war eins offen?" antwortet immer mit nein — der Lauf
    // schlösse am Ende ein Dashboard, das der Nutzer offen hatte.
    warOffen = await cdp.evaluate<boolean>(
      `return app.workspace.getLeavesOfType(${JSON.stringify(VIEW_TYPE)}).length > 0;`,
    );

    // Das Plugin NEU LADEN, bevor irgendetwas gemessen wird: `npm run deploy` ersetzt nur
    // Dateien, die laufende Instanz behält den alten Code im Speicher. Ohne diesen Schritt
    // misst der Smoke den zuletzt geladenen Stand und meldet ihn als Ergebnis für den
    // gerade gebauten.
    const plugin = await cdp.evaluate<{ ok: boolean; version?: string; dir?: string }>(`
      const id = ${JSON.stringify(PLUGIN_ID)};
      // Die Dashboard-Leaf aus einem früheren Lauf überlebt den Reload mit einer
      // View-Instanz aus dem ALTEN Code — sie sieht richtig aus, hängt aber an nichts mehr.
      app.workspace.detachLeavesOfType(${JSON.stringify(VIEW_TYPE)});
      if (app.plugins.plugins[id]) {
        await app.plugins.disablePlugin(id);
        await new Promise((r) => setTimeout(r, 400));
      }
      await app.plugins.enablePlugin(id);
      await new Promise((r) => setTimeout(r, 1000));
      const p = app.plugins.plugins[id];
      return p ? { ok: true, version: p.manifest.version, dir: p.manifest.dir } : { ok: false };
    `);
    if (!plugin.ok) throw new Error(`Plugin ${PLUGIN_ID} ist nicht aktiv (${instanz.hinweis}). Erst \`npm run build\` und \`--setup\`.`);

    // Die Version kommt von der PLATTE, nicht aus `p.manifest.version`. `enablePlugin` lädt
    // den Code neu, das Manifest NICHT — das liest Obsidian beim Vault-Start. Die Registry
    // meldet deshalb den Stand vom Öffnen des Vaults, und das Protokoll schrieb bisher eine
    // Versionsnummer, die zum gemessenen Code nicht gehören muss (`docs/SMOKE.md` führt einen
    // Lauf als „Plugin 0.6.0", der das nicht war). Ein Protokoll wird kopiert und
    // weitergereicht; eine falsche Herkunftsangabe darin kostet später Stunden.
    const deployt = ((): string => {
      try {
        const m: unknown = JSON.parse(readFileSync(join(pluginDir, "manifest.json"), "utf8"));
        const v = (m as { version?: unknown }).version;
        return typeof v === "string" ? v : "unlesbar";
      } catch {
        return "unlesbar";
      }
    })();
    console.log(`Plugin-Version (deployt, von der Platte): ${deployt}`);
    if (plugin.version !== deployt) {
      console.log(
        `  Hinweis: Obsidians Registry meldet ${plugin.version} — das Manifest wird nur beim `
        + "Vault-Start gelesen. Gemessen wurde der Code auf der Platte.",
      );
    }

    // Schnappschuss der data.json als GANZES statt einzelner Felder: Der Lauf klappt die
    // Werte-Sektion auf, und diese Wiederherstellung darf nicht daran hängen, dass jeder
    // Abschnitt sauber zu Ende läuft. Der Vault gehört dem Maintainer, nicht dem Smoke.
    dataPfad = `${plugin.dir ?? ""}/data.json`;
    dataVorher = await cdp.evaluate<string | null>(`
      const pfad = ${JSON.stringify(dataPfad)};
      return (await app.vault.adapter.exists(pfad)) ? await app.vault.adapter.read(pfad) : null;
    `);

    const themeInfo = await cdp.evaluate<{ dunkel: boolean; name: string }>(`
      return {
        dunkel: document.body.classList.contains("theme-dark"),
        name: app.customCss?.theme || "(Standard)",
      };
    `);
    themeWarDunkel = themeInfo.dunkel;
    themeName = themeInfo.name;
    console.log(`Theme beim Start: ${themeName}, ${themeWarDunkel ? "dunkel" : "hell"}`);

    sidebarsVorher = await klappeSidebarsEin(cdp);
    const szene = await oeffneDashboard(cdp);
    console.log(`Ansichtsbreite: ${szene.breite}px\n`);
    if (!szene.hatCache) {
      throw new Error(
        "Das Dashboard zeigt den Import-Screen — ohne `health-cache.json` gibt es keine Tabs "
        + "und jeder Prüfpunkt wäre rot, ohne dass am Plugin etwas fehlt. Erst im Vault "
        + "einen Export importieren.",
      );
    }
    // Nur ein Blatt im Hauptbereich: ein zweites, in dem noch eine ältere Dashboard-Instanz
    // steht, macht `document.querySelector` mehrdeutig — und die Messung misst dann das
    // falsche Chart.
    await closeExtraLeaves(cdp);
    await pollUntil<boolean>(cdp, `return Boolean(document.querySelector(".ah-dashboard .okit-hub-tabs"));`, 10_000);

    for (const section of sections) {
      console.log(`── ${section.title}`);
      try {
        await section.run(cdp);
      } catch (e) {
        // Was der Abschnitt bis zum Abbruch nicht erreicht hat, bleibt unaufgezeichnet und zählt
        // über den Nenner als „nichts gemessen“.
        console.log(`  ! Abschnitt „${section.title}“ abgebrochen: ${(e as Error).message}`);
      }
      console.log("");
    }

    if (rendererFehler.length > 0) {
      console.log("Renderer meldete während des Laufs:");
      for (const zeile of rendererFehler.slice(0, 10)) console.log(`  ! ${zeile}`);
      console.log("");
    }
  } finally {
    // Aufräumen darf nie am Ergebnis hängen: auch ein abgebrochener Lauf gibt den Vault so
    // zurück, wie er ihn vorgefunden hat. Derselbe Schritt wie beim Abbruch (`beimAbbruch` oben).
    await zustand.schliesse();
    if (istAbgebrochen()) return;   // das Modul druckt die Bilanz und beendet den Prozess selbst
    cdp.close();
  }

  const a = bilanz.abschluss();
  if (sectionArg) console.log(`Teillauf: ${sectionArg}, ${a.gesamt} von ${PUNKTE.length} Punkten im Soll`);
}

runDriver(main);
