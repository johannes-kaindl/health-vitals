# Aufnahme-Vertrag — README-Bilder

Was welches Bild zeigen muss, damit `npm run shots` reproduzierbar dasselbe liefert. Der Bild-Standard (Klassen, Anzeigebreiten, Budgets) ist **nicht** hier, sondern zentral: `_docs/readme/readme-spec.json`, geprüft von `npm run shots:check`.

## Der Vertrag

| Datei | Klasse | referenziert von | muss zeigen |
|---|---|---|---|
| `hero-clip.webp` | hero-video | beide READMEs, Kopf | Der README-Clip aus clipwerk (`plugins/health-vitals`, gebaut mit `bin/plugin-stueck health-vitals`), aus der Aufnahme `metrik-jahr/` (§ Store listing): Übersicht, Klick auf die Kachel **Steps**, Klick auf **1Y**. Jede Handlung wird neben ihrer Stelle angesagt, bevor sie geschieht. 9,5 s, 1280 px breit, animiertes WebP. Nicht von `npm run shots` aufgenommen. |
| `overview.png` | feature | README § Usage → Dashboard | Ganzes Fenster, Reiter und Kopfzeile der Ansicht heißen **Dashboard**, Tab **Overview**: oben die Zeile „Imported on …“ mit dem Knopf **Import new export**, dann die drei Aktivitätsringe (Move, Exercise, Stand), darunter drei Favoriten-Kacheln (Steps, Resting Heart Rate, Sleep) mit Kennzahl und Sparkline, dann die aufgeklappte Kategorie **Activity** und die zugeklappten übrigen. Der Sinn des Bildes ist die Menge: viele Metriken auf einen Blick. |
| `detail-chart.png` | feature | README § Features, § Usage → Dashboard | Tab **Detail**, Metrik **Resting heart rate**, Zeitraum **3M**: Linie mit Min/Max-Band, beschriftete Achsen, gestrichelte Wochenanfänge, darunter die Kennzahlen-Zeile. Das Band muss sichtbar sein — es ist der Unterschied zwischen „Mittelwert" und „Mittelwert mit Streuung". |
| `sleep-stages.png` | feature | README § Features (Sleep stages), § How it works → Sleep | Tab **Detail**, Metrik **Sleep**, Zeitraum **3M**: oben der Verlauf, darunter die Sektion **Sleep stages** — gestapelte Balken je Nacht mit Legende (Deep / Core / REM) und der Kennzahlen-Zeile. Bei 3M trägt das Fixture durchgehend Phasen; die Hinweiszeile darf hier **nicht** erscheinen. |
| `sleep-stages-unspecified.png` | feature | README § Features (Sleep stages) | Dieselbe Sektion mit Zeitraum **All**: überwiegend neutrale Segmente plus die Hinweiszeile („In N% of nights in this period the device recorded no sleep stages."). Zeigt den Fall älterer Exporte, den der README-Text beschreibt — und belegt, dass die Zeile den Daten folgt statt immer dazustehen. |
| `values-export.png` | feature | README § Features (Copy/write), § Usage → Dashboard | Aufgeklappte Sektion **Values (N)** unter dem Detail-Chart: Export-Zeile (Copy, Save, MD/CSV, Folder mit Autocomplete-Feld) und die ersten Tabellenzeilen. |
| `workouts.png` | feature | README § Usage → Dashboard | Tab **Workouts**: Balken je Monat, darunter die Zeile zum jüngsten Monat (Anzahl, Distanz, aktive Energie), dann die Liste der jüngsten Einheiten mit Typ, Datum, Dauer, Distanz und aktiver Energie. Mindestens eine Einheit ohne Distanz zeigt dort „—“. |
| `import.png` | feature | README § Usage, § Install | Der Zustand **vor** dem ersten Import: „No data yet", der Hinweis auf den Weg in der Health-App (Profile → Export All Health Data) und die Schaltfläche **Choose export**. Das ist der erste Bildschirm, den ein neuer Nutzer sieht — und die Antwort auf die Frage, wie Daten überhaupt hineinkommen. Der Zustand wird hergestellt, indem der Cache für die Dauer der Aufnahme beiseitegelegt und das Plugin neu geladen wird; danach zurück. |

Sieben Motive aus `npm run shots`: Der zweite Schlafphasen-Zustand (`sleep-stages-unspecified.png`) kam zur abgestimmten Liste dazu, weil er im selben Zustand nur einen Klick entfernt liegt — und weil er die einzige Stelle ist, an der sich belegen lässt, dass die Hinweiszeile den Daten folgt statt immer dazustehen.

Alle Bilder entstehen in **englischer** Oberfläche (`README.md` ist die kanonische Fassung; `README.de.md` bettet dieselben Dateien ein).

## Was der Lauf voraussetzt

- **Ein Aufnahme-Vault**, gebaut aus `docs/images/fixture/` — `npm run shots -- --setup`. Ort: `$STAGING_VAULTS_DIR/health-vitals` (Pflicht-Umgebungsvariable, kein Default: ein fest eingebauter Pfad wäre für jeden außer einer Person falsch, und `scripts/check-no-abs-paths.mjs` verbietet ihn zu Recht).
- **Ein laufendes Obsidian mit Debug-Port**, in dem dieser Vault geöffnet und einmalig als vertrauenswürdig bestätigt ist.
- **Kein Import.** Das Dashboard braucht `health-cache.json`; das Fixture legt ihn synthetisch an (siehe unten). Ein echter Import ist für die Bilder weder nötig noch zulässig.

## Die Daten sind erfunden — und das ist die Bedingung, nicht eine Einschränkung

`health-cache.json` enthält personenbezogene Gesundheitsdaten und ist in diesem Repo gitignored. Ein Bild geht mit dem Repo um die Welt; Gewicht, Ruhepuls und Schlafzeiten einer realen Person sind auch einzeln personenbezogen. Deshalb erzeugt `fixture/make-health-cache.mjs` den Cache **synthetisch**:

- **Fester Seed** (mulberry32) statt `Math.random` — zwei Läufe ergeben dasselbe Bild.
- **Festes Enddatum** (2026-06-30) statt „heute": Die Zeitraum-Umschalter rechnen relativ zu `dateRange.to` aus dem Cache (`resolveRange`), nicht zum Kalender. Das Fixture altert also nicht.
- **Plausibel statt zufällig:** Schritte kennen Wochenenden, der Ruhepuls einen Trend über die Jahre, das Gewicht Messlücken. Die Phasen summieren sich exakt auf die Schlafzeit, und die Liegezeit umschließt sie — sonst zeigte das Chart Nächte, in denen mehr geschlafen als gelegen wurde.
- **Ein Bruch in der Mitte** (ab 2025-05-12 liefert das Gerät Phasen, davor nicht). Er ist der Grund, warum `sleep-stages.png` und `sleep-stages-unspecified.png` beide möglich sind: über den Gesamtzeitraum liegt der unaufgeschlüsselte Anteil über 50 % und löst die Hinweiszeile aus, in den letzten drei Monaten bei 0 %.

## Reproduktionsrezept

Aufgenommen wird in einer **Zweitinstanz** mit eigenem Profil und eigenem Port, nie in der regulären Instanz und nie per Quit.

```bash
npm run build
npm run shots -- --setup --port <port>             # Vault + synthetischer Cache
# Profil /tmp/obs-test-health-vitals: aktuelle obsidian-*.asar hineinkopieren, Vault und "language":"en" in obsidian.json eintragen
# starten mit --user-data-dir und --remote-debugging-port=<port> (vorher: lsof -nP -iTCP:<port> -sTCP:LISTEN)
python3 ~/.claude/hooks/obsidian-cdp-lock.py acquire --label health-vitals --intent "README-Bilder" --exclusive focus --port <port> --ttl 900

npm run shots -- --port <port>                     # alles aufnehmen
npm run shots -- --port <port> --only sleep-stages.png  # eines nachziehen
npm run shots -- --list                             # diesen Vertrag als Liste
npm run shots:check                                 # Bild-Standard prüfen
```

Nach `--setup` muss Obsidian **neu starten**: Der Aufbau ersetzt Notizen, Layout und Plugin-Einstellungen, und ein laufendes Obsidian hält den alten Stand im Speicher und schreibt ihn zurück.

## Store listing

Die Store-Bilder und der README-Clip entstehen in clipwerk aus Aufnahmen dieses Repos, die `scripts/listing.ts` macht (`npm run listing`). Er teilt die Zustände mit `shots.ts` über `scripts/motive.ts` und fasst die Bilder oben nie an. Die Ausgabe (`out/listing/`) ist nicht getrackt; neben jedem Bild liegt eine JSON mit Maßen, Schriftgröße der Hauptstelle, Commit, Versionen und Datum.

Zustand: Standard-Theme dunkel, englische Oberfläche, keine Seitenleisten, kein Ribbon, keine Statusleiste, Zoom 1 und vier Bildpunkte je CSS-Pixel. **Das Blatt ist schmal** (190 bis 420 CSS-Pixel, wie in einer Seitenleiste): Die Achsen der Diagramme sind HTML in 12 px und wachsen nicht mit dem Zoom, nur ein schmales Blatt macht sie im fertigen Bild lesbar. Keine eigene CSS-Schriftvergrößerung.

Alle Werte sind erfunden (`fixture/make-health-cache.mjs`). Der Treiber prüft vorher, dass der Cache im Vault byte-gleich dem des Generators ist. Er stellt Cache, `data.json`, Einstellungen und Notizen am Ende wieder her. Ein Motiv, dessen Prüfung rot ist, schreibt kein Bild.

| Aufnahme | Muss zeigen (geprüft) |
|---|---|
| `bedienung` | Detail „Sleep“, 1M: Titel, vier Zeiträume, darunter „Sleep stages“ mit Deep, Core, REM; Achsenbeschriftungen ohne Überlappung, ganz im Blatt; keine Hinweiszeile. |
| `ergebnis` | Übersicht von oben: drei Ringe und die drei Favoriten-Kacheln Steps, Resting Heart Rate, Sleep. |
| `vorher`, `nachher` | Import-Bildschirm „No data yet“ mit „Choose export“ (Cache für die Aufnahme beiseitegelegt); die drei Favoriten-Kacheln. |
| `ringe` | Die drei Ringe mit Wert und Ziel. |
| `tabelle` | Aufgeklappte „Values“ von Sleep, 1M, schmales Blatt (zurzeit in keinem Store-Bild: Die Werte passen bei lesbarer Schrift nicht in eine Kachel). |
| `notiz-block` | Die Notiz `fixture/listing/Step notes.md` in der Leseansicht: ein Satz der Notiz, darunter Name und drei Kennzahlen aus dem Codeblock (Avg/day, Peak day, Total). |
| `tagesnotiz` | Die Notiz des Aufnahmetags im Quelltext mit den `health_*`-Feldern, geschrieben vom echten Befehl. Dafür erzeugt der Generator für diese eine Aufnahme Daten bis zum Aufnahmetag (zweites Argument, gleicher Seed). |
| `metrik-jahr/` | Sequenz: Favoriten, Klick auf die Kachel „Steps“, Klick auf „1Y“. Blatt 340 × 408; die Klickstellen stehen in `sequenz.json` (`herkunft.klicks`, `herkunft.stellen`). |

```bash
npm run build && npm run shots -- --setup
npm run listing -- --port <port>                    # alles; --only bedienung für eine Auswahl
```

## Offen

_(nichts — fehlt ein Bild, gehört es mit Begründung hierher, nicht stillschweigend gestrichen. `shots:check` meldet es dann bei jedem Lauf.)_

## Was die Bebilderung nebenbei gefunden hat

Ein Aufnahme-Lauf legt Zustände nebeneinander, die sonst niemand vergleicht — er ist dadurch auch ein Audit. Beide Punkte sind **Befunde am Prüfling**, nicht an der Aufnahme, und stehen hier, weil sie sonst im Chat verschwinden:

- **`--color-cyan` (Phase „Kern“) verfehlte WCAG 1.4.11 in hellen Themes, behoben.** Gefunden mit 2,29:1 gegen Weiß (verlangt 3:1). `styles.css` mischt die Farbe seither mit der Textfarbe (`.ah-stage-core`, 75 %). Nachgemessen am 2026-12-23 mit `smoke:gui -- --section farben` (Obsidian 1.15.1, Standard-Theme): **3,55:1** hell, 10,72:1 dunkel.
- **Favorit und Nicht-Favorit unterscheiden sich schwach.** Im Hero tragen die Favoriten einen Stern in Umrissform, die übrigen einen durchgestrichenen. Nebeneinander gelegt liest sich das eher wie „aktiv/deaktiviert" als wie „gemerkt/nicht gemerkt". Kein Fehler, aber im Bild deutlicher sichtbar als im Betrieb.
