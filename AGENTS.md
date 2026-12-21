# AGENTS.md

**Profil:** `ts-node` · `obsidian-plugin`.

> **Workspace-Standards (maintainer-lokal):** Die verbindliche Leitkonvention steht in `_docs/CONVENTIONS.md` im Multi-Projekt-Workspace des Maintainers, `../../../workspace/_docs` relativ zu diesem Repo — nicht Teil dieses Repos, ignorieren falls im Klon nicht vorhanden. Modell comply-or-explain.

## Project character

**Projekt:** `health-vitals` (Repo-Verzeichnis seit 2026-09-14 ebenfalls `health-vitals`, vorher `apple-health`; PROF-OBS-11) — Obsidian-Plugin, das **Apple Health XML-Exports** (Health-App → Export) parscht und im Vault durchsuchbar/visualisierbar macht. **Kein HealthKit-Zugriff** — Obsidian läuft in Electron, HealthKit ist native iOS/macOS API. User wählt die Export-Datei (`Export.zip` oder `Export.xml`) im Dashboard über einen nativen Dateidialog aus.

**Autor:** Johannes Kaindl.

## Architecture

- **Der Code liegt in obsidian-kit** (`src/apps/health-vitals/`, Einstieg `mountHealthVitals`), hier vendort nach `src/vendor/kit-app/health-vitals/` (`tools/kit-sync.json`). Im Plugin eigen ist nur `src/main.ts`. Nie im Vendor-Ordner editieren: Änderung im Kit, Tag, Pin heben, `sh tools/sync-kit.sh`, `npm run styles`. Die Fachtests laufen im Kit (`tests/apps/health-vitals/`); hier bleibt `tests/wiring.test.ts`. Die folgenden Pfade sind relativ zum App-Ordner.
- **Datei-Picker** — Dashboard-Button „Export auswählen" öffnet einen nativen Dateidialog; die gewählte Datei wird per `file.stream()` gelesen. Ihr Pfad wird nicht gespeichert, nichts wird ins Vault oder Plugin-Verzeichnis kopiert.
- **Streaming XML-Parser** — Health-Exports können ~2 GB groß sein → SAX/streaming, kein DOM-Parsing.
- **Cache in `health-cache.json`** (separate Datei im Plugin-Dir, **lazy** beim Öffnen des Dashboards geladen — nicht in `data.json`, das würde bei jedem Start blockieren). Geparste Tages-Aggregate. **Gitignored.**
- **Reiner Kern / Obsidian-Schicht** Trennung (PROF-OBS-03/04): Parser-Logik ohne obsidian-Import, in Node testbar.

- **Weitere Flächen (seit Welle 22):** Einstellungs-Tab (`obsidian/settings-tab.ts`, rein deklarativ über `getSettingDefinitions`, Floor 1.15.1, kein `display()`; Hilfe-Zeile zuerst, Export-Ordner und -Format) · Codeblock `health-vitals`-Codeblock (`core/block-spec.ts` parst, `obsidian/codeblock.ts` rendert und zieht nach einem Import nach) · Befehl „Werte in heutige Daily Note schreiben“ (`obsidian/daily-note.ts`, nur eigene `health_*`-Felder, nie vorhandene Werte) · Aktivitätsringe (`ActivitySummary` → Cache-Zweig `activity`, Karte in der Übersicht) · Vergleich zweier Metriken (`buildOverlayGeometry`, zweite Serie gestrichelt mit Marken auf rechter Achse). Cache-Version steht in `obsidian/app.ts` (`CACHE_VERSION`) und `core/types.ts` (`HealthCache.version`) im Kit und im Fixture-Generator dieses Repos (`docs/images/fixture`) — alle drei zusammen heben.
- **CLI (Obsidian ≥ 1.12.2):** `obsidian/cli.ts` beschreibt die Befehle, angemeldet über `registerCliActions` des Kits. Die Antworten tragen Gesundheitsdaten: jede Liste hat `limit=` mit Standardwert, der Status zeigt nur Zählwerte und Daten aus dem letzten Cache-Zugriff (er liest selbst keine Datei, weil der Zustand der Kit-Hilfe synchron ist). Der Import hat keinen Befehl (kein Dateizugriff ohne Dialog).
- **Zonenproben:** Die Tests der App setzen `TZ=America/New_York` selbst (obsidian-kit `tests/apps/health-vitals/setup.ts`, mit Wächterfall `timezone.test.ts`); ein `TZ=… npx vitest` misst nichts. Zonenabhängige Rechnung außerhalb von vitest prüfen (esbuild-Bündel, `TZ=… node`).

`isDesktopOnly: true` — XML-Import nur auf Desktop sinnvoll.

## Commands

```bash
npm run dev          # esbuild watch
npm run build        # typecheck + production bundle → main.js
npm run deploy       # build + copy to $OBSIDIAN_PLUGIN_DIR
npm run lint         # eslint src (obsidianmd type-checked)
npm test             # vitest run (Verdrahtung)
npm run styles       # styles.css aus den vendorten CSS-Konstanten (nach jedem Neu-Vendoring)
npm run gate         # typecheck, Tests, Lint, Build
npm run typecheck    # tsc --noEmit
```

## Conventions

- **CSS-Prefix:** `ah-` (z.B. `.ah-panel`, `.ah-stat-row`) — bleibt, entkoppelt von der Plugin-ID (PROF-OBS-11)
- **Plugin-ID:** `health-vitals` (Name: „Health Vitals"; Repo/Verzeichnis seit 2026-09-14 `health-vitals`, vorher `apple-health`; View-Type (`apple-health-dashboard`) und CSS-Prefix (`ah-`) bleiben unverändert)

## Gotchas

- **Apple Health XML** ist undocumented, hierarchisch, extrem redundant — Parser muss robust gegen Schema-Änderungen zwischen Health-App-Versionen sein.
- **`health-cache.json` niemals committen** — enthält personenbezogene Gesundheitsdaten.
- **Große Dateien:** Streaming-Parser ist mandatory; DOM-basierte Parser craschen bei >1 GB.

## Memory

- **SDD-Artefakte (seit 2026-07-16): Cockpit, nicht Repo** — Specs/Plans/Task-Reports leben im Coding-Cockpit des Maintainers (`$VAULT/25_Coding/obsidian-plugins/health-vitals/_SDD/`, CORE-META-14, maintainer-lokal). Sie tragen Arbeitskontext (Vault-Pfade, Schwester-Repo-Interna), der in einem public Repo niemandem nützt. Das Repo behält die Design-Essenz in dieser Datei + `CHANGELOG.md`.
- **Specs und Pläne** liegen im Vault-Cockpit unter `_SDD/` (CORE-META-14); `docs/superpowers/` gibt es im Repo nicht mehr — nichts Neues dort ablegen.
- **Nie im Repo:** absolute Pfade außerhalb des Repos (`/Users/…`, Vault-Pfade) — Platzhalter nutzen (`$VAULT/…`, `~/…`, repo-relativ). Herkunftsnachweise als Repo-Name + `Datei:Zeile` sind dagegen erwünscht. Gate: `scripts/check-no-abs-paths.mjs` (Teil von `npm test`).

## Dach-Kontext

See `../../AGENTS.md` (Kit-first-Regel, Registry, UI-STANDARD, release flow).

**Vor jeder UI-Arbeit:** `../../UI-STANDARD.md` ist verbindlich.
