// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { LESSON_STUDY_ROOM } from "@/lib/avatar/scenes";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

const { PracticeCall } = await import("./PracticeCall");
const { ALPHONSO_KIT, kitFromManifest } = await import("@/lib/avatar/layers");

const base = {
  title: "Ordering a coffee",
  avatar: {
    phase: { kind: "idle" as const },
    replyText: null,
    getAudio: () => null,
    replyVerdict: { serial: 0, verdict: "none" as const },
    course: "en" as const,
    reducedMotion: false,
  },
  mode: "idle" as const,
  caption: null,
  recording: false,
  talkDisabled: false,
  onHoldStart: () => {},
  onHoldEnd: () => {},
  onToggle: () => {},
  getStream: () => null,
  ttsOn: true,
  onToggleTts: () => {},
  error: null,
  endTo: "/converse",
  messages: [],
  sheet: null,
  reducedMotion: false,
};

const room = (c: HTMLElement) =>
  (c.firstElementChild as HTMLElement).style.backgroundImage.replace(/url\(["']?|["']?\)/g, "");

describe("the call's page heading", () => {
  it("is the caller's heading, as a level-1 heading", () => {
    const { getByRole } = render(
      <PracticeCall {...base} scenarioId="coffee" heading="Call: Ordering a coffee" />,
    );
    expect(getByRole("heading", { level: 1, name: "Call: Ordering a coffee" })).toBeTruthy();
  });

  it("is left out when none is given, so the visible title is not read twice", () => {
    const { queryByRole } = render(<PracticeCall {...base} scenarioId="coffee" />);
    expect(queryByRole("heading", { level: 1 })).toBeNull();
  });
});

describe("the call's transcript sheet", () => {
  it("is headed one level below the page heading, so the outline does not skip a level", () => {
    const { container } = render(<PracticeCall {...base} scenarioId="coffee" />);
    // The sheet is closed (hidden from the accessibility tree), so look the element up directly.
    const sheetHeading = [...container.querySelectorAll("h1, h2, h3")].find(
      (h) => h.textContent === "Conversation",
    );
    expect(sheetHeading?.tagName).toBe("H2");
  });
});

describe("Alphonso's robe", () => {
  it("fades out over the last 20% of his square, so it has no hard straight edge above the caption", () => {
    const { getByTestId } = render(<PracticeCall {...base} scenarioId="coffee" dark={false} />);
    const wrap = getByTestId("call-avatar");
    expect(wrap.contains(getByTestId("alphonso-stage"))).toBe(true);
    expect(wrap.className).toContain("call-avatar-fade");
    // Size and position are unchanged by the fade.
    expect(wrap.style.width).toBe("min(128cqw, 72cqh)");
    expect(wrap.style.top).toBe("15%");
    const css = fs.readFileSync(path.resolve(import.meta.dirname, "../styles.css"), "utf8");
    const rule = /\.call-avatar-fade \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(rule).toContain("mask-image: linear-gradient(to bottom, #000 80%, transparent 100%)");
    expect(rule).toContain(
      "-webkit-mask-image: linear-gradient(to bottom, #000 80%, transparent 100%)",
    );
  });
});

describe("the evening room follows the look", () => {
  it("shows the evening study room in Royal night, and the day room in Royal light or Meadow", () => {
    const set = (mode?: string) => {
      if (mode) document.documentElement.dataset.dsMode = mode;
      else delete document.documentElement.dataset.dsMode;
    };
    set("night");
    const night = render(<PracticeCall {...base} scenarioId={null} />);
    expect(room(night.container)).toBe("/avatar/scenes/call-room-dark.webp");
    night.unmount();
    // Royal light and Meadow (even on a dark device) carry no data-ds-mode (src/lib/theme.ts applyLook).
    set();
    const light = render(<PracticeCall {...base} scenarioId={null} />);
    expect(room(light.container)).toBe("/avatar/scenes/call-room-light.webp");
    light.unmount();
  });
});

describe("the room", () => {
  it("shows the scenario's own picture in light mode with no dimming", () => {
    const { container, queryByTestId } = render(
      <PracticeCall {...base} scenarioId="coffee" dark={false} />,
    );
    expect(room(container)).toBe("/avatar/scenes/call-coffee.webp");
    expect(queryByTestId("evening-overlay")).toBeNull();
  });

  it("dims the same picture with the navy multiply in dark mode", () => {
    const { container, getByTestId } = render(
      <PracticeCall {...base} scenarioId="coffee" dark={true} />,
    );
    expect(room(container)).toBe("/avatar/scenes/call-coffee.webp");
    const overlay = getByTestId("evening-overlay");
    expect(overlay.style.mixBlendMode).toBe("multiply");
    expect(overlay.style.background).toContain("22, 32, 60");
  });

  it("swaps the default room for its evening picture instead of dimming it", () => {
    const light = render(<PracticeCall {...base} scenarioId="city-day" dark={false} />);
    expect(room(light.container)).toBe("/avatar/scenes/call-room-light.webp");
    light.unmount();
    const dark = render(<PracticeCall {...base} scenarioId="city-day" dark={true} />);
    expect(room(dark.container)).toBe("/avatar/scenes/call-room-dark.webp");
    expect(dark.queryByTestId("evening-overlay")).toBeNull();
  });

  it("gives a conversation with no scenario (a campaign) the default room", () => {
    const { container } = render(<PracticeCall {...base} scenarioId={null} dark={false} />);
    expect(room(container)).toBe("/avatar/scenes/call-room-light.webp");
  });

  it("lets a campaign keep the lessons' room instead of the call's own", () => {
    const { container } = render(
      <PracticeCall {...base} scenarioId={null} dark={true} room={LESSON_STUDY_ROOM} />,
    );
    expect(room(container)).toBe("/avatar/scenes/room-dark.webp");
  });

  it("holds the caption to four lines, so a long reply cannot climb over his mouth", () => {
    const long = Array.from({ length: 80 }, (_, i) => `word${i}`).join(" ");
    const { getByTestId } = render(
      <PracticeCall
        {...base}
        scenarioId="coffee"
        dark={false}
        caption={{ text: long, mine: false, spoken: false }}
      />,
    );
    const caption = getByTestId("call-caption");
    expect(caption.firstElementChild).toHaveClass("line-clamp-4");
    // Clamped on screen only: the live region still holds every word.
    expect(caption).toHaveTextContent("word79");
  });

  it("marks the live dot red only while he speaks", () => {
    const quiet = render(<PracticeCall {...base} scenarioId="coffee" dark={false} />);
    expect(quiet.getByTestId("live-dot")).toHaveAttribute("data-live", "false");
    quiet.unmount();
    const talking = render(
      <PracticeCall {...base} scenarioId="coffee" dark={false} mode="speaking" />,
    );
    expect(talking.getByTestId("live-dot")).toHaveAttribute("data-live", "true");
    expect(talking.getByTestId("call-state")).toHaveTextContent("Speaking");
  });
});

describe("the character is a parameter", () => {
  const rect = (x: number) => ({ x, y: 0.1, w: 0.2, h: 0.1 });
  // A kit like the one Hector is expected to have: no ear layers, no glint, and an "eyes" expression group.
  const hector = kitFromManifest(
    {
      layers: {
        "mouth-ah": rect(0.4),
        "eyes-neutral": rect(0.3),
        "eyes-raised": rect(0.3),
        "eyes-lowered": rect(0.3),
      },
    },
    {
      id: "hector",
      displayName: "Hector",
      basePath: "/hector-kit",
      expressionPrefix: "eyes",
      defaultRoom: { light: "/hector-kit/office-light.webp", dark: "/hector-kit/office-dark.webp" },
    },
  );

  it("reads optional layers and the expression group from the manifest", () => {
    expect(hector.rects.earLeft).toBeUndefined();
    expect(hector.rects.earRight).toBeUndefined();
    expect(hector.rects.glint).toBeUndefined();
    expect(hector.rects.expression).toEqual(rect(0.3));
    expect(hector.expressionFiles).toEqual({
      neutral: "eyes-neutral.webp",
      raised: "eyes-raised.webp",
      lowered: "eyes-lowered.webp",
    });
    expect(ALPHONSO_KIT.rects.earLeft).toBeUndefined();
    expect(ALPHONSO_KIT.rects.glint).toBeDefined();
    expect(ALPHONSO_KIT.expressionFiles.raised).toBe("brows-raised.webp");
  });

  it("names the character, draws only the layers his kit has, from his own folder", () => {
    const { container, getByText } = render(
      <PracticeCall {...base} kit={hector} scenarioId="free-talk" dark={false} />,
    );
    expect(getByText("Hector")).toBeInTheDocument();
    const stage = container.querySelector("[data-testid=alphonso-stage]")!;
    const srcs = [...stage.querySelectorAll("img")].map((i) => i.getAttribute("src")!);
    // base + 6 mouths + 3 expression layers; no ears.
    expect(srcs).toHaveLength(10);
    for (const src of srcs) expect(src).toMatch(/^\/hector-kit\//);
    expect(srcs.some((s) => s.includes("ear-"))).toBe(false);
    expect(srcs).toContain("/hector-kit/eyes-raised.webp");
    const mouth = stage.querySelector('img[src$="mouth-ah.webp"]') as HTMLImageElement;
    expect(mouth.style.left).toBe("40%");
    expect(room(container)).toBe("/hector-kit/office-light.webp");
  });

  it("defaults to Alphonso", () => {
    const { getByText } = render(<PracticeCall {...base} scenarioId="coffee" dark={false} />);
    expect(getByText("Alphonso")).toBeInTheDocument();
  });

  it("labels his lines in the transcript 'Alphonso:' when no kit is given", () => {
    const { getByLabelText } = render(
      <PracticeCall
        {...base}
        scenarioId="coffee"
        dark={false}
        messages={[{ role: "assistant", content: "Hello!" }]}
      />,
    );
    expect(getByLabelText("Conversation so far").textContent).toContain("Alphonso: Hello!");
  });
});

describe("the rehearsal call header (event as the title, stage with a three-segment bar)", () => {
  const rehearsal = { title: "Interview rehearsal", stage: "conversation" as const };

  it("shows the event as the title, labelled AI, and Alphonso with the stage under it", () => {
    const { getByText, container } = render(
      <PracticeCall {...base} scenarioId={null} rehearsal={rehearsal} />,
    );
    expect(getByText("Interview rehearsal")).toBeTruthy();
    expect(container.querySelector("[data-ai-label]")).toBeTruthy();
    expect(getByText("Alphonso · Stage 2 of 3: The real conversation")).toBeTruthy();
  });

  it("has a three-segment bar that fills up to the current stage", () => {
    const at = (stage: "warmup" | "conversation" | "hard_moments") => {
      const { getByRole, unmount } = render(
        <PracticeCall {...base} scenarioId={null} rehearsal={{ ...rehearsal, stage }} />,
      );
      const bar = getByRole("progressbar", { name: "Rehearsal stage" });
      const out = {
        now: bar.getAttribute("aria-valuenow"),
        max: bar.getAttribute("aria-valuemax"),
        filled: bar.querySelectorAll("[data-filled='true']").length,
      };
      unmount();
      return out;
    };
    expect(at("warmup")).toEqual({ now: "1", max: "3", filled: 1 });
    expect(at("conversation")).toEqual({ now: "2", max: "3", filled: 2 });
    expect(at("hard_moments")).toEqual({ now: "3", max: "3", filled: 3 });
  });

  it("puts the hands-free chip below the taller rehearsal header (title, stage line, bar), not over it", () => {
    const handsFree = {
      on: false,
      onChange: () => {},
      status: { kind: "off" as const },
      onTogglePause: () => {},
      partner: "Alphonso",
    };
    const chipClass = (props: { scenarioId: string | null; rehearsal?: typeof rehearsal }) => {
      const { getByRole, unmount } = render(
        <PracticeCall {...base} handsFree={handsFree} {...props} />,
      );
      const cls = getByRole("button", { name: /hands-free/i }).className;
      unmount();
      return cls;
    };
    const rehearsalChip = chipClass({ scenarioId: null, rehearsal });
    const scenarioChip = chipClass({ scenarioId: "coffee" });
    expect(rehearsalChip).toContain("top-[108px]");
    expect(scenarioChip).toContain("top-[64px]");
  });

  it("a scenario call keeps its own header: no bar, no AI label", () => {
    const { queryByRole, container, getByText } = render(
      <PracticeCall {...base} scenarioId="coffee" />,
    );
    expect(queryByRole("progressbar")).toBeNull();
    expect(container.querySelector("[data-ai-label]")).toBeNull();
    expect(getByText("Alphonso")).toBeTruthy();
  });
});

/**
 * Owner decision 2026-12-02, answering whether to add a tap alternative to hold-to-talk: "yes and also we should add
 * hands free option too , no ?". The talk button is hold to talk OR tap to start and tap to stop.
 */
describe("the talk button: hold to talk, or tap to start and tap to stop", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function setup(recording = false) {
    const onHoldStart = vi.fn();
    const onHoldEnd = vi.fn();
    const onToggle = vi.fn();
    const props = { ...base, scenarioId: "coffee", onHoldStart, onHoldEnd, onToggle };
    const view = render(<PracticeCall {...props} recording={recording} />);
    const talk = () => view.getByRole("button", { name: "Hold to talk" });
    return { view, talk, onHoldStart, onHoldEnd, onToggle, props };
  }
  const clock = (ms: number) => vi.spyOn(Date, "now").mockReturnValue(ms);

  it("a real hold records and its release sends", () => {
    const { talk, onHoldStart, onHoldEnd } = setup();
    clock(1000);
    fireEvent.pointerDown(talk());
    expect(onHoldStart).toHaveBeenCalledTimes(1);
    clock(1600);
    fireEvent.pointerUp(talk());
    expect(onHoldEnd).toHaveBeenCalledTimes(1);
  });

  it("a quick tap starts the recording and keeps it running", () => {
    const { talk, onHoldStart, onHoldEnd } = setup();
    clock(1000);
    fireEvent.pointerDown(talk());
    clock(1080);
    fireEvent.pointerUp(talk());
    // The pointer then leaves the button, as a finger does after a tap: that must not end the recording either.
    fireEvent.pointerLeave(talk());
    expect(onHoldStart).toHaveBeenCalledTimes(1);
    expect(onHoldEnd).not.toHaveBeenCalled();
  });

  it("the second tap stops and sends a latched recording, without starting another", () => {
    const { talk, onHoldStart, onHoldEnd } = setup(true);
    clock(5000);
    fireEvent.pointerDown(talk());
    clock(5060);
    fireEvent.pointerUp(talk());
    expect(onHoldEnd).toHaveBeenCalledTimes(1);
    expect(onHoldStart).not.toHaveBeenCalled();
  });

  it("a hold that slides off the button stops, since that is not a tap", () => {
    const { talk, onHoldEnd } = setup();
    clock(1000);
    fireEvent.pointerDown(talk());
    fireEvent.pointerLeave(talk());
    expect(onHoldEnd).toHaveBeenCalledTimes(1);
  });

  it("a keyboard or screen-reader activation toggles", () => {
    const { talk, onToggle } = setup();
    fireEvent.click(talk(), { detail: 0 });
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("a recording a tap left running stops itself after a minute", () => {
    vi.useFakeTimers();
    const { onHoldEnd } = setup(true);
    vi.advanceTimersByTime(59_000);
    expect(onHoldEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_500);
    expect(onHoldEnd).toHaveBeenCalledTimes(1);
  });

  it("says how to use it, in words a screen reader reads and the screen shows", () => {
    const { talk, view } = setup();
    const hint = talk().getAttribute("aria-describedby");
    expect(view.container.querySelector(`#${hint}`)?.textContent).toBe(
      "Hold, speak, then let go to send. Or tap once to start and tap again to stop.",
    );
    expect(view.getByText("Hold to talk, or tap to start and tap to stop.")).toBeTruthy();
  });

  it("while it records, the screen says a tap sends it", () => {
    const { view } = setup(true);
    expect(view.getByText("Listening. Let go or tap to send.")).toBeTruthy();
  });
});

describe("a second press while the microphone is still opening", () => {
  afterEach(() => vi.restoreAllMocks());

  it("does not start a second recording", () => {
    const onHoldStart = vi.fn();
    const onHoldEnd = vi.fn();
    const view = render(
      <PracticeCall
        {...base}
        scenarioId="coffee"
        onHoldStart={onHoldStart}
        onHoldEnd={onHoldEnd}
      />,
    );
    const talk = view.getByRole("button", { name: "Hold to talk" });
    const clock = vi.spyOn(Date, "now");
    // A quick tap: the microphone has not opened (the recording prop is still false) when the learner taps again.
    clock.mockReturnValue(1000);
    fireEvent.pointerDown(talk);
    clock.mockReturnValue(1060);
    fireEvent.pointerUp(talk);
    clock.mockReturnValue(1300);
    fireEvent.pointerDown(talk);
    clock.mockReturnValue(1360);
    fireEvent.pointerUp(talk);
    expect(onHoldStart).toHaveBeenCalledTimes(1);
    expect(onHoldEnd).not.toHaveBeenCalled();
    // Once the opening window has passed (a start that never opened), pressing asks again.
    clock.mockReturnValue(3000);
    fireEvent.pointerDown(talk);
    expect(onHoldStart).toHaveBeenCalledTimes(2);
  });

  it("a hold that ended does not leave the next press blocked", () => {
    const onHoldStart = vi.fn();
    const view = render(<PracticeCall {...base} scenarioId="coffee" onHoldStart={onHoldStart} />);
    const talk = view.getByRole("button", { name: "Hold to talk" });
    const clock = vi.spyOn(Date, "now");
    clock.mockReturnValue(1000);
    fireEvent.pointerDown(talk);
    clock.mockReturnValue(1600);
    fireEvent.pointerUp(talk);
    clock.mockReturnValue(1700);
    fireEvent.pointerDown(talk);
    expect(onHoldStart).toHaveBeenCalledTimes(2);
  });
});
