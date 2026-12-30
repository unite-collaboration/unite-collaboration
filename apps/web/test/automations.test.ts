import {
  automationOccasions,
  automationTypes,
  type EntityDataByType,
  type EntityType,
  entityDefinitions,
  entityTypes,
  states,
  withSubject,
} from "@unite/contracts";
import { expect, it } from "vitest";
import { fieldsOf } from "../src/lib/fields";
import { nameOfOption } from "../src/lib/option-names";
import { canStartAlone, describeOccasion } from "../src/lib/schedule";

type Automation = EntityDataByType["automation"];
const automation = (more: Partial<Automation>) =>
  withSubject({ title: "", ...entityDefinitions.automation.defaults, ...more } as Automation);

it("says when each one is for", () => {
  const told = automationOccasions.map((occasion) =>
    describeOccasion(automation({ occasion, startsItself: true })),
  );
  expect(new Set(told).size).toBe(told.length);
  expect(
    describeOccasion(
      automation({ occasion: "on_status", recordType: "proposal", startsItself: true }),
    ),
  ).toBe("Proposal · status: Accepted");
  expect(
    describeOccasion(
      automation({
        occasion: "schedule",
        weekdays: [1, 2, 3, 4, 5],
        time: "08:30",
        startsItself: true,
      }),
    ),
  ).toBe("Weekdays at 08:30");
  expect(describeOccasion(automation({ occasion: "schedule", monthDay: 31, time: "18:00" }))).toBe(
    "On the last day of a month at 18:00 · paused",
  );
});

it("waits for a status that people wait for, unless they choose another one", () => {
  for (const type of automationTypes) {
    const known = states[type];
    if (!known) continue;
    expect(known.options).toContain(known.success);
    for (const reaches of known.options) {
      const given = { occasion: "on_status", recordType: type, reaches } as const;
      expect(automation(given).reaches).toBe(reaches);
    }
    expect(automation({ occasion: "on_status", recordType: type }).reaches).toBe(known.success);
  }
  // What has no status cannot reach one.
  expect(automation({ occasion: "on_status", recordType: "document" }).recordType).toBe("task");
});

it("can be started alone unless it needs a record to be about", () => {
  expect(canStartAlone(automation({}))).toBe(true);
  expect(canStartAlone(automation({ recordType: "file" }))).toBe(true);
  expect(canStartAlone(automation({ recordType: "proposal" }))).toBe(false);
});

it("never calls the option of another field by the words of an occasion", () => {
  const words = new Set(automationOccasions.map(nameOfOption));
  for (const type of entityTypes as readonly EntityType[]) {
    for (const field of fieldsOf(type)) {
      if (type === "automation" && field.name === "occasion") continue;
      const options = "options" in field ? field.options : [];
      for (const option of options) expect(words).not.toContain(nameOfOption(option));
    }
  }
});
