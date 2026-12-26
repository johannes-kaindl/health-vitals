# Health Vitals

Obsidian-Plugin, das **Apple-Health-Exports** einliest und die Daten im Vault durchsuchbar und visualisierbar macht.

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE) [![Doku: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE-DOCS) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/health-vitals?label=release)](https://github.com/johannes-kaindl/health-vitals/releases) [![Obsidian](https://img.shields.io/badge/obsidian-1.16.2%2B%20·%20nur%20Desktop-purple)](https://obsidian.md)

> [🇬🇧 English](https://github.com/johannes-kaindl/health-vitals/blob/main/README.md) · 🇩🇪 Deutsch
>
> **Hinweis:** Diese Übersetzung folgt der englischen README. Bei Abweichungen gilt die englische Fassung.

Kein HealthKit-Zugriff — Obsidian läuft in Electron, HealthKit ist eine native iOS/macOS-API. Das Plugin arbeitet mit der Export-Datei, die du dir aus der Health-App schickst.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/hero-clip.webp" width="800" alt="Die Übersicht von Health Vitals (englische Oberfläche) mit Kacheln für Schritte, Ruhepuls und Schlaf; ein Klick auf „Steps“ öffnet das Balkendiagramm über drei Monate, ein Klick auf „1Y“ stellt es auf ein Jahr um"></p>

## Features

- Liest `Export.zip` oder eine entpackte `Export.xml` **streamend** ein — mehrere Gigabyte, ohne dass der Speicher volläuft. Einen neueren Export kannst du jederzeit einlesen.
- **Dashboard mit drei Tabs:** Übersicht (Kachel je Metrik mit Sparkline, Favoriten anpinnbar), Detail (Zeitreihe mit Zeitraum-Presets und Werte-Tabelle), Workouts.
- Aggregation nach Art der Metrik — Summe, Mittel mit Min/Max, oder Dauer ([mit Grenzen](#was-die-zahlen-nicht-sagen)).
- **Schlaf wird vereinigt statt summiert**, damit doppelt erfasste Nächte keine unmöglichen Werte ergeben.
- **Ein Weg, den Telefon und Uhr aufzeichnen, zählt einmal**, nicht doppelt.
- **Schlafphasen als gestapelter Balken** — Tief, Kern und REM je Nacht, wobei die Balkenhöhe weiterhin die Schlafdauer ist. Über längere Zeiträume zeigt ein Balken die durchschnittliche Nacht statt der Summe. Nächte von vor watchOS 9 tragen keine Aufschlüsselung und bleiben neutral eingefärbt, mit Hinweis, wenn sie überwiegen.
- Werte-Tabelle in die Zwischenablage kopieren oder als `.md`/`.csv` in einen selbst gewählten Vault-Ordner schreiben.
- Charts sind handgezeichnetes SVG ohne Chart-Library und nutzen ausschließlich Obsidian-Theme-Variablen.
- Zweisprachige Oberfläche (Deutsch/Englisch), folgt der UI-Sprache von Obsidian.
- **Keine Netzwerkaufrufe** — das Plugin sendet nichts nach außen.

## Warum

Apples `Export.xml` ist schnell **mehrere Gigabyte** groß (im Testfall 2,6 GB mit 5,7 Mio Records). Übliche XML-Parser laden das komplett in den Speicher und stürzen ab. Dieses Plugin parst **streamend** (SAX-artig, chunk-weise) und legt nur kompakte Tages-Aggregate ab — der Cache aus 5,7 Mio Records ist ~2,7 MB.

## Voraussetzungen

- **Obsidian 1.16.2** oder neuer.
- **Desktop** — das Plugin ist `isDesktopOnly: true`; der Import mehrere Gigabyte großer XML-Dateien ist nur dort sinnvoll.
- Ein **Apple-Health-Export** (`Export.zip` oder entpackte `Export.xml`), erzeugt in der Health-App auf dem iPhone. Ein iPhone ist damit nur zum Export nötig, nicht zum Benutzen des Plugins.

## Installation

**Aus dem Community-Store (empfohlen):** In Obsidian → *Einstellungen* → *Community-Plugins* → *Durchsuchen* → nach **„Health Vitals"** suchen → *Installieren* → *Aktivieren*.

**Manuell:** Von der [Releases-Seite](https://github.com/johannes-kaindl/health-vitals/releases) `main.js`, `manifest.json` und `styles.css` des neuesten Releases herunterladen und in den Ordner `<Vault>/.obsidian/plugins/health-vitals/` legen, dann in *Einstellungen* → *Community-Plugins* aktivieren.

**Aus dem Quelltext:** Repository klonen, `npm install && npm run build`, dann `main.js`, `manifest.json` und `styles.css` in denselben Ordner kopieren.

## Verwendung

1. In der **Health-App** (iPhone): Profil → *Alle Gesundheitsdaten exportieren* → die entstehende `Export.zip` auf den Rechner bringen.
2. In Obsidian: Ribbon-Icon **Health Vitals Dashboard** (oder Command-Palette → **„Health Vitals: Dashboard öffnen"**).
3. Im Dashboard **„Export auswählen"** klicken und die `Export.zip` (oder eine entpackte `Export.xml`) im Dateidialog wählen. Das Plugin erkennt den Export am Inhalt: Das iPhone benennt die Datei darin in seiner eigenen Sprache, `export.xml` oder `eksport.xml` gehen deshalb auch.

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/import.png" width="820" alt="Das Dashboard vor dem ersten Import: „Noch keine Daten“, ein Hinweis auf Profil und Alle Gesundheitsdaten exportieren in der Health-App und die Schaltfläche Export auswählen">

Der Lauf dauert bei großen Exports einige Minuten. Fortschritt, Phase und ein Abbrechen-Button stehen währenddessen im Dashboard; danach öffnet sich die Übersicht automatisch.

Ergebnis ist `health-cache.json` im Plugin-Verzeichnis: Tages-Aggregate je Metrik plus eine Workout-Liste.

Die Oberfläche ist zweisprachig (Deutsch/Englisch) und folgt automatisch der UI-Sprache von Obsidian — deutsche Obsidian-Oberfläche zeigt Deutsch, jede andere Englisch. Es gibt dafür keine eigene Einstellung.

### Einen neueren Export importieren

Klick über der Übersicht auf **Neuen Export einlesen** oder nimm den gleichnamigen Befehl, und wähle die neue Datei. Die Daten auf dem Bildschirm bleiben, bis der neue Import fertig ist. Brichst du ab oder ist die Datei beschädigt, ändert sich nichts, und **Zurück zum Dashboard** führt zurück.

Favoriten und Einstellungen bleiben, sie sind getrennt gespeichert. Zwei Exporte werden nicht zusammengeführt: Danach siehst du, was in der neuen Datei steht.

Nach manchen Updates bittet dich das Dashboard, deinen Export neu einzulesen, weil Werte anders berechnet werden und sich das gespeicherte Ergebnis nicht umrechnen lässt. Der Bildschirm sagt, was sich geändert hat.

### Dashboard

Command-Palette → **„Health Vitals: Dashboard öffnen"** (oder das Ribbon-Icon). Das Dashboard lädt `health-cache.json` **lazy** beim Öffnen — der Vault-Start bleibt unbelastet. Drei Tabs:

- **Übersicht** — darüber steht, wann du den Export eingelesen hast und bis wann seine Daten reichen. Dann je Metrik eine Kachel mit Kennzahl und Sparkline. Metriken lassen sich per Stern als Favorit oben anpinnen (bleibt gespeichert); der Rest ist nach Kategorie gruppiert und ausklappbar.
- **Detail** — Klick auf eine Kachel öffnet die Zeitreihe: Zeitraum-Presets 1M / 3M / 1J / Alles, darunter die passenden Kennzahlen. Lange Zeiträume werden automatisch gebündelt (Tage → Wochen → Monate), damit der Chart lesbar bleibt. Darunter lässt sich eine Werte-Tabelle mit den zugrunde liegenden Zeilen ausklappen; ihr Inhalt kann in die Zwischenablage kopiert oder als Markdown- oder CSV-Datei in einen selbst gewählten Vault-Ordner geschrieben werden (siehe „Datenschutz").
- **Workouts** — Workouts pro Monat als Balken, darunter die Summe des jüngsten Monats (Anzahl, Distanz, aktive Energie), dann die letzten Einheiten mit Typ, Datum, Dauer, Distanz und aktiver Energie. Ein fehlender Wert steht als „—“ da, zum Beispiel die Distanz beim Krafttraining.

Charts sind handgezeichnetes SVG ohne Chart-Library und nutzen ausschließlich Obsidian-Theme-Variablen — sie passen sich also jedem Theme (hell/dunkel/Community) an.

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/overview.png" width="820" alt="Das Dashboard von Health Vitals in Obsidian (englische Oberfläche): die Aktivitätsringe Bewegen, Training und Stehen, darunter Favoriten-Kacheln für Schritte, Ruhepuls und Schlaf mit Sparklines, dann die aufgeklappte Kategorie Aktivität">

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/detail-chart.png" width="820" alt="Detailansicht des Ruhepulses über drei Monate: Linie mit Min-Max-Band, beschriftete Achsen, gestrichelte Wochenanfänge und darunter Mittelwert, Minimum, Maximum und letzter Wert">

Die Werte-Tabelle unter dem Chart lässt sich aufklappen und in die Zwischenablage oder als Markdown- bzw. CSV-Datei in den Vault schreiben:

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/values-export.png" width="820" alt="Die aufgeklappte Werte-Sektion: Schaltflächen Kopieren und Speichern, Umschalter Markdown/CSV, ein Ordner-Feld und die ersten Tabellenzeilen mit Datum, Mittelwert, Minimum und Maximum">

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/workouts.png" width="820" alt="Der Workouts-Tab: ein Balken je Monat, unter den Balken die Summe des jüngsten Monats mit Anzahl, Distanz und aktiver Energie, dann eine Liste der jüngsten Einheiten mit Typ, Datum, Dauer, Distanz und aktiver Energie; beim Krafttraining steht statt der Distanz ein Strich">

### Zwei Metriken vergleichen

Im Tab „Detail“ legt *Vergleichen mit* eine zweite Metrik in das Diagramm, zum Beispiel den Ruhepuls über deine Schritte. Die zweite Reihe ist eine gestrichelte Linie mit eckigen Marken und eigener Achse rechts, weil die Einheiten selten zusammenpassen; die Legende sagt, welche Linie zu welcher Achse gehört. Eine Lücke in der zweiten Reihe bleibt eine Lücke.

### Aktivitätsringe

Enthält dein Export Tageswerte für die Aktivitätsringe, beginnt die Übersicht mit den drei Ringen des letzten Tages: Bewegen, Training und Stehen, jeder mit seinem Ziel. Dazu steht da, an wie vielen der letzten 30 Tage mit Ringen du alle drei geschlossen hast. Wert, Ziel und Prozent stehen als Text beim Ring.

### Diagramme in deinen Notizen

Ein Codeblock `health-vitals` setzt ein Diagramm, die Kennzahlen oder die Wertetabelle einer Metrik neben den Text, der sie erklärt:

````
```health-vitals
metric: StepCount
range: 3M
```
````

| Schlüssel | Werte | Standard |
|---|---|---|
| `metric` | ein Kurzname wie `StepCount`, `HeartRate`, `SleepAsleep` oder der volle Apple-Bezeichner (Pflicht) | — |
| `range` | `1M`, `3M`, `1Y`, `all` | `3M` |
| `rollup` | `day`, `week`, `month` | richtet sich nach dem Zeitraum |
| `kind` | `chart`, `value`, `table` | `chart` |

Ein Fehler steht als lesbare Zeile im Block (noch keine Daten importiert, unbekannte Metrik, unbekannter Zeitraum), nicht als Pop-up. Importierst du einen neuen Export, aktualisieren sich offene Notizen von selbst.

### Werte in deiner Daily Note

Der Befehl **Werte in heutige Daily Note schreiben** überträgt die Werte von heute in die Eigenschaften der Daily Note: `health_steps`, `health_sleep_h`, `health_resting_hr`, `health_hrv_ms`, `health_active_kcal`. So lassen sie sich zum Beispiel in Bases mit dem Rest deines Vaults auswerten. Er läuft nur, wenn du ihn startest, nie nach einem Import. Er schreibt nur diese `health_*`-Eigenschaften und überschreibt keine, die schon da ist (ein Wert, den du von Hand berichtigt hast, bleibt). Er legt die Notiz nicht an und lässt ihren Text, wie er ist. Ordner und Name der Notiz kommen aus dem Kern-Plugin *Tägliche Notizen*. Der Export muss den heutigen Tag enthalten; endet er letzte Woche, gibt es nichts zu schreiben. Eine Notiz, die nicht in UTF-8 gespeichert ist oder deren Frontmatter Obsidian nicht lesen kann, bleibt, wie sie ist, und eine Meldung nennt den Grund.

Werte, die Version 0.14.4 oder älter geschrieben hat, werden nicht berichtigt. Trägst du eine Uhr und das Telefon bei dir, können `health_steps` und `health_active_kcal` dort zu hoch sein. So berichtigst du einen Tag: Lies deinen Export neu ein, lösche die beiden Eigenschaften aus der Notiz und lass die Werte neu schreiben, für heute mit dem Befehl, für einen früheren Tag an der [Kommandozeile](#kommandozeile) mit `health-vitals:daily-write` und `day=`.

### Zugriff außerhalb des Vaults

Dieses Plugin liest **eine Datei außerhalb deines Vaults**: den Health-Export, den du im Dateidialog auswählst. Das ist nötig, weil ein Apple-Health-Export mehrere Gigabyte groß ist und nicht sinnvoll in einen Vault gehört. Diese Export-Datei selbst wird ausschließlich gelesen — sie wird nie verändert, verschoben oder irgendwohin gesendet. Die daraus verdichteten Daten landen als `health-cache.json` im Plugin-Verzeichnis auf deinem Rechner, zusammen mit dem Namen der gewählten Datei und dem Zeitpunkt des Imports.

Getrennt davon kann das Detail-Tab auf Wunsch Werte-Tabellen **innerhalb** des Vaults als Datei ablegen — das ist kein Zugriff außerhalb des Vaults, sondern ein gewöhnlicher Schreibvorgang in einen von dir gewählten Ordner deines Vaults. Details dazu unter „Datenschutz".

## Kommandozeile

Das Plugin meldet Befehle an der Kommandozeile von Obsidian an (in den allgemeinen Einstellungen von Obsidian einzuschalten). Die Befehle brauchen Obsidian ab 1.12.2 (das Plugin selbst braucht 1.16.2), laufen gegen die geöffnete Desktop-App und antworten auf Englisch; für Skripte `format=json`. In einem Vault, der nicht der Standard-Vault ist, erreicht sie nur `vault=<name>` an erster Stelle; ohne antwortet das CLI `Error: Command … not found`. Der Exit-Code des CLI ist auch bei Fehlern 0 und stderr leer, lies deshalb `ok` in der JSON-Antwort; `obsidian-shell run` macht aus so einer Antwort Exit 20.

| Befehl | Parameter | Wirkung |
|---|---|---|
| `health-vitals:status` | | Nennt die Befehle, die Einstellungen zu Export und Daily Note und, sobald die importierten Daten einmal gelesen sind, ihre Zählwerte und ihren Zeitraum. Keine Gesundheitswerte. |
| `health-vitals:metrics` | `category=` (`activity`, `heart`, `body`, `sleep`, `nutrition`, `other`), `favorites`, `limit=` (Standard 20, höchstens 1000) | liest: die Metriken mit ihrem Kennwert über den ganzen Zeitraum, Favoriten zuerst |
| `health-vitals:detail` | `metric=` (Pflicht, Bezeichner oder Kurzform wie `StepCount`), `range=` (`1M`, `3M`, `1Y`, `all`; Standard `3M`), `limit=` (Zeilen, Standard 14, höchstens 1000) | liest: die Kennwerte einer Metrik und die jüngsten Zeilen ihrer Wertetabelle |
| `health-vitals:workouts` | `limit=` (Workouts, Standard 10), `months=` (Monatssummen, Standard 6); beide höchstens 1000 | liest: die jüngsten Workouts und Monatssummen |
| `health-vitals:activity` | `limit=` (Tage, Standard 14, höchstens 1000) | liest: die Aktivitätsringe der jüngsten Tage (Bewegen, Training, Stehen, je mit dem Ziel des Tages) |
| `health-vitals:sleep-stages` | `range=` (`1M`, `3M`, `1Y`, `all`; Standard `3M`), `limit=` (Zeilen, Standard 14, höchstens 1000) | liest: durchschnittliche Minuten je Nacht und Schlafphase im Zeitraum |
| `health-vitals:daily-write` | genau eines von `path=`, `file=` (die Daily Note des Tages); `day=<YYYY-MM-DD>` (Standard heute); `dry-run` | ergänzt die fehlenden `health_*`-Felder dieses Tages im Frontmatter der Daily Note |
| `health-vitals:favorite` | `metric=` (Pflicht), `state=` (`on`, `off`; Pflicht), `dry-run` | setzt oder entfernt eine Metrik als Favorit im Dashboard; ändert nur die Einstellungen des Plugins, keine Notiz |

Die Antworten tragen deine Gesundheitsdaten: Wer die Befehle aufruft (ein Terminal, ein Skript, ein Agent), sieht sie und kann sie protokollieren. Deshalb ist jede Liste auf eine Höchstzahl gekürzt. Der Import hat hier keinen Befehl: Das Plugin liest einen Export nur über den Dateidialog in Obsidian.

Die Werte unten sind erfunden.

```text
$ obsidian vault=<vault> health-vitals:metrics limit=1 format=json
{"contract":1,"ok":true,"command":"health-vitals:metrics","effect":"none","paths":[],"data":{"total":3,"shown":1,"metrics":[{"metric":"HKQuantityTypeIdentifierRestingHeartRate","category":"heart","favorite":true,"policy":"measure","unit":"count/min","headline":"average of the readings","value":55}]}}

$ obsidian vault=<vault> health-vitals:detail metric=StepCount
HKQuantityTypeIdentifierStepCount, range 3M (2026-09-04 to 2026-12-04, by day): the newest 1 of 1 row.
avg_per_day: 4444 count
max_day: 4444 count
total: 4444 count
2026-12-04  4444

$ obsidian vault=<vault> health-vitals:daily-write path=Daily/2026-03-02.md day=2026-03-02 dry-run format=json
{"contract":1,"ok":true,"command":"health-vitals:daily-write","effect":"none","paths":[],"dry_run":true,"planned":{"effect":"changed","paths":["Daily/2026-03-02.md"]},"data":{"note":"Daily/2026-03-02.md","day":"2026-03-02","keys":["health_steps","health_sleep_h","health_resting_hr"],"values":{"health_steps":2222,"health_sleep_h":7.5,"health_resting_hr":55}}}

$ obsidian vault=<vault> health-vitals:daily-write path=Other.md day=2026-03-02 format=json
{"contract":1,"ok":false,"command":"health-vitals:daily-write","error":{"code":"usage","message":"Other.md is not the daily note of 2026-03-02","hint":"The daily note of that day is Daily/2026-03-02.md (core plugin \"Daily notes\"); name it, or give the day= it belongs to."}}
```

- `daily-write` schreibt nur in die Daily Note des Tages, wie das Kern-Plugin „Tägliche Notizen“ sie benennt. Es legt die Notiz nie an und ändert nie ein vorhandenes Feld; fehlt nichts, antwortet es `unchanged` und öffnet die Notiz nicht zum Schreiben. Der Befehl in der App schreibt genauso: Er ergänzt nur die fehlenden `health_*`-Zeilen, jede andere Zeile der Notiz bleibt, wie sie ist, auch Listen in der Form `[a, b]` und YAML-Kommentare. Einen Frontmatter-Block, den Obsidian nicht lesen kann, lässt es stehen und meldet es, ebenso eine Notiz, die nicht in UTF-8 gespeichert ist.
- `status` liest keine Datei. Bis das Dashboard, ein Codeblock oder ein anderer Befehl die importierten Daten seit dem Start von Obsidian gelesen hat, zeigt es `cache: not-read`.

## Konfiguration

Der Einstellungs-Tab (*Einstellungen → Health Vitals*) trägt eine Hilfe-Zeile und die zwei Export-Einstellungen; den Rest stellst du direkt dort ein, wo er wirkt — im Dashboard:

| Einstellung | Wo | Bedeutung |
|---|---|---|
| Favoriten | Stern auf einer Kachel (Übersicht) | Angepinnte Metriken stehen oben |
| Aufklapp-Zustand | Kategorie-Gruppen (Übersicht) | Welche Gruppen offen bleiben |
| Export-Ordner | Einstellungs-Tab oder Detail-Tab (Ordnerfeld mit Autocomplete) | Zielordner der Werte-Tabelle |
| Export-Format | Einstellungs-Tab oder Detail-Tab | `.md` oder `.csv` |

Gespeichert wird das in der `data.json` im Plugin-Ordner, getrennt von den importierten Daten, ein neuer Import ändert es also nicht. Ist diese Datei beschädigt, startet das Plugin nicht, und ein Hinweis sagt, was zu tun ist, siehe [Troubleshooting](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/troubleshooting.md#health-vitals-has-not-started) (Englisch). Die Sprache der Oberfläche ist bewusst keine Einstellung: sie folgt Obsidian.

### Die Farben der Schlafphasen ändern

Das Chart nimmt seine Farben aus den Variablen deines Themes und folgt damit jedem Theme, das du installierst. Wer trotzdem andere will — Farbfehlsichtigkeiten sind individuell, und keine Voreinstellung passt allen —, ändert sie über ein **CSS-Snippet**, ganz ohne Einstellungs-Tab (*Einstellungen → Erscheinungsbild → CSS-Snippets*):

```css
/* Je Phase eine Regel: `fill` färbt das Balkensegment, `background-color` das Kästchen
   in der Legende. Nur eines von beidem zu setzen macht die Legende zur Falschaussage. */
.ah-stage-deep        { fill: var(--color-purple); background-color: var(--color-purple); }
.ah-stage-core        { fill: var(--color-blue);   background-color: var(--color-blue); }
.ah-stage-rem         { fill: var(--color-pink);   background-color: var(--color-pink); }
.ah-stage-unspecified { fill: var(--text-muted);   background-color: var(--text-muted); }
```

Eines lohnt sich dabei zu wissen: Die Akzentfarben eines Themes (`--color-*`) schulden dir keinen Kontrast zum Hintergrund — sie sind für Linien und Hervorhebungen gedacht. In einem hellen Theme landen mehrere davon bei etwa 2:1, während WCAG für bedeutungstragende Flächen 3:1 verlangt. Eine Akzentfarbe mit der Textfarbe zu mischen erhält den Farbton und verschafft den Kontrast — genau das tut die Voreinstellung für „Kern": `color-mix(in srgb, var(--color-cyan) 75%, var(--text-normal))`.

## Funktionsweise

### Wie Metriken aggregiert werden

Die Darstellung richtet sich nach der Art der Metrik:

| Art | Beispiele | Aggregation | Chart |
|---|---|---|---|
| `sum` | Schritte, Strecken, Energie, Etagen, Nährstoffe, Wasser, Insulin | Summe des Tages | Balken |
| `measure` | Gewicht, Puls | Ø mit Min/Max | Linie + Band |
| `duration` | Achtsamkeit | Summe der Zeiträume | Balken |

Bei Wochen-/Monatsbündelung wird entsprechend summiert bzw. gemittelt (nicht summiert) — ein Ø-Puls über einen Monat bleibt ein Mittelwert.

Zeiten werden als Stunden und Minuten angezeigt (`7h 12m`), ab einem Tag nur noch als Stunden. Der CSV-Export enthält stattdessen die Rohwerte in Minuten.

### Was die Zahlen nicht sagen

**Mehrere Geräte, und warum die Health-App abweichen kann.** Zeichnen iPhone und Uhr denselben Weg auf, zählt er einmal. Je Viertelstunde nimmt das Plugin ein Gerät: das mit der höchsten Summe des Tages, oder ein anderes, das in dieser Viertelstunde mehr als doppelt so viel aufgezeichnet hat, zum Beispiel weil du die Uhr abgelegt hast. Das gilt für Schritte, Etagen, Strecken, Energie, Trainings-, Bewegungs- und Stehzeit, Rollstuhlschübe, Schwimmzüge und Tageslicht.

Die Health-App macht dasselbe mit einer Reihenfolge der Geräte, die du dort ändern kannst. Im Export steht diese Reihenfolge nicht, deshalb können die Zahlen leicht abweichen. Der Tab „Detail“ sagt es, wenn sich im Zeitraum Geräte überschnitten haben.

- Ein Eintrag über mehr als drei Stunden, zum Beispiel die Tagessumme einer App, zählt ganz oder gar nicht.
- Was du gegessen, getrunken oder eingenommen hast, wird immer vollständig zusammengezählt, auch wenn zwei Apps es eingetragen haben. Tragen zwei Apps dieselbe Mahlzeit ein, zählt sie doppelt.
- **Prozentwerte** wie die Sauerstoffsättigung speichert Apple als Anteil (`0.97`), das Plugin zeigt 97. Manche Apps schreiben selbst 97; das Plugin unterscheidet beides am höchsten Wert der App.
- Die Ringe sind nicht betroffen: Sie kommen aus den Tageswerten im Export.

### Schlaf

Schlaf wird nicht wie die übrigen Metriken aggregiert und erscheint als **zwei gleichrangige Werte**: „Schlaf" (tatsächlich geschlafene Zeit) und „Liegezeit".

Der Grund ist die Beschaffenheit der Daten: Apple exportiert für dieselbe Nacht mehrfach dieselbe Zeit — die Liegezeit umschließt die Schlafphasen darin, und mehrere Geräte (iPhone, Uhr, Fremd-Apps) beschreiben dieselbe Nacht parallel. Aufaddiert ergibt das unmögliche Werte. Überlappende Zeiträume werden deshalb **vereinigt statt summiert**: doppelt erfasste Zeit zählt einmal.

Eine Nacht gehört dem Tag, an dem man **aufwacht**. Schlaf, der ab 20:00 beginnt, zählt auf den Folgetag — sonst fielen die Nacht, die morgens endet, und die, die abends beginnt, auf denselben Kalendertag.

Wählt man im Detail-Bereich „Schlaf", erscheint unter dem Verlauf ein gestapelter Balken je Nacht — Tief-, Kern- und REM-Schlaf, wobei die Balkenhöhe weiterhin die Schlafdauer ist:

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/sleep-stages.png" width="820" alt="Die Sektion Schlafphasen: je Nacht ein gestapelter Balken über drei Monate, aufgeteilt in Tief-, Kern- und REM-Schlaf, mit Legende und der durchschnittlichen Wachzeit darunter">

Nächte aus der Zeit vor watchOS 9 tragen keine Aufschlüsselung. Sie bleiben neutral gefärbt, und sobald sie den Zeitraum dominieren, sagt eine Hinweiszeile das, statt das Grau raten zu lassen:

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/sleep-stages-unspecified.png" width="820" alt="Dieselbe Sektion über den gesamten Zeitraum: die ältere Hälfte der Nächte ist ein einzelner neutraler Block, die neuere ist in Phasen aufgeteilt, und eine Hinweiszeile nennt den Anteil ohne Aufschlüsselung">

## Datenschutz

Gesundheitsdaten sind besonders sensibel. Deshalb:

- **Das Plugin sendet nichts nach außen.** Es gibt keine Netzwerkaufrufe. Was darüber hinaus deinen Rechner verlässt, hängt von deiner Vault-Synchronisation ab (siehe unten).
- **`health-cache.json` enthält deine Gesundheitsdaten.** Ist dein Vault ein Git-Repository, trage `.obsidian/plugins/health-vitals/health-cache.json*` selbst in seine `.gitignore` ein; das Plugin ändert keine Ignorierlisten. Das Sternchen erfasst auch `health-cache.json.tmp` und `health-cache.json.prev`, die während des Speicherns ebenfalls Gesundheitsdaten enthalten und liegen bleiben können, wenn das Speichern scheitert. Die Export-Datei wird direkt aus dem Dateidialog gelesen und nicht ins Plugin-Verzeichnis kopiert.
- `isDesktopOnly: true` — der Import großer XML-Dateien ist nur auf dem Desktop sinnvoll.
- **Der Werte-Export im Detail-Tab schreibt in deinen Vault, aber nur wenn du auf „Speichern" klickst.** Es gibt dort eine ausklappbare Werte-Tabelle mit den Rohwerten der aktuellen Metrik und des aktuellen Zeitraums; ein Klick auf „Speichern" legt sie als `.md`- oder `.csv`-Datei in einem von dir gewählten Vault-Ordner ab (Ordnerfeld mit Autocomplete über deine bestehenden Ordner). Der Dateiname setzt sich aus Metrikname sowie erstem und letztem Zeitschlüssel der Tabelle zusammen. Existiert die Datei schon, wird sie **nie überschrieben** — stattdessen hängt das Plugin eine fortlaufende Nummer an (` 2`, ` 3`, …), bis ein freier Name gefunden ist. Diese Export-Dateien liegen danach wie jede andere Notiz in deinem Vault: wenn dein Vault synchronisiert oder versioniert wird, gilt das auch für sie.

Wenn du deinen Vault synchronisierst, liegt `health-cache.json` im Plugin-Ordner unter `.obsidian/` und wird je nach Sync-Konfiguration mitgenommen — das ist bewusst deine Entscheidung.

## Entwicklung

```bash
npm run dev        # esbuild watch
npm run build      # typecheck + production bundle → main.js
npm test           # vitest
npm run typecheck  # tsc --noEmit
npm run lint       # eslint (obsidianmd, type-checked)
npm run deploy     # build + copy nach $OBSIDIAN_PLUGIN_DIR
```

Der Code liegt als App in [obsidian-kit](https://git.jkaindl.de/jkaindl/obsidian-kit) und ist nach `src/vendor/kit-app/health-vitals/` vendort; eigen ist in diesem Repo nur `src/main.ts`. Er ist in eine **reine Kern-Schicht** (`core/` — Parser, Aggregation, Chart-Geometrie, ViewModels; ohne `obsidian`-Import, in Node testbar) und eine **Obsidian-Schicht** (`obsidian/` — View, SVG-Rendering, Dateizugriff) getrennt. Die Fachtests laufen in obsidian-kit. Konventionen und Architektur-Notizen: `AGENTS.md`.

**Hinweis für Beiträge:** Renderer-spezifisches Verhalten (SVG-DOM, `ItemView`, Web-Worker) ist in Node-Unit-Tests unsichtbar — Änderungen an der Obsidian-Schicht brauchen zusätzlich einen manuellen Test in echtem Obsidian.

## Dokumentation

- [Dokumentations-Index](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/README.md) (Englisch)
- [Getting started](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/getting-started.md) — vom Export auf dem iPhone zum ersten Dashboard
- [Troubleshooting](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/troubleshooting.md) — die Meldungen, die auftreten können, was sie bedeuten und was zu tun ist

## Lizenz

Copyright © 2026 Johannes Kaindl

Lizenziert unter der [GNU AGPL v3.0 oder später](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE). Die Dokumentation steht unter CC BY-SA 4.0, siehe [LICENSE-DOCS](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE-DOCS).
