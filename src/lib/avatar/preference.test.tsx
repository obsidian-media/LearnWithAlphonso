// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { renderHook } from "@testing-library/react";
import { AVATAR_PREFERENCE_KEY } from "./layers";
import { useAvatarPreference, useStoredAvatarPreference } from "./preference";

describe("useStoredAvatarPreference", () => {
  beforeEach(() => {
    localStorage.clear();
    useAvatarPreference.setState({ enabled: true });
  });

  it("returns the stored 'off' on the very first render, not after an effect", () => {
    localStorage.setItem(AVATAR_PREFERENCE_KEY, "false");
    const seen: boolean[] = [];
    renderHook(() => {
      const v = useStoredAvatarPreference();
      seen.push(v);
      return v;
    });
    expect(seen[0]).toBe(false);
    expect(seen.every((v) => v === false)).toBe(true);
  });

  it("returns the stored 'on' on the very first render even when the store still holds 'off'", () => {
    useAvatarPreference.setState({ enabled: false });
    localStorage.setItem(AVATAR_PREFERENCE_KEY, "true");
    const seen: boolean[] = [];
    renderHook(() => {
      const v = useStoredAvatarPreference();
      seen.push(v);
      return v;
    });
    expect(seen[0]).toBe(true);
  });
});
