import { describe, expect, it } from "vitest";
import {
  actionStyle,
  agreementLabel,
  convictionPercent,
  formatSignedPct,
  trendArrow,
  trendOf,
} from "./format.js";

describe("format helpers", () => {
  it("clamps and converts conviction to percent", () => {
    expect(convictionPercent(0.5)).toBe(50);
    expect(convictionPercent(1.4)).toBe(100);
    expect(convictionPercent(-0.2)).toBe(0);
  });

  it("returns a style for every action", () => {
    expect(actionStyle("buy")).toContain("gain");
    expect(actionStyle("sell")).toContain("loss");
  });

  it("labels agreement levels", () => {
    expect(agreementLabel("unanimous")).toBe("Unanimous");
    expect(agreementLabel("contested")).toBe("Contested");
  });

  it("formats signed percentages from fractions", () => {
    expect(formatSignedPct(0.034)).toBe("+3.4%");
    expect(formatSignedPct(-0.012)).toBe("-1.2%");
  });

  it("derives trend direction and arrow", () => {
    expect(trendOf(2)).toBe("up");
    expect(trendOf(-2)).toBe("down");
    expect(trendArrow(2)).toBe("▲");
    expect(trendArrow(-2)).toBe("▼");
  });
});
