// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";

const navigate = vi.fn();
let searchParams: { next?: string; mode?: "signup" } = {};
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    useNavigate: () => navigate,
  };
});

const getSession = vi.fn();
const getUser = vi.fn();
const signOut = vi.fn();
const signInWithPassword = vi.fn();
const signUp = vi.fn();
const resetPasswordForEmail = vi.fn();
const signInWithOAuth = vi.fn();
const verifyOtp = vi.fn();
const resend = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession,
      getUser,
      signOut,
      signInWithPassword,
      signUp,
      resetPasswordForEmail,
      signInWithOAuth,
      verifyOtp,
      resend,
    },
  },
}));

const { Route } = await import("./auth");
// Route.useSearch needs a <RouterProvider> in the real implementation;
// this test doesn't set one up, so it's overridden directly like the
// other route tests that stub Route.useLoaderData.
// @ts-expect-error -- see above
Route.useSearch = () => searchParams;

function renderPage() {
  const AuthPage = Route.options.component!;
  return render(<AuthPage />);
}

beforeEach(() => {
  navigate.mockClear();
  searchParams = {};
  getSession.mockReset();
  getSession.mockResolvedValue({ data: { session: null } });
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  signOut.mockReset();
  signOut.mockResolvedValue({ error: null });
  sessionStorage.clear();
  signInWithPassword.mockReset();
  signUp.mockReset();
  resetPasswordForEmail.mockReset();
  signInWithOAuth.mockReset();
  verifyOtp.mockReset();
  resend.mockReset();
  Object.defineProperty(window, "location", {
    value: { ...window.location, href: "" },
    writable: true,
    configurable: true,
  });
});

describe("validateSearch", () => {
  const validate = Route.options.validateSearch! as (s: Record<string, unknown>) => {
    next?: string;
  };

  it("accepts a relative path", () => {
    expect(validate({ next: "/profile" })).toEqual({ next: "/profile" });
  });

  it("drops a protocol-relative URL (open-redirect guard)", () => {
    expect(validate({ next: "//evil.com" })).toEqual({});
  });

  it("drops a non-string value", () => {
    expect(validate({ next: 123 })).toEqual({});
  });

  it("drops a missing next", () => {
    expect(validate({})).toEqual({});
  });

  it("keeps mode=signup (the first run's Continue with email) and drops any other mode", () => {
    expect(validate({ mode: "signup", next: "/hello" })).toEqual({
      mode: "signup",
      next: "/hello",
    });
    expect(validate({ mode: "admin" })).toEqual({});
  });

  it("drops an absolute URL that doesn't start with /", () => {
    expect(validate({ next: "https://evil.com" })).toEqual({});
  });
});

describe("Auth page", () => {
  it("opens on Create your account when the first run sends the learner here, with their name", async () => {
    localStorage.setItem("lwa.firstRun.v1", JSON.stringify({ name: "Sam" }));
    searchParams = { mode: "signup", next: "/hello" };
    renderPage();
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Display name")).toHaveValue("Sam");
    localStorage.removeItem("lwa.firstRun.v1");
  });

  it("titles the tab Create account on the sign-up form and Sign in otherwise", () => {
    const head = Route.options.head! as (ctx: { match: { search: unknown } }) => {
      meta: { title?: string; property?: string; content?: string }[];
    };
    const title = (search: unknown) =>
      head({ match: { search } }).meta.find((m) => m.title !== undefined)?.title;
    expect(title({ mode: "signup" })).toBe("Create account — Alphonso");
    expect(title({})).toBe("Sign in — Alphonso");
    const og = head({ match: { search: { mode: "signup" } } }).meta.find(
      (m) => m.property === "og:title",
    );
    expect(og?.content).toBe("Create account — Alphonso");
  });

  it("head() works with no argument (the SEO test calls it bare) and falls back to Sign in", () => {
    const head = Route.options.head! as unknown as () => {
      meta: { title?: string }[];
    };
    expect(() => head()).not.toThrow();
    expect(head().meta.find((m) => m.title !== undefined)?.title).toBe("Sign in — Alphonso");
  });

  it("titles every screen to fit its heading, including Check your email", async () => {
    const { authTitle } = await import("../lib/auth-form");
    expect(authTitle("verify")).toBe("Check your email — Alphonso");
    expect(authTitle("forgot")).toBe("Reset your password — Alphonso");
    expect(authTitle("signup")).toBe("Create account — Alphonso");
    expect(authTitle("signin")).toBe("Sign in — Alphonso");
  });

  it("the tab title follows the form when the learner reaches the code screen", async () => {
    sessionStorage.setItem("lwa.auth.verifyEmail.v1", "sam@example.com");
    renderPage();
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Check your email" })).toBeInTheDocument(),
    );
    expect(document.title).toBe("Check your email — Alphonso");
  });

  it("explains an invalid email and a short password inline, only after blur, never while typing", async () => {
    searchParams = { mode: "signup" };
    const user = userEvent.setup();
    renderPage();
    const email = screen.getByLabelText("Email");
    const password = screen.getByLabelText("Password");

    await user.type(email, "not-an-email");
    expect(screen.queryByText(/doesn't look right/)).not.toBeInTheDocument();
    await user.tab(); // leaves the email
    const emailMsg = screen.getByText(/That email address doesn't look right/);
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email.getAttribute("aria-describedby")).toBe(emailMsg.id);

    await user.type(password, "short");
    expect(screen.queryByText(/Use at least 10 characters/)).not.toBeInTheDocument();
    await user.tab();
    const passwordMsg = screen.getByText(/Use at least 10 characters/);
    expect(password).toHaveAttribute("aria-invalid", "true");
    expect(password.getAttribute("aria-describedby")).toBe(passwordMsg.id);

    // Fixing the field clears the message at once.
    await user.clear(email);
    await user.type(email, "sam@example.com");
    expect(screen.queryByText(/doesn't look right/)).not.toBeInTheDocument();
    expect(email).not.toHaveAttribute("aria-invalid");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("on a submit attempt with an empty form shows both messages, focuses the first and sends nothing", async () => {
    searchParams = { mode: "signup" };
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(screen.getByText("Enter your email address.")).toBeInTheDocument();
    expect(screen.getByText("Enter your password.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveFocus();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("on a device that answered Under 13, shows the kind stop and no way to make an account", async () => {
    localStorage.setItem("lwa.under13.v1", "1");
    searchParams = { mode: "signup" };
    renderPage();
    expect(
      screen.getByRole("heading", { name: "Thanks for wanting to learn with me!" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Google/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create account" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
    expect(signInWithOAuth).not.toHaveBeenCalled();
    localStorage.removeItem("lwa.under13.v1");
  });

  it("redirects to /learn immediately if already signed in", async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
    renderPage();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/learn", replace: true }));
  });

  it("does not loop back to `next` on a session the server refuses: it is dropped and the form stays", async () => {
    searchParams = { next: "/profile" };
    getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
    getUser.mockResolvedValue({
      data: { user: null },
      error: Object.assign(new Error("invalid JWT"), { name: "AuthApiError", status: 403 }),
    });
    renderPage();
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "local" }));
    expect(window.location.href).toBe("");
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });

  it("still goes on when the session cannot be checked because the network is down", async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
    getUser.mockResolvedValue({
      data: { user: null },
      error: Object.assign(new Error("Failed to fetch"), { name: "AuthRetryableFetchError" }),
    });
    renderPage();
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/learn", replace: true }));
    expect(signOut).not.toHaveBeenCalled();
  });

  it.each([
    ["a 500", { name: "AuthApiError", status: 500 }],
    ["a 429", { name: "AuthApiError", status: 429 }],
  ])(
    "does not sign the learner out when the auth server answers %s (an outage)",
    async (_, err) => {
      getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
      getUser.mockResolvedValue({
        data: { user: null },
        error: Object.assign(new Error("server trouble"), err),
      });
      renderPage();
      await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/learn", replace: true }));
      expect(signOut).not.toHaveBeenCalled();
    },
  );

  it("drops a session whose user is gone (user_not_found), marked so the sign-up draft is kept", async () => {
    getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
    getUser.mockResolvedValue({
      data: { user: null },
      error: Object.assign(new Error("User not found"), {
        name: "AuthApiError",
        code: "user_not_found",
      }),
    });
    renderPage();
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "local" }));
    const { takeStaleSessionDrop } = await import("@/lib/auth-offline");
    expect(takeStaleSessionDrop()).toBe(true);
    expect(takeStaleSessionDrop()).toBe(false);
  });

  it("redirects to the 'next' path via a full navigation if already signed in", async () => {
    searchParams = { next: "/profile" };
    getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
    renderPage();
    await waitFor(() => expect(window.location.href).toBe("/profile"));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("signs in and redirects to /learn on success", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22-river");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(signInWithPassword).toHaveBeenCalledWith({
        email: "ada@example.com",
        password: "hunter22-river",
      }),
    );
    expect(navigate).toHaveBeenCalledWith({ to: "/learn", replace: true });
  });

  it("says in plain words why sign-in failed, never the raw server text", async () => {
    signInWithPassword.mockResolvedValue({
      error: Object.assign(new Error("Invalid login credentials"), { code: "invalid_credentials" }),
    });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(
      await screen.findByText("That email and password don't match. Check them and try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Invalid login credentials")).not.toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("an unknown failure gets a calm generic line, not the server's text", async () => {
    signInWithPassword.mockResolvedValue({ error: new Error("unexpected_failure: pg 500") });
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "wrongpass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByText("Something went wrong. Please try again.")).toBeInTheDocument();
    expect(screen.queryByText(/pg 500/)).not.toBeInTheDocument();
  });

  it("an unconfirmed account's sign-in goes to the code screen for that address", async () => {
    signInWithPassword.mockResolvedValue({
      error: Object.assign(new Error("Email not confirmed"), { code: "email_not_confirmed" }),
    });
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22-river");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByLabelText("6-digit code")).toBeInTheDocument();
    // This sign-in sent nothing: the screen asks for a new code rather than pointing at one that never came.
    expect(
      screen.getByText(/ada@example.com isn't confirmed yet. Tap Send a new code/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/We sent a 6-digit code/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send a new code" })).toBeInTheDocument();
  });

  it("signs up without inventing a display name from the email, and confirms to /placement", async () => {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /Create an account/ }));
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22-river");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() =>
      expect(signUp).toHaveBeenCalledWith({
        email: "ada@example.com",
        password: "hunter22-river",
        options: {
          // New signups confirm into the placement test, not a cold
          // /learn -- see auth.tsx's signup branch (V4 pkg 3 onboarding).
          emailRedirectTo: `${window.location.origin}/placement`,
          data: {},
        },
      }),
    );
    // The confirmation email carries a 6-digit code and no link, so the page asks for the code.
    expect(await screen.findByText(/sent a 6-digit code to ada@example.com/)).toBeInTheDocument();
    expect(screen.queryByText(/confirmation link/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("refuses a new password shorter than 10 characters without calling Supabase", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: /Create an account/ }));
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "short1234");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(
      await screen.findByText("Use at least 10 characters for your password."),
    ).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  async function signUpWithoutSession(user: ReturnType<typeof userEvent.setup>) {
    signUp.mockResolvedValue({ data: { session: null }, error: null });
    renderPage();
    await user.click(screen.getByRole("button", { name: /Create an account/ }));
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22-river");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    return screen.findByLabelText("6-digit code");
  }

  it("confirms a new account with the emailed code and goes to placement", async () => {
    verifyOtp.mockResolvedValue({ data: { session: { access_token: "tok" } }, error: null });
    const user = userEvent.setup();
    await user.type(await signUpWithoutSession(user), " 637 360 ");
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() =>
      expect(verifyOtp).toHaveBeenCalledWith({
        email: "ada@example.com",
        token: "637360",
        type: "signup",
      }),
    );
    expect(navigate).toHaveBeenCalledWith({ to: "/placement", replace: true });
  });

  it("keeps the code screen and shows the error when the code is wrong", async () => {
    verifyOtp.mockResolvedValue({
      data: { session: null },
      error: new Error("Token has expired or is invalid"),
    });
    const user = userEvent.setup();
    await user.type(await signUpWithoutSession(user), "111111");
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(
      await screen.findByText("That code is wrong or has expired. Check it, or send a new code."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("does not send a code that is not 6 digits", async () => {
    const user = userEvent.setup();
    await user.type(await signUpWithoutSession(user), "1234");
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    expect(await screen.findByText("Enter the 6-digit code from the email.")).toBeInTheDocument();
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("resends the sign-up code to the same address", async () => {
    resend.mockResolvedValue({ data: {}, error: null });
    const user = userEvent.setup();
    await signUpWithoutSession(user);
    await user.click(screen.getByRole("button", { name: "Send a new code" }));

    await waitFor(() =>
      expect(resend).toHaveBeenCalledWith({
        type: "signup",
        email: "ada@example.com",
        options: { emailRedirectTo: `${window.location.origin}/placement` },
      }),
    );
    expect(await screen.findByText(/sent a new code/)).toBeInTheDocument();
  });

  it("a refresh on the code screen keeps the address, so the code can still be entered", async () => {
    verifyOtp.mockResolvedValue({ data: { session: { access_token: "tok" } }, error: null });
    const user = userEvent.setup();
    const first = await signUpWithoutSession(user);
    expect(first).toBeInTheDocument();
    cleanup(); // the reload

    renderPage();
    expect(screen.getByLabelText("6-digit code")).toBeInTheDocument();
    expect(screen.getByText(/sent a 6-digit code to ada@example.com/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("6-digit code"), "637360");
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() =>
      expect(verifyOtp).toHaveBeenCalledWith({
        email: "ada@example.com",
        token: "637360",
        type: "signup",
      }),
    );
    // Used: a later visit starts on the ordinary form again.
    expect(sessionStorage.getItem("lwa.auth.verifyEmail.v1")).toBeNull();
  });

  it("first renders what the server rendered, so a refresh on the code screen is not a hydration mismatch", () => {
    sessionStorage.setItem("lwa.auth.verifyEmail.v1", "ada@example.com");
    const AuthPage = Route.options.component!;
    // The server cannot see session storage: its HTML is the ordinary form, never the code screen.
    const html = renderToString(<AuthPage />);
    expect(html).not.toContain("6-digit code");
    expect(html).not.toContain("ada@example.com");
    sessionStorage.removeItem("lwa.auth.verifyEmail.v1");
  });

  it("Use a different email forgets the remembered address", async () => {
    const user = userEvent.setup();
    await signUpWithoutSession(user);
    await user.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(sessionStorage.getItem("lwa.auth.verifyEmail.v1")).toBeNull();
  });

  it("shows the Terms of Use and Privacy Policy footer with links", () => {
    renderPage();
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "P" &&
          (el.textContent ?? "").startsWith(
            "By continuing, you agree to the Terms of Use and acknowledge the Privacy Policy.",
          ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Terms of Use" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
  });

  it("signs up and redirects to placement immediately when a session is returned right away", async () => {
    signUp.mockResolvedValue({ data: { session: { access_token: "tok" } }, error: null });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /Create an account/ }));
    await user.type(screen.getByLabelText("Display name"), "Grace");
    await user.type(screen.getByLabelText("Email"), "grace@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22-river");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() =>
      expect(signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({ data: { display_name: "Grace" } }),
        }),
      ),
    );
    expect(navigate).toHaveBeenCalledWith({ to: "/placement", replace: true });
  });

  it("respects an explicit 'next' on signup instead of routing to placement", async () => {
    searchParams = { next: "/profile" };
    signUp.mockResolvedValue({ data: { session: { access_token: "tok" } }, error: null });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /Create an account/ }));
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "hunter22-river");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() =>
      expect(signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          options: expect.objectContaining({
            emailRedirectTo: `${window.location.origin}/profile`,
          }),
        }),
      ),
    );
    await waitFor(() => expect(window.location.href).toBe("/profile"));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("makes the text links under the form full 44px targets in the readable ink colour", () => {
    renderPage();
    for (const name of ["Forgot your password?", "New here? Create an account"]) {
      const link = screen.getByRole("button", { name });
      expect(link).toHaveClass("min-h-11", "w-full", "text-ds-ink", "underline");
      expect(link).not.toHaveClass("text-ds-ink-soft", "text-xs");
    }
  });

  it("requests a password reset link and shows a notice", async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Forgot your password?" }));
    expect(screen.getByRole("heading", { name: "Reset your password" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));

    await waitFor(() =>
      expect(resetPasswordForEmail).toHaveBeenCalledWith("ada@example.com", {
        redirectTo: `${window.location.origin}/reset-password`,
      }),
    );
    expect(await screen.findByText(/we've sent a link/)).toBeInTheDocument();
  });

  it("shows an error when Google sign-in fails", async () => {
    signInWithOAuth.mockResolvedValue({ error: new Error("OAuth unavailable") });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Continue with Google" }));

    expect(
      await screen.findByText("Google sign-in didn't work. Please try again."),
    ).toBeInTheDocument();
  });

  it("passes the 'next' param through to the Google redirect URL", async () => {
    searchParams = { next: "/profile" };
    signInWithOAuth.mockResolvedValue({ error: null });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Continue with Google" }));

    await waitFor(() =>
      expect(signInWithOAuth).toHaveBeenCalledWith({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth?next=%2Fprofile`,
        },
      }),
    );
  });

  it("clears error/notice and switches back to sign-in from forgot-password mode", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Forgot your password?" }));
    await user.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });
});
