# Distractor policy

What a wrong option in a multiple-choice or fill-in question must be. The rules are
enforced by `src/data/distractor-gate.test.ts`, using the slot types and pools in
`src/data/slot-types.ts`.

(Re-checked 2026-12-04 against main 090e954d: the files, `UNCLASSIFIED_BUDGET` values (0 and 17), the empty `DISTRACTOR_ALLOW` and the named tables still exist as described.)

Why this exists: a learner who sees a nonsense option ("The dog is ___ the door":
into / down / behind / during) feels attacked, and a learner who picks a correct
option marked wrong ("They study at home") stops trusting the app. Both come from
filling options mechanically from other lines of the same pack. A wrong option has
to earn its place.

## The three rules

Every wrong option must be all three:

1. **Same slot.** It is the same kind of thing as the answer and fits the same slot.
   A place preposition for a place slot, a form of the same verb for a tense slot,
   a greeting for a greeting slot. Never a different part of speech, never a motion
   word in a place slot, never a time word in a place slot.
2. **Tempting.** A real learner might pick it: a common learner error, a near form,
   a confusable word. If nobody would ever pick it, it is not a distractor, it is
   filler.
3. **Clearly wrong, because of something in the question.** A bracketed clue, a time
   word, the subject, a picture, or the rest of the sentence rules it out. The
   learner can always explain why it is wrong.

## Two rules that follow

- **No absurd option.** Banned, with the reason: "during" in a place slot (wrong slot),
  "can to" / "cans" (not a form anyone learns, so not tempting), "cheese" in "She is
  wearing a red ___" (wrong slot).
- **No second right answer.** If two members of the slot's pool make a correct
  sentence, the question must disambiguate (below). The also-correct detector
  (`src/data/also-correct.ts`) and the hand-written known-correct list guard this.

## Slot types

Each cloze or multiple-choice question has a slot type, inferred from the prompt and
the answer (`inferSlot`). A slot type has a curated pool of plausible options.

| Slot type          | Pool (examples)                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `place-prep`       | in, on, at, under, behind, next to, in front of, between, opposite, above, below, near, beside, inside, outside, against, among |
| `motion-prep`      | into, out of, onto, across, through, along, up, down, over, past, towards, around                                               |
| `time-prep`        | at, on, in, by, for, during, since, until, from, before, after                                                                  |
| `modal`            | can, could, may, might, must, should, would, will, shall and their negatives                                                    |
| `aux`              | be, do and have forms (am, is, are, was, were, do, does, did, has, had ...)                                                     |
| `wh-word`          | what, when, where, why, who, whose, which, how, how much, how many, how often ...                                               |
| `quantifier`       | much, many, few, little, a few, a little, some, any, enough, plenty, several, lots of, no, most ...                             |
| `collocation-verb` | make, do, take, have, get, give, go, spend, pay, catch, play ...                                                                |
| `inflection`       | forms of the same lemma: regularised, participle, mis-spelt, "more"/"most" variants                                             |
| `category:<pack>`  | the other words of the same topic pack (food, clothes, rooms ...)                                                               |

A question whose slot cannot be inferred is **unclassified**. Unclassified questions
are counted and the budget is 0 (`UNCLASSIFIED_BUDGET` in `distractor-gate.test.ts`).

## Disambiguating, not removing

When several pool members fit the sentence, keep the plausible options and make the
question choose one, in this order of preference:

1. a short **clue** in brackets: `The cat is ___ the table. (below it)`;
2. a **picture** (`imageKey` on the question), where one exists;
3. a **rewrite** of the sentence that only one option fits.

Do not swap in an absurd word to make the question "work".

## The gate

For every A1/A2 question in the English bank:

- every wrong option is in its slot's pool, or on the reviewed allow-list
  (`DISTRACTOR_ALLOW`, each entry with a reason; it is empty today) or in the pack's reviewed
  extra vocabulary (`src/data/pack-extra-vocab.ts`, same-kind words a pack never teaches);
- no wrong option is also correct (the detector, unless a clue disambiguates);
- a `category:<pack>` question needs a clue or picture, an inflection question needs a time
  anchor, and a reviewed context needs a reason written for that question; all of these budgets
  are 0 and stay 0;
- unit lessons u1-u9 are covered as well as the packs.

The gate is mutation-checked on real examples: "into / down / behind / during" and
"ought / used / can to / can" must fail it.

## How a question is disambiguated in the data

A `QuestionFix` (src/data/question-fixes-a1a2.ts) can carry:

- `prompt`: the prompt with a bracketed clue added;
- `wrong`: replacement wrong options, in order (answer text, answer index and id never change);
- `imageKey`: a reviewed photo from `VOCAB_IMAGES` that shows the answer (multiple choice only);
- `context`: reviewed, the sentence already rules the other options out, so no clue is needed;
- `slot`: a reviewed slot type where inference cannot know it (irregular verb forms).

Hand-authored phrase questions (greetings, replies, set phrases) are `phrase` slots. They
must be listed in `src/data/reviewed-phrases.ts` after someone has read them.

Topic-word clues describe the situation, not the dictionary definition: "(you tap your card)",
not "(a kind of payment)". Wrong options for a topic word are other words of the same topic.

## French and Spanish

The same three rules hold for the hand-authored French and Spanish A1/A2 packs (`fra1p*`, `fra2p*`,
`esa1p*`, `esa2p*`; the generated `frga`/`esga` sentence packs have their own gates in
`src/data/generative/romance-gates.test.ts`). There is no part-of-speech tagger for either language, so the
rules are applied from what the pack itself says. The code is `src/data/romance-options.ts`, the engine is
`bank-engine.ts`, and the gate is `src/data/romance-options.test.ts`.

- **Vocabulary questions ("The French word for ...").** A wrong option is the answer's class: a verb for a
  gloss that starts with "to", a noun for a French answer with an article, a sentence for a question or a
  four-word phrase, otherwise a word. Spanish nouns have no article, so the packs whose single words mix
  nouns and adjectives carry a one-letter-per-line label (`PACK_CLASS_LABELS`). A pack that holds only two
  or three verbs lends reviewed same-class words it does not teach (`EXTRA_DECOYS`).
- **No second right answer.** A wrong option may not contain the answer or sit inside it ("où" / "où est"),
  and may not be a synonym the pack also teaches (`SYNONYM_GROUPS`, `ANSWER_BANS`).
- **Fill-in sentences.** A sentence takes its wrong options from `src/data/romance-cloze-options.ts`, written
  for that sentence: the rest of the sentence rules each one out (gender, number, a missing elision, a wrong
  verb form), or a short English clue in brackets does. Where two words fit ("pas", "plus", "jamais" in a
  negation) the clue is required. No bracket in the prompt the learner sees equals the answer, and no written
  wrong option contains it. A pack with options written for some lines has them for every line: a line left
  out falls back to the pack's other answers, which in a pack of mixed words gave "Es ___ (midnight): es".
- **Listening.** A wrong choice may not differ from the answer only by words that sound the same
  (`HOMOPHONE_GROUPS`: ces / ses, cou / coup, cima / sima, cocer / coser, rayar / rallar, votar / botar):
  nobody can answer those by ear.
- **Conjugation drills.** A line that conjugates a bracketed verb ("Je ___ (parler) français.") offers only other
  persons of that verb in the same tense (`src/data/romance-conjugation.ts`): "parles / parlons / parlent", never
  "mange / fais / dors", where the one option that looked like the bracketed verb was the answer. The subject in the
  sentence rules the other persons out, so every drill line names it. Spanish leaves out vosotros (the course teaches
  Latin American Spanish). The gate (`romance-conjugation.test.ts`) checks "is a form of this verb" from the spelling
  alone, not from the engine's paradigms. B1 to C1 drills are held to the same check: the count of drills with a non-form wrong option is 0 (it was 490 before the 2026-11-06 content review) and may not rise.
- **Please and thanks.** A phrase answer ending in "s'il vous plaît", "merci", "por favor" or "gracias" is never the
  only option with that ending, or the English gloss ("Nothing else, thanks") answers it. The pack's own phrases with
  the same ending come first, then reviewed ones (`POLITE_DECOYS`).
- **Possessives.** A possessive blank says whose it is ("Nous aimons ___ ville (à nous).") because "notre" and "leur"
  both make a correct sentence otherwise.
- **Walk.** The old seeded walk stepped by 7 and so visited only two candidates in a 15-line pack (14 others),
  which gave those questions two wrong options instead of three. A step that does not divide the count fixes it.

## Placement banks

The placement tests (`src/data/placement.ts`, `placement-fr.ts`, `placement-es.ts`) set a learner's starting level
and follow the same three rules. They were first reviewed on 2026-11-05 and had the same defect classes the lesson
banks had (nonsense options, a second defensible answer, a key that makes a broken sentence, English leaking into
French and Spanish, items in the wrong band). Question ids, the nine-per-band pool and the adaptive structure do not
change when a question is fixed; only its content does.

- **English fill-in questions** run through the same slot check as the lessons
  (`distractor-gate.test.ts`, "the English placement bank"): no wrong option outside its slot pool unless it is on
  that test's reviewed allow-list (with a reason), no wrong option that is also correct, and the count of
  questions the inference cannot classify may only go down (`UNCLASSIFIED_BUDGET` is 17 there today).
- **French and Spanish** have no tagger, so the gate (`romance-options.test.ts`, "the French and Spanish placement
  banks") checks what generalises: no English outside a quoted gloss or a bracketed hint, the sentence the key makes
  has no doubled word and no uncontracted article ("a pesar de el"), a Spanish question opens with the inverted mark
  it closes with, and the options that shipped as nonsense cannot return.
- **A single right answer is a human judgement** for tense, mood and connector questions (a present tense that is
  also acceptable for a near future, "shouldn't" next to "mustn't"). The fix is to rewrite the stem so one option
  fits, not to swap in an absurd option. Questions of that kind are listed in the PR as needing a native check.
