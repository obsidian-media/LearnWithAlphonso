/**
 * The inline stylesheet of the public journey link page. It lives outside src/components on purpose: that page is a
 * standalone document with no access to the app's design tokens (it loads no stylesheet), so it carries its own Royal
 * light and Royal night values, which follow the viewer's device setting.
 */
export const PUBLIC_PAGE_CSS = `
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
