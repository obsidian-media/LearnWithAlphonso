/**
 * Splits a long episode script into Deepgram-sized pieces.
 *
 * src/routes/api/tts.ts caps each request at 2000 characters; a 6-8
 * minute episode is roughly 7000, so a podcast script must be chunked
 * and the resulting audio joined. Splitting on sentence boundaries keeps
 * prosody intact -- a mid-word split is audible.
 */
const DEEPGRAM_CHARACTER_LIMIT = 2000;

/**
 * Last resort for a "sentence" with no `.!?` boundary inside the limit.
 * Prefers the nearest earlier whitespace so a chunk never ends mid-word --
 * a fixed-offset cut is audible -- falling back to a hard character cut only
 * when no whitespace exists in range at all (e.g. one very long token).
 */
function hardSplit(sentence: string, limit: number): string[] {
  const pieces: string[] = [];
  let rest = sentence;
  while (rest.length > limit) {
    const spaceAt = rest.lastIndexOf(" ", limit);
    const cut = spaceAt > 0 ? spaceAt : limit;
    pieces.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) pieces.push(rest);
  return pieces;
}

export function chunkScript(text: string, limit = DEEPGRAM_CHARACTER_LIMIT): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const sentences =
    trimmed
      .match(/[^.!?]+[.!?]*\s*/g)
      ?.map((sentence) => sentence.trim())
      .filter(Boolean) ?? [];

  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    // A single sentence over the limit has no boundary to split on.
    // Hard-split it rather than emit an oversized chunk: Deepgram
    // truncates silently, so the audio would just go missing with no
    // error anywhere to notice.
    if (sentence.length > limit) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      chunks.push(...hardSplit(sentence, limit));
      continue;
    }
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > limit) {
      chunks.push(current);
      current = sentence;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

type CourseId = "en" | "fr" | "es";

/** The app's native voice per course (the voice engine's map). */
export const DEFAULT_VOICE_FOR_COURSE = {
  en: "aura-2-thalia-en",
  fr: "aura-2-agathe-fr",
  es: "aura-2-selena-es",
} as const;

/**
 * The one way scripts/podcast-tool.ts builds a Deepgram TTS URL. `mip_opt_out=true` keeps
 * Deepgram from retaining or training on our audio; building it here, with a test and the
 * call-site scan in ai-call-sites.test.ts, is what keeps a later edit from dropping it.
 */
export function deepgramSpeakUrl(voice: string): string {
  const params = new URLSearchParams({ model: voice, encoding: "mp3" });
  return `https://api.deepgram.com/v1/speak?mip_opt_out=true&${params.toString()}`;
}

const AURA_2_VOICE = /^aura-2-[a-z]+-(en|fr|es)$/;

export function voiceLanguage(voice: string): CourseId | null {
  const match = AURA_2_VOICE.exec(voice);
  return match ? (match[1] as CourseId) : null;
}

/** An English voice reading a French script is fluent-sounding nonsense; refuse it. */
export function voiceMatchesCourse(voice: string, course: CourseId): boolean {
  return voiceLanguage(voice) === course;
}

/** One spoken turn of a two-host episode. `speaker` is the label, upper-cased. */
export type DialogueTurn = { speaker: string; text: string };

const SPEAKER_LINE = /^(\p{L}[\p{L} ]{0,23}?)\s*:\s*(.*)$/u;

function speakerKey(label: string): string {
  return label.trim().replace(/\s+/g, " ").toUpperCase();
}

/**
 * Parses a dialogue script (`MAYA: ...` / `LEO: ...`, one turn per line or paragraph) into
 * its ordered turns. Labels are matched case-insensitively, so `Maya:` and `MAYA:` are one
 * speaker.
 *
 * `speakers` is the set of labels the operator gave voices to. Throws, naming the line,
 * rather than guessing, on: a line with no label, a label not in `speakers`, a label with
 * nothing after it, and a script with fewer than two speakers. A line that carries no label
 * is rejected rather than appended to the previous turn, so a hard-wrapped script fails
 * loudly instead of being read in the wrong voice.
 */
export function parseDialogueScript(text: string, speakers: readonly string[]): DialogueTurn[] {
  const known = new Set(speakers.map(speakerKey));
  const turns: DialogueTurn[] = [];
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n?|\n/);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    const match = SPEAKER_LINE.exec(line);
    if (!match) {
      throw new Error(
        `line ${index + 1} has no speaker label ("${line.slice(0, 40)}"): start it with e.g. ${[...known][0] ?? "MAYA"}:`,
      );
    }
    const speaker = speakerKey(match[1]);
    if (!known.has(speaker)) {
      throw new Error(
        `line ${index + 1} is spoken by "${match[1].trim()}", which has no voice in --voices (${[...known].join(", ")}).`,
      );
    }
    const spoken = match[2].trim();
    if (!spoken) throw new Error(`line ${index + 1} has a speaker label but no text.`);
    turns.push({ speaker, text: spoken });
  }
  const used = new Set(turns.map((turn) => turn.speaker));
  if (used.size < 2) {
    throw new Error(
      `a dialogue needs at least two speakers, but the script has ${used.size} (${[...used].join(", ") || "none"}).`,
    );
  }
  return turns;
}

/**
 * Parses `--voices MAYA=aura-2-thalia-en,LEO=aura-2-apollo-en` into label -> voice. Throws on
 * a malformed pair, a repeated label, fewer than two voices, two speakers sharing one voice
 * (the listener could not tell them apart), or a voice that does not speak `course`.
 */
export function parseDialogueVoices(value: string, course: CourseId): Record<string, string> {
  const voices: Record<string, string> = {};
  for (const pair of value.split(",")) {
    const separator = pair.indexOf("=");
    const label = separator < 0 ? "" : speakerKey(pair.slice(0, separator));
    const voice = separator < 0 ? "" : pair.slice(separator + 1).trim();
    if (!label || !voice) {
      throw new Error(
        `--voices entry "${pair.trim()}" is not LABEL=voice, e.g. MAYA=aura-2-thalia-en.`,
      );
    }
    if (label in voices) throw new Error(`--voices names "${label}" twice.`);
    if (!voiceMatchesCourse(voice, course)) {
      throw new Error(`voice "${voice}" for ${label} does not speak course "${course}".`);
    }
    voices[label] = voice;
  }
  const names = Object.values(voices);
  if (names.length < 2) {
    throw new Error("--voices needs a voice for each of at least two speakers.");
  }
  if (new Set(names).size !== names.length) {
    throw new Error("--voices gives two speakers the same voice; they must differ.");
  }
  return voices;
}

/**
 * What to POST to Deepgram, in order: each turn chunked on its own (a request never spans two
 * speakers) and tagged with its speaker's voice. `turnStart` marks the first request of a turn,
 * which is where the caller puts the gap.
 */
export function planDialogueRequests(
  turns: readonly DialogueTurn[],
  voices: Readonly<Record<string, string>>,
): { voice: string; text: string; turnStart: boolean }[] {
  return turns.flatMap((turn) =>
    chunkScript(turn.text).map((text, index) => ({
      voice: voices[turn.speaker],
      text,
      turnStart: index === 0,
    })),
  );
}

/** The `voice_model` value for a dialogue episode: the voices in order of first appearance, joined by `+`. */
export function dialogueVoiceModel(
  turns: readonly DialogueTurn[],
  voices: Readonly<Record<string, string>>,
): string {
  return [...new Set(turns.map((turn) => turn.speaker))]
    .map((speaker) => voices[speaker])
    .join("+");
}

/** Turns and characters per speaker, in order of first appearance, for the dry run. */
export function dialogueSummary(
  turns: readonly DialogueTurn[],
): { speaker: string; turns: number; characters: number }[] {
  const bySpeaker = new Map<string, { speaker: string; turns: number; characters: number }>();
  for (const turn of turns) {
    const entry = bySpeaker.get(turn.speaker) ?? { speaker: turn.speaker, turns: 0, characters: 0 };
    entry.turns += 1;
    entry.characters += turn.text.length;
    bySpeaker.set(turn.speaker, entry);
  }
  return [...bySpeaker.values()];
}

/**
 * `add --file --provider deepgram` claims the MP3 is Deepgram audio, which makes it
 * publishable. That claim needs the same voice/course check `--script` gets, so a mislabelled
 * file cannot become a publishable row. Returns a message, or null when the combination is fine.
 */
export function fileProviderProblem(input: {
  provider: string;
  voice: string | undefined;
  course: CourseId | null;
}): string | null {
  if (input.provider !== "deepgram") return null;
  if (!input.voice) {
    return "--voice is required with --file --provider deepgram: name the voice the audio was made with.";
  }
  if (!input.course) {
    return "--course is required with --file --provider deepgram, so the voice can be checked against it.";
  }
  if (!voiceMatchesCourse(input.voice, input.course)) {
    return `voice "${input.voice}" does not speak course "${input.course}". Use ${DEFAULT_VOICE_FOR_COURSE[input.course]}.`;
  }
  return null;
}

/**
 * Deepgram can return a 200 with audio that stops partway through the text (seen 2026-12-03:
 * two of 22 drafts lost about half of one 2000-character chunk, and `add` reported success).
 * The tell is the speaking rate. Real speech runs 12 to 17.3 characters per second across a whole
 * episode (17.3 is dense English C1 prose, measured twice on 2026-12-04), while the two cut-short
 * drafts ran 19.6 and 21.0, so audio that "says" more characters per second than any voice can is audio that is
 * missing. A request is checked on its own, where half a chunk missing roughly doubles the rate,
 * and the joined episode is checked again as a backstop. The request limit sits higher because
 * it measures speech alone, with no gaps between turns. Short requests are skipped: a few words
 * have no reliable rate.
 */
export const TRUNCATION_LIMITS = {
  requestCharactersPerSecond: 20,
  episodeCharactersPerSecond: 18.5,
  minCharactersToCheck: 400,
} as const;

/** Returns a message when `seconds` of audio is too short to hold `characters` of text, or null. */
export function truncationProblem(input: {
  characters: number;
  seconds: number;
  scope: "request" | "episode";
  where: string;
}): string | null {
  const { characters, seconds, scope, where } = input;
  if (scope === "request" && characters < TRUNCATION_LIMITS.minCharactersToCheck) return null;
  const limit =
    scope === "request"
      ? TRUNCATION_LIMITS.requestCharactersPerSecond
      : TRUNCATION_LIMITS.episodeCharactersPerSecond;
  if (!(seconds > 0))
    return `${where}: the audio has no measurable length for ${characters} characters.`;
  const rate = characters / seconds;
  if (rate <= limit) return null;
  return (
    `${where}: ${characters} characters in ${seconds.toFixed(1)}s is ${rate.toFixed(1)} characters ` +
    `per second (limit ${limit}). Deepgram most likely cut the audio short.`
  );
}

/**
 * The one way scripts/podcast-tool.ts builds a Deepgram speech-to-text URL, for the check that
 * listens back to a new episode. Same `mip_opt_out=true` rule as deepgramSpeakUrl.
 */
export function deepgramListenUrl(course: CourseId): string {
  const params = new URLSearchParams({ model: "nova-3", language: course, numerals: "false" });
  return `https://api.deepgram.com/v1/listen?mip_opt_out=true&${params.toString()}`;
}

/** Words as a listener would count them: case, punctuation and guillemets ignored, hyphens split. */
export function countSpokenWords(text: string): number {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[-’]/g, (c) => (c === "-" ? " " : "'"))
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .split(" ")
    .filter((word) => word && word !== "'").length;
}

/**
 * The speaking-rate check misses a short drop: on 2026-12-03 Deepgram left out one 70-word
 * paragraph of a French episode and the rate still read a normal 15.8 characters per second.
 * Listening back catches it. Speech-to-text merges repeated drill lines and mishears names, so
 * the bar is not 100%: across that batch, 21 good episodes heard 96.6% or more of the script
 * words (most 99%+), and the broken one heard 87.6%.
 */
export const MIN_HEARD_WORD_SHARE = 0.92;

/** Returns a message when speech-to-text heard too few of the script's words, or null. */
export function missingSpeechProblem(input: {
  scriptWords: number;
  heardWords: number;
}): string | null {
  const { scriptWords, heardWords } = input;
  if (scriptWords === 0) return null;
  const share = heardWords / scriptWords;
  if (share >= MIN_HEARD_WORD_SHARE) return null;
  return (
    `listening back heard ${heardWords} of ${scriptWords} script words (${(share * 100).toFixed(1)}%, ` +
    `minimum ${MIN_HEARD_WORD_SHARE * 100}%). Part of the script is most likely missing from the audio.`
  );
}

/** Words as countSpokenWords sees them, in order, for aligning a script with what was heard. */
export function spokenWords(text: string): string[] {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[-\u2019]/g, (c) => (c === "-" ? " " : "'"))
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .split(" ")
    .filter((word) => word && word !== "'");
}

/**
 * The longest run of consecutive script words that a word-level alignment (longest common
 * subsequence) could not find in what speech-to-text heard. A word count alone misses audio where
 * Deepgram spoke the wrong words: on 2026-12-04 one French draft replaced a 68-word paragraph with
 * babble and another repeated an earlier example instead of a 19-word definition, and both still
 * heard about as many words as the script has.
 */
export function longestUnheardRun(script: string[], heard: string[]): number {
  const n = script.length;
  const m = heard.length;
  // lcs[i][j] = LCS length of script[i..] and heard[j..], rolled into a flat array.
  const width = m + 1;
  const lcs = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * width + j] =
        script[i] === heard[j]
          ? lcs[(i + 1) * width + j + 1] + 1
          : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  let run = 0;
  let longest = 0;
  while (i < n) {
    if (
      j < m &&
      script[i] === heard[j] &&
      lcs[i * width + j] === lcs[(i + 1) * width + j + 1] + 1
    ) {
      run = 0;
      i++;
      j++;
    } else if (j < m && lcs[i * width + j + 1] >= lcs[(i + 1) * width + j]) {
      j++;
    } else {
      run++;
      longest = Math.max(longest, run);
      i++;
    }
  }
  return longest;
}

/**
 * Calibrated with this function on 33 clean drafts of 2026-12-03/04: the highest was 13 (A1 drill
 * lines, which speech-to-text merges when they repeat). The three broken drafts ran 19, 24 and 50.
 */
export const MAX_UNHEARD_RUN = 16;

export function unheardRunProblem(run: number): string | null {
  if (run <= MAX_UNHEARD_RUN) return null;
  return (
    `listening back could not find ${run} script words in a row (maximum ${MAX_UNHEARD_RUN}). ` +
    "Deepgram most likely skipped or replaced part of the script."
  );
}
