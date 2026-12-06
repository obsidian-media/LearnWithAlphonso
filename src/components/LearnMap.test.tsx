// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { learnMap, mapPoint, type MapUnit } from "@/lib/learn-map";
import { resetLearnMapMemory } from "@/lib/learn-map-memory";
import { LearnMap } from "./LearnMap";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string;
    params?: Record<string, string>;
    children: React.ReactNode;
  }) => (
    <a href={params ? to.replace(/\$(\w+)/, (_, k) => params[k]) : to} {...rest}>
      {children}
    </a>
  ),
}));

const L = (id: string, title: string, subtitle = "", types = ["mc"], words = 0) => ({
  id,
  title,
  subtitle,
  questionTypes: types,
  wordCount: words,
});
const units: MapUnit[] = [
  {
    id: "u1",
    title: "Everyday Basics",
    lessons: [
      L("u1l1", "Saying Hello", "Common greetings", ["mc", "mc", "fill"], 4),
      L("u1l2", "About Me", "Introductions", ["mc", "listening", "reorder", "translate"], 6),
      L("u1l3", "Numbers", "One to twenty", ["speak"]),
    ],
  },
  { id: "u2", title: "Family", lessons: [L("u2l1", "My Family", "Parents", ["fill"], 3)] },
];

function show(
  completed: string[],
  opts: { continueLessonId?: string | null; blocked?: boolean; onBlocked?: () => void } = {},
) {
  const map = learnMap(units, new Set(completed))!;
  render(
    <LearnMap
      map={map}
      greeting="Ready for today's lesson?"
      continueLessonId={
        opts.continueLessonId === undefined ? (map.next?.lessonId ?? null) : opts.continueLessonId
      }
      blocked={opts.blocked ?? false}
      onBlocked={opts.onBlocked ?? (() => {})}
    />,
  );
  return map;
}

beforeEach(() => resetLearnMapMemory());

const climb = () => screen.getByRole("list", { name: /climb, from the foot to the summit/ });

describe("LearnMap: the climbing map", () => {
  it("the unit strip names the unit's place in the level, its done count, and a progress bar", () => {
    show(["u1l1"]);
    expect(screen.getByRole("heading", { name: "Unit 1 of 2 · Everyday Basics" })).toBeTruthy();
    const strip = screen.getByRole("heading").closest("[data-learn-strip]")!;
    expect(strip.textContent).toContain("1 / 3");
    const bar = screen.getByRole("progressbar", { name: "Unit progress" });
    expect(bar.getAttribute("aria-valuenow")).toBe("1");
    expect(bar.getAttribute("aria-valuemax")).toBe("3");
    expect((bar.firstElementChild as HTMLElement).style.width).toMatch(/^33\.3/);
  });

  it("the nodes are an ordered list in climb order, each named with its place, title and state", () => {
    show(["u1l1"]);
    const items = within(climb()).getAllByRole("listitem");
    // three lessons and the summit chest (no trailhead chest on the first unit)
    expect(
      items.map((li) => li.getAttribute("data-node") ?? li.getAttribute("data-chest")),
    ).toEqual(["done", "next", "locked", "locked"]);
    expect(screen.getByRole("link", { name: "Lesson 1 of 3, Saying Hello, done" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lesson 2 of 3, About Me, next" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lesson 3 of 3, Numbers, locked" })).toBeTruthy();
  });

  it("every node sits where the shared model puts it, so all platforms draw the same climb", () => {
    show([]);
    const items = within(climb()).getAllByRole("listitem");
    items.forEach((li, i) => {
      const p = mapPoint(i, 4);
      expect(li.style.left).toBe(`${p.x * 100}%`);
      expect(li.style.top).toBe(`${p.y * 100}%`);
    });
    // The climb is never shorter than a phone's first screen of map.
    const height = parseFloat(
      (document.querySelector("[data-learn-climb]") as HTMLElement).style.height,
    );
    expect(height).toBeGreaterThanOrEqual(360);
  });

  it("each state draws a 3D picture, never an emoji", () => {
    show(["u1l1"]);
    const map = document.querySelector("[data-learn-map]")!;
    expect(map.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const li of within(climb()).getAllByRole("listitem")) {
      expect(li.querySelector("img")).not.toBeNull();
    }
  });

  it("the summit chest reads locked until the unit is done, and earned after", () => {
    show([]);
    expect(
      screen.getByRole("button", { name: "Unit 1 reward, locked until you finish the unit" }),
    ).toBeTruthy();
    expect(document.querySelector("[data-chest=trailhead]")).toBeNull();
  });

  it("a tap on the locked summit chest explains itself in the status line, like a locked lesson", () => {
    show([]);
    expect(screen.getByRole("status").textContent).toBe("");
    fireEvent.click(
      screen.getByRole("button", { name: "Unit 1 reward, locked until you finish the unit" }),
    );
    expect(screen.getByRole("status").textContent).toBe("Finish this unit to open the chest.");
  });

  it("a finished unit's chest sits at the foot of the next climb, earned; the new summit is locked", () => {
    show(["u1l1", "u1l2", "u1l3"]);
    expect(screen.getByRole("heading", { name: "Unit 2 of 2 · Family" })).toBeTruthy();
    const items = within(climb()).getAllByRole("listitem");
    expect(items[0]!.getAttribute("data-chest")).toBe("trailhead");
    expect(within(items[0]!).getByRole("img", { name: "Unit 1 reward, earned" })).toBeTruthy();
    expect(items.at(-1)!.getAttribute("data-chest")).toBe("locked");
  });

  it("a finished level shows the last summit chest earned and no next lesson", () => {
    show(["u1l1", "u1l2", "u1l3", "u2l1"]);
    expect(screen.getByRole("img", { name: "Unit 2 reward, earned" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /, next$/ })).toBeNull();
  });

  it("the next lesson glows and bobs (stilled by Reduce Motion in CSS)", () => {
    show([]);
    const next = screen.getByRole("button", { name: /, next$/ });
    // The face bobs inside the button; the button (the tap target) itself never moves.
    expect(next.className).not.toContain("map-node-bounce");
    expect(next.querySelector("[data-bob]")!.className).toContain("map-node-bounce");
    const css = readFileSync("src/styles.css", "utf8");
    const reduce = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".map-node-bounce {")),
    );
    expect(reduce.slice(0, 120)).toMatch(/\.map-node-bounce\s*\{\s*animation:\s*none/);
  });

  it("the next node's bounce moves it only up and down, never sideways", () => {
    // Tailwind v4 centres the node with the `translate` property; a keyframe transform with an x offset stacks on it.
    const css = readFileSync("src/styles.css", "utf8");
    const keyframes = css.slice(
      css.indexOf("@keyframes map-node-bounce"),
      css.indexOf(".map-node-bounce {"),
    );
    expect(keyframes).toContain("translateY(");
    expect(keyframes).not.toMatch(/translate\(\s*-50%/);
  });

  describe("the start sheet", () => {
    it("tapping the next lesson opens it with the title, coverage and time / XP / word chips", () => {
      show(["u1l1"]);
      fireEvent.click(screen.getByRole("button", { name: /About Me, next/ }));
      const sheet = screen.getByRole("dialog", { name: "About Me" });
      expect(sheet.textContent).toContain("Unit 1 · Lesson 2");
      expect(within(sheet).getByText("Introductions")).toBeTruthy();
      expect(sheet.getAttribute("aria-describedby")).toBeTruthy();
      const chips = sheet.querySelector("[data-start-chips]")!;
      // 20+25+30+45 s + 6 words * 8 s = 168 s -> 3 min; 4 answers * 10 + 20 perfect = 60 XP; 6 words
      expect([...chips.querySelectorAll("div")].map((d) => d.textContent)).toEqual([
        "Time3 min",
        "XP+60",
        "Words6",
      ]);
    });

    it("says Continue lesson when the next lesson is the course-wide Continue lesson", () => {
      show(["u1l1"], { continueLessonId: "u1l2" });
      fireEvent.click(screen.getByRole("button", { name: /, next$/ }));
      const cta = screen.getByRole("link", { name: "Continue lesson" });
      expect(cta.getAttribute("href")).toBe("/lesson/u1l2");
    });

    it("says Start lesson, never Continue, when the learner's place is elsewhere (another level)", () => {
      show(["u1l1"], { continueLessonId: "b2u4l1" });
      fireEvent.click(screen.getByRole("button", { name: /, next$/ }));
      expect(screen.queryByRole("link", { name: /Continue/ })).toBeNull();
      expect(screen.getByRole("link", { name: "Start lesson" }).getAttribute("href")).toBe(
        "/lesson/u1l2",
      );
    });

    it("says Start lesson when there is no course-wide Continue lesson at all", () => {
      show([], { continueLessonId: null });
      fireEvent.click(screen.getByRole("button", { name: /, next$/ }));
      expect(screen.getByRole("link", { name: "Start lesson" })).toBeTruthy();
    });

    it("out of hearts, the sheet's button opens the hearts modal instead of starting", () => {
      const onBlocked = vi.fn();
      show([], { blocked: true, onBlocked });
      fireEvent.click(screen.getByRole("button", { name: /, next$/ }));
      expect(screen.queryByRole("link", { name: /lesson$/ })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Continue lesson (out of hearts)" }));
      expect(onBlocked).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("Not now and Escape close it", () => {
      show([]);
      fireEvent.click(screen.getByRole("button", { name: /, next$/ }));
      fireEvent.click(screen.getByRole("button", { name: "Not now" }));
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /, next$/ }));
      fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("an empty coverage line is left out, not drawn blank", () => {
      const map = learnMap([{ id: "x", title: "X", lessons: [L("x1", "Plain")] }], new Set())!;
      render(
        <LearnMap
          map={map}
          greeting="Hi"
          continueLessonId={null}
          blocked={false}
          onBlocked={() => {}}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: /, next$/ }));
      expect(screen.getByRole("dialog").getAttribute("aria-describedby")).toBeNull();
    });
  });

  it("a locked lesson is announced and says gently which lesson to finish first (no dead tap)", () => {
    show(["u1l1"]);
    expect(screen.getByRole("status").textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: /Numbers, locked/ }));
    expect(screen.getByRole("status").textContent).toBe(
      "Finish About Me first, then this one opens.",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the hint clears itself after a few seconds, so the live region never keeps a stale instruction", () => {
    vi.useFakeTimers();
    try {
      show(["u1l1"]);
      fireEvent.click(screen.getByRole("button", { name: /Numbers, locked/ }));
      expect(screen.getByRole("status").textContent).not.toBe("");
      act(() => {
        vi.advanceTimersByTime(5900);
      });
      expect(screen.getByRole("status").textContent).not.toBe("");
      act(() => {
        vi.advanceTimersByTime(200);
      });
      expect(screen.getByRole("status").textContent).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("tapping the same locked lesson again restarts the 6 s clock", () => {
    vi.useFakeTimers();
    try {
      show(["u1l1"]);
      const locked = screen.getByRole("button", { name: /Numbers, locked/ });
      fireEvent.click(locked);
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      fireEvent.click(locked); // same text: the clock must start over
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByRole("status").textContent).not.toBe("");
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      expect(screen.getByRole("status").textContent).toBe("");
    } finally {
      vi.useRealTimers();
    }
  });

  it("the hint clears at once when the next lesson changes", () => {
    const props = { greeting: "Hi", continueLessonId: null, blocked: false, onBlocked: () => {} };
    const { rerender } = render(<LearnMap map={learnMap(units, new Set(["u1l1"]))!} {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /Numbers, locked/ }));
    expect(screen.getByRole("status").textContent).toContain("Finish About Me first");
    rerender(<LearnMap map={learnMap(units, new Set(["u1l1", "u1l2"]))!} {...props} />);
    expect(screen.getByRole("status").textContent).toBe("");
  });

  describe("the return animation's memory belongs to one account", () => {
    const props = { greeting: "Hi", continueLessonId: null, blocked: false, onBlocked: () => {} };
    const draw = (userId: string, done: string[]) =>
      render(<LearnMap map={learnMap(units, new Set(done))!} userId={userId} {...props} />);

    it("the same learner coming back starts from what was drawn (About Me is still next on the first frame)", () => {
      draw("user-a", ["u1l1"]).unmount();
      draw("user-a", ["u1l1", "u1l2"]);
      expect(screen.getByRole("button", { name: /About Me, next/ })).toBeTruthy();
    });

    it("another learner on the same unit gets no replay of the first learner's count", () => {
      draw("user-a", ["u1l1"]).unmount();
      draw("user-b", ["u1l1", "u1l2"]);
      // Drawn at once as it is: nothing is celebrated that this learner did not just do.
      expect(screen.getByRole("link", { name: /About Me, done/ })).toBeTruthy();
    });

    it("signing out or switching account empties the memory", async () => {
      const { lastDrawn } = await import("@/lib/learn-map-memory");
      const { useProgress } = await import("@/lib/progress");
      draw("user-a", ["u1l1"]).unmount();
      expect(lastDrawn.size).toBe(1);
      useProgress.getState().reset();
      expect(lastDrawn.size).toBe(0);
      draw("user-a", ["u1l1"]).unmount();
      useProgress.getState().adoptUser("user-b");
      expect(lastDrawn.size).toBe(0);
    });
  });

  it("the climb list fills the climb box (its items are absolute, so an unsized list would be hidden)", () => {
    // jsdom has no layout; e2e/signed-in.spec.ts measures the real boxes at 320 px.
    show([]);
    expect(climb().className).toMatch(/absolute/);
    expect(climb().className).toMatch(/inset-0/);
  });

  it("a done lesson can be played again; out of hearts it opens the hearts modal instead", () => {
    show(["u1l1"]);
    expect(screen.getByRole("link", { name: /Saying Hello, done/ }).getAttribute("href")).toBe(
      "/lesson/u1l1",
    );
    cleanup();
    const onBlocked = vi.fn();
    show(["u1l1"], { blocked: true, onBlocked });
    fireEvent.click(screen.getByRole("button", { name: /Saying Hello, done/ }));
    expect(onBlocked).toHaveBeenCalledTimes(1);
  });

  it("Alphonso waits at the trailhead with his greeting, when the screen asks for him", () => {
    show([]);
    expect(screen.getByText("Ready for today's lesson?")).toBeTruthy();
    expect(document.querySelector('img[src="/avatar/base.webp"]')?.getAttribute("alt")).toBe("");
  });

  it("without a greeting he is not drawn (Learn's hero already carries him)", () => {
    const map = learnMap(units, new Set())!;
    render(<LearnMap map={map} continueLessonId={null} blocked={false} onBlocked={() => {}} />);
    expect(document.querySelector('img[src="/avatar/base.webp"]')).toBeNull();
  });
});

describe("LearnMap: topic icons, badges and the trophy (Learn option A)", () => {
  const src = (el: Element | null) => el?.querySelector("img")?.getAttribute("src");
  const withIcons = (completed: string[]) => {
    const map = learnMap(units, new Set(completed))!;
    render(
      <LearnMap
        map={map}
        icons={{ u1l1: "waving_hand", u1l2: "briefcase" }}
        continueLessonId={null}
        blocked={false}
        onBlocked={() => {}}
      />,
    );
  };
  const node = (state: string, nth = 0) => document.querySelectorAll(`[data-node=${state}]`)[nth]!;

  it("every node shows its lesson's topic icon, centred in the face; a lesson with none wears the books", () => {
    withIcons(["u1l1"]);
    expect(src(node("done"))).toBe("/icons3d/waving_hand.png");
    expect(src(node("next"))).toBe("/icons3d/briefcase.png");
    expect(src(node("locked"))).toBe("/icons3d/books.png");
  });

  it("a done node gets the 3D check badge, bottom right, and no lock", () => {
    withIcons(["u1l1"]);
    const done = node("done");
    expect(done.querySelector("[data-badge=check_mark_button]")).not.toBeNull();
    expect(done.querySelector("[data-badge=locked]")).toBeNull();
    expect(done.querySelector("[data-badge]")!.className).toMatch(/-bottom-.*-right-/);
  });

  it("a locked node shows the topic icon greyed with a 3D lock badge; the next node has neither badge", () => {
    withIcons(["u1l1"]);
    const locked = node("locked");
    expect(locked.querySelector("[data-badge=locked]")).not.toBeNull();
    expect(locked.querySelector("img")!.className).toContain("grayscale");
    expect(node("next").querySelector("[data-badge]")).toBeNull();
  });

  it("the unit reward is the 3D trophy: a lock badge until earned, a check once earned", () => {
    withIcons([]);
    const locked = document.querySelector("[data-chest=locked]")!;
    expect(src(locked)).toBe("/icons3d/trophy.png");
    expect(locked.querySelector("[data-badge=locked]")).not.toBeNull();
    cleanup();
    withIcons(["u1l1", "u1l2", "u1l3"]);
    const trailhead = document.querySelector("[data-chest=trailhead]")!;
    expect(src(trailhead)).toBe("/icons3d/trophy.png");
    expect(trailhead.querySelector("[data-badge=check_mark_button]")).not.toBeNull();
    cleanup();
    show(["u1l1", "u1l2", "u1l3", "u2l1"]);
    const earned = document.querySelector("[data-chest=earned]")!;
    expect(src(earned)).toBe("/icons3d/trophy.png");
    expect(earned.querySelector("[data-badge=check_mark_button]")).not.toBeNull();
  });

  it("the next node pulses a ring and carries a bobbing START flag; both are decoration", () => {
    withIcons([]);
    const next = screen.getByRole("button", { name: /, next$/ });
    expect(next.querySelector("[data-ring]")!.className).toContain("la-ring");
    const flag = next.querySelector("[data-bob]")!;
    expect(flag.textContent).toBe("Start");
    expect(flag.getAttribute("aria-hidden")).toBe("true");
  });

  it("every Learn option A animation is inside the no-preference media query, so Reduce Motion sees none", () => {
    const css = readFileSync("src/styles.css", "utf8");
    const start = css.indexOf(".la-draw-line {");
    const query = css.indexOf("@media (prefers-reduced-motion: no-preference)", start);
    expect(query).toBeGreaterThan(start);
    // Outside that block (the part before it) no `animation:` is declared for a la- class.
    const before = css.slice(start, query);
    expect(before).not.toMatch(/animation\s*:/);
    for (const name of [
      "la-rise",
      "la-pop",
      "la-draw",
      "la-pulse",
      "la-breathe",
      "la-flicker",
      "la-shine",
    ])
      expect(css.slice(query)).toContain(`@keyframes ${name}`);
  });

  it("coming back after a lesson, the finished node's check pops and the gold trail extends", async () => {
    // First visit: one lesson done. Leave. Second visit: two done -> the second node's check pops.
    const first = learnMap(units, new Set(["u1l1"]))!;
    const props = { continueLessonId: null, blocked: false, onBlocked: () => {} };
    const a = render(<LearnMap map={first} {...props} />);
    const walkedBefore = a.container
      .querySelector("[data-walked]")!
      .getAttribute("stroke-dasharray");
    a.unmount();
    const second = learnMap(units, new Set(["u1l1", "u1l2"]))!;
    const b = render(<LearnMap map={second} {...props} />);
    // At first paint it still shows the earlier state, with the new check popping...
    expect(b.container.querySelectorAll(".la-check-pop")).toHaveLength(0);
    const walkedStart = b.container
      .querySelector("[data-walked]")!
      .getAttribute("stroke-dasharray");
    expect(walkedStart).toBe(walkedBefore);
    // ...then moves on: the trail grows and the second lesson is done.
    await waitFor(
      () =>
        expect(
          b.container.querySelector("[data-walked]")!.getAttribute("stroke-dasharray"),
        ).not.toBe(walkedBefore),
      { timeout: 4000 },
    );
    expect(b.container.querySelectorAll("[data-node=done]")).toHaveLength(2);
    expect(b.container.querySelectorAll(".la-check-pop")).toHaveLength(1);
  });
});
