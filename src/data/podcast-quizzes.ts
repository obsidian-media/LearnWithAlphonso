/**
 * Authored quiz questions for the live podcast episodes.
 *
 * Source of truth for the seed in supabase/migrations/*_podcast_quiz.sql, which scripts/gen-podcast-quiz-migration.ts
 * generates from this file (a test fails when the two drift).
 *
 * Rules every question follows:
 *  - Answerable from the AUDIO alone: it asks about what the host said, never about a title, a caption or the screen.
 *  - Written in the episode's own language, at the episode's level.
 *  - `evidence` is a verbatim excerpt of the published transcript that settles the answer. It is a checked-in snapshot,
 *    so CI can ground each question without a database read. It is never sent to a client or stored in the database.
 *  - Episodes are keyed by (course, folder slug, episode slug) because episode ids are random per database.
 */
export type PodcastQuizQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  answerIndex: number;
  evidence: string;
};

export type PodcastQuiz = {
  course: "en" | "fr" | "es";
  folder: string;
  slug: string;
  questions: PodcastQuizQuestion[];
};

function q(
  prompt: string,
  choices: string[],
  answerIndex: number,
  evidence: string,
): Omit<PodcastQuizQuestion, "id"> {
  return { prompt, choices, answerIndex, evidence };
}

function quiz(
  course: PodcastQuiz["course"],
  folder: string,
  slug: string,
  questions: Omit<PodcastQuizQuestion, "id">[],
): PodcastQuiz {
  return { course, folder, slug, questions: questions.map((x, i) => ({ id: `q${i + 1}`, ...x })) };
}

export const PODCAST_QUIZZES: PodcastQuiz[] = [
  quiz("en", "a1", "ordering-coffee-v2", [
    q(
      'What does "I\'d like" tell the person you are talking to?',
      [
        "That you are ordering for someone else",
        "That you are asking politely",
        "That you are not sure what you want",
      ],
      1,
      '"I\'d like" is the polite way to ask for something.',
    ),
    q(
      "Which three size words does the host teach?",
      ["Small, medium, large", "Small, regular, extra large", "Regular, large, extra large"],
      0,
      "Small. Medium. Large.",
    ),
    q(
      'What does the host say about the word "without"?',
      ["It means extra", "It means small", "It means no"],
      2,
      'The word "without" means no.',
    ),
    q(
      "In the first conversation, what does the customer order?",
      ["A large coffee without milk", "A small coffee with milk", "A medium tea with milk"],
      1,
      "I'd like a small coffee with milk, please.",
    ),
    q(
      "In the first conversation, how much is the coffee?",
      ["Two dollars fifty", "Four dollars", "Three dollars fifty"],
      2,
      "That's three dollars fifty.",
    ),
    q(
      'When do you say "Here you are"?',
      ["When you give someone money", "When you say hello", "When you leave the cafe"],
      0,
      "You say this when you give someone money, or anything else.",
    ),
    q(
      'What does "That\'s all" mean?',
      ["You want more coffee", "You do not understand", "You are finished ordering"],
      2,
      "It means you are finished ordering.",
    ),
  ]),
  quiz("en", "b1", "why-phones-are-addictive-v2", [
    q(
      "Which chemical does the host connect with motivation and reward?",
      ["Dopamine", "Caffeine", "Insulin"],
      0,
      "Dopamine is often connected with motivation and reward.",
    ),
    q(
      'What does "variable reward" mean?',
      [
        "You always get the same reward",
        "The reward is not always the same",
        "You pay money to get a reward",
      ],
      1,
      "The reward is not always the same.",
    ),
    q(
      "Why are short videos so hard to stop watching?",
      [
        "They are always about interesting topics",
        "They need a decision before each one",
        "There is almost no stopping point",
      ],
      2,
      "There is almost no stopping point.",
    ),
    q(
      "Does using your phone a lot automatically mean you have a medical addiction?",
      ["Yes, always", "No, it can simply be a strong habit", "Only if you use it at night"],
      1,
      "…it is simply a strong habit.",
    ),
    q(
      "Which simple first step does the host suggest?",
      ["Throw your phone away", "Buy a second phone", "Turn off unnecessary notifications"],
      2,
      "Turn off unnecessary notifications.",
    ),
    q(
      'What does "on purpose" mean in this episode?',
      ["By accident", "Because you decided to do something", "Very quickly"],
      1,
      "Because you decided to do something.",
    ),
    q(
      "What does the host say your phone is?",
      ["A tool", "A distraction", "A habit"],
      0,
      "your phone is a tool.",
    ),
  ]),
  quiz("en", "c1", "does-money-buy-happiness-v2", [
    q(
      "Once your basic needs are covered, what happens to the happiness each extra dollar buys?",
      ["It buys more and more", "It buys the same amount", "It buys less and less"],
      2,
      "each additional dollar buys less and less happiness.",
    ),
    q(
      "What do economists call this pattern?",
      ["Diminishing returns", "The hedonic treadmill", "Supply and demand"],
      0,
      "Economists call this diminishing returns",
    ),
    q(
      "Why does a colleague's bonus make your own raise feel smaller?",
      [
        "You spent your raise on something else",
        "Your reference point changed, not your situation",
        "Your colleague is simply better at their job",
      ],
      1,
      "Nothing about your situation changed. Only your reference point did.",
    ),
    q(
      "Which kind of spending tends to create more lasting satisfaction?",
      ["Spending on things", "Spending on experiences", "Spending it as soon as it arrives"],
      1,
      "Spending on experiences tends to create more lasting satisfaction",
    ),
    q(
      "What does the host say consistently outperforms spending the same money on a possession?",
      ["A bigger house", "Paying off every debt", "Paying to get your time back"],
      2,
      "And spending money to buy back your own time — paying someone to do a task you dread, so you get an evening back — consistently outperforms spending the same money on a possession.",
    ),
    q(
      'According to the host, which question is better than "does money make you happy"?',
      [
        "What is this money actually buying me?",
        "How can I earn more than my colleagues?",
        "Why do I never have enough?",
      ],
      0,
      '"what is this money actually buying me?"',
    ),
    q(
      "In the vocabulary section, what is the hedonic treadmill?",
      [
        "A habit of spending more as you earn more",
        "Quickly returning to a stable level of happiness despite big changes",
        "The point where extra income stops mattering",
      ],
      1,
      "The tendency to quickly return to a stable level of happiness despite major positive or negative changes.",
    ),
  ]),
  quiz("en", "c1", "why-cant-we-focus-v2", [
    q(
      "What do researchers call it when part of your mind stays on the last task?",
      ["Attention residue", "Memory loss", "Task fatigue"],
      0,
      "Researchers call it attention residue.",
    ),
    q(
      "According to the host, what is your brain really doing when you multitask?",
      [
        "Doing two things at exactly the same time",
        "Switching rapidly, and each switch has a cost",
        "Keeping both tasks in memory equally",
      ],
      1,
      "It's switching between them, rapidly, and each switch has a cost.",
    ),
    q(
      "Why is the fight for your attention not a fair one?",
      [
        "Notifications on most phones are switched off by default",
        "Most apps are designed to help you rest and switch off",
        "Every app competes for your attention, and teams work to keep you looking",
      ],
      2,
      "Every app on it is competing for the same limited resource — your attention.",
    ),
    q(
      "What does the host compare attention to?",
      ["A muscle", "A map", "A lamp"],
      0,
      "Attention behaves a lot like a muscle.",
    ),
    q(
      "Where should you put your phone while you work?",
      ["Face down on the desk", "In another room", "In your pocket"],
      1,
      "Put the phone in another room, not just face down",
    ),
    q(
      "Which work block does the host say beats three scattered hours?",
      [
        "Ten minutes between messages",
        "Three hours with the phone beside you",
        "Twenty-five uninterrupted minutes",
      ],
      2,
      "Twenty-five uninterrupted minutes beats three scattered hours.",
    ),
    q(
      "Why does the host say your phone keeps interrupting you?",
      [
        "It is the business model, not an accident",
        "It is designed to help you focus",
        "You switched off the sound too late",
      ],
      0,
      "That's not an accident. It's the business model.",
    ),
  ]),
  quiz("en", "c1", "why-time-feels-faster-v2", [
    q(
      "For a five-year-old, one year is what part of everything they have experienced?",
      ["One-tenth", "One-fifth", "One-half"],
      1,
      "one-fifth of everything you've experienced.",
    ),
    q(
      "Which second explanation does the host say may be even more relevant?",
      ["Sleeping less as we age", "Having more things to do", "Memory"],
      2,
      "another explanation that may be even more relevant: memory.",
    ),
    q(
      "Why do you remember a day of travel more clearly than an ordinary Tuesday?",
      [
        "Your brain pays attention to things that stand out",
        "You usually sleep less the night before a trip",
        "Travel days actually last longer than other days",
      ],
      0,
      "your brain pays attention to things that stand out",
    ),
    q(
      "What benefit of routine does the host mention?",
      [
        "It makes weekends feel longer",
        "It saves mental energy",
        "It helps us remember each day more clearly",
      ],
      1,
      "Routine saves mental energy",
    ),
    q(
      "What is the trade-off when your days become very similar?",
      ["You make worse decisions", "You have less free time", "Fewer moments stand out in memory"],
      2,
      "fewer moments stand out in memory.",
    ),
    q(
      "What does the host suggest we do now and then?",
      ["Make our lives unfamiliar", "Move to another country", "Plan every minute of the week"],
      0,
      "It's to occasionally make it unfamiliar",
    ),
    q(
      "How can five minutes in a dentist's waiting room feel?",
      ["Very short", "Incredibly long", "Slightly longer than usual"],
      1,
      "Five minutes can feel incredibly long.",
    ),
  ]),
  quiz("en", "c1", "why-changing-minds-is-hard-v2", [
    q(
      "Why can admitting you are wrong feel personal?",
      [
        "Beliefs are connected to our identity",
        "Other people judge us harshly",
        "We prefer to follow the majority",
      ],
      0,
      "They're connected to our identity.",
    ),
    q(
      "What is confirmation bias?",
      [
        "Trusting information more when it comes from people we like",
        "Noticing and remembering information that supports what we already believe",
        "Questioning information that supports what we already believe",
      ],
      1,
      "we notice and remember information that supports what we already believe.",
    ),
    q(
      "What is the difference between consistency and stubbornness?",
      [
        "There is no difference",
        "Stubbornness means changing your mind too often",
        "Stubbornness means refusing to update even when new evidence appears",
      ],
      2,
      "stubbornness means refusing to update them even when new evidence appears.",
    ),
    q(
      "What does intellectual humility mean?",
      ['Being able to say "I might be wrong"', "Having no opinions", "Never arguing"],
      0,
      'And intellectual humility means being able to say: "I might be wrong."',
    ),
    q(
      "Which useful question does the host suggest asking yourself?",
      [
        "How can I prove them wrong?",
        "What evidence would actually change my mind?",
        "Who else agrees with me?",
      ],
      1,
      "what evidence would actually change my mind?",
    ),
    q(
      "What happens once you stop treating mistakes as threats to your identity?",
      [
        "You argue more",
        "You learn more slowly",
        "You become easier to teach and you learn faster",
      ],
      2,
      "you become easier to teach, and you learn faster.",
    ),
    q(
      "Why do people keep investing in something when the evidence is not encouraging?",
      [
        "Changing direction means admitting a mistake",
        "It always works in the end",
        "They haven't noticed the evidence yet",
      ],
      0,
      "changing direction means admitting a mistake.",
    ),
  ]),
  quiz("en", "c1", "why-we-procrastinate-v2", [
    q(
      "According to researchers, procrastination is mainly about managing what?",
      ["Time", "A feeling", "A habit"],
      1,
      "It's about managing a feeling.",
    ),
    q(
      "What is present bias?",
      [
        "Valuing future benefits more than immediate relief",
        "Ignoring all deadlines",
        "Valuing immediate relief far more than future benefit",
      ],
      2,
      "Humans are wired to value immediate relief far more than future benefit",
    ),
    q(
      "Why does avoidance feel so effective?",
      [
        "It works in the short term, because the anxiety drops",
        "It gives you more time to prepare",
        "It makes the task easier later",
      ],
      0,
      "Avoidance actually works, in the short term.",
    ),
    q(
      "What do guilt and shame tend to do?",
      [
        "Make you more disciplined",
        "Make the emotional discomfort bigger",
        "Make you more honest with yourself",
      ],
      1,
      "Guilt and shame tend to increase the very emotional discomfort",
    ),
    q(
      "What happens to people who forgive themselves for procrastinating?",
      [
        "They procrastinate more",
        "They stop working",
        "They procrastinate less on the next similar task",
      ],
      2,
      "people who forgive themselves for procrastinating once actually procrastinate less on the next similar task",
    ),
    q(
      "Which example of a tiny first step does the host give?",
      [
        "Open the document and write one sentence",
        "Finish the whole report today",
        "Clean your desk first",
      ],
      0,
      "open the document and write one sentence.",
    ),
    q(
      "How do we treat our future self, according to some researchers?",
      ["Like a coach", "Like a stranger", "Like a rival"],
      1,
      "We treat our future self like a stranger",
    ),
  ]),
  quiz("en", "c1", "why-everyone-looks-better-online-v2", [
    q(
      "What is social comparison?",
      [
        "Looking at photos of friends to see what they are doing",
        "Following celebrities because we want to be like them",
        "Using other people as the ruler for how well we are doing",
      ],
      2,
      "we borrow other people as the ruler instead. It's called social comparison",
    ),
    q(
      "What do sociologists call it when groups that used to stay separate are blended in one feed?",
      ["Context collapse", "Filter bubble", "Echo chamber"],
      0,
      "Sociologists call this context collapse.",
    ),
    q(
      "For which goal is the system behind the feed optimized?",
      ["Showing you your friends first", "Keeping you looking", "Keeping your data private"],
      1,
      "optimized for one goal: keep you looking.",
    ),
    q(
      "Which content tends to keep people looking longer?",
      [
        "Calm posts that avoid any strong feelings",
        "Updates from your closest friends and family",
        "Content that triggers a small emotional reaction",
      ],
      2,
      'content that triggers a small emotional reaction, admiration, envy, a flicker of "why not me," tends to keep people looking longer than content that doesn\'t.',
    ),
    q(
      "Why does the feed lack comparisons that make us feel better?",
      [
        "Nobody posts their worst week honestly",
        "Friends delete them",
        "Algorithms remove them by mistake",
      ],
      0,
      "Nobody posts their worst week captioned honestly.",
    ),
    q(
      "What can you actually choose, according to the host?",
      ["Who follows you", "Your comparison group", "The order of your feed"],
      1,
      "you can, in fact, choose your comparison group",
    ),
    q(
      "What does the host suggest doing with a small envious pull?",
      ["Unfollow everyone", "Compare yourself even harder", "Notice it and name it"],
      2,
      "Noticing the reaction in the moment, that small envious pull, and naming it instead of absorbing it silently.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-we-trust-our-gut-v2", [
    q(
      "What is a chess grandmaster's quick sense of the right move?",
      ["Pattern recognition", "Wishful thinking", "Natural talent"],
      0,
      "It's pattern recognition, built from thousands of repeated experiences",
    ),
    q(
      "How do gut feelings arrive?",
      [
        "With a label showing how reliable they are",
        "All wearing the same costume: total confidence",
        "Only when you are an expert",
      ],
      1,
      "They both arrive wearing the exact same costume: total confidence.",
    ),
    q(
      "What is the first question of the researchers' filter?",
      [
        "Would most people around me make the same choice here?",
        "Do I feel completely sure and confident about this?",
        "Have I had real, repeated practice here with fast feedback?",
      ],
      2,
      "is this a domain where I've had real, repeated practice with fast feedback?",
    ),
    q(
      "Which professional gets feedback on their instincts constantly?",
      ["A doctor", "A hiring manager", "A new graduate"],
      0,
      "A doctor gets feedback on their instincts constantly",
    ),
    q(
      "When does intuition become less reliable?",
      ["When you are relaxed", "When you are stressed, rushed, or upset", "When you are alone"],
      1,
      "Intuition gets louder and less reliable exactly when you're stressed, rushed, or upset",
    ),
    q(
      "How should you treat a strong gut feeling?",
      ["As a final verdict", "As something to ignore", "As a hypothesis"],
      2,
      "treat it as a hypothesis, not a verdict.",
    ),
    q(
      'What does "to jump to conclusions" mean?',
      [
        "To decide something too quickly, without enough evidence",
        "To ignore evidence on purpose",
        "To make a decision after long thought",
      ],
      0,
      "to decide something too quickly, without enough evidence.",
    ),
  ]),
  quiz("en", "why-we-love", "why-we-fall-for-the-same-type-v2", [
    q(
      "What do psychologists call the pattern formed in early childhood?",
      ["Attachment style", "Personality type", "Love language"],
      0,
      "something called attachment style, formed in early childhood",
    ),
    q(
      "When may an anxious attachment develop?",
      [
        "When care was always warm and steady",
        "When care was unpredictable",
        "When you had no childhood friends",
      ],
      1,
      "if care was unpredictable, sometimes warm, sometimes withdrawn, you may have developed an anxious attachment",
    ),
    q(
      "What does someone who leans avoidant tend to do?",
      ["Share every feeling immediately", "Avoid all relationships", "Keep people at arm's length"],
      2,
      "keeping people at arm's length.",
    ),
    q(
      "What is the familiarity trap?",
      [
        "Being drawn to what is familiar, because it registers as safe",
        "Choosing a partner who is similar to you",
        "Falling in love too quickly",
      ],
      0,
      "We're drawn to what's familiar",
    ),
    q(
      "Is attachment style fixed?",
      ["Yes, it never changes", "No, it can shift through new experience", "Only with a therapist"],
      1,
      "attachment style isn't fixed. It's a pattern that formed through experience, which means it can shift through new experience too",
    ),
    q(
      "Which quiet question does the host suggest asking?",
      [
        "Is this person good-looking?",
        "Do my friends like them?",
        "Is this excitement, or is this just recognition?",
      ],
      2,
      "is this excitement, or is this just recognition?",
    ),
    q(
      'What does "a red flag" mean?',
      [
        "An early warning sign that something is wrong",
        "A sign of strong attraction",
        "A reason to stay patient",
      ],
      0,
      "an early warning sign that something is wrong.",
    ),
  ]),
  quiz("fr", "a1", "au-cafe", [
    q(
      "Quelle expression est la façon polie de demander quelque chose ?",
      ["« Je voudrais »", "« Voilà »", "« Bonne journée »"],
      0,
      "« Je voudrais » est la façon polie de demander.",
    ),
    q(
      "Que veut dire « C'est tout » ?",
      ["Je n'ai pas compris", "Je ne veux rien d'autre", "Je voudrais un autre café"],
      1,
      "« C'est tout » veut dire que vous ne voulez rien d'autre.",
    ),
    q(
      "Dans la conversation, que commande le client ?",
      ["Un grand café sans sucre", "Un thé avec du lait", "Un petit café avec du lait"],
      2,
      "Je voudrais un petit café avec du lait, s'il vous plaît.",
    ),
    q(
      "Dans la conversation, combien coûte le café ?",
      ["Trois euros cinquante", "Deux euros", "Quatre euros"],
      0,
      "Ça fait trois euros cinquante.",
    ),
    q(
      "Quand dit-on « Voilà » ?",
      ["Quand on arrive", "Quand on donne l'argent", "Quand on dit au revoir"],
      1,
      "« Voilà » se dit quand vous donnez l'argent.",
    ),
    q(
      "Quelle est la quatrième phrase que l'on apprend ?",
      ["« Avec du lait »", "« Un petit café »", "« Sans sucre »"],
      2,
      "Quatrième phrase. « Sans sucre. »",
    ),
  ]),
  quiz("fr", "a2", "ma-journee", [
    q(
      "À quelle heure s'est-elle réveillée hier ?",
      ["À sept heures", "À huit heures", "À neuf heures"],
      0,
      "je me suis réveillée à sept heures.",
    ),
    q(
      "Comment est-elle allée au travail hier ?",
      ["À pied", "En bus", "En voiture"],
      1,
      "je suis partie au travail en bus.",
    ),
    q(
      "Combien de temps a duré le trajet ?",
      ["Dix minutes", "Une heure", "Vingt minutes"],
      2,
      "Le trajet a duré vingt minutes.",
    ),
    q(
      "Qu'a-t-elle pris à midi ?",
      ["Une soupe et une salade", "Un sandwich", "Du pain avec du beurre"],
      0,
      "J'ai pris une soupe et une salade.",
    ),
    q(
      "À qui a-t-elle téléphoné le soir ?",
      ["À sa mère", "À sa sœur", "À une collègue"],
      1,
      "j'ai téléphoné à ma sœur.",
    ),
    q(
      "Pourquoi n'a-t-elle pas vu la fin du film ?",
      ["Elle est partie", "Il y avait trop de bruit", "Elle s'est endormie"],
      2,
      "je me suis endormie avant la fin.",
    ),
    q(
      "Quel mot la narratrice présente-t-elle comme très utile pour raconter ?",
      ["« Ensuite »", "« Demain »", "« Toujours »"],
      0,
      "« Ensuite » est un mot très utile pour raconter.",
    ),
  ]),
  quiz("fr", "b1", "chercher-un-appartement", [
    q(
      "Combien voulait-il payer par mois au début ?",
      ["Six cent cinquante euros", "Sept cents euros", "Huit cents euros"],
      1,
      "pour sept cents euros par mois.",
    ),
    q(
      "Quelle est la première difficulté ?",
      ["La concurrence", "Les voisins", "Le prix"],
      2,
      "La première difficulté, c'est le prix.",
    ),
    q(
      "Combien de personnes attendaient devant la porte ?",
      ["Quinze", "Cinq", "Cinquante"],
      0,
      "Il y avait quinze personnes devant la porte",
    ),
    q(
      "Pourquoi n'a-t-il pas eu l'appartement magnifique ?",
      ["Il était trop cher", "Il n'avait rien apporté pour son dossier", "Il est arrivé trop tard"],
      1,
      "Moi, je n'avais rien apporté",
    ),
    q(
      "Comment cherche-t-il maintenant ?",
      [
        "Il regarde les annonces le week-end et écrit un e-mail",
        "Il passe dans les agences une fois par semaine et attend",
        "Il regarde les annonces chaque matin et téléphone tout de suite",
      ],
      2,
      "je regarde les nouvelles annonces chaque matin, et je téléphone tout de suite.",
    ),
    q(
      "Comment est l'appartement qu'il a trouvé ?",
      [
        "Petit, calme, avec un balcon",
        "Grand et lumineux, au centre-ville",
        "Moderne, avec deux chambres",
      ],
      0,
      "un petit appartement calme, avec un balcon, pour six cent cinquante euros.",
    ),
    q(
      "Quel est son conseil avant la première visite ?",
      ["Visiter dix appartements", "Préparer son dossier", "Demander un prix plus bas"],
      1,
      "préparez votre dossier avant la première visite",
    ),
  ]),
  quiz("es", "a1", "en-la-cafeteria", [
    q(
      "¿Qué expresión es la forma amable de pedir algo?",
      ['"Quisiera"', '"Aquí tiene"', '"Eso es todo"'],
      0,
      '"Quisiera" es la forma amable de pedir algo.',
    ),
    q(
      '¿Qué quiere decir "Eso es todo"?',
      ["No entiendo", "Ya no quieres nada más", "Quiero otro café"],
      1,
      '"Eso es todo" quiere decir que ya no quieres nada más.',
    ),
    q(
      "En la conversación, ¿qué pide el cliente?",
      ["Un café grande sin azúcar", "Un café pequeño sin leche", "Un café pequeño con leche"],
      2,
      "Quisiera un café pequeño con leche, por favor.",
    ),
    q(
      "En la conversación, ¿cuánto cuesta el café?",
      ["Tres dólares con cincuenta", "Dos dólares", "Cuatro dólares"],
      0,
      "Son tres dólares con cincuenta.",
    ),
    q(
      '¿Cuándo se dice "Aquí tiene"?',
      ["Cuando llegas", "Cuando entregas el dinero", "Cuando te despides"],
      1,
      '"Aquí tiene" se dice cuando entregas el dinero.',
    ),
    q(
      "¿Cuál es la cuarta frase que se practica?",
      ['"Con leche"', '"Un café pequeño"', '"Sin azúcar"'],
      2,
      'Cuarta frase. "Sin azúcar."',
    ),
  ]),
  quiz("es", "a2", "mi-fin-de-semana", [
    q(
      "¿A qué hora se levantó el sábado?",
      ["A las nueve", "A las siete", "A las once"],
      0,
      "El sábado me levanté tarde, a las nueve.",
    ),
    q(
      "¿Con quién fue al mercado?",
      ["Con su mamá", "Con su hermana", "Con una amiga"],
      1,
      "A las once fui al mercado con mi hermana.",
    ),
    q(
      "¿Qué compraron en el mercado?",
      ["Pan y pescado", "Ropa y zapatos", "Frutas, verduras y un poco de queso"],
      2,
      "Compramos frutas, verduras y un poco de queso.",
    ),
    q(
      "¿Qué pidió ella en el restaurante?",
      ["Una sopa y una ensalada", "Pescado", "Una pizza"],
      0,
      "Yo pedí una sopa y una ensalada",
    ),
    q(
      "¿A quién llamó por teléfono?",
      ["A su hermana", "A su mamá", "A su jefe"],
      1,
      "Luego llamé a mi mamá por teléfono",
    ),
    q(
      "¿Qué hizo el domingo?",
      [
        "Fue al parque todo el día y volvió a casa muy tarde",
        "Limpió la casa y después preparó la comida de la semana",
        "Vio una película y se durmió antes del final",
      ],
      2,
      "Vi una película en casa, pero me dormí antes del final.",
    ),
    q(
      "¿Qué palabra útil para contar una historia presenta la locutora?",
      ['"Después"', '"Nunca"', '"Siempre"'],
      0,
      '"Después" es una palabra muy útil para contar una historia.',
    ),
  ]),
  quiz("es", "b1", "buscar-departamento", [
    q(
      "¿Cuánto quería pagar de alquiler al principio?",
      ["Seiscientos cincuenta dólares", "Setecientos dólares", "Mil dólares"],
      1,
      "por un alquiler de setecientos dólares al mes.",
    ),
    q(
      "¿Cuál es la primera dificultad?",
      ["La competencia", "Los vecinos", "El precio"],
      2,
      "La primera dificultad es el precio.",
    ),
    q(
      "¿Qué traía cada persona que esperaba en la puerta?",
      ["Una carpeta completa", "Un regalo", "Una llave"],
      0,
      "cada una traía su carpeta completa",
    ),
    q(
      "¿Cómo busca ahora?",
      [
        "Revisa los anuncios una vez por semana, normalmente el domingo",
        "Revisa los anuncios nuevos cada mañana y llama de inmediato",
        "Solo llama por teléfono por la noche, después del trabajo",
      ],
      1,
      "reviso los anuncios nuevos todas las mañanas y llamo de inmediato.",
    ),
    q(
      "¿A qué renunció para encontrar un departamento?",
      ["Al balcón", "A la luz", "Al centro"],
      2,
      "Renuncié al centro, pero elegí un barrio cerca de una estación del metro.",
    ),
    q(
      "¿Cuánto cuesta el departamento que encontró?",
      [
        "Seiscientos cincuenta dólares al mes",
        "Setecientos dólares al mes",
        "Quinientos dólares al mes",
      ],
      0,
      "con un balcón, por seiscientos cincuenta dólares al mes.",
    ),
    q(
      "¿Qué hace ahora en cada visita?",
      ["Toma fotos", "Hace preguntas", "Negocia el precio"],
      1,
      "en cada visita: hago preguntas.",
    ),
  ]),
];

/**
 * Quizzes for the five episodes drafted on 2026-11-17 (round 47). They are NOT in PODCAST_QUIZZES yet: that list is
 * "the live episodes" (podcast-quizzes.test.ts pins it to the 16 live on 2026-11-04) and its seed migration is already
 * applied. When the owner has synthesised and published these five, fold this array into PODCAST_QUIZZES and move the
 * five slugs into LIVE in the test. Until then they are seeded by their own migration, which is a no-op for any
 * episode that does not exist in the database.
 *
 * `evidence` is verbatim from the drafted transcripts in the Podcast workspace (kept outside this repo). The two
 * non-English quizzes are REVIEW-PENDING: the scripts need a native-speaker review before audio, and if the review
 * changes a sentence, re-check the question and its evidence against the new text.
 */
export const PODCAST_QUIZZES_R47: PodcastQuiz[] = [
  quiz("en", "c1", "why-we-dread-small-talk", [
    q(
      "What does the host say is the first reason we dread small talk?",
      [
        "It is unscripted and the stakes feel strangely high",
        "The topics are too difficult to understand",
        "We never have anything to say",
      ],
      0,
      "We don't dread it because it's trivial. We dread it because it's unscripted and the stakes feel strangely high.",
    ),
    q(
      "In the liking gap studies, what did people underestimate?",
      [
        "How long the conversation lasted",
        "How much their partner liked them",
        "How interesting their story was",
      ],
      1,
      "people consistently underestimated how much their partner liked them.",
    ),
    q(
      "While you replay your last awkward sentence, what is the other person probably doing?",
      ["Enjoying the silence", "Thinking about work", "Doing the same thing as you"],
      2,
      "the other person was probably doing exactly the same thing. Both of you were busy judging yourselves",
    ),
    q(
      "Why does small talk feel like a negotiation?",
      [
        "Every sentence quietly asks how personal we are allowed to get",
        "Both people try to win the conversation",
        "Nobody wants to pay for the coffee",
      ],
      0,
      'Every sentence quietly asks, "How personal are we allowed to get?" Say too little, and you seem cold.',
    ),
    q(
      "What did most people predict before talking to a stranger?",
      ["That they would feel better", "That they would feel nothing", "That they would feel worse"],
      2,
      "Yet before the conversation, most of them predicted they'd feel worse.",
    ),
    q(
      "Which open question does the host suggest?",
      ["How was your weekend?", "What's keeping you busy these days?", "What do you do for fun?"],
      1,
      'A simple, open question, like "What\'s keeping you busy these days?", does most of the work',
    ),
    q(
      "What does the host say about a short silence?",
      [
        "It means the other person is bored",
        "You should fill it as quickly as you can",
        "It feels enormous inside but barely registers outside",
      ],
      2,
      "A short silence feels enormous from the inside, but from the outside it barely registers.",
    ),
  ]),
  quiz("en", "b1", "asking-for-directions", [
    q(
      "Why did the host need to ask a stranger for help?",
      ["She forgot the address", "Her phone battery died", "The train was late"],
      1,
      "My phone battery died, and I had no map.",
    ),
    q(
      "Which polite opening does the host recommend?",
      ["Excuse me, could you help me, please?", "Where is the station?", "Hello, I am lost."],
      0,
      'Say, "Excuse me, could you help me, please?"',
    ),
    q(
      "What did the woman say to do at the traffic lights?",
      ["Turn right", "Go straight", "Turn left"],
      2,
      "Then turn left at the traffic lights.",
    ),
    q(
      "Where was the station?",
      ["Opposite a pharmacy", "Next to a bank", "Between two shops"],
      1,
      "The station is on your right, next to a bank.",
    ),
    q(
      "What can you say when the answer is too fast?",
      ["Could you say that again, more slowly?", "Thank you, goodbye", "Where is the station?"],
      0,
      'Say, "Sorry, could you say that again, more slowly?"',
    ),
    q(
      "Why does the host repeat the answer in her own words?",
      [
        "It is faster than asking again",
        "It makes the other person laugh",
        "It shows you are listening and protects you from mistakes",
      ],
      2,
      "People like this, because it shows you are listening, and it protects you from mistakes.",
    ),
    q(
      "How late was the host when she arrived?",
      ["Thirty minutes", "Ten minutes", "Five minutes"],
      2,
      "I was only five minutes late, and my colleagues were very kind about it.",
    ),
  ]),
  quiz("en", "a2", "taking-the-train", [
    q(
      "Where did the host go last Saturday?",
      ["To a big city", "To a small town", "To the beach"],
      1,
      "Last Saturday, I went to a small town by train.",
    ),
    q(
      'What does "round trip" mean?',
      ["You go there and come back", "You stay in the town for a week", "You travel at night"],
      0,
      '"Round trip" means you go there and come back.',
    ),
    q(
      "How much was the ticket?",
      ["Fifteen dollars", "Ten dollars", "Twelve dollars"],
      2,
      "The ticket was twelve dollars.",
    ),
    q(
      "Which platform did the train leave from?",
      ["Platform three", "Platform two", "Platform five"],
      0,
      "The train leaves at nine fifteen, from platform three.",
    ),
    q(
      "How long did the journey take?",
      ["Two hours", "One hour", "Thirty minutes"],
      1,
      "The journey took one hour.",
    ),
    q(
      "What does the man next to her ask?",
      ["Is this train late?", "Where are you going?", "Is this seat free?"],
      2,
      'A man sat next to me and asked, "Is this seat free?"',
    ),
    q(
      "What time did they arrive?",
      ["Nine fifteen", "Eleven fifteen", "Ten fifteen"],
      2,
      "At ten fifteen, we arrived.",
    ),
  ]),
  quiz("fr", "b1", "rendre-un-article", [
    q(
      "Combien coûtait la veste ?",
      ["Soixante euros", "Quatre-vingt-dix euros", "Cent euros"],
      1,
      "Elle coûtait quatre-vingt-dix euros.",
    ),
    q(
      "Pourquoi la narratrice a-t-elle voulu rendre la veste ?",
      ["La couleur ne lui allait pas", "Elle était trop chère", "Elle était déchirée"],
      0,
      "j'ai compris que la couleur ne m'allait pas du tout.",
    ),
    q(
      "Quel document est le plus important, selon la narratrice ?",
      ["La carte d'identité", "La carte bancaire", "Le ticket de caisse"],
      2,
      "j'ai pris mon ticket de caisse. C'est le document le plus important, parce que sans ticket, le magasin n'est pas obligé de vous rembourser.",
    ),
    q(
      "Comment la narratrice est-elle restée avec la vendeuse ?",
      ["Impatiente et pressée", "Polie et claire", "Triste et silencieuse"],
      1,
      "Je suis restée polie et claire.",
    ),
    q(
      "Quelle question la vendeuse pose-t-elle ?",
      ["Remboursement ou échange", "Espèces ou carte", "Taille ou couleur"],
      0,
      "« Vous préférez un remboursement ou un échange ? »",
    ),
    q(
      "Qu'est-ce que la narratrice choisit finalement ?",
      ["Un échange", "Un bon d'achat", "Le remboursement"],
      2,
      "Finalement, j'ai choisi le remboursement, parce que je ne voulais plus acheter de veste.",
    ),
    q(
      "Combien de temps faut-il pour que l'argent arrive sur la carte ?",
      ["Un à deux jours", "Trois à cinq jours", "Deux semaines"],
      1,
      "l'argent arriverait sur ma carte dans trois à cinq jours.",
    ),
  ]),
  quiz("es", "b1", "un-paquete-que-no-llego", [
    q(
      "¿Qué compró la narradora por internet?",
      ["Un libro para su mamá", "Una mochila para su hermano", "Un reloj para ella"],
      1,
      "Era una mochila para mi hermano, y costó sesenta dólares.",
    ),
    q(
      "¿Cuánto costó el regalo?",
      ["Sesenta dólares", "Cincuenta dólares", "Setenta dólares"],
      0,
      "Era una mochila para mi hermano, y costó sesenta dólares.",
    ),
    q(
      "¿Qué descubrió con el número de seguimiento?",
      [
        "Que el paquete se perdió en el mar",
        "Que el paquete ya estaba en su casa",
        "Que el paquete estaba parado en un almacén",
      ],
      2,
      "el paquete estaba parado en un almacén desde hacía cuatro días.",
    ),
    q(
      "¿Cómo fue el mensaje que escribió a la tienda?",
      ["Largo y enojado", "Muy formal", "Breve y claro"],
      2,
      "escribí un mensaje a la tienda. Fui breve y clara.",
    ),
    q(
      "¿Qué hizo cuando no recibió respuesta?",
      ["Llamó por teléfono", "Fue a la tienda", "Pidió ayuda a su hermano"],
      0,
      "Como no recibí respuesta, llamé por teléfono.",
    ),
    q(
      "¿Qué opciones le ofreció la empleada?",
      [
        "Cambiar la mochila o pagar menos",
        "Esperar un poco más o cancelar el pedido",
        "Recibir un regalo o una disculpa",
      ],
      1,
      "Después me ofreció dos opciones: esperar un poco más, o cancelar el pedido y recibir mi dinero de vuelta.",
    ),
    q(
      "¿Cuándo llegó el paquete?",
      ["El sábado por la tarde", "El domingo", "El viernes por la mañana"],
      2,
      "el paquete llegó el viernes por la mañana, un día antes del cumpleaños.",
    ),
  ]),
];

/**
 * Quizzes for the 14 re-voiced English C1 episodes (round 48): seven from How Your Mind Fools You and seven from Why We
 * Love the Way We Love. Like PODCAST_QUIZZES_R47 they are NOT in PODCAST_QUIZZES (that list is "the live episodes" and
 * its seed migration is already applied); they are seeded by their own migration, which is a no-op for any episode
 * that does not exist in the database, so it must merge only after the 14 -v2 episodes are published.
 *
 * `evidence` is verbatim from the scripts in the Podcast workspace (kept outside this repo), which are exactly what is
 * spoken and published as the transcript.
 */
export const PODCAST_QUIZZES_R48: PodcastQuiz[] = [
  quiz("en", "mind-fools-you", "why-we-cant-take-our-own-advice-v2", [
    q(
      "What is Solomon's paradox?",
      [
        "Gaining wisdom from your own failures but never from anyone else's",
        "Judging other people's lives wisely while making a mess of your own",
        "Giving excellent advice that the people you advise rarely follow",
      ],
      1,
      "the biblical king who was famous for wise judgments about other people's lives, and reportedly made a mess of his own.",
    ),
    q(
      "Why does a friend's problem look clearer than your own?",
      [
        "You see it from a distance, without the emotions attached to it",
        "Friends tend to describe their problems in far simpler terms",
        "You have more experience of other situations",
      ],
      0,
      "When you look at someone else's problem, you see it from a distance. You're not flooded with the emotions attached to it",
    ),
    q(
      "When you are not personally involved, how do you naturally think?",
      [
        "In terms of the smallest practical details of the case",
        "In terms of what the person involved wants most right now",
        "In terms of broad principles",
      ],
      2,
      "When you're not personally involved, you naturally think in terms of broad principles",
    ),
    q(
      "What simple trick do researchers suggest?",
      [
        "Wait a few days and let the emotions settle before deciding anything",
        "Picture a friend facing the problem and ask what you'd advise",
        "Ask three different people to vote on the best way forward",
      ],
      1,
      "Imagine the problem is happening to a friend, not to you. Ask, what would I tell them to do?",
    ),
    q(
      "What is a sunk cost?",
      [
        "A hidden expense that only becomes visible after a project has ended",
        "A bill that keeps growing the longer a project stays unfinished",
        "Effort or money already spent that shouldn't steer what you do next",
      ],
      2,
      "Number two: sunk cost. This means time, money, or effort already spent, that shouldn't really affect a future decision, but often does.",
    ),
    q(
      'In the Learning Corner, what does "an exception to the rule" mean?',
      [
        "A case that does not follow the usual pattern",
        "A rule that people have stopped enforcing",
        "A special permission granted by someone in charge of the rules",
      ],
      0,
      "an exception to the rule. This means a case that doesn't follow the usual pattern.",
    ),
    q(
      "What does it mean to strip an argument down?",
      [
        "To weaken it by exposing its hidden assumptions",
        "To remove extra detail and get to the simple core",
        "To state it again more slowly so that everyone can follow it",
      ],
      1,
      "to strip something down. This means to remove extra detail and get to the simple core of something.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-first-impressions-stick-v2", [
    q(
      "What is anchoring?",
      [
        "Remembering a person's name because you met them in a memorable place",
        "Staying loyal to an old opinion for the sake of consistency",
        "Whatever you learn first becomes the frame everything else is measured against",
      ],
      2,
      "it becomes the frame everything else gets measured against.",
    ),
    q(
      "How quickly do people form impressions of a stranger?",
      [
        "After roughly half a minute of eye contact and small talk",
        "In under a tenth of a second",
        "Within the first minute, once they hear the person speak",
      ],
      1,
      "people form impressions of a stranger's competence and trustworthiness in under a tenth of a second, just from a glance at their face.",
    ),
    q(
      "What happens once you have decided someone seems arrogant?",
      [
        "You notice what confirms it and explain away what doesn't",
        "You look for evidence that you may have misjudged them",
        "You treat them more politely than before",
      ],
      0,
      "you unconsciously start noticing the moments that confirm it, and quietly explaining away the moments that don't.",
    ),
    q(
      "According to researchers, what is the most effective tool against anchoring?",
      [
        "Building in a deliberate delay before you form a judgment",
        "Training yourself to ignore your first impression",
        "Asking friends for their honest opinion of the person",
      ],
      0,
      "The most effective tool researchers point to isn't willpower, it's a delay.",
    ),
    q(
      "Which question can loosen an old anchor?",
      [
        "What was the first thing I noticed about this person?",
        "Which of my early judgments about people have turned out wrong?",
        "If we met for the first time today, what would I think?",
      ],
      2,
      "if I had met this person for the first time today, instead of that first day, what would I think?",
    ),
    q(
      'In the Learning Corner, canceling three plans in a row is called "a red flag." What is a red flag?',
      [
        "A mild disagreement that should be settled calmly",
        "A warning sign that something is wrong",
        "A signal that it is safe to carry on as planned",
      ],
      1,
      "a red flag. This means a warning sign that something is wrong.",
    ),
    q(
      'What does "provisional" mean?',
      [
        "Prepared carefully and kept ready in advance",
        "Officially approved by the people in charge",
        "Temporary, and open to change later",
      ],
      2,
      "provisional. This means temporary, and open to change later.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-we-lie-to-ourselves-v2", [
    q(
      "How does the host describe the brain in motivated reasoning?",
      [
        "A lawyer who already knows the verdict it wants",
        "A scientist testing each new theory",
        "A judge who hears both sides",
      ],
      0,
      "It's more like a lawyer who already knows the verdict it wants, and only afterward goes looking for arguments to support it.",
    ),
    q(
      "What is self-deception mainly about?",
      [
        "Protecting your reputation in front of other people",
        "Avoiding a difficult conversation with someone close to you",
        "Managing your own emotions",
      ],
      2,
      "It's about managing your own emotions. Believing you're doing fine protects you from the discomfort of admitting you're not.",
    ),
    q(
      "Why does the host call self-deception a kind of emotional insurance?",
      [
        "It guarantees that you will never have to face a bad decision",
        "It pays out when a decision fails and spares you the blame",
        "It feels free now but is expensive in the long run",
      ],
      2,
      "expensive in the long run, but it feels free in the moment you take it out.",
    ),
    q(
      "What benefit might a little self-deception bring?",
      [
        "It helps you notice your own mistakes sooner",
        "It can make you more resilient and more willing to try",
        "It makes colleagues and friends trust your decisions more",
      ],
      1,
      "believing you're slightly more capable than you objectively are can make you more resilient, more willing to try.",
    ),
    q(
      "Which sign of self-deception does the host describe?",
      [
        "You are defending a decision more than evaluating it",
        "You feel anxious before making almost every choice",
        "You keep asking different people to approve your plans",
      ],
      0,
      "notice when you're defending a decision more than you're evaluating it.",
    ),
    q(
      'What does "to weigh the evidence" mean?',
      [
        "To collect facts that support your view",
        "To carefully consider all the facts before deciding",
        "To ask other people which side is stronger",
      ],
      1,
      "to weigh the evidence. This means to carefully consider all the facts before deciding.",
    ),
    q(
      'In the Learning Corner, what does "to surface" mean?',
      [
        "For a hidden feeling or truth to become visible",
        "To feel better after a long period of stress",
        "To cover up a feeling with something more pleasant",
      ],
      0,
      "to surface. Used here to mean when a hidden truth or feeling finally becomes visible.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-groups-decide-worse-v2", [
    q(
      "Why do people stay quiet in a group decision?",
      [
        "They assume the leader has already considered every objection",
        "Speaking up risks looking difficult or simply wrong",
        "They are worried the meeting will run too long if they talk",
      ],
      1,
      "Speaking up against the direction the room seems to be heading risks looking difficult, overly negative, or simply wrong in front of people whose respect you want to keep.",
    ),
    q(
      "In a false consensus, why do people vote for the plan?",
      [
        "They have each studied the plan carefully on their own time",
        "They were told that a vote against it would be remembered",
        "They assume everyone else is convinced, from the silence around them",
      ],
      2,
      "they assumed, from the confident silence around them, that everyone else was convinced",
    ),
    q(
      "What second ingredient makes groupthink worse?",
      [
        "A strong, confident voice speaking early",
        "A tight deadline set by someone above you",
        "A meeting that includes far too many different people",
      ],
      0,
      "There's a second ingredient that makes it worse: a strong, early, confident voice.",
    ),
    q(
      "Why does assigning someone to argue the opposite case help?",
      [
        "It proves to everyone that the original plan was the stronger one",
        "It lets disagreement exist without feeling personal or risky",
        "It gives the leader a reason to end the meeting sooner",
      ],
      1,
      "it gives permission for disagreement to exist in the room without it feeling personal or risky.",
    ),
    q(
      "What second fix does the host suggest?",
      [
        "Ask for opinions in writing, in private, before the discussion",
        "Let the most senior person speak first",
        "End the meeting with a public vote so that everyone is accountable",
      ],
      0,
      "ask for opinions in writing, privately, before the group discussion starts.",
    ),
    q(
      'What does "to have a seat at the table" mean?',
      [
        "To be invited to a formal dinner with the leadership",
        "To take charge of the meeting and make the final decision",
        "To be included and have your view genuinely considered",
      ],
      2,
      "to have a seat at the table. This means to be included, and have your view genuinely considered.",
    ),
    q(
      'In the Learning Corner, what does "to sound backwards" mean?',
      [
        "To sound old-fashioned and out of date",
        "To describe events in the opposite order from how they happened",
        "To seem to contradict common sense or logic",
      ],
      2,
      "to sound backwards. This means to seem to contradict common sense or logic.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-criticism-stings-more-v2", [
    q(
      "In the example, which comment do you replay that night?",
      [
        "The kindest compliment, from the person you respect most",
        "The questions people asked at the end of the talk",
        "The one that said the talk felt a little long",
      ],
      2,
      "One person raises an eyebrow and says it felt a little long. Which comment do you replay in your head that night? For almost everyone, it's the eyebrow.",
    ),
    q(
      "Why did our brains evolve to weigh negative information heavily?",
      [
        "Missing a threat cost far more than missing an opportunity",
        "Praise was rare and so easy to forget",
        "Criticism helped early humans work in groups",
      ],
      0,
      "missing a threat was far more dangerous than missing an opportunity.",
    ),
    q(
      "According to the five-to-one ratio, what balances one negative interaction?",
      [
        "About eight or nine positive ones",
        "Roughly five positive ones",
        "Just one very strong positive one",
      ],
      1,
      "it can take roughly five positive interactions to emotionally balance out the weight of one negative one.",
    ),
    q(
      "Why can one piece of social criticism feel so heavy?",
      [
        "The brain stores criticism in a separate memory",
        "It triggers some of the same alarm systems as physical danger",
        "Most criticism turns out to be accurate",
      ],
      1,
      "Social criticism gets processed by some of the same alarm systems as physical danger",
    ),
    q(
      'What does the host mean by "loud, in your head, doesn\'t mean correct"?',
      [
        "A criticism can feel very intense without being accurate",
        "You should ignore every criticism you hear",
        "Praise is always more reliable than criticism, however mild",
      ],
      0,
      "separate the volume of a criticism from its accuracy. Loud, in your head, doesn't mean correct.",
    ),
    q(
      'What does "to raise an eyebrow" mean?',
      [
        "To greet someone with a quick, friendly expression",
        "To ask a pointed question in a polite, formal manner",
        "To show mild doubt or disapproval, often without a word",
      ],
      2,
      "to raise an eyebrow. This means to show mild surprise, doubt, or disapproval, often silently.",
    ),
    q(
      'In the Learning Corner, what does "to inflate something" mean?',
      [
        "To describe it in too much detail",
        "To make it seem bigger or better than it really is",
        "To hide it from other people",
      ],
      1,
      "to inflate something. This means to make something seem bigger or better than it really is.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-its-hard-to-say-no-v2", [
    q(
      "Why does the host say saying no feels so uncomfortable?",
      [
        "The brain reacts fast to the risk of disappointing people",
        "Most people were never taught to decline politely",
        "Saying no usually damages working relationships",
      ],
      0,
      "So your brain built in a strong, fast discomfort response specifically around the risk of disappointing people",
    ),
    q(
      "What does the host compare that discomfort to?",
      [
        "A tight knot in the stomach before a speech",
        "A built-in social smoke alarm",
        "A warning light on a car dashboard",
      ],
      1,
      "a kind of built-in social smoke alarm.",
    ),
    q(
      "What is the yes momentum effect?",
      [
        "Saying yes gives you a burst of energy that lasts all day",
        "People agree to things faster when others are watching them",
        "After several yeses, saying no feels like betraying the pattern",
      ],
      2,
      "Once you've said yes to someone once, or several times, saying no later starts to feel like a betrayal of the pattern you've already established",
    ),
    q(
      "Which phrase does the host suggest to remove the pressure of an instant answer?",
      [
        "I'll check and get back to you",
        "Maybe, but please ask me again later",
        "I'd love to, as long as nothing changes",
      ],
      0,
      "I'll check and get back to you removes the pressure of an instant social read",
    ),
    q(
      "What reframe does the host offer about saying yes?",
      [
        "Saying yes always strengthens a friendship",
        "A yes can easily be taken back once the situation changes",
        "Each unwanted yes is quietly a no to your own time",
      ],
      2,
      "every yes to something you don't actually want is quietly a no to something else, usually your own time, energy, or priorities",
    ),
    q(
      'What does "your standing" mean?',
      [
        "How confident you feel when speaking in public",
        "Your reputation or position within a group",
        "Your opinion about a decision that affects others",
      ],
      1,
      "your standing. This means your reputation or position within a group.",
    ),
    q(
      'In the Learning Corner, what does "to sit with something" mean?',
      [
        "To discuss it at length with someone you trust",
        "To think about an idea without rushing to react",
        "To postpone it indefinitely until it stops mattering",
      ],
      1,
      "to sit with something. This means to think about an idea for a while without rushing to react.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-we-fear-being-forgotten-v2", [
    q(
      "How does the host contrast being disliked with being forgotten?",
      [
        "Being disliked is rare, while being forgotten is almost universal",
        "Being disliked is loud and obvious, while being forgotten is silent",
        "Being disliked is private and hidden, while being forgotten is loud",
      ],
      1,
      "Being disliked is loud. It's an argument, a cold reaction, an obvious sign that something's wrong, and you usually know it the moment it happens. Being forgotten is silent. Nobody announces it.",
    ),
    q(
      "What is the need for significance?",
      [
        "A wish to be famous and widely recognized by strangers",
        "A wish to be liked by everyone you meet each day",
        "A wish to have mattered and left a trace of your existence",
      ],
      2,
      "a desire not just to be liked in this moment, but to have mattered, to leave some trace that your existence made a difference to someone, somewhere",
    ),
    q(
      "What does being disliked still confirm?",
      [
        "That you need to change how you behave",
        "That you existed and had an impact, even a negative one",
        "That the people who dislike you are wrong",
      ],
      1,
      "Being disliked still confirms you existed, you registered, you had an impact, even a negative one.",
    ),
    q(
      "Which ordinary habit does the host link to this fear?",
      [
        "Keeping old photos and saving text conversations",
        "Checking social media several times every hour",
        "Writing a long to-do list at the start of every week",
      ],
      0,
      "It's part of why people keep old photos, save text conversations, tell the same stories about themselves at parties.",
    ),
    q(
      "What reframe does the host offer about significance?",
      [
        "It comes from the real impact you had while you were present",
        "It comes from being remembered by as many people as possible for years",
        "It comes from avoiding mistakes in front of other people",
      ],
      0,
      "Significance was never really about being remembered by everyone, forever. It was about the actual, specific impact you had while you were present",
    ),
    q(
      'What is "a slow fade"?',
      [
        "A dramatic argument that ends a friendship",
        "A gradual improvement in how well people get along",
        "A gradual, quiet ending rather than a sudden one",
      ],
      2,
      "a slow fade. This means a gradual, quiet ending, rather than a sudden one.",
    ),
    q(
      'In the Learning Corner, what does "to leave a mark" mean?',
      [
        "To have a lasting influence on someone or something",
        "To damage something permanently, often by accident",
        "To sign your name on something to show it is yours",
      ],
      0,
      "to leave a mark. This means to have a lasting impact or influence on someone or something.",
    ),
  ]),
  quiz("en", "why-we-love", "what-a-red-flag-predicts-v2", [
    q(
      "What makes something a genuine red flag?",
      [
        "Any odd habit that irritates you in the first few weeks",
        "A habit that your closest friends openly dislike about a person",
        "A pattern that predicts how someone treats people when it takes real effort",
      ],
      2,
      "A genuine red flag isn't a single quirky behavior. It's a pattern that predicts how someone treats people when a relationship requires real effort, patience, or accountability.",
    ),
    q(
      "Which behavior may be the most reliable predictor of trouble?",
      [
        "How someone treats people who have no power over them",
        "How quickly someone replies to messages in the first month",
        "How closely someone's habits match your own routine",
      ],
      0,
      "how someone treats people who have no power over them.",
    ),
    q(
      "What happens in the halo effect?",
      [
        "We explain away behavior that contradicts our good impression",
        "We judge a person entirely by the worst moment we ever witnessed",
        "We copy the habits of the people we most admire",
      ],
      0,
      "once we decide someone is attractive or exciting, we unconsciously start explaining away behavior that contradicts that impression",
    ),
    q(
      "Why do many people avoid naming a red flag out loud?",
      [
        "They are afraid their friends will prove them wrong later",
        "They believe that naming a problem will make it worse",
        "It means admitting something might need to end or change",
      ],
      2,
      "Naming a red flag clearly, out loud, means admitting that something might need to end, or at least change.",
    ),
    q(
      "Which question does the host suggest asking?",
      [
        "How much time have I already invested in this person?",
        "What would I tell a friend describing this exact behavior?",
        "Would the people I admire approve of this partner?",
      ],
      1,
      "if a friend described this exact behavior to me, about their own relationship, what would I tell them?",
    ),
    q(
      'What does "to look the other way" mean?',
      [
        "To turn to a better alternative",
        "To deliberately ignore something you know is wrong",
        "To admit that you misjudged a situation from the start",
      ],
      1,
      "to look the other way. This means to deliberately ignore something you know is wrong.",
    ),
    q(
      'In the Learning Corner, what does "to hold someone accountable" mean?',
      [
        "To forgive them once they apologize",
        "To stay beside them in hard times",
        "To make someone responsible for their actions",
      ],
      2,
      "to hold someone accountable. This means to make someone responsible for their actions.",
    ),
  ]),
  quiz("en", "why-we-love", "why-silent-treatment-hurts-v2", [
    q(
      "What is stonewalling?",
      [
        "Withdrawing from a conflict and refusing to engage at all",
        "Raising your voice and repeating the same point until the other person gives in",
        "Agreeing to everything the other person says just to avoid a long fight",
      ],
      0,
      "one person emotionally and often physically withdrawing from a conflict, refusing to engage at all.",
    ),
    q(
      "What message does the other person usually receive?",
      [
        "That the argument has been forgotten and everything is fine again",
        "That you don't matter enough right now to even get a response",
        "That you are calmly thinking about how to make peace",
      ],
      1,
      "you don't matter enough right now to even get a response.",
    ),
    q(
      "What do brain imaging studies find about social exclusion?",
      [
        "It calms the nervous system and lowers stress levels over time",
        "It activates some of the same neural regions as physical pain",
        "It affects only people who are naturally shy or anxious",
      ],
      1,
      "social exclusion activates some of the same neural regions involved in processing physical pain.",
    ),
    q(
      "Why can stonewalling feel unbearable even compared with conflict?",
      [
        "There is nothing to solve once the other person has left",
        "It usually lasts for several days without any contact",
        "The person doing it almost always means to be cruel",
      ],
      0,
      "stonewalling gives you nothing. There's no problem you can actually solve, because the other person has left the interaction entirely",
    ),
    q(
      "What is often behind stonewalling?",
      [
        "A calm, deliberate decision to end the relationship",
        "A deliberate strategy to make the other person feel punished",
        "Being flooded, and withdrawing as a self-protective shutdown",
      ],
      2,
      "the person doing the stonewalling is often not trying to be cruel. Very often, they're flooded, exactly like episode three described, and withdrawing is their nervous system's version of the same self-protective shutdown.",
    ),
    q(
      'What does saying "I need fifteen minutes" turn the silence into?',
      [
        "A permanent decision to leave the conversation",
        "A polite way of ending the discussion for the day",
        "A visible, temporary pause",
      ],
      2,
      "That single sentence turns invisible, painful silence into a visible, temporary pause",
    ),
    q(
      'In the Learning Corner, what is "a verdict on something"?',
      [
        "A short, informal conversation about it afterwards",
        "A final judgment about its value or worth",
        "A formal complaint made to someone in authority",
      ],
      1,
      "a verdict on something. This means a final judgment about the value or worth of something.",
    ),
  ]),
  quiz("en", "why-we-love", "why-small-arguments-escalate-v2", [
    q(
      "What separated couples who stayed together from those who split?",
      [
        "How often they argued about money and household chores",
        "What happened in their bodies in the first few minutes",
        "How closely their interests and values matched",
      ],
      1,
      "They were separated by what happened physiologically in the first few minutes of a disagreement.",
    ),
    q(
      "What happens in the body during flooding?",
      [
        "Heart rate spikes and stress hormones rise",
        "Your breathing slows and you feel calm",
        "Your muscles relax and your mind clears",
      ],
      0,
      "heart rate spikes, stress hormones rise, and your nervous system starts treating your partner, in that moment, less like a partner and more like a threat to respond to.",
    ),
    q(
      "Why is an irrational fight usually not a character flaw?",
      [
        "Tiredness and hunger make almost everyone more irritable than usual",
        "Most people learned to argue this way from their parents",
        "Flooding makes the calm, reasoning part of the brain go quiet",
      ],
      2,
      "because the part of the brain responsible for calm reasoning is exactly the part that goes quiet under flooding.",
    ),
    q(
      "How long a break do researchers recommend?",
      [
        "Roughly five minutes, long enough to take a breath",
        "Until the following morning, once everyone has slept",
        "At least twenty minutes",
      ],
      2,
      "a genuine break of at least twenty minutes, long enough for heart rate and stress hormones to actually come back down",
    ),
    q(
      "What should go along with the break?",
      [
        "A firm promise that neither person will ever raise the topic again",
        "An agreement to return to the conversation when both are calm",
        "Silence, so that the other person feels the consequences",
      ],
      1,
      "with an explicit agreement to return to the conversation once both people are calm.",
    ),
    q(
      'What does "to feel heard" mean?',
      [
        "To be told clearly that you were right all along",
        "To feel that someone truly listens to and understands you",
        "To receive a great deal of advice from people around you",
      ],
      1,
      "to feel heard. This means to feel that someone is genuinely listening to and understanding you.",
    ),
    q(
      'In the Learning Corner, what does "to build something in" mean?',
      [
        "To include a habit as a regular part of a routine",
        "To hide a flaw inside a design so nobody notices it",
        "To rely on someone else to supply it when needed",
      ],
      0,
      "to build something in. This means to include a feature or habit as a regular part of a system or routine.",
    ),
  ]),
  quiz("en", "why-we-love", "why-small-moments-matter-more-v2", [
    q(
      "How did the researchers study real couples?",
      [
        "By asking each partner to describe the marriage in their own words",
        "By interviewing the friends and family who knew them best",
        "By watching how they behaved in ordinary, everyday moments",
      ],
      2,
      "not asking them about their relationship, but watching how they behaved together in ordinary, everyday moments",
    ),
    q(
      "What is a bid for connection?",
      [
        "A formal request to change something about the relationship",
        "An offer one partner makes to settle a disagreement quickly",
        "A small, easy-to-miss attempt to get someone's attention or support",
      ],
      2,
      "a bid for connection: a small, often easy-to-miss attempt to get another person's attention, interest, or support.",
    ),
    q(
      "Which is an example of a bid for connection?",
      [
        "Sighing after a long day",
        "Booking a surprise weekend away for the two of you",
        "Making a formal apology after a serious argument",
      ],
      0,
      "Someone sighs after a long day. Also a bid.",
    ),
    q(
      "What was one of the strongest predictors of whether a relationship lasted?",
      [
        "How rarely the couple argued",
        "How consistently a partner turns toward small bids",
        "How often the couple took holidays together each year",
      ],
      1,
      "how consistently a partner turns toward these tiny bids, instead of turning away or barely acknowledging them, was one of the strongest predictors of whether a relationship lasted.",
    ),
    q(
      "What matters most about turning toward a bid?",
      [
        "A big, emotional response that shows how much you care",
        "A perfect romantic gesture made at the right moment",
        "Consistency across many small moments, not intensity",
      ],
      2,
      "What matters isn't intensity. It's consistency",
    ),
    q(
      'What is "a grand gesture"?',
      [
        "A large, dramatic romantic action",
        "A calm evening that the two of you spend at home",
        "A hand movement used to emphasize a point in a speech",
      ],
      0,
      "a grand gesture. This means a large, dramatic romantic action.",
    ),
    q(
      'In the Learning Corner, what does "to erode" mean?',
      [
        "To become stronger as the years go by",
        "To gradually wear away or weaken over time",
        "To end suddenly, without any warning at all",
      ],
      1,
      "to erode. This means to gradually wear away or weaken over time.",
    ),
  ]),
  quiz("en", "why-we-love", "why-sorry-doesnt-always-fix-it-v2", [
    q(
      "How do researchers describe an apology?",
      [
        "A bundle of ingredients, and different people need different ones",
        "A single sentence whose meaning is the same for everybody who hears it",
        "A payment that settles a debt for a mistake",
      ],
      0,
      "an apology isn't really one single thing. It's closer to a small bundle of different ingredients",
    ),
    q(
      'Why can a genuine "I\'m sorry" still land as empty?',
      [
        "You said it too quietly for the other person to hear",
        "You offer the version that matters to you, but they need another",
        "You apologized for something that was someone else's fault",
      ],
      1,
      "If you're offering the version of an apology that matters most to you, and the other person needs a different one entirely",
    ),
    q(
      "Why can an apology offered too early fail?",
      [
        "It can be received as an attempt to end the discomfort quickly",
        "The other person has not yet noticed that anything went wrong",
        "It sounds too formal and rehearsed for a close relationship like yours",
      ],
      0,
      "It's received as an attempt to end the discomfort quickly, which, if we're honest, it sometimes is.",
    ),
    q(
      "What matters more than good intentions in an apology?",
      [
        "Offering a long, detailed explanation of your reasons",
        "Apologizing as soon as possible, before the mood changes",
        "Acknowledging the real impact",
      ],
      2,
      "Acknowledging real impact matters more than good intentions",
    ),
    q(
      "How should words be paired with action?",
      [
        "A thoughtful gift that shows how much you care about them",
        "A specific next step about what you will do differently",
        "A promise that you will talk about it again next week",
      ],
      1,
      "And where possible, pairing words with an actual next step: not just this won't happen again, but here's specifically what I'll do differently.",
    ),
    q(
      'What does "in good faith" mean?',
      [
        "With a religious or spiritual purpose behind it",
        "With plenty of experience in similar situations",
        "With honest and sincere intentions",
      ],
      2,
      "in good faith. This means with honest and sincere intentions.",
    ),
    q(
      'In the Learning Corner, how is "a bridge" used figuratively?',
      [
        "Something that connects two people or positions",
        "A task that is still waiting for a decision",
        "A short pause that gives both sides time to cool off",
      ],
      0,
      "a bridge. Used here figuratively, to mean something that connects two people or positions.",
    ),
  ]),
  quiz("en", "why-we-love", "why-we-love-potential-v2", [
    q(
      "Who tends to show the fixer dynamic?",
      [
        "People who have never had a serious relationship",
        "People who learned early that love must be earned",
        "People who dislike being alone",
      ],
      1,
      "it tends to show up in people who, for very understandable reasons, learned early that love has to be earned through effort.",
    ),
    q(
      "What is the subtler trap of falling for potential?",
      [
        "You choose a partner who is too busy for you",
        "You keep comparing your partner with the partners your friends have",
        "You fall for a story you write yourself, not the actual person",
      ],
      2,
      "falling for potential lets you fall in love with a story you're writing yourself, rather than a person you're actually getting to know.",
    ),
    q(
      "Which kind of growth tends to last?",
      [
        "Growth that happens because a partner keeps encouraging and pushing for it",
        "Growth that happens quickly in the middle of a crisis",
        "Growth that comes from the person's own internal decision",
      ],
      2,
      "It's about who's doing the changing. Growth that comes from someone's own internal decision tends to last.",
    ),
    q(
      "What often happens months or years later?",
      [
        "The partner has barely changed and the other person is exhausted",
        "Both people have grown a great deal and feel grateful to each other",
        "The couple moves on without regrets and stays on good terms",
      ],
      0,
      "Months or years later, that someone often hasn't changed much at all, and the person who loved the potential is left exhausted",
    ),
    q(
      "Which question does the host suggest asking?",
      [
        "Would my friends approve of this person?",
        "Would I choose this if they never changed again?",
        "How much longer am I willing to wait for this person to change?",
      ],
      1,
      "if this person never changed one more day past today, would this still be a relationship you'd choose?",
    ),
    q(
      'In the Learning Corner, what does "to lean in" mean?',
      [
        "To commit more deeply to something rather than step back",
        "To pay closer attention to what someone is saying",
        "To depend on someone else's strength for support",
      ],
      0,
      "to lean in. Used here to mean to commit more deeply to something, rather than step back from it.",
    ),
    q(
      'What does "to hold something together" mean?',
      [
        "To bind two objects with glue or tape until they dry",
        "To collect scattered things and put them in one place",
        "To keep something functioning, often through significant effort",
      ],
      2,
      "to hold something together. This means to keep something functioning, often through significant effort.",
    ),
  ]),
  quiz("en", "why-we-love", "why-we-push-away-good-people-v2", [
    q(
      "Which behavior does the host mention?",
      [
        "Picking small fights and pulling away when things feel good",
        "Planning every date well in advance",
        "Demanding constant reassurance from a partner",
      ],
      0,
      "Picking small fights. Assuming it won't last. Pulling away right when things start to feel good.",
    ),
    q(
      "What is the fear really about?",
      [
        "Giving up your independence and your free time",
        "Being truly seen, flaws and all",
        "Being responsible for your partner's happiness",
      ],
      1,
      "It's rarely a fear of closeness itself. It's a fear of what closeness eventually requires: being truly seen, flaws and all",
    ),
    q(
      "Why does distance feel safe?",
      [
        "It leaves you free to meet other people in the meantime",
        "It shows everyone that you can manage on your own",
        "If nobody fully knows you, nobody can fully reject you",
      ],
      2,
      "If you never fully let someone in, they can never fully reject the real you",
    ),
    q(
      "Why might steady love feel suspicious?",
      [
        "Reliable love was missing early on, so it feels unfamiliar",
        "Steady partners are usually dull, and dull relationships rarely last",
        "Calm relationships tend to end without any warning at all",
      ],
      0,
      "for people who didn't experience steady, reliable love early on, genuine steadiness can actually feel suspicious.",
    ),
    q(
      "What does the host suggest telling yourself?",
      [
        "This isn't about them, this is the old alarm going off",
        "This person must be hiding something, so I should look closer",
        "I should end this before it has the chance to end me",
      ],
      0,
      "this isn't about them, this is the old alarm going off.",
    ),
    q(
      'What does "to let someone in" mean?',
      [
        "To open a door so that a guest can come inside",
        "To allow someone emotional closeness to your true feelings",
        "To invite someone to join a group you belong to",
      ],
      1,
      "to let someone in. This means to allow someone emotional closeness or access to your true feelings.",
    ),
    q(
      'In the Learning Corner, what does "to brace for something" mean?',
      [
        "To pretend a problem will not happen so you can avoid it",
        "To hold something steady so that it cannot fall",
        "To prepare yourself mentally for something difficult",
      ],
      2,
      "to brace for something. This means to mentally prepare yourself for something difficult.",
    ),
  ]),
];

/**
 * Quizzes for nine newly published episodes (round 49): English A1, A2 and two B2; French B2 and C1; Spanish B2 and two
 * C1. Like PODCAST_QUIZZES_R47 and PODCAST_QUIZZES_R48 they are NOT in PODCAST_QUIZZES (that list is "the live episodes"
 * and its seed migration is already applied); they are seeded by their own migration, which is a no-op for any episode
 * that does not exist in the database.
 *
 * `evidence` is verbatim from the published transcripts in the Podcast workspace (kept outside this repo).
 */
export const PODCAST_QUIZZES_R49: PodcastQuiz[] = [
  quiz("en", "a1", "introducing-yourself-a1", [
    q(
      'In the conversation, what does Tom say right after "My name is Tom"?',
      ["How are you?", "Nice to meet you.", "Where are you from?"],
      1,
      "Hi, Anna. My name is Tom. Nice to meet you.",
    ),
    q(
      'What is the answer to "How are you?" in this episode?',
      ["I'm fine, thanks.", "I'm from Spain.", "My name is Anna."],
      0,
      'Third, the answer. "I\'m fine, thanks."',
    ),
    q(
      'What can you say after "I\'m from"?',
      [
        "The name of your teacher or your school",
        "Your age and the work that you do",
        "The name of your country or your city",
      ],
      2,
      'We say, "I\'m from," and then the name of your country or your city.',
    ),
    q(
      'What should you do when the host says "Pause now"?',
      [
        "Write the words in your notebook, then listen again",
        "Press play and listen to the next part",
        "Pause the audio and say it out loud",
      ],
      2,
      "pause the audio, say it out loud, then press play again.",
    ),
    q(
      "After this episode, what can you now do?",
      [
        "Say hello to anyone in English",
        "Speak English with no mistakes",
        "Talk about your job and your family",
      ],
      0,
      "Six phrases, one short conversation, and you can now say hello to anyone in English.",
    ),
    q(
      "What does the host say you can try today?",
      [
        "Write a long letter to a new friend",
        "Say the phrases out loud, even to a mirror",
        "Find a teacher and ask many questions",
      ],
      1,
      "Six phrases, one short conversation, and you can now say hello to anyone in English. Try it today, even if it's only out loud in front of a mirror.",
    ),
    q(
      "In the review, what can you do if you need more time?",
      [
        "Stop and start the lesson again",
        "Press play a little faster",
        "Pause the audio after each one",
      ],
      2,
      "pause the audio after each one if you need more time.",
    ),
  ]),
  quiz("en", "a2", "feeling-sick-at-the-doctor", [
    q(
      'What does "dizzy" mean?',
      ["You feel very hungry", "Your head hurts a lot, all day", "The room seems to move"],
      2,
      "Dizzy means the room seems to move.",
    ),
    q(
      'What does "since yesterday" mean?',
      [
        "Only for one day, yesterday",
        "From yesterday until now",
        "Before yesterday, and for a week",
      ],
      1,
      "It means from yesterday until now.",
    ),
    q(
      "What is an appointment?",
      ["A time to see the doctor", "A small box of medicine", "A person who answers the phone"],
      0,
      "An appointment is a time to see the doctor.",
    ),
    q(
      'When can you use the question "How often should I take it?"',
      [
        "Only with the medicine from Doctor Lee",
        "With any medicine",
        "Only when you call the office",
      ],
      1,
      "This question works for any medicine.",
    ),
    q(
      "What does the doctor give you?",
      ["A long list of food to eat", "A letter for the doctor's office", "A small box of medicine"],
      2,
      "she gives you a small box of medicine.",
    ),
    q(
      'In the call, what do you say first, after "Hello, Doctor Lee\'s office"?',
      [
        "I'd like to make an appointment.",
        "I have a headache, and I feel dizzy.",
        "Since yesterday.",
      ],
      0,
      "Hello, Doctor Lee's office. Hello. I'd like to make an appointment, please.",
    ),
    q(
      "What is the problem in the phone call?",
      [
        "The caller has a sore throat and a cough",
        "The caller has a headache and feels dizzy",
        "The caller has no time and feels very tired",
      ],
      1,
      "I have a headache, and I feel dizzy. Since when?",
    ),
  ]),
  quiz("en", "b2", "disagree-politely-at-work", [
    q(
      'Why does "I see it differently" land better than "you\'re wrong"?',
      [
        "They hear an invitation to look at the problem together",
        "They hear a sign that you respect their seniority in the room",
        "They hear a promise that you will drop the matter for good",
      ],
      0,
      'When you say "I see it differently," they hear an invitation to look at the problem together.',
    ),
    q(
      "What should you do first, before you object?",
      [
        "Praise their plan, even if you disagree with it",
        "Ask them to explain the whole plan again",
        "Name something real in what they said",
      ],
      2,
      "So start by naming something real in what they said. Not flattery, something true.",
    ),
    q(
      'Why is "My concern is that we haven\'t tested it" harder to argue with than "That won\'t work"?',
      [
        "It sounds more confident, so people hesitate to answer it",
        "It is about what you see, not about what they did wrong",
        "It is a firm verdict that nobody in the room can question",
      ],
      1,
      "it's much harder to argue with, because it's about what you see, not about what they did wrong.",
    ),
    q(
      'What is the third move that makes a "no" sound smart?',
      [
        "Talk to the person privately, before the meeting begins",
        "End with a next step instead of a winner",
        "Accept the decision and look at it again later",
      ],
      1,
      "The third move is to end with a next step instead of a winner.",
    ),
    q(
      'What does "I take your point, but" show?',
      [
        "You accept that part of what they said is right",
        "You think the whole plan should be dropped",
        "You want to end the discussion for today",
      ],
      0,
      "It means you accept that part of what the person said is right, before you add a different view.",
    ),
    q(
      'Why is "Could I play devil\'s advocate?" useful?',
      [
        "It shows you are the most senior person in the room",
        "It tells everyone that the decision is already final",
        "It makes a hard question feel safe",
      ],
      2,
      "It makes a hard question feel safe.",
    ),
    q(
      'What does "Let\'s agree to revisit this" mean?',
      [
        "Stop the discussion for now and promise to come back to it later",
        "Decide immediately, and never discuss the matter again",
        "Ask the other person to send you more information first",
      ],
      0,
      "you stop the discussion for now, and promise to come back to it later, usually with more information.",
    ),
  ]),
  quiz("en", "b2", "the-culture-shock-curve", [
    q(
      "Why can month three feel worse than week one?",
      [
        "The food and the traffic slowly get worse",
        "You are a resident, not a visitor, and the stakes are higher",
        "Your friends from home stop calling you",
      ],
      1,
      "In the honeymoon, you're a visitor. In the dip, you're a resident, and the stakes are much higher.",
    ),
    q(
      'What does "to feel out of place" mean?',
      [
        "To feel very tired after a long day",
        "To feel angry at a place or a person",
        "To feel that you don't belong, or that you don't fit in",
      ],
      2,
      "It means to feel that you don't belong, or that you don't fit in.",
    ),
    q(
      'What does "to get the hang of something" mean?',
      [
        "To lose interest in something quickly",
        "To learn how to do something, after some practice",
        "To teach something new to a friend",
      ],
      1,
      "It means to learn how to do something, after some practice.",
    ),
    q(
      "What happens in the second stage, the dip?",
      [
        "Everything feels fresh, and your brain collects new impressions",
        "You find a café where they recognise you, and a new friend",
        "The differences that were charming now feel like obstacles",
      ],
      2,
      "The differences that were charming now feel like obstacles.",
    ),
    q(
      "Why is the good mood of the honeymoon phase fragile?",
      [
        "The weather is always changing at the start",
        "You haven't had to live inside the differences yet",
        "New friends often move away quite quickly",
      ],
      1,
      "it rests on one fragile fact: you haven't had to live inside the differences yet.",
    ),
    q(
      'Why does the host suggest saying "this is culture shock, and it\'s normal"?',
      [
        "A problem with a name is easier to handle",
        "It proves that your plan was a mistake",
        "It shows other people feel the same way",
      ],
      0,
      "because a problem with a name is easier to handle than a mysterious sadness.",
    ),
    q(
      'What does "a home away from home" mean?',
      [
        "A hotel room where you stay for a short time",
        "A friend's house where you stay while you look for a job",
        "A place far from where you grew up that feels as comfortable as home",
      ],
      2,
      "a place far from where you grew up that feels as comfortable as home.",
    ),
  ]),
  quiz("fr", "b2", "mots-du-quebec", [
    q(
      "Que veut dire « magasiner » au Québec ?",
      [
        "Garder un petit magasin ouvert très tard le soir",
        "Se promener dans un quartier sans rien acheter",
        "Faire les magasins, ou faire des achats",
      ],
      2,
      "C'est simplement faire les magasins, ou faire des achats.",
    ),
    q(
      "Quel endroit cherchez-vous si vous avez faim à vingt-deux heures ?",
      [
        "Au dépanneur, le petit magasin du coin",
        "Chez le propriétaire de votre logement",
        "Au guichet de la banque près de chez vous",
      ],
      0,
      "Deuxième mot : le dépanneur, que l'on appelle souvent « le dép ». C'est le petit magasin du coin, ouvert très tard",
    ),
    q(
      "Quand la caissière répond « bienvenue » à votre « merci », que dit-elle ?",
      [
        "Elle vous souhaite un bon séjour au Québec",
        "Elle dit simplement « de rien »",
        "Elle vous demande de revenir très bientôt",
      ],
      1,
      "Elle ne vous accueille pas une deuxième fois. Elle dit simplement « de rien ».",
    ),
    q(
      "Dans quelle situation dit-on « ça va bien aller » ?",
      [
        "À un ami inquiet, pour le réconforter",
        "À un voisin qui fait trop de bruit le soir",
        "À un client qui veut changer de produit",
      ],
      0,
      "C'est une phrase de réconfort. Elle veut dire que tout va s'arranger. On la dit à un ami inquiet",
    ),
    q(
      "Au Québec, à quel moment de la journée dîne-t-on ?",
      [
        "Le matin, avant de partir au travail",
        "Le soir, quand le travail est fini",
        "À midi, comme le déjeuner en France",
      ],
      2,
      "on déjeune le matin, on dîne à midi, et on soupe le soir.",
    ),
    q(
      "Que dit l'épisode à propos d'un accent ?",
      [
        "Qu'il faut le corriger dans sa tête avant de parler",
        "Que ce n'est pas une erreur, mais une façon de parler d'un endroit",
        "Qu'il est surtout difficile à comprendre pour les enfants",
      ],
      1,
      "Un accent n'est pas une erreur, c'est une façon de parler d'un endroit.",
    ),
    q(
      "Comment l'épisode décrit-il le français du Québec ?",
      [
        "Comme une forme abîmée du français de France",
        "Comme un français qui a sa propre histoire et ses propres habitudes",
        "Comme un français réservé aux émissions de télévision",
      ],
      1,
      "le français du Québec n'est pas du mauvais français. C'est un français qui a sa propre histoire et ses propres habitudes",
    ),
  ]),
  quiz("fr", "c1", "pourquoi-on-rale-autant", [
    q(
      "Quelle est la différence entre râler et se plaindre ?",
      [
        "Se plaindre, c'est attendre une solution ; râler, c'est dire sans attendre un changement",
        "Se plaindre est toujours poli, alors que râler est toujours grossier",
        "Râler s'adresse à quelqu'un qui peut agir, se plaindre non",
      ],
      0,
      "Se plaindre, c'est généralement attendre quelque chose : une solution, une réparation, de l'attention. On se plaint à quelqu'un qui peut agir. Râler, c'est autre chose. On râle sans attendre que quoi que ce soit change. Le but n'est pas d'obtenir, c'est de dire.",
    ),
    q(
      "À quoi sert surtout le fait de râler contre la pluie ou les transports ?",
      [
        "À obtenir que les transports s'améliorent vite",
        "À créer du lien : nous sommes dans la même situation",
        "À montrer que l'on est plus lucide que les autres",
      ],
      1,
      "Alors à quoi sert ce message ? À créer du lien. Quand vous râlez contre la pluie, les transports ou la réunion qui n'en finit pas, vous dites en réalité : « Nous sommes dans la même situation, vous et moi. »",
    ),
    q(
      "Quelle est la première règle du jeu de la râlerie ?",
      [
        "On râle surtout contre ses collègues, pour se faire entendre d'eux",
        "On râle le plus longtemps possible, sans jamais s'arrêter",
        "On râle contre une chose partagée, pas contre une personne présente",
      ],
      2,
      "Première règle : on râle contre une chose partagée, pas contre une personne présente.",
    ),
    q(
      "Que se passe-t-il si vous râlez pendant dix minutes ?",
      [
        "Les autres se mettent à râler avec vous",
        "Vous vous plaignez, et l'ambiance change",
        "Vous finissez par obtenir ce que vous voulez",
      ],
      1,
      "Si vous continuez pendant dix minutes, vous ne râlez plus, vous vous plaignez, et l'ambiance change.",
    ),
    q(
      "Que veut dire « avoir le cafard » ?",
      [
        "Se sentir triste, un peu sombre, sans raison très précise",
        "Être fatigué par un travail trop compliqué",
        "Être en colère contre une personne qui vous a déçu",
      ],
      0,
      "Cela veut dire se sentir triste, un peu sombre, sans raison très précise.",
    ),
    q(
      "Quelle expression décrit quelqu'un qui boude ?",
      ["Avoir le cafard", "Tourner en rond", "Faire la tête"],
      2,
      "Troisième expression : « faire la tête ». Elle est courante, un peu familière. Elle décrit quelqu'un qui boude",
    ),
    q(
      "Pourquoi l'épisode précise-t-il le registre de certaines expressions ?",
      [
        "Parce que ces expressions sont réservées aux personnes de moins de trente ans",
        "Parce que l'on doit les utiliser dans chaque courriel professionnel",
        "Parce que certaines conviennent entre collègues ou amis, pas dans un courriel à un directeur",
      ],
      2,
      "certaines des expressions que je vais citer sont familières, et je le préciserai. Elles conviennent entre collègues ou amis, pas dans un courriel adressé à un directeur.",
    ),
  ]),
  quiz("es", "b2", "primeros-meses-en-un-trabajo-nuevo", [
    q(
      "¿Cuál es el objetivo de las primeras semanas en un trabajo nuevo?",
      [
        "Terminar todas las tareas antes de que acabe el mes",
        "Demostrar que aprendes, y no que ya sabes",
        "Conocer a todas las personas de la empresa",
      ],
      1,
      "el objetivo de las primeras semanas no es demostrar que ya sabes, sino demostrar que aprendes.",
    ),
    q(
      "¿Qué preguntas son las mejores al principio?",
      [
        "Las que te ayudan a trabajar",
        "Las que muestran cuánto sabes del tema",
        "Las que cuentan algo de tu vida personal",
      ],
      0,
      "Las mejores preguntas al principio son las que te ayudan a trabajar, no las que solo aclaran tu curiosidad.",
    ),
    q(
      "¿Qué significa callar en las primeras semanas?",
      [
        "Desaparecer y no hablar con nadie",
        "No contestar los mensajes hasta que te pregunten",
        "Observar antes de proponer",
      ],
      2,
      "callar no significa desaparecer. Significa observar antes de proponer.",
    ),
    q(
      "¿Por qué es mejor decir «ya intenté esto, y me quedé en este punto» que «no entiendo nada»?",
      [
        "Muestra que trabajaste, y facilita que te ayuden",
        "Suena más amable y más educado, sin importar el contenido",
        "Evita que la otra persona tenga que responderte",
      ],
      0,
      "La segunda frase muestra que trabajaste, y facilita que la otra persona te ayude.",
    ),
    q(
      "¿Qué consejo da el episodio sobre aceptar tareas?",
      [
        "Aceptar todas, para quedar bien con todos al principio",
        "No prometer demasiado, y cumplir lo que dices",
        "Rechazar cualquier tarea que no sea de tu área",
      ],
      1,
      'Pero prometer demasiado es peligroso, porque si no cumples, la primera impresión se daña. Es más sensato decir: "Puedo tenerlo listo el jueves", y entregarlo el jueves. Mejor ir con calma, y cumplir lo que dices.',
    ),
    q(
      "Pasadas unas semanas, ¿qué puedes hacer para saber cómo vas?",
      [
        "Esperar seis meses y revisar tus resultados por tu cuenta",
        "Preguntar a tus compañeros qué opinan de tu jefe",
        "Pedir a tu jefa o jefe una conversación corta",
      ],
      2,
      'puedes decirle a tu jefa o a tu jefe: "¿Podemos hablar diez minutos sobre cómo voy?". Es una conversación corta, evita sorpresas y muestra que te importa mejorar.',
    ),
    q(
      "¿Qué significa «ponerse al día»?",
      [
        "Aprender lo que te falta para estar al mismo nivel que los demás",
        "Terminar el trabajo del día antes de la hora de salida",
        "Dedicar un día completo a conocer a tus compañeros",
      ],
      0,
      "Significa aprender lo que te falta para estar al mismo nivel que los demás.",
    ),
  ]),
  quiz("es", "c1", "el-arte-de-la-indirecta", [
    q(
      "Según el episodio, ¿para qué sirve la indirecta?",
      [
        "Para mostrar respeto a quien tiene más autoridad",
        "Para evitar que la otra persona entienda el mensaje",
        "Para proteger la relación mientras se comunica la verdad",
      ],
      2,
      "La indirecta no sirve para ocultar la verdad. Sirve para proteger la relación mientras se comunica la verdad.",
    ),
    q(
      "¿Qué señal suele indicar que probablemente no hay plan?",
      [
        "Que la otra persona sonríe mucho al responder",
        "Que nadie propone un día concreto",
        "Que la respuesta llega después de una semana",
      ],
      1,
      "Si nadie propone un día concreto, normalmente no hay plan.",
    ),
    q(
      "¿Por qué decir «no» de frente puede tener un costo?",
      [
        "La otra persona puede sentir que la rechazas a ella",
        "Quien escucha siempre se queda sin una respuesta clara",
        "Se pierde tiempo que podría usarse para otra propuesta",
      ],
      0,
      "Si rechazas una propuesta sin rodeos, la otra persona puede sentir que la rechazas a ella.",
    ),
    q(
      "¿Por qué una persona que aprende un idioma puede malinterpretar «ya veremos»?",
      [
        "Porque nunca ha escuchado esa expresión en clase",
        "Porque la gente la dice siempre con un tono enojado",
        "Porque lo entiende literalmente y cree que sí habrá una próxima vez",
      ],
      2,
      'entiende literalmente lo que escucha: oye "ya veremos" y cree que sí habrá una próxima vez.',
    ),
    q(
      "¿Cómo se puede hablar con claridad sin ser duro, según el episodio?",
      [
        "Agradecer, decir lo que sí es posible, y ser honesto en lo que no",
        "Responder con una excusa amable y cambiar de tema",
        "Esperar a que la otra persona retire su propuesta",
      ],
      0,
      "Puedes agradecer, decir lo que sí es posible, y ser honesto en lo que no.",
    ),
    q(
      "¿Qué significa «dar evasivas»?",
      [
        "Dar una respuesta clara y muy rápida, sin pensarlo",
        "Responder con rodeos, para no comprometerse ni decir que no",
        "Dejar que otra persona decida por ti en todo momento",
      ],
      1,
      "Significa responder con rodeos, para no comprometerse ni decir que no.",
    ),
    q(
      "¿Qué consejo final da el episodio ante un «lo voy a pensar»?",
      [
        "Dejar pasar dos semanas y no insistir más",
        "Escuchar el tono, ver si hay una fecha y preguntar con amabilidad",
        "Entender siempre que esa respuesta es un no definitivo",
      ],
      1,
      "Escucha el tono, mira si hay una fecha, y pregunta con amabilidad.",
    ),
  ]),
  quiz("es", "c1", "otra-persona-en-otro-idioma", [
    q(
      "¿Cuál es la idea central del episodio?",
      [
        "Cambiamos de herramientas, de historia y de público, no de personalidad",
        "Cambiamos de personalidad cada vez que aprendemos un idioma",
        "Solo cambiamos de público, porque las palabras pesan igual",
      ],
      0,
      "no cambiamos de personalidad cuando cambiamos de idioma, pero sí cambiamos de herramientas, de historia y de público.",
    ),
    q(
      "¿Por qué una persona puede sonar más directa en un idioma que apenas domina?",
      [
        "Porque en ese idioma la gente habla de forma más directa",
        "Porque ese idioma no permite hacer ninguna broma",
        "Porque no conoce la manera suave de decirlo",
      ],
      2,
      "A veces eso te vuelve más directo, porque no conoces la manera suave de decirlo.",
    ),
    q(
      "¿Qué pasa con las palabras de un idioma aprendido de adulto, comparadas con las de la primera lengua?",
      [
        "Pierden su significado y se vuelven imposibles de usar",
        "Pesan menos, porque todavía no cargan toda esa historia",
        "Pesan más, porque se aprenden con mucho esfuerzo",
      ],
      1,
      'Muchas personas cuentan que las palabras de un idioma aprendido después pesan menos. Un insulto en otra lengua puede parecer casi un juego, y un "te quiero" puede costar más o menos que en la propia. No es que falten las emociones, sino que las palabras todavía no cargan toda esa historia.',
    ),
    q(
      "¿Por qué algunas personas se sienten más extrovertidas en su segundo idioma?",
      [
        "Porque dominan mejor ese idioma que el propio",
        "Porque en ese idioma las palabras son más sencillas",
        "Porque nadie las conoce como tímidas",
      ],
      2,
      "Hay personas que descubren que son más extrovertidas en su segundo idioma, porque nadie las conoce como tímidas.",
    ),
    q(
      "¿Qué advierte el episodio sobre lo que cuentan muchas personas?",
      [
        "Que prueba que todos cambian de carácter en otro idioma",
        "Que no demuestra una regla, porque cada persona es distinta",
        "Que solo les ocurre a quienes hablan tres idiomas o más",
      ],
      1,
      "Que mucha gente cuente algo así no demuestra una regla. Cada persona es distinta",
    ),
    q(
      "¿Qué significa «soltarse»?",
      [
        "Relajarse y hablar o actuar con más libertad",
        "Dejar de seguir una conversación o una idea",
        "Sentir más seguridad con el tiempo",
      ],
      0,
      "Significa relajarse y hablar o actuar con más libertad.",
    ),
    q(
      "¿Qué consejo da el episodio sobre la diferencia entre tus dos idiomas?",
      [
        "Evita hablar hasta dominar el idioma por completo",
        "Finge ser la misma persona en los dos idiomas",
        "Usa la diferencia como laboratorio para probar maneras de hablar",
      ],
      2,
      "usa la diferencia como laboratorio. Puedes probar una manera de hablar que en tu idioma te daría vergüenza, y ver cómo se siente.",
    ),
  ]),
];

/**
 * Quizzes for six newly published English episodes (round 50): A2 (two), B1 (two) and B2 (two). Like the earlier
 * extra rounds they are NOT in PODCAST_QUIZZES; they are seeded by their own migration, which is a no-op for any
 * episode that does not exist in the database.
 *
 * `evidence` is verbatim from the published transcripts in the Podcast workspace (kept outside this repo).
 */
export const PODCAST_QUIZZES_R50: PodcastQuiz[] = [
  quiz("en", "a2", "buying-clothes-in-a-shop", [
    q(
      "What does the customer want to know first about the blue jacket?",
      ["The size", "The price", "The colour"],
      1,
      "You see a nice blue jacket. First, you want to know the price.",
    ),
    q(
      'What does "to try on" mean in this episode?',
      [
        "To put on clothes and see how they look",
        "To carry the clothes to the front desk",
        "To ask the assistant for a different size",
      ],
      0,
      "To try on means to put on the clothes and see how they look.",
    ),
    q(
      "Why does the customer say the first jacket is too big?",
      [
        "The price is higher than you want",
        "The colour is not the one you want",
        "The arms are long and it is wide",
      ],
      2,
      "You put on the jacket, and it is too big. The arms are long, and the jacket is wide.",
    ),
    q(
      "What does the shop assistant bring next?",
      ["A medium in another colour", "The same jacket in black", "A small one"],
      2,
      "The assistant brings a small one.",
    ),
    q(
      "How much does the shop assistant say the blue jacket is?",
      ["Forty dollars", "Fifty dollars", "Thirty dollars"],
      0,
      "It's forty dollars.\" That is a good price.",
    ),
    q(
      'What does "I\'ll take it" mean?',
      ["I want to try it on", "I want to buy it", "I want to ask the price"],
      1,
      'So you say, "I\'ll take it." This means, "I want to buy it."',
    ),
    q(
      "At the end, what does the host say you can now do?",
      [
        "Talk to a doctor about your health",
        "Ask for help in any shop",
        "Shop for clothes in English",
      ],
      2,
      "Five phrases, one jacket, and you can now shop for clothes in English.",
    ),
  ]),
  quiz("en", "a2", "checking-in-at-a-hotel", [
    q(
      'What does "a reservation" mean?',
      [
        "You pay for the room at the front desk",
        "You ask for a key late at night",
        "You booked a room before",
      ],
      2,
      "A reservation means you booked a room before.",
    ),
    q(
      "After she finds the booking, what does the receptionist ask?",
      [
        "How many nights are you staying?",
        "What time will you leave the room?",
        "How do you want to pay for the room?",
      ],
      0,
      'Then she asks, "How many nights are you staying?"',
    ),
    q(
      'What does the host say about "Could I"?',
      [
        "It is only for asking about the price",
        "It sounds more polite than can I",
        "It is a short way to say thank you",
      ],
      1,
      "Could I means, can I, but it sounds more polite.",
    ),
    q(
      "What does the receptionist say about breakfast?",
      ["From seven to ten", "From eight to eleven", "From six to nine"],
      0,
      "Breakfast is from seven to ten, in the restaurant.",
    ),
    q(
      "Why does the guest ask for a quiet room before going upstairs?",
      ["Quiet rooms are cheaper at night", "The other rooms are too small", "Some rooms are noisy"],
      2,
      "Some rooms are noisy, and it is easier to ask before you go upstairs.",
    ),
    q(
      "What does the guest ask for to use the phone in the room?",
      ["The room number", "The wifi password", "The name of the hotel"],
      1,
      'Next, you want to use your phone in the room. You ask, "What is the wifi password?"',
    ),
    q(
      "At the end, what does the host say you can now do?",
      [
        "Check in with confidence",
        "Book a cheap room online in English",
        "Find the best hotel in the city",
      ],
      0,
      "Five phrases, one hotel, and you can now check in with confidence.",
    ),
  ]),
  quiz("en", "b1", "returning-something-to-a-shop", [
    q(
      "How does the host say you should start when you talk to the assistant?",
      [
        "With one clear sentence",
        "With the full story of what happened",
        "With a question about the shop rules",
      ],
      0,
      "Start with what you want, in one clear sentence. Don't begin with a long story.",
    ),
    q(
      'When does the host say "Would it be possible to exchange them?" works well?',
      [
        "When you are angry with the person",
        "When you have lost the receipt",
        "When the assistant looks unsure",
      ],
      2,
      "The second one is softer, and it works well if the assistant looks unsure.",
    ),
    q(
      'What does "a refund" mean?',
      [
        "You take a different item instead",
        "You get your money back",
        "You get a voucher for the same shop",
      ],
      1,
      "A refund means you get your money back.",
    ),
    q(
      "What does the host suggest you say if the shop says no?",
      [
        "That is not fair. I want the manager.",
        "I understand. What are my options?",
        "Could you look it up with my card?",
      ],
      1,
      'If the answer is no, stay calm. Try, "I understand. What are my options?"',
    ),
    q(
      'Why does the host say "What are my options?" is a useful question?',
      [
        "It shows you are not angry",
        "It makes the shop give you a refund",
        "It lets you leave the shop quickly",
      ],
      0,
      "It shows that you are not angry, and it asks the person to find a solution with you.",
    ),
    q(
      "What does the host advise about when to go back to the shop?",
      ["Wait until the shop is quiet", "Wait a few days and think first", "Go back soon"],
      2,
      "Go back soon, because many shops have a time limit.",
    ),
    q(
      "What does the host say to do with the phrases, even if you never need them?",
      ["Write them down every day", "Practise them out loud", "Teach them to someone else"],
      1,
      "Practise them out loud, even if you never need them.",
    ),
  ]),
  quiz("en", "b1", "reporting-a-problem-in-your-flat", [
    q(
      "What is a good first step if you don't know who to contact?",
      [
        "Ask a neighbour in the building",
        "Look at your rental papers",
        "Search for the agency online",
      ],
      1,
      "Not everyone knows who to call, so a good first step is to look at your rental papers, or at the message you got when you moved in.",
    ),
    q(
      "Why does the host say you should add the time?",
      [
        "The message becomes much shorter",
        "The landlord learns your phone number",
        "The person knows how serious it is",
      ],
      2,
      "It helps the other person understand how serious the problem is.",
    ),
    q(
      'What kind of sentence does the host prefer to "It doesn\'t work"?',
      ["One that gives a picture", "One that is very short", "One that says who is to blame"],
      0,
      'Next, be specific. "It doesn\'t work" is not very helpful. Compare this with, "The radiator in the bedroom stays cold, even when I turn it up." The second sentence gives the listener a picture, and it saves time.',
    ),
    q(
      "Why does the host say you should send a message after a call?",
      [
        "It makes the landlord feel sorry",
        "It is a polite way to say thank you",
        "It is a record of what was agreed",
      ],
      2,
      "Writing it down protects everybody, because there is a record of what was agreed.",
    ),
    q(
      'What does the host say about the answer "We\'ll send someone soon"?',
      [
        "It is good news and you can relax",
        "It is hard to plan around",
        "It means someone will come today",
      ],
      1,
      'Sometimes the answer is vague. "We\'ll send someone soon." That is hard to plan around.',
    ),
    q(
      "What does the host say to do if nothing happens?",
      ["Write again, and be calm", "Call the agency every day", "Find a different landlord"],
      0,
      "What if nothing happens? Wait a reasonable time, and then write again. Be firm, but calm.",
    ),
    q(
      "At the end, what does the host say reporting a problem is?",
      [
        "Something you only do in a real emergency",
        "Something the landlord should notice first",
        "Not rude. It is part of living in a home",
      ],
      2,
      "Reporting a problem is not rude. It is part of living in a home.",
    ),
  ]),
  quiz("en", "b2", "answering-tell-me-about-yourself", [
    q(
      'What does the host say "Tell me about yourself" is really asking?',
      [
        "Why you are the right person for the job",
        "What you did when you were a child",
        "How you spend your free time",
      ],
      0,
      'It\'s a way of asking, "Why are you the right person for this job?"',
    ),
    q(
      "What are the three parts of the structure the host explains?",
      ["Past, present, and future", "Present, proof, and purpose", "Skills, goals, and hobbies"],
      1,
      "It has three parts: present, proof, and purpose.",
    ),
    q(
      "What should you talk about first in your answer?",
      ["Your name and where you are from", "A story about your childhood", "What you do now"],
      2,
      "Open with what you do now, in one or two sentences.",
    ),
    q(
      "Which of these does the host say is evidence?",
      [
        "Last year, I helped redesign our newsletter",
        "I have a lot of experience",
        "I am a very hard worker",
      ],
      0,
      'Last year, I helped redesign our newsletter, and more people started opening it." The first is a claim. The second is evidence, and evidence is more convincing than any adjective.',
    ),
    q(
      "How long do most people aim for their answer to be?",
      ["About five minutes", "About thirty seconds", "About one minute"],
      2,
      "Most people aim for about one minute, maybe a little more.",
    ),
    q(
      'What does "to hit the ground running" mean?',
      [
        "To run to the interview on time",
        "To start a job and work well at once",
        "To learn the job quickly with a new team",
      ],
      1,
      "It means to start a new job and work well straight away, without needing a long period of learning.",
    ),
    q(
      "How does the host say you should prepare your answer?",
      [
        "Say it aloud a few times",
        "Memorise every word by heart",
        "Read it from a paper in the room",
      ],
      0,
      "Write your answer down, say it aloud a few times, and then put the paper away.",
    ),
  ]),
  quiz("en", "b2", "writing-clear-work-emails", [
    q(
      "What is the real test of a clear email, according to the host?",
      [
        "The reader enjoys the style of the email",
        "The email is short enough to read on a phone",
        "The reader can act on it at once",
      ],
      2,
      "A clear email lets the reader understand what you want within a few seconds, and act on it without writing back to ask questions.",
    ),
    q(
      "Where should you put what you need in an email, according to the host?",
      [
        "At the bottom, after the background",
        "At the top, before the background",
        "In the middle, with the details",
      ],
      1,
      "Say what you need at the top, and add the background afterwards.",
    ),
    q(
      "The host talks about a Thursday meeting. Which subject line does the host say is better?",
      [
        "Can we move Thursday's meeting to Friday?",
        "Meeting on Thursday",
        "Please read this before Thursday",
      ],
      0,
      '"Meeting on Thursday" is vague. "Can we move Thursday\'s meeting to Friday?" is much better, because the reader can answer before they even open it.',
    ),
    q(
      "Which request has a clear action, a clear person, and a clear deadline?",
      [
        "Let me know your thoughts",
        "Could you tell me by Wednesday?",
        "Please reply to this email as soon as possible",
      ],
      1,
      'Could you tell me by Wednesday whether the new date works for you?" The second one has a clear action, a clear person, and a clear deadline.',
    ),
    q(
      'What is wrong with "Send me the report", according to the host?',
      [
        "It sounds like a boss shouting",
        "It sounds too soft and the request disappears",
        "It leaves out the date",
      ],
      0,
      'Compare "Send me the report" with "Could you send me the report when you have a moment?" The meaning is the same, but the second sounds like a colleague, not a boss shouting across the room.',
    ),
    q(
      'What does "Please find attached" tell the reader?',
      [
        "That you want an answer today",
        "That the writer is sorry for the delay",
        "That a file is included",
      ],
      2,
      'Third: "Please find attached." It\'s a standard phrase that tells the reader a file is included.',
    ),
    q(
      "What does the host say you can do if you get no answer?",
      [
        "Call the person at once and ask why",
        "Send a friendly reminder after a few days",
        "Write the whole email again on the next day",
      ],
      1,
      "And if you don't get an answer, a short, friendly reminder after a few days is perfectly normal.",
    ),
  ]),
];
