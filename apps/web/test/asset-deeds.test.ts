import { expect, it } from "vitest";
import { nextTitle } from "@/lib/asset-deeds";

it("counts variants up, and never takes a name twice", () => {
  expect(nextTitle("Deck", ["Deck"])).toBe("Deck 2");
  expect(nextTitle("Deck", ["Deck", "Deck 2"])).toBe("Deck 3");
  expect(nextTitle("Deck 2", ["Deck", "Deck 2"])).toBe("Deck 3");
  expect(nextTitle("Season 2027", ["Season 2027"])).toBe("Season 2027 2");
});
