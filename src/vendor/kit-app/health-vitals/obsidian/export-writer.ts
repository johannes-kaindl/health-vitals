// vendored from obsidian-kit@0.126.0, src/apps/health-vitals/obsidian/export-writer.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { App } from "obsidian";
import { sanitizeBase } from "../core/export-path";
import { joinVaultPath, normalizeVaultDir } from "../../../kit/vault-path";
import { ensureVaultFolder } from "../../../kit-obsidian/vault-folder";

/**
 * Schreibt den Export ins Vault und gibt den tatsächlich benutzten Pfad zurück.
 * Zählweise übernommen aus `obsidian-paperize/src/obsidian/output.ts`
 * (resolveVersionedOutputPath).
 *
 * Es wird NIE überschrieben: Ein Export ist eine Momentaufnahme, und ein zweiter
 * Export desselben Zeitraums darf den ersten nicht stillschweigend ersetzen.
 * Die Schleife terminiert, weil jeder Durchlauf einen anderen Namen erzeugt.
 */
export async function writeExport(
  app: App, folder: string, baseName: string, ext: string, content: string,
): Promise<string> {
  const adapter = app.vault.adapter;
  // `dir` wird gleich fuer exists/mkdir gebraucht; joinVaultPath normalisiert daneben
  // selbst — die frueher hier inline getragene Rechnung steht jetzt einmal im Kit-Modul.
  // Ordner samt Eltern über den Kit-Baustein (Vault-Ebene: der Index kennt ihn sofort; Schreibung, die auf der Platte steht).
  const made = await ensureVaultFolder(app, normalizeVaultDir(folder));
  if (!made.ok) throw new Error(made.message);
  const dir = made.path;

  const safe = sanitizeBase(baseName);
  let path = joinVaultPath(dir, `${safe}.${ext}`);
  let n = 2;
  while (await adapter.exists(path)) {
    path = joinVaultPath(dir, `${safe} ${n}.${ext}`);
    n++;
  }
  await adapter.write(path, content);
  return path;
}
