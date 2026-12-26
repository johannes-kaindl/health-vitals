---
plugin: health-vitals
bereich: how-to
summary: "Each entry starts with what you see — the wording is the plugin's own English text (a German Obsidian shows the German equivalents) — then the cause and what to do."
---

# Troubleshooting

Each entry starts with what you see — the wording is the plugin's own English text (a German Obsidian shows the German equivalents) — then the cause and what to do. If yours is not here, see [Getting help](#getting-help).

## Health Vitals has not started

> Health Vitals has not started, because its settings file cannot be read (.obsidian/plugins/health-vitals/data.json). This way the file stays as it is. Restore it from a backup or from the version history of Obsidian Sync, and Health Vitals starts by itself. Or start over: the damaged file is kept under another name, and your synced devices get the new settings too. Your favorites are stored in the same file and are gone after that. The command “Health Vitals: Check settings file” shows this notice again.

**Cause:** `data.json` in the plugin folder is damaged or only half synced. It holds your favourites, the export settings and which sections are open. As long as it cannot be read, the dashboard, the settings tab and the other commands are missing, and `health-vitals` code blocks show only their text. Your imported health data is in another file, `health-cache.json`, and is not affected.

**Fix:** let the sync finish or restore `data.json` from a backup; the plugin then starts by itself. Without a good copy, press **Start over with default settings** in the notice. The damaged file stays in the plugin folder, its name then starts with `data-unreadable-`. If you closed the notice, run **Health Vitals: Check settings file** from the command palette.

## Settings were not saved or were replaced

> Health Vitals: The settings could not be saved (.obsidian/plugins/health-vitals/data.json). Your latest change is lost when Obsidian closes. Check the free disk space and whether the file is write-protected.

> Health Vitals: The settings file has been locked for a minute (.obsidian/plugins/health-vitals/data.json), so it is unclear whether your latest change was saved. Another program may be using the file.

> Health Vitals: Settings have arrived from another device and replaced your latest change on this device. Please make it again.

**Cause:** a favourite, an export setting or an opened section is saved in `data.json`. The first two messages mean that the plugin could not write this file or could not check it. The third one means that a sync brought in newer settings before your change was saved.

**Fix:** for the first two messages, free some disk space, remove the write protection or close the program that uses the file. The dashboard still shows your change, but only until Obsidian closes. Change something once more, for example switch a favourite off and on again, and the plugin saves all settings. For the third message, make your last change again.

## Import failed

The dashboard shows **Import failed** with the reason and a **Try again** button. The data of your last import stays, and **Back to the dashboard** takes you back to it.

| Reason | What to do |
|---|---|
| There is no Apple Health export in this zip. | The zip belongs to another app. Pick the one that the Health app created (*Profile → Export All Health Data*). |
| This file is not an Apple Health export. | Pick the `Export.zip`, or the unpacked `.xml` file with your data. The file `export_cda.xml` next to it is not the right one. |
| The zip file is damaged or incomplete. Copy it from your iPhone again. | The transfer was probably interrupted. Copy the file again and compare its size with the original. |
| The export is incomplete: its end is missing. Copy the file from your iPhone again or create a new export. | As above. If a fresh copy is incomplete too, create a new export in the Health app. |
| This export contains no health data. | Create a new export in the Health app. |

Any other text usually means that the file could not be read or the result could not be saved, for example on a full disk. Free some space and press **Try again**.

## Days, metrics or workouts are missing

You see no error, but the dashboard shows less than the Health app.

**Cause:** the dashboard shows what was in the export when you created it, so newer days are missing until you import a newer one. The line above the overview says how far the data goes.

**Fix:** create a new export in the Health app, then press **Import new export** above the overview.

## The numbers differ from the Health app

> Several devices recorded this at the same time. Per quarter of an hour, one of them counts. The Health app may show a slightly different number, because the export does not say which device it prefers.

**Cause:** this is a note, not an error. The [README](https://github.com/johannes-kaindl/health-vitals/blob/main/README.md#what-the-numbers-do-not-tell-you) explains how the plugin chooses the device.

**Fix:** none.

## Import canceled

> Import canceled — No data was saved.

**Cause:** you pressed **Cancel** while the import was running.

**Fix:** none needed. Press **Choose export** to start again.

## The dashboard says "No data yet"

> No data yet — Export your data in the Health app (Profile → Export All Health Data) and pick the resulting file here.

**Cause:** there is no import yet, or `health-cache.json` in the plugin folder is missing or damaged. It can be missing because your sync leaves it out: it is part of the plugin folder, not of your notes.

**Fix:** press **Choose export** and import your export on this device.

## Please import your export again

> Please import your export again

> Health Vitals: the cached analysis is from an older version and needs to be recalculated. Please run the import again.

**Cause:** after an update the plugin calculates some values differently, and the stored result cannot be converted. The dashboard says which values are affected. Your Health export is not affected.

**Fix:** press **Choose export** and pick your export file. Values in your daily notes and tables that you saved stay as they are, see [Values in your daily note](https://github.com/johannes-kaindl/health-vitals/blob/main/README.md#values-in-your-daily-note).

## No metrics in the import

> No metrics in the import.

**Cause:** the export holds only workouts or activity rings.

**Fix:** create a new export in the Health app and import it with **Import new export**.

## No data in this range

> No data in this range.

**Cause:** the metric has no values in the period you selected (1M, 3M, 1Y).

**Fix:** switch the period to **All**, or pick another metric. The message "Pick a metric in the overview." appears when no tile was opened yet.

## Nights in grey, "no sleep stages"

> In 54% of nights in this period the device recorded no sleep stages.

**Cause:** this is a note, not an error. Nights recorded before watchOS 9, or with devices that do not track stages, carry no breakdown into deep, core and REM; they stay neutrally coloured.

**Fix:** none. Choose a shorter period to see only the nights that have stages.

## The daily note stays unchanged

The command **Write values to today's daily note** says in a notice what it did. If it wrote nothing, the notice is one of these:

| Notice | What to do |
|---|---|
| No imported data yet. Import your Health export in the dashboard first. | Open the dashboard and import your export. |
| The imported export has no values for … | The export holds none of the five values for today, usually because it ends earlier. Create a new one and import it with **Import new export** above the overview. |
| No daily note at …. Create it first; this command does not create notes. | Create today's note, then run the command again. Folder and name come from the core plugin *Daily notes*. |
| … already has all health values; nothing changed. | Nothing. Values that are there are never overwritten. To get a new value, delete the property and run the command again. |
| The frontmatter of … cannot be read; nothing was written. Repair the block first. | Correct the properties block at the top of the note. |
| Could not write to the daily note: “…” is not saved as UTF-8; nothing was written, because its special characters would be lost. Save the file as UTF-8 in another editor. | Convert the file to UTF-8 in a text editor, then run the command again. |
| Could not write to the daily note: … | The reason follows after the colon. |

## Copying or saving the values failed

> Copy failed

> Save failed: …

**Cause:** *Copy failed* — the system clipboard was not available. *Save failed* — the file could not be written into the folder you typed, the reason follows after the colon (for example an invalid folder name).

**Fix:** for *Save*, pick an existing vault folder in the folder field (it suggests your folders as you type) and try again. An existing file is never overwritten; the plugin appends ` 2`, ` 3` and so on.

## Getting help

Still stuck? [Open an issue](https://github.com/johannes-kaindl/health-vitals/issues) with your Obsidian version, the plugin version (*Settings* → *Community plugins*) and what you expected to happen. Do not attach your health export or `health-cache.json` — describe the problem instead.
