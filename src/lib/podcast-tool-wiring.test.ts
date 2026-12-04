import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// scripts/ is outside the typecheck include and has no tests of its own, so the wiring
// that the lib modules depend on is pinned here as text.
const tool = readFileSync(
  path.resolve(import.meta.dirname, "../../scripts/podcast-tool.ts"),
  "utf8",
);

describe("podcast-tool.ts wiring", () => {
  it("builds every Deepgram URL through deepgramSpeakUrl, so mip_opt_out cannot be dropped", () => {
    expect(tool).toContain("deepgramSpeakUrl(voice)");
    expect(tool).not.toMatch(/api\.deepgram\.com/);
  });

  it("checks the voice against the course before synthesising", () => {
    expect(tool).toMatch(/voiceMatchesCourse\(voice, course\)/);
  });

  it("records provenance on every episode insert", () => {
    expect(tool).toMatch(/voice_provider: provider,/);
    expect(tool).toMatch(/voice_model: voiceModel,/);
  });

  it("refuses to publish unlicensed audio", () => {
    expect(tool).toMatch(/isPublishableProvider\(/);
  });

  it("does not pay for synthesis on a dry run", () => {
    // The dry-run message must be followed by a return BEFORE the synthesise call; deleting
    // the `return;` would still print the message and then bill the synthesis.
    expect(tool).toMatch(
      /Synthesis is billed, so it runs only with --confirm\.[\s\S]{0,40}?return;[\s\S]*?await synthesise\(/,
    );
    const dryRun = tool.indexOf("Synthesis is billed, so it runs only with --confirm.");
    const synth = tool.indexOf("await synthesise(");
    expect(dryRun).toBeGreaterThan(-1);
    expect(synth).toBeGreaterThan(dryRun);
  });

  it("checks add --file --provider deepgram against the course before anything is written", () => {
    expect(tool).toMatch(
      /fileProviderProblem\(\{[^}]*provider[^}]*\}\);\s*if \(problem\) fail\(problem\);/,
    );
    const check = tool.indexOf("fileProviderProblem(");
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(tool.indexOf("await db.storage"));
  });

  it("warns for a course left with fewer than three published, as well as an empty one", () => {
    expect(tool).toMatch(/for \(const \{ course, count \} of coursesLow\(counts\)\)/);
    expect(tool).toMatch(/WARNING: only \$\{count\} would stay published for/);
  });

  it("--remove-audio deletes only the paths removableAudioPaths allows", () => {
    expect(tool).toMatch(/removableAudioPaths\(plan, episodes\)/);
    expect(tool).toMatch(/\.remove\(removable\.paths\)/);
    expect(tool).not.toMatch(/\.remove\(audioPaths\)/);
  });

  it("routes the unpublish command and lists it in the usage text", () => {
    expect(tool).toMatch(/case "unpublish":\s*await cmdUnpublish\(flags\);/);
    expect(tool).toMatch(/podcast-tool\.ts unpublish/);
  });

  it("publish is the only command that sets published to true", () => {
    expect(tool.match(/published: true/g)?.length).toBe(1);
    expect(tool.indexOf("published: true")).toBeGreaterThan(
      tool.indexOf("async function cmdPublish"),
    );
  });

  it("validates a --dialogue script and its voices before any credential or network use", () => {
    const add = tool.slice(tool.indexOf("async function cmdAdd"));
    const parse = add.indexOf("parseDialogueScript(");
    expect(parse).toBeGreaterThan(-1);
    expect(parse).toBeLessThan(add.indexOf("const db = supabase();"));
    expect(add).toMatch(/parseDialogueVoices\(voicesFlag, dialogueCourse\)/);
  });

  it("synthesises a dialogue per turn through the same Deepgram URL builder, after the dry run", () => {
    expect(tool).toMatch(/planDialogueRequests\(turns, voices\)/);
    expect(tool).toMatch(/speak\(key, request\.voice, request\.text/);
    expect(tool.indexOf("await synthesiseDialogue(")).toBeGreaterThan(
      tool.indexOf("Synthesis is billed, so it runs only with --confirm."),
    );
  });

  it("records every dialogue voice in voice_model, and lists the flags in the usage text", () => {
    expect(tool).toMatch(/voiceModel = dialogueVoiceModel\(dialogue\.turns, dialogue\.voices\)/);
    expect(tool).toMatch(/\[--dialogue --voices <LABEL=voice,LABEL=voice>\]/);
  });

  it("checks every Deepgram request for audio cut short, and asks once more before failing", () => {
    const speak = tool.slice(
      tool.indexOf("async function speak("),
      tool.indexOf("async function checkSpokenAudio("),
    );
    expect(speak).toMatch(
      /truncationProblem\(\{\s*characters: text\.length,\s*seconds,\s*scope: "request",\s*where,?\s*\}\)/,
    );
    expect(speak).toMatch(/if \(!problem\) return audio;/);
    expect(speak).toMatch(/if \(attempt >= 2\) fail\(/);
  });

  it("listens back to a synthesised episode before uploading it, and fails rather than warns", () => {
    const check = tool.slice(
      tool.indexOf("async function checkSpokenAudio("),
      tool.indexOf("async function synthesise("),
    );
    expect(check).toMatch(/scope: "episode"/);
    expect(check).toMatch(/fetch\(deepgramListenUrl\(course\)/);
    expect(check).toMatch(/if \(speechProblem\) fail\(/);
    expect(check).toMatch(/if \(rateProblem\) fail\(/);
    expect(check).toMatch(
      /unheardRunProblem\(\s*longestUnheardRun\(spokenWords\(spokenText\), spokenWords\(heard\)\),?\s*\)/,
    );
    expect(check).toMatch(/if \(runProblem\) fail\(/);
    // A failed speech-to-text call must stop the run, not count as "heard nothing" or pass silently.
    expect(check).toMatch(/if \(!response\.ok\) \{\s*fail\(/);
    const add = tool.slice(tool.indexOf("async function cmdAdd("));
    const synthesis = add.indexOf("await synthesise(text, voice)");
    const check2 = add.indexOf("await checkSpokenAudio(audio, spoken, course!)");
    expect(synthesis).toBeGreaterThan(0);
    expect(check2).toBeGreaterThan(synthesis);
    expect(add.indexOf(".upload(")).toBeGreaterThan(check2);
  });
});
