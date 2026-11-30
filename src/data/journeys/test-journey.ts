import type { JourneyTemplate } from "@/lib/journey-templates";

/**
 * DRAFT PLACEHOLDER, for tests only. Exported for the tests and never listed in the registry, so no learner can be
 * offered it. It has no real wording: the text below only has the right shape (counts and lengths). The two real
 * journeys are separate content tasks.
 */
export const testJourney: JourneyTemplate = {
  id: "test-journey",
  course: "fr",
  variety: "fr-CA",
  title: "Test journey",
  blurb: "A placeholder used only by the tests.",
  dateLabel: "Test date",
  status: "draft",
  review: null,
  steps: [
    {
      key: "testa",
      title: "Test step A",
      kind: "rehearsal",
      offsetDays: -30,
      helpsUnits: ["fra1p1u1"],
      eventKind: "housing",
      counterpart: "a test counterpart",
      note: "Placeholder note.",
      content: {
        setting: "Placeholder setting.",
        role: "Placeholder role.",
        tone: "Placeholder tone.",
        opener: "Bonjour.",
        keyPhrases: [
          { text: "Phrase 1", meaning: "Meaning 1" },
          { text: "Phrase 2", meaning: "Meaning 2" },
          { text: "Phrase 3", meaning: "Meaning 3" },
          { text: "Phrase 4", meaning: "Meaning 4" },
          { text: "Phrase 5", meaning: "Meaning 5" },
          { text: "Phrase 6", meaning: "Meaning 6" },
        ],
        coreExchanges: ["Exchange 1", "Exchange 2", "Exchange 3", "Exchange 4", "Exchange 5"],
        hardMoments: [
          { id: "h1", label: "Hard 1", prompt: "Placeholder prompt 1." },
          { id: "h2", label: "Hard 2", prompt: "Placeholder prompt 2." },
          { id: "h3", label: "Hard 3", prompt: "Placeholder prompt 3." },
        ],
      },
    },
    {
      key: "testb",
      title: "Test step B",
      kind: "rehearsal",
      offsetDays: -10,
      helpsUnits: ["fra1p1u1", "fra1p2u1"],
      eventKind: "appointment",
      counterpart: "a test adviser",
      note: "Placeholder note.",
      content: {
        setting: "Placeholder setting.",
        role: "Placeholder role.",
        tone: "Placeholder tone.",
        opener: "Bonjour.",
        keyPhrases: [
          { text: "Phrase 1", meaning: "Meaning 1" },
          { text: "Phrase 2", meaning: "Meaning 2" },
          { text: "Phrase 3", meaning: "Meaning 3" },
          { text: "Phrase 4", meaning: "Meaning 4" },
          { text: "Phrase 5", meaning: "Meaning 5" },
          { text: "Phrase 6", meaning: "Meaning 6" },
        ],
        coreExchanges: ["Exchange 1", "Exchange 2", "Exchange 3", "Exchange 4", "Exchange 5"],
        hardMoments: [
          { id: "h1", label: "Hard 1", prompt: "Placeholder prompt 1." },
          { id: "h2", label: "Hard 2", prompt: "Placeholder prompt 2." },
          { id: "h3", label: "Hard 3", prompt: "Placeholder prompt 3." },
        ],
      },
    },
    {
      key: "testc",
      title: "Test step C",
      kind: "lesson",
      offsetDays: 4,
      helpsUnits: ["fra1p1u1"],
      lessonIds: ["fra1p1l1", "fra1p1l2", "fra1p1l3"],
    },
    {
      key: "testd",
      title: "Test step D",
      kind: "rehearsal",
      offsetDays: 12,
      helpsUnits: [],
      eventKind: "first_day",
      counterpart: "a test colleague",
      note: "Placeholder note.",
      content: {
        setting: "Placeholder setting.",
        role: "Placeholder role.",
        tone: "Placeholder tone.",
        opener: "Bonjour.",
        keyPhrases: [
          { text: "Phrase 1", meaning: "Meaning 1" },
          { text: "Phrase 2", meaning: "Meaning 2" },
          { text: "Phrase 3", meaning: "Meaning 3" },
          { text: "Phrase 4", meaning: "Meaning 4" },
          { text: "Phrase 5", meaning: "Meaning 5" },
          { text: "Phrase 6", meaning: "Meaning 6" },
        ],
        coreExchanges: ["Exchange 1", "Exchange 2", "Exchange 3", "Exchange 4", "Exchange 5"],
        hardMoments: [
          { id: "h1", label: "Hard 1", prompt: "Placeholder prompt 1." },
          { id: "h2", label: "Hard 2", prompt: "Placeholder prompt 2." },
          { id: "h3", label: "Hard 3", prompt: "Placeholder prompt 3." },
        ],
      },
    },
  ],
};
