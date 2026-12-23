/**
 * Aufnahmen für die Store-Bilder und den README-Clip: dunkel, ohne Seitenleisten, mit schmalem Blatt. Die README-Bilder bleiben bei
 * `shots.ts`; die Zustände teilen sich beide über `motive.ts`. Vertrag: `docs/images/README.md` § Store listing. Gemeinsame Schritte
 * (dunkel, Fenstermaß, Herkunft, Bild samt JSON): `tools/obsidian-cdp/listing.ts` im Dach.
 *
 * Die Achsen der Diagramme sind HTML in 12 px und wachsen nicht mit dem Zoom. Lesbar werden sie im fertigen Bild nur durch ein
 * schmales Blatt (wie in einer Seitenleiste), deshalb Zoom 1 und vier Bildpunkte je CSS-Pixel statt 200 % Zoom.
 *
 * ```bash
 * npm run build && npm run shots -- --setup
 * # Zweitinstanz mit eigenem Profil und Port, Lock, Arbeitsbaum committet (Dach: tools/obsidian-cdp/messlauf.sh, RUNNER=listing)
 * npm run listing -- --port <port> [--only bedienung,metrik-jahr]
 * ```
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { argv, cwd, env, exit } from "node:process";

import { type Cdp, attachTo, bereiteInstanzVor, closeExtraLeaves, pollUntil, requireVisible } from "../../../tools/obsidian-cdp/cdp.js";
import { bereichSetzen, dunkelBereit, herkunftAus, nimmMotiv, sequenzSchrift, type Herkunft, type Motiv } from "../../../tools/obsidian-cdp/listing.js";
import type { Schritt } from "../../../tools/obsidian-cdp/sequenz.js";
import { aufnehmen, ergebnisSchreiben } from "../../../tools/obsidian-cdp/sequenz-aufnahme.js";
import type { Rect } from "../../../tools/obsidian-cdp/shot.js";
import { buildHerkunft, stagingVaultDir } from "../../../tools/obsidian-cdp/vault.js";
import {
  cacheBeiseite, dashboard, favoriten, kategorien, METRIK_RUHEPULS, METRIK_SCHLAF, metrik, PANEL, PLUGIN_ID, REPO_NAME,
  ruhe, tab, VIEW_TYPE, ZEITRAUM, zeitraum,
} from "./motive.js";

const OUT_DIR = "out/listing";
const FIXTURE = "docs/images/fixture";
const LISTING = `${FIXTURE}/listing`;
const NOTIZ = "Step notes.md";
/** Vier Bildpunkte je CSS-Pixel bei Zoom 1. */
const DICHTE = 4;
/** Sequenz: schmal und hoch wie eine Seitenleiste; im Clip steht das Fenster dann rechts über die volle Höhe (888 px). Höher als 409 CSS-Pixel darf es nicht sein, sonst fällt die Achsenschrift (12 px) dort unter 26 px. */
const SEQUENZ = { name: "metrik-jahr", breite: 340, hoehe: 408 };
const FAVORITEN = ["HKQuantityTypeIdentifierStepCount", METRIK_RUHEPULS, METRIK_SCHLAF];
const KONFIG = ["theme", "cssTheme", "showRibbon", "readableLineLength", "showInlineTitle"];

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const flag = (name: string): string | undefined => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const INHALT = `app.workspace.activeLeaf.view.contentEl`;

// --- Prüfungen: jede wirft, dann entsteht kein Bild --------------------------

function erwarte(ok: unknown, was: string): void {
  if (!ok) throw new Error(was);
}

/** Mindestens `min` Treffer stehen ganz im sichtbaren Teil des Blatts. */
async function imBlatt(cdp: Cdp, selektor: string, min = 1): Promise<void> {
  const lage = await cdp.evaluate<{ da: number; drin: number; blatt: string }>(`
    const inhalt = ${INHALT};
    const a = inhalt.getBoundingClientRect();
    const p = ${PANEL}?.getBoundingClientRect() ?? a;
    const alle = [...inhalt.querySelectorAll(${JSON.stringify(selektor)})].filter((e) => e.getBoundingClientRect().width > 0);
    const drin = alle.filter((e) => { const r = e.getBoundingClientRect();
      return r.left >= Math.max(a.left, p.left) - 1 && r.right <= Math.min(a.right, p.right) + 1 && r.top >= Math.max(a.top, p.top) - 1 && r.bottom <= Math.min(a.bottom, p.bottom) + 1; });
    return { da: alle.length, drin: drin.length, blatt: Math.round(a.width) + " × " + Math.round(a.height) };
  `);
  erwarte(lage.drin >= min, `${selektor}: ${lage.drin} von ${lage.da} im Blatt (${lage.blatt}), mindestens ${min} erwartet`);
}

async function keinUeberlauf(cdp: Cdp): Promise<void> {
  const px = await cdp.evaluate<number>(`const e = ${PANEL} ?? ${INHALT}; return e.scrollWidth - e.clientWidth;`);
  erwarte(px <= 1, `das Blatt läuft seitlich um ${px} px über`);
}

/** Die x-Beschriftungen unter `wurzel` überlappen sich nicht, und es gibt Beschriftungen auf beiden Achsen. */
async function achsenLesbar(cdp: Cdp, wurzel: string): Promise<void> {
  const lage = await cdp.evaluate<{ x: number; y: number; luecke: number }>(`
    const w = ${INHALT}.querySelector(${JSON.stringify(wurzel)});
    const x = [...(w?.querySelectorAll(".ah-axis-x .ah-axis-label") ?? [])].map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    const luecke = x.slice(1).reduce((m, r, i) => Math.min(m, r.left - x[i].right), 999);
    return { x: x.length, y: w?.querySelectorAll(".ah-axis-y .ah-axis-label").length ?? 0, luecke: Math.round(luecke) };
  `);
  erwarte(lage.x >= 2 && lage.y >= 2 && lage.luecke >= 2, `${wurzel}: Achsen x=${lage.x}, y=${lage.y}, kleinste Lücke ${lage.luecke} px`);
  await imBlatt(cdp, `${wurzel} .ah-axis-label`, lage.x + lage.y);
}

async function textDa(cdp: Cdp, selektor: string, teile: string[]): Promise<void> {
  const text = await cdp.evaluate<string>(`return [...${INHALT}.querySelectorAll(${JSON.stringify(selektor)})].map((e) => e.textContent).join(" | ");`);
  for (const t of teile) erwarte(text.includes(t), `${selektor}: „${t}“ fehlt (steht: ${text.slice(0, 200)})`);
}

/**
 * Nur zur Fehlersuche: bei rotem Motiv ein Bild des ganzen Fensters und die Maße des Blatts in den Ordner `LISTING_DIAGNOSE`
 * (außerhalb des Repos). Das ist kein Ergebnisbild, clipwerk holt aus `out/listing/`.
 */
async function diagnose(cdp: Cdp, name: string): Promise<void> {
  const ordner = env.LISTING_DIAGNOSE;
  if (!ordner) return;
  const lage = await cdp.evaluate<string>(`
    const inhalt = ${INHALT};
    const a = inhalt.getBoundingClientRect();
    const zeilen = [".okit-hub-tabs", ".ah-ring", ".ah-tile", ".ah-detail-head", ".ah-axis-x", ".ah-table td", ".ah-block", ".ah-block-msg", ".ah-stat-value", ".markdown-preview-view"]
      .map((s) => [s, [...inhalt.querySelectorAll(s)].filter((e) => e.getBoundingClientRect().width > 0).slice(0, 4).map((e) => { const r = e.getBoundingClientRect(); return [r.left - a.left, r.top - a.top, r.width, r.height].map(Math.round).join(","); })]);
    return JSON.stringify({ view: app.workspace.activeLeaf.view.getViewType(), blatt: [a.width, a.height].map(Math.round), text: inhalt.textContent.slice(0, 200), elemente: Object.fromEntries(zeilen.filter(([, v]) => v.length)) });
  `);
  console.log(`      · Diagnose ${name}: ${lage}`);
  const bild = await cdp.send("Page.captureScreenshot", { format: "png" }) as { result?: { data?: string } };
  if (bild.result?.data) writeFileSync(join(ordner, `${name}.png`), Buffer.from(bild.result.data, "base64"));
}

// --- Zustände ----------------------------------------------------------------

/** Frische Ansicht: Zeitraum, Metrik, Vergleich und Rollstand stehen wie beim ersten Öffnen. */
async function frisch(cdp: Cdp): Promise<void> {
  await cdp.evaluate(`app.workspace.detachLeavesOfType(${JSON.stringify(VIEW_TYPE)}); await new Promise((r) => setTimeout(r, 300)); return true;`);
  erwarte(await dashboard(cdp), "Dashboard kam nicht zustande");
}

/** Das sichtbare Panel so rollen, dass `selektor` oben steht (nur das Panel, kein Vorfahr). */
async function rolleZu(cdp: Cdp, selektor: string | null): Promise<void> {
  erwarte(await cdp.evaluate<boolean>(`
    const p = ${PANEL};
    const s = ${JSON.stringify(selektor)};
    if (!s) { p.scrollTop = 0; return true; }
    const e = p.querySelector(s);
    if (!e) return false;
    p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 4;
    await new Promise((r) => setTimeout(r, 300));
    return true;
  `), `Rollziel ${selektor} fehlt`);
}

async function uebersicht(cdp: Cdp): Promise<void> {
  await frisch(cdp);
  await favoriten(cdp, FAVORITEN);
  await kategorien(cdp, ["activity"]);
  await tab(cdp, 0);
  await ruhe(cdp);
  await rolleZu(cdp, null);
}

async function favoritenBlick(cdp: Cdp, mindestens = 3): Promise<void> {
  await uebersicht(cdp);
  await rolleZu(cdp, ".ah-fav-section");
  await imBlatt(cdp, ".ah-fav-section .ah-tile", mindestens);
  await textDa(cdp, ".ah-fav-section .ah-tile-name", ["Steps", "Resting Heart Rate", "Sleep"]);
}

/** Notiz aus der Fixture anlegen und im aktiven Blatt öffnen. */
async function oeffneNotiz(cdp: Cdp, pfad: string, state: Record<string, unknown>): Promise<void> {
  await cdp.evaluate(`
    const f = app.vault.getAbstractFileByPath(${JSON.stringify(pfad)});
    let blatt = app.workspace.activeLeaf;
    await blatt.openFile(f, { state: ${JSON.stringify(state)} });
    app.workspace.setActiveLeaf(blatt, { focus: true });
    await new Promise((r) => setTimeout(r, 900));
    return true;
  `);
}

async function legeNotiz(cdp: Cdp, pfad: string, text: string): Promise<void> {
  await cdp.evaluate(`
    const alt = app.vault.getAbstractFileByPath(${JSON.stringify(pfad)});
    if (alt) await app.vault.delete(alt);
    await app.vault.create(${JSON.stringify(pfad)}, ${JSON.stringify(text)});
    return true;
  `);
}

async function loescheNotiz(cdp: Cdp, pfad: string): Promise<void> {
  await cdp.evaluate(`const f = app.vault.getAbstractFileByPath(${JSON.stringify(pfad)}); if (f) await app.vault.delete(f); return true;`);
}

/** Der Cache der Fixture, frisch erzeugt; `bis` verlängert ihn bis zu diesem Tag. */
function erzeugeCache(bis?: string): Buffer {
  const dir = mkdtempSync(join(tmpdir(), "hv-listing-"));
  try {
    execFileSync("node", [join(cwd(), FIXTURE, "make-health-cache.mjs"), dir, ...(bis ? [bis] : [])]);
    return readFileSync(join(dir, ".obsidian", "plugins", PLUGIN_ID, "health-cache.json"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const pluginDatei = (name: string): string => join(stagingVaultDir(REPO_NAME), ".obsidian", "plugins", PLUGIN_ID, name);

/** `health_*`-Felder durch den echten Befehl in die Notiz des Tages schreiben lassen. */
async function tagesnotiz(cdp: Cdp): Promise<string> {
  const tag = await cdp.evaluate<string>(`const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");`);
  const pfad = `${tag}.md`;
  const vorher = readFileSync(pluginDatei("health-cache.json"));
  await legeNotiz(cdp, pfad, readFileSync(join(cwd(), LISTING, "Daily note.md"), "utf-8"));
  writeFileSync(pluginDatei("health-cache.json"), erzeugeCache(tag));
  try {
    await cdp.evaluate(`app.commands.executeCommandById(${JSON.stringify(`${PLUGIN_ID}:write-daily-values`)}); return true;`);
    const da = await pollUntil<boolean>(cdp, `const t = await app.vault.adapter.read(${JSON.stringify(pfad)}); return ["health_steps:", "health_sleep_h:", "health_resting_hr:"].every((k) => t.includes(k));`, 10_000, 250);
    erwarte(da, `${pfad}: der Befehl hat die health_-Felder nicht geschrieben`);
  } finally {
    writeFileSync(pluginDatei("health-cache.json"), vorher);
  }
  return pfad;
}

// --- Motive ------------------------------------------------------------------

interface Vorlage { name: string; hauptstelle: string; blatt: readonly [number, number]; stelle(cdp: Cdp): Promise<void> }

const VORLAGEN: Vorlage[] = [
  {
    name: "bedienung", hauptstelle: ".ah-stages .ah-axis-label", blatt: [290, 700],
    async stelle(cdp) {
      await frisch(cdp);
      await metrik(cdp, METRIK_SCHLAF);
      await zeitraum(cdp, ZEITRAUM.einMonat);
      await rolleZu(cdp, null);
      erwarte(await pollUntil<boolean>(cdp, `return document.querySelectorAll(".ah-stages .ah-chart-stack").length > 20;`, 10_000, 250), "Schlafphasen fehlen");
      erwarte(!(await cdp.evaluate<boolean>(`return !!${PANEL}.querySelector(".ah-stage-note");`)), "Hinweiszeile „no sleep stages“ steht im 1M-Bild");
      await textDa(cdp, ".ah-stages .ah-legend", ["Deep", "Core", "REM"]);
      await imBlatt(cdp, ".ah-detail-head");
      await imBlatt(cdp, ".ah-range-btn", 4);
      await achsenLesbar(cdp, ".ah-stages");
      await imBlatt(cdp, ".ah-stages .ah-legend-item", 3);
      await keinUeberlauf(cdp);
    },
  },
  {
    name: "ergebnis", hauptstelle: ".ah-tile-value", blatt: [420, 600],
    async stelle(cdp) {
      await uebersicht(cdp);
      await imBlatt(cdp, ".ah-ring", 3);
      await imBlatt(cdp, ".ah-fav-section .ah-tile", 3);
      await keinUeberlauf(cdp);
    },
  },
  {
    name: "nachher", hauptstelle: ".ah-tile-value", blatt: [370, 400],
    async stelle(cdp) {
      await favoritenBlick(cdp);
      await keinUeberlauf(cdp);
    },
  },
  {
    name: "ringe", hauptstelle: ".ah-ring-value", blatt: [200, 420],
    async stelle(cdp) {
      await uebersicht(cdp);
      await imBlatt(cdp, ".ah-ring", 1);
      await textDa(cdp, ".ah-ring-goal", ["of "]);
    },
  },
  {
    name: "workouts", hauptstelle: ".ah-workout-total", blatt: [190, 420],
    async stelle(cdp) {
      await frisch(cdp);
      await tab(cdp, 2);
      await ruhe(cdp);
      await rolleZu(cdp, null);
      await textDa(cdp, ".ah-workout-total", ["workouts"]);
      await achsenLesbar(cdp, ".ah-detail-chart");
      await imBlatt(cdp, ".ah-chart-bar", 6);
    },
  },
  {
    name: "tabelle", hauptstelle: ".ah-table td", blatt: [190, 520],
    async stelle(cdp) {
      await frisch(cdp);
      await metrik(cdp, METRIK_SCHLAF);
      await zeitraum(cdp, ZEITRAUM.einMonat);
      await cdp.evaluate(`
        const p = ${PANEL};
        if (!(p.querySelector(".ah-table-wrap")?.getBoundingClientRect().height > 0)) { p.querySelector(".okit-collapsible-header")?.click(); await new Promise((r) => setTimeout(r, 600)); }
        return true;
      `);
      await rolleZu(cdp, ".okit-collapsible-header");
      await imBlatt(cdp, ".ah-table td:first-child", 5);
    },
  },
  {
    name: "notiz-block", hauptstelle: ".markdown-preview-view .ah-block .ah-stat-value", blatt: [220, 380],
    async stelle(cdp) {
      await frisch(cdp);
      await legeNotiz(cdp, NOTIZ, readFileSync(join(cwd(), LISTING, NOTIZ), "utf-8"));
      await oeffneNotiz(cdp, NOTIZ, { mode: "preview" });
      erwarte(await pollUntil<boolean>(cdp, `return ${INHALT}.querySelectorAll(".markdown-preview-view .ah-block .ah-stat-value").length === 4;`, 10_000, 250), "Codeblock zeigt keine vier Kennzahlen");
      erwarte(!(await cdp.evaluate<boolean>(`return !!${INHALT}.querySelector(".markdown-preview-view .ah-block-msg");`)), "Codeblock zeigt eine Meldung statt der Werte");
      await imBlatt(cdp, ".markdown-preview-view .ah-block .ah-stat-value", 1);
    },
  },
  {
    name: "tagesnotiz", hauptstelle: ".cm-line", blatt: [330, 240],
    async stelle(cdp) {
      await frisch(cdp);
      const pfad = await tagesnotiz(cdp);
      await oeffneNotiz(cdp, pfad, { mode: "source", source: true });
      await textDa(cdp, ".cm-line", ["health_steps", "health_sleep_h", "health_resting_hr"]);
      await imBlatt(cdp, ".cm-line", 5);
    },
  },
  {
    name: "vorher", hauptstelle: ".ah-import p", blatt: [310, 260],
    async stelle(cdp) {
      await frisch(cdp);
      erwarte(await cacheBeiseite(cdp, true), "Cache ließ sich nicht beiseitelegen");
      erwarte(await pollUntil<boolean>(cdp, `return Boolean(document.querySelector(".ah-import-host"));`, 10_000, 250), "Import-Bildschirm fehlt");
      await closeExtraLeaves(cdp);
      await textDa(cdp, ".ah-import", ["No data yet", "Choose export"]);
      await imBlatt(cdp, ".ah-import h3");
      await imBlatt(cdp, ".ah-import button");
    },
  },
];

const zeigerWeg = (cdp: Cdp): Promise<unknown> => cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1, buttons: 0 });

const MOTIVE: Motiv<Cdp>[] = VORLAGEN.map((v) => ({
  name: v.name, mobil: false, hauptstelle: v.hauptstelle,
  async run(cdp) {
    await zeigerWeg(cdp);
    await frisch(cdp);
    // Erst das Maß, dann der Zustand: Rollstand und Prüfungen gelten für das Blatt, das aufgenommen wird.
    await bereichSetzen(cdp, ...v.blatt);
    await v.stelle(cdp);
    await zeigerWeg(cdp);
    await sleep(500);
    // Nach dem Zustand noch einmal: eine Notiz oder der Import-Bildschirm ist ein anderes Blatt.
    return bereichSetzen(cdp, ...v.blatt);
  },
}));

// --- Sequenz -----------------------------------------------------------------

/** Übersicht → Kachel „Steps“ → Zeitraum 1Y. Geschrieben wird erst, wenn beide Ansichten geprüft sind. */
async function sequenz(cdp: Cdp, herkunft: Herkunft): Promise<string> {
  await frisch(cdp);
  const box: Rect = await bereichSetzen(cdp, SEQUENZ.breite, SEQUENZ.hoehe);
  await favoritenBlick(cdp, 3);
  await zeigerWeg(cdp);
  await sleep(400);
  const klicks: { key: string; x: number; y: number }[] = [];
  const stellen: { key: string; stelle: number[] }[] = [];
  /** Echter Klick auf die Mitte von `finde`, ohne zu rollen; danach warten, bis `fertig` gilt. */
  const klick = (key: string, finde: string, fertig: string) => async (): Promise<void> => {
    const r = await cdp.evaluate<{ x: number; y: number; w: number; h: number } | null>(`const e = ${finde}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };`);
    if (!r) throw new Error(`${key}: Klickziel fehlt`);
    const p = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    erwarte(p.x > box.x && p.x < box.x + box.width && p.y > box.y && p.y < box.y + box.height, `${key}: Klickziel liegt außerhalb des Blatts`);
    klicks.push({ key, x: Number(((p.x - box.x) / box.width).toFixed(4)), y: Number(((p.y - box.y) / box.height).toFixed(4)) });
    stellen.push({ key, stelle: [r.x - box.x, r.y - box.y, r.w, r.h].map((n) => Math.round(n * DICHTE)) });
    const m = { x: p.x, y: p.y, button: "left", clickCount: 1 };
    await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mouseMoved", button: "none" });
    await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mousePressed" });
    await cdp.send("Input.dispatchMouseEvent", { ...m, type: "mouseReleased" });
    erwarte(await pollUntil<boolean>(cdp, `return Boolean(${fertig});`, 5_000, 100), `${key}: Klick ohne Wirkung`);
    await sleep(400);
  };
  const kachel = `[...${INHALT}.querySelectorAll(".ah-fav-section .ah-tile")].find((e) => e.querySelector(".ah-tile-name")?.textContent === "Steps")`;
  const jahr = `${PANEL}?.querySelectorAll(".ah-range-bar .ah-range-btn")[2]`;
  /** Im niedrigen Blatt fehlen der Achse unter dem Diagramm ein paar Pixel; um genau diese rollen, der Titel muss dabei lesbar bleiben. */
  const achseInsBlatt = async (): Promise<void> => {
    const lage = await cdp.evaluate<{ gerollt: number; titel: number }>(`
      const p = ${PANEL};
      const unten = Math.max(...[...p.querySelectorAll(".ah-detail-chart .ah-axis-x .ah-axis-label")].map((e) => e.getBoundingClientRect().bottom));
      p.scrollTop += Math.max(0, Math.ceil(unten - p.getBoundingClientRect().bottom));
      await new Promise((r) => setTimeout(r, 100));
      const bereich = document.createRange();
      bereich.selectNodeContents(p.querySelector(".ah-detail-head").firstElementChild);
      const kopf = bereich.getBoundingClientRect();
      return { gerollt: p.scrollTop, titel: Math.round(p.getBoundingClientRect().top - kopf.top) };
    `);
    console.log(`      · Achse: ${lage.gerollt} px gerollt, Titelschrift ${lage.titel} px über dem Blattrand`);
    erwarte(lage.titel <= 4, `Titelzeile wird beschnitten (${lage.titel} px)`);
  };
  const schritte: Schritt[] = [
    {
      key: "Kachel", kind: "key", target: "Steps", halt: 0.6,
      aktion: async () => {
        await klick("Kachel", kachel, `${PANEL}?.querySelector(".ah-detail-chart .ah-chart")`)();
        await achseInsBlatt();
        await achsenLesbar(cdp, ".ah-detail-chart");
        await imBlatt(cdp, ".ah-range-btn", 4);
      },
    },
    {
      key: "1Y", kind: "key", target: "1Y", halt: 0.6,
      aktion: async () => {
        await klick("1Y", jahr, `${PANEL}?.querySelector(".ah-range-btn.is-active")?.textContent === "1Y" && ${PANEL}.querySelector(".ah-detail-range")?.textContent.includes("W")`)();
        await achseInsBlatt();
        await achsenLesbar(cdp, ".ah-detail-chart");
      },
    },
  ];
  const dpr = await cdp.evaluate<number>("return window.devicePixelRatio;");
  const herk: Record<string, unknown> = { ...herkunft, license: "AGPL-3.0-or-later", theme: "Standard dunkel (Obsidian)", zoom: 1, inhalt: "synthetischer Cache (make-health-cache.mjs)", klicks, stellen };
  const ergebnis = await aufnehmen(cdp, SEQUENZ.name, schritte, { outDir: join(OUT_DIR, SEQUENZ.name), modus: "schritt", clip: box, scale: DICHTE / dpr, anschlag: 0.1, vorhalt: 0.8, herkunft: herk });
  const schrift = await sequenzSchrift(cdp, ".ah-detail-chart .ah-axis-label", ergebnis.pixel_je_css);
  erwarte(Math.abs(schrift.dichte - DICHTE) < 0.05, `Sequenz: Dichte ${schrift.dichte} statt ${DICHTE}`);
  return ergebnisSchreiben(join(OUT_DIR, SEQUENZ.name), { ...ergebnis, ...schrift });
}

// --- Lauf --------------------------------------------------------------------

async function main(): Promise<void> {
  const namen = [...MOTIVE.map((m) => m.name), SEQUENZ.name];
  if (argv.includes("--list")) { console.log(namen.join("\n")); return; }
  const port = Number(flag("--port"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("--port <1024-65535> ist Pflicht (Port der eigenen Zweitinstanz), es gibt keinen Standardport.");
  const nur = flag("--only")?.split(",");
  const unbekannt = (nur ?? []).filter((n) => !namen.includes(n));
  if (unbekannt.length > 0) throw new Error(`Unbekanntes Motiv ${unbekannt.join(", ")}; bekannt: ${namen.join(", ")}`);
  const dran = namen.filter((n) => !nur || nur.includes(n));
  // Ein liegengebliebenes Bild eines früheren Laufs sähe nach Erfolg aus.
  for (const n of dran) for (const f of [`${n}.png`, `${n}.json`, ...(n === SEQUENZ.name ? [n] : [])]) rmSync(join(cwd(), OUT_DIR, f), { recursive: true, force: true });

  const vault = stagingVaultDir(REPO_NAME);
  const build = buildHerkunft(pluginDatei("main.js"), join(cwd(), "main.js"));
  erwarte(build.art === "deployt", `Der Vault trägt nicht den gebauten Stand (${build.art}): npm run build && npm run shots -- --setup`);
  erwarte(readFileSync(pluginDatei("health-cache.json")).equals(erzeugeCache()), "health-cache.json im Vault ist nicht der synthetische Cache der Fixture: npm run shots -- --setup");

  const cdp = await attachTo("workspace", port, REPO_NAME);
  if (!cdp) throw new Error(`Kein Obsidian-Fenster mit dem Vault "${REPO_NAME}" auf Port ${port}.`);
  let fehler = 0;
  try {
    await requireVisible(cdp);
    console.log(`Instanz: ${(await bereiteInstanzVor(cdp, { pluginIds: [PLUGIN_ID], nurVault: REPO_NAME, sprache: "en" })).hinweis}`);
    erwarte(await cdp.evaluate<string>("return app.vault.adapter.basePath;") === vault, `Die Instanz auf Port ${port} hat nicht den Staging-Vault geöffnet`);
    const herkunft = await herkunftAus(cdp, cwd(), PLUGIN_ID);

    // Stand des Vaults merken: am Ende steht er wieder so da.
    const daten = existsSync(pluginDatei("data.json")) ? readFileSync(pluginDatei("data.json")) : null;
    const cache = readFileSync(pluginDatei("health-cache.json"));
    const konfig = await cdp.evaluate<unknown[]>(`return ${JSON.stringify(KONFIG)}.map((k) => app.vault.getConfig(k) ?? null);`);
    try {
      await cdp.evaluate(`for (const [k, v] of [["showRibbon", false], ["readableLineLength", false], ["showInlineTitle", false]]) app.vault.setConfig(k, v); return true;`);
      await dunkelBereit(cdp, { zoom: 1 });
      for (const name of dran) {
        try {
          if (name === SEQUENZ.name) console.log(`  ✓ ${await sequenz(cdp, herkunft)}`);
          else console.log(`  ✓ ${await nimmMotiv(cdp, MOTIVE.find((m) => m.name === name) as Motiv<Cdp>, { outDir: OUT_DIR, dichte: DICHTE, herkunft })}`);
        } catch (e) {
          fehler++;
          console.log(`  ✗ ${name}: ${(e as Error).message}`);
          await diagnose(cdp, name).catch((d: Error) => console.log(`      · Diagnose scheitert: ${d.message}`));
        } finally {
          if (name === "vorher") erwarte(await cacheBeiseite(cdp, false), "Cache nicht zurückgelegt: npm run shots -- --setup");
        }
      }
    } finally {
      const tag = await cdp.evaluate<string>(`const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");`);
      await cdp.evaluate(`app.workspace.detachLeavesOfType(${JSON.stringify(VIEW_TYPE)}); app.workspace.detachLeavesOfType("markdown"); return true;`);
      await loescheNotiz(cdp, NOTIZ);
      await loescheNotiz(cdp, `${tag}.md`);
      writeFileSync(pluginDatei("health-cache.json"), cache);
      if (daten) writeFileSync(pluginDatei("data.json"), daten);
      else rmSync(pluginDatei("data.json"), { force: true });
      await cdp.evaluate(`
        const werte = ${JSON.stringify(konfig)};
        ${JSON.stringify(KONFIG)}.forEach((k, i) => app.vault.setConfig(k, werte[i] ?? undefined));
        app.updateTheme();
        await app.plugins.disablePlugin(${JSON.stringify(PLUGIN_ID)});
        await app.plugins.enablePlugin(${JSON.stringify(PLUGIN_ID)});
        return true;
      `);
    }
  } finally {
    cdp.close();
  }
  if (fehler > 0) throw new Error(`${fehler} Motiv(e) offen`);
  console.log("\nJetzt die Bilder ANSEHEN.");
}

main().then(() => exit(0), (e: Error) => { console.error(e.message); exit(1); });
