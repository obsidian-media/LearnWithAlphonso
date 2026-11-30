/* eslint-disable react-refresh/only-export-components -- server-only: these render to a string, nothing here hot-reloads */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { JourneyShareView } from "@/lib/journey-share";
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
const CSS = `
:root{color-scheme:light dark;--ink:#141B3D;--soft:#5A5873;--surface:#FBF6EC;--sunk:#F4ECDC;--card:#FFFFFF;--line:#E6DCC6;--choice:#2D47B0;--tint:#EEF1FB;--right:#1B7D52}
@media (prefers-color-scheme:dark){:root{--ink:#ECE7F5;--soft:#A9AEC9;--surface:#0E1330;--sunk:#0A0E26;--card:#161C40;--line:#2A3363;--choice:#8EA2F5;--tint:#1E2858;--right:#3FBF86}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--surface);color:var(--ink);font:16px/1.5 "Avenir Next","Segoe UI",system-ui,-apple-system,sans-serif;overflow-wrap:anywhere}
main{max-width:640px;margin:0 auto;padding:24px 16px 32px}
h1{font-size:26px;line-height:1.2;margin:0 0 6px;letter-spacing:-.01em}
h2{font-size:17px;margin:14px 0 6px}
p{margin:0 0 8px}
.soft{color:var(--soft);font-size:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px 16px;margin:14px 0}
ol,ul{list-style:none;margin:0;padding:0}
.step{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line)}
.step:first-child{border-top:0}
.step .t{flex:1;min-width:0}
.dots{display:inline-flex;gap:4px}
.dots i{width:10px;height:10px;border-radius:50%;background:var(--line);display:block}
.dots i.on{background:var(--right)}
.notice{background:var(--tint);border-radius:14px;padding:10px 14px;font-size:14px;color:var(--soft);margin:14px 0}
.phrases li{padding:3px 0}
footer{margin-top:22px;border-top:1px solid var(--line);padding-top:12px}
a{color:var(--choice)}
a:focus-visible{outline:3px solid var(--choice);outline-offset:2px}
`;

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
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
      </head>
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}

const fullDate = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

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
      {view.date ? (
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
