import { renderDetail } from "../../src/obsidian/tabs/detail";
import type { HealthCache } from "../../src/core/types";
import type { RangeKey } from "../../src/core/rollup";

function fakeEl(): any {
  const el: any = { children: [] as any[], cls: "", text: "", _click: null as any,
    createDiv(o?: any) {
      const c = fakeEl(); c.cls = (o && o.cls) || ""; c.text = (o && o.text) || "";
      el.children.push(c); return c;
    },
    createEl(tag: string, o?: any) {
      const c = fakeEl(); c.tag = tag; c.cls = (o && o.cls) || ""; c.text = (o && o.text) || "";
      c.attrs = (o && o.attr) || {}; el.children.push(c); return c;
    },
    createSpan(o?: any) {
      const c = fakeEl(); c.cls = (o && o.cls) || ""; c.text = (o && o.text) || "";
      el.children.push(c); return c;
    },
    createSvg(tag: string, o?: any) {
      const c = fakeEl(); c.tag = tag; c.cls = (o && o.cls) || ""; c.text = (o && o.text) || "";
      c.attrs = (o && o.attr) || {}; el.children.push(c); return c;
    },
    addEventListener(ev: string, cb: any) { el._click = cb; (el.listeners ??= {})[ev] = cb; }, setAttribute(k: string, v: string) { (el.attrs ??= {})[k] = v; }, toggleClass() {},
    // setText fehlte hier — der Kopier-Knopf ruft es aus einem `.then()` auf, also erst
    // nach dem Ende des Tests, der geklickt hat. Der TypeError landete damit als
    // unbehandelte Promise-Ablehnung ausserhalb jeder Testgrenze: lokal blieb der Lauf
    // gruen, im CI schlug er zu. Ein Mock, dem eine benutzte Methode fehlt, ist deshalb
    // kein kleiner Mangel — er verlagert echte Fehler in ein Zeitfenster, in dem sie
    // niemandem mehr zugeordnet werden.
    setText(v: string) { el.text = v; el.textContent = v; },
    classes: new Set<string>(),
    addClass(c: string) { el.classes.add(c); },
    removeClass(c: string) { el.classes.delete(c); },
    setCssProps(_props: Record<string, string>) {},
  };
  return el;
}
function findText(el: any, needle: string): boolean {
  if (typeof el.text === "string" && el.text.includes(needle)) return true;
  return el.children.some((c: any) => findText(c, needle));
}
function findByText(el: any, needle: string): any {
  if (el.text === needle) return el;
  for (const c of el.children) { const hit = findByText(c, needle); if (hit) return hit; }
  return null;
}
function findByTag(el: any, tag: string): any {
  if (el.tag === tag) return el;
  for (const c of el.children) { const hit = findByTag(c, tag); if (hit) return hit; }
  return null;
}
function fakeView(): any {
  const store: Record<string, boolean> = {};
  return {
    app: {},
    host: {
      getExportFolder: () => "",
      setExportFolder: () => {},
      getExportFormat: () => "md",
      setExportFormat: () => {},
      getCollapsed: (k: string) => store[k],
      setCollapsed: (k: string, c: boolean) => { store[k] = c; },
    },
  };
}
const cache: HealthCache = {
  version: 5, sourceFile: "", importedAt: "", recordCount: 2, skippedCount: 0,
  // dateRange reicht bis Februar, damit der zweite Datenpunkt (für den CSV-vs-Markdown-Test
  // unten gebraucht) bei range "all" nicht durch resolveRange herausgefiltert wird.
  dateRange: { from: "2026-01-01", to: "2026-02-05" },
  metrics: { HKQuantityTypeIdentifierStepCount: { unit: "count", policy: "sum", daily: {
    "2026-01-10": { sum: 500, count: 1 },
    // Wert > 1000 in einem eigenen Monat: formatValue rendert ihn deutsch als "1.500"
    // (Tausenderpunkt), rawCell als "1500" — nur damit divergieren rows/rowsRaw sichtbar
    // und ein versehentliches toCsv(headers, rows) statt rowsRaw fiele im Test auf.
    "2026-02-05": { sum: 1500, count: 1 },
  } } },
  workouts: [],
};

describe("renderDetail", () => {
  it("ohne gewählte Metrik → Hinweis, kein Absturz", () => {
    const el = fakeEl();
    renderDetail(el, cache, { metricId: null, range: "3M" }, () => {}, fakeView());
    expect(findText(el, "Metrik")).toBe(true);
  });

  it("mit Metrik → Titel + Range-Buttons + Summe-Stat", () => {
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, fakeView());
    expect(findText(el, "Schritte")).toBe(true);
    expect(findText(el, "Summe")).toBe(true);
    expect(findText(el, "1M")).toBe(true);
  });

  it("Klick auf 1M-Button meldet range=1M an onState", () => {
    const el = fakeEl();
    let got: RangeKey | null = null;
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, (s) => { got = s.range; }, fakeView());
    const btn = findByText(el, "1M");
    expect(btn).not.toBeNull();
    btn._click();
    expect(got).toBe("1M");
  });
});

describe("renderDetail — Werte-Tabelle", () => {
  it("mit Daten: Sektion mit Titel und Zeilenzahl", () => {
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, fakeView());
    expect(findText(el, "Werte")).toBe(true);
  });

  it("Tabelle trägt Kopfzeile und eine Zeile je Punkt", () => {
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, fakeView());
    // range "all" rollt auf Monatsgranularität hoch (resolveRange), daher "Monat" statt "Datum" im Kopf.
    expect(findText(el, "Monat")).toBe(true);
    expect(findText(el, "2026-01")).toBe(true); // Monatsschlüssel bei range "all"
  });

  it("ohne Daten im Zeitraum: keine Sektion", () => {
    const leer: HealthCache = { ...cache, dateRange: { from: "2020-01-01", to: "2020-01-02" } };
    const el = fakeEl();
    renderDetail(el, leer, { metricId: "HKQuantityTypeIdentifierStepCount", range: "1M" }, () => {}, fakeView());
    expect(findText(el, "Werte")).toBe(false);
  });
});

describe("renderDetail — Export-Zeile", () => {
  it("Buttons, Format-Umschalter und Ordner-Feld sind da", () => {
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, fakeView());
    expect(findText(el, "Kopieren")).toBe(true);
    expect(findText(el, "Speichern")).toBe(true);
    expect(findText(el, "MD")).toBe(true);
    expect(findText(el, "CSV")).toBe(true);
    expect(findText(el, "Ordner")).toBe(true);
  });

  it("Klick auf CSV meldet das Format an den Host", () => {
    const view = fakeView();
    const seen: string[] = [];
    view.host.setExportFormat = (f: string) => seen.push(f);
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, view);
    findByText(el, "CSV")._click();
    expect(seen).toEqual(["csv"]);
  });

  it("Kopieren schreibt die Markdown-Tabelle in die Zwischenablage", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, fakeView());
    findByText(el, "Kopieren")._click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    // range "all" rollt auf Monatsgranularität hoch (resolveRange, s. Task 13), daher
    // "Monat" statt "Datum" im Kopf — siehe "Tabelle trägt Kopfzeile..." oben im selben Setup.
    expect(writeText.mock.calls[0][0]).toContain("| Monat |");
    vi.unstubAllGlobals();
  });

  it("der Kopier-Knopf quittiert am Knopf selbst und stellt sich zurueck", async () => {
    // Wartet den GANZEN Zyklus ab, nicht nur bis zur Quittung. Das ist der Punkt: Der
    // onCopied-Callback laeuft eine Microtask nach writeText, und der Rueckstell-Timer noch
    // einmal 800 ms spaeter — beides ausserhalb des Tests, der nur geklickt hat. Genau dort
    // sassen die zwei Fehler, die 0.4.0 und 0.4.1 das Gate gekostet haben (fehlendes setText
    // im Mock, fehlendes `window` in Node): Sie traten NACH der letzten Zusicherung im
    // selben Callback auf und kamen daher als unbehandelte Ablehnung ohne Testbezug hoch.
    // Wer nur bis zur ersten sichtbaren Wirkung wartet, prueft die Haelfte des Pfades.
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, fakeView());
    const btn = findByText(el, "Kopieren");
    btn._click();
    await vi.waitFor(() => expect(btn.text).toBe("Kopiert"));
    expect(btn.classes.has("is-copied")).toBe(true);
    // Echte Zeit statt Fake-Timer: vi.waitFor oben braucht laufende Timer, und der Pfad
    // fuehrt ueber window.setTimeout aus tests/setup.ts. Eine Sekunde ist der Preis dafuer,
    // dass die Rueckstellung ueberhaupt je geprueft wird.
    await vi.waitFor(() => expect(btn.text).toBe("Kopieren"), { timeout: 2000 });
    expect(btn.classes.has("is-copied")).toBe(false);
    vi.unstubAllGlobals();
  });

  it("bei CSV-Format kopiert derselbe Button eine CSV mit ROHEN Zahlen", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const view = fakeView();
    view.host.getExportFormat = () => "csv";
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, view);
    findByText(el, "Kopieren")._click();
    await vi.waitFor(() => expect(writeText).toHaveBeenCalled());
    const out = writeText.mock.calls[0][0];
    expect(out).not.toContain("|");
    // Der eigentliche Punkt: CSV muss aus rowsRaw stammen. Auf Deutsch formatiert
    // formatValue 1500 zu "1.500" — der Punkt als Tausendertrenner. Nur ein Wert
    // ÜBER 1000 im Fixture macht eine Vertauschung von rows/rowsRaw überhaupt
    // sichtbar; bei kleinen Zahlen sind beide Zeilensätze identisch und der Test
    // wäre auch mit vertauschten Argumenten grün.
    expect(out).toContain("1500");
    expect(out).not.toContain("1.500");
    vi.unstubAllGlobals();
  });
});

describe("renderDetail — Speichern (Export ins Vault, I-4)", () => {
  // Der Kopieren-Pfad hat zwei End-to-End-Tests (oben); der Speichern-Pfad
  // (detail.ts save(), Z. 124-137) hatte keinen — vertauschte Argumente an
  // writeExport() oder ein falsch abgeleitetes from/to wären grün durchgelaufen.
  function makeVaultView(folder: string, format: "md" | "csv"): {
    view: any; write: ReturnType<typeof vi.fn>; exists: ReturnType<typeof vi.fn>; mkdir: ReturnType<typeof vi.fn>;
  } {
    const write = vi.fn().mockResolvedValue(undefined);
    const exists = vi.fn().mockResolvedValue(false); // Ordner "existiert" schon, kein mkdir; Zielpfad ist frei
    const mkdir = vi.fn().mockResolvedValue(undefined);
    const view = fakeView();
    // `stat`, `list`, `createFolder`, `configDir`: für `ensureVaultFolder` (obsidian-kit 0.115.0), Ordner gelten danach als Ordner.
    const stat = vi.fn().mockResolvedValue({ type: "folder" });
    const list = vi.fn().mockResolvedValue({ files: [], folders: [] });
    view.app = { vault: { configDir: "cfg", createFolder: mkdir, adapter: { exists, mkdir, write, stat, list } } };
    view.host.getExportFolder = () => folder;
    view.host.getExportFormat = () => format;
    return { view, write, exists, mkdir };
  }

  it("CSV: schreibt in den gewählten Ordner, Dateiname aus Metrik+Zeitraum, Endung .csv, Inhalt aus rowsRaw", async () => {
    const { view, write } = makeVaultView("30_Health/Exporte", "csv");
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, view);
    findByText(el, "Speichern")._click();
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    const [path, content] = write.mock.calls[0];
    // Ordner + Metrikname + von–bis (Monatsschlüssel bei range "all", s. Tabellen-Test oben) + Endung.
    expect(path).toBe("30_Health/Exporte/Schritte 2026-01–2026-02.csv");
    expect(content).not.toContain("|");
    expect(content).toContain("1500");
    expect(content).not.toContain("1.500");
  });

  it("Markdown: gleicher Knopf, anderer Ordner, Endung .md, Inhalt aus rows (formatiert)", async () => {
    const { view, write } = makeVaultView("Notes", "md");
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, view);
    findByText(el, "Speichern")._click();
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    const [path, content] = write.mock.calls[0];
    expect(path).toBe("Notes/Schritte 2026-01–2026-02.md");
    expect(content).toContain("| Monat |");
    expect(content).toContain("1.500");
  });

  it("zwei schnelle Klicks schreiben nur eine Datei", async () => {
    // Die Kollisionssuche in writeExport ist TOCTOU-anfällig: Zwei parallele Läufe fragen
    // beide adapter.exists ab, bekommen denselben freien Pfad und der zweite überschreibt
    // den ersten. Das Versprechen "es wird nie überschrieben" gilt sonst gegen fremde
    // Dateien, aber nicht gegen den eigenen zweiten Klick.
    const { view, write } = makeVaultView("Notes", "md");
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, view);
    const btn = findByText(el, "Speichern");
    btn._click();
    btn._click();
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("nimmt den getippten Ordner, auch wenn er noch nicht persistiert wurde", async () => {
    // Persistiert wird erst bei "change"/"blur". Wer tippt und sofort auf Speichern klickt,
    // hat den Wert noch nicht im Speicher — gelten muss er trotzdem, sonst landet der Export
    // stillschweigend im vorherigen Ordner.
    const { view, write } = makeVaultView("Alt", "md");
    const el = fakeEl();
    renderDetail(el, cache, { metricId: "HKQuantityTypeIdentifierStepCount", range: "all" }, () => {}, view);
    const input = findByTag(el, "input");
    input.value = "Neu/Unterordner";
    findByText(el, "Speichern")._click();
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    expect(write.mock.calls[0][0]).toBe("Neu/Unterordner/Schritte 2026-01–2026-02.md");
  });
});

describe("renderDetail — Schlafphasen-Sektion", () => {
  const sleepCache: HealthCache = {
    version: 5, sourceFile: "", importedAt: "", recordCount: 2, skippedCount: 0,
    dateRange: { from: "2026-01-01", to: "2026-01-31" },
    metrics: {
      SleepAsleep: { unit: "min", policy: "duration", daily: { "2026-01-20": { minutes: 360, count: 1 } } },
      SleepInBed: { unit: "min", policy: "duration", daily: { "2026-01-20": { minutes: 420, count: 1 } } },
    },
    workouts: [],
    sleepStages: { "2026-01-20": { deep: 60, core: 240, rem: 60, unspecified: 0, awake: 30 } },
  };

  function render(metricId: string, range: RangeKey = "1M"): any {
    const el = fakeEl();
    renderDetail(el, sleepCache, { metricId, range }, () => {}, fakeView());
    return el;
  }

  it("zeigt die Sektion beim Schlaf", () => {
    expect(findText(render("SleepAsleep"), "Schlafphasen")).toBe(true);
  });

  it("zeigt sie NICHT bei der Liegezeit", () => {
    // Der Stapel misst Schlaf, der Balken darueber Liegezeit — zwei Hoehen, die
    // dasselbe zu messen scheinen und es nicht tun.
    expect(findText(render("SleepInBed"), "Schlafphasen")).toBe(false);
  });

  it("zeigt sie nicht bei einer beliebigen anderen Metrik", () => {
    expect(findText(render("HKQuantityTypeIdentifierStepCount"), "Schlafphasen")).toBe(false);
  });

  it("laesst die Sektion weg, wenn der Cache keine Phasen zu diesem Zeitraum hat", () => {
    const el = fakeEl();
    const without: HealthCache = { ...sleepCache, sleepStages: {} };
    renderDetail(el, without, { metricId: "SleepAsleep", range: "1M" }, () => {}, fakeView());

    expect(findText(el, "Schlafphasen")).toBe(false);
  });
});

const MASS = "HKQuantityTypeIdentifierBodyMass";
const STEPS = "HKQuantityTypeIdentifierStepCount";
const twoMetrics: HealthCache = {
  ...cache,
  metrics: {
    ...cache.metrics,
    [MASS]: { unit: "kg", policy: "measure", daily: {
      "2026-01-10": { min: 78, max: 79, avg: 78.5, count: 1 },
      "2026-02-05": { min: 76, max: 77, avg: 76.5, count: 1 },
    } },
  },
};
function all(el: any): any[] { return [el, ...el.children.flatMap(all)]; }

describe("renderDetail — Vergleich zweier Metriken", () => {
  it("zweite Metrik ist wählbar, „Keine“ steht vorn, die erste Metrik fehlt in der Liste", () => {
    const el = fakeEl();
    renderDetail(el, twoMetrics, { metricId: STEPS, range: "all" }, () => {}, fakeView());
    const select = findByTag(el, "select");
    expect(select).not.toBeNull();
    const options = select.children.map((o: any) => [o.attrs.value, o.text]);
    expect(options).toEqual([["", "Keine"], [MASS, "Gewicht"]]);
  });

  it("Wahl meldet compareId an onState, Zurück auf „Keine“ meldet null", () => {
    const el = fakeEl();
    let got: unknown = "unset";
    renderDetail(el, twoMetrics, { metricId: STEPS, range: "all" }, (s) => { got = s.compareId; }, fakeView());
    const select = findByTag(el, "select");
    select.value = MASS;
    select.listeners.change();
    expect(got).toBe(MASS);
    select.value = "";
    select.listeners.change();
    expect(got).toBeNull();
  });

  it("mit zweiter Metrik: gestrichelte Linie, Marken, rechte Achse und Legende mit beiden Namen", () => {
    const el = fakeEl();
    renderDetail(el, twoMetrics, { metricId: STEPS, range: "all", compareId: MASS }, () => {}, fakeView());
    const nodes = all(el);
    expect(nodes.filter((n) => n.cls === "ah-chart-line2").length).toBeGreaterThan(0);
    expect(nodes.filter((n) => n.cls === "ah-chart-marker").length).toBe(2);
    expect(nodes.some((n) => n.cls === "ah-axis-y2")).toBe(true);
    expect(findText(el, "Schritte (count)")).toBe(true);
    expect(findText(el, "Gewicht (kg)")).toBe(true);
    expect(findText(el, "rechte Achse")).toBe(true);
  });

  it("ohne zweite Metrik: keine zweite Linie, keine rechte Achse, keine Legende", () => {
    const el = fakeEl();
    renderDetail(el, twoMetrics, { metricId: STEPS, range: "all" }, () => {}, fakeView());
    const nodes = all(el);
    expect(nodes.some((n) => n.cls === "ah-chart-line2" || n.cls === "ah-axis-y2")).toBe(false);
    expect(findText(el, "rechte Achse")).toBe(false);
  });

  it("Bereichswechsel behält die zweite Metrik", () => {
    const el = fakeEl();
    let got: any = null;
    renderDetail(el, twoMetrics, { metricId: STEPS, range: "all", compareId: MASS }, (s) => { got = s; }, fakeView());
    findByText(el, "1M")._click();
    expect(got).toMatchObject({ range: "1M", compareId: MASS });
  });
});
