import { describe, expect, it } from "vitest";
import { RELEASE_NOTES, releaseNotes, type ReleaseNote } from "@/lib/novidades/releaseNotes";

const note = (id: string, date: string): ReleaseNote => ({ id, date, tag: null, title: id, body: "", ctaLabel: null, linkUrl: null });

describe("novidades do Supply", () => {
  it("mais recentes primeiro, sem repetir", () => {
    expect(releaseNotes([note("a", "2026-10-01"), note("b", "2026-10-30"), note("a", "2026-09-01")]).map((n) => n.id)).toEqual(["b", "a"]);
  });

  it("os cards publicados têm id único, data válida e texto", () => {
    expect(new Set(RELEASE_NOTES.map((n) => n.id)).size).toBe(RELEASE_NOTES.length);
    for (const n of RELEASE_NOTES) {
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(n.title.length).toBeGreaterThan(0);
      expect(n.body.length).toBeLessThanOrEqual(400);
      if (n.linkUrl) expect(n.linkUrl.startsWith("/")).toBe(true);
    }
  });
});
