// Plugin-Hülle: der ganze Code liegt in der App `health-vitals` von obsidian-kit (vendort nach `src/vendor/kit-app/health-vitals/`, `tools/kit-sync`).
import { Plugin } from "obsidian";
import { mountHealthVitals } from "./vendor/kit-app/health-vitals";

export default class HealthVitalsPlugin extends Plugin {
  async onload(): Promise<void> {
    await mountHealthVitals(this);
  }
}
