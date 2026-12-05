// Verdrahtung der Plugin-Hülle: die Klasse ruft die App, und die styles.css ist die erzeugte Fassung der vendorten CSS-Konstanten. Die Fachtests laufen in obsidian-kit (`tests/apps/health-vitals/`).
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { findVendoredCss, missingKitCss } from "./vendor/kit/kit-css";
import HealthVitalsPlugin from "../src/main";
import * as app from "../src/vendor/kit-app/health-vitals";
import { buildStyles } from "../scripts/build-styles.mjs";

vi.mock("../src/vendor/kit-app/health-vitals", async (original) => ({ ...(await original<typeof app>()), mountHealthVitals: vi.fn() }));

describe("Plugin-Hülle", () => {
  it("onload ruft mountHealthVitals mit dem Plugin", async () => {
    const plugin = Object.create(HealthVitalsPlugin.prototype) as HealthVitalsPlugin;
    await plugin.onload();
    expect(app.mountHealthVitals).toHaveBeenCalledWith(plugin);
  });
});

describe("styles.css", () => {
  const css = readFileSync("styles.css", "utf8");
  it("ist die erzeugte Fassung (nach jedem Neu-Vendoring: npm run styles)", () => {
    expect(css).toBe(buildStyles());
  });
  it("trägt jede *_CSS-Konstante der vendorten Bausteine wortgleich, ohne Einsetzungs-Rest", () => {
    const dir = "src/vendor/kit-obsidian";
    expect(findVendoredCss(dir).length).toBeGreaterThan(0);
    expect(missingKitCss(dir, css)).toEqual([]);
    expect(css).not.toContain("${");
  });
});
