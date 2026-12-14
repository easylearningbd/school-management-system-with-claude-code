import { describe, expect, it } from "vitest";
import {
  firstSerial,
  pageCount,
  pageHref,
  pageItems,
  parsePageRequest,
} from "@/lib/pagination";

describe("parsePageRequest", () => {
  it("defaults to page 1 of 10", () => {
    expect(parsePageRequest({})).toEqual({ page: 1, perPage: 10 });
  });

  it("reads the page and an allowed page size", () => {
    expect(parsePageRequest({ page: "3", perPage: "25" })).toEqual({
      page: 3,
      perPage: 25,
    });
    expect(parsePageRequest({ perPage: "100" }).perPage).toBe(100);
  });

  it("ignores pages that are not whole positive numbers", () => {
    for (const page of ["0", "-2", "1.5", "abc", "", "1e3", "01", "9999999"]) {
      expect(parsePageRequest({ page }).page).toBe(1);
    }
  });

  it("ignores page sizes that are not offered", () => {
    for (const perPage of ["7", "1000", "ten", ""]) {
      expect(parsePageRequest({ perPage }).perPage).toBe(10);
    }
  });

  it("uses the first value of a repeated parameter", () => {
    expect(parsePageRequest({ page: ["2", "5"] }).page).toBe(2);
  });
});

describe("pageCount and firstSerial", () => {
  it("counts pages, with page 1 even for an empty list", () => {
    expect(pageCount(0, 10)).toBe(1);
    expect(pageCount(10, 10)).toBe(1);
    expect(pageCount(11, 10)).toBe(2);
    expect(pageCount(101, 25)).toBe(5);
  });

  it("numbers rows on from page to page (Sr No)", () => {
    expect(firstSerial(1, 10)).toBe(1);
    expect(firstSerial(2, 10)).toBe(11);
    expect(firstSerial(3, 25)).toBe(51);
  });
});

describe("pageItems", () => {
  it("shows every page up to 7", () => {
    expect(pageItems(1, 1)).toEqual([1]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("keeps 7 buttons with gaps for longer lists", () => {
    expect(pageItems(1, 20)).toEqual([1, 2, 3, 4, 5, "gap", 20]);
    expect(pageItems(4, 20)).toEqual([1, 2, 3, 4, 5, "gap", 20]);
    expect(pageItems(10, 20)).toEqual([1, "gap", 9, 10, 11, "gap", 20]);
    expect(pageItems(17, 20)).toEqual([1, "gap", 16, 17, 18, 19, 20]);
    expect(pageItems(20, 20)).toEqual([1, "gap", 16, 17, 18, 19, 20]);
  });
});

describe("pageHref", () => {
  const path = "/admin/academic/classes";

  it("leaves the defaults out of the URL", () => {
    expect(pageHref(path, "", { page: 1, perPage: 10 })).toBe(path);
    expect(pageHref(path, "page=4&perPage=10", { page: 1, perPage: 10 })).toBe(
      path,
    );
  });

  it("writes the page and the page size", () => {
    expect(pageHref(path, "", { page: 2, perPage: 10 })).toBe(`${path}?page=2`);
    expect(pageHref(path, "page=2", { page: 1, perPage: 25 })).toBe(
      `${path}?perPage=25`,
    );
    expect(pageHref(path, "", { page: 3, perPage: 50 })).toBe(
      `${path}?page=3&perPage=50`,
    );
  });

  it("keeps other query parameters", () => {
    expect(pageHref(path, "status=ACTIVE", { page: 2, perPage: 10 })).toBe(
      `${path}?status=ACTIVE&page=2`,
    );
  });
});
