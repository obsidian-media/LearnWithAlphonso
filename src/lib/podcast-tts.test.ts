import { describe, expect, it } from "vitest";
import {
  chunkScript,
  DEFAULT_VOICE_FOR_COURSE,
  deepgramSpeakUrl,
  dialogueSummary,
  dialogueVoiceModel,
  parseDialogueScript,
  parseDialogueVoices,
  planDialogueRequests,
  voiceLanguage,
  voiceMatchesCourse,
  fileProviderProblem,
  truncationProblem,
  TRUNCATION_LIMITS,
  deepgramListenUrl,
  countSpokenWords,
  missingSpeechProblem,
  longestUnheardRun,
  spokenWords,
  unheardRunProblem,
  MAX_UNHEARD_RUN,
} from "./podcast-tts";

describe("chunkScript", () => {
  it("returns a single chunk when the script fits", () => {
    expect(chunkScript("Hello there. How are you?", 2000)).toEqual(["Hello there. How are you?"]);
  });

  it("splits on sentence boundaries, never mid-sentence", () => {
    const chunks = chunkScript("One sentence here. Two sentence here. Three here.", 25);
    expect(chunks.every((c) => c.length <= 25)).toBe(true);
    expect(chunks.join(" ")).toBe("One sentence here. Two sentence here. Three here.");
  });

  it("keeps every chunk within Deepgram's 2000-character limit by default", () => {
    const script = "This is a sentence of moderate length. ".repeat(200);
    for (const chunk of chunkScript(script)) expect(chunk.length).toBeLessThanOrEqual(2000);
  });

  // Review Focus #3: no sentence boundary exists to split on. Without a
  // hard split the chunk exceeds the limit and Deepgram truncates it
  // silently -- audio goes missing with no error anywhere.
  it("hard-splits a single sentence longer than the limit", () => {
    const monster = `${"word ".repeat(600)}.`;
    const chunks = chunkScript(monster, 100);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(100);
  });

  // A hard split at a fixed character offset audibly cuts a word in half.
  // Falling back to the nearest earlier whitespace keeps every chunk a
  // whole word, at the cost of a few characters of slack per chunk.
  it("hard-splits on whitespace, never mid-word", () => {
    // A limit that is not a multiple of "word "'s 5-character period, so a
    // fixed-offset cut is guaranteed to land inside a word rather than
    // between two of them.
    const monster = `${"word ".repeat(600)}.`;
    const chunks = chunkScript(monster, 97);
    for (const chunk of chunks) {
      expect(chunk).not.toMatch(/\bwor?$/);
    }
    expect(chunks.join(" ").replace(/\s+/g, " ")).toBe(monster.trim().replace(/\s+/g, " "));
  });

  it("returns no chunks for an empty or whitespace-only script", () => {
    expect(chunkScript("   \n  ")).toEqual([]);
  });
});

describe("deepgramSpeakUrl", () => {
  it("always opts out of Deepgram's model improvement programme", () => {
    const url = new URL(deepgramSpeakUrl("aura-2-thalia-en"));
    expect(url.origin + url.pathname).toBe("https://api.deepgram.com/v1/speak");
    expect(url.searchParams.get("mip_opt_out")).toBe("true");
    expect(url.searchParams.get("model")).toBe("aura-2-thalia-en");
    expect(url.searchParams.get("encoding")).toBe("mp3");
  });

  it("keeps the opt-out literal in the URL text, where the call-site scan looks for it", () => {
    expect(deepgramSpeakUrl("aura-2-agathe-fr")).toContain("mip_opt_out=true");
  });
});

describe("voice and course", () => {
  it("uses the app's native voice per course", () => {
    expect(DEFAULT_VOICE_FOR_COURSE).toEqual({
      en: "aura-2-thalia-en",
      fr: "aura-2-agathe-fr",
      es: "aura-2-selena-es",
    });
  });

  it("reads the language from an Aura-2 voice id", () => {
    expect(voiceLanguage("aura-2-selena-es")).toBe("es");
    expect(voiceLanguage("aura-2-agathe-fr")).toBe("fr");
    expect(voiceLanguage("aura-asteria-en")).toBeNull();
    expect(voiceLanguage("aura-2-thalia-de")).toBeNull();
  });

  it("refuses an English voice on a French or Spanish episode", () => {
    expect(voiceMatchesCourse("aura-2-thalia-en", "fr")).toBe(false);
    expect(voiceMatchesCourse("aura-2-thalia-en", "es")).toBe(false);
    expect(voiceMatchesCourse("aura-2-agathe-fr", "fr")).toBe(true);
    expect(voiceMatchesCourse("aura-2-selena-es", "es")).toBe(true);
  });
});

describe("fileProviderProblem (add --file --provider)", () => {
  it("lets a human or other recording through without a voice", () => {
    expect(fileProviderProblem({ provider: "human", voice: undefined, course: "en" })).toBeNull();
    expect(fileProviderProblem({ provider: "unknown", voice: undefined, course: null })).toBeNull();
  });

  it("requires --voice when the file is claimed to be Deepgram audio", () => {
    expect(fileProviderProblem({ provider: "deepgram", voice: undefined, course: "en" })).toMatch(
      /--voice is required/,
    );
    expect(fileProviderProblem({ provider: "deepgram", voice: "", course: "en" })).toMatch(
      /--voice is required/,
    );
  });

  it("requires the course so the voice can be checked", () => {
    expect(
      fileProviderProblem({ provider: "deepgram", voice: "aura-2-thalia-en", course: null }),
    ).toMatch(/--course is required/);
  });

  it("refuses a voice that does not speak the course", () => {
    expect(
      fileProviderProblem({ provider: "deepgram", voice: "aura-2-thalia-en", course: "fr" }),
    ).toMatch(/does not speak course "fr"/);
    expect(
      fileProviderProblem({ provider: "deepgram", voice: "not-a-voice", course: "en" }),
    ).not.toBeNull();
  });

  it("accepts a matching Deepgram voice", () => {
    expect(
      fileProviderProblem({ provider: "deepgram", voice: "aura-2-agathe-fr", course: "fr" }),
    ).toBeNull();
  });
});

const MAYA_LEO = ["MAYA", "LEO"];

describe("parseDialogueScript", () => {
  it("returns the turns in order, one per labelled line, blank lines between", () => {
    const turns = parseDialogueScript("MAYA: Hi there.\n\nLEO: Hello!\n\nMAYA: Bye.", MAYA_LEO);
    expect(turns).toEqual([
      { speaker: "MAYA", text: "Hi there." },
      { speaker: "LEO", text: "Hello!" },
      { speaker: "MAYA", text: "Bye." },
    ]);
  });

  it("takes the first colon as the label, so a colon in the speech survives", () => {
    const [turn] = parseDialogueScript("MAYA: Number two: to lose.\nLEO: ok", MAYA_LEO);
    expect(turn).toEqual({ speaker: "MAYA", text: "Number two: to lose." });
  });

  it("treats label case and spacing as one speaker, and reads CRLF and a BOM", () => {
    const turns = parseDialogueScript("\uFEFFmaya : Hi.\r\nLeo: Yo.\r\n", MAYA_LEO);
    expect(turns.map((turn) => turn.speaker)).toEqual(["MAYA", "LEO"]);
    expect(parseDialogueScript("DR SMITH: Hi.\nLEO: Yo.", ["Dr  Smith", "Leo"])[0]!.speaker).toBe(
      "DR SMITH",
    );
  });

  it("rejects a line with no label, naming its line number", () => {
    expect(() => parseDialogueScript("MAYA: Hi.\nand then she left\nLEO: Yo.", MAYA_LEO)).toThrow(
      /line 2 has no speaker label/,
    );
  });

  it("rejects a hard-wrapped turn rather than reading the wrapped line in the wrong voice", () => {
    expect(() =>
      parseDialogueScript("MAYA: Hi there,\nhow are you?\nLEO: Fine.", MAYA_LEO),
    ).toThrow(/line 2 has no speaker label/);
  });

  it("rejects a label that has no voice", () => {
    expect(() => parseDialogueScript("MAYA: Hi.\nLEO: Yo.\nSAM: Hey.", MAYA_LEO)).toThrow(
      /line 3 is spoken by "SAM", which has no voice/,
    );
  });

  it("rejects a label with nothing after it", () => {
    expect(() => parseDialogueScript("MAYA:\nLEO: Yo.", MAYA_LEO)).toThrow(/no text/);
  });

  it("rejects a script with fewer than two speakers", () => {
    expect(() => parseDialogueScript("MAYA: One.\n\nMAYA: Two.", MAYA_LEO)).toThrow(
      /at least two speakers, but the script has 1/,
    );
    expect(() => parseDialogueScript("  \n", MAYA_LEO)).toThrow(/has 0/);
  });
});

describe("parseDialogueVoices", () => {
  it("maps each label to its voice", () => {
    expect(parseDialogueVoices("MAYA=aura-2-thalia-en, leo=aura-2-apollo-en", "en")).toEqual({
      MAYA: "aura-2-thalia-en",
      LEO: "aura-2-apollo-en",
    });
  });

  it("rejects a malformed pair, a repeated label and a single voice", () => {
    expect(() => parseDialogueVoices("MAYA=aura-2-thalia-en,LEO", "en")).toThrow(/not LABEL=voice/);
    expect(() => parseDialogueVoices("MAYA=,LEO=aura-2-apollo-en", "en")).toThrow(
      /not LABEL=voice/,
    );
    expect(() => parseDialogueVoices("MAYA=aura-2-thalia-en,maya=aura-2-apollo-en", "en")).toThrow(
      /twice/,
    );
    expect(() => parseDialogueVoices("MAYA=aura-2-thalia-en", "en")).toThrow(/at least two/);
  });

  it("rejects two speakers sharing a voice", () => {
    expect(() => parseDialogueVoices("MAYA=aura-2-thalia-en,LEO=aura-2-thalia-en", "en")).toThrow(
      /must differ/,
    );
  });

  it("rejects a voice that does not speak the course", () => {
    expect(() => parseDialogueVoices("MAYA=aura-2-thalia-en,LEO=aura-2-agathe-fr", "en")).toThrow(
      /voice "aura-2-agathe-fr" for LEO does not speak course "en"/,
    );
    expect(() => parseDialogueVoices("MAYA=nope,LEO=aura-2-apollo-en", "en")).toThrow(
      /does not speak/,
    );
  });
});

describe("planDialogueRequests", () => {
  const voices = { MAYA: "aura-2-thalia-en", LEO: "aura-2-apollo-en" };

  it("makes one request per turn, in that speaker's voice", () => {
    const turns = parseDialogueScript("MAYA: Hi.\nLEO: Yo.\nMAYA: Bye.", MAYA_LEO);
    expect(planDialogueRequests(turns, voices)).toEqual([
      { voice: "aura-2-thalia-en", text: "Hi.", turnStart: true },
      { voice: "aura-2-apollo-en", text: "Yo.", turnStart: true },
      { voice: "aura-2-thalia-en", text: "Bye.", turnStart: true },
    ]);
  });

  it("chunks a long turn within the limit, keeping its voice, and marks only the first chunk", () => {
    const long = "This is a sentence of moderate length. ".repeat(120);
    const requests = planDialogueRequests([{ speaker: "LEO", text: long.trim() }], voices);
    expect(requests.length).toBeGreaterThan(1);
    expect(requests.every((request) => request.voice === "aura-2-apollo-en")).toBe(true);
    expect(requests.every((request) => request.text.length <= 2000)).toBe(true);
    expect(requests.map((request) => request.turnStart)).toEqual(
      requests.map((_, index) => index === 0),
    );
  });
});

describe("dialogueVoiceModel and dialogueSummary", () => {
  const voices = { MAYA: "aura-2-thalia-en", LEO: "aura-2-apollo-en" };
  const turns = parseDialogueScript("LEO: Hi.\nMAYA: Hello there.\nLEO: Ok.", MAYA_LEO);

  it("records the voices in order of first appearance, joined by +", () => {
    expect(dialogueVoiceModel(turns, voices)).toBe("aura-2-apollo-en+aura-2-thalia-en");
    // Not alphabetical by label or by voice: MAYA opens here, and LEO sorts before MAYA.
    const mayaFirst = parseDialogueScript("MAYA: Hi.\nLEO: Yo.", MAYA_LEO);
    expect(dialogueVoiceModel(mayaFirst, voices)).toBe("aura-2-thalia-en+aura-2-apollo-en");
  });

  it("counts turns and characters per speaker", () => {
    expect(dialogueSummary(turns)).toEqual([
      { speaker: "LEO", turns: 2, characters: 6 },
      { speaker: "MAYA", turns: 1, characters: 12 },
    ]);
  });
});

describe("truncationProblem", () => {
  // Measured on the 2026-12-03 batch: normal episodes ran 12 to 16 characters per second; the
  // two Deepgram truncated ran 19.6 and 21.0.
  it("passes an episode at a normal speaking rate", () => {
    expect(
      truncationProblem({ characters: 4000, seconds: 4000 / 16, scope: "episode", where: "x" }),
    ).toBeNull();
  });

  it("flags the two truncated episodes of 2026-12-03", () => {
    for (const rate of [19.6, 21.0]) {
      const problem = truncationProblem({
        characters: 3920,
        seconds: 3920 / rate,
        scope: "episode",
        where: "ep",
      });
      expect(problem).toMatch(/cut the audio short/);
    }
  });

  it("flags a 2000-character request that lost half its audio", () => {
    // 2000 characters at a normal 15/s is ~133s; half of it is ~67s, i.e. 30/s.
    expect(
      truncationProblem({ characters: 2000, seconds: 67, scope: "request", where: "chunk 2/3" }),
    ).toMatch(/^chunk 2\/3: 2000 characters in 67\.0s is 29\.9 characters per second \(limit 20\)/);
  });

  it("passes a whole request at a fast but real rate, which an episode-level limit would reject", () => {
    expect(
      truncationProblem({ characters: 2000, seconds: 2000 / 19, scope: "request", where: "x" }),
    ).toBeNull();
    expect(
      truncationProblem({ characters: 2000, seconds: 2000 / 19, scope: "episode", where: "x" }),
    ).not.toBeNull();
  });

  it("passes the fastest real episode measured (English C1 prose, 17.3 characters per second)", () => {
    expect(
      truncationProblem({ characters: 4030, seconds: 232.3, scope: "episode", where: "x" }),
    ).toBeNull();
  });

  it("skips short requests, whose rate means nothing", () => {
    expect(
      truncationProblem({ characters: 12, seconds: 0.2, scope: "request", where: "x" }),
    ).toBeNull();
    expect(
      truncationProblem({
        characters: TRUNCATION_LIMITS.minCharactersToCheck,
        seconds: 1,
        scope: "request",
        where: "x",
      }),
    ).not.toBeNull();
  });

  it("flags audio with no measurable length", () => {
    expect(
      truncationProblem({ characters: 500, seconds: 0, scope: "request", where: "x" }),
    ).toMatch(/no measurable length/);
    expect(
      truncationProblem({ characters: 500, seconds: Number.NaN, scope: "episode", where: "x" }),
    ).toMatch(/no measurable length/);
  });
});

describe("deepgramListenUrl", () => {
  it("opts out of model improvement and asks for the course's language", () => {
    const url = new URL(deepgramListenUrl("fr"));
    expect(url.origin + url.pathname).toBe("https://api.deepgram.com/v1/listen");
    expect(url.searchParams.get("mip_opt_out")).toBe("true");
    expect(url.searchParams.get("language")).toBe("fr");
    expect(url.searchParams.get("model")).toBe("nova-3");
    // Digits would count as one word where the script spells a number out in several.
    expect(url.searchParams.get("numerals")).toBe("false");
  });
});

describe("countSpokenWords", () => {
  it("ignores punctuation and French guillemets", () => {
    expect(countSpokenWords("Entre collègues, le « tu » est le plus courant.")).toBe(8);
  });

  it("counts an elision as one word and splits hyphens", () => {
    expect(countSpokenWords("C'est l’équipe : moment-là")).toBe(4);
  });

  it("matches the count Deepgram's transcript gives for the same words", () => {
    expect(countSpokenWords("Avec plaisir. Si personne ne le propose")).toBe(
      countSpokenWords("avec plaisir si personne ne le propose"),
    );
  });
});

describe("missingSpeechProblem", () => {
  it("flags the French episode of 2026-12-03 that lost a paragraph (585 of 668 words heard)", () => {
    expect(missingSpeechProblem({ scriptWords: 668, heardWords: 585 })).toMatch(
      /heard 585 of 668 script words \(87\.6%, minimum 92%\)/,
    );
  });

  it("passes the lowest good episode of that batch (A1 drill lines merged: 477 of 494)", () => {
    expect(missingSpeechProblem({ scriptWords: 494, heardWords: 477 })).toBeNull();
  });

  it("passes when speech-to-text hears more words than the script has", () => {
    expect(missingSpeechProblem({ scriptWords: 375, heardWords: 387 })).toBeNull();
  });

  it("flags at the boundary, not just far below it", () => {
    expect(missingSpeechProblem({ scriptWords: 1000, heardWords: 920 })).toBeNull();
    expect(missingSpeechProblem({ scriptWords: 1000, heardWords: 919 })).not.toBeNull();
  });
});

describe("longestUnheardRun", () => {
  const words = (text: string) => spokenWords(text);
  const script = words(
    "Deuxième expression : « le bruit court que ». Elle est courante. Troisième expression : « un secret de Polichinelle ». Elle désigne un secret que tout le monde connaît déjà. Quatrième expression : « être au courant ».",
  );

  it("is zero when everything was heard", () => {
    expect(longestUnheardRun(script, script)).toBe(0);
  });

  it("measures a dropped passage", () => {
    const heard = words(
      "Deuxième expression : le bruit court que. Elle est courante. Quatrième expression : être au courant.",
    );
    // "troisième expression un secret de polichinelle elle désigne un secret que tout le monde connaît déjà"
    expect(longestUnheardRun(script, heard)).toBe(16);
  });

  it("measures a passage replaced by other words, which a word count would miss", () => {
    // The 2026-12-04 ragots draft: the third expression was spoken as the second one's example.
    const heard = words(
      "Deuxième expression : le bruit court que. Elle est courante. Troisième expression : le bruit court que le service va déménager l'an prochain, et tout le monde. Quatrième expression : être au courant.",
    );
    expect(heard.length).toBeGreaterThanOrEqual(script.length - 2);
    expect(longestUnheardRun(script, heard)).toBeGreaterThanOrEqual(8);
  });

  it("tolerates scattered mishearings", () => {
    const heard = words(
      "Deuxième expression : le bruit cours que. Elle est courante. Troisième expression : un secret de polichinel. Elle désigne un secret que tout le monde connaît déjà. Quatrième expression : être au courant.",
    );
    expect(longestUnheardRun(script, heard)).toBe(1);
  });
});

describe("unheardRunProblem", () => {
  it("passes the longest clean run measured (13, merged A1 drill lines) and flags the shortest broken one (19)", () => {
    expect(unheardRunProblem(13)).toBeNull();
    expect(unheardRunProblem(MAX_UNHEARD_RUN)).toBeNull();
    expect(unheardRunProblem(MAX_UNHEARD_RUN + 1)).toMatch(/skipped or replaced/);
    expect(unheardRunProblem(19)).toMatch(/could not find 19 script words in a row/);
  });
});
