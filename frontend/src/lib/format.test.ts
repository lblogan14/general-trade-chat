import { describe, expect, it } from "vitest";
import { actionStyle, agreementLabel, convictionPercent } from "./format.js";

describe("format helpers", () => {
  it("clamps and converts conviction to percent", () => {
    expect(convictionPercent(0.5)).toBe(50);
    expect(convictionPercent(1.4)).toBe(100);
    expect(convictionPercent(-0.2)).toBe(0);
  });

  it("returns a style for every action", () => {
    expect(actionStyle("buy")).toContain("green");
    expect(actionStyle("sell")).toContain("red");
  });

  it("labels agreement levels", () => {
    expect(agreementLabel("unanimous")).toBe("Unanimous");
    expect(agreementLabel("contested")).toBe("Contested");
  });
});
