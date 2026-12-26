# Health Vitals

An Obsidian plugin that reads **Apple Health exports** and makes the data searchable and visualizable inside your vault.

[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE) [![Docs: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE-DOCS) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/health-vitals?label=release)](https://github.com/johannes-kaindl/health-vitals/releases) [![Obsidian](https://img.shields.io/badge/obsidian-1.16.2%2B%20·%20desktop%20only-purple)](https://obsidian.md)

> 🇬🇧 English · [🇩🇪 Deutsch](https://github.com/johannes-kaindl/health-vitals/blob/main/README.de.md)

No HealthKit access — Obsidian runs in Electron, and HealthKit is a native iOS/macOS API. This plugin works with the export file you send yourself from the Health app.

<p align="center"><img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/hero-clip.webp" width="800" alt="The Health Vitals overview with tiles for steps, resting heart rate and sleep; a click on Steps opens its bar chart over three months, then a click on 1Y switches the chart to one year"></p>

## Features

- Reads `Export.zip` or an unpacked `Export.xml` **as a stream** — several gigabytes without filling up memory. You can import a newer export at any time.
- **A dashboard with three tabs:** Overview (one tile per metric with a sparkline, favourites pinnable), Detail (time series with period presets and a value table), Workouts.
- Aggregation by kind of metric — sum, mean with min/max, or duration ([with limits](#what-the-numbers-do-not-tell-you)).
- **Sleep is merged, not summed**, so nights recorded twice don't add up to impossible values.
- **A walk recorded by phone and watch counts once**, not twice.
- **Sleep stages as a stacked bar** — deep, core and REM per night, with the bar height still being the time slept. Over longer periods a bar shows the average night rather than the sum. Nights from before watchOS 9 carry no breakdown and stay neutrally coloured, with a note when they dominate the period.
- Copy the value table to the clipboard, or write it as `.md`/`.csv` into a vault folder of your choice.
- Charts are hand-drawn SVG without a charting library and use nothing but Obsidian's own theme variables.
- Bilingual interface (German/English), following Obsidian's UI language.
- **No network calls** — the plugin sends nothing anywhere.

## Why

Apple's `Export.xml` easily reaches **several gigabytes** (2.6 GB with 5.7 million records in the test case). Ordinary XML parsers load all of it into memory and crash. This plugin parses **as a stream** (SAX-style, chunk by chunk) and stores nothing but compact daily aggregates — the cache built from 5.7 million records is ~2.7 MB.

## Requirements

- **Obsidian 1.16.2** or newer.
- **Desktop** — the plugin is `isDesktopOnly: true`; importing multi-gigabyte XML files only makes sense there.
- An **Apple Health export** (`Export.zip` or an unpacked `Export.xml`), created in the Health app on an iPhone. So an iPhone is only needed to produce the export, not to use the plugin.

## Install

**From the community store (recommended):** in Obsidian → *Settings* → *Community plugins* → *Browse* → search for **"Health Vitals"** → *Install* → *Enable*.

**Manual install:** download `main.js`, `manifest.json` and `styles.css` of the latest release from the [releases page](https://github.com/johannes-kaindl/health-vitals/releases), put them into `<vault>/.obsidian/plugins/health-vitals/`, then enable the plugin under *Settings* → *Community plugins*.

**From source:** clone the repository, run `npm install && npm run build`, then copy `main.js`, `manifest.json` and `styles.css` into the same folder.

## Usage

1. In the **Health app** (iPhone): Profile → *Export All Health Data* → move the resulting `Export.zip` to your computer.
2. In Obsidian: the **Health Vitals dashboard** ribbon icon (heart-pulse) (or the command palette → **"Health Vitals: Open dashboard"**).
3. Click **"Choose export"** in the dashboard and pick the `Export.zip` (or an unpacked `Export.xml`) in the file dialog. The plugin recognises the export by its content: The iPhone names the file inside in its own language, so `export.xml` or `eksport.xml` work as well.

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/import.png" width="820" alt="The dashboard before the first import: No data yet, a hint pointing to Profile then Export All Health Data in the Health app, and a Choose export button">

A large export takes a few minutes. Progress, current phase and a cancel button stay visible in the dashboard while it runs; the overview opens by itself afterwards.

The result is `health-cache.json` in the plugin directory: daily aggregates per metric plus a list of workouts.

The interface is bilingual (German/English) and follows Obsidian's UI language automatically — a German Obsidian shows German, anything else shows English. There is no separate setting for it.

### Importing a newer export

Press **Import new export** above the overview, or run the command **Import new export**, and pick the new file. The data on screen stays until the new import is complete. If you cancel, or the file is damaged, nothing changes, and **Back to the dashboard** takes you back.

Favourites and settings stay, they are stored separately. Two exports are not merged: afterwards you see what the new file holds.

After some updates the dashboard asks you to import your export again, because values are calculated differently and the stored result cannot be converted. The screen says what has changed.

### Dashboard

Command palette → **"Health Vitals: Open dashboard"** (or the ribbon icon). The dashboard loads `health-cache.json` **lazily** when opened, so vault startup stays untouched. Three tabs:

- **Overview** — above it, when you imported the export and how far its data goes. Then one tile per metric with a headline figure and a sparkline. Metrics can be pinned to the top as favourites with a star (this is remembered); the rest is grouped by category and collapsible.
- **Detail** — clicking a tile opens the time series: period presets 1M / 3M / 1Y / All, with the matching figures below. Long periods are bucketed automatically (days → weeks → months) to keep the chart readable. Below that, a value table with the underlying rows can be expanded; its contents can be copied to the clipboard or written as a Markdown or CSV file into a vault folder of your choice (see "Privacy").
- **Workouts** — workouts per month as bars, below them a summary of the latest month (count, distance, active energy), then the most recent sessions with type, date, duration, distance and active energy. A missing value shows as "—", for example the distance of a strength training session.

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/overview.png" width="820" alt="The Health Vitals dashboard in Obsidian: the activity rings Move, Exercise and Stand, below them favourite tiles for steps, resting heart rate and sleep with sparklines, then the expanded Activity category">

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/detail-chart.png" width="820" alt="Detail view of resting heart rate over three months: a line with a min/max band, labelled axes, dashed week starts, and average, minimum, maximum and last value below">

The value table below the chart expands on demand, and can be copied or written into the vault as Markdown or CSV:

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/values-export.png" width="820" alt="The expanded Values section: Copy and Save buttons, a Markdown/CSV switch, a folder field, and the first table rows with date, average, minimum and maximum">

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/workouts.png" width="820" alt="The Workouts tab: one bar per month, below the bars a summary of the latest month with count, distance and active energy, then a list of recent sessions with type, date, duration, distance and active energy; a strength training session shows a dash for distance">

Charts are hand-drawn SVG without a charting library and use nothing but Obsidian's theme variables — so they adapt to any theme (light/dark/community).

### Comparing two metrics

In the Detail tab, *Compare with* adds a second metric to the chart — for example resting heart rate over your steps. The second series is a dashed line with square markers on its own axis at the right, because the units rarely match; the legend says which line belongs to which axis. A gap in the second series stays a gap.

### Activity rings

If your export carries activity summaries, the Overview starts with the three rings of the latest day — Move, Exercise, Stand — each with its goal, and on how many of the last 30 days with rings you closed all three. Value, goal and percentage are written out next to the ring.

### Charts inside your notes

A `health-vitals` code block puts a chart, the key figures or the value table of one metric next to the text that explains it:

````
```health-vitals
metric: StepCount
range: 3M
```
````

| Key | Values | Default |
|---|---|---|
| `metric` | a short name such as `StepCount`, `HeartRate`, `SleepAsleep`, or the full Apple identifier (required) | — |
| `range` | `1M`, `3M`, `1Y`, `all` | `3M` |
| `rollup` | `day`, `week`, `month` | follows the range |
| `kind` | `chart`, `value`, `table` | `chart` |

A mistake shows up as a readable line inside the block (no data imported yet, unknown metric, unknown range), not as a pop-up. After you import a new export, open notes update by themselves.

### Values in your daily note

The command **Write values to today's daily note** copies today's values into the properties of the daily note: `health_steps`, `health_sleep_h`, `health_resting_hr`, `health_hrv_ms`, `health_active_kcal` — so Bases and Dataview can combine them with the rest of your vault. It runs only when you start it, never after an import. It writes only these `health_*` properties and never overwrites one that is already there (a value you corrected by hand stays), it does not create the note, and it leaves the text of the note alone. The note's folder and name come from the core *Daily notes* plugin. The export has to contain today's date; an export that ends last week has nothing to write. A note that is not saved as UTF-8, or whose frontmatter Obsidian cannot read, stays as it is, and a message says why.

Values written with version 0.14.4 or earlier are not corrected. If you wear a watch and carry your phone, `health_steps` and `health_active_kcal` may be too high there. To correct a day, import your export again, delete these two properties from the note and write the values again: for today with the command, for an earlier day on the [command line](#command-line) with `health-vitals:daily-write` and `day=`.

### Access outside the vault

This plugin reads **one file outside your vault**: the health export you pick in the file dialog. That is necessary because an Apple Health export is several gigabytes and does not belong in a vault. That export file is only ever read — it is never written, moved or sent anywhere. The data derived from it lands as `health-cache.json` in the plugin directory on your machine, together with the name of the file you picked and the time of the import.

Separately, the Detail tab can write value tables **inside** the vault as files on request — that is not access outside the vault, but an ordinary write into a folder you chose. Details under "Privacy".

## Command line

The plugin adds commands to Obsidian's command line interface (it has to be switched on in Obsidian's general settings). The commands need Obsidian 1.12.2 or newer (the plugin needs 1.16.2 anyway), work against the running desktop app and answer in English; add `format=json` for scripts. In a vault that is not the default vault, only `vault=<name>` as the first argument reaches them; without it the CLI answers `Error: Command … not found`. The exit code of the CLI is 0 even for an error and stderr stays empty, so read `ok` in the JSON answer; `obsidian-shell run` turns such an answer into exit 20.

| Command | Parameters | What it does |
|---|---|---|
| `health-vitals:status` | | Lists the commands, the export and daily note settings and, once the imported data has been read, its counts and date range. No health values. |
| `health-vitals:metrics` | `category=` (`activity`, `heart`, `body`, `sleep`, `nutrition`, `other`), `favorites`, `limit=` (default 20, at most 1000) | Reads: the metrics with their headline value over the whole period, favorites first |
| `health-vitals:detail` | `metric=` (required, identifier or short form such as `StepCount`), `range=` (`1M`, `3M`, `1Y`, `all`; default `3M`), `limit=` (rows, default 14, at most 1000) | Reads: the figures of one metric and the newest rows of its value table |
| `health-vitals:workouts` | `limit=` (workouts, default 10), `months=` (monthly sums, default 6); both at most 1000 | Reads: the newest workouts and monthly sums |
| `health-vitals:activity` | `limit=` (days, default 14, at most 1000) | Reads: the activity rings of the newest days (move, exercise, stand, each with the goal of that day) |
| `health-vitals:sleep-stages` | `range=` (`1M`, `3M`, `1Y`, `all`; default `3M`), `limit=` (rows, default 14, at most 1000) | Reads: average minutes per night of each sleep stage over the range |
| `health-vitals:daily-write` | exactly one of `path=`, `file=` (the daily note of the day); `day=<YYYY-MM-DD>` (default today); `dry-run` | Adds the missing `health_*` fields of that day to the frontmatter of the daily note |
| `health-vitals:favorite` | `metric=` (required), `state=` (`on`, `off`; required), `dry-run` | Sets or removes a metric as a favorite of the dashboard. Changes only the plugin's settings, no note. |

The answers carry your health data: whatever calls these commands (a terminal, a script, an agent) sees it and may keep it in a log. Every list is cut to a limit for that reason. The import has no command here: the plugin reads an export only through the file dialog in Obsidian.

The values below are invented.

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

- `daily-write` only writes the daily note of the day, as the core plugin "Daily notes" names it. It never creates the note and never changes a field that is there; when nothing is missing it answers `unchanged` and does not open the note for writing. The command in the app writes the same way: only the missing `health_*` lines are added, every other line of the note stays as it is, including lists written as `[a, b]` and YAML comments. A frontmatter block that Obsidian cannot read is left untouched and reported, and so is a note that is not saved as UTF-8.
- `status` reads no file. Until the dashboard, a code block or another command has read the imported data since Obsidian started, it shows `cache: not-read`.

## Configuration

The settings tab (*Settings → Health Vitals*) has a Help row and the two export settings; the rest you set where it takes effect — in the dashboard:

| Setting | Where | Meaning |
|---|---|---|
| Favourites | Star on a tile (Overview) | Pinned metrics sit at the top |
| Collapsed state | Category groups (Overview) | Which groups stay open |
| Export folder | Settings tab, or Detail tab (folder field with autocomplete) | Target folder of the value table |
| Export format | Settings tab, or Detail tab | `.md` or `.csv` |

That is stored in `data.json` in the plugin folder, separately from the imported data, so a new import does not change it. If that file is damaged, the plugin does not start and a notice says what to do, see [Troubleshooting](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/troubleshooting.md#health-vitals-has-not-started). The interface language is deliberately not a setting: it follows Obsidian.

### Changing the sleep-stage colours

The chart takes its colours from your theme's own variables, so it already follows any theme you install. If you want different ones anyway — colour vision differences are individual, and no default fits everyone — a **CSS snippet** does it without a settings tab (*Settings → Appearance → CSS snippets*):

```css
/* Every stage takes one rule: `fill` colours the bar segment, `background-color` the
   swatch in the legend. Setting only one of them makes the legend lie. */
.ah-stage-deep        { fill: var(--color-purple); background-color: var(--color-purple); }
.ah-stage-core        { fill: var(--color-blue);   background-color: var(--color-blue); }
.ah-stage-rem         { fill: var(--color-pink);   background-color: var(--color-pink); }
.ah-stage-unspecified { fill: var(--text-muted);   background-color: var(--text-muted); }
```

One thing worth knowing when you pick: the accent colours of a theme (`--color-*`) owe you no contrast against the background — they are made for lines and highlights. On a light theme several of them land near 2:1, where WCAG asks for 3:1 on meaningful areas. Mixing an accent with the text colour keeps the hue and buys the contrast, which is what the default for "core" does: `color-mix(in srgb, var(--color-cyan) 75%, var(--text-normal))`.

## How it works

### How metrics are aggregated

The presentation follows the kind of metric:

| Kind | Examples | Aggregation | Chart |
|---|---|---|---|
| `sum` | Steps, distances, energy, flights climbed, nutrients, water, insulin | Total of the day | Bars |
| `measure` | Weight, heart rate | Mean with min/max | Line + band |
| `duration` | Mindfulness | Sum of intervals | Bars |

Weekly/monthly bucketing sums or averages accordingly (not sums) — a mean heart rate over a month stays a mean.

Durations are shown as hours and minutes (`7h 12m`), and as hours only beyond a day. The CSV export instead contains the raw values in minutes.

### What the numbers do not tell you

**Several devices, and why the Health app may differ.** If your iPhone and your watch record the same walk, it counts once. For each quarter of an hour the plugin takes one device: the one with the highest total of that day, or another one that recorded more than twice as much in that quarter, for example because you took the watch off. This applies to steps, flights, distances, energy, exercise, move and stand time, pushes, strokes and daylight.

The Health app does the same with an order of devices that you can change there. The export does not contain that order, so the numbers can differ slightly. The Detail tab says so when devices overlapped in the range.

- An entry longer than three hours, such as the total of a day written by an app, counts whole or not at all.
- What you ate, drank or took is always added up in full, also when two apps wrote it. If two apps log the same meal, it counts twice.
- **Percentages** such as oxygen saturation are stored as a share by Apple (`0.97`) and shown as 97. Some apps write 97 themselves; the plugin tells the two apart by the highest value of the app.
- The rings are not affected: they come from the daily summaries in the export.

### Sleep

Sleep is not aggregated like the other metrics and appears as **two equally ranked values**: "Sleep" (time actually slept) and "Time in bed".

The reason lies in the data: Apple exports the same time several times over for the same night — time in bed encloses the sleep stages within it, and several devices (iPhone, watch, third-party apps) describe the same night in parallel. Added up, that yields impossible values. Overlapping intervals are therefore **merged rather than summed**: time recorded twice counts once.

A night belongs to the day you **wake up** on. Sleep starting from 20:00 counts towards the following day — otherwise the night that ends in the morning and the one that begins in the evening would fall on the same calendar day.

Picking "Sleep" in the Detail tab adds a stacked bar per night below the time series — deep, core and REM, with the bar height still being the time slept:

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/sleep-stages.png" width="820" alt="The Sleep stages section: one stacked bar per night over three months, split into deep, core and REM, with a legend and the average awake time below">

Nights recorded before watchOS 9 carry no breakdown. They stay neutrally coloured, and once they make up more than half of the period, a note says so rather than leaving the grey to be guessed at:

<img src="https://raw.githubusercontent.com/johannes-kaindl/health-vitals/main/docs/images/sleep-stages-unspecified.png" width="820" alt="The same section over the full period: the older half of the nights is a single neutral grey block, the newer half is split into stages, and a note states that 54 percent of nights carry no breakdown">

## Privacy

Health data is particularly sensitive. Therefore:

- **The plugin sends nothing anywhere.** There are no network calls. What else leaves your machine is up to your vault sync (see below).
- **`health-cache.json` holds your health data.** If your vault is a git repository, add `.obsidian/plugins/health-vitals/health-cache.json*` to its `.gitignore` yourself; the plugin does not change ignore lists. The asterisk also covers `health-cache.json.tmp` and `health-cache.json.prev`, which hold health data too while the plugin saves and can stay behind if saving fails. The export file is read straight from the file dialog and not copied into the plugin directory.
- `isDesktopOnly: true` — importing large XML files only makes sense on the desktop.
- **The value export in the Detail tab writes into your vault, but only when you click "Save".** There is an expandable value table there with the raw values of the current metric and period; clicking "Save" puts them as a `.md` or `.csv` file into a vault folder you chose (folder field with autocomplete over your existing folders). The file name is composed of the metric name plus the first and last time key of the table. If the file already exists, it is **never overwritten** — the plugin appends a running number instead (` 2`, ` 3`, …) until it finds a free name. These export files then sit in your vault like any other note: if your vault is synced or versioned, so are they.

If you sync your vault, `health-cache.json` sits in the plugin folder under `.obsidian/` and comes along depending on your sync configuration — deliberately your decision.

## Development

```bash
npm run dev        # esbuild watch
npm run build      # typecheck + production bundle → main.js
npm test           # vitest
npm run typecheck  # tsc --noEmit
npm run lint       # eslint (obsidianmd, type-checked)
npm run deploy     # build + copy to $OBSIDIAN_PLUGIN_DIR
```

The code lives as an app in [obsidian-kit](https://git.jkaindl.de/jkaindl/obsidian-kit) and is vendored into `src/vendor/kit-app/health-vitals/`; the only file of this repository's own source is `src/main.ts`. It is split into a **pure core layer** (`core/` — parser, aggregation, chart geometry, view models; no `obsidian` import, testable in Node) and an **Obsidian layer** (`obsidian/` — view, SVG rendering, file access). Its tests run in obsidian-kit. Conventions and architecture notes: `AGENTS.md`.

**Note for contributors:** renderer-specific behaviour (SVG DOM, `ItemView`, web workers) is invisible to Node unit tests — changes to the Obsidian layer need a manual test in real Obsidian on top.

## Documentation

- [Documentation index](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/README.md)
- [Getting started](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/getting-started.md) — from the export on the iPhone to your first dashboard
- [Troubleshooting](https://github.com/johannes-kaindl/health-vitals/blob/main/docs/troubleshooting.md) — the messages you may see, what they mean and what to do

## License

Copyright © 2026 Johannes Kaindl

Licensed under the [GNU AGPL v3.0 or later](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE). The documentation is licensed CC BY-SA 4.0, see [LICENSE-DOCS](https://github.com/johannes-kaindl/health-vitals/blob/main/LICENSE-DOCS).
