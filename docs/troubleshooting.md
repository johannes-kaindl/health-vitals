---
plugin: health-vitals
bereich: how-to
summary: "Each entry starts with what you see — the wording is the plugin's own English text (a German Obsidian shows the German equivalents) — then the cause and what to do."
---

# Troubleshooting

Each entry starts with what you see — the wording is the plugin's own English text (a German Obsidian shows the German equivalents) — then the cause and what to do. If yours is not here, see [Getting help](#getting-help).

## Health Vitals has not started

> Health Vitals has not started, because its settings file cannot be read (.obsidian/plugins/health-vitals/data.json). This way the file stays as it is. Restore it from a backup or from the version history of Obsidian Sync, and Health Vitals starts by itself. Or start over: the damaged file is kept under another name, and your synced devices get the new settings too. The command “Health Vitals: Check settings file” shows this notice again.

**Cause:** `data.json` in the plugin folder is damaged or only half synced. It holds your favourites, the export settings and which sections are open. As long as it cannot be read, the dashboard, the settings tab and the other commands are missing, and `health-vitals` code blocks show only their text. Your imported health data is in another file, `health-cache.json`, and is not affected.

**Fix:** let the sync finish or restore `data.json` from a backup; the plugin then starts by itself. Without a good copy, press **Start over with default settings** in the notice. The damaged file stays in the plugin folder, its name then starts with `data-unreadable-`. If you closed the notice, run **Health Vitals: Check settings file** from the command palette.

## Settings were not saved or were replaced

> Health Vitals: The settings could not be saved (.obsidian/plugins/health-vitals/data.json). Your latest change is lost when Obsidian closes. Check the free disk space and whether the file is write-protected.

> Health Vitals: The settings file has been locked for a minute (.obsidian/plugins/health-vitals/data.json), so it is unclear whether your latest change was saved. Another program may be using the file.

> Health Vitals: Settings have arrived from another device and replaced your latest change on this device. Please make it again.

**Cause:** a favourite, an export setting or an opened section is saved in `data.json`. The first two messages mean that the plugin could not write this file or could not check it. The third one means that a sync brought in newer settings before your change was saved.

**Fix:** for the first two messages, free some disk space, remove the write protection or close the program that uses the file. The dashboard still shows your change, but only until Obsidian closes. Change something once more, for example switch a favourite off and on again, and the plugin saves all settings. For the third message, make your last change again.

## Export.xml not found in the zip

> Import failed — Export.xml not found in the zip

The dashboard shows **Import failed** with this message and a **Try again** button.

**Cause:** the zip you picked contains no file named exactly `Export.xml`. Either it is not the Health export, for example a zip of another app, or the file in it has another name. Upper and lower case count: `export.xml` is not found. The folder inside the zip does not matter.

**Fix:** press **Try again** and pick the zip that the Health app created (*Profile → Export All Health Data*). If the message stays, unpack the zip and pick the `Export.xml` or `export.xml` in it directly. Upper and lower case do not matter then.

## Import failed

> Import failed

**Cause:** the reason is shown under the heading. *invalid zip data* means that the `.zip` is damaged or cut off, for example because the transfer from the iPhone was interrupted. Any other text usually means that the file could not be read or the result could not be saved, for example on a full disk.

**Fix:** copy the export from the iPhone again, make sure the file size matches, and press **Try again**. For a full disk, free some space first. A failed import does not change data that was imported before. If you deleted `health-cache.json` for a newer export, the dashboard stays empty until an import succeeds.

A cut-off `.xml` file does not lead to this message, see [Days, metrics or workouts are missing](#days-metrics-or-workouts-are-missing).

## Days, metrics or workouts are missing

You see no error, but the dashboard shows less than the Health app.

**Cause:** the dashboard shows what was in the export when you created it, so newer days are missing until you import a newer one. Or you picked an unpacked `Export.xml` that was cut off, for example by an interrupted transfer. The plugin reads such a file up to the cut and reports nothing. A `.zip` that was cut off leads to [Import failed](#import-failed) instead.

**Fix:** create a new export in the Health app. For an unpacked file, compare its size with the original, or use the `.zip`. Then import again, see [There is no "Choose export" button](#there-is-no-choose-export-button).

## There is no "Choose export" button

**Cause:** the import button only appears as long as there is no imported data. After that the dashboard shows its three tabs. This also applies if the import contained nothing usable.

**Fix:** close the dashboard tab and delete `health-cache.json` in `<vault>/.obsidian/plugins/health-vitals/` (and `health-cache.json.prev`, if it is there). Open the dashboard again: it says **No data yet** and shows **Choose export**. Your favourites and settings stay. The values imported so far are deleted with the file, so keep the old export until the new import is done.

## Import canceled

> Import canceled — No data was saved.

**Cause:** you pressed **Cancel** while the import was running.

**Fix:** none needed. Press **Choose export** to start again.

## The dashboard says "No data yet"

> No data yet — Export your data in the Health app (Profile → Export All Health Data) and pick the resulting file here.

**Cause:** there is no import yet, or `health-cache.json` in the plugin folder is missing or damaged. It can be missing because your sync leaves it out: it is part of the plugin folder, not of your notes.

**Fix:** press **Choose export** and import your export on this device.

## The cached analysis is from an older version

> Health Vitals: the cached analysis is from an older version and needs to be recalculated. Please run the import again.

**Cause:** after an update the plugin changed what it stores per day. Data that is missing in the old cache cannot be reconstructed, so the plugin discards it instead of showing wrong numbers. Your Health export is not affected.

**Fix:** run the import again with your export file (**Choose export**).

## No metrics in the import

> No metrics in the import.

**Cause:** the file was read, but it holds no health records. It is empty, cut off near the beginning, or another `.xml` file.

**Fix:** create a new export in the Health app and import it, see [There is no "Choose export" button](#there-is-no-choose-export-button).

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
| The imported export has no values for … | The export holds none of the five values for today, usually because it ends earlier. Create a new one and [import it](#there-is-no-choose-export-button). |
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
