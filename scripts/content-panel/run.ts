/**
 * The French and Spanish review panel runner (backlog 0.0-ay; logic in src/lib/content-panel/panel.ts).
 *
 *   bun scripts/content-panel/run.ts                 # dry run: builds the sample, prints the estimate, no network
 *   bun scripts/content-panel/run.ts --check-models  # reads OpenRouter's public model list: ids and prices, no key, no cost
 *   OPENROUTER_API_KEY=... bun scripts/content-panel/run.ts --run [--max-usd 5]
 *
 * Named content instead of the lesson sample (owner decision 2026-11-29: AI panel, not a native reviewer; say
 * "AI-reviewed"): --journeys (every learner-facing line of the journey templates, judged in each journey's own variety)
 * and --notification-copy (the French and Spanish notification and rehearsal-reminder copy), and --journeys-en (the English
 * job-interview journey, judged as British English by an English rubric: owner decision 2026-12-02, "AI reviewers").
 * Any of them replace the
 * sample; the modes (dry run, --check-models, --run) and the report are the same. --report <path> also writes the
 * summary there (a docs/ path to commit it). Every mode that does not call a model works with no key.
 *
 * Options: --seed (default 20261106), --claude <id|auto>, --mistral <id|auto>, --out <dir>
 * (default .content-panel/, git-ignored: raw replies stay out of git), --max-usd (default 5).
 *
 * The key is read from the file named by OPENROUTER_API_KEY_FILE (read at the point of use: its first non-empty line,
 * a bare token or an OPENROUTER_API_KEY=... line), else from OPENROUTER_API_KEY. It is never printed, logged or written
 * (src/lib/content-panel/key.ts redacts it from any error and reply before they are printed or saved to raw-*.json): requests
 * carry it in a header, and errors print the status and the body, which does not echo it.
 * Calls are not pinned to a provider, so the owner's own Anthropic and Mistral keys in OpenRouter
 * (BYOK) are used when they are set, and OpenRouter's capacity otherwise. Each reply's serving
 * provider is recorded and reported.
 *
 * Cost control: the run is refused when its estimate (at the models' listed prices, a margin on top)
 * is above --max-usd, and it stops early if the cost OpenRouter reports passes --max-usd.
 */
import fs from "node:fs";
import path from "node:path";
import {
  BATCH_SIZE,
  MODEL_FAMILY,
  batchMessage,
  callCost,
  batches,
  clearCut,
  combine,
  estimateCost,
  batchVariety,
  parseVerdicts,
  samplePanelItems,
  summaryMarkdown,
  systemPrompt,
  type PanelItem,
  type ReviewLang,
  type Pricing,
  type Verdict,
} from "../../src/lib/content-panel/panel";
import { parseKeyFile, redact } from "../../src/lib/content-panel/key";
import { selectedItems, selectorsFromArgv } from "../../src/lib/content-panel/selected";

const API = "https://openrouter.ai/api/v1";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1]! : fallback;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const selectors = selectorsFromArgv(process.argv);
const seed = arg("seed", "20261106");
/** Names this run's files: a selected run never overwrites the lesson sample's raw replies. */
const tag = selectors.length ? `${seed}-${selectors.join("+")}` : seed;
const maxUsd = Number(arg("max-usd", "5"));
// A cap that is not a positive number ("--max-usd 5$" reads as NaN) makes every comparison with it
// false: the run would be neither refused nor stopped.
if (!Number.isFinite(maxUsd) || maxUsd <= 0) {
  console.error("--max-usd must be a positive number of US dollars.");
  process.exit(1);
}
const outDir = path.resolve(arg("out", ".content-panel"));
const reportPath = arg("report", "");
/** Assumed prices for the dry run, before the live list is read: above today's list prices on purpose. */
const ASSUMED: Record<"claude" | "mistral", Pricing> = {
  claude: { prompt: 3, completion: 15 },
  mistral: { prompt: 2, completion: 6 },
};
/** The estimate is multiplied by this before it is compared with --max-usd (retries, longer replies). */
const MARGIN = 1.5;

type Model = { id: string; created?: number; pricing?: { prompt?: string; completion?: string } };

const FAMILY = MODEL_FAMILY;
/** Models that cannot turn reasoning off, so they need a large budget (see review()). */
const REASONING_MODEL = /^mistralai\/mistral-large-4/;

async function listModels(): Promise<Model[]> {
  const res = await fetch(`${API}/models`);
  if (!res.ok) throw new Error(`models list: HTTP ${res.status}`);
  return ((await res.json()) as { data: Model[] }).data;
}

function resolveModel(which: "claude" | "mistral", wanted: string, list: Model[]): Model {
  if (wanted !== "auto") {
    const m = list.find((x) => x.id === wanted);
    if (!m) throw new Error(`${which}: ${wanted} is not in OpenRouter's model list`);
    return m;
  }
  const candidates = list
    .filter((m) => FAMILY[which].test(m.id))
    .sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  if (!candidates[0]) throw new Error(`${which}: no model matches ${FAMILY[which]}`);
  return candidates[0];
}

const perMillion = (m: Model, fallback: Pricing): Pricing => ({
  prompt: Number(m.pricing?.prompt ?? NaN) * 1e6 || fallback.prompt,
  completion: Number(m.pricing?.completion ?? NaN) * 1e6 || fallback.completion,
});

type Call = {
  text: string;
  provider: string;
  cost: number;
};

async function review(
  key: string,
  model: string,
  price: Pricing,
  lang: ReviewLang,
  batch: PanelItem[],
): Promise<Call> {
  const variety = batchVariety(batch);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${API}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "X-Title": "LearnWithAlphonso content panel",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        // Mistral Large 4 always reasons ("none" is refused) and at "low" still spends about 1,500
        // tokens an item before it answers; with a small budget it returned no answer at all.
        ...(REASONING_MODEL.test(model)
          ? { max_tokens: 40_000, reasoning: { effort: "low", exclude: true } }
          : { max_tokens: Math.max(1500, batch.length * 220) }),
        usage: { include: true },
        provider: { data_collection: "deny" },
        messages: [
          { role: "system", content: systemPrompt(lang, { variety }) },
          { role: "user", content: batchMessage(batch) },
        ],
      }),
    });
    // A free-tier Mistral account rate-limits back-to-back requests; wait longer each time.
    if (res.status === 429 && attempt < 7) {
      await new Promise((r) => setTimeout(r, 3000 * attempt));
      continue;
    }
    const body = (await res.json().catch(() => ({}))) as {
      provider?: string;
      choices?: { message?: { content?: string } }[];
      usage?: { cost?: number; prompt_tokens?: number; completion_tokens?: number };
      error?: { message?: string; metadata?: { raw?: string } };
    };
    if (!res.ok)
      throw new Error(
        `${model}: HTTP ${res.status} ${body.error?.message ?? ""} ${body.error?.metadata?.raw ?? ""}`,
      );
    return {
      text: body.choices?.[0]?.message?.content ?? "",
      provider: body.provider ?? "unknown",
      cost: callCost(body.usage, price),
    };
  }
}

/** The key: OPENROUTER_API_KEY_FILE when set (the playbook's form), else OPENROUTER_API_KEY. Never printed. */
function readKey(): string {
  const file = process.env.OPENROUTER_API_KEY_FILE;
  if (file) {
    if (!fs.existsSync(file)) return "";
    const parsed = parseKeyFile(fs.readFileSync(file, "utf8"));
    if ("error" in parsed) {
      console.error(`OPENROUTER_API_KEY_FILE: ${parsed.error}.`);
      process.exit(1);
    }
    return parsed.key;
  }
  return process.env.OPENROUTER_API_KEY?.trim() ?? "";
}

const items: Record<ReviewLang, PanelItem[]> = selectors.length
  ? {
      fr: selectedItems("fr", selectors),
      es: selectedItems("es", selectors),
      en: selectedItems("en", selectors),
    }
  : { fr: samplePanelItems("fr", seed), es: samplePanelItems("es", seed), en: [] };
const work = (["fr", "es", "en"] as const).flatMap((lang) =>
  batches(items[lang], BATCH_SIZE).map((batch) => ({ lang, batch })),
);
const all = [...items.fr, ...items.es, ...items.en];
const bySource = (lang: ReviewLang) =>
  Object.entries(
    items[lang].reduce<Record<string, number>>((acc, it) => {
      acc[it.source] = (acc[it.source] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
console.log(
  `Items: FR ${items.fr.length} (${bySource("fr")}); ES ${items.es.length} (${bySource("es")})` +
    (items.en.length ? `; EN ${items.en.length} (${bySource("en")})` : ""),
);
console.log(`Batches: ${work.length} per reviewer, ${work.length * 2} calls in all`);

let pricing = ASSUMED;
let models = { claude: "auto", mistral: "auto" };
if (flag("check-models") || flag("run")) {
  const list = await listModels();
  const c = resolveModel("claude", arg("claude", "auto"), list);
  const m = resolveModel("mistral", arg("mistral", "auto"), list);
  models = { claude: c.id, mistral: m.id };
  pricing = { claude: perMillion(c, ASSUMED.claude), mistral: perMillion(m, ASSUMED.mistral) };
  console.log(
    `Claude reviewer: ${c.id} ($${pricing.claude.prompt}/$${pricing.claude.completion} per M tokens)`,
  );
  console.log(
    `Mistral reviewer: ${m.id} ($${pricing.mistral.prompt}/$${pricing.mistral.completion} per M tokens)`,
  );
}
const estClaude = estimateCost(work, pricing.claude);
const estMistral = estimateCost(work, pricing.mistral);
const estimate = (estClaude.usd + estMistral.usd) * MARGIN;
console.log(
  `Estimate: ${estClaude.promptTokens} prompt + ${estClaude.completionTokens} completion tokens per reviewer; ` +
    `Claude $${estClaude.usd.toFixed(2)}, Mistral $${estMistral.usd.toFixed(2)}; with x${MARGIN} margin $${estimate.toFixed(2)} (cap $${maxUsd}).`,
);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `items-${tag}.json`), JSON.stringify(all, null, 1));

if (!flag("run")) {
  console.log(
    `Dry run: no review calls made. Sample written to ${path.join(outDir, `items-${tag}.json`)}.`,
  );
  process.exit(0);
}
if (estimate > maxUsd) {
  console.error(`Refused: the estimate $${estimate.toFixed(2)} is above the cap $${maxUsd}.`);
  process.exit(1);
}
const key = readKey();
if (!key) {
  console.error(
    "OPENROUTER_API_KEY (or OPENROUTER_API_KEY_FILE) is not set, or the file is empty.",
  );
  process.exit(1);
}

type Who = "claude" | "mistral";
type LogEntry = {
  batch: number;
  who: Who;
  model: string;
  provider?: string;
  cost?: number;
  errors?: string[];
  text?: string;
  error?: string;
};
const verdicts: Record<Who, Verdict[]> = { claude: [], mistral: [] };
const providers: Record<Who, Set<string>> = { claude: new Set(), mistral: new Set() };
const spentBy: Record<Who, number> = { claude: 0, mistral: 0 };
let log: LogEntry[] = [];
// --only <claude|mistral> reruns one reviewer and keeps the other's replies from the last run of
// this seed (its raw log), so a reviewer that failed does not cost the other one a second pass.
const only = arg("only", "") as Who | "";
const reviewers: Who[] = only ? [only] : ["claude", "mistral"];
const rawPath = path.join(outDir, `raw-${tag}.json`);
if (only && fs.existsSync(rawPath)) {
  const keep = (JSON.parse(fs.readFileSync(rawPath, "utf8")) as LogEntry[]).filter(
    (e) => e.who !== only,
  );
  for (const e of keep) {
    if (e.text === undefined) continue;
    const parsed = parseVerdicts(
      e.text,
      work[e.batch]!.batch.map((it) => it.key),
    );
    verdicts[e.who].push(...parsed.verdicts);
    if (e.provider) providers[e.who].add(e.provider);
    // A reply from before BYOK costs were counted reports $0: count its estimated tokens at list price.
    spentBy[e.who] +=
      e.cost ||
      estimateCost([{ lang: work[e.batch]!.lang, batch: work[e.batch]!.batch }], pricing[e.who])
        .usd;
    models[e.who] = e.model;
  }
  log = keep;
  console.log(`Kept ${keep.length} earlier replies from the other reviewer.`);
}
let spent = 0;
let stopped = false;
for (const [i, w] of work.entries()) {
  for (const who of reviewers) {
    if (spentBy.claude + spentBy.mistral >= maxUsd) {
      stopped = true;
      break;
    }
    const keys = w.batch.map((it) => it.key);
    try {
      const call = await review(key, models[who], pricing[who], w.lang, w.batch);
      spent += call.cost;
      spentBy[who] += call.cost;
      providers[who].add(call.provider);
      const parsed = parseVerdicts(call.text, keys);
      verdicts[who].push(...parsed.verdicts);
      log.push({
        batch: i,
        who,
        model: models[who],
        provider: call.provider,
        cost: call.cost,
        errors: parsed.errors,
        text: redact(call.text, key),
      });
      console.log(
        `batch ${i + 1}/${work.length} ${who}: ${parsed.verdicts.length}/${keys.length} verdicts, served by ${call.provider}, $${call.cost.toFixed(4)} (total $${spent.toFixed(2)})`,
      );
    } catch (e) {
      const message = redact((e as Error).message, key);
      log.push({ batch: i, who, model: models[who], error: message });
      console.error(`batch ${i + 1} ${who}: ${message}`);
    }
    // A free-tier Mistral account allows about one request a second (scripts/benchmark-llm.ts).
    if (who === "mistral") await new Promise((r) => setTimeout(r, 2500));
  }
  if (stopped) {
    console.error(`Stopped: cost $${spent.toFixed(2)} reached the cap.`);
    break;
  }
}

const stamp = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(outDir, `raw-${tag}.json`), JSON.stringify(log, null, 1));
fs.writeFileSync(path.join(outDir, `verdicts-${tag}.json`), JSON.stringify(verdicts, null, 1));
const combined = combine(
  all.map((it) => it.key),
  verdicts.claude,
  verdicts.mistral,
);
const textOf = new Map(all.map((it) => [it.key, it.text]));
const md = summaryMarkdown({
  ...(selectors.length
    ? {
        title: `# AI review panel: ${selectors.join(" and ")} (${stamp})`,
        intro: [
          items.en.length && !items.fr.length && !items.es.length
            ? "This content is **AI-reviewed** (owner decision, 2026-12-02): two AI reviewers from different providers read every learner-facing line of the English journey as British English, at A2 to B1, in an interview register. It is not native-reviewed."
            : "This content is **AI-reviewed** (owner decision, 2026-11-29): two AI reviewers from different providers read every learner-facing line, journeys in their own variety (Québec French, Spain Spanish). It is not native-reviewed.",
          'Fix or answer every row, re-run until clean, then record the review on each journey (`review: { kind: "ai-panel", report, date }`) in the same PR.',
        ],
      }
    : {}),
  date: stamp,
  seed,
  reviewers: [
    { label: "Claude", model: models.claude, providers: [...providers.claude] },
    { label: "Mistral", model: models.mistral, providers: [...providers.mistral] },
  ],
  itemsByLang: { fr: items.fr.length, es: items.es.length, en: items.en.length },
  combined,
  costUsd: spentBy.claude + spentBy.mistral,
  reviewedKeys: all.map((it) => it.key),
  textOf: (k) => textOf.get(k) ?? "",
});
fs.writeFileSync(path.join(outDir, `summary-${tag}.md`), md);
if (reportPath) {
  fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
  fs.writeFileSync(path.resolve(reportPath), md);
  console.log(`Report written to ${reportPath}.`);
}
console.log(
  `Both defect ${combined.bothDefect.length} (clear-cut ${clearCut(combined).length}), disagree ${combined.disagree.length}, both ok ${combined.bothOk.length}, missing ${combined.missing.length}. Spent $${spent.toFixed(2)} this run; Claude $${spentBy.claude.toFixed(2)} + Mistral $${spentBy.mistral.toFixed(2)} in all.`,
);
