// vendored from obsidian-kit@0.171.0, src/apps/health-vitals/core/serialize.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/**
 * Serialisierung von Kopf + Zeilen in die beiden Exportformate.
 * Der Markdown-Teil kommt aus code-kit `markdown-table` (vorher eigene Kopie, ursprünglich aus
 * `vault-rag/src/reformat_mechanical.ts`); der CSV-Teil ebenso aus `csv`.
 */
import { toCsv as writeCsv } from "../../../kit/csv";
import { renderMarkdownTable } from "../../../kit/markdown-table";

export function toMarkdownTable(headers: string[], rows: string[][]): string {
  return renderMarkdownTable(headers, rows);
}

/** CSV aus code-kit `csv`. Zeilenende `\n` statt `\r\n`: Ziel ist ein Obsidian-Vault, und jede gängige
 *  Tabellenkalkulation liest beides. Zellen, die eine Tabellenkalkulation als Formel ausführte, bekommen ein `'`. */
export function toCsv(headers: string[], rows: string[][]): string {
  return writeCsv(headers, rows, { eol: "\n" });
}
