# AI review panel: journeys and notification-copy (2026-12-01)

This content is **AI-reviewed** (owner decision, 2026-11-29): two AI reviewers from different providers read every learner-facing line, journeys in their own variety (Québec French, Spain Spanish). It is not native-reviewed.
Fix or answer every row, re-run until clean, then record the review on each journey (`review: { kind: "ai-panel", report, date }`) in the same PR.

Two reviewers, seed `20261106`: **Claude** `anthropic/claude-sonnet-5.5` (served by Anthropic) and **Mistral** `mistralai/mistral-large-4-0` (served by Mistral).
Items: 41 French, 41 Spanish. Cost: US$0.32 (OpenRouter's reported cost, or under BYOK, where it reports $0, the tokens at the model's list price).

| Outcome | Items |
| --- | --- |
| Both say defect | 0 |
| Disagree | 13 |
| Both ok | 69 |
| No usable verdict from one reviewer | 0 |

## Defects per category

| Category | Both | Claude only | Mistral only |
| --- | --- | --- | --- |
| other | 0 | 1 | 1 |
| naturalness | 0 | 7 | 0 |
| grammar | 0 | 2 | 0 |
| register | 0 | 1 | 0 |
| english-leak | 0 | 0 | 1 |

## Both say defect

| Item | Claude | Mistral |
| --- | --- | --- |

## Disagreements (for the owner)

| Item | Says defect | Problem and fix |
| --- | --- | --- |
| `fr:journey:quebec-move/counter` | Claude | other (0.35): The key phrase 'J'ai un rendez-vous à dix heures' does not fit the exchange outline, which has the learner asking about taking a number, and it clashes with 'Je prends un numéro?' since a person with an appointment would not take a number; it is also never used in the core exchanges. Fix: Replace with a phrase that fits the outline, e.g. 'Je suis ici pour un renseignement.' (Say why you came.) |
| `fr:notification:streak.body.noFreeze` | Claude | naturalness (0.4): "la sauver" and "la continuer" are awkward; the source says only that the streak is still open and a short lesson keeps it going. "Continuer" with a direct object is unidiomatic here, and "sauver" adds a dramatic nuance (the streak is in danger). Fix: Ta série est encore ouverte aujourd'hui. Une courte leçon suffit pour la maintenir. |
| `fr:notification:streak.body.oneFreeze` | Claude | naturalness (0.3): "Tu as 1 protection de série" is acceptable, but "la sauver" shifts the meaning (the streak is open, not in danger), and "protection de série" reads as a mechanical translation of "streak freeze". Fix: Ta série est encore ouverte aujourd'hui. Une courte leçon suffit. Tu as {freezes} gel de série si tu préfères te reposer. |
| `fr:notification:practice.body.weak` | Claude | naturalness (0.3): "sur {category}" is awkward, since the category slot likely has no article. "Un petit exercice" is fine, but "sur" before a bare category name reads poorly. Fix: Un petit exercice t'attend : {category}. |
| `fr:notification:rehearsal.body.days` | Claude | naturalness (0.5): The French drops "Your" ("Ton/Ta"). A bare {kind} without a determiner is ungrammatical if the kind is a noun like "entretien" or "examen"; the possessive is missing. Fix: Ton {kind} est dans {days} jours. Envie de 5 minutes d'entraînement ? |
| `fr:notification:rehearsal.body.tomorrow` | Claude | grammar (0.5): The possessive from the source ("Your {kind}") is missing, leaving a bare noun subject. Fix: Ton {kind} est demain. Un petit entraînement, si tu veux. |
| `fr:notification:rehearsal.body.today` | Claude | grammar (0.5): The possessive from the source ("Your {kind}") is missing, leaving a bare noun subject. Fix: Ton {kind} est aujourd'hui. Un échauffement de 2 minutes, si tu veux. |
| `fr:notification:hearts.title` | Claude | naturalness (0.4): "Un cœur est de retour" is a stiff, unidiomatic way to say a heart is back; natives would say "Un cœur t'attend" or "Tu as récupéré un cœur". Fix: Un cœur de récupéré |
| `fr:notification:friends.nudge.body` | Claude | naturalness (0.25): The French "lui ferait plaisir" is ambiguous in a notification addressed to tu, and the English says "their day", so the link between the nudge and the friend is weak. The conditional, with no explicit recipient, reads oddly. Fix: Une courte leçon aujourd'hui lui ferait plaisir, à ton ami. |
| `fr:notification:weaknessCategories` | Claude | naturalness (0.55): 'les verbes à particule' is a calque of English phrasal verbs; French has no such category, so it makes no sense as a weakness area for French learners. Fix: les verbes pronominaux (or remove this category for French) |
| `es:notification:friends.nudge.body` | Claude | register (0.4): Bare 'le' with no named friend can read as usted addressed to the learner, clashing with the informal tú used elsewhere, and the friend is never clearly identified. Fix: A tu amigo le alegraría el día una lección corta hoy. |
| `es:notification:kinds` | Mistral | other (0.7): Spanish 'conversación con el casero' does not match the English source meaning 'meeting with the landlord' Fix: reunión con el casero |
| `es:notification:weaknessCategories` | Mistral | english-leak (0.9): 'los phrasal verbs' is English, not natural Spanish Fix: los verbos frasales |

## Items reviewed

- `fr:journey:quebec-move/header`
- `fr:journey:quebec-move/place`
- `fr:journey:quebec-move/bank`
- `fr:journey:quebec-move/counter`
- `fr:journey:quebec-move/clinic`
- `fr:journey:quebec-move/firstday`
- `fr:notification:streak.title`
- `fr:notification:streak.body.noFreeze`
- `fr:notification:streak.body.oneFreeze`
- `fr:notification:streak.body.freezes`
- `fr:notification:practice.title`
- `fr:notification:practice.body.reviewsOne`
- `fr:notification:practice.body.reviews`
- `fr:notification:practice.body.weak`
- `fr:notification:rehearsal.title`
- `fr:notification:rehearsal.body.days`
- `fr:notification:rehearsal.body.tomorrow`
- `fr:notification:rehearsal.body.today`
- `fr:notification:hearts.title`
- `fr:notification:hearts.body`
- `fr:notification:recap.title`
- `fr:notification:recap.body.neutral`
- `fr:notification:friends.gift.title`
- `fr:notification:friends.gift.body`
- `fr:notification:friends.duel.title`
- `fr:notification:friends.duel.body`
- `fr:notification:friends.nudge.title`
- `fr:notification:friends.nudge.body`
- `fr:notification:friends.overtake.title`
- `fr:notification:friends.overtake.body`
- `fr:notification:product.support.title`
- `fr:notification:product.support.body`
- `fr:notification:kinds`
- `fr:notification:weaknessCategories`
- `fr:notification:reminder/interview`
- `fr:notification:reminder/meeting`
- `fr:notification:reminder/presentation`
- `fr:notification:reminder/appointment`
- `fr:notification:reminder/housing`
- `fr:notification:reminder/first_day`
- `fr:notification:reminder/other`
- `es:journey:spain-job/header`
- `es:journey:spain-job/room`
- `es:journey:spain-job/firstday`
- `es:journey:spain-job/bank`
- `es:journey:spain-job/office`
- `es:journey:spain-job/oneone`
- `es:notification:streak.title`
- `es:notification:streak.body.noFreeze`
- `es:notification:streak.body.oneFreeze`
- `es:notification:streak.body.freezes`
- `es:notification:practice.title`
- `es:notification:practice.body.reviewsOne`
- `es:notification:practice.body.reviews`
- `es:notification:practice.body.weak`
- `es:notification:rehearsal.title`
- `es:notification:rehearsal.body.days`
- `es:notification:rehearsal.body.tomorrow`
- `es:notification:rehearsal.body.today`
- `es:notification:hearts.title`
- `es:notification:hearts.body`
- `es:notification:recap.title`
- `es:notification:recap.body.neutral`
- `es:notification:friends.gift.title`
- `es:notification:friends.gift.body`
- `es:notification:friends.duel.title`
- `es:notification:friends.duel.body`
- `es:notification:friends.nudge.title`
- `es:notification:friends.nudge.body`
- `es:notification:friends.overtake.title`
- `es:notification:friends.overtake.body`
- `es:notification:product.support.title`
- `es:notification:product.support.body`
- `es:notification:kinds`
- `es:notification:weaknessCategories`
- `es:notification:reminder/interview`
- `es:notification:reminder/meeting`
- `es:notification:reminder/presentation`
- `es:notification:reminder/appointment`
- `es:notification:reminder/housing`
- `es:notification:reminder/first_day`
- `es:notification:reminder/other`

## Answers (owner decision 2026-11-30: "keep all"; no change)

Re-running the panel rewrites this file from the new verdicts, so copy any row still flagged back into this section.

First round (before this re-check): 9 fixes were applied (the journey firstday meaning lines, the FR streak bodies, the FR support body, the FR housing kind, the ES reminder wording and the ES past-tense category), plus the FR "today" rehearsal body was shortened to fit the 100-character lock-screen limit. This re-check found 0 both-defect rows and 13 disagreements, all answered below as kept.

| Item | Outcome | Reason |
| --- | --- | --- |
| `fr:notification:rehearsal.body.days` / `.tomorrow` / `.today` | Kept (false positive) | `{kind}` carries its own possessive ("Ton entretien", "Ta réunion"), so the sentence reads correctly. |
| `fr:notification:hearts.title` | Kept | Kept as decided: "Un cœur est de retour" is natural French. |
| `fr:notification:friends.nudge.body` | Kept | Kept as decided: "lui" refers to the friend named in the title context. |
| `fr:notification:weaknessCategories` | Kept | Kept as decided: "verbes à particule" is the standard French term for phrasal verbs. |
| `es:notification:weaknessCategories` | Kept | "phrasal verbs" is the usual term in Spain's English teaching. |
| `es:notification:friends.nudge.body` | Kept | "le" refers to the friend; the tú register is intact. |
| `fr:notification:streak.body.noFreeze` / `.oneFreeze` | Kept | The reviewer reversed its own earlier suggestion on these lines. |
| `fr:journey:quebec-move/counter` | Kept | An appointment and taking a number coexist at a bank counter. |
| `fr:notification:practice.body.weak` | Kept | Category names carry their article, so "sur {category}" reads correctly. |
| `es:notification:kinds` (housing) | Kept | Kept per owner decision. |
