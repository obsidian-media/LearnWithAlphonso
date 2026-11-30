import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";
import { appleAppSiteAssociation } from "./apple-app-site-association";
import { NEVER_CRAWLED, robotsTxt, sitemapXml, type RouteNode } from "./seo";

const tree = routeTree as unknown as RouteNode;

/**
 * A journey share link is read in a browser by whoever was given it. These guards keep it that way: the apps must not
 * claim the address (a recipient who has the app would have it open there, outside the page's privacy headers) and
 * search must never list it.
 */
describe("the journey link address stays out of the apps, the sitemap and search", () => {
  it("the iOS universal-links file lists exactly /invite/* and /r/*", () => {
    const comps = appleAppSiteAssociation().applinks.details.flatMap((d) => d.components);
    expect(comps).toEqual([{ "/": "/invite/*" }, { "/": "/r/*" }]);
  });

  it("the Android manifest's app links name only the /invite/ and /r/ path prefixes", () => {
    const xml = readFileSync(
      path.join(process.cwd(), "android/LearnWithAlphonso/app/src/main/AndroidManifest.xml"),
      "utf8",
    );
    const web = [...xml.matchAll(/<data[^>]*android:scheme="https"[^>]*>/g)].map((m) => m[0]);
    expect(web.length).toBeGreaterThan(0);
    for (const tag of web) {
      expect(tag).toMatch(/android:pathPrefix="\/(invite|r)\/"/);
      expect(tag).not.toMatch(/android:(path|pathPattern|pathAdvancedPattern)=/);
    }
    expect(xml).not.toMatch(/\/j\//);
  });

  it("robots.txt disallows /j/ and the sitemap has no /j address", () => {
    expect(NEVER_CRAWLED).toContain("/j/");
    expect(robotsTxt(tree)).toContain("Disallow: /j/\n");
    expect(sitemapXml(tree)).not.toMatch(/\/j(\/|<)/);
  });

  it("the /j/$token route exists, and as a server handler (no page component to index)", () => {
    const route = (
      Object.values(
        (tree as { children?: Record<string, RouteNode> }).children ?? {},
      ) as RouteNode[]
    ).find((n) => n.options?.path === "/j/$token");
    expect(route).toBeDefined();
    expect(route?.options?.component).toBeUndefined();
    expect(route?.options?.server).toBeDefined();
  });
});
