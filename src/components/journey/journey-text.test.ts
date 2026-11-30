import { describe, expect, it } from "vitest";
import copy from "../../../tests/fixtures/journey-copy.json";
import { errorText, varietyBadge, varietyLabel } from "./journey-text";

describe("journey-text", () => {
  it("a signed-out call asks the learner to sign in, not to retry", () => {
    expect(errorText("auth")).toBe(copy.error_signin);
    expect(errorText("auth")).not.toBe(copy.error_retry);
  });

  it("the variety chip is the label alone, with no sentence period; unknown varieties say nothing", () => {
    expect(varietyLabel("fr-CA")).toBe("Québec French");
    expect(varietyLabel("es-ES")).toBe("Spanish from Spain");
    expect(varietyBadge("fr-CA")).toBe("FR");
    expect(varietyBadge("es-ES")).toBe("ES");
    expect(varietyLabel("xx")).toBeNull();
    expect(varietyBadge("xx")).toBeNull();
  });
});
