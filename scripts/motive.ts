/**
 * Zustände des Dashboards, die sich beide Aufnahme-Treiber teilen: `shots.ts` (README-Bilder) und `listing.ts`
 * (Store-Bilder und Clip). Hier steht, wie ein Zustand entsteht; was im Bild zu sehen ist, entscheidet der Treiber.
 */
import { type Cdp, closeExtraLeaves, pollUntil } from "../../../tools/obsidian-cdp/cdp.js";

export const PLUGIN_ID = "health-vitals";
export const REPO_NAME = "health-vitals";
export const VIEW_TYPE = "apple-health-dashboard";

/** `METRIC_SLEEP_ASLEEP` aus src/vendor/kit-app/health-vitals/core/sleep-session.ts. */
export const METRIK_SCHLAF = "SleepAsleep";
export const METRIK_RUHEPULS = "HKQuantityTypeIdentifierRestingHeartRate";

/** Index in `RANGES` aus src/vendor/kit-app/health-vitals/obsidian/tabs/detail.ts: 0=1M, 1=3M, 2=1Y, 3=All. */
export const ZEITRAUM = { einMonat: 0, dreiMonate: 1, einJahr: 2, alles: 3 } as const;

/** Das gerade sichtbare Panel. `:not(.is-hidden)` statt Index — die Reihenfolge der Tabs
 *  ist eine Annahme, die Sichtbarkeit ist die Sache selbst. */
export const PANEL = `document.querySelector(".ah-dashboard .okit-hub-panel:not(.is-hidden)")`;

/** Dashboard öffnen und auf gerenderte Tabs warten. */
export async function dashboard(cdp: Cdp): Promise<boolean> {
  await cdp.evaluate(`
    await app.commands.executeCommandById(${JSON.stringify(`${PLUGIN_ID}:open-dashboard`)});
    await new Promise((r) => setTimeout(r, 800));
    return true;
  `);
  // Erst öffnen, dann aufräumen: so ist das aktive Blatt garantiert das Dashboard, und
  // das Abräumen muss nicht raten, welches bleiben darf.
  await closeExtraLeaves(cdp);
  const da = await pollUntil<boolean>(
    cdp,
    `return Boolean(document.querySelector(".ah-dashboard .okit-hub-tabs"));`,
    15_000,
    300,
  );
  if (!da) {
    // Diagnose statt „Zustand kam nicht zustande": Die drei häufigsten Ursachen sind von
    // außen ununterscheidbar — Plugin aus (Vertrauen nicht bestätigt), Cache fehlt
    // (Import-Screen statt Tabs), falscher Vault.
    const lage = await cdp.evaluate<string>(`
      return JSON.stringify({
        vault: app.vault.getName(),
        pluginAn: !!app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}],
        views: app.workspace.getLeavesOfType(${JSON.stringify(VIEW_TYPE)}).length,
        importScreen: !!document.querySelector(".ah-import-host"),
      });
    `);
    console.log(`      · Dashboard nicht bereit: ${lage}`);
    return false;
  }
  return true;
}

/** Auf einen Tab schalten. `index` folgt `TABS` aus src/vendor/kit-app/health-vitals/obsidian/dashboard-view.ts:
 *  0=Overview, 1=Detail, 2=Workouts. */
export async function tab(cdp: Cdp, index: number): Promise<void> {
  await cdp.evaluate(`
    document.querySelectorAll(".ah-dashboard .okit-hub-tabs .okit-hub-tab")[${index}]?.click();
    await new Promise((r) => setTimeout(r, 500));
    return true;
  `);
}

/** Detail-Ansicht auf eine Metrik stellen. Über die View-API, weil die Kachel dafür in
 *  einer womöglich zugeklappten Kategorie steckt — der Zustand wird hergestellt, gemessen
 *  wird danach am DOM. */
export async function metrik(cdp: Cdp, id: string): Promise<void> {
  await cdp.evaluate(`
    const leaf = app.workspace.getLeavesOfType(${JSON.stringify(VIEW_TYPE)})[0];
    leaf?.view?.openDetail(${JSON.stringify(id)});
    await new Promise((r) => setTimeout(r, 700));
    return true;
  `);
}

/** Zeitraum über die Schaltfläche wählen — der echte Weg des Nutzers. Die **erste**
 *  `.ah-range-bar` im Panel ist die Zeitraum-Leiste; eine zweite gleicher Klasse steht in
 *  der Export-Zeile (MD/CSV). */
export async function zeitraum(cdp: Cdp, index: number): Promise<void> {
  await cdp.evaluate(`
    const bar = ${PANEL}?.querySelector(".ah-range-bar");
    bar?.querySelectorAll(".ah-range-btn")[${index}]?.click();
    await new Promise((r) => setTimeout(r, 800));
    return true;
  `);
}

/** Favoriten setzen — für den Hero. Über den Host statt über Sternklicks: die Kacheln
 *  liegen in zugeklappten Kategorien, und ein Klick auf einen nicht gerenderten Stern
 *  wäre ein stiller Fehlgriff. */
export async function favoriten(cdp: Cdp, ids: string[]): Promise<void> {
  await cdp.evaluate(`
    const plugin = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    const soll = ${JSON.stringify(ids)};
    for (const id of soll) {
      if (!plugin.getFavorites().includes(id)) await plugin.toggleFavorite(id);
    }
    for (const id of [...plugin.getFavorites()]) {
      if (!soll.includes(id)) await plugin.toggleFavorite(id);
    }
    const leaf = app.workspace.getLeavesOfType(${JSON.stringify(VIEW_TYPE)})[0];
    leaf?.view?.refreshOverview?.();
    await new Promise((r) => setTimeout(r, 500));
    return true;
  `);
}

/**
 * Kategorien im Übersicht-Tab auf einen definierten Aufklappzustand bringen.
 *
 * Der Zustand ist **persistent** (`data.json`, Schlüssel `overview-cat:<key>`) und
 * überlebt damit jeden früheren Lauf. Ohne dieses Herstellen zeigte der Hero, was beim
 * letzten Mal offen stehen geblieben ist — ein Bild, das den Zustand des Aufnehmenden
 * dokumentiert statt den Auslieferungszustand.
 */
export async function kategorien(cdp: Cdp, offen: string[]): Promise<void> {
  await cdp.evaluate(`
    const plugin = app.plugins.plugins[${JSON.stringify(PLUGIN_ID)}];
    const offen = ${JSON.stringify(offen)};
    for (const key of ["activity", "heart", "body", "sleep", "nutrition", "other"]) {
      plugin.setCollapsed("overview-cat:" + key, !offen.includes(key));
    }
    const leaf = app.workspace.getLeavesOfType(${JSON.stringify(VIEW_TYPE)})[0];
    leaf?.view?.refreshOverview?.();
    await new Promise((r) => setTimeout(r, 500));
    return true;
  `);
}

/** Warten, bis das Layout steht — zwei gleiche Messungen hintereinander.
 *  Eine feste Wartezeit ist entweder zu kurz (Bild vom halben Zustand) oder Verschwendung;
 *  gemessene Ruhe ist beides nicht. */
export async function ruhe(cdp: Cdp): Promise<void> {
  let letzte = -1;
  for (let i = 0; i < 20; i++) {
    const jetzt = await cdp.evaluate<number>(`
      const panel = ${PANEL};
      return panel ? Math.round(panel.getBoundingClientRect().height + panel.scrollHeight) : 0;
    `);
    if (jetzt > 0 && jetzt === letzte) return;
    letzte = jetzt;
    await new Promise((r) => setTimeout(r, 200));
  }
}

/**
 * Den Cache beiseitelegen oder zurückholen und das Plugin neu laden.
 *
 * Verschieben statt löschen: Der Cache ist im Aufnahme-Vault zwar synthetisch und in
 * Sekunden neu erzeugt — aber ein Treiber, der Dateien löscht, ist einen Tippfehler von
 * einem echten Vault entfernt. Rückgabe sagt, ob der Zustand hergestellt wurde.
 */
export async function cacheBeiseite(cdp: Cdp, beiseite: boolean): Promise<boolean> {
  return Boolean(await cdp.evaluate<boolean>(`
    const id = ${JSON.stringify(PLUGIN_ID)};
    const dir = app.plugins.plugins[id]?.manifest?.dir
      ?? app.plugins.manifests[id]?.dir;
    if (!dir) return false;
    const cache = dir + "/health-cache.json";
    const ablage = dir + "/health-cache.shots-backup.json";
    const von = ${JSON.stringify(beiseite)} ? cache : ablage;
    const nach = ${JSON.stringify(beiseite)} ? ablage : cache;
    if (await app.vault.adapter.exists(von)) {
      if (await app.vault.adapter.exists(nach)) await app.vault.adapter.remove(nach);
      await app.vault.adapter.rename(von, nach);
    } else if (!(await app.vault.adapter.exists(nach))) {
      return false;
    }
    app.workspace.detachLeavesOfType(${JSON.stringify(VIEW_TYPE)});
    await app.plugins.disablePlugin(id);
    await new Promise((r) => setTimeout(r, 400));
    await app.plugins.enablePlugin(id);
    await new Promise((r) => setTimeout(r, 900));
    await app.commands.executeCommandById(id + ":open-dashboard");
    await new Promise((r) => setTimeout(r, 900));
    return true;
  `));
}
