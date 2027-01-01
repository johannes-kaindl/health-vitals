// vendored from obsidian-kit@0.178.0, src/apps/health-vitals/core/aggregation-policy.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
export type Policy = "sum" | "measure" | "duration";
/** How the entries of a day become its value. `deviceSum` is a sum as well (the cache says `sum`), but what several devices recorded at the same time counts once. */
export type Rule = Policy | "deviceSum";

const QUANTITY = "HKQuantityTypeIdentifier";

/** Every quantity Apple itself adds up per day: marked “Cumulative” in HealthKit's `HKTypeIdentifiers.h` (iOS SDK, read 2026-12-25). All nutrients and all
 *  distances are cumulative, so the two families go by their prefix and a new one is right from the start. Every other quantity is a measured value. */
const NUTRIENT = `${QUANTITY}Dietary`;
const DISTANCE = `${QUANTITY}Distance`;

/** Sums that a device counts on its own while the body moves: phone, watch and an app record the same steps side by side. Per quarter of an hour only one of
 *  them counts (`day-sum`). */
const DEVICE_SUMS = new Set<string>([
  ...["StepCount", "FlightsClimbed", "ActiveEnergyBurned", "BasalEnergyBurned", "AppleExerciseTime", "AppleMoveTime", "AppleStandTime", "PushCount",
    "SwimmingStrokeCount", "TimeInDaylight", "NikeFuel"].map((name) => QUANTITY + name),
  // Kategorie-Typ, aber ein Zähler: der Aggregator macht aus "Stood" eine 1 (siehe STAND_HOUR_TYPE).
  "HKCategoryTypeIdentifierAppleStandHour",
]);

/** Sums made of single events. Two entries at the same time are two events (two glasses, two doses), so nothing is left out. */
const EVENT_SUMS = new Set<string>(["InsulinDelivery", "InhalerUsage", "NumberOfAlcoholicBeverages", "NumberOfTimesFallen"].map((name) => QUANTITY + name));

export function ruleFor(type: string): Rule {
  if (DEVICE_SUMS.has(type) || type.startsWith(DISTANCE)) return "deviceSum";
  if (EVENT_SUMS.has(type) || type.startsWith(NUTRIENT)) return "sum";
  if (type.startsWith("HKCategoryTypeIdentifier")) return "duration";
  return "measure";
}
