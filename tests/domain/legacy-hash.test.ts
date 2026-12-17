import { describe, expect, it } from "vitest";
import { resolveLegacyHash } from "@/lib/domain/legacy-hash";

describe("Legacy hash URL redirect resolver", () => {
  it("maps every legacy BPM LoL hash fragment to its clean App Router path", () => {
    expect(resolveLegacyHash("#bang-xep-hang")).toBe("/");
    expect(resolveLegacyHash("#lich-su")).toBe("/lich-su");
    expect(resolveLegacyHash("#lich-su/2026-12-17")).toBe(
      "/lich-su?date=2026-12-17",
    );
    expect(resolveLegacyHash("#chia-team")).toBe("/chia-team");
    expect(resolveLegacyHash("#nguoi-choi")).toBe("/nguoi-choi");
    expect(resolveLegacyHash("#phan-tich/2026-12-17")).toBe(
      "/phan-tich/2026-12-17",
    );
    expect(
      resolveLegacyHash(
        "#phan-tich/2026-12-17/cad80700-5391-56f3-8e38-3e7a7a917552",
      ),
    ).toBe(
      "/phan-tich/2026-12-17?player=cad80700-5391-56f3-8e38-3e7a7a917552",
    );
    expect(
      resolveLegacyHash("#phan-tich/2026-12-10/Dont%20Lie%20Me%23vn2"),
    ).toBe("/phan-tich/2026-12-10?player=Dont%20Lie%20Me%23vn2");
  });

  it("ignores empty, skip-link, or unrecognized hashes", () => {
    expect(resolveLegacyHash("")).toBeNull();
    expect(resolveLegacyHash("#")).toBeNull();
    expect(resolveLegacyHash("#content")).toBeNull();
    expect(resolveLegacyHash("#something-else")).toBeNull();
  });
});
