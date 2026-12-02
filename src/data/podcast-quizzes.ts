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
        "Being famous for wisdom but never sharing it with anyone",
        "Judging other people's lives wisely while making a mess of your own",
        "Giving advice to friends that nobody wants to hear",
      ],
      1,
      "the biblical king who was famous for wise judgments about other people's lives, and reportedly made a mess of his own.",
    ),
    q(
      "Why does a friend's problem look clearer than your own?",
      [
        "You see it from a distance, without the emotions attached to it",
        "Friends always describe their problems very simply",
        "You have more experience with other people's situations",
      ],
      0,
      "When you look at someone else's problem, you see it from a distance. You're not flooded with the emotions attached to it",
    ),
    q(
      "When you are not personally involved, how do you naturally think?",
      [
        "In terms of small practical details",
        "In terms of what the person wants most",
        "In terms of broad principles",
      ],
      2,
      "When you're not personally involved, you naturally think in terms of broad principles",
    ),
    q(
      "What simple trick do researchers suggest?",
      [
        "Wait a few days and then decide",
        "Imagine the problem is happening to a friend and ask what you would tell them",
        "Ask three different people to vote on the answer",
      ],
      1,
      "Imagine the problem is happening to a friend, not to you. Ask, what would I tell them to do?",
    ),
    q(
      "What is a sunk cost?",
      [
        "A price that keeps falling over time",
        "A debt you have to repay very soon",
        "Money or effort already spent that should not drive a future decision",
      ],
      2,
      "Number two: sunk cost. This means time, money, or effort already spent, that shouldn't really affect a future decision, but often does.",
    ),
    q(
      'In the Learning Corner, what does "an exception to the rule" mean?',
      [
        "A case that does not follow the usual pattern",
        "A rule that nobody has ever broken",
        "A law that applies only to experts",
      ],
      0,
      "an exception to the rule. This means a case that doesn't follow the usual pattern.",
    ),
    q(
      "What does it mean to strip an argument down?",
      [
        "To make it louder and more forceful",
        "To remove extra detail and get to the simple core",
        "To prove that every part of it is wrong",
      ],
      1,
      "to strip something down. This means to remove extra detail and get to the simple core of something.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-first-impressions-stick-v2", [
    q(
      "What is anchoring?",
      [
        "Remembering a name because of a place",
        "The first thing you learn becomes the frame for judging everything after it",
        "Changing your mind whenever someone disagrees with you",
      ],
      1,
      "it becomes the frame everything else gets measured against.",
    ),
    q(
      "How quickly do people form impressions of a stranger?",
      [
        "After about two minutes of talking",
        "After a full day together",
        "In under a tenth of a second",
      ],
      2,
      "people form impressions of a stranger's competence and trustworthiness in under a tenth of a second, just from a glance at their face.",
    ),
    q(
      "What happens once you have decided someone seems arrogant?",
      [
        "You notice moments that confirm it and explain away the ones that don't",
        "You become more curious about their true personality",
        "You forget the impression after a few weeks",
      ],
      0,
      "you unconsciously start noticing the moments that confirm it, and quietly explaining away the moments that don't.",
    ),
    q(
      "According to researchers, what is the most effective tool against anchoring?",
      [
        "Meeting people in large groups",
        "A deliberate delay before you judge",
        "Asking friends for their opinion",
      ],
      1,
      "The most effective tool researchers point to isn't willpower, it's a delay.",
    ),
    q(
      "Which question can loosen an old anchor?",
      [
        "How can I prove my opinion was right all along?",
        "Who else has formed the same opinion of this person?",
        "If I had met this person for the first time today, what would I think?",
      ],
      2,
      "if I had met this person for the first time today, instead of that first day, what would I think?",
    ),
    q(
      'In the Learning Corner, canceling three plans in a row is called "a red flag." What is a red flag?',
      [
        "A warning sign that something is wrong",
        "A signal that you should celebrate",
        "A mistake that is easy to forgive",
      ],
      0,
      "a red flag. This means a warning sign that something is wrong.",
    ),
    q(
      'What does "provisional" mean?',
      [
        "Completely certain and final",
        "Temporary, and open to change later",
        "Prepared well in advance",
      ],
      1,
      "provisional. This means temporary, and open to change later.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-we-lie-to-ourselves-v2", [
    q(
      "How does the host describe the brain in motivated reasoning?",
      [
        "A scientist testing a new theory",
        "A teacher marking an exam",
        "A lawyer who already knows the verdict it wants",
      ],
      2,
      "It's more like a lawyer who already knows the verdict it wants, and only afterward goes looking for arguments to support it.",
    ),
    q(
      "What is self-deception mainly about?",
      [
        "Managing your own emotions",
        "Making other people feel better",
        "Avoiding a difficult conversation",
      ],
      0,
      "It's about managing your own emotions. Believing you're doing fine protects you from the discomfort of admitting you're not.",
    ),
    q(
      "Why does the host call self-deception a kind of emotional insurance?",
      [
        "It guarantees you will never make a mistake",
        "It feels free now but is expensive in the long run",
        "It pays you back when a decision fails",
      ],
      1,
      "expensive in the long run, but it feels free in the moment you take it out.",
    ),
    q(
      "What benefit might a little self-deception bring?",
      [
        "It helps you notice mistakes sooner",
        "It makes other people trust you more",
        "It can make you more resilient and more willing to try",
      ],
      2,
      "believing you're slightly more capable than you objectively are can make you more resilient, more willing to try.",
    ),
    q(
      "Which sign of self-deception does the host describe?",
      [
        "You are defending a decision more than evaluating it",
        "You feel nervous before every choice",
        "You ask too many people for advice",
      ],
      0,
      "notice when you're defending a decision more than you're evaluating it.",
    ),
    q(
      'What does "to weigh the evidence" mean?',
      [
        "To measure how heavy an object is",
        "To carefully consider all the facts before deciding",
        "To choose the answer you prefer",
      ],
      1,
      "to weigh the evidence. This means to carefully consider all the facts before deciding.",
    ),
    q(
      'In the Learning Corner, what does "to surface" mean?',
      [
        "To hide a feeling for a long time",
        "To explain something in simple words",
        "For a hidden truth or feeling to finally become visible",
      ],
      2,
      "to surface. Used here to mean when a hidden truth or feeling finally becomes visible.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-groups-decide-worse-v2", [
    q(
      "Why do people stay quiet in a group decision?",
      [
        "Speaking up risks looking difficult or wrong in front of people they respect",
        "They are usually too tired to follow the discussion",
        "They believe the leader is always right",
      ],
      0,
      "Speaking up against the direction the room seems to be heading risks looking difficult, overly negative, or simply wrong in front of people whose respect you want to keep.",
    ),
    q(
      "In a false consensus, why do people vote for the plan?",
      [
        "They have studied it carefully",
        "They were promised a reward",
        "They assume everyone else is convinced, from the silence around them",
      ],
      2,
      "they assumed, from the confident silence around them, that everyone else was convinced",
    ),
    q(
      "What second ingredient makes groupthink worse?",
      [
        "A tight deadline imposed from above",
        "A strong, confident voice speaking early",
        "Too many people in one meeting",
      ],
      1,
      "There's a second ingredient that makes it worse: a strong, early, confident voice.",
    ),
    q(
      "Why does assigning someone to argue the opposite case help?",
      [
        "It lets disagreement exist without feeling personal or risky",
        "It guarantees the group will choose the opposite plan",
        "It makes the meeting finish more quickly",
      ],
      0,
      "it gives permission for disagreement to exist in the room without it feeling personal or risky.",
    ),
    q(
      "What second fix does the host suggest?",
      [
        "Let the most senior person speak first",
        "End the meeting with a public vote",
        "Ask for opinions in writing, in private, before the discussion",
      ],
      2,
      "ask for opinions in writing, privately, before the group discussion starts.",
    ),
    q(
      'What does "to have a seat at the table" mean?',
      [
        "To arrive early for a meal",
        "To be included and have your view genuinely considered",
        "To lead the meeting",
      ],
      1,
      "to have a seat at the table. This means to be included, and have your view genuinely considered.",
    ),
    q(
      'In the Learning Corner, what does "to sound backwards" mean?',
      [
        "To seem to contradict common sense or logic",
        "To speak in a very quiet voice",
        "To repeat a sentence in reverse",
      ],
      0,
      "to sound backwards. This means to seem to contradict common sense or logic.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-criticism-stings-more-v2", [
    q(
      "In the example, which comment do you replay that night?",
      [
        "The loudest compliment you received",
        "The one that said the talk felt a little long",
        "None of them, because you forget quickly",
      ],
      1,
      "One person raises an eyebrow and says it felt a little long. Which comment do you replay in your head that night? For almost everyone, it's the eyebrow.",
    ),
    q(
      "Why did our brains evolve to weigh negative information heavily?",
      [
        "Good news was too rare to remember",
        "Criticism helped early humans learn to speak",
        "Missing a threat was far more dangerous than missing an opportunity",
      ],
      2,
      "missing a threat was far more dangerous than missing an opportunity.",
    ),
    q(
      "According to the five-to-one ratio, what balances one negative interaction?",
      ["Roughly five positive ones", "Roughly ten positive ones", "Two or three positive ones"],
      0,
      "it can take roughly five positive interactions to emotionally balance out the weight of one negative one.",
    ),
    q(
      "Why can one piece of social criticism feel so heavy?",
      [
        "The brain keeps criticism in a separate memory",
        "It is processed by some of the same alarm systems as physical danger",
        "Most criticism is actually true",
      ],
      1,
      "Social criticism gets processed by some of the same alarm systems as physical danger",
    ),
    q(
      'What does the host mean by "loud, in your head, doesn\'t mean correct"?',
      [
        "You should ignore every criticism you hear",
        "Praise is always more reliable than criticism",
        "A criticism can feel very intense without being accurate",
      ],
      2,
      "separate the volume of a criticism from its accuracy. Loud, in your head, doesn't mean correct.",
    ),
    q(
      'What does "to raise an eyebrow" mean?',
      [
        "To show mild surprise, doubt, or disapproval, often silently",
        "To greet someone warmly",
        "To ask a question out loud",
      ],
      0,
      "to raise an eyebrow. This means to show mild surprise, doubt, or disapproval, often silently.",
    ),
    q(
      'In the Learning Corner, what does "to inflate something" mean?',
      [
        "To describe it in careful detail",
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
        "Most requests at work are reasonable",
        "Saying no is a skill most people never learn",
        "The brain has a fast discomfort response to the risk of disappointing people",
      ],
      2,
      "So your brain built in a strong, fast discomfort response specifically around the risk of disappointing people",
    ),
    q(
      "What does the host compare that discomfort to?",
      ["A built-in social smoke alarm", "A warning light on a car dashboard", "A school bell"],
      0,
      "a kind of built-in social smoke alarm.",
    ),
    q(
      "What is the yes momentum effect?",
      [
        "Saying yes makes you feel more energetic",
        "After saying yes several times, saying no feels like betraying the pattern",
        "People agree faster when others are watching",
      ],
      1,
      "Once you've said yes to someone once, or several times, saying no later starts to feel like a betrayal of the pattern you've already established",
    ),
    q(
      "Which phrase does the host suggest to remove the pressure of an instant answer?",
      [
        "Maybe, but please ask me again",
        "I'd love to, if nothing changes",
        "I'll check and get back to you",
      ],
      2,
      "I'll check and get back to you removes the pressure of an instant social read",
    ),
    q(
      "What reframe does the host offer about saying yes?",
      [
        "Every unwanted yes is quietly a no to something else, like your own time",
        "Saying yes always strengthens a friendship",
        "A yes is easy to take back later",
      ],
      0,
      "every yes to something you don't actually want is quietly a no to something else, usually your own time, energy, or priorities",
    ),
    q(
      'What does "your standing" mean?',
      [
        "How tall you are among your friends",
        "Your reputation or position within a group",
        "Your opinion about a decision",
      ],
      1,
      "your standing. This means your reputation or position within a group.",
    ),
    q(
      'In the Learning Corner, what does "to sit with something" mean?',
      [
        "To argue about it with someone",
        "To write it down immediately",
        "To think about an idea for a while without rushing to react",
      ],
      2,
      "to sit with something. This means to think about an idea for a while without rushing to react.",
    ),
  ]),
  quiz("en", "mind-fools-you", "why-we-fear-being-forgotten-v2", [
    q(
      "How does the host contrast being disliked with being forgotten?",
      [
        "Being disliked is loud and obvious, while being forgotten is silent",
        "Being disliked is rare, while being forgotten is common",
        "Being disliked is temporary, while being forgotten is dramatic",
      ],
      0,
      "Being disliked is loud. It's an argument, a cold reaction, an obvious sign that something's wrong, and you usually know it the moment it happens. Being forgotten is silent. Nobody announces it.",
    ),
    q(
      "What is the need for significance?",
      [
        "A wish to be famous among strangers",
        "A wish to have mattered and left a trace of your existence",
        "A wish to avoid every kind of conflict",
      ],
      1,
      "a desire not just to be liked in this moment, but to have mattered, to leave some trace that your existence made a difference to someone, somewhere",
    ),
    q(
      "What does being disliked still confirm?",
      [
        "That you should change your behavior",
        "That other people are being unfair",
        "That you existed and had an impact, even a negative one",
      ],
      2,
      "Being disliked still confirms you existed, you registered, you had an impact, even a negative one.",
    ),
    q(
      "Which ordinary habit does the host link to this fear?",
      [
        "Keeping old photos and saving text conversations",
        "Checking social media every hour",
        "Avoiding parties altogether",
      ],
      0,
      "It's part of why people keep old photos, save text conversations, tell the same stories about themselves at parties.",
    ),
    q(
      "What reframe does the host offer about significance?",
      [
        "It comes from being remembered by as many people as possible",
        "It comes from the real impact you had while you were present",
        "It comes from avoiding mistakes in front of others",
      ],
      1,
      "Significance was never really about being remembered by everyone, forever. It was about the actual, specific impact you had while you were present",
    ),
    q(
      'What is "a slow fade"?',
      [
        "A sudden and dramatic ending",
        "A quiet change in the weather",
        "A gradual, quiet ending rather than a sudden one",
      ],
      2,
      "a slow fade. This means a gradual, quiet ending, rather than a sudden one.",
    ),
    q(
      'In the Learning Corner, what does "to leave a mark" mean?',
      [
        "To have a lasting impact or influence on someone or something",
        "To damage something by accident",
        "To sign your name on a document",
      ],
      0,
      "to leave a mark. This means to have a lasting impact or influence on someone or something.",
    ),
  ]),
  quiz("en", "why-we-love", "what-a-red-flag-predicts-v2", [
    q(
      "What makes something a genuine red flag?",
      [
        "Any behavior that annoys you early on",
        "A pattern that predicts how someone treats people when things require real effort",
        "Something your friends dislike about a person",
      ],
      1,
      "A genuine red flag isn't a single quirky behavior. It's a pattern that predicts how someone treats people when a relationship requires real effort, patience, or accountability.",
    ),
    q(
      "Which behavior may be the most reliable predictor of trouble?",
      [
        "How quickly someone replies to your texts",
        "How tidy someone keeps their home",
        "How someone treats people who have no power over them",
      ],
      2,
      "how someone treats people who have no power over them.",
    ),
    q(
      "What happens in the halo effect?",
      [
        "We explain away behavior that contradicts our good impression",
        "We judge everyone by their worst moment",
        "We copy the habits of people we admire",
      ],
      0,
      "once we decide someone is attractive or exciting, we unconsciously start explaining away behavior that contradicts that impression",
    ),
    q(
      "Why do many people avoid naming a red flag out loud?",
      [
        "They are afraid of being proven wrong by friends",
        "It means admitting something might need to end or change",
        "They do not notice the warning signs at all",
      ],
      1,
      "Naming a red flag clearly, out loud, means admitting that something might need to end, or at least change.",
    ),
    q(
      "Which question does the host suggest asking?",
      [
        "How long have I already invested in this?",
        "Would other people approve of this partner?",
        "What would I tell a friend who described this exact behavior?",
      ],
      2,
      "if a friend described this exact behavior to me, about their own relationship, what would I tell them?",
    ),
    q(
      'What does "to look the other way" mean?',
      [
        "To deliberately ignore something you know is wrong",
        "To change direction while walking",
        "To look for a better option",
      ],
      0,
      "to look the other way. This means to deliberately ignore something you know is wrong.",
    ),
    q(
      'In the Learning Corner, what does "to hold someone accountable" mean?',
      [
        "To forgive them completely",
        "To make someone responsible for their actions",
        "To keep them company during a difficult time",
      ],
      1,
      "to hold someone accountable. This means to make someone responsible for their actions.",
    ),
  ]),
  quiz("en", "why-we-love", "why-silent-treatment-hurts-v2", [
    q(
      "What is stonewalling?",
      [
        "Shouting until the other person gives in",
        "Agreeing to everything to avoid a fight",
        "Withdrawing from a conflict and refusing to engage at all",
      ],
      2,
      "one person emotionally and often physically withdrawing from a conflict, refusing to engage at all.",
    ),
    q(
      "What message does the other person usually receive?",
      [
        "That you don't matter enough right now to even get a response",
        "That the argument is already forgotten",
        "That the other person wants to make peace",
      ],
      0,
      "you don't matter enough right now to even get a response.",
    ),
    q(
      "What do brain imaging studies find about social exclusion?",
      [
        "It makes people calmer over time",
        "It activates some of the same neural regions as physical pain",
        "It affects only people who are shy",
      ],
      1,
      "social exclusion activates some of the same neural regions involved in processing physical pain.",
    ),
    q(
      "Why can stonewalling feel unbearable even compared with conflict?",
      [
        "It always lasts for several days",
        "It is usually done on purpose to be cruel",
        "There is nothing to solve because the other person has left the interaction",
      ],
      2,
      "stonewalling gives you nothing. There's no problem you can actually solve, because the other person has left the interaction entirely",
    ),
    q(
      "What is often behind stonewalling?",
      [
        "Being flooded, and withdrawing as a self-protective shutdown",
        "A calm decision to end the relationship",
        "A plan to win the argument",
      ],
      0,
      "the person doing the stonewalling is often not trying to be cruel. Very often, they're flooded, exactly like episode three described, and withdrawing is their nervous system's version of the same self-protective shutdown.",
    ),
    q(
      'What does saying "I need fifteen minutes" turn the silence into?',
      ["A permanent decision", "A visible, temporary pause", "A hidden form of punishment"],
      1,
      "That single sentence turns invisible, painful silence into a visible, temporary pause",
    ),
    q(
      'In the Learning Corner, what is "a verdict on something"?',
      [
        "A short conversation about it",
        "A question you ask a friend",
        "A final judgment about its value or worth",
      ],
      2,
      "a verdict on something. This means a final judgment about the value or worth of something.",
    ),
  ]),
  quiz("en", "why-we-love", "why-small-arguments-escalate-v2", [
    q(
      "What separated couples who stayed together from those who split?",
      [
        "What happened in their bodies in the first few minutes of a disagreement",
        "How frequently they argued",
        "How much they had in common",
      ],
      0,
      "They were separated by what happened physiologically in the first few minutes of a disagreement.",
    ),
    q(
      "What happens in the body during flooding?",
      [
        "Your muscles relax and your mind slows down",
        "Heart rate spikes and stress hormones rise",
        "You become more patient with your partner",
      ],
      1,
      "heart rate spikes, stress hormones rise, and your nervous system starts treating your partner, in that moment, less like a partner and more like a threat to respond to.",
    ),
    q(
      "Why is an irrational fight usually not a character flaw?",
      [
        "Most couples argue about the same topics",
        "Both people usually want to win",
        "Flooding makes the calm, reasoning part of the brain go quiet",
      ],
      2,
      "because the part of the brain responsible for calm reasoning is exactly the part that goes quiet under flooding.",
    ),
    q(
      "How long a break do researchers recommend?",
      ["At least twenty minutes", "About two minutes", "Until the next day"],
      0,
      "a genuine break of at least twenty minutes, long enough for heart rate and stress hormones to actually come back down",
    ),
    q(
      "What should go along with the break?",
      [
        "A promise never to raise the topic again",
        "An agreement to return to the conversation once both people are calm",
        "Silence, so the other person feels the consequences",
      ],
      1,
      "with an explicit agreement to return to the conversation once both people are calm.",
    ),
    q(
      'What does "to feel heard" mean?',
      [
        "To hear a sound from far away",
        "To be given a lot of advice",
        "To feel that someone is genuinely listening to and understanding you",
      ],
      2,
      "to feel heard. This means to feel that someone is genuinely listening to and understanding you.",
    ),
    q(
      'In the Learning Corner, what does "to build something in" mean?',
      [
        "To include a feature or habit as a regular part of a routine",
        "To construct a house quickly",
        "To remove a problem completely",
      ],
      0,
      "to build something in. This means to include a feature or habit as a regular part of a system or routine.",
    ),
  ]),
  quiz("en", "why-we-love", "why-small-moments-matter-more-v2", [
    q(
      "How did the researchers study real couples?",
      [
        "By asking couples to describe their marriage",
        "By watching how they behaved in ordinary, everyday moments",
        "By interviewing their closest friends",
      ],
      1,
      "not asking them about their relationship, but watching how they behaved together in ordinary, everyday moments",
    ),
    q(
      "What is a bid for connection?",
      [
        "A formal request to change the relationship",
        "A competition between two partners",
        "A small, easy-to-miss attempt to get another person's attention, interest, or support",
      ],
      2,
      "a bid for connection: a small, often easy-to-miss attempt to get another person's attention, interest, or support.",
    ),
    q(
      "Which is an example of a bid for connection?",
      ["Sighing after a long day", "Planning a surprise trip", "Making a formal apology"],
      0,
      "Someone sighs after a long day. Also a bid.",
    ),
    q(
      "What was one of the strongest predictors of whether a relationship lasted?",
      [
        "How rarely the couple argued",
        "How consistently a partner turns toward small bids",
        "How often the couple took holidays",
      ],
      1,
      "how consistently a partner turns toward these tiny bids, instead of turning away or barely acknowledging them, was one of the strongest predictors of whether a relationship lasted.",
    ),
    q(
      "What matters most about turning toward a bid?",
      [
        "A big and emotional response",
        "A perfect romantic gesture",
        "Consistency across many small moments, not intensity",
      ],
      2,
      "What matters isn't intensity. It's consistency",
    ),
    q(
      'What is "a grand gesture"?',
      [
        "A large, dramatic romantic action",
        "A quiet moment at home",
        "A hand movement during a speech",
      ],
      0,
      "a grand gesture. This means a large, dramatic romantic action.",
    ),
    q(
      'In the Learning Corner, what does "to erode" mean?',
      [
        "To grow stronger over time",
        "To gradually wear away or weaken over time",
        "To end suddenly",
      ],
      1,
      "to erode. This means to gradually wear away or weaken over time.",
    ),
  ]),
  quiz("en", "why-we-love", "why-sorry-doesnt-always-fix-it-v2", [
    q(
      "How do researchers describe an apology?",
      [
        "A single sentence with one clear meaning",
        "A payment for a mistake",
        "A bundle of different ingredients, and different people need different ones",
      ],
      2,
      "an apology isn't really one single thing. It's closer to a small bundle of different ingredients",
    ),
    q(
      'Why can a genuine "I\'m sorry" still land as empty?',
      [
        "You offer the version that matters to you while they need a different one",
        "You said it too quietly to be heard",
        "You apologized for the wrong person's mistake",
      ],
      0,
      "If you're offering the version of an apology that matters most to you, and the other person needs a different one entirely",
    ),
    q(
      "Why can an apology offered too early fail?",
      [
        "The other person has not yet noticed the mistake",
        "It can be received as an attempt to end the discomfort quickly",
        "It sounds too formal",
      ],
      1,
      "It's received as an attempt to end the discomfort quickly, which, if we're honest, it sometimes is.",
    ),
    q(
      "What matters more than good intentions in an apology?",
      [
        "Offering a long explanation",
        "Apologizing as quickly as possible",
        "Acknowledging the real impact",
      ],
      2,
      "Acknowledging real impact matters more than good intentions",
    ),
    q(
      "How should words be paired with action?",
      [
        "With a specific next step about what you will do differently",
        "With a gift that shows you care",
        "With a promise that you will explain later",
      ],
      0,
      "And where possible, pairing words with an actual next step: not just this won't happen again, but here's specifically what I'll do differently.",
    ),
    q(
      'What does "in good faith" mean?',
      [
        "With a religious purpose",
        "With honest and sincere intentions",
        "With a lot of experience",
      ],
      1,
      "in good faith. This means with honest and sincere intentions.",
    ),
    q(
      'In the Learning Corner, how is "a bridge" used figuratively?',
      [
        "To mean an unfinished task",
        "To mean a place to stop and rest",
        "To mean something that connects two people or positions",
      ],
      2,
      "a bridge. Used here figuratively, to mean something that connects two people or positions.",
    ),
  ]),
  quiz("en", "why-we-love", "why-we-love-potential-v2", [
    q(
      "Who tends to show the fixer dynamic?",
      [
        "People who learned early that love has to be earned through effort",
        "People who have never had a serious relationship",
        "People who dislike being alone",
      ],
      0,
      "it tends to show up in people who, for very understandable reasons, learned early that love has to be earned through effort.",
    ),
    q(
      "What is the subtler trap of falling for potential?",
      [
        "You choose a partner who is too busy",
        "You fall for a story you write yourself, not the actual person",
        "You compare your partner with your friends' partners",
      ],
      1,
      "falling for potential lets you fall in love with a story you're writing yourself, rather than a person you're actually getting to know.",
    ),
    q(
      "Which kind of growth tends to last?",
      [
        "Growth that happens because a partner pushes for it",
        "Growth that happens quickly in a crisis",
        "Growth that comes from the person's own internal decision",
      ],
      2,
      "It's about who's doing the changing. Growth that comes from someone's own internal decision tends to last.",
    ),
    q(
      "What often happens months or years later?",
      [
        "The partner hasn't changed much and the one who loved the potential is exhausted",
        "Both people have grown and feel grateful",
        "The couple moves on without any regrets",
      ],
      0,
      "Months or years later, that someone often hasn't changed much at all, and the person who loved the potential is left exhausted",
    ),
    q(
      "Which question does the host suggest asking?",
      [
        "Would my friends approve of this person's plans?",
        "Would I still choose this relationship if they never changed again?",
        "How soon will this person be ready to change?",
      ],
      1,
      "if this person never changed one more day past today, would this still be a relationship you'd choose?",
    ),
    q(
      'In the Learning Corner, what does "to lean in" mean?',
      [
        "To rest your body against a wall",
        "To listen very quietly",
        "To commit more deeply to something rather than step back",
      ],
      2,
      "to lean in. Used here to mean to commit more deeply to something, rather than step back from it.",
    ),
    q(
      'What does "to hold something together" mean?',
      [
        "To keep something functioning, often through significant effort",
        "To carry something heavy",
        "To collect things in one place",
      ],
      0,
      "to hold something together. This means to keep something functioning, often through significant effort.",
    ),
  ]),
  quiz("en", "why-we-love", "why-we-push-away-good-people-v2", [
    q(
      "Which behavior does the host mention?",
      [
        "Planning dates far in advance",
        "Picking small fights and pulling away when things start to feel good",
        "Asking a partner for constant reassurance",
      ],
      1,
      "Picking small fights. Assuming it won't last. Pulling away right when things start to feel good.",
    ),
    q(
      "What is the fear really about?",
      [
        "Losing your independence",
        "Being too dependent on money",
        "Being truly seen, flaws and all",
      ],
      2,
      "It's rarely a fear of closeness itself. It's a fear of what closeness eventually requires: being truly seen, flaws and all",
    ),
    q(
      "Why does distance feel safe?",
      [
        "If no one fully knows you, they can't fully reject the real you",
        "It gives you time to meet other people",
        "It proves that you are independent",
      ],
      0,
      "If you never fully let someone in, they can never fully reject the real you",
    ),
    q(
      "Why might steady love feel suspicious?",
      [
        "Steady partners are often boring",
        "If you never experienced reliable love early on, it feels unfamiliar",
        "Calm relationships rarely last",
      ],
      1,
      "for people who didn't experience steady, reliable love early on, genuine steadiness can actually feel suspicious.",
    ),
    q(
      "What does the host suggest telling yourself?",
      [
        "This person must be hiding something",
        "I should end this before it ends me",
        "This isn't about them, this is the old alarm going off",
      ],
      2,
      "this isn't about them, this is the old alarm going off.",
    ),
    q(
      'What does "to let someone in" mean?',
      [
        "To allow someone emotional closeness or access to your true feelings",
        "To open a door for a guest",
        "To invite someone to a party",
      ],
      0,
      "to let someone in. This means to allow someone emotional closeness or access to your true feelings.",
    ),
    q(
      'In the Learning Corner, what does "to brace for something" mean?',
      [
        "To celebrate in advance",
        "To mentally prepare yourself for something difficult",
        "To forget about a problem",
      ],
      1,
      "to brace for something. This means to mentally prepare yourself for something difficult.",
    ),
  ]),
];
