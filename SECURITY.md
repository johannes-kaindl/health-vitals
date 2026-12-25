# Security Policy

## Supported Versions

Security updates are provided for the most recently released version of Health Vitals. Older versions do not receive backported fixes; please update to the latest release.

## Reporting a Vulnerability

Please do **not** report security vulnerabilities through public issues. Report them privately by email to **code@jkaindl.de** (PGP-encrypted mail is welcome). You will receive a prompt acknowledgement and updates as the fix progresses.

## Data Handling / Scope

Health data is particularly sensitive. Health Vitals is a fully local plugin:

- **No network access.** The plugin makes no outbound requests. No telemetry, no analytics, no remote logging.
- **Reads the export file you pick** in the file dialog. The export itself is not copied into the vault.
- **The imported values are stored unencrypted** in `health-cache.json` in the plugin folder. If your vault is synced, backed up or in a git repository, this file goes along unless you exclude it. Use the pattern `health-cache.json*`: it also covers the temporary files `health-cache.json.tmp` and `health-cache.json.prev`, which can stay behind if saving fails.
- **Writes to notes only on your command:** daily values as `health_*` properties of an existing daily note, and value tables as new `.md` or `.csv` files. Existing properties and files are not overwritten.
- **The clipboard is used only when you press the copy button.**
- **Everything written into the vault can be read by every other installed plugin,** like any other note.

If you have questions about the plugin's data handling beyond what is described here, the same private contact applies.
