/**
 * Content-authoring CLI for the podcast/audio library (Phase 1a -- see
 * docs/archive/2026-09/2026-09-24-podcast-library-phase1-design.md).
 * Publishes episodes from two sources through one pipeline: an MP3 you
 * recorded (`--file`) or a script spoken by Deepgram (`--script`). They
 * differ only in the `source` column; everything after synthesis --
 * upload, duration measurement, row insert -- is shared.
 *
 * All the real logic (draft validation, storage paths, slug rules, tree
 * cycle detection, script chunking) lives in src/lib/podcast-authoring.ts,
 * src/lib/podcast-tree.ts and src/lib/podcast-tts.ts -- typechecked
 * (tsconfig.json's `include`) and covered by Vitest, unlike this file,
 * which is a thin argv/fs wrapper (scripts/ isn't part of the app bundle
 * or the typecheck include, same as every other script here).
 *
 * Usage (run with bun, which executes TS directly -- no build step):
 *   bun run scripts/podcast-tool.ts folder   --parent <path|root> --slug intro-a1 --title "..." [--course en] [--level A1] [--confirm]
 *   bun run scripts/podcast-tool.ts add      --folder en/a1 --file ./ep1.mp3 --provider human --slug ordering-coffee --title "..." [--confirm]
 *   bun run scripts/podcast-tool.ts add      --folder en/a1 --script ./ep1.txt --course en --slug ordering-coffee --title "..." [--voice aura-2-thalia-en] [--confirm]
 *   bun run scripts/podcast-tool.ts add      --folder en/b1 --script ./ep2.script.txt --dialogue --voices MAYA=aura-2-thalia-en,LEO=aura-2-apollo-en --course en --slug why-texts-get-misread --title "..." [--transcript ./ep2.transcript.txt] [--confirm]
 *   bun run scripts/podcast-tool.ts validate --folder en/a1 --slug ordering-coffee
 *   bun run scripts/podcast-tool.ts publish  --folder en/a1 --slug ordering-coffee [--confirm]
 *   bun run scripts/podcast-tool.ts unpublish (--folder en/a1 --slug ordering-coffee | --list ./old.txt | --unlicensed) [--remove-audio] [--confirm]
 *
 * A `--dialogue` script is two-host: plain `SPEAKER: text` lines (docs: CONTENT-PLAYBOOK.md 3b), one
 * Deepgram request per turn in the voice `--voices` maps that speaker to, joined with a short silent
 * gap between turns (src/lib/podcast-turn-gap.ts). voice_model records the voices joined by `+`.
 * Prefer a `--transcript` with the speaker labels left out: the labels are not spoken, so they
 * would sit in the way of timed highlighting and tap-to-save.
 *
 * Synthesised audio is checked before it is uploaded: each request's length against its text
 * (one retry when it comes back short), then the joined episode's speaking rate, then a
 * listen-back through Deepgram speech-to-text that must hear at least 92% of the script's words.
 * Deepgram has returned cut-short audio with a 200 (CONTENT-PLAYBOOK section 12).
 *
 * Only Deepgram-voiced (`--script`) and human-recorded audio can be published: every episode
 * records its provider, `add --file` requires `--provider`, and `publish` refuses the rest.
 *
 * Every command that writes is part of a human-gated pipeline: without
 * `--confirm` it prints what it WOULD do and exits without touching
 * Supabase, same rule scripts/pack-tool.ts applies to `apply`.
 *
 * Credentials: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY and
 * DEEPGRAM_API_KEY come from the environment. Per CLAUDE.md the service
 * role key is resolved through the aws-secrets-manager pattern
 * (`{{resolve:secretsmanager:...}}` with asm-exec) rather than being read
 * or echoed anywhere. Nothing in this file prints a key.
 */
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  exitCodeForProblems,
  formatProblemSummary,
  isLikelyMp3,
  storagePathFor,
  validateEpisodeDraft,
  type EpisodeDraft,
} from "../src/lib/podcast-authoring";
import { findCycle, isValidSlug, resolveFolderPath } from "../src/lib/podcast-tree";
import { normalizeTranscript } from "../src/lib/podcast-transcript";
import {
  chunkScript,
  countSpokenWords,
  DEFAULT_VOICE_FOR_COURSE,
  deepgramListenUrl,
  deepgramSpeakUrl,
  dialogueSummary,
  dialogueVoiceModel,
  fileProviderProblem,
  longestUnheardRun,
  missingSpeechProblem,
  parseDialogueScript,
  parseDialogueVoices,
  planDialogueRequests,
  spokenWords,
  truncationProblem,
  unheardRunProblem,
  voiceMatchesCourse,
  type DialogueTurn,
} from "../src/lib/podcast-tts";
import { turnGapMp3 } from "../src/lib/podcast-turn-gap";
import {
  isPublishableProvider,
  LICENSED_PROVIDERS,
  VOICE_PROVIDERS,
} from "../src/lib/podcast-provenance";
import {
  coursesLeftEmpty,
  coursesLow,
  episodePath,
  parseUnpublishList,
  planUnpublishTargets,
  planUnpublishUnlicensed,
  removableAudioPaths,
  MIN_PUBLISHED_PER_COURSE,
  publishedCountsAfter,
  type UnpublishEpisode,
  type UnpublishTarget,
} from "../src/lib/podcast-unpublish";
import {
  CliArgError,
  parseCliArgs,
  requireIntFlag,
  requireOneOf,
  requireStringFlag,
  type CliFlags,
} from "../src/lib/podcast-cli-args";
import {
  bucketForEpisode,
  DRAFT_AUDIO_BUCKET,
  moveAudioForPublishState,
  PUBLIC_AUDIO_BUCKET,
} from "../src/lib/podcast-audio-buckets";
import { COURSES } from "../src/data/courses";
import { LEVELS } from "../src/data/levels";

// New audio lands in the PRIVATE drafts bucket; `publish` copies it into the public one (src/lib/podcast-audio-buckets.ts).
const BUCKET = DRAFT_AUDIO_BUCKET;

/**
 * Flags this tool understands. The parser rejects anything else by name
 * rather than ignoring it, and rejects a boolean carrying a value rather
 * than treating it as truthy -- see src/lib/podcast-cli-args.ts for the
 * silent dry-run that motivated all of this.
 */
const FLAG_SPEC = {
  booleans: ["confirm", "remove-audio", "unlicensed", "dialogue"],
  values: [
    "transcript",
    "parent",
    "folder",
    "slug",
    "title",
    "description",
    "course",
    "level",
    "sort",
    "file",
    "script",
    "voice",
    "voices",
    "provider",
    "list",
  ],
} as const;

const COURSE_IDS = COURSES.map((course) => course.id);
const LEVEL_IDS = LEVELS.map((level) => level.id);

function fail(message: string): never {
  console.error(`Error: ${message}`);
  process.exit(1);
}

function supabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    fail(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set. Resolve the service role key " +
        "through the aws-secrets-manager pattern (see CLAUDE.md); do not paste it on the command line.",
    );
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

type FolderRow = {
  id: string;
  parent_id: string | null;
  slug: string;
  title: string;
  description: string | null;
  sort_order: number;
};

async function loadFolders(db: ReturnType<typeof supabase>) {
  const { data, error } = await db
    .from("podcast_folders")
    .select("id, parent_id, slug, title, description, sort_order");
  if (error) fail(`could not read podcast_folders: ${error.message}`);
  return (data ?? []) as FolderRow[];
}

/** Maps DB rows onto the camelCase shape podcast-tree.ts works in. */
function toFolders(rows: FolderRow[]) {
  return rows.map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    sortOrder: row.sort_order,
  }));
}

function splitPath(value: string): string[] {
  return value.split("/").filter(Boolean);
}

/**
 * Joins per-chunk MP3s into one episode.
 *
 * Byte concatenation of MP3 frames is the default and generally plays,
 * but can report an unreliable duration and seek badly. The spec's open
 * question parks a probe against real Deepgram output to settle it; this
 * is the single seam that changes if the probe says otherwise (the
 * fallback is `ffmpeg -f concat` on the authoring machine). Keeping it
 * one function is deliberate.
 */
function joinMp3Chunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  return joined;
}

/**
 * One Deepgram request. Deepgram can answer 200 with audio that stops partway through the text
 * (CONTENT-PLAYBOOK section 12), so the audio's length is checked against the text and a short
 * result is requested once more before the run fails.
 */
async function speak(key: string, voice: string, text: string, where: string): Promise<Uint8Array> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(deepgramSpeakUrl(voice), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Token ${key}` },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) fail(`Deepgram returned ${response.status} on ${where}.`);
    const audio = new Uint8Array(await response.arrayBuffer());
    const seconds = await audioSecondsOf(audio);
    const problem = truncationProblem({
      characters: text.length,
      seconds,
      scope: "request",
      where,
    });
    if (!problem) return audio;
    if (attempt >= 2) fail(`${problem} It happened twice; nothing was uploaded.`);
    console.warn(`  ${problem} Requesting ${where} again...`);
  }
}

/**
 * The joined episode, checked before anything is uploaded: its overall speaking rate, then a
 * listen-back through Deepgram speech-to-text, which catches a dropped paragraph the rate misses.
 */
async function checkSpokenAudio(
  audio: Uint8Array,
  spokenText: string,
  course: NonNullable<EpisodeDraft["course"]>,
): Promise<void> {
  const key = process.env.DEEPGRAM_API_KEY;
  if (!key) fail("DEEPGRAM_API_KEY must be set to check the synthesised audio.");
  const characters = spokenText.trim().length;
  const seconds = await audioSecondsOf(audio);
  const rateProblem = truncationProblem({
    characters,
    seconds,
    scope: "episode",
    where: "the joined episode",
  });
  if (rateProblem) fail(`${rateProblem} Nothing was uploaded; run add again.`);

  console.log("  listening back to check that every part of the script was spoken...");
  const response = await fetch(deepgramListenUrl(course), {
    method: "POST",
    headers: { "Content-Type": "audio/mpeg", Authorization: `Token ${key}` },
    body: audio,
  });
  if (!response.ok) {
    fail(
      `Deepgram speech-to-text returned ${response.status} while listening back; nothing was uploaded.`,
    );
  }
  const body = (await response.json()) as {
    results?: { channels?: { alternatives?: { transcript?: string }[] }[] };
  };
  const heard = body.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
  const scriptWords = countSpokenWords(spokenText);
  const heardWords = countSpokenWords(heard);
  const speechProblem = missingSpeechProblem({ scriptWords, heardWords });
  if (speechProblem) fail(`${speechProblem} Nothing was uploaded; run add again.`);
  const runProblem = unheardRunProblem(
    longestUnheardRun(spokenWords(spokenText), spokenWords(heard)),
  );
  if (runProblem) fail(`${runProblem} Nothing was uploaded; run add again.`);
  console.log(
    `  heard ${heardWords} of ${scriptWords} script words; ${(characters / seconds).toFixed(1)} characters per second.`,
  );
}

async function synthesise(script: string, voice: string): Promise<Uint8Array> {
  const key = process.env.DEEPGRAM_API_KEY;
  if (!key) fail("DEEPGRAM_API_KEY must be set to synthesise a script.");
  const pieces = chunkScript(script);
  if (pieces.length === 0) fail("the script file is empty.");
  console.log(`  synthesising ${pieces.length} chunk(s) with ${voice}...`);

  const audio: Uint8Array[] = [];
  for (const [index, piece] of pieces.entries()) {
    audio.push(await speak(key, voice, piece, `chunk ${index + 1}/${pieces.length}`));
  }
  return joinMp3Chunks(audio);
}

/** One request per turn (chunked if the turn is long), each in its speaker's voice, a silent gap before every turn but the first. */
async function synthesiseDialogue(
  turns: DialogueTurn[],
  voices: Record<string, string>,
): Promise<Uint8Array> {
  const key = process.env.DEEPGRAM_API_KEY;
  if (!key) fail("DEEPGRAM_API_KEY must be set to synthesise a script.");
  const requests = planDialogueRequests(turns, voices);
  console.log(`  synthesising ${requests.length} request(s) for ${turns.length} turn(s)...`);

  const gap = turnGapMp3();
  const audio: Uint8Array[] = [];
  for (const [index, request] of requests.entries()) {
    if (request.turnStart && index > 0) audio.push(gap);
    audio.push(
      await speak(key, request.voice, request.text, `request ${index + 1}/${requests.length}`),
    );
  }
  return joinMp3Chunks(audio);
}

/** The audio's length in seconds, or 0 when it cannot be read. */
async function audioSecondsOf(audio: Uint8Array): Promise<number> {
  // Imported here rather than at module scope on purpose. A top-level import
  // makes EVERY command die with "Cannot find package 'music-metadata'" when
  // node_modules is stale -- including folder, validate and publish, none of
  // which read audio. That happened during the first real publish, and it
  // misdirects badly: the failure names an audio library while you are
  // creating a folder. It fails at import so there is no partial state, but
  // the message sends you the wrong way.
  let parseBuffer: typeof import("music-metadata").parseBuffer;
  try {
    ({ parseBuffer } = await import("music-metadata"));
  } catch {
    fail(
      "music-metadata is required to read an episode's duration. Run `bun install` and " +
        "try again -- only `add` needs it.",
    );
  }

  const metadata = await parseBuffer(audio, { mimeType: "audio/mpeg" });
  return metadata.format.duration ?? 0;
}

async function durationSecondsOf(audio: Uint8Array): Promise<number> {
  const duration = await audioSecondsOf(audio);
  // duration_seconds drives the player's scrubber, so a missing or zero
  // value is a hard failure rather than something to paper over with 0.
  if (!duration || duration <= 0) {
    fail("could not read a duration from the audio -- refusing to insert a row without one.");
  }
  return Math.round(duration);
}

async function cmdFolder(flags: CliFlags) {
  const slug = requireStringFlag(flags, "slug", "e.g. --slug a1");
  const title = requireStringFlag(flags, "title", 'e.g. --title "A1 Beginner"');
  const parent = (flags.parent as string | undefined) ?? "root";
  if (!isValidSlug(slug)) fail(`invalid slug "${slug}": use lowercase kebab-case.`);

  // Validate every flag BEFORE touching credentials or the network. A typo'd
  // --sort or --course should fail on the typo, not on a missing key, and
  // certainly not after a partial write.
  const course = requireOneOf(flags, "course", COURSE_IDS);
  const levelId = requireOneOf(flags, "level", LEVEL_IDS);
  const sortOrder = requireIntFlag(flags, "sort", 0);

  const db = supabase();
  const rows = await loadFolders(db);
  const folders = toFolders(rows);

  let parentId: string | null = null;
  if (parent !== "root") {
    const resolved = resolveFolderPath(folders, splitPath(parent));
    if (!resolved) fail(`parent folder path "${parent}" does not exist.`);
    parentId = resolved.id;
  }

  if (folders.some((folder) => folder.parentId === parentId && folder.slug === slug)) {
    fail(`a folder "${slug}" already exists under ${parent}.`);
  }

  // Validate the tree the write WOULD produce, before writing it: a
  // folder that becomes its own ancestor makes rendering infinite-loop,
  // and no CHECK constraint can catch that.
  const cycle = findCycle([
    ...folders,
    { id: "pending", parentId, slug, title, description: null, sortOrder: 0 },
  ]);
  if (cycle) fail(`that parent would create a cycle: ${cycle.join(" -> ")}`);

  if (flags.confirm !== true) {
    console.log(`Dry run. Would create folder "${slug}" (${title}) under ${parent}.`);
    console.log("Re-run with --confirm to write it.");
    return;
  }

  const { error } = await db.from("podcast_folders").insert({
    parent_id: parentId,
    slug,
    title,
    description: (flags.description as string | undefined) ?? null,
    course,
    level_id: levelId,
    sort_order: sortOrder,
  });
  if (error) fail(`insert failed: ${error.message}`);
  console.log(`Created folder ${parent === "root" ? "" : `${parent}/`}${slug}.`);
}

async function cmdAdd(flags: CliFlags) {
  const folderPath = requireStringFlag(flags, "folder", "e.g. --folder en/a1");
  const slug = requireStringFlag(flags, "slug", "e.g. --slug ordering-coffee");
  const title = requireStringFlag(flags, "title", 'e.g. --title "Ordering Coffee"');
  const file = (flags.file as string | undefined) ?? null;
  const script = (flags.script as string | undefined) ?? null;
  if (!file && !script) fail("pass either --file <mp3> or --script <txt>.");
  if (file && script) fail("pass --file or --script, not both.");

  // Read and validate the transcript up front, before credentials, the
  // upload or any synthesis: a typo'd path or an empty file should cost
  // nothing, not surface after a multi-megabyte upload has already landed.
  let transcriptText: string | null = null;
  const transcriptPath = flags.transcript as string | undefined;
  if (transcriptPath) {
    if (!existsSync(transcriptPath)) fail(`transcript file not found: ${transcriptPath}`);
    transcriptText = normalizeTranscript(readFileSync(transcriptPath, "utf-8"));
    if (transcriptText === null) fail(`${transcriptPath} has no text in it.`);
  }

  // A dialogue script is parsed and every voice checked here, still before credentials or the
  // network: a misspelt speaker label should cost nothing, not a paid half-synthesis.
  let dialogue: { turns: DialogueTurn[]; voices: Record<string, string> } | null = null;
  if (flags.dialogue === true) {
    if (!script) fail("--dialogue needs --script: it describes how a script is voiced.");
    if (flags.voice !== undefined) {
      fail("--voice is for a single-voice script; a --dialogue script takes --voices.");
    }
    const voicesFlag = flags.voices as string | undefined;
    if (!voicesFlag) {
      fail(
        "--voices is required with --dialogue, e.g. --voices MAYA=aura-2-thalia-en,LEO=aura-2-apollo-en.",
      );
    }
    const dialogueCourse = requireOneOf(flags, "course", COURSE_IDS) as EpisodeDraft["course"];
    if (!dialogueCourse) {
      fail("--course is required with --dialogue, so the voices can be checked against it.");
    }
    if (!existsSync(script)) fail(`script not found: ${script}`);
    try {
      const voices = parseDialogueVoices(voicesFlag, dialogueCourse);
      dialogue = {
        voices,
        turns: parseDialogueScript(readFileSync(script, "utf-8"), Object.keys(voices)),
      };
    } catch (e) {
      fail(`${script}: ${e instanceof Error ? e.message : String(e)}`);
    }
  } else if (flags.voices !== undefined) {
    fail("--voices only applies to a --dialogue script.");
  }

  const db = supabase();
  const folders = toFolders(await loadFolders(db));
  const folder = resolveFolderPath(folders, splitPath(folderPath));
  if (!folder) fail(`folder path "${folderPath}" does not exist. Create it with \`folder\` first.`);

  const { data: siblings, error: siblingError } = await db
    .from("podcast_episodes")
    .select("slug")
    .eq("folder_id", folder.id);
  if (siblingError) fail(`could not read existing episodes: ${siblingError.message}`);

  const draft: EpisodeDraft = {
    folderSlugPath: splitPath(folderPath),
    slug,
    title,
    description: (flags.description as string | undefined) ?? null,
    source: script ? "tts" : "upload",
    course: requireOneOf(flags, "course", COURSE_IDS) as EpisodeDraft["course"],
    levelId: requireOneOf(flags, "level", LEVEL_IDS),
  };

  const problems = validateEpisodeDraft(
    draft,
    (siblings ?? []).map((row: { slug: string }) => row.slug),
  );
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  [ERROR] ${problem}`);
    process.exit(1);
  }

  // Provenance and voice checks, all before any network call that costs money.
  const course = draft.course;
  let provider: string;
  let voiceModel: string | null;
  let voice = "";
  if (script) {
    if (!course)
      fail("--course is required with --script, so the voice can be checked against it.");
    if (dialogue) {
      // Already checked against the course above; recorded as the voices in order of appearance.
      voiceModel = dialogueVoiceModel(dialogue.turns, dialogue.voices);
    } else {
      voice = (flags.voice as string | undefined) ?? DEFAULT_VOICE_FOR_COURSE[course];
      if (!voiceMatchesCourse(voice, course)) {
        fail(
          `voice "${voice}" does not speak course "${course}". Use ${DEFAULT_VOICE_FOR_COURSE[course]}.`,
        );
      }
      voiceModel = voice;
    }
    provider = "deepgram";
  } else {
    const named = requireOneOf(flags, "provider", VOICE_PROVIDERS);
    if (!named) {
      fail(
        `--provider is required with --file: say who made the audio (${VOICE_PROVIDERS.join(", ")}). ` +
          "Only deepgram and human audio can be published.",
      );
    }
    const problem = fileProviderProblem({
      provider: named,
      voice: flags.voice as string | undefined,
      course: draft.course,
    });
    if (problem) fail(problem);
    provider = named;
    voiceModel = (flags.voice as string | undefined) ?? null;
  }

  if (script && flags.confirm !== true) {
    if (!existsSync(script)) fail(`script not found: ${script}`);
    const text = readFileSync(script, "utf-8");
    if (dialogue) {
      const requests = planDialogueRequests(dialogue.turns, dialogue.voices);
      const characters = dialogue.turns.reduce((sum, turn) => sum + turn.text.length, 0);
      console.log(
        `Dry run. Would synthesise ${dialogue.turns.length} turn(s) in ${requests.length} request(s), ` +
          `${characters} characters (Deepgram, mip_opt_out=true), with a short silence between turns:`,
      );
      for (const entry of dialogueSummary(dialogue.turns)) {
        console.log(
          `  ${entry.speaker}: ${entry.turns} turn(s), ${entry.characters} characters, voice ${dialogue.voices[entry.speaker]}`,
        );
      }
      console.log(`  voice_model would be recorded as ${voiceModel}.`);
    } else {
      console.log(
        `Dry run. Would synthesise ${chunkScript(text).length} chunk(s), ${text.trim().length} characters, ` +
          `with ${voice} (Deepgram, mip_opt_out=true),`,
      );
    }
    console.log(
      `  upload to ${BUCKET}/${storagePathFor(draft)} and insert "${slug}" (course=${course}, unpublished).`,
    );
    console.log(
      "Re-run with --confirm to write it. Synthesis is billed, so it runs only with --confirm.",
    );
    return;
  }

  let audio: Uint8Array;
  if (file) {
    if (!existsSync(file)) fail(`file not found: ${file}`);
    audio = new Uint8Array(readFileSync(file));
    // §0.8f: episode 2 was an M4A, stored under an .mp3 name and served as
    // audio/mpeg -- it would have worked until it silently didn't.
    // Rejecting is the same posture --transcript takes for SSML markup:
    // fail with a named error, don't guess or mislabel.
    if (!isLikelyMp3(audio)) {
      fail(`${file} doesn't look like an MP3. Transcode it first (this tool only accepts MP3).`);
    }
  } else {
    if (!existsSync(script!)) fail(`script not found: ${script}`);
    const text = readFileSync(script!, "utf-8");
    audio = dialogue
      ? await synthesiseDialogue(dialogue.turns, dialogue.voices)
      : await synthesise(text, voice);
    const spoken = dialogue ? dialogue.turns.map((turn) => turn.text).join(" ") : text;
    await checkSpokenAudio(audio, spoken, course!);
  }

  const duration = await durationSecondsOf(audio);
  const objectPath = storagePathFor(draft);

  if (flags.confirm !== true) {
    console.log(`Dry run. Would upload ${audio.length} bytes to ${BUCKET}/${objectPath}`);
    console.log(
      `  and insert episode "${slug}" (${duration}s, source=${draft.source}, unpublished).`,
    );
    console.log("Re-run with --confirm to write it.");
    return;
  }

  const upload = await db.storage
    .from(BUCKET)
    .upload(objectPath, audio, { contentType: "audio/mpeg", upsert: false });
  if (upload.error) fail(`upload failed: ${upload.error.message}`);

  // Ordering matters: the object is uploaded and verified before the row
  // exists, so a failure here leaves an orphan rather than a row pointing
  // at nothing. Name the orphan explicitly -- a silent partial state is
  // the one outcome worth ruling out.
  const { error } = await db.from("podcast_episodes").insert({
    folder_id: folder.id,
    slug,
    title,
    description: draft.description,
    audio_path: objectPath,
    duration_seconds: duration,
    course: draft.course,
    level_id: draft.levelId,
    source: draft.source,
    voice_provider: provider,
    voice_model: voiceModel,
    published: false,
  });
  if (error) {
    console.error(`Error: upload succeeded but the database insert failed: ${error.message}`);
    console.error(`Orphaned object: ${BUCKET}/${objectPath}`);
    console.error("Retry the insert or delete that object before re-running.");
    process.exit(1);
  }

  console.log(`Added "${title}" (${duration}s) at ${objectPath}. It is NOT published yet.`);

  // The transcript is attached after the episode row exists, because it is
  // keyed by episode id. A failure here leaves a perfectly good episode with
  // no transcript rather than rolling back the upload -- so it reports what
  // to re-run instead of pretending the whole command failed.
  const transcriptFile = flags.transcript as string | undefined;
  if (transcriptFile) {
    const { data: inserted, error: lookupError } = await db
      .from("podcast_episodes")
      .select("id")
      .eq("folder_id", folder.id)
      .eq("slug", slug)
      .maybeSingle();
    const episodeID = (inserted as { id: string } | null)?.id;
    if (lookupError || !episodeID) {
      console.error("Episode saved, but its id could not be read back to attach the transcript.");
      console.error(
        `Attach it with: transcript --folder ${folderPath} --slug ${slug} --transcript ${transcriptFile} --confirm`,
      );
    } else {
      const { error: transcriptError } = await db
        .from("podcast_transcripts")
        .upsert(
          { episode_id: episodeID, text: transcriptText, updated_at: new Date().toISOString() },
          { onConflict: "episode_id" },
        );
      if (transcriptError) {
        console.error(`Episode saved, but the transcript did not: ${transcriptError.message}`);
        console.error(
          `Attach it with: transcript --folder ${folderPath} --slug ${slug} --transcript ${transcriptFile} --confirm`,
        );
      } else {
        console.log("  transcript attached.");
      }
    }
  } else {
    // Said plainly rather than left silent: an episode without a transcript
    // is inaccessible to deaf and hard-of-hearing learners, which is a
    // property of the content, not a preference.
    console.log("  no transcript -- this episode is not accessible to deaf learners yet.");
  }

  console.log(`Publish it with: publish --folder ${folderPath} --slug ${slug} --confirm`);
}

async function cmdValidate(flags: CliFlags) {
  const folderPath = requireStringFlag(flags, "folder", "e.g. --folder en/a1");
  const slug = requireStringFlag(flags, "slug", "e.g. --slug ordering-coffee");

  const db = supabase();
  const folders = toFolders(await loadFolders(db));

  // Collected, not just printed. This command used to report every finding
  // to stderr and then exit 0, so a script, a CI step or an `&&` chain read
  // a clean run while the output said otherwise -- the same failure the
  // repo's curriculum-consistency.test.ts had from the other direction.
  const problems: string[] = [];

  const cycle = findCycle(folders);
  if (cycle) problems.push(`folder tree contains a cycle: ${cycle.join(" -> ")}`);

  const folder = resolveFolderPath(folders, splitPath(folderPath));
  if (!folder) fail(`folder path "${folderPath}" does not exist.`);

  const { data, error } = await db
    .from("podcast_episodes")
    .select(
      "slug, title, duration_seconds, audio_path, published, source, voice_provider, voice_model",
    )
    .eq("folder_id", folder.id)
    .eq("slug", slug)
    .maybeSingle();
  if (error) fail(`could not read the episode: ${error.message}`);
  if (!data) fail(`no episode "${slug}" in ${folderPath}.`);

  const episode = data as {
    slug: string;
    title: string;
    duration_seconds: number;
    audio_path: string;
    published: boolean;
    source: string;
    voice_provider: string;
    voice_model: string | null;
  };
  console.log(`${episode.title} (${episode.slug})`);
  console.log(`  source:    ${episode.source}`);
  console.log(
    `  voice:     ${episode.voice_provider}${episode.voice_model ? ` (${episode.voice_model})` : ""}`,
  );
  console.log(`  duration:  ${episode.duration_seconds}s`);
  const audioBucket = bucketForEpisode(episode.published);
  console.log(`  audio:     ${audioBucket}/${episode.audio_path}`);
  console.log(`  published: ${episode.published ? "yes" : "no"}`);

  // list() on the object's prefix, not download() -- the latter pulls the
  // whole multi-megabyte MP3 across the network just to throw it away.
  const lastSlash = episode.audio_path.lastIndexOf("/");
  const prefix = lastSlash === -1 ? "" : episode.audio_path.slice(0, lastSlash);
  const name = episode.audio_path.slice(lastSlash + 1);
  const { data: objects, error: listError } = await db.storage
    .from(audioBucket)
    .list(prefix, { search: name });
  if (listError) {
    problems.push(`could not check the audio object: ${listError.message}`);
  } else if (!objects?.some((object) => object.name === name)) {
    problems.push(`audio object is missing: ${episode.audio_path}`);
  } else {
    console.log("  audio object exists.");
  }

  // An unpublished episode is not a problem -- `published` is a staging flag
  // -- but it IS the most common reason someone cannot see an episode they
  // just added, so say it plainly rather than leaving it in the detail above.
  if (!episode.published) {
    console.log("  note: not published yet, so learners cannot see it.");
  }

  for (const problem of problems) console.error(`  [ERROR] ${problem}`);
  const summary = formatProblemSummary(problems);
  if (summary) console.error(summary);
  // The point of the change: findings reach the exit code.
  process.exit(exitCodeForProblems(problems));
}

async function cmdPublish(flags: CliFlags) {
  const folderPath = requireStringFlag(flags, "folder", "e.g. --folder en/a1");
  const slug = requireStringFlag(flags, "slug", "e.g. --slug ordering-coffee");

  const db = supabase();
  const folders = toFolders(await loadFolders(db));
  const folder = resolveFolderPath(folders, splitPath(folderPath));
  if (!folder) fail(`folder path "${folderPath}" does not exist.`);

  const { data: candidate, error: readError } = await db
    .from("podcast_episodes")
    .select("id, voice_provider, audio_path")
    .eq("folder_id", folder.id)
    .eq("slug", slug)
    .maybeSingle();
  if (readError) fail(`could not read the episode: ${readError.message}`);
  if (!candidate) fail(`no episode "${slug}" in ${folderPath}.`);
  const provider = (candidate as { voice_provider: string }).voice_provider;
  const audioPath = (candidate as { audio_path: string }).audio_path;
  if (!isPublishableProvider(provider)) {
    fail(
      `refusing to publish ${folderPath}/${slug}: its audio provider is "${provider}". ` +
        `Only ${LICENSED_PROVIDERS.join(", ")} audio may be published. ` +
        "Re-voice it with `add --script` under a new slug.",
    );
  }

  if (flags.confirm !== true) {
    console.log(`Dry run. Would publish "${slug}" in ${folderPath}.`);
    console.log("Re-run with --confirm to write it.");
    return;
  }

  // Another episode row may share this audio file: keep the private copy while one of them is unpublished.
  const { data: others, error: othersError } = await db
    .from("podcast_episodes")
    .select("published")
    .eq("audio_path", audioPath)
    .neq("id", (candidate as { id: string }).id);
  if (othersError) fail(`could not read the other episodes: ${othersError.message}`);
  const sharers = Array.isArray(others) ? (others as { published: boolean }[]) : [];

  // The audio goes into the public bucket first, then the row flips; a failed flip removes the public copy again.
  try {
    await moveAudioForPublishState({
      storage: db.storage,
      path: audioPath,
      publish: true,
      sharedWith: {
        published: sharers.some((row) => row.published),
        unpublished: sharers.some((row) => !row.published),
      },
      flip: async () => {
        const { data, error } = await db
          .from("podcast_episodes")
          .update({ published: true, published_at: new Date().toISOString() })
          .eq("folder_id", folder.id)
          .eq("slug", slug)
          .select("slug");
        if (error) throw new Error(`publish failed: ${error.message}`);
        if (!data || data.length === 0) throw new Error(`no episode "${slug}" in ${folderPath}.`);
      },
    });
  } catch (e) {
    fail(e instanceof Error ? e.message : String(e));
  }
  console.log(`Published ${folderPath}/${slug}.`);
}

/**
 * Attaches or replaces an episode's transcript.
 *
 * A separate command as well as an `add --transcript` flag, because episodes
 * published before Phase 2a already exist and need one -- including episode
 * 1, whose transcript is word-perfect because the audio was generated from
 * it.
 *
 * Deliberately independent of `source`. Episode 1 is source='upload' (the MP3
 * came from ElevenLabs, outside this tool), so keying transcripts off source
 * would have excluded the one episode that already had a perfect one.
 */
async function cmdTranscript(flags: CliFlags) {
  const folderPath = requireStringFlag(flags, "folder", "e.g. --folder en/a1");
  const slug = requireStringFlag(flags, "slug", "e.g. --slug ordering-coffee");
  const file = requireStringFlag(flags, "transcript", "e.g. --transcript ./ep01.txt");

  if (!existsSync(file)) fail(`transcript file not found: ${file}`);
  const text = normalizeTranscript(readFileSync(file, "utf-8"));
  if (text === null) fail(`${file} has no text in it.`);

  const db = supabase();
  const folders = toFolders(await loadFolders(db));
  const folder = resolveFolderPath(folders, splitPath(folderPath));
  if (!folder) fail(`folder path "${folderPath}" does not exist.`);

  const { data: episode, error: episodeError } = await db
    .from("podcast_episodes")
    .select("id")
    .eq("folder_id", folder.id)
    .eq("slug", slug)
    .maybeSingle();
  if (episodeError) fail(`could not read the episode: ${episodeError.message}`);
  if (!episode) fail(`no episode "${slug}" in ${folderPath}.`);
  const episodeID = (episode as { id: string }).id;

  const words = text.split(/\s+/).length;
  if (flags.confirm !== true) {
    console.log(`Dry run. Would attach a ${words}-word transcript to ${folderPath}/${slug}.`);
    console.log("Re-run with --confirm to write it.");
    return;
  }

  const { error } = await db
    .from("podcast_transcripts")
    .upsert(
      { episode_id: episodeID, text, updated_at: new Date().toISOString() },
      { onConflict: "episode_id" },
    );
  if (error) fail(`could not save the transcript: ${error.message}`);
  console.log(`Attached a ${words}-word transcript to ${folderPath}/${slug}.`);
}

/**
 * Hides episodes from learners. Dry run unless --confirm. Exactly one selector:
 * --folder + --slug, --list <file> (one folder/path/slug per line, # comments), or
 * --unlicensed (every episode whose voice_provider is not deepgram or human).
 *
 * All-or-nothing on input problems: any bad line and nothing is written. Prints what
 * stays published per course and warns for a course left empty (Listen then shows its
 * empty state). --remove-audio also deletes the MP3s of every listed episode, published
 * or already unpublished. Unpublishing moves the audio to the private drafts bucket, so it is not
 * downloadable by URL; --remove-audio deletes it for good. Deletion cannot be undone from this tool.
 */
async function cmdUnpublish(flags: CliFlags) {
  const listFile = flags.list as string | undefined;
  const unlicensed = flags.unlicensed === true;
  const byPath = flags.folder !== undefined || flags.slug !== undefined;
  const selectors = [listFile !== undefined, unlicensed, byPath].filter(Boolean).length;
  if (selectors !== 1) {
    fail("pass exactly one of: --folder <path> --slug <slug>, --list <file>, or --unlicensed.");
  }

  let targets: UnpublishTarget[] | null = null;
  if (listFile !== undefined) {
    if (!existsSync(listFile)) fail(`list file not found: ${listFile}`);
    const parsed = parseUnpublishList(readFileSync(listFile, "utf-8"));
    if (parsed.problems.length > 0) {
      for (const problem of parsed.problems) console.error(`  [ERROR] ${problem}`);
      fail("the list has problems. Nothing was changed.");
    }
    targets = parsed.targets;
  } else if (byPath) {
    const folderPath = requireStringFlag(flags, "folder", "e.g. --folder en/c1");
    const slug = requireStringFlag(flags, "slug", "e.g. --slug why-we-procrastinate");
    targets = [{ segments: splitPath(folderPath), slug, line: 0 }];
  }

  const db = supabase();
  const folders = toFolders(await loadFolders(db));
  const { data, error } = await db
    .from("podcast_episodes")
    .select("id, folder_id, slug, title, published, audio_path, course, voice_provider");
  if (error) fail(`could not read podcast_episodes: ${error.message}`);
  const episodes: UnpublishEpisode[] = (data ?? []).map((row) => {
    const r = row as {
      id: string;
      folder_id: string;
      slug: string;
      title: string;
      published: boolean;
      audio_path: string;
      course: "en" | "fr" | "es" | null;
      voice_provider: string;
    };
    return {
      id: r.id,
      folderId: r.folder_id,
      slug: r.slug,
      title: r.title,
      published: r.published,
      audioPath: r.audio_path,
      course: r.course,
      voiceProvider: r.voice_provider,
    };
  });

  const plan = targets
    ? planUnpublishTargets(targets, folders, episodes)
    : planUnpublishUnlicensed(episodes);
  if (plan.problems.length > 0) {
    for (const problem of plan.problems) console.error(`  [ERROR] ${problem}`);
    fail("Nothing was changed.");
  }

  console.log(`Will unpublish ${plan.toUnpublish.length} episode(s):`);
  for (const episode of plan.toUnpublish) {
    console.log(`  ${episodePath(folders, episode)}  (${episode.voiceProvider})`);
  }
  if (plan.alreadyUnpublished.length > 0) {
    console.log(`Already unpublished (${plan.alreadyUnpublished.length}):`);
    for (const episode of plan.alreadyUnpublished)
      console.log(`  ${episodePath(folders, episode)}`);
  }
  const counts = publishedCountsAfter(
    episodes,
    new Set(plan.toUnpublish.map((episode) => episode.id)),
  );
  console.log(`Published afterwards: en ${counts.en}, fr ${counts.fr}, es ${counts.es}.`);
  for (const course of coursesLeftEmpty(counts)) {
    console.log(
      `WARNING: nothing would stay published for "${course}". Listen shows its empty state.`,
    );
  }
  for (const { course, count } of coursesLow(counts)) {
    console.log(
      `WARNING: only ${count} would stay published for "${course}" (fewer than ${MIN_PUBLISHED_PER_COURSE}). Listen will look nearly empty.`,
    );
  }

  const removeAudio = flags["remove-audio"] === true;
  // Never delete an object that an episode staying published still points at.
  const removable = removableAudioPaths(plan, episodes);
  if (removeAudio) {
    for (const path of removable.keptBecauseShared) {
      console.log(`Keeping ${path}: an episode that stays published still uses it.`);
    }
  }
  if (flags.confirm !== true) {
    console.log(
      removeAudio
        ? `Dry run. Would also DELETE ${removable.paths.length} audio object(s) from ${DRAFT_AUDIO_BUCKET} and ${PUBLIC_AUDIO_BUCKET}.`
        : "Dry run.",
    );
    console.log("Re-run with --confirm to write it.");
    return;
  }

  if (plan.toUnpublish.length > 0) {
    // One episode at a time: each one's audio goes back to the private bucket, then its row flips, then the public
    // copy is removed. An audio path a still-published episode shares is left public.
    let unpublished = 0;
    for (const episode of plan.toUnpublish) {
      const shared = removable.keptBecauseShared.includes(episode.audioPath);
      const flip = async () => {
        const { data: updated, error: updateError } = await db
          .from("podcast_episodes")
          .update({ published: false })
          .eq("id", episode.id)
          .eq("published", true)
          .select("id");
        if (updateError) throw new Error(`unpublish failed: ${updateError.message}`);
        unpublished += updated?.length ?? 0;
      };
      try {
        if (shared) {
          console.log(`Keeping ${episode.audioPath} public: a published episode shares it.`);
          await flip();
        } else {
          await moveAudioForPublishState({
            storage: db.storage,
            path: episode.audioPath,
            publish: false,
            flip,
          });
        }
      } catch (e) {
        fail(
          `${e instanceof Error ? e.message : String(e)} Stopped at ${episode.slug}; ${unpublished} unpublished so far. Re-run to continue.`,
        );
      }
    }
    console.log(`Unpublished ${unpublished} of ${plan.toUnpublish.length}.`);
  }

  if (removeAudio && removable.paths.length > 0) {
    // Both buckets: an unpublished episode's audio is in the drafts bucket, a legacy one may still be public.
    await db.storage.from(PUBLIC_AUDIO_BUCKET).remove(removable.paths);
    const { data: removed, error: removeError } = await db.storage
      .from(DRAFT_AUDIO_BUCKET)
      .remove(removable.paths);
    if (removeError) {
      fail(
        `the episodes are unpublished, but deleting their audio failed: ${removeError.message}. ` +
          "Re-run with --remove-audio.",
      );
    }
    console.log(
      `Deleted ${removed?.length ?? 0} audio object(s) from ${DRAFT_AUDIO_BUCKET} (and any public copy).`,
    );
  }
}

const USAGE = `usage:
  podcast-tool.ts folder     --parent <path|root> --slug <slug> --title <title> [--course en] [--level A1] [--confirm]
  podcast-tool.ts add        --folder <path> --slug <slug> --title <title> --course <en|fr|es> (--file <mp3> --provider <provider> | --script <txt> [--dialogue --voices <LABEL=voice,LABEL=voice>]) [--transcript <txt>] [--voice <model>] [--confirm]
  podcast-tool.ts transcript --folder <path> --slug <slug> --transcript <txt> [--confirm]
  podcast-tool.ts validate   --folder <path> --slug <slug>
  podcast-tool.ts publish    --folder <path> --slug <slug> [--confirm]
  podcast-tool.ts unpublish  (--folder <path> --slug <slug> | --list <file> | --unlicensed) [--remove-audio] [--confirm]`;

async function main() {
  const { command, flags } = parseCliArgs(process.argv.slice(2), FLAG_SPEC);
  switch (command) {
    case "folder":
      await cmdFolder(flags);
      break;
    case "add":
      await cmdAdd(flags);
      break;
    case "transcript":
      await cmdTranscript(flags);
      break;
    case "validate":
      await cmdValidate(flags);
      break;
    case "publish":
      await cmdPublish(flags);
      break;
    case "unpublish":
      await cmdUnpublish(flags);
      break;
    default:
      console.log(USAGE);
      process.exit(command ? 1 : 0);
  }
}

main().catch((error: unknown) => {
  // A CliArgError is the operator's typo, not a crash: print the message
  // it carries, which already names the flag and what to type instead.
  if (error instanceof CliArgError) fail(error.message);
  fail(error instanceof Error ? error.message : String(error));
});
