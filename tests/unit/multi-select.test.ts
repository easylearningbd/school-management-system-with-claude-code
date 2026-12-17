// The pure parts of the shared MultiSelect: filtering by every word typed,
// and adding or taking away a choice while keeping the order chosen.
import { describe, expect, it } from "vitest";
import {
  chosenOptions,
  matchingOptions,
  toggleChoice,
  withoutLast,
} from "@/components/shared/multi-select-options";

const TYPES = [
  { id: 1, label: "First Term Exam" },
  { id: 2, label: "Mid Term Exam" },
  { id: 3, label: "Final Exam" },
];

describe("matchingOptions", () => {
  it("keeps every option for an empty or blank search", () => {
    expect(matchingOptions(TYPES, "")).toEqual(TYPES);
    expect(matchingOptions(TYPES, "   ")).toEqual(TYPES);
  });

  it("keeps the options holding every word typed, ignoring case and order", () => {
    expect(matchingOptions(TYPES, "term").map((o) => o.id)).toEqual([1, 2]);
    expect(matchingOptions(TYPES, "EXAM mid").map((o) => o.id)).toEqual([2]);
    expect(matchingOptions(TYPES, "fin  ex").map((o) => o.id)).toEqual([3]);
  });

  it("finds nothing when a word matches no option", () => {
    expect(matchingOptions(TYPES, "term final")).toEqual([]);
  });
});

describe("toggleChoice", () => {
  it("adds a new choice at the end, keeping the order chosen", () => {
    expect(toggleChoice([3], 1)).toEqual([3, 1]);
    expect(toggleChoice([], "a")).toEqual(["a"]);
  });

  it("takes away a choice that is already there", () => {
    expect(toggleChoice([3, 1, 2], 1)).toEqual([3, 2]);
  });

  it("never changes the array it is given", () => {
    const values = [1, 2];
    toggleChoice(values, 3);
    toggleChoice(values, 1);
    expect(values).toEqual([1, 2]);
  });
});

describe("withoutLast", () => {
  it("takes away the last choice, and nothing from an empty list", () => {
    expect(withoutLast([2, 3, 1])).toEqual([2, 3]);
    expect(withoutLast([])).toEqual([]);
  });
});

describe("chosenOptions", () => {
  it("gives the chosen options in the order chosen, skipping unknown ids", () => {
    expect(chosenOptions(TYPES, [3, 9, 1]).map((o) => o.label)).toEqual([
      "Final Exam",
      "First Term Exam",
    ]);
  });
});
