import { createFileRoute } from "@tanstack/react-router";

/**
 * The public journey link page, https://learnwithalphonso.com/j/<token>. Server-only: there is no component, so the app
 * shell (analytics, error reporting, sign-in code) never renders on it. The handler builds a finished HTML document with
 * its own privacy headers and answers every link that is not live in exactly the same way (see
 * src/lib/journey-public.server.ts for the promises and src/routes/j.token.test.tsx for the tests).
 *
 * It is not a page for search (the sitemap skips dynamic routes; robots.txt disallows /j/ in src/lib/seo.ts), and it is
 * never in the apps' link files (the AASA and Android manifest list only /invite and /r), so a recipient who has the
 * app still gets it in the browser.
 */
export const Route = createFileRoute("/j/$token")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { handleSharePage } = await import("@/lib/journey-public.server");
        return handleSharePage(request, params.token);
      },
    },
  },
});
