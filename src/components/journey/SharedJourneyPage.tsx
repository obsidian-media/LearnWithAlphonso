/* eslint-disable react-refresh/only-export-components -- server-only: these render to a string, nothing here hot-reloads */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { JourneyShareView } from "@/lib/journey-share";
import { PUBLIC_PAGE_CSS } from "@/lib/journey-public-style";
import { journeyText } from "./journey-text";

/**
 * The public page behind a journey share link (`/j/<token>`), as one static HTML document: no script, no font, no image
 * and no request of any kind after the page itself (the stylesheet is inline). It is not rendered inside the app shell,
 * because the shell loads the app's analytics, error reporting and sign-in code, and a page that holds a private link
 * must not hand its address to any of them.
 *
 * The words are the shared copy fixture's. Every learner-supplied value (the label) goes through React as a text node,
 * so it is escaped: `O'Neil` shows as typed and nothing a learner types can be markup.
 *
 * Colours follow the viewer's own light or dark setting (Royal light, Royal night). There is no theme choice here on
 * purpose: remembering one would take a cookie or storage, and this page keeps neither.
 */

function Document({ title, children }: { title: string; children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <meta name="referrer" content="no-referrer" />
        <title>{title}</title>
        {/* An empty icon: the browser asks for no /favicon.ico on a page that should make no second request. */}
        <link rel="icon" href="data:," />
        <style dangerouslySetInnerHTML={{ __html: PUBLIC_PAGE_CSS }} />
      </head>
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}

/** "1 March 2027"; a date that does not parse gives "" (the line is then left out, never "Invalid Date"). */
export const fullDate = (day: string): string => {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
};

function Footer({ learnMore = true }: { learnMore?: boolean }) {
  return (
    <footer>
      <p className="soft">{journeyText("share_view_footer")}</p>
      {learnMore ? (
        <p className="soft">
          <a href="https://learnwithalphonso.com/" rel="noopener noreferrer">
            {journeyText("share_view_learn_more")}
          </a>
        </p>
      ) : null}
    </footer>
  );
}

function LivePage({ view }: { view: JourneyShareView }) {
  return (
    <Document title={journeyText("share_title")}>
      <h1>{journeyText("share_view_working_on", { label: view.label, title: view.title })}</h1>
      {view.date && fullDate(view.date) ? (
        <p className="soft">{journeyText("share_view_date", { date: fullDate(view.date) })}</p>
      ) : null}
      <section className="card" aria-label={journeyText("share_title")}>
        {view.steps ? (
          <ol>
            {view.steps.map((s) => (
              <li className="step" key={s.title}>
                <span
                  className="dots"
                  role="img"
                  aria-label={journeyText("share_view_stage_count", { n: s.stagesDone })}
                >
                  {[1, 2, 3].map((n) => (
                    <i key={n} className={s.stagesDone >= n ? "on" : ""} />
                  ))}
                </span>
                <span className="t">{s.title}</span>
                <span className="soft">
                  {journeyText("share_view_stage_count", { n: s.stagesDone })}
                </span>
              </li>
            ))}
          </ol>
        ) : view.total ? (
          <p>
            {journeyText("share_view_total", {
              stages: view.total.stagesDone,
              steps: view.total.stepsTouched,
              total: view.total.stepsTotal,
            })}
          </p>
        ) : null}
        {view.phrases.length > 0 ? (
          <div>
            <h2>{journeyText("share_phrases_heading")}</h2>
            <ul className="phrases">
              {view.phrases.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p className="soft">{journeyText("share_phrases_note")}</p>
          </div>
        ) : null}
      </section>
      <p className="notice">{journeyText("share_never_included")}</p>
      <Footer />
    </Document>
  );
}

function MessagePage({ heading, body }: { heading: string; body: string }) {
  return (
    <Document title={heading}>
      <h1>{heading}</h1>
      <p className="soft">{body}</p>
      <Footer />
    </Document>
  );
}

const html = (node: ReactNode): string => `<!doctype html>${renderToStaticMarkup(node)}`;

export const renderSharedJourney = (view: JourneyShareView): string =>
  html(<LivePage view={view} />);

/** The one page every link that is not live gets (unknown, malformed, expired, stopped, ended): identical bytes. */
export const renderUnavailablePage = (): string =>
  html(
    <MessagePage
      heading={journeyText("share_view_unavailable")}
      body={journeyText("share_view_unavailable_body")}
    />,
  );

/** The page for a database that could not answer: a retry, which is not "not available". */
export const renderRetryPage = (): string =>
  html(<MessagePage heading={journeyText("retry")} body={journeyText("share_view_retry")} />);

export const renderBusyPage = (): string =>
  html(<MessagePage heading={journeyText("retry")} body={journeyText("share_view_busy")} />);
