import { expect, test } from "bun:test";
import { collectListPage, DEFAULT_LEAD_PAGE_SIZE, LEAD_PAGE_SIZES } from "../src/lib/list-pages";

test("Leads defaults to a selectable 6,000 per page", () => {
  expect(DEFAULT_LEAD_PAGE_SIZE).toBe(6000);
  expect(LEAD_PAGE_SIZES).toContain(6000);
});

test("a 6,000 lead screen survives a lower response cap and keeps the next page separate", async () => {
  const all = Array.from({ length: 6500 }, (_, id) => ({ id }));
  const read = async (from: number, to: number) => ({ data: all.slice(from, Math.min(to + 1, from + 250)), error: null, count: all.length });
  expect(await collectListPage(read, 0, 6000)).toEqual({ rows: all.slice(0, 6000), count: 6500 });
  expect(await collectListPage(read, 6000, 6000)).toEqual({ rows: all.slice(6000), count: 6500 });
});

test("a failed later request does not silently show an incomplete lead page", async () => {
  await expect(collectListPage(async (from) => from === 0
    ? { data: [1], error: null, count: 2 }
    : { data: null, error: { message: "Read failed" }, count: null }, 0, 6000)).rejects.toThrow("Read failed");
});