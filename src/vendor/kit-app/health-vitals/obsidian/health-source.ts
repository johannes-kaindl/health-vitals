// vendored from obsidian-kit@0.178.0, src/apps/health-vitals/obsidian/health-source.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Unzip, UnzipInflate } from "fflate";
import { t } from "../../../kit/i18n";

/** The export is told by what is in it, not by its name: the iPhone names the file in its own language (`Export.xml`, `export.xml`, `eksport.xml`). */
const EXPORT_START = /<!DOCTYPE\s+HealthData\b|<HealthData[\s/>]/;
const FIRST_TAG = /<[A-Za-z][\w:.-]*[\s/>]/;
/** How much of an entry is read to tell what it is; an export says so in its first line. */
const HEAD_LIMIT = 65_536;

/** Entries of the zip worth opening. The clinical document next to the export (`…_cda.xml`) is large and never the export. */
function mayBeExport(name: string): boolean {
  return /\.xml$/i.test(name) && !/cda\.xml$/i.test(name);
}

/** Text of the export: a zip is unpacked as a stream, anything else is read as it is. The first two bytes decide, not the ending of the name. */
export async function* openImportSource(file: File): AsyncGenerator<string> {
  const [p, k] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  yield* p === 0x50 && k === 0x4b ? readZip(file) : readXml(file);
}

async function* readXml(file: File): AsyncIterable<string> {
  const decoder = new TextDecoder("utf-8");
  const reader = file.stream().getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      // stream: true hält Mehrbyte-Zeichen über Chunk-Grenzen hinweg zusammen.
      yield decoder.decode(value, { stream: true });
    }
    const tail = decoder.decode();
    if (tail) yield tail;
  } finally {
    reader.releaseLock();
  }
}

async function* readZip(file: File): AsyncIterable<string> {
  let pending: string[] = [];
  let found = false;
  let damaged = false;

  const unzip = new Unzip((entry) => {
    if (found || !mayBeExport(entry.name)) return; // GPX u.a. gar nicht erst starten
    const decoder = new TextDecoder("utf-8");
    let kind: "unknown" | "export" | "other" = "unknown";
    let head = "";
    entry.ondata = (err, data, final): void => {
      if (err) { damaged = true; return; }
      if (kind === "other") return;
      const text = decoder.decode(data, { stream: !final });
      if (kind === "export") { if (text) pending.push(text); return; }
      head += text;
      if (EXPORT_START.test(head)) {
        kind = "export";
        found = true;
        pending.push(head);
      } else if (FIRST_TAG.test(head) || head.length > HEAD_LIMIT) {
        kind = "other";
      } else return;
      head = "";
    };
    entry.start();
  });
  // Synchroner Inflate (NICHT AsyncUnzipInflate): fflates Async-Variante spawnt einen
  // Web-Worker, den Obsidians Electron-Renderer nicht erlaubt ("Failed to construct
  // 'Worker'"). Backpressure entsteht hier natürlich — wir lesen den nächsten Chunk
  // erst, wenn der Consumer die vorigen abgeholt hat.
  unzip.register(UnzipInflate);
  // fflate says "invalid zip data" or "unexpected EOF", as a throw or through `ondata`; both mean the same to the person at the file.
  const push = (bytes: Uint8Array, final: boolean): void => {
    try { unzip.push(bytes, final); } catch { damaged = true; }
    if (damaged) throw new Error(t("error.zipDamaged"));
  };

  const reader = file.stream().getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      push(value, false);
      if (pending.length) { const out = pending; pending = []; yield* out; }
    }
    push(new Uint8Array(0), true);
    if (pending.length) yield* pending;
    if (!found) throw new Error(t("error.exportNotFound"));
  } finally {
    reader.releaseLock();
  }
}
