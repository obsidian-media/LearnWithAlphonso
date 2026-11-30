# AI review panel: journeys and notification-copy (2026-11-30)

This content is **AI-reviewed** (owner decision, 2026-11-29): two AI reviewers from different providers read every learner-facing line, journeys in their own variety (Québec French, Spain Spanish). It is not native-reviewed.
Fix or answer every row, re-run until clean, then record the review on each journey (`review: { kind: "ai-panel", report, date }`) in the same PR.

Two reviewers, seed `20261106`: **Claude** `anthropic/claude-sonnet-5.5` (served by Anthropic) and **Mistral** `mistralai/mistral-large-4-0` (served by Mistral).
Items: 41 French, 41 Spanish. Cost: US$0.33 (OpenRouter's reported cost, or under BYOK, where it reports $0, the tokens at the model's list price).

| Outcome | Items |
| --- | --- |
| Both say defect | 3 |
| Disagree | 14 |
| Both ok | 65 |
| No usable verdict from one reviewer | 0 |

## Defects per category

| Category | Both | Claude only | Mistral only |
| --- | --- | --- | --- |
| grammar | 3 | 1 | 0 |
| other | 0 | 2 | 0 |
| naturalness | 0 | 7 | 3 |
| regional | 0 | 1 | 0 |

## Both say defect

| Item | Claude | Mistral |
| --- | --- | --- |
| `fr:notification:rehearsal.body.days` | grammar (0.45): The French drops the possessive "Your" and starts with a bare {kind}, which can be ungrammatical depending on the noun (needs an article/possessive, e.g. "Ton examen"). Fix: Ton {kind} est dans {days} jours. Envie de 5 minutes d'entraînement ? | grammar (0.85): Missing determiner/article before {kind}; a bare common noun cannot be the grammatical subject of 'est' in French (e.g., 'Examen est dans 3 jours' is ungrammatical). Fix: Rappel : {kind} dans {days} jours. Envie de 5 minutes d'entraînement ? |
| `fr:notification:rehearsal.body.tomorrow` | grammar (0.45): The possessive "Your" is dropped, leaving a bare {kind} without determiner. Fix: Ton {kind} est demain. Un petit entraînement, si tu veux. | grammar (0.85): Missing determiner/article before {kind}; a bare common noun cannot be the grammatical subject of 'est' in French. Fix: Rappel : {kind} demain. Un petit entraînement, si tu veux. |
| `fr:notification:rehearsal.body.today` | grammar (0.45): The possessive "Your" is dropped, leaving a bare {kind} without determiner. Fix: Ton {kind} est aujourd'hui. Voici un échauffement de 2 minutes, si tu veux. | grammar (0.85): Missing determiner/article before {kind}; a bare common noun cannot be the grammatical subject of 'est' in French. Fix: Aujourd'hui : {kind}. Voici un échauffement de 2 minutes, si tu veux. |

## Disagreements (for the owner)

| Item | Says defect | Problem and fix |
| --- | --- | --- |
| `fr:journey:quebec-move/firstday` | Claude | other (0.6): The meaning line for the lunch phrase states a fact about the language system ('in Québec, dîner is lunch'), which is a rule/system statement not allowed in these lines. Fix: Ask the lunch break time. |
| `fr:notification:streak.body.noFreeze` | Claude | naturalness (0.4): "ouverte" and "la prolonge" are unnatural for a streak (série); French would say it's still possible to keep it going, and "prolonger" is stiff. Fix: Tu peux encore la sauver aujourd'hui. Une courte leçon suffit pour la continuer. |
| `fr:notification:streak.body.oneFreeze` | Claude | naturalness (0.35): "ouverte" for a streak is calqued from English "open"; "{freezes} protection" with a numeral also reads awkwardly. Fix: Tu peux encore la sauver aujourd'hui. Une courte leçon suffit. Tu as {freezes} protection de série si tu préfères te reposer. |
| `fr:notification:streak.body.freezes` | Claude | naturalness (0.35): "ouverte" for a streak is calqued from English "open"; "la prolonge" is stiff. Fix: Tu peux encore la sauver aujourd'hui. Une courte leçon suffit. Tu as {freezes} protections de série si tu préfères te reposer. |
| `fr:notification:hearts.title` | Claude | naturalness (0.4): "Un cœur est de retour" is a stiff calque; a native would say that a heart is back with "Un cœur t'attend" or "Un cœur est revenu". Fix: Un cœur est revenu |
| `fr:notification:friends.nudge.body` | Claude | grammar (0.25): The English "their day" refers to the friend, but "lui ferait plaisir" is ambiguous in a tu-register message; it also reads oddly after a title about the friend cheering you on. It is acceptable, but "ferait plaisir" loses "make their day". Fix: Une petite leçon aujourd'hui lui ferait très plaisir. |
| `fr:notification:product.support.body` | Claude | naturalness (0.35): "dans l'aide" is a weak rendering of "in Help" (the app's Help section). Without capitalisation or a clearer reference it reads as vague, and it is missing final punctuation. Fix: Tu as une réponse dans l'Aide. |
| `fr:notification:kinds` | Claude | naturalness (0.4): For "housing" the English is "meeting with the landlord", but the French "échange avec le propriétaire" is vaguer than "rendez-vous/entretien". Also "Ta conversation" is fine, but the "échange" wording is unnatural for a scheduled event. Fix: Ton rendez-vous avec le propriétaire |
| `fr:notification:weaknessCategories` | Claude | naturalness (0.55): "les verbes à particule" is a calque of English phrasal verbs; French has no such category, so it is meaningless to French learners. Also, entries start with lowercase articles, which is fine mid-sentence but wrong at the start of the example sentence "<phrase> is tomorrow". Fix: Replace the phrasal-verbs category with something French-relevant (e.g. les verbes pronominaux), or drop it for French. |
| `es:journey:spain-job/firstday` | Claude | other (0.4): The key phrase '¿Puedes enseñármelo, por favor?' (show me it) has no matching exchange and no clear object; it does not fit the core exchanges and is odd without a referent (masculine 'lo'). Fix: Replace it with a phrase that fits an exchange, e.g. '¿Puedes enseñarme dónde está el baño, por favor?' or '¿Puedes repetir, por favor?' (the fast-welcome hard moment requires a phrase to ask for repetition). |
| `es:notification:rehearsal.body.tomorrow` | Claude | regional (0.6): "si te apetece" is characteristic of Spain; in Latin America "apetecer" is rarely used and sounds peninsular. Fix: Un rato corto de práctica, si quieres. |
| `es:notification:friends.gift.title` | Mistral | naturalness (0.85): 'Protección de racha' is not the natural term for the 'streak freeze' feature; Spanish uses 'congelador de racha'. Fix: Congelador de racha |
| `es:notification:friends.gift.body` | Mistral | naturalness (0.85): 'protección de racha' does not convey 'streak freeze'; the standard term is 'congelador de racha'. Fix: Un amigo te ha enviado un congelador de racha. |
| `es:notification:weaknessCategories` | Mistral | naturalness (0.9): 'el pasado' means 'the past' (time), not 'the past tense' (should be 'el pretérito' or 'el tiempo pasado'), and 'los phrasal verbs' is an English loan that should be 'los verbos frasales' in Latin American Spanish. Fix: past-tense \| the past tense \| el pretérito (or el tiempo pasado) phrasal-verbs \| phrasal verbs \| los verbos frasales |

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

## Answers (owner decision 2026-11-30: apply 9, keep 5; 3 false positives)

Re-running the panel rewrites this file from the new verdicts, so copy any row still flagged back into this section.

| Item | Outcome | Reason |
| --- | --- | --- |
| `fr:notification:rehearsal.body.days` / `.tomorrow` / `.today` | Kept (false positive) | `{kind}` carries its own possessive and capital ("Ton entretien", "Ta réunion"), so the sentence reads "Ton entretien est demain." The comment at the top of `tests/fixtures/notification-copy.json` says so. |
| `fr:journey:quebec-move/firstday` | Fixed | Meaning line now "Ask when the lunch break is." (no language rule); the French phrase is unchanged. |
| `fr:notification:streak.body.noFreeze` | Fixed | "Tu peux encore la sauver aujourd'hui. Une courte leçon suffit pour la continuer." |
| `fr:notification:streak.body.oneFreeze` | Fixed | "Tu peux encore la sauver aujourd'hui. Une courte leçon suffit. Tu as {freezes} protection de série si tu préfères te reposer." |
| `fr:notification:streak.body.freezes` | Fixed | "Tu peux encore la sauver aujourd'hui. Une courte leçon suffit. Tu as {freezes} protections de série si tu préfères te reposer." |
| `fr:notification:hearts.title` | Kept | "Un cœur est de retour" is natural French; the owner kept it. |
| `fr:notification:friends.nudge.body` | Kept | Clear in context ("lui ferait plaisir" refers to the friend); the reviewer itself rated it acceptable. |
| `fr:notification:product.support.body` | Fixed | "Tu as une réponse dans l'Aide." (capital A, final period). |
| `fr:notification:kinds` | Fixed | housing is now "Ton rendez-vous avec le propriétaire" (also in `tests/fixtures/rehearsal-reminder-copy.json`, which a test holds equal). |
| `fr:notification:weaknessCategories` | Kept | "verbes à particule" is the standard French term for English phrasal verbs. |
| `es:journey:spain-job/firstday` | Fixed | "¿Puedes enseñármelo, por favor?" replaced by "¿Puedes repetir, por favor?" ("Ask them to say it again."), which fits the "A fast welcome" hard moment and is not already a phrase in that step. |
| `es:notification:rehearsal.body.tomorrow` | Fixed | "si te apetece" is now "si quieres" (also in the seven ES reminder bodies in `tests/fixtures/rehearsal-reminder-copy.json`, kept equal). |
| `es:notification:friends.gift.title` / `.body` | Kept | "congelador" means a fridge freezer, so "congelador de racha" would mislead; "protección de racha" stays. |
| `es:notification:weaknessCategories` | Fixed (past tense only) | "el pasado" is now "el tiempo pasado"; "los phrasal verbs" is kept. |

Side effect of the housing fix: "Ton rendez-vous avec le propriétaire est aujourd'hui. Voici un échauffement de 2 minutes, si tu veux." came to 101 characters, one over the 100-character lock-screen limit (`rules.maxBodyLength`). The French "today" body now reads "{kind} est aujourd'hui. Un échauffement de 2 minutes, si tu veux." for every kind (it matches the "tomorrow" pattern "Un petit entraînement, si tu veux.").
