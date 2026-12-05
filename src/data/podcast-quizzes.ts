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
      "What does the guest ask for so they can use their phone in the room?",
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
        "A step for real emergencies only",
        "A job for the landlord to notice first",
        "A normal part of living in a home",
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
        "To leave a job very quickly",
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
        "Could you tell me by Wednesday whether the new date works for you?",
        "Reply when you can",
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

/**
 * Quizzes for 36 newly published English dialogue episodes (round 51): the re-voiced "Why We're Tired All the Time",
 * "Why Friendships Fade", "Why We Talk Past Each Other" and "Why We're Bad With Money" series, all C1. Like the
 * earlier extra rounds they are NOT in PODCAST_QUIZZES; they are seeded by their own migration, which is a no-op for
 * any episode that does not exist in the database.
 *
 * `evidence` is verbatim from the published v2 transcripts in the Podcast workspace (kept outside this repo).
 */
export const PODCAST_QUIZZES_R51: PodcastQuiz[] = [
  quiz("en", "tired-all-the-time", "why-sleep-debt-feels-invisible-v2", [
    q(
      "What did the famous experiment find about people limited to six hours in bed for two weeks?",
      [
        "Their attention and mental tasks got as bad as after two nights without sleep",
        "Their attention improved a little once their bodies adapted to the schedule",
        "Their mood dropped a lot, but their mental tasks stayed as sharp as they were before",
      ],
      0,
      "the deficits in attention and other mental tasks were as large as what you'd see after going without sleep for as much as two full nights.",
    ),
    q(
      "How did the participants' own feeling of sleepiness change during the experiment?",
      [
        "It kept rising in step with their falling performance every single day of the study",
        "It dropped sharply after the first night and stayed low",
        "It rose a little, then levelled off while their performance kept falling",
      ],
      2,
      "the ratings rose a little at first and then barely moved. Their performance kept falling, but their own feeling of sleepiness levelled off after a few days.",
    ),
    q(
      "Why do the hosts compare coffee to turning off a smoke alarm?",
      [
        "It warns you of danger just before you fall asleep",
        "It cures the tiredness behind the alarm for good",
        "It quiets the warning while the need for sleep keeps piling up",
      ],
      2,
      "Caffeine works mainly by blocking the chemical that makes you feel sleepy. The need for sleep is still piling up in the background. It's like turning off a smoke alarm.",
    ),
    q(
      "What is the problem with sleeping for ten hours on Saturday?",
      [
        "It makes you need even more sleep on Saturday night",
        "It can push the body clock later and make Sunday night harder",
        "It cancels the benefit of sleeping well on every night during the week",
      ],
      1,
      "the habit can push your body clock later, so Sunday night gets even harder.",
    ),
    q(
      "What is the first step the hosts suggest for someone with sleep debt?",
      [
        "Write down when you go to bed and when you wake up, for one week",
        "Go to bed an hour earlier every night, starting tonight",
        "Give up coffee for the first week, then slowly restart",
      ],
      0,
      "For one week, write down when you go to bed and when you wake up.",
    ),
    q(
      "Why do the hosts suggest moving bedtime only fifteen minutes earlier?",
      [
        "Small changes survive, while big promises are dropped quickly",
        "Fifteen minutes is exactly the amount of sleep that most adults are missing",
        "Bigger changes confuse the body clock for several weeks",
      ],
      0,
      "Small changes survive. Big promises die by Wednesday.",
    ),
    q(
      "When do the hosts say someone should talk to a doctor?",
      [
        "When they feel tired after six hours of sleep on a busy week",
        "When they are sleeping a lot and still exhausted, or snore heavily",
        "When they need coffee to feel awake before work",
      ],
      1,
      "if you're sleeping a lot and still exhausted, or someone has noticed you snore heavily or stop breathing at night, that's worth talking to a doctor about.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-we-scroll-at-1am-v2", [
    q(
      "What does the term bedtime procrastination mean?",
      [
        "Going to bed later than planned for no outside reason",
        "Delaying bedtime because of a deadline or a crying baby",
        "Going to bed early to avoid dealing with the day",
      ],
      0,
      "It means going to bed later than you planned, without any outside reason, even though you know you'll feel worse for it.",
    ),
    q(
      "Why does going to bed feel like giving something away at the end of a busy day?",
      [
        "Going to bed means admitting you wasted the whole evening",
        "Bedtime is the only time you get to see your family",
        "The late hours are the first time all day nobody needs anything from you",
      ],
      2,
      "for the first time all day, nobody needs anything from you.",
    ),
    q(
      "Why does a feed keep people watching longer than a book or a television episode?",
      [
        "It gets more interesting the longer you watch it",
        "It has no natural ending, so the stopping cue disappears",
        "Each video is shorter than a chapter, so it is easy to finish",
      ],
      1,
      "A feed has no ending at all. Psychologists call those natural endings stopping cues, and infinite scroll deletes them.",
    ),
    q(
      "What makes an unpredictable feed hold our attention so strongly?",
      [
        "Every video is chosen to be equally exciting",
        "Most videos are boring, but the next one might be great",
        "Most videos are good, so stopping feels like losing something",
      ],
      1,
      "Most videos are boring, and then one is great, and that kind of uncertain reward can hold attention strongly. The next one might be the good one.",
    ),
    q(
      "What is the first change the hosts suggest to reduce late-night scrolling?",
      [
        "Delete every social media app on your phone for a whole month",
        "Go to bed an hour earlier whatever happens",
        "Give the free hour a real home earlier in the evening",
      ],
      2,
      "give the free hour a real home earlier in the evening.",
    ),
    q(
      "Why do the hosts suggest charging the phone across the room?",
      [
        "The light from the screen cannot reach your eyes",
        "You will not hear any notifications that might wake you during the night",
        "Walking over is a small effort that beats good intentions",
      ],
      2,
      "Your tired brain will not walk across a cold floor for one more video. That small bit of friction wins more often than good intentions.",
    ),
    q(
      "How can a grayscale screen help at night?",
      [
        "It makes the feed less exciting, so it is easier to leave",
        "It rests the eyes so you fall asleep faster once the lights are off",
        "It hides the videos so you can only read the captions",
      ],
      0,
      "It can make the feed less exciting, and a boring feed is easier to leave.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-sunday-evenings-feel-heavy-v2", [
    q(
      "Why can the Sunday scaries appear even if you like your job?",
      [
        "Weekend activities are tiring and leave you too drained to relax on Sunday",
        "Mondays are secretly harder than every other day",
        "Your brain pictures the whole week arriving in one big wave",
      ],
      2,
      "your brain looks ahead, sees a week full of tasks, messages, and meetings, and imagines all of it arriving in one big wave.",
    ),
    q(
      "What is social jet lag?",
      [
        "Tiredness that comes from travelling away for the weekend",
        "A body clock that drifts because of later weekend bedtimes and wake-ups",
        "Feeling lonely after spending a weekend with friends",
      ],
      1,
      "Many of us stay up late and sleep in on weekends, so by Sunday night our body clock has drifted. Researchers call this social jet lag.",
    ),
    q(
      "What does the ten-minute Sunday closing ritual involve?",
      [
        "Writing down the three things that matter on Monday",
        "Checking every work email to clear the inbox before you log off",
        "Planning the whole week hour by hour in a detailed spreadsheet",
      ],
      0,
      "Write down the three things that matter on Monday, and put your clothes or bag in place.",
    ),
    q(
      "Why does writing the plan down help with worry?",
      [
        "A written list forces you to start the work earlier",
        "Once it exists outside your head, it often feels smaller",
        "It proves that Monday is much quieter than you had feared",
      ],
      1,
      "Once it exists outside your head, it often feels smaller.",
    ),
    q(
      "What do the hosts advise about sleep on the weekend?",
      [
        "Never sleep later than seven in the morning",
        "Sleep as late as you like on Saturday and nap on Sunday afternoon",
        "Keep your wake-up time fairly close to your usual",
      ],
      2,
      "try to keep your wake-up time fairly close to your usual. It helps keep the body clock from drifting",
    ),
    q(
      "What does the host mean by giving the week a better first page?",
      [
        "Plan something nice for Monday so it is not only work",
        "Do the hardest task first thing on Monday morning",
        "Start a new diary and write one page about the week ahead",
      ],
      0,
      "Give Monday a small positive anchor, so your brain has something nice waiting there, not just the work.",
    ),
    q(
      "Why do the hosts suggest keeping the phone away for the last hour or two of Sunday?",
      [
        "Other people's weekends can make your own feel smaller",
        "Work messages arrive and spoil the evening",
        "The screen light delays your body clock until late on Monday morning",
      ],
      0,
      "With other people's weekends. You open your phone, and everyone seems to have spent Saturday on a mountain, at a wedding, or in a perfect brunch. Meanwhile you did laundry and watched television. It makes your own weekend feel smaller, right at the moment you're already low.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-rest-doesnt-feel-restful-v2", [
    q(
      "How do the hosts separate rest from inactivity?",
      [
        "Rest gives a break to the part of you that is actually depleted",
        "Rest needs a plan, while inactivity is always lazy",
        "Rest is only physical, while inactivity is only mental, and the two never overlap",
      ],
      0,
      "Rest means giving the part of you that is actually depleted a break.",
    ),
    q(
      "What is psychological detachment?",
      [
        "Focusing hard on one calm hobby for a while",
        "Mentally switching off from what tired you",
        "Staying away from people to feel calmer",
      ],
      1,
      "psychological detachment. It means actually mentally switching off from the thing that tired you.",
    ),
    q(
      "What kind of rest suits someone with sensory tiredness?",
      [
        "A busy night out with friends",
        "Quiet, dim light and less input",
        "A film with the phone beside you",
      ],
      1,
      "the best rest for that can be quiet, dim light, and less input, not more entertainment.",
    ),
    q(
      'What does "your head is in a courtroom" describe?',
      [
        "Resting while feeling you should be productive",
        "Arguing with someone who tells you to relax at home",
        "Being too tired to move from the sofa after work",
      ],
      0,
      "If you're resting but secretly feeling that you should be doing something productive, your body is on the sofa but your head is in a courtroom.",
    ),
    q(
      "What does the host say suits someone who is tired from making decisions?",
      [
        "A long walk in the park without any headphones",
        "An evening of company with a close friend",
        "Something with no choices, like a routine",
      ],
      2,
      "if it's decisions, you want something with no choices, like a simple routine.",
    ),
    q(
      "Why does rest work better with a clear start and a clear end?",
      [
        "Short rests are scientifically better than long ones",
        "A timer stops you from falling asleep by accident and wasting the break",
        "The brain can relax when it feels safe to switch off",
      ],
      2,
      "If you say, from two to three, I'm resting, your brain can relax into it. If rest is just whatever time is left over, it never feels safe to switch off.",
    ),
    q(
      "What is the purpose of a small ritual, like making tea?",
      [
        "It makes the rest last longer than planned",
        "It tells your body that now you are stopping",
        "It replaces the need for a full night's sleep",
      ],
      1,
      "The ritual tells your body, now we're stopping.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-caffeine-stops-working-v2", [
    q(
      "How does caffeine stop you feeling sleepy?",
      [
        "It removes adenosine from the brain completely within a few minutes",
        "It gives the brain extra energy to burn",
        "It blocks the receptors where adenosine would attach",
      ],
      2,
      "Caffeine has a similar shape, so it sits in the receptors where adenosine would normally attach, and it blocks them.",
    ),
    q(
      "What happens in the brain when you drink caffeine every day?",
      [
        "It builds more receptors for adenosine to land on",
        "It makes more adenosine every morning to match the caffeine",
        "It breaks down caffeine faster than before, so it wears off sooner",
      ],
      0,
      "If you drink caffeine every day, your brain can respond by building more receptors. More places for adenosine to land.",
    ),
    q(
      "What may a regular drinker's morning coffee mainly be doing?",
      [
        "Relieving mild withdrawal and bringing them back to normal",
        "Lifting them well above their normal level",
        "Giving them extra energy through the pleasure of the daily ritual itself",
      ],
      0,
      "The coffee brings you back to normal. Not above normal. Just normal.",
    ),
    q(
      "Why can a coffee at three in the afternoon be a problem?",
      [
        "It makes you eat more at dinner and sleep badly afterwards",
        "It stops the next morning's coffee from working as well",
        "It may still be partly in your system at eight",
      ],
      2,
      "a coffee at three in the afternoon may still be partly in your system at eight in the evening.",
    ),
    q(
      "What caffeine cutoff do many sleep guidelines suggest?",
      [
        "Avoiding caffeine after lunch",
        "Avoiding caffeine for at least six hours before bed",
        "Avoiding caffeine for about three hours before going to bed",
      ],
      1,
      "Many sleep guidelines suggest avoiding caffeine for at least six hours before bed",
    ),
    q(
      "How do the hosts suggest resetting your tolerance?",
      [
        "Stop all caffeine suddenly for a month",
        "Cut down gradually over a week or two",
        "Switch from coffee to energy drinks",
      ],
      1,
      "Cut down gradually, over a week or two, rather than suddenly.",
    ),
    q(
      "According to the hosts, what is the best energy boost?",
      [
        "A strong coffee at the right moment",
        "A regular night's sleep",
        "A short walk in daylight",
      ],
      1,
      "The best energy boost is still the boring one, a regular night's sleep.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-we-cant-start-good-habits-or-quit-bad-ones-v2", [
    q(
      "Why is a habit like checking the phone every morning so hard to break?",
      [
        "Its reward arrives within a second of the action",
        "Its cost comes first, so the brain learns to avoid it",
        "It takes more effort than going for a run",
      ],
      0,
      "The reward comes immediately. Within a second of opening your phone, you get something.",
    ),
    q(
      "How is the structure of running different from the phone habit?",
      [
        "The reward comes at once but the cost arrives months later",
        "Running has no cue, so the brain never starts the routine",
        "The cost comes first and the reward is much later and mostly invisible",
      ],
      2,
      "The cost comes first: effort, tiredness, cold weather. The reward comes much later, and it's mostly invisible.",
    ),
    q(
      "What did the study by Phillippa Lally and colleagues find about building a habit?",
      [
        "It took exactly twenty-one days for nearly everyone who tried",
        "It took about two weeks, whatever the habit, for most people",
        "It took about sixty-six days on average to feel automatic",
      ],
      2,
      "the average time to feel automatic was about sixty-six days. And it varied hugely",
    ),
    q(
      "What did the same study find about missing a day?",
      [
        "Missing a single day made little difference",
        "One missed day reset the habit back to zero",
        "A missed day only mattered after the first month",
      ],
      0,
      "missing a single day made little difference.",
    ),
    q(
      "How do the hosts suggest starting a new habit like running?",
      [
        "Commit to a full hour every day to build early momentum",
        "Make it very small: put on your running shoes",
        "Wait until you feel motivated and well rested enough to begin",
      ],
      1,
      "Make the habit very small. Not run for an hour, but put on your running shoes and step outside.",
    ),
    q(
      "What is the better way to quit a bad habit?",
      [
        "Remove the cue and the reward completely from your day",
        "Fight it with more willpower every single morning",
        "Replace the routine while keeping the cue and the reward",
      ],
      2,
      "You rarely win by removing a habit. You win by replacing the routine and keeping the cue and the reward.",
    ),
    q(
      "Which is an example of an if-then plan?",
      [
        "If you miss a run, you run twice as long the next day to catch up",
        "If you feel too tired to run, you walk around the block",
        "If you feel too tired, you pause the habit until next month and then restart",
      ],
      1,
      "If you feel too tired to run, then you just put on your shoes and walk around the block.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-the-afternoon-slump-hits-v2", [
    q(
      "What is a big part of the afternoon slump, even for people who skip lunch?",
      [
        "A drop in blood sugar after a small breakfast",
        "A natural dip in alertness in the early afternoon",
        "The warm, stuffy air in crowded offices during the middle of the day",
      ],
      1,
      "There's a peak in the late morning, and then there's a natural dip in the early afternoon",
    ),
    q(
      "Which of these can make the dip deeper?",
      [
        "Sitting still for hours in dim light",
        "Drinking too much cold water at lunch",
        "Walking outside in the sun before lunch",
      ],
      0,
      "If you've been sitting still for hours, in dim indoor light, your body gets very little signal to stay alert.",
    ),
    q(
      "How do the hosts suggest planning the day around the dip?",
      [
        "Do emails first thing and keep the hardest report for the dip",
        "Demanding thinking in late morning, easier tasks for the dip",
        "Work in one long block without breaks to keep momentum going",
      ],
      1,
      "do your most demanding thinking in the late morning, when you're sharpest, and save easier tasks, like emails, admin, and routine work, for the dip.",
    ),
    q(
      "Why does a ten-minute walk help during the slump?",
      [
        "Light and movement both tell your body to be alert",
        "It burns off the sugar from lunch",
        "It gives you some quiet time alone to think about your work",
      ],
      0,
      "A ten-minute walk, ideally outside, does two things: light and movement both tell your body to be alert.",
    ),
    q(
      "What do the hosts say about napping?",
      [
        "About an hour is best, so you wake up fully refreshed and alert",
        "Five minutes is enough, and longer naps never help anyone at all",
        "Ten to twenty minutes, as longer naps can leave you groggy",
      ],
      2,
      "A short one can work well. Ten to twenty minutes is often suggested. Longer naps can leave some people groggy, which is called sleep inertia.",
    ),
    q(
      "Why is the advice to do hard work in the morning not universal?",
      [
        "Morning people are less alert than evening people at nine",
        "The afternoon dip disappears for people who sleep well",
        "For an evening person, the best hours for demanding work may come later",
      ],
      2,
      "For an evening person, the peak of alertness may come later in the day, so the best hours for demanding work may be mid-afternoon or even the evening.",
    ),
    q(
      "What simple experiment do the hosts suggest to learn your own rhythm?",
      [
        "Skip lunch for a week and record your energy",
        "Rate how alert you feel every two hours for a week",
        "Time how long each of your naps lasts, every afternoon for a week",
      ],
      1,
      "For a week, note down every two hours how alert you feel, from one to five.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-we-feel-guilty-when-we-rest-v2", [
    q(
      "What is the identity layer behind the guilt we feel when we rest?",
      [
        "We learn that our value is tied to our output",
        "We were taught as children that resting is unhealthy",
        "We compare our rest with our friends' rest",
      ],
      0,
      "we learn that our value is tied to our output. So when we stop producing, even for a good reason, it feels like we've stopped being worth something.",
    ),
    q(
      "What did the 2017 study by Silvia Bellezza find about people in the United States?",
      [
        "Someone who is always busy is seen as more important and in demand",
        "Someone who is always busy is seen as disorganised",
        "Someone with a lot of free time is seen as more successful and more relaxed",
      ],
      0,
      "in the United States, people tend to see someone who's always busy as more important and in demand than someone with a lot of free time.",
    ),
    q(
      "How has technology made rest harder, according to the hosts?",
      [
        "Screens keep us awake, so we rest for far fewer hours",
        "Apps now track our rest, so we feel measured all the time",
        "Work lives in your phone, so rest is never fully separated from work",
      ],
      2,
      "technology has erased the borders. Work lives in your phone.",
    ),
    q(
      "Why is guilty rest not good rest?",
      [
        "You fall asleep too late and feel worse for the whole next day",
        "You pay the cost of resting without getting the benefit",
        "You use up the time you needed for work",
      ],
      1,
      "You get the cost of resting, the lost time, without the benefit.",
    ),
    q(
      "How do the hosts suggest we reframe rest?",
      [
        "As a reward that we earn only after finishing everything on the list",
        "As part of how work is possible, like recovery in training",
        "As the opposite of work, with its own separate rules",
      ],
      1,
      "It's not the opposite of work. It's part of how work is possible. Coaches generally treat recovery as part of training",
    ),
    q(
      "Why does writing the email on a note for Monday help?",
      [
        "Writing it down makes the email shorter and quicker to send on Monday",
        "Once it is written, the brain can let go of the reminder",
        "The note proves to your boss you are still working while you rest",
      ],
      1,
      "Often the guilt is just your brain holding a reminder. Once it's written, the brain can let go.",
    ),
    q(
      "What is the hosts' final thought about rest?",
      [
        "You earn your rest once your most important work is done for the day",
        "You should rest only when your body demands it, never before",
        "You may rest as a person, not because you completed enough tasks",
      ],
      2,
      "You're allowed to rest because you're a person, not because you've completed enough tasks.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "why-burnout-creeps-up-v2", [
    q(
      "Which two of the three parts of burnout, as described by Christina Maslach, come first?",
      [
        "Deep exhaustion, and cynicism or distance",
        "Constant anger at colleagues, and a loss of appetite",
        "Poor sleep for months, and worry about money and bills",
      ],
      0,
      "The first is exhaustion, a deep, long-lasting tiredness that sleep doesn't fix. The second is cynicism or distance, where you start to feel negative about your work, or detached from the people you help.",
    ),
    q(
      "What is the key word in the World Health Organization's description of burnout?",
      [
        "Chronic: a long period of stress without recovery",
        "Sudden: one very bad week at work or a single crisis",
        "Personal: a weakness in the way someone copes with stress",
      ],
      0,
      "The key word is chronic. It's not one bad week. It's a long period of stress without enough recovery.",
    ),
    q(
      "Why do people who are very committed to their jobs risk burnout?",
      [
        "When you care about your work, you push through the warning signs",
        "They work more hours than everyone else on the team",
        "They are less likely to ask a doctor for help",
      ],
      0,
      "when you care about your work, you push through the warning signs.",
    ),
    q(
      "How do researchers often describe burnout, rather than as a personal weakness?",
      [
        "As a result of too many hours of sleep debt and stress",
        "As a mismatch between the person and the job",
        "As a mistake in choosing the wrong career",
      ],
      1,
      "burnout as less about personal weakness and more about a mismatch between the person and the job.",
    ),
    q(
      "Which is given as an example of a poor fit between person and job?",
      [
        "Long hours that come with a big pay rise",
        "A close team that gives you honest feedback",
        "A lot of effort with no recognition",
      ],
      2,
      "A manageable workload but no control over how you do it. Or a lot of effort with no recognition. Or a team where you feel isolated.",
    ),
    q(
      "Why can a bubble bath and a vacation fail to fix burnout?",
      [
        "Baths and holidays are too short to affect long-term stress",
        "A vacation only fixes physical tiredness, not mental tiredness",
        "If you think it is only your fault, you are disappointed when it comes back",
      ],
      2,
      "if you think burnout is only your fault, you'll try to fix it with a bubble bath and a vacation, and then be disappointed when it comes back.",
    ),
    q(
      "Why do the hosts suggest talking to someone about burnout?",
      [
        "A manager can quickly remove most of your work once they know",
        "It grows in silence, and saying it out loud brings relief",
        "Friends can diagnose burnout more accurately than most doctors can",
      ],
      1,
      "Burnout grows in silence, and often the relief of saying it out loud is bigger than people expect.",
    ),
  ]),
  quiz("en", "tired-all-the-time", "what-real-recovery-looks-like-v2", [
    q(
      "Which of these is one of the four kinds of recovery experience?",
      [
        "Competition: beating a friend at a board game or quiz",
        "Productivity: finishing a long list of household chores",
        "Mastery: learning an instrument or a sport",
      ],
      2,
      "The third is mastery, doing something challenging that has nothing to do with work, like learning an instrument or a sport.",
    ),
    q(
      "Why can a hobby feel more restoring than lying down?",
      [
        "A hobby tires the body so that you sleep much better at night",
        "A hobby keeps your mind on work in a gentle, indirect way",
        "A little challenge gives your brain a sense of progress",
      ],
      2,
      "a little challenge in a different area gives your brain a sense of progress, which can help refill the tank that work empties.",
    ),
    q(
      "What does control mean as a kind of recovery experience?",
      [
        "Controlling your emotions in hard conversations",
        "Having a say in how you spend your free time",
        "Keeping a strict schedule for the whole week",
      ],
      1,
      "And the fourth is control, having a say in how you spend your free time.",
    ),
    q(
      "How do the hosts describe recovery in this final episode?",
      [
        "A pattern of small, boring choices, repeated",
        "A perfect routine you follow strictly every day of the week",
        "A big project to complete over one long weekend away",
      ],
      0,
      "Recovery isn't a project. It's not a perfect routine. It's a pattern of small, boring choices repeated until your baseline changes.",
    ),
    q(
      "What lesson does the recap give about caffeine?",
      [
        "Drink stronger coffee to cover short nights at work",
        "Use an earlier cutoff and fewer cups, never to cover debt",
        "Drink it only after a heavy lunch, never at night",
      ],
      1,
      "The lesson: earlier cutoff, fewer cups, and don't use it to cover sleep debt.",
    ),
    q(
      "What monthly item is added to the simple checklist?",
      [
        "An honest check of your energy and mood",
        "A full week off work with no screens or email",
        "A review of every habit streak on your calendar app",
      ],
      0,
      "one monthly item, an honest check: how's my energy, my mood, my interest in things?",
    ),
    q(
      "What should you do on a bad week when everything falls apart?",
      [
        "Wait until next month and restart every habit at once",
        "Make up for it with a big weekend of rest",
        "Start again without drama, with the smallest version of the habit",
      ],
      2,
      "Then you start again, without drama. Remember the habit study: missing a day doesn't undo the process. You come back to the smallest version.",
    ),
  ]),
  quiz("en", "friendships-fade", "why-adult-friendships-get-harder-v2", [
    q(
      "What made friendships so easy to make at school?",
      [
        "Teachers organised friendship activities every week for the whole class",
        "You spent hours with the same people without having to plan it",
        "Children are less afraid of being rejected",
      ],
      1,
      "Six hours a day, five days a week, with the same people, and nobody had to plan any of it. Friendship basically happened to you.",
    ),
    q(
      "What three ingredients do school and university give you automatically?",
      [
        "Shared hobbies, similar ages, and regular text messages daily",
        "Common goals, equal status, and teachers who guide you well",
        "Proximity, repeated unplanned contact, and a setting to open up",
      ],
      2,
      "three ingredients: proximity, repeated unplanned contact, and a setting where people feel comfortable opening up.",
    ),
    q(
      "Why do friendships with coworkers often stay shallow?",
      [
        "Talk stays on tasks, and their opinion can affect your promotion",
        "Coworkers never have enough hours together in a normal week",
        "People at work are not that interested in friendship at all",
      ],
      0,
      "You're there for tasks, so the conversations stay shallow, and there's often a little politics or competition in the background. It's hard to open up to someone whose opinion affects your promotion.",
    ),
    q(
      "What does the research on the liking gap show?",
      [
        "People underestimate how much others enjoyed their company",
        "People overestimate how funny they are in a conversation",
        "People forget most of their conversations within a day or two",
      ],
      0,
      "People consistently underestimate how much others enjoyed their company after a conversation.",
    ),
    q(
      "How do the hosts suggest lowering the cost of meeting someone?",
      [
        "Invite everyone you know to a big party",
        "Suggest a twenty minute walk instead of a long dinner",
        "Wait until the whole group has a free weekend to meet up together",
      ],
      1,
      "A twenty minute walk is easier to say yes to than a long dinner.",
    ),
    q(
      "What is the first piece of advice for making an adult friendship?",
      [
        "Aim for a few deep conversations instead of many chats",
        "Join a completely new club each year to meet people",
        "Aim for a weekly or monthly thing, not a grand friendship",
      ],
      2,
      "don't aim for a grand friendship, aim for a weekly or monthly thing. The same class, the same running route, the same Thursday lunch.",
    ),
    q(
      "What does the third piece of advice involve?",
      [
        "Sharing a personal secret early on to speed up trust between you",
        "Asking a friend to introduce you to more people from their circle",
        "Moving one conversation a little deeper with a simple question",
      ],
      2,
      "Third, move one conversation slightly deeper. Not a confession. Just, how are you really finding the new job?",
    ),
  ]),
  quiz("en", "friendships-fade", "why-we-stop-replying-to-friends-v2", [
    q(
      "How does reading a message and deciding to answer later cause trouble?",
      [
        "It makes you forget the message completely within a few days",
        "It teaches the friend to expect slower replies from you later",
        "It turns a simple message into a task needing time and energy",
      ],
      2,
      "you've just turned a simple message into a task. A task that needs time, energy, and a good enough reply.",
    ),
    q(
      "What is the intention-action gap?",
      [
        "You do something automatically without knowing why",
        "You mean to do something, but meaning is not the same as doing",
        "You plan too many things at once and cannot finish any of them in time",
      ],
      1,
      "Psychologists call this the intention-action gap. You mean to do something, but meaning isn't the same as doing.",
    ),
    q(
      "What does the term reply debt describe?",
      [
        "The longer the silence lasts, the higher the price of ending it",
        "The more messages you send, the more replies you owe",
        "The faster you reply, the more your friend expects",
      ],
      0,
      "The longer the silence, the higher the price of ending it. You could call it reply debt.",
    ),
    q(
      "What bias do the hosts describe about silence?",
      [
        "We assume friends reply faster than they really do",
        "We blame the friend who writes last for ending the conversation",
        "We judge our own silence by our intentions and other people's by the result",
      ],
      2,
      "We judge our own silence by our intentions and other people's silence by the result.",
    ),
    q(
      "What do the hosts say about the quality of the reply?",
      [
        "A short, imperfect message is better than a perfect one",
        "A long apology is better than a short note after weeks",
        "A reply is only worth sending once you have good news to share",
      ],
      0,
      "A short, honest, imperfect message is better than a perfect one that never arrives.",
    ),
    q(
      "Why do the hosts suggest sending a voice note?",
      [
        "It lets you explain the long silence in detail",
        "It takes thirty seconds and feels warmer than text",
        "It proves you were busy rather than ignoring the message",
      ],
      1,
      "It takes thirty seconds, it feels warmer than text, and there's no pressure to be neat.",
    ),
    q(
      "What should you do if you cannot talk right now?",
      [
        "Tell them they matter and promise a time, then keep it",
        "Wait until you can write something long and careful enough",
        "Send an emoji and say nothing else until you have more time",
      ],
      0,
      "can't talk now, but so glad you wrote, I'll call you Sunday. That tells the person they matter, and it buys you time honestly. And if you promise a time, keep it.",
    ),
  ]),
  quiz("en", "friendships-fade", "why-we-should-catch-up-never-happens-v2", [
    q(
      "Why is the phrase we should catch up a plan with the important parts missing?",
      [
        "It has no clear reason to meet",
        "It never says whether you want to call, text or meet in person",
        "It has no day, no place and nobody responsible",
      ],
      2,
      "There's no day in it, no place, no person responsible.",
    ),
    q(
      "What does diffusion of responsibility mean?",
      [
        "When one person does all the work, the others relax",
        "When people share a task, it gets done faster and with less effort",
        "When a task belongs to everyone, it belongs to no one",
      ],
      2,
      "When a task belongs to everyone, it belongs to no one.",
    ),
    q(
      "Why is saying we should catch up often not a real promise?",
      [
        "It is said by people who dislike each other",
        "It is a social ritual that closes the moment warmly",
        "It is used to avoid a longer conversation about money",
      ],
      1,
      "It's a social ritual, like how are you. We say it to close the moment warmly.",
    ),
    q(
      "Why do people who really want to meet still not do it?",
      [
        "They believe the other person is too busy for them",
        "The effort looks big and the benefit looks vague and far away",
        "They think the friendship is already over for good",
      ],
      1,
      "That effort looks big, and the benefit looks vague and far away.",
    ),
    q(
      "What does research on implementation intentions show?",
      [
        "People are more likely to act if they decide when and where in advance",
        "People are more likely to act if they tell their friends all of their plans",
        "People are more likely to act if they keep plans flexible",
      ],
      0,
      "people are much more likely to do something if they decide when and where in advance.",
    ),
    q(
      "Why is a recurring plan a good idea?",
      [
        "It means you meet more often than you did before",
        "It forces you to say yes to every invitation you get",
        "It removes the need to decide each time, where most plans fail",
      ],
      2,
      "a recurring plan is gold. It removes the need to decide each time, which is where most plans fail.",
    ),
    q(
      "What should you do when a plan falls through?",
      [
        "Reschedule right away with another specific date",
        "Wait for the friend to suggest a new date when they are free",
        "Drop the plan and try again next year",
      ],
      0,
      "Then reschedule right away, with another specific date.",
    ),
  ]),
  quiz("en", "friendships-fade", "why-a-group-chat-can-feel-lonely-v2", [
    q(
      "What is ambient awareness?",
      [
        "Feeling safe because many of your friends are nearby",
        "Knowing what is going on in someone's life without actually talking",
        "Noticing when a friend is upset while you are in person",
      ],
      1,
      "ambient awareness, knowing what's going on in someone's life without actually talking.",
    ),
    q(
      "What are group chats often terrible at, according to the hosts?",
      [
        "Sharing real feelings and problems",
        "Sending quick jokes and photos to keep the chat lively",
        "Keeping people in regular contact",
      ],
      0,
      "self-disclosure, sharing real feelings and problems. Group chats are great at the first and often terrible at the second.",
    ),
    q(
      "Why does a serious message in a group chat often get little response?",
      [
        "Friends are too polite to read it",
        "The chat deletes old messages quickly, so nobody can see them",
        "It is quickly buried under other messages",
      ],
      2,
      "If you share something serious at eleven, by midnight it's buried under twelve other messages about a football match.",
    ),
    q(
      "What did the study by Moira Burke and Robert Kraut find?",
      [
        "Group chats were linked to better well-being than direct messages",
        "Passive scrolling was linked to better well-being than writing comments",
        "Messages written to you were linked to better well-being, but passive scrolling was not",
      ],
      2,
      "one-to-one communication, like direct messages or comments written specifically to you, was linked to better well-being, while passive consumption, scrolling and reading without interacting, was not.",
    ),
    q(
      "What is the difference between contact and connection?",
      [
        "Contact is talking by text, connection is talking in person",
        "Contact is a close friend you see often, connection is an acquaintance",
        "Contact is being in the same chat, connection is feeling known",
      ],
      2,
      "Contact is being in the same chat. Connection is feeling known.",
    ),
    q(
      "What do the hosts suggest when you want to say something real?",
      [
        "Post it in the group and ask everyone to answer you honestly",
        "Message one friend directly, since the chat is not the place",
        "Wait until you can tell all your friends in person, face to face",
      ],
      1,
      "message one friend directly. Something like, hey, I've had a rough month and the group chat didn't feel like the place.",
    ),
    q(
      "What should you do about the quiet people in a group?",
      [
        "Send a private message to the friend who went silent",
        "Post a question in the group asking who is busy",
        "Leave the group so the others notice and ask what is wrong",
      ],
      0,
      "In most groups, one or two friends go silent, and nobody asks why.",
    ),
  ]),
  quiz("en", "friendships-fade", "why-we-feel-closer-to-people-online-v2", [
    q(
      "Why is it often easier to open up online at the start?",
      [
        "You have more time to build a complete profile",
        "You can think before you write and fear judgment less",
        "You know that the other person is listening carefully to every word",
      ],
      1,
      "You don't have to look anyone in the eye, you can think before you write, and there's less fear of being judged by your appearance or your accent.",
    ),
    q(
      "What does the hyperpersonal model describe?",
      [
        "People talking in text can feel closer, faster, than in person",
        "People who meet online stay strangers longer than in person",
        "People write longer and warmer messages when they feel close to someone",
      ],
      0,
      "When people interact online, especially in text, they can end up feeling closer, faster, than they would in person.",
    ),
    q(
      "Why is a stranger on a train easy to talk to?",
      [
        "Nothing is at stake, so it is safe to talk",
        "They are more interested than your friends",
        "A long journey leaves them with nothing else to do but talk",
      ],
      0,
      "the stranger is safe to talk to, because nothing is at stake.",
    ),
    q(
      "What is the illusion part of feeling close online?",
      [
        "You are sure the other person is lying",
        "You only meet the best, curated parts of a person",
        "You are too far away from each other to share real events in your lives",
      ],
      1,
      "you meet only the best parts of a person: the thoughtful messages, the funny replies, the curated version.",
    ),
    q(
      "What is a parasocial relationship?",
      [
        "Feeling friendship with someone who does not know you",
        "A friendship that exists only in one group chat",
        "A relationship with someone you only met in a game",
      ],
      0,
      "the feeling of friendship with someone who doesn't know you exist, like a streamer, a podcaster, or a celebrity.",
    ),
    q(
      "When is a friendship with an online gaming partner real, according to the hosts?",
      [
        "When you have met her at least once in person, face to face",
        "When you know her last name and where she lives, even roughly",
        "When you talk regularly, she responds, and you support each other",
      ],
      2,
      "If you talk regularly, if she responds to you, if you support each other, that's a real friendship, even without a shared postcode.",
    ),
    q(
      "What can people borrow from online friendship to help friendships in real life?",
      [
        "Texting each other more often during the day",
        "Posting more photos of what they are doing every day to stay in touch",
        "A walk side by side, which makes it easier to talk",
      ],
      2,
      "a walk side by side, where you don't have to look at each other, can make it feel easier to talk.",
    ),
  ]),
  quiz("en", "friendships-fade", "why-we-ghost-people-we-like-v2", [
    q(
      "Why do people who care about a friend still ghost them?",
      [
        "Moving away from anxiety brings relief now, and the cost comes later",
        "They want to hurt the friend without having a direct argument",
        "They believe silence is the politest way to end things for good",
      ],
      0,
      "When something creates anxiety, we tend to move away from it, because moving away brings relief immediately. The cost comes later, and it's less visible to us.",
    ),
    q(
      "Why is ghosting so hard on the person who is ghosted?",
      [
        "Silence gives them time to forget the friendship and move on",
        "A clear no hurts but heals, while silence keeps the question open",
        "They know exactly which mistake they made and why it happened",
      ],
      1,
      "A clear no hurts, but it heals. A silence keeps the question open indefinitely.",
    ),
    q(
      "How do the hosts see a gradual drift between two friends?",
      [
        "As normal, and not a moral failure",
        "As a quiet kind of ghosting",
        "As a sign that one friend cares less",
      ],
      0,
      "Two people grow apart, and nobody does anything dramatic. That's normal, and not a moral failure.",
    ),
    q(
      "What does the suggested close-out message include?",
      [
        "A note about drifting, being grateful, and wishing them well",
        "A list of what the friend did wrong, point by point",
        "A promise to call every month from then on",
      ],
      0,
      "I've felt us drifting, and I don't have the energy to keep up the friendship the way it was. I'm grateful for the time we had, and I wish you well.",
    ),
    q(
      "What principle do the hosts give for ending a friendship kindly?",
      [
        "Say as little as possible to avoid hurting them or causing a scene",
        "Give the other person information, not a mystery",
        "Wait a few months before explaining anything",
      ],
      1,
      "give the other person information, not a mystery.",
    ),
    q(
      "What should you do if you want to keep a friendship but have been avoiding someone?",
      [
        "Wait until the awkward moment has been forgotten by both of you",
        "Act as if nothing happened the next time you meet again",
        "Send a simple message saying sorry for going quiet",
      ],
      2,
      "A simple message, sorry for going quiet, I got overwhelmed, can we talk, can rescue it.",
    ),
    q(
      "What do the hosts say to a person who has been ghosted?",
      [
        "It means you should have noticed the warning signs much earlier",
        "It proves the friendship was not close in the first place",
        "It says more about their discomfort than about your worth",
      ],
      2,
      "it says more about the other person's discomfort than about your worth. Silence isn't a verdict on you.",
    ),
  ]),
  quiz("en", "friendships-fade", "why-old-friends-feel-like-strangers-v2", [
    q(
      "What does shared context mean for a close friendship?",
      [
        "Having the same opinions about important things in life and in politics",
        "Being part of each other's everyday life, in the loop",
        "Having known each other since childhood",
      ],
      1,
      "Much of closeness comes from simply being part of each other's everyday life, a feeling of being in the loop.",
    ),
    q(
      "How is the update gap compared to reading a book?",
      [
        "Like reading from chapter one after missing ten chapters in the middle",
        "Like reading a book that both friends have already read",
        "Like reading the last chapter before the first",
      ],
      0,
      "it's like trying to read a book from chapter one, after missing ten chapters in the middle.",
    ),
    q(
      "Why does an evening of old memories often go quiet?",
      [
        "Friends forget the best stories after so many years",
        "The old stories are finite, and the present has nothing new",
        "Both friends prefer to talk about the future instead",
      ],
      1,
      "the old stories are finite, and the friendship in the present has nothing new to add.",
    ),
    q(
      "What is the third reason that old friends feel like strangers?",
      [
        "You meet a new person while expecting the old one",
        "You have fewer common friends than before",
        "You have lost the habit of being polite to each other",
      ],
      0,
      "you're meeting a new person while expecting the old one.",
    ),
    q(
      "How should you treat the first meeting after years apart?",
      [
        "As a test of whether the friendship lasts",
        "As a time for telling every old story",
        "As a reintroduction, not a reunion",
      ],
      2,
      "Treat the first meeting as a reintroduction, not a reunion.",
    ),
    q(
      "Why do the hosts suggest doing something together?",
      [
        "Doing things keeps you from running out of questions",
        "A busy day makes the friendship feel important",
        "Shared activity creates new shared memories",
      ],
      2,
      "Shared activity creates new shared memories, which is the raw material we were missing.",
    ),
    q(
      "Why should you give an old friendship a few meetings?",
      [
        "One awkward evening is a poor test, and later meetings often feel easier",
        "The first meeting always reveals whether the friendship is really over for good",
        "Old friends need several meetings to forgive each other",
      ],
      0,
      "One awkward evening is a poor test of a friendship. Many people find that the second or third meeting feels much easier",
    ),
  ]),
  quiz("en", "friendships-fade", "why-asking-for-help-feels-risky-v2", [
    q(
      "What did Francis Flynn and Vanessa Lake find in their experiments?",
      [
        "People overestimated how many strangers would say yes",
        "People guessed correctly how many strangers would say yes",
        "People underestimated how many strangers would say yes",
      ],
      2,
      "people underestimated how many would say yes.",
    ),
    q(
      "Why are people more willing to help than we guess?",
      [
        "Saying no is awkward, and saying yes feels like being a good person",
        "They are afraid that a refusal would damage the friendship between them for good",
        "They hope the favour will be returned soon",
      ],
      0,
      "for them, saying no is socially awkward, and saying yes feels like being a good person.",
    ),
    q(
      "What does the Ben Franklin effect claim?",
      [
        "People tend to dislike those who ask for too much",
        "People return a favour with an even bigger favour",
        "People tend to like someone more after doing a favour for them",
      ],
      2,
      "people tend to like someone more after doing a favour for them.",
    ),
    q(
      "Why can never asking for help make friendships fade?",
      [
        "Friends feel unneeded and stop calling each other",
        "Each person is afraid of imposing, so everything stays light",
        "Both people expect the other to ask first",
      ],
      1,
      "Many friendships quietly fade because each person is afraid of imposing, so they keep everything light.",
    ),
    q(
      "Why is a specific request easier to say yes to?",
      [
        "The person can see you really need it",
        "The person knows what they are agreeing to",
        "The person has less time to think about it and refuse",
      ],
      1,
      "A clear request is easier to say yes to, because the person knows what they're agreeing to.",
    ),
    q(
      "Why does making it easy to refuse make people more likely to say yes?",
      [
        "It shows that you have other options",
        "It reduces the pressure, so they feel free",
        "It makes the favour sound smaller than it really is",
      ],
      1,
      "That reduces the pressure, and paradoxically, makes people more likely to say yes, because they feel free.",
    ),
    q(
      "What should you make clear when asking for emotional help?",
      [
        "Whether you want advice or just someone to listen",
        "How long the problem has lasted and how often it comes up",
        "Why you did not tell them about it any earlier",
      ],
      0,
      "Do you want advice, or just someone to listen?",
    ),
  ]),
  quiz("en", "friendships-fade", "why-a-good-friend-can-still-drift-away-v2", [
    q(
      "What did the Dutch study by Gerald Mollenhorst find after seven years?",
      [
        "Only about half of the people were still in the close network",
        "Nearly everyone was still close, but they talked a lot less than before",
        "Most close friends had been replaced by relatives",
      ],
      0,
      "Only about half of the people were still in the network.",
    ),
    q(
      "What did the researchers give as a key reason for the change?",
      [
        "Arguments that were never really resolved",
        "Changes in people's social settings, not conflict",
        "People simply growing less kind over time",
      ],
      1,
      "the researchers pointed to changes in people's social settings as a key reason, not conflict.",
    ),
    q(
      "What happens to a friendship when the setting changes?",
      [
        "It becomes stronger because both people try harder",
        "It loses its structure and weakens without deliberate effort",
        "It ends immediately unless the friends move to the same city together",
      ],
      1,
      "When the setting changes, the friendship loses its structure, and unless both people put in deliberate effort, it slowly weakens.",
    ),
    q(
      "Why does an effort imbalance hurt a friendship?",
      [
        "The one who is invited feels pushed to accept every plan offered",
        "The one who always initiates gets tired and thinks the other doesn't care",
        "The one who organises slowly stops enjoying the plans themselves",
      ],
      1,
      "After a while, the one who initiates gets tired and thinks, maybe they don't care.",
    ),
    q(
      "Which friendships do we often neglect most?",
      [
        "The ones that are most demanding",
        "The ones with the biggest arguments",
        "The ones that feel the safest",
      ],
      2,
      "The friendships that feel the safest are often the ones we neglect most.",
    ),
    q(
      "What is the purpose of small, regular rituals like a monthly call?",
      [
        "To make sure every friend gets equal attention over a year",
        "To prove to your friends that you still care about them",
        "To create structure that does not depend on mood or time",
      ],
      2,
      "The point is to create structure that doesn't depend on mood or free time.",
    ),
    q(
      "How should you treat a friendship that has drifted apart by mutual agreement?",
      [
        "Let it go gently, with gratitude",
        "Try one more time to restart it",
        "Treat it as a failure to learn from",
      ],
      0,
      "it's okay to let it go gently, with gratitude. Not every ending needs to be a loss.",
    ),
  ]),
  quiz("en", "friendships-fade", "the-small-effort-that-keeps-friendships-alive-v2", [
    q(
      "What common thread do the hosts find across the series?",
      [
        "Friendships end because of big arguments or betrayals",
        "Friendships fade because of small omissions repeated over time",
        "Friendships fade because adults become less friendly and less interested in others",
      ],
      1,
      "friendships don't usually end because of big events. They fade because of small omissions repeated over time.",
    ),
    q(
      "What are small bids for connection in the research on couples?",
      [
        "A comment, a look or a question",
        "A romantic gift or a trip",
        "A long honest talk about your feelings once a month",
      ],
      0,
      "the people who stayed together were the ones who responded to small bids for connection, a comment, a look, a question.",
    ),
    q(
      "What do studies on reaching out find?",
      [
        "People underestimate how much others appreciate a simple, unexpected message",
        "People feel awkward when they get a message out of the blue",
        "People prefer a phone call to a short message",
      ],
      0,
      "people consistently underestimate how much others appreciate a simple, unexpected message.",
    ),
    q(
      "What is the first item in the small maintenance plan?",
      [
        "Once a week, call your closest friend and talk for a full hour",
        "Once a week, post a photo of your day in the group chat for everyone",
        "Once a week, message someone you haven't spoken to in a while",
      ],
      2,
      "Once a week, send one short message to someone you haven't spoken to in a while.",
    ),
    q(
      "What is the second item in the plan?",
      [
        "Once a month, host a dinner for all your friends",
        "Once a month, review which friendships to keep",
        "Once a month, turn a vague plan into a specific time and place",
      ],
      2,
      "Once a month, convert a vague, we should catch up into a specific time and place.",
    ),
    q(
      "Why do rituals survive busy lives?",
      [
        "They are cheap and easy to organise",
        "They do not need to be re-decided",
        "They give everyone a role to play",
      ],
      1,
      "Rituals survive busy lives because they don't need to be re-decided.",
    ),
    q(
      "What does it mean to forgive the silence?",
      [
        "Not reading every gap as rejection or punishing yourself",
        "Ignoring friends who stay quiet for several months at a time",
        "Answering every old message at once, however late it is",
      ],
      0,
      "Don't read every gap as rejection, and don't punish yourself for every delay. A friendship that can survive a quiet month is a strong one.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-im-fine-never-means-fine-v2", [
    q(
      "What is an indirect speech act, as the hosts explain it?",
      [
        "You are hiding the truth to avoid a lie being discovered",
        "You are managing the situation rather than stating your emotional state",
        "You are asking a question you already know the answer to",
      ],
      1,
      "you're not stating your emotional state, you're managing the situation.",
    ),
    q(
      "Why does directness have a cost?",
      [
        "The other person might disagree with how you feel about it",
        "The other person may repeat what you said to others later on",
        "The other person has to respond: comfort, apologize or ask more",
      ],
      2,
      "If you say what you actually feel, the other person now has to respond to it: comfort you, apologize, ask a follow-up question you might not want.",
    ),
    q(
      'What do researchers call the way "I\'m fine" protects the conversation?',
      [
        "Face-saving, where everyone keeps their social footing",
        "Politeness training, where people learn standard answers",
        "Emotional masking, where each person hides their feelings",
      ],
      0,
      "face-saving: everyone in the conversation gets to keep their social footing.",
    ),
    q(
      'What is someone usually signalling when they ask "are you okay"?',
      [
        "That they want a detailed medical description of how you feel",
        "That they noticed something and are available to talk",
        "That they are ready to give advice at once",
      ],
      1,
      "You're signaling, I noticed something, I'm available if you want to talk.",
    ),
    q(
      'What do the hosts suggest doing when someone says "I\'m fine" but does not seem fine?',
      [
        "Ask again until they finally give a real answer",
        "Wait several days before mentioning it to them",
        "Respond to the tone, not argue with the word",
      ],
      2,
      "don't argue with the word, respond to the tone.",
    ),
    q(
      "What do the hosts say about direct and indirect communication styles?",
      [
        "Neither is more honest, they are different rulebooks for the same goal",
        "Direct styles are always more respectful than indirect ones",
        "Indirect styles are more polite than direct styles",
      ],
      0,
      "Neither one is more honest than the other, they're just different rulebooks for the same goal, which is not damaging the relationship.",
    ),
    q(
      'Why might a friend ask "are you sure?" several times?',
      [
        "She does not really believe the words you said",
        "She wants to see whether your answer ever changes",
        "Asking again is an invitation, not doubt",
      ],
      2,
      "asking again isn't doubt, it's an invitation.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-texts-get-misread-v2", [
    q(
      "What did the experiments about email find regarding senders?",
      [
        "Senders were far too careful and checked every message twice",
        "Senders expected readers to misjudge the tone of their writing",
        "Senders were overconfident their tone would come across as meant",
      ],
      2,
      "the senders were overconfident that the tone would come across the way they meant it.",
    ),
    q(
      "Why does a neutral text often read as negative?",
      [
        "Short words always sound blunt and cold to most readers",
        "No sound, so the brain fills in the tone with your mood",
        "Writers add anger without noticing it in their own sentences",
      ],
      1,
      "In text, there's no sound at all, so your brain has to fill in the tone itself, and it can fill the gap with whatever emotional state you're already in.",
    ),
    q(
      "What does egocentrism mean in this context?",
      [
        "Thinking your messages are more important than others'",
        "Assuming other people can hear the tone in your head",
        "Writing mostly about yourself in texts",
      ],
      1,
      "you assume other people can hear the tone in your head the way you do",
    ),
    q(
      "What did the study about periods in text messages find?",
      [
        "Messages ending in a period were rated as more polite",
        "Messages without any punctuation at all were rated as rude by readers",
        "Messages ending in a period were rated as less sincere",
      ],
      2,
      "text messages ending in a period were rated as less sincere than ones without.",
    ),
    q(
      "What is the emoji doing, according to the hosts?",
      [
        "Translating warmth from voice into text",
        "Decorating a message to make it look friendlier",
        "Replacing words the sender cannot find",
      ],
      0,
      "You're translating warmth from voice into text",
    ),
    q(
      "What habit do the hosts recommend when a text feels cold?",
      [
        "Don't finish the sentence in your head for them",
        "Reply in the same cold tone to show you noticed it",
        "Wait a day, then answer as if nothing had happened",
      ],
      0,
      "don't finish the sentence in your head for them.",
    ),
    q(
      "Why can text be misread more with close family than with strangers?",
      [
        "Family members write more carelessly than strangers, because they feel safe",
        "Family messages are usually about more difficult subjects",
        "History and old sensitivities get loaded onto a short message",
      ],
      2,
      "you've got history, with old arguments and old sensitivities, and that history gets loaded onto a short message the second it arrives.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-we-assume-were-understood-v2", [
    q(
      "What is the illusion of transparency?",
      [
        "The sense that our thoughts are more visible to others than they are",
        "The belief that other people always tell us the whole truth",
        "The habit of explaining everything in far too much detail",
      ],
      0,
      "the sense that our internal thoughts, intentions, and meaning are more visible to other people than they actually are.",
    ),
    q(
      "What is the curse of knowledge?",
      [
        "The more you know, the less sure you are of anything at all",
        "Experts always hide what they know from complete beginners",
        "It is almost impossible to imagine not knowing something",
      ],
      2,
      "once you know something, it becomes almost impossible to imagine what it's like not to know it.",
    ),
    q(
      "What mistake does the doctor in the example make?",
      [
        "Using medical words on purpose so that they sound serious",
        "Explaining the diagnosis much too slowly to the patient",
        "Forgetting which parts confuse someone hearing it for the first time",
      ],
      2,
      "They forget which parts are actually confusing to someone hearing it for the first time.",
    ),
    q(
      "What is the difference between hearing and absorbing?",
      [
        "They wrote down everything that was said during the talk",
        "It connected to what they know and they could restate it",
        "They agreed with what they heard and said so out loud",
      ],
      1,
      "Absorbing means it connected to something they already understand, and they could restate it back to you in their own words.",
    ),
    q(
      'Why is "does that make sense" a weak question?',
      [
        "It sounds rude, so people avoid answering it",
        "It takes too long for people to answer",
        "It tests politeness, not understanding",
      ],
      2,
      "it doesn't test understanding, it tests politeness.",
    ),
    q(
      "Why is the illusion worse in writing than in person?",
      [
        "There is no real-time feedback, like a confused face",
        "Writing is much easier to misread than speech is",
        "People skim long messages without reading them closely",
      ],
      0,
      "In person, you get feedback in real time: a confused face, a hesitant nod, someone starting to ask a question and stopping themselves. In writing, none of that exists.",
    ),
    q(
      "What do the hosts say silence after a long email means?",
      [
        "The reader understood every instruction",
        "Nothing more than silence, not understanding",
        "The reader is annoyed by the length and has stopped reading",
      ],
      1,
      "Silence usually means nothing more than silence. It's one of the most overinterpreted signals there is.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-interrupting-isnt-rude-v2", [
    q(
      "How does a high-involvement speaker see overlapping speech?",
      [
        "As an unavoidable habit of fast talkers",
        "As enthusiasm and proof of listening",
        "As a way to win the argument",
      ],
      1,
      "much shorter pauses, frequent overlapping speech, and jumping in isn't seen as rude at all. It's read as enthusiasm.",
    ),
    q(
      "How can a long pause read to a high-involvement speaker?",
      [
        "As politeness, because you are waiting your turn",
        "As deep thinking about what was said",
        "As disinterest, as if you were not engaged",
      ],
      2,
      "A long pause before responding can actually read as disinterest, or like you weren't really engaged with what they said.",
    ),
    q(
      "What is the real problem when two people clash over interrupting?",
      [
        "One person being much more polite and careful than the other person",
        "Two different rulebooks colliding, each seen as normal",
        "One person not listening carefully",
      ],
      1,
      "two different rulebooks colliding",
    ),
    q(
      "What is cooperative overlap?",
      [
        "Speaking together with another person at the same moment",
        "Waiting politely until someone has finished",
        "Jumping in to finish a thought, add enthusiasm or ask a quick question",
      ],
      2,
      "Cooperative overlap is jumping in to finish someone's thought, add enthusiasm, or ask a quick clarifying question.",
    ),
    q(
      "What is the test for whether an interruption is rude?",
      [
        "Whose point the conversation is still about afterward",
        "How many seconds the interrupted person waited before speaking",
        "Whether both speakers share the same style",
      ],
      0,
      "whose point is the conversation still about afterward",
    ),
    q(
      "Why might a quieter person in a fast group never speak?",
      [
        "They have nothing to say and simply prefer listening to the others",
        "They may never find a gap polite enough to jump into",
        "They are afraid of what the group thinks",
      ],
      1,
      "that person may never find a gap they consider polite enough to jump into, and everyone else just assumes they had nothing to say.",
    ),
    q(
      "What simple move do the hosts suggest for fast-moving conversations?",
      [
        "Directly invite the quieter person in",
        "Ask everyone to speak in strict turns from now on",
        "Speak less so others have space",
      ],
      0,
      "If you notice someone quieter in a fast-moving conversation, directly invite them in.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-small-talk-feels-awkward-v2", [
    q(
      "What is phatic communication?",
      [
        "Speech that carefully avoids saying what you really think",
        "Speech meant to keep the social connection, not give information",
        "Speech used only with strangers in busy public places",
      ],
      1,
      "Speech whose real purpose isn't the information at all, it's maintaining the social connection itself.",
    ),
    q(
      "Why do the hosts compare small talk to a handshake made out of words?",
      [
        "It is a formal greeting with strict rules for everyone",
        "It ends a conversation politely without hurting anyone",
        "It shows we acknowledge each other and are no threat",
      ],
      2,
      "I acknowledge you, you acknowledge me, neither of us is a threat",
    ),
    q(
      "What happens if you skip small talk and go straight to a request?",
      [
        "It makes you seem confident and respected",
        "It can feel abrupt and even cold, though it is efficient",
        "It saves time and nobody really notices the difference in how you ask",
      ],
      1,
      "can feel abrupt, even cold, even though it's more efficient.",
    ),
    q(
      "Why does small talk feel awkward even when we understand it?",
      [
        "It is improvised, with low stakes and little content",
        "We prefer to talk about serious and meaningful subjects",
        "We worry that the other person is already bored with us",
      ],
      0,
      "it's improvised on the spot with very low stakes and very little real content to work with.",
    ),
    q(
      "What do people who are good at small talk do?",
      [
        "Move from phatic talk into something more specific, fast",
        "Avoid the weather and talk about big subjects only",
        "Ask many questions about the other person's job and family",
      ],
      0,
      "they move from purely phatic talk into something slightly more specific, fast.",
    ),
    q(
      "When does small talk go wrong?",
      [
        "When it goes on for longer than a few minutes at a time",
        "When it never leaves the phatic layer and feels like a wall",
        "When it covers subjects that are far too personal for strangers",
      ],
      1,
      "it stops feeling like an on-ramp and starts feeling like a wall.",
    ),
    q(
      'Why has a sentence like "hot enough for you" survived for so long?',
      [
        "It carries useful information about the weather",
        "It makes people laugh at the same joke",
        "It is easy and safe enough that anyone can join without risk",
      ],
      2,
      "It's supposed to be easy and safe enough that anyone can participate without risk.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-feedback-is-hard-to-get-right-v2", [
    q(
      "Why does the feedback sandwich often fail?",
      [
        "The final praise is forgotten after the criticism",
        "Most people find praise embarrassing to hear, so they ignore it completely",
        "The opening praise starts to feel like a warning sign",
      ],
      2,
      "The opening praise starts to feel like a warning sign, like, uh oh, here comes the real comment.",
    ),
    q(
      "How can the brain treat feedback, even gentle feedback?",
      [
        "As a kind of social threat, not neutral information",
        "As a puzzle that needs to be solved at once before the meeting ends",
        "As a reward that encourages more effort",
      ],
      0,
      "feedback, even gentle feedback, can get processed by the brain as something like a social threat, not neutral information.",
    ),
    q(
      "Which of these is an observation rather than a judgment?",
      [
        "You don't respect people's time",
        "You were late three times this month",
        "You never seem to plan ahead for anything at work",
      ],
      1,
      'You were late three times this month" is an observation.',
    ),
    q(
      "Why can vague feedback be almost worse than none?",
      [
        "They know something is wrong but not what, which causes anxiety",
        "The person ignores it because it does not apply to them",
        "The person feels praised but cannot say exactly why",
      ],
      0,
      "the person walks away knowing something's wrong but not what, which just produces anxiety without direction.",
    ),
    q(
      "How does timing change how feedback is received?",
      [
        "In the heat of a mistake it lands as punishment, later it lands as information",
        "Feedback given later is forgotten, so it should be given at once",
        "Feedback in front of others is taken more seriously",
      ],
      0,
      "Feedback given in the heat of a mistake tends to land as punishment. The same feedback, given a little later, once things are calm, tends to land as information.",
    ),
    q(
      "What is the main advice for receiving feedback?",
      [
        "Defend your own view before the other person finishes",
        "Ask the giver to repeat everything in writing",
        "Separate the sting from the substance, on purpose",
      ],
      2,
      "try to separate the sting from the substance, on purpose",
    ),
    q(
      "What can you say while the threat response is still running?",
      [
        "That you agree, so the conversation can end quickly",
        "That you will think about it, instead of responding immediately",
        "That the feedback is unfair, to protect yourself",
      ],
      1,
      "instead of responding immediately while the threat response is still running the show.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-we-talk-more-than-listen-v2", [
    q(
      "What does reloading mean in a conversation?",
      [
        "Drafting your reply while they are still talking",
        "Repeating what you already said so you are clearer",
        "Asking the other person to say it all again slowly",
      ],
      0,
      "While the other person is still talking, part of your brain is already drafting your response",
    ),
    q(
      "Why do people sometimes answer something you said two sentences ago?",
      [
        "They did not quite hear the end of what you said",
        "They were still finishing an earlier draft",
        "They simply preferred the earlier subject of talk",
      ],
      1,
      "They were still finishing their draft of the earlier point when the conversation had already moved on.",
    ),
    q(
      "What structural pressure pushes us towards reloading?",
      [
        "Long conversations slowly make us tired of listening",
        "Most conversations are about things we already know well",
        "Pressure to respond fast, since long silence feels awkward",
      ],
      2,
      "there's real social pressure to respond promptly. A long silence after someone finishes speaking can feel awkward",
    ),
    q(
      "What is the first basic of active listening?",
      [
        "Nod and make short encouraging sounds while they speak",
        "Let a short pause exist after they finish speaking",
        "Write down their main points as they talk to you",
      ],
      1,
      "letting a short pause exist after someone finishes, instead of jumping in the instant they stop.",
    ),
    q(
      "Why reflect back what you heard?",
      [
        "To give yourself enough time to prepare a good answer",
        "To show you remember small details from earlier on",
        "To confirm you caught it before adding your point",
      ],
      2,
      "reflecting back what you heard before adding your own point.",
    ),
    q(
      "When does this matter most?",
      [
        "In every short exchange that you have during the day",
        "In conversations that carry real weight, not banter",
        "In conversations with people you do not know well",
      ],
      1,
      "This matters most in conversations that actually carry weight. Casual banter doesn't need reflection and processing time.",
    ),
    q(
      "Who tends to win the gap in a group conversation?",
      [
        "The person who reloads fastest, not who has the best point",
        "The person who speaks loudest and most often in the group",
        "The person who listened most carefully to everyone else",
      ],
      0,
      "The person who reloads fastest tends to win the gap, not necessarily the person with the most useful point.",
    ),
  ]),
  quiz("en", "talk-past-each-other", "why-questions-beat-answers-v2", [
    q(
      "What are people often really asking for when they share a problem?",
      ["To get a quick fix", "To hear they are right", "Just to be understood"],
      2,
      "Often, just to be understood.",
    ),
    q(
      "How can unsolicited advice land, even when you mean well?",
      [
        "As a subtle judgment on how they have handled it",
        "As proof that you were not really paying attention",
        "As a sign that you want to talk about yourself instead",
      ],
      0,
      "unsolicited advice sometimes lands as a subtle judgment",
    ),
    q(
      "What does a good question do?",
      [
        "Collects the facts you need to give advice",
        "Shows that you know the subject well enough to give advice",
        "Hands the conversation back to the other person",
      ],
      2,
      "it hands the conversation back to the other person instead of taking it for yourself.",
    ),
    q(
      "Which of these is advice wearing a question mark?",
      [
        "What have you already tried so far with this",
        "Have you thought about just doing this",
        "What feels hardest about it for you right now",
      ],
      1,
      "Have you thought about just doing this\" quietly does the opposite, even though it's phrased as a question.",
    ),
    q(
      "What has this series mostly been about?",
      [
        "Noticing the shape of the exchange, not just the sentences",
        "Learning the rules of polite conversation for any setting",
        "Finding the right words for every situation you face",
      ],
      0,
      "This one's been about noticing the actual shape of the exchange, not just the sentences.",
    ),
    q(
      "What is a question, asked well, really about?",
      [
        "Making space for someone else to think out loud",
        "Getting the exact answer you need",
        "Showing that you are curious about facts and details",
      ],
      0,
      "It's about making space for someone else to think out loud.",
    ),
    q(
      "What is the one idea to keep from the whole series?",
      [
        "Careful phrasing can remove most conversation problems for good",
        "A gap between what someone means and hears is always there",
        "Most misunderstandings come from people simply not listening",
      ],
      1,
      "it's a gap between what someone means and what someone else hears, and that gap is always there",
    ),
  ]),
  quiz("en", "bad-with-money", "why-we-feel-richer-after-payday-v2", [
    q(
      "What is mental accounting?",
      [
        "Counting every single purchase in your head as you shop",
        "Sorting money into separate mental buckets with their own rules",
        "Treating all of your money as one big interchangeable pool",
      ],
      1,
      "we sort it into separate mental buckets, rent money, grocery money, fun money, savings, and each bucket has its own rules.",
    ),
    q(
      "How is windfall money often spent, according to research?",
      [
        "More carefully, and on more serious everyday things than earned money",
        "Exactly like earned money, in the same proportions",
        "More freely and on more frivolous things than earned money",
      ],
      2,
      "this kind of money is often spent more freely, and on more frivolous things, than the same amount of earned money",
    ),
    q(
      "Why can a tax refund be spent like a windfall?",
      [
        "The government sends it as a gift for paying taxes on time",
        "It is your own money, but a lump sum feels like a bonus",
        "It is paid out as a prize for filing the form early",
      ],
      1,
      "it's your own money that was held back during the year. But because it arrives in one lump sum, separate from your normal paycheck rhythm, your brain files it under",
    ),
    q(
      "What is the house money effect?",
      [
        "People who are ahead take bigger risks with their winnings",
        "People who are behind spend their own savings more slowly",
        "People gamble more when casinos offer free drinks and a comfortable room",
      ],
      0,
      "People who are ahead, up on what they walked in with, sometimes take bigger risks with those winnings than with their original stake.",
    ),
    q(
      "Why is mental accounting a reasonable shortcut most of the time?",
      [
        "It makes each purchase feel cheaper than it really was",
        "It helps us budget by earmarking money for a purpose",
        "It lets us earn money by working longer",
      ],
      1,
      "mental accounting helps us budget, by roughly earmarking money for its purpose so we don't accidentally spend the rent on takeout.",
    ),
    q(
      "What is the trick of renaming the money?",
      [
        "Move a windfall into a serious bucket the moment it arrives",
        "Spend a windfall at once before the feeling goes",
        "Keep a windfall in cash to see it clearly",
      ],
      0,
      "deliberately rename the money the moment it arrives. Before you even think about spending a windfall, mentally, or literally, move it into an existing serious bucket.",
    ),
    q(
      "What partial version of the trick do some people use?",
      [
        "A tenth of any windfall goes straight into a savings account each time",
        "All of any windfall goes to fun until the month comes to an end",
        "Half goes to something responsible, half is guilt-free",
      ],
      2,
      "half of any windfall goes to something responsible, half is genuinely guilt-free.",
    ),
  ]),
  quiz("en", "bad-with-money", "why-a-discount-makes-us-spend-more-v2", [
    q(
      "What is anchoring?",
      [
        "Choosing the cheapest option you see first in a shop",
        "The first number you see sets a reference point",
        "Staying loyal to a shop because it has the lowest price",
      ],
      1,
      "The first number you see sets a reference point, and everything after gets judged relative to it, not on its own merits.",
    ),
    q(
      "What happened in the study where people spun a wheel?",
      [
        "Their estimates ignored the wheel completely and followed the actual facts",
        "Their estimates moved away from the random number",
        "Their later estimates were pulled toward the random number",
      ],
      2,
      "Their estimates were pulled toward the random number the wheel gave them.",
    ),
    q(
      "What is the job of the decoy in decoy pricing?",
      [
        "To make the cheapest option look too basic",
        "To get shoppers to compare prices in other shops",
        "To make another option, the bundle, look like a free upgrade",
      ],
      2,
      "the print-only option isn't there to be chosen. It's there to make the bundle look amazing by comparison, same price as print alone, but you get digital too, so it looks like a free upgrade.",
    ),
    q(
      "What did the classic framing experiments find about saving five dollars?",
      [
        "People ignored the price of the item and chose the nearest shop",
        "People traveled the same distance whatever the price of the item",
        "People would travel further to save it on a cheap item than on an expensive one",
      ],
      2,
      "people were more willing to travel across town to save five dollars on a fifteen-dollar item than on a hundred-twenty-five-dollar item",
    ),
    q(
      "Why does fifty percent off feel more exciting than save forty dollars?",
      [
        "A percentage is easier to calculate in your head",
        "It feels proportional and dramatic, not small and concrete",
        "Shops print percentages in much bigger letters",
      ],
      1,
      "A percentage feels proportional and dramatic, half! Gone! While a dollar amount feels small and concrete.",
    ),
    q(
      "What question protects you from a discount?",
      [
        "Would I want this at this exact price",
        "Is this the lowest price this item has ever had",
        "Would my friends think this is a good deal",
      ],
      0,
      "would I want this at this exact price",
    ),
    q(
      "What backup trick do the hosts suggest before shopping?",
      [
        "Set a maximum budget for the whole trip",
        "Write down what you actually came to buy",
        "Check prices in at least two other shops before paying",
      ],
      1,
      "write down, before you shop, what you actually came to buy.",
    ),
  ]),
  quiz("en", "bad-with-money", "why-its-hard-to-cancel-a-subscription-v2", [
    q(
      "What does cancelling a subscription force you to admit?",
      [
        "That you made a mistake when you signed up",
        "That the money you pay is not being justified",
        "That you cannot afford the service any longer than this month",
      ],
      1,
      "Cancelling forces you to admit, right now, in this specific moment, that the money you're paying isn't being justified.",
    ),
    q(
      "How is a subscription different from a one-time bad purchase?",
      [
        "A decision you re-make every month, but it never feels like one",
        "A decision made once that costs a fee to reverse later",
        "A cost you can never get back once the money is paid",
      ],
      0,
      "A subscription is technically a decision you're re-making every month, but it doesn't feel like a decision because nothing happens if you do nothing.",
    ),
    q(
      "What is status quo bias?",
      [
        "Preferring the current state of things because it is current",
        "Choosing the most popular option out of habit rather than thought",
        "Avoiding any decision that involves spending savings",
      ],
      0,
      "our tendency to prefer the current state of things simply because it's current, not because we evaluated it and picked it.",
    ),
    q(
      "Why does a nine-dollar monthly charge feel so small?",
      [
        "It is smaller than the price of most meals out",
        "It does not register as a real financial decision",
        "It is taken from your account before you ever see it happen",
      ],
      1,
      "Nine dollars a month doesn't register as a real financial decision the way spending nine dollars in a single moment does.",
    ),
    q(
      "What is the first fix the hosts suggest?",
      [
        "Once a month, cancel the subscription you use least of all",
        "Once a year, ask the company for a discount on your plan",
        "Once a quarter, list every subscription and multiply by twelve",
      ],
      2,
      "once a quarter, actually list every recurring subscription and its monthly cost, right next to each other, and multiply by twelve.",
    ),
    q(
      "What is the second trick?",
      [
        "Pay a year ahead to get a lower price",
        "Share the subscription with a friend to split the monthly cost",
        "Set a reminder for the day before a renewal date",
      ],
      2,
      "Some people set a recurring calendar reminder for exactly the day before a renewal, so the decision has to happen actively instead of by default.",
    ),
    q(
      "Why might a company make cancelling frustrating?",
      [
        "Regulators ask companies to confirm each cancellation very carefully by phone",
        "Long forms help companies understand why customers leave",
        "If you close the tab in frustration, you stay subscribed another month",
      ],
      2,
      "if they can just get you to close the tab in frustration, even once, you stay subscribed for another month",
    ),
  ]),
  quiz("en", "bad-with-money", "why-losing-hurts-more-than-gaining-feels-good-v2", [
    q(
      "What does loss aversion say about losses and gains?",
      [
        "Gains are felt much more strongly than losses of a similar size",
        "Losses and gains are felt equally, but remembered differently",
        "Losses are felt about twice as intensely as equivalent gains",
      ],
      2,
      "in many studies losses are felt about twice as intensely as equivalent gains.",
    ),
    q(
      "Why can paying by card feel less painful than paying with cash?",
      [
        "Cards give rewards and points that more than cancel out the loss",
        "Cash physically leaves your hand, but a tap abstracts it away",
        "Cash is harder to count quickly, so you spend more carefully",
      ],
      1,
      "You watch the money physically leave your hand, it's a small, real loss you feel in the moment. A card tap abstracts that away.",
    ),
    q(
      "Why have payment systems become as invisible as possible?",
      [
        "Each removes a moment where you feel the pain of paying",
        "They save time for shops and customers",
        "They make it easier to track your spending afterward in an app",
      ],
      0,
      "Every one of those removes a moment where you'd feel the pain of paying.",
    ),
    q(
      "Why do investors hold on to losing stocks too long?",
      [
        "They believe the stock must recover soon",
        "Selling would make the loss official",
        "They cannot afford the fees of selling",
      ],
      1,
      "selling it would make the loss official",
    ),
    q(
      "What does the framing research show about describing the same outcome as a loss or a gain?",
      [
        "People react the same because the final number is identical",
        "People always prefer the version with the bigger number",
        "People can react very differently even though the final number is identical",
      ],
      2,
      "people can react very differently even though the final number is identical.",
    ),
    q(
      "Why might negotiators frame things as avoiding a loss?",
      [
        "It can motivate people more than an equivalent gain",
        "It makes the final price look smaller than it is",
        "It stops the other side asking awkward questions",
      ],
      0,
      'avoid losing" can motivate people more strongly than "gain something equivalent.',
    ),
    q(
      "What question can strip away some of the emotional weight of a loss?",
      [
        "How much would I lose if I stopped right now",
        "What would a close friend choose if they were in my situation",
        "If I were starting fresh today, would I choose this",
      ],
      2,
      "if I were starting completely fresh today, with no history here, would I choose this?",
    ),
  ]),
  quiz("en", "bad-with-money", "why-we-splurge-right-after-we-save-v2", [
    q(
      "What is moral licensing?",
      [
        "Feeling guilty after every purchase you make, however small it is",
        "Following a strict rule to avoid spending money for a whole month",
        "Your brain grants a permission slip after you do something good",
      ],
      2,
      "your brain quietly grants you a kind of permission slip to do something less good afterward",
    ),
    q(
      "Why does the splurge feel safe after weeks of saving?",
      [
        "You have built up evidence that you are a saver",
        "You have saved enough money to cover it easily",
        "You have proved you can stop whenever you like",
      ],
      0,
      "it feels safe, because you've built up enough evidence that you're",
    ),
    q(
      "How can self-control itself trigger a splurge?",
      [
        "Resisting temptation too long makes you forget your goal",
        "More effort spent resisting makes you feel more entitled to a reward",
        "Strong self-control makes people sure they will save later",
      ],
      1,
      "the more effort someone puts into resisting temptation, the more entitled they feel to a reward afterward.",
    ),
    q(
      "What can happen with very strict, willpower-based budgets?",
      [
        "The stricter the budget, the more money people save",
        "People stop tracking their spending altogether and give up on budgeting",
        "The tighter the restriction, the bigger the eventual splurge",
      ],
      2,
      "the tighter the restriction, the bigger the eventual splurge.",
    ),
    q(
      "What fix do people often suggest for a budget?",
      [
        "Track each purchase in a daily spending diary",
        "Build a planned, guilt-free category into the budget",
        "Cut every treat from the budget completely for a few months",
      ],
      1,
      "build a planned, guilt-free spending category into the budget itself",
    ),
    q(
      "Why does a guilt-free category remove the trigger?",
      [
        "Moral licensing needs the feeling of having broken a strict baseline",
        "People forget how much they spent on all the small treats they bought",
        "A planned category makes the other budget lines cheaper in the long run",
      ],
      0,
      "moral licensing specifically needs the feeling of having broken from a strict baseline.",
    ),
    q(
      "What gut-check question do the hosts suggest?",
      [
        "Am I buying this because I want it or because I earned it",
        "Will I still want this just as much a month from now",
        "Could I buy something cheaper that does the very same job as this",
      ],
      0,
      "am I buying this because I actually want it, or because I feel like I've earned the right to want it?",
    ),
  ]),
  quiz("en", "bad-with-money", "why-debt-feels-different-on-paper-v2", [
    q(
      "What is present bias?",
      [
        "Spending your money the moment it arrives",
        "Overvaluing rewards now and undervaluing future costs",
        "Remembering recent purchases better than old ones",
      ],
      1,
      "we consistently overvalue rewards available right now, and undervalue costs or consequences that are pushed into the future",
    ),
    q(
      "What happens when the fifty-or-sixty dollar choice is moved a year into the future?",
      [
        "Fewer wait, since the future feels uncertain",
        "People choose at random, since neither option feels real to them",
        "More people wait, since both options are equally distant",
      ],
      2,
      "now far more people pick the sixty, waiting the extra month, because both options are equally distant and abstract.",
    ),
    q(
      "Why does buy now, pay later exploit present bias?",
      [
        "The reward is immediate, while the cost is split into pieces",
        "The payments are hidden in the fine print of a contract",
        "The shop lowers the price a little for the first payment",
      ],
      0,
      "The reward, getting the item, is immediate and vivid. The cost, the payments, is split into small pieces and pushed into the future, where your brain tends to undervalue it.",
    ),
    q(
      "What do some brain imaging studies suggest about the future self?",
      [
        "Thinking about it makes people more careful with money",
        "Thinking about it switches off the brain regions responsible for planning",
        "It activates the same regions as thinking about a different person",
      ],
      2,
      "when people think about their future selves, some of the same brain regions activate as when they think about a different person.",
    ),
    q(
      "What did people who looked at an age-progressed photo of themselves do?",
      [
        "They spent more on gifts for others",
        "They put more aside in lab tasks",
        "They avoided thinking about retirement",
      ],
      1,
      "people shown an age-progressed picture of themselves went on to put more aside in lab tasks",
    ),
    q(
      "What do the hosts suggest doing before buy now, pay later debt?",
      [
        "Write the full cost as one number, a single payment due tomorrow",
        "Divide the cost by the months it will take to pay",
        "Check how much interest the plan charges each year on the balance",
      ],
      0,
      "actually write down the full total cost as one single number, and imagine it as a single payment due tomorrow, not split into pieces.",
    ),
    q(
      "Why do automatic retirement contributions often help people save more?",
      [
        "They make the future benefit feel more vivid and more real",
        "They remove the moment-by-moment decision entirely",
        "They lower the amount people feel they are spending each month",
      ],
      1,
      "They remove the moment-by-moment decision entirely, so present bias doesn't get as much of a chance to weigh in.",
    ),
  ]),
  quiz("en", "bad-with-money", "why-money-feels-taboo-to-talk-about-v2", [
    q(
      "What are money scripts?",
      [
        "Written budgets passed down in families",
        "Unconscious beliefs about money absorbed in childhood",
        "Habits learned from financial advisers and books",
      ],
      1,
      "unconscious beliefs about money that we often absorb in childhood, mostly without ever consciously choosing them.",
    ),
    q(
      "How do people usually absorb money scripts?",
      [
        "By watching how the adults around them handled money",
        "By being taught about money directly in school lessons",
        "By reading advice in books and magazines about personal finance",
      ],
      0,
      "You absorb them from watching how the adults around you handled money",
    ),
    q(
      "What is the money status script?",
      [
        "Believing that money is bad or corrupting",
        "Tying self-worth directly to net worth",
        "Believing that more money will fix everything",
      ],
      1,
      "Money status, tying self-worth directly to net worth.",
    ),
    q(
      "Why can avoiding money conversations be worse than arguing?",
      [
        "The avoidance can cause more damage than a disagreement",
        "Arguments about money end quickly once people calm down",
        "Couples who avoid money talks end up with less money",
      ],
      0,
      "the avoidance itself can cause more damage than a disagreement about numbers would.",
    ),
    q(
      "Why does silence about money seem harmless?",
      [
        "Talking about money rarely changes what people actually do afterwards",
        "Silence keeps arguments from starting at home",
        "Not talking feels like doing nothing, but that has consequences",
      ],
      2,
      "Not talking about money doesn't feel like doing anything. It feels like doing nothing. But doing nothing has real consequences",
    ),
    q(
      "How do some counselors suggest starting a money conversation?",
      [
        "Ask how much the other person earns and saves",
        "Ask what they would do with a large windfall next year",
        "Ask what money meant in your family growing up",
      ],
      2,
      "what did money mean in your family growing up?",
    ),
    q(
      "Why does the money taboo persist from generation to generation?",
      [
        "Parents are told by experts not to discuss it",
        "Nobody breaks the pattern, so it gets passed down quietly",
        "Children are not interested in money until they are much older",
      ],
      1,
      "Nobody breaks the pattern, so it just gets passed down again, quietly",
    ),
  ]),
  quiz("en", "bad-with-money", "why-more-money-doesnt-always-feel-like-more-v2", [
    q(
      "What is hedonic adaptation?",
      [
        "People feel happier and happier as their income rises each year",
        "People drift back toward a baseline level of happiness",
        "People feel guilty about spending a pay raise on themselves at first",
      ],
      1,
      "people often drift back toward a baseline level of happiness after many changes, positive or negative",
    ),
    q(
      "What is lifestyle creep?",
      [
        "Saving less money after you lose a job at work",
        "Spending rises along with income, often without a deliberate decision",
        "Buying more expensive things only on special occasions",
      ],
      1,
      "As income rises, spending tends to rise along with it, often without a single deliberate decision behind it.",
    ),
    q(
      "Why does lifestyle creep rarely reverse?",
      [
        "Better things stay cheaper than expected",
        "Every step down can register as a loss",
        "People forget what their old life felt like",
      ],
      1,
      "It ratchets up and rarely ratchets back down, because every step down can register as a loss",
    ),
    q(
      "What do people often report about spending on experiences?",
      [
        "Longer-lasting happiness than from spending on possessions",
        "Greater regret than from spending on possessions",
        "About the same happiness as people get from spending on possessions",
      ],
      0,
      "people often report longer-lasting happiness from spending on experiences than on possessions.",
    ),
    q(
      "What is the surprising finding about spending money on other people?",
      [
        "It is linked with feeling poorer than spending on yourself",
        "It is linked with more happiness only in rich countries",
        "It is linked with more happiness than spending the same amount on yourself",
      ],
      2,
      "Spending money on other people, even small amounts, tends to be linked with more happiness than spending the same amount on yourself.",
    ),
    q(
      "How do the hosts describe hedonic adaptation in relation to the other biases?",
      [
        "As a separate bias that has little to do with any of the others we covered",
        "As the first bias that causes all the others",
        "As the long-term outcome that all the smaller biases add up to",
      ],
      2,
      "hedonic adaptation isn't a separate bias from everything else we've covered, it's more like the long-term outcome all of those smaller biases add up to",
    ),
    q(
      "What practical habit is suggested for any future raise?",
      [
        "Decide in advance what share of an increase goes to savings",
        "Wait six full months before you spend any part of a raise",
        "Give a fixed amount of every single raise to other people you know",
      ],
      0,
      "decide in advance what share of any future increase goes to savings versus spending, and stick to that split each time your income goes up.",
    ),
  ]),
];

/** Round 52: the 22 episodes published 2026-12-03 (EN A1, FR A1-B2, ES A1-B2, Everyday English, Explained B1-B2). */
export const PODCAST_QUIZZES_R52: PodcastQuiz[] = [
  quiz("en", "a1", "numbers-and-prices", [
    q(
      "What do you do when the host says pause?",
      ["Write it down", "Say it out loud", "Turn the audio off"],
      1,
      "Just listen, and when I ask you to say something, pause the audio, say it out loud, then press play again.",
    ),
    q(
      "Which number comes after forty?",
      ["Sixty", "Seventy", "Fifty"],
      2,
      "Ten, twenty, thirty, forty, fifty.",
    ),
    q(
      "What word do shop prices use?",
      ["Dollars", "Euros", "Pounds"],
      0,
      'In a shop, prices use the word "dollars."',
    ),
    q(
      "Which question is for one thing?",
      ["How much is it?", "How many here?", "What is that?"],
      0,
      'First, "How much is it?" We use this for one thing.',
    ),
    q(
      "In the talk, what is the first price?",
      ["Fifty dollars", "Ten dollars", "Four dollars"],
      2,
      "Hello. How much is it? It's four dollars.",
    ),
    q(
      'What does "I\'ll take it" mean?',
      ["I want to sell this", "I want to buy this", "I want to see it"],
      1,
      '"I\'ll take it." It means, yes, I want to buy this.',
    ),
    q(
      'When do you say "Here you are"?',
      ["When you give money", "When you ask the way", "When you say hello"],
      0,
      '"Here you are." You say this when you give the money.',
    ),
  ]),
  quiz("en", "a1", "my-family", [
    q(
      "What does the host talk about today?",
      ["Food and drink", "All about family", "Work and jobs"],
      1,
      "I'm your guide, and today we are talking about family.",
    ),
    q(
      "Which is a family word the host says?",
      ["Grandfather", "Cousin", "Sister"],
      2,
      "Mother. Father. Sister. Brother.",
    ),
    q(
      "Where are the two people in the talk?",
      ["At a bus stop", "At a station", "At a big hotel"],
      0,
      "Imagine two people at a bus stop.",
    ),
    q(
      "What is the brother's name?",
      ["Tommy", "Sam", "Max"],
      1,
      "What is his name? His name is Sam.",
    ),
    q(
      "The person has no sister. Who do they have?",
      ["A cousin", "A brother", "An uncle"],
      1,
      "No, I don't. I have a brother.",
    ),
    q("What is the woman's name?", ["Lucy", "Annabel", "Kate"], 0, "And her name is Lucy."),
    q(
      "What does the host say at the end?",
      ["Stop for today", "Go home", "Keep going"],
      2,
      "I'm glad you came. See you in the next one, and keep going.",
    ),
  ]),
  quiz("en", "a1", "telling-the-time", [
    q(
      'What does "o\'clock" show?',
      ["A full hour", "Half an hour", "Short time"],
      0,
      'For a full hour, we say "o\'clock."',
    ),
    q(
      "How do we say thirty minutes?",
      ["Quarter to", "Ten to", "Half past"],
      2,
      'For thirty minutes, we say "half past." It\'s half past three.',
    ),
    q(
      "What time does the speaker go to work?",
      ["At nine", "At eight", "At seven"],
      1,
      "What time do you go to work? I go to work at eight o'clock.",
    ),
    q(
      "In the talk, a stranger asks the time. What is it?",
      ["Half past five", "Half past two", "Half past three"],
      0,
      "Excuse me. What time is it? It's half past five.",
    ),
    q(
      "One person gets up at seven. The other gets up when?",
      ["At five o'clock", "At six o'clock", "At eight sharp"],
      1,
      "And you? I get up at six o'clock.",
    ),
    q(
      'What is "Excuse me" for?',
      ["Say goodbye", "Ask for help", "Start talking"],
      2,
      '"Excuse me." You say this to start talking to a stranger.',
    ),
    q(
      "How many phrases does the host teach?",
      ["Five", "Nine", "Seven"],
      2,
      "Seven phrases, one short conversation, and you can now ask and tell the time.",
    ),
  ]),
  quiz("en", "a1", "where-is-it", [
    q(
      "Which is one of the places?",
      ["A public library", "A pharmacy", "A school"],
      1,
      "Listen first. A bank. A pharmacy. A post office. A bus stop.",
    ),
    q(
      "How do we start to ask the way?",
      ["Excuse me", "Good day", "Hello, my friend"],
      0,
      'To start, we say, "Excuse me."',
    ),
    q(
      "Which words show the way ahead?",
      ["Go back", "Go all the way around", "Go straight"],
      2,
      '"Go straight." "Turn left." "Turn right."',
    ),
    q(
      'What does "next to" mean?',
      ["They are far apart", "They are together", "They are shut"],
      1,
      "It's next to the post office. It means, the two places are together.",
    ),
    q(
      "In the talk, where is the pharmacy?",
      ["By the post office", "By the bus stop", "Next to the bank"],
      2,
      "Go straight. Then turn left. It's next to the bank.",
    ),
    q(
      "What do we say when someone says thank you?",
      ["You're welcome", "It is nothing", "See you soon"],
      0,
      'When someone says thank you, we say, "You\'re welcome."',
    ),
    q(
      "In the practice, the host says go straight. Then what?",
      ["Turn right", "Turn left", "Turn back again"],
      0,
      "Go straight. Then turn right. Now say the directions.",
    ),
  ]),
  quiz("fr", "a1", "au-marche", [
    q(
      "Que permet de faire la formule « je voudrais » ?",
      ["Donner un ordre", "Dire au revoir", "Demander poliment"],
      2,
      "Avec « je voudrais », vous demandez poliment.",
    ),
    q(
      "Combien coûte le kilo de pommes ?",
      ["Deux euros", "Trois euros", "Cinq euros"],
      0,
      "Les pommes, c'est deux euros le kilo",
    ),
    q(
      "Que veut dire le vendeur avec « Et avec ça ? »",
      ["Si vous voulez payer", "Si vous voulez autre chose", "Si vous cherchez la sortie"],
      1,
      "C'est la question du vendeur. Il demande si vous voulez autre chose.",
    ),
    q(
      "Combien le client paie-t-il en tout ?",
      ["Cinq euros", "Six euros", "Quatre euros"],
      0,
      "C'est tout, merci. Ça fait cinq euros.",
    ),
    q(
      "Quelle phrase dit-on pour montrer qu'on ne veut plus rien acheter ?",
      ["Je voudrais autre chose", "C'est trop cher", "C'est tout, merci"],
      2,
      "Mettez en pause, et dites : « C'est tout, merci. »",
    ),
    q(
      "Pourquoi dit-on « Voilà » au marché ?",
      ["Pour dire bonjour", "Pour payer ensuite", "Pour choisir un fruit"],
      1,
      "Ensuite, pour payer, dites : « Voilà. »",
    ),
    q(
      "Que répond-on à la question « Vous en voulez combien ? »",
      ["Un kilo", "Un litre", "Un panier"],
      0,
      "Vous en voulez combien ? Mettez en pause, et répondez avec « un kilo ».",
    ),
  ]),
  quiz("fr", "a2", "prendre-rendez-vous-par-telephone", [
    q(
      "Depuis combien de temps la personne a-t-elle mal à la gorge ?",
      ["Depuis deux jours", "Depuis trois jours", "Depuis une semaine"],
      1,
      "Imaginez que vous avez mal à la gorge depuis trois jours.",
    ),
    q(
      "Que veut dire « plutôt » dans « plutôt le matin » ?",
      ["Je suis en retard", "Je n'ai pas le temps", "Je préfère le matin"],
      2,
      "« Plutôt » veut dire : je préfère.",
    ),
    q(
      "Quelle heure le patient choisit-il pour jeudi ?",
      ["Dix heures", "Neuf heures", "Onze heures"],
      0,
      "Alors dix heures. Ça me convient.",
    ),
    q(
      "Quel est le nom du patient ?",
      ["Martin", "Durand", "Dupont"],
      2,
      "C'est à quel nom ? Dupont.",
    ),
    q(
      "Dans quel cas dit-on « Ça me convient » ?",
      ["Pour annuler le rendez-vous", "Quand l'heure est bonne", "Quand on arrive en retard"],
      1,
      "Vous répondez comme ça quand l'heure est bonne pour vous.",
    ),
    q(
      "Pourquoi la phrase « Pouvez-vous répéter ? » est-elle utile au téléphone ?",
      [
        "On ne voit pas le visage de l'autre",
        "La ligne coupe souvent en pleine phrase",
        "Le médecin parle toujours trop vite",
      ],
      0,
      "Au téléphone, on ne voit pas le visage de l'autre personne, alors cette phrase est très importante.",
    ),
    q(
      "Que propose la secrétaire quand jeudi matin est complet ?",
      ["Jeudi à dix heures", "Mercredi à cinq heures", "Vendredi à neuf heures"],
      2,
      "Jeudi matin, c'est complet. Je peux vous proposer vendredi, à neuf heures.",
    ),
  ]),
  quiz("fr", "a2", "prendre-le-train", [
    q(
      "Que veut dire « un aller-retour » ?",
      [
        "Un billet pour partir et revenir",
        "Un billet valable pour un seul voyage",
        "Un train sans arrêt",
      ],
      0,
      "Un aller-retour, c'est un billet pour partir et pour revenir.",
    ),
    q(
      "Que veut dire « C'est direct ? » dans une gare ?",
      ["Le plus rapide", "Avec réservation", "Sans changement"],
      2,
      "Direct veut dire : sans changement.",
    ),
    q(
      "Combien coûte le billet pour Lyon dans la conversation ?",
      ["Quarante-cinq euros", "Cinquante euros", "Soixante euros"],
      1,
      "Très bien. Ça fait cinquante euros.",
    ),
    q(
      "De quelle voie le train part-il ?",
      ["Voie deux", "Voie numéro trois", "Voie quatre"],
      2,
      "Il part de quelle voie ? Voie quatre.",
    ),
    q(
      "Combien de temps dure le voyage ?",
      ["Une heure", "Quatre heures", "Deux heures"],
      2,
      "Oui, c'est direct. Le voyage dure deux heures.",
    ),
    q(
      "Que faut-il faire quand le trajet n'est pas direct ?",
      ["Il faut changer de train", "Acheter un autre billet", "Attendre sur le quai"],
      0,
      "Si ce n'est pas direct, il faut changer de train.",
    ),
    q(
      "Dans quel endroit pose-t-on la question « cette place est libre ? »",
      ["Au guichet", "Dans le train", "Sur le quai"],
      1,
      "Vous la posez dans le train, avant de vous asseoir.",
    ),
  ]),
  quiz("fr", "b1", "a-la-pharmacie", [
    q(
      "Quelle est la deuxième information à donner au pharmacien ?",
      ["Le prix du traitement", "Depuis quand on est malade", "L'âge de la personne"],
      1,
      "La deuxième, c'est la durée. Le pharmacien voudra savoir depuis quand.",
    ),
    q(
      "Que fait-on si l'on ne trouve pas le mot exact ?",
      [
        "Montrer l'endroit avec la main",
        "Écrire le nom sur un papier",
        "Chercher le mot sur son téléphone",
      ],
      0,
      "Si vous ne trouvez pas le mot exact, montrez l'endroit avec la main, et dites : « J'ai mal ici. »",
    ),
    q(
      "Que répond le pharmacien quand on demande si le produit est sur ordonnance ?",
      ["Oui, il faut la carte Vitale", "Non, il faut attendre", "Non, c'est en vente libre"],
      2,
      "Il répond : « Non, c'est en vente libre. »",
    ),
    q(
      "Que répond en général un bon pharmacien à la question « Et si ça ne passe pas ? »",
      [
        "Il faut changer de pharmacie tout de suite",
        "Il faut aller voir un médecin",
        "Il faut doubler la dose",
      ],
      1,
      "si les symptômes durent ou s'aggravent, il faut aller voir un médecin.",
    ),
    q(
      "À quoi sert la carte Vitale en France ?",
      [
        "À payer les consultations",
        "À entrer dans la pharmacie",
        "Au remboursement des médicaments",
      ],
      2,
      "la carte Vitale sert surtout au remboursement des médicaments sur ordonnance.",
    ),
    q(
      "Quelle phrase convient si l'on n'a pas la carte Vitale ?",
      ["Je paie tout de suite", "Je reviens demain", "Je demande un autre avis"],
      0,
      "Je n'ai pas de carte Vitale, je paie tout de suite.",
    ),
    q(
      "Que répond la personne quand le pharmacien demande si elle a de la fièvre ?",
      [
        "Oui, elle a mal au ventre",
        "Non, elle tousse et a mal à la gorge",
        "Non, elle est allergique à tout",
      ],
      1,
      "Non, je tousse et j'ai mal à la gorge, c'est tout.",
    ),
  ]),
  quiz("fr", "b1", "reserver-une-table", [
    q(
      "Pour quelle occasion veut-on réserver une table ?",
      ["Un mariage", "Une réunion de travail", "Un anniversaire"],
      2,
      "Imaginez que vous voulez fêter un anniversaire avec trois amis, vendredi soir.",
    ),
    q(
      "Que demande presque toujours le restaurant ?",
      [
        "Le menu choisi et le dessert",
        "Le jour et le nombre de personnes",
        "L'adresse et la date de naissance",
      ],
      1,
      "le jour, l'heure, le nombre de personnes, le nom, et un numéro de téléphone.",
    ),
    q(
      "Que veut dire le mot « vers » dans « vers vingt heures » ?",
      ["Autour de", "Exactement à", "Juste avant"],
      0,
      "Le mot « vers » veut dire « autour de »",
    ),
    q(
      "Que répond le restaurant quand on demande vingt heures ?",
      ["La cuisine est fermée", "Il y a une heure d'attente", "Nous sommes complets"],
      2,
      "À vingt heures, nous sommes complets.",
    ),
    q(
      "Que peut-on proposer quand le restaurant est complet ?",
      ["Une place plus tôt ou plus tard", "Un menu moins cher pour tous", "Une table en terrasse"],
      0,
      "Et vous auriez de la place plus tôt, ou plus tard ?",
    ),
    q(
      "À quoi sert le conditionnel dans « Vous auriez de la place ? »",
      ["Pour aller plus vite", "Pour une demande plus polie", "Pour parler du passé lointain"],
      1,
      "Avec le conditionnel, « auriez » ou « serait », votre demande est plus polie, moins directe.",
    ),
    q(
      "Dans l'exemple, le groupe change. Combien de personnes seront au restaurant ?",
      ["Ils seront huit", "Ils seront cinq", "Ils seront six"],
      2,
      "je voudrais modifier ma réservation : nous serons six",
    ),
  ]),
  quiz("fr", "b2", "tu-ou-vous-au-travail", [
    q(
      "Que marque l'emploi de « tu » entre collègues ?",
      ["Nous sommes distants", "Nous sommes proches", "Nous sommes inconnus"],
      1,
      "« Tu » dit : nous sommes proches, ou nous sommes dans le même groupe.",
    ),
    q(
      "Dans quel milieu se dit-on souvent « tu » dès le premier jour ?",
      [
        "Dans les jeunes entreprises",
        "Dans les banques traditionnelles",
        "Dans les cabinets d'avocats",
      ],
      0,
      "Dans certaines entreprises, souvent dans les jeunes entreprises, la communication ou le milieu créatif, on se dit « tu » dès le premier jour",
    ),
    q(
      "Quel est le premier conseil pour choisir entre « tu » et « vous » ?",
      ["Poser la question", "Vouvoyer tout le monde", "Observer avant de parler"],
      2,
      "Premier conseil : observez avant de parler.",
    ),
    q(
      "Que peut-on répondre à « On peut se tutoyer, si vous voulez » ?",
      ["Pas du tout", "Je m'excuse", "Avec plaisir"],
      2,
      "À ce moment-là, vous pouvez répondre : « Avec plaisir. »",
    ),
    q(
      "Peut-on utiliser le prénom de quelqu'un et continuer à le vouvoyer ?",
      ["Non, c'est interdit", "Oui, c'est courant", "Seulement avec ses amis"],
      1,
      "C'est courant dans un message professionnel : « Bonjour Marie, je vous remercie pour votre réponse. »",
    ),
    q(
      "Que dit-on pour s'excuser quand on a dit « tu » sans le vouloir ?",
      [
        "Pardon, le tutoiement m'a échappé",
        "Excusez-moi, j'ai oublié votre nom",
        "Désolé, je me suis trompé de bureau",
      ],
      0,
      "Vous pouvez simplement dire : « Pardon, le tutoiement m'a échappé. »",
    ),
    q(
      "Que peut signifier le fait qu'un responsable tutoie son équipe alors qu'elle le vouvoie ?",
      [
        "Une règle écrite dans le contrat",
        "Une erreur de langue",
        "Une simple habitude de génération",
      ],
      2,
      "c'est parfois une habitude de secteur ou de génération.",
    ),
  ]),
  quiz("es", "a1", "en-la-farmacia", [
    q(
      "¿Qué dolor tiene la persona que llega a la farmacia?",
      ["De espalda", "De cabeza", "De estómago"],
      1,
      "Buenos días. Tengo dolor de cabeza.",
    ),
    q(
      "¿Qué pide el cliente después de preguntar por el medicamento?",
      ["Una caja, por favor", "Dos frascos de jarabe", "Tres sobres de polvo"],
      0,
      "Sí, claro. ¿Cuántas cajas? Una caja, por favor.",
    ),
    q(
      "¿Cuántas veces al día debe tomar la pastilla?",
      ["Tres veces, antes de dormir", "Una vez, con el desayuno", "Dos veces, después de comer"],
      2,
      "Una pastilla, dos veces al día, después de comer.",
    ),
    q(
      "¿Cuánto cuesta el medicamento?",
      ["Cuatro dólares", "Son seis dólares", "Diez dólares"],
      1,
      "Son seis dólares.",
    ),
    q(
      "¿Qué forma sencilla se usa para pedir un medicamento?",
      ["Decir «quiero comprar»", "Decir «tengo receta»", "Decir «algo para»"],
      2,
      '"Algo para" es una forma sencilla de pedir un medicamento.',
    ),
    q(
      "¿Qué le dice la farmacéutica al cliente al final?",
      ["Que se mejore pronto", "Que tenga buen viaje", "Que descanse bastante"],
      0,
      "Gracias. Que se mejore pronto.",
    ),
    q(
      "¿Qué recomienda la locutora si el problema es serio?",
      ["Hablar con un médico", "Cambiar de farmacia", "Esperar unos días"],
      0,
      "y si el problema es serio, habla con un médico.",
    ),
  ]),
  quiz("es", "a2", "en-el-mercado", [
    q(
      "¿Cuánto cuesta el kilo de manzanas?",
      ["Cuatro dólares", "Dos dólares", "Tres dólares"],
      2,
      "Tres dólares el kilo.",
    ),
    q(
      "¿De cuándo son las manzanas del puesto?",
      ["Son de hoy y frescas", "De ayer por la tarde", "De la semana pasada"],
      0,
      "¿Están frescas? Sí, son de hoy.",
    ),
    q(
      "¿Cuánto compra el cliente de naranjas?",
      ["Medio kilo", "Un kilo", "Dos kilos"],
      1,
      "Un kilo de naranjas, por favor.",
    ),
    q(
      "¿Cuánto paga el cliente en total?",
      ["Cuatro dólares con cincuenta", "Cinco dólares con cincuenta", "Siete dólares con veinte"],
      1,
      "Son cinco dólares con cincuenta.",
    ),
    q(
      "¿Qué dice el cliente cuando no quiere nada más?",
      ["Nada más, gracias", "Ya me voy a casa", "No, eso es todo"],
      2,
      "No, eso es todo.",
    ),
    q(
      "¿Qué compró la persona ayer en el mercado?",
      ["Manzanas y naranjas", "Tomates y verduras", "Peras y plátanos"],
      0,
      "Compré manzanas y naranjas.",
    ),
    q(
      "¿Qué significa «medio kilo»?",
      ["Un cuarto de kilo", "La mitad de un kilo", "Dos kilos"],
      1,
      "Medio kilo es la mitad.",
    ),
  ]),
  quiz("es", "a2", "taxi-y-autobus", [
    q(
      "¿Qué palabra se entiende en todas partes?",
      ["Camión", "Autobús", "Colectivo"],
      1,
      "Autobús se entiende en todas partes.",
    ),
    q(
      "¿Cuánto cuesta el pasaje en la conversación del autobús?",
      ["Dos dólares con cincuenta", "Cinco dólares con quince", "Un dólar con veinticinco"],
      2,
      "Un dólar con veinticinco.",
    ),
    q(
      "¿Cuánto tiempo tarda el autobús en llegar?",
      ["Unos veinte minutos", "Unos diez minutos", "Casi una hora"],
      0,
      "¿Cuánto tiempo tarda? Unos veinte minutos.",
    ),
    q(
      "¿Adónde va la persona en el taxi?",
      ["Al aeropuerto", "Al hotel", "A la estación"],
      0,
      "Al aeropuerto, por favor.",
    ),
    q(
      "¿Cuánto tarda el viaje en taxi?",
      ["Unos cuarenta minutos", "Unos treinta minutos", "Una hora y media"],
      1,
      "Unos treinta minutos.",
    ),
    q(
      "¿Cuánto paga la persona por el taxi?",
      ["Treinta dólares", "Quince dólares", "Veinte dólares"],
      2,
      "Son veinte dólares.",
    ),
    q(
      "¿Qué le pide la persona al taxista durante el viaje?",
      ["Ir un poco más despacio", "Parar aquí, por favor", "Esperar un rato afuera"],
      1,
      "¿Puede parar aquí, por favor?",
    ),
  ]),
  quiz("es", "b1", "una-cita-con-el-medico", [
    q(
      "¿Con qué frase se pide una cita con el médico?",
      [
        "Con la frase «necesito un doctor ya»",
        "Con la frase «deseo una consulta»",
        "Con la frase «quisiera pedir una cita»",
      ],
      2,
      'Una frase muy clara es: "Quisiera pedir una cita con el médico."',
    ),
    q(
      "¿Qué síntomas menciona la persona en la recepción?",
      ["Fiebre y dolor de garganta", "Tos y dolor de cabeza fuerte", "Mareos y dolor de espalda"],
      0,
      'Basta con decir: "Tengo fiebre y dolor de garganta."',
    ),
    q(
      "¿Qué expresión sirve para decir cuánto tiempo llevas con el problema?",
      ["Después de varias semanas", "Desde hace tres días", "Durante toda la noche"],
      1,
      'Fíjate en "desde hace tres días". Es la forma más natural de decir cuánto tiempo llevas con el problema.',
    ),
    q(
      "¿Qué puede hacer una persona que no conoce una palabra?",
      [
        "Llamar a un familiar por teléfono",
        "Señalar la parte del cuerpo",
        "Salir de la clínica y volver mañana",
      ],
      1,
      'Puedes señalar la parte del cuerpo y decir: "Me duele aquí."',
    ),
    q(
      "¿Qué tratamiento se confirma como ejemplo con el médico?",
      [
        "Una pastilla cada ocho horas",
        "Una cápsula cada doce horas, con agua",
        "Dos tabletas por la mañana",
      ],
      0,
      "Entonces, ¿tengo que tomar una pastilla cada ocho horas?",
    ),
    q(
      "¿Qué conviene revisar antes de ir al médico?",
      ["Cuánto cuestan las pastillas", "Dónde queda la farmacia", "Cómo funciona el seguro"],
      2,
      "Antes de ir, conviene revisar cómo funciona tu seguro o tu sistema de salud.",
    ),
    q(
      "¿Qué se debe hacer en una emergencia de verdad?",
      [
        "Llamar al número de emergencias",
        "Esperar en casa hasta el día siguiente",
        "Pedir turno en la clínica",
      ],
      0,
      "Y si es una emergencia de verdad, no pidas cita: llama al número de emergencias de tu país.",
    ),
  ]),
  quiz("es", "b1", "conocer-a-los-vecinos", [
    q(
      "¿Cuál es el primer paso para conocer a los vecinos?",
      ["Organizar una fiesta", "Saludar, algo pequeño", "Regalar comida casera"],
      1,
      "En mi opinión, el primer paso es el más pequeño: saludar.",
    ),
    q(
      "¿Qué frase usa alguien que llegó hace poco al edificio?",
      ["Acabo de mudarme al tercer piso", "Vivo aquí desde hace años", "Soy el dueño del edificio"],
      0,
      'Una frase muy útil es: "Buenas tardes. Acabo de mudarme al tercer piso."',
    ),
    q(
      "¿Cómo se suele hablar con los vecinos mayores en muchos países?",
      ["Con apodos", "Solo de vos", "De usted"],
      2,
      "con los vecinos mayores, o con personas que no conoces, en muchos países lo normal es hablar de usted.",
    ),
    q(
      "¿A qué hora se oye la música fuerte?",
      ["A las diez", "A medianoche", "A las once"],
      2,
      "Imagina que pasan unas semanas, y cada noche, a las once, se oye música fuerte en el departamento de arriba.",
    ),
    q(
      "¿Qué se dice para explicar el problema sin acusar?",
      [
        "Mañana tengo que madrugar mucho",
        "Por las noches me cuesta dormir",
        "No puedo estudiar en mi casa",
      ],
      1,
      'Mejor di: "Por las noches se oye bastante la música, y me cuesta dormir."',
    ),
    q(
      "¿Cómo se propone una solución al vecino?",
      [
        "Bajar el volumen después de las diez",
        "Cambiar de departamento antes de mayo",
        "Cerrar la ventana temprano siempre",
      ],
      0,
      'Tercero, propón una solución: "¿Sería posible bajar un poco el volumen después de las diez?"',
    ),
    q(
      "¿Qué se puede hacer si el ruido continúa varios días?",
      [
        "Llamar a la policía de inmediato",
        "Tocar la pared con fuerza",
        "Hablar con la administración",
      ],
      2,
      "Y si el ruido continúa después de varios días, entonces puedes hablar con la administración del edificio, si existe",
    ),
  ]),
  quiz("es", "b2", "pedir-un-aumento-de-sueldo", [
    q(
      "¿Cuáles son las tres cosas que lo cambian todo al pedir un aumento?",
      [
        "Preparación, momento y manera",
        "Experiencia, antigüedad y puntualidad",
        "Cifra, contrato y beneficios",
      ],
      0,
      "de tres cosas que lo cambian todo: la preparación, el momento y la manera de decirlo.",
    ),
    q(
      "¿Cómo se debe entender pedir un aumento?",
      [
        "Un favor que se pide al jefe",
        "Una conversación profesional",
        "Una queja formal contra la empresa",
      ],
      1,
      "Pedir un aumento no es una petición de favor, sino una conversación profesional.",
    ),
    q(
      "¿Qué argumento es más fuerte al pedir el aumento?",
      [
        "Hablar de tus gastos personales y del alquiler",
        "Mencionar proyectos, procesos y clientes concretos",
        "Hablar de la crisis de la empresa y del país",
      ],
      1,
      'Es mucho más fuerte decir: "Desde enero asumí este proyecto, mejoré este proceso y trabajé con estos clientes".',
    ),
    q(
      "¿Cuándo suele estar más receptiva la persona que decide?",
      ["Durante un momento de crisis", "Al comenzar el día laboral", "Al terminar un proyecto"],
      2,
      "En cambio, después de terminar bien un proyecto, o cuando se acerca una revisión anual, la persona que decide suele estar más receptiva.",
    ),
    q(
      "¿Cuánto tiempo se propone para la reunión?",
      ["Veinte minutos", "Media hora", "Toda la mañana libre"],
      0,
      'Pide una reunión corta, con una frase como: "¿Podríamos hablar veinte minutos sobre mi trayectoria y mi sueldo?"',
    ),
    q(
      "¿Qué se recomienda hacer después de decir la cifra?",
      ["Bajar la cifra de inmediato", "Cambiar de tema enseguida", "Hacer una pausa y escuchar"],
      2,
      "Y cuarto, haz una pausa, y escucha.",
    ),
    q(
      "¿Qué significa la expresión «poner sobre la mesa»?",
      [
        "Cerrar un tema para siempre",
        "Presentar un tema para discutirlo",
        "Dejar un asunto sin resolver todavía",
      ],
      1,
      'Tercera: "poner sobre la mesa". Significa presentar un tema o una opción para discutirla.',
    ),
  ]),
  quiz("en", "everyday-english-explained", "making-plans-in-english", [
    q(
      'Why do the hosts like to open with "Are you free on Saturday?"',
      [
        "It names a day and a place for the meeting",
        "It tells the friend exactly what to do",
        "It is short and friendly and does not force anything",
      ],
      2,
      "It's short, it's friendly, and it doesn't force anything.",
    ),
    q(
      'What does the phrase "How about" do when you make a plan?',
      [
        "It gives an idea for what to do",
        "It asks the friend to check a calendar",
        "It ends the plan in a polite way",
      ],
      0,
      'Then you give an idea. The easiest phrase is "How about" plus an activity.',
    ),
    q(
      'Why do the hosts suggest the question "Does that work for you?"',
      [
        "It shows that you are excited about the plan",
        "It gives the other person a real choice",
        "It tells the friend the time is fixed",
      ],
      1,
      'It means, "Is this okay for you?" It gives the other person a real choice.',
    ),
    q(
      'What does "I\'m up for it" mean?',
      ["You are happy to do it", "You need more time to decide", "You want to change the plan"],
      0,
      'That means, "I\'m happy to do that."',
    ),
    q(
      "What can you say if you cannot answer an invitation right away?",
      [
        "Say no and suggest another weekend",
        "Ask the friend to call you later on",
        "Say you will check and get back to them",
      ],
      2,
      "\"Let me check and get back to you.\" It's honest, and it's polite.",
    ),
    q(
      "What does \"Let's say seven o'clock\" mean?",
      [
        "Seven is the latest time we can meet",
        "Let's choose seven, unless there's a problem",
        "Seven is too early, so pick a later hour",
      ],
      1,
      "It means, \"Let's choose seven, unless there's a problem.\"",
    ),
    q(
      "What do the hosts say about the short turns in their demo?",
      [
        "Real plans are made in small, easy pieces",
        "Good plans need a long, careful explanation",
        "Friends should write down each plan first",
      ],
      0,
      "Notice how short every turn was. Real plans are made in small, easy pieces.",
    ),
  ]),
  quiz("en", "everyday-english-explained", "cancelling-plans-politely", [
    q(
      "What is the first rule for cancelling a plan?",
      [
        "Send a small gift to the other person",
        "Tell the person as soon as possible",
        "Ask a friend to go in your place",
      ],
      1,
      "Tell them early. If you know you can't come, say so as soon as possible.",
    ),
    q(
      'In "I can\'t make it", what does "make it" mean?',
      ["Pay", "Leave", "Come"],
      2,
      '"Make it" is very common. "Can you make it on Friday?" means "Can you come on Friday?"',
    ),
    q(
      'What does "Something came up" tell the other person?',
      [
        "Something unexpected happened",
        "Someone said something rude",
        "The plan became too expensive",
      ],
      0,
      "It means something unexpected happened, so you can't come.",
    ),
    q(
      'In the phrase "good company", what does "company" suggest about you?',
      ["Happy to pay the bill", "Good at business", "Fun to be around"],
      2,
      '"Good company." So it means "fun to be around"?',
    ),
    q(
      "What do the hosts say many learners forget to do after they cancel?",
      ["Offer another time", "Explain every detail", "Send a second apology"],
      0,
      "Now, rule number three is the one many learners forget. After you cancel, offer another time.",
    ),
    q(
      'What does "No worries" mean when someone cancels on you?',
      ["I am angry but I will wait", "It's fine, don't be upset", "Please call me again tomorrow"],
      1,
      '"No worries" is very common. It means, "It\'s fine, don\'t be upset."',
    ),
    q(
      "What formula do the hosts give for a good cancellation?",
      [
        "A phone call, a gift, a long story, a promise",
        "Early message, short sorry, simple reason, new plan",
        "Strong excuse, loud sigh, full refund, new friend",
      ],
      1,
      "So the formula is: early message, short sorry, simple reason, new plan.",
    ),
  ]),
  quiz("en", "everyday-english-explained", "asking-someone-to-repeat", [
    q(
      "What do many learners do instead of asking someone to repeat?",
      ["They smile and nod", "They walk away quickly", "They write the words down"],
      0,
      "Many people just smile and nod, because they feel shy about asking.",
    ),
    q(
      'How is "Pardon?" different from "Sorry?"',
      [
        "It is only used on the phone",
        "It is a bit more formal",
        "It is a question about one word",
      ],
      1,
      '"Pardon?" is a bit more formal. Both are fine.',
    ),
    q(
      "What important idea do the hosts give about asking for help?",
      [
        "Explain that the speaker made a mistake",
        "Make a joke before you ask",
        "Put the focus on what you need",
      ],
      2,
      "Put the focus on what you need, not on what the other person did wrong.",
    ),
    q(
      'In "I didn\'t catch your name", what does "catch" mean?',
      ["Write and remember", "Hear and understand", "Walk and follow"],
      1,
      '"Catch" here means "hear and understand."',
    ),
    q(
      'What does "Could you put that another way?" ask for?',
      ["Say it with different words", "Say it again more loudly", "Say it in your own language"],
      0,
      'It means "say it with different words."',
    ),
    q(
      "Why do the hosts like to say the main idea back to the speaker?",
      [
        "It makes the speaker talk less",
        "It lets you change the topic",
        "It shows you were listening",
      ],
      2,
      "It's a safe way to be sure. And it also shows you were listening.",
    ),
    q(
      "In the bus example, what did the listener miss?",
      ["The number of the stop", "The time of the bus", "The name of the street"],
      0,
      "The listener missed the number.",
    ),
  ]),
  quiz("en", "everyday-english-explained", "giving-and-taking-compliments", [
    q(
      'Why can answering a compliment with "it was nothing" feel strange in English?',
      [
        "It sounds too proud and a bit loud",
        "It sounds like a joke to most people",
        "It can sound like you are disagreeing",
      ],
      2,
      "It can sound humble, but it can also sound like you're disagreeing with the other person.",
    ),
    q(
      "What is the simplest way to reply to a compliment?",
      ["Say the same words back", "Just say thank you", "Say it was easy work"],
      1,
      'The simplest one is just "Thank you."',
    ),
    q(
      'Why do the hosts prefer a detailed compliment to "Nice presentation"?',
      [
        "A specific compliment is memorable",
        "It is a formal sentence that bosses like",
        "It sounds more like a question",
      ],
      0,
      "A general compliment is nice. A specific compliment is memorable.",
    ),
    q(
      "What do the hosts advise about compliments at work?",
      [
        "Praise their clothes and hair",
        "Avoid kind words until a friendship begins",
        "Stay with the work, not looks",
      ],
      2,
      "So at work, stay with the work. Keep it about the work, not looks.",
    ),
    q(
      "How should you return a compliment?",
      [
        "Say thank you first, then add your own",
        "Repeat the exact same sentence back to them",
        "Smile and say nothing at all",
      ],
      0,
      "Then say thank you first, and then add your own.",
    ),
    q(
      'Why is "Your English is good for someone who\'s only studied for a year" a problem?',
      [
        "It is too short and sounds cold",
        "It compares, and that spoils it",
        "It praises the wrong skill entirely",
      ],
      1,
      'The "for someone" part spoils it. A kinder compliment doesn\'t compare.',
    ),
    q(
      'What does "That jacket really suits you" mean?',
      ["It fits your size", "It was not expensive", "It looks good on you"],
      2,
      "If something suits you, it looks good on you.",
    ),
  ]),
  quiz("en", "everyday-english-explained", "complaining-politely", [
    q(
      "What are the three steps of a calm complaint, in order?",
      [
        "Say sorry, ask for the manager, say thank you",
        "Get attention kindly, describe the problem, say what you'd like",
        "Describe the problem, ask for a refund, leave quickly",
      ],
      1,
      "First, get attention kindly. Second, describe the problem. Third, say what you'd like.",
    ),
    q(
      'What does "I\'m afraid" mean in a polite complaint?',
      [
        "A polite way to introduce bad news",
        "A sign that you are really frightened",
        "A way to ask for a lower price",
      ],
      0,
      "It doesn't mean you're scared. It's a polite way to introduce bad news.",
    ),
    q(
      'Why do the hosts like "There seems to be a problem with"?',
      [
        "It shows you are very sure about all the facts",
        "It tells the staff to hurry up and help you",
        "It is gentle and leaves room for a mistake",
      ],
      2,
      'Notice "seems." It\'s gentle. It leaves room for a simple mistake.',
    ),
    q(
      "Why must you add a request when you complain?",
      [
        "The other person needs to know what to do",
        "The request makes the complaint sound longer",
        "Staff often forget the first problem",
      ],
      0,
      "If you only describe the problem, the other person doesn't know what to do. So add a request.",
    ),
    q(
      "What should you do if the first answer is no?",
      [
        "Repeat the whole story, only much louder",
        "Stay calm and be a little more direct",
        "Leave and write a bad review",
      ],
      1,
      "Stay calm, and be a little more direct.",
    ),
    q(
      "What do the hosts say about sarcasm?",
      [
        "It makes the staff laugh and help",
        "It works best with managers",
        "It can sound rude in English",
      ],
      2,
      'Also, try to avoid sarcasm. "Oh, great, another delay" can sound rude in English, even if it feels funny to you.',
    ),
    q(
      "Why do the hosts say not to raise your voice?",
      [
        "A quiet voice is much easier to hear",
        "The other person may feel attacked",
        "A fast voice sounds more polite",
      ],
      1,
      "If your voice is loud, the other person may feel attacked, and then they stop listening.",
    ),
  ]),
  quiz("en", "everyday-english-explained", "ending-a-conversation-politely", [
    q(
      "What three parts does a polite ending usually have?",
      [
        "A signal, a reason, and a warm goodbye",
        "A joke, a question, and a firm handshake",
        "A story, a promise, and a quick wave",
      ],
      0,
      "A polite ending usually has three small parts. A signal, a reason, and a warm goodbye.",
    ),
    q(
      'What does "I won\'t keep you" mean?',
      [
        "You want them to stay and talk a little longer",
        "You must leave because of a train",
        "You know they are busy, so you let them go",
      ],
      2,
      "It means, \"I know you're busy, so I'll let you go.\"",
    ),
    q(
      "How big does your reason for leaving need to be?",
      ["It should be long and detailed", "A small one is enough", "It must be about work"],
      1,
      "You don't need a big reason. A small one is enough.",
    ),
    q(
      'What does "catching up" mean?',
      [
        "Running to meet someone who is very late",
        "Finishing the work that is still not done",
        "Talking with someone you haven't seen for a while",
      ],
      2,
      "It means talking with someone you haven't seen for a while.",
    ),
    q(
      "What can you say if the other person keeps talking?",
      [
        "Pretend to answer a call on your phone",
        "Say you are sorry to cut them off",
        "Walk away without a word",
      ],
      1,
      '"I\'m so sorry to cut you off, but I really have to go."',
    ),
    q(
      "What do the hosts say about ending a phone call?",
      [
        "It can take a few steps, which is normal",
        "It must be done in one sentence",
        "It should be shorter than a chat in person",
      ],
      0,
      "On the phone, the ending can take a few steps, and that's completely normal.",
    ),
    q(
      "Why do the hosts call the conference goodbye a good ending?",
      [
        "It has a long reason and a very big apology",
        "It is short and warm, and nobody feels uncomfortable",
        "It lets both people swap phone numbers and emails",
      ],
      1,
      "It's a very natural ending. It's short, it's warm, and nobody feels uncomfortable.",
    ),
  ]),
];

/** Round 53: the 17 episodes published 2026-12-05 (EN C1 re-voices, the FR B2 tu-ou-vous re-voice, FR A1-C1, ES A1-C1).
 * The tu-ou-vous re-voice speaks the same script as the episode it replaced, so it keeps those questions. */
export const PODCAST_QUIZZES_R53: PodcastQuiz[] = [
  quiz("en", "c1", "why-we-care-what-people-think-v2", [
    q(
      "Why did our brains become so sensitive to social signals?",
      [
        "Social media trained them to react to others",
        "Belonging to a group once meant survival",
        "Schools reward visible approval early on",
      ],
      1,
      "belonging to a group wasn't just emotionally comforting — it mattered for survival",
    ),
    q(
      "What is the imaginary audience?",
      [
        "Feeling people pay us more attention than they do",
        "A crowd we picture to calm ourselves before speaking",
        "The habit of rehearsing speeches alone at home",
      ],
      0,
      "the feeling that people are paying far more attention to us than they actually are",
    ),
    q(
      "Why does fear of embarrassment hold back personal growth?",
      [
        "It makes people practise a skill far too much",
        "It teaches us to avoid meeting new people",
        "Learning anything starts with being bad at it",
      ],
      2,
      "learning almost anything requires being bad at it first",
    ),
    q(
      "What is the flaw in comparing yourself with people online?",
      [
        "Comparing yourself only with friends you know well",
        "Comparing reality with a selected version",
        "Comparing your life with your own past self",
      ],
      1,
      "You're comparing reality with a carefully selected version of reality.",
    ),
    q(
      "According to the episode, when does caring about opinions become a problem?",
      [
        "When friends openly disagree with our decisions",
        "When we ignore every opinion that we hear",
        "When approval becomes the reason for decisions",
      ],
      2,
      "The problem starts when approval becomes the reason behind our decisions.",
    ),
    q(
      "How does the episode describe real confidence?",
      [
        "Being okay that some people won't like you",
        "Making sure every peer approves of what you do",
        "Never making a mistake in front of others",
      ],
      0,
      "not believing everyone will like you, but being okay with the fact that some people won't",
    ),
    q(
      'What does the expression "a highlight reel" mean?',
      [
        "Film footage from a big sporting event",
        "The best parts of a life, with the rest left out",
        "A short summary of the main news of the day",
      ],
      1,
      "The best, most impressive parts of someone's life — with everything else left out.",
    ),
  ]),
  quiz("en", "c1", "why-busy-is-good-v2", [
    q(
      "How does the episode separate busyness from productivity?",
      [
        "Busyness measures hours worked; productivity measures pay received",
        "Both measure exactly the same kind of effort",
        "Busyness measures activity; productivity, results",
      ],
      2,
      "busyness measures activity. Productivity is about results.",
    ),
    q(
      "Why can being busy feel easier than being still?",
      [
        "Constant activity leaves little time to think",
        "Stillness is physically more tiring than working",
        "Quiet places make it much harder to concentrate",
      ],
      0,
      "When you're constantly doing something, you don't have much time to think",
    ),
    q(
      "What cultural message does the episode say sits underneath long working hours?",
      [
        "Busy people usually earn more money",
        "Busy has come to mean being important",
        "Busy people tend to be disorganised",
      ],
      1,
      "busy means important.",
    ),
    q(
      "How does the episode describe the role of rest?",
      [
        "A reward you earn after everything is finished",
        "Something only lazy people really need",
        "Something that can make productivity possible",
      ],
      2,
      "rest isn't the opposite of productivity. Sometimes it's what makes productivity possible.",
    ),
    q(
      "What is the trap the speaker describes?",
      [
        "Free time feels uncomfortable, so we fill it",
        "Free time gets wasted scrolling on our screens",
        "Deadlines keep getting longer every single year",
      ],
      0,
      "So when you have free time, you feel uncomfortable.",
    ),
    q(
      "What does the speaker suggest as the answer to constant busyness?",
      [
        "Work harder to catch up with others",
        "Become more intentional about our time",
        "Stop answering all work messages",
      ],
      1,
      "The answer isn't to become lazy. It's to become more intentional.",
    ),
    q(
      'What does the expression "to recharge" mean?',
      ["To rest and regain your energy", "To charge a device overnight", "To pay a bill again"],
      0,
      "To rest and regain your energy.",
    ),
  ]),
  quiz("en", "c1", "is-there-one-true-you-v2", [
    q(
      "What does narrative identity involve?",
      [
        "An invented fiction meant to impress other people",
        "A fixed record of every childhood fact you know",
        "Arranging chosen events into an explanation",
      ],
      2,
      "you keep a handful, and you arrange them into something that explains how you became who you are.",
    ),
    q(
      "What shows that the story of the self updates over time?",
      [
        "The childhood events themselves change over the years",
        "Your childhood story differs at twenty and forty",
        "People forget most of what happened to them",
      ],
      1,
      "The version of your childhood you told at twenty isn't quite the version you tell at forty",
    ),
    q(
      "What does the music comparison illustrate?",
      [
        "One piece sounds different yet stays the same",
        "A concert hall makes any song sound better",
        "Small rooms hide the mistakes of players",
      ],
      0,
      "the same way a single piece of music sounds different in a small room than in a concert hall without stopping being the same piece.",
    ),
    q(
      'What does "being yourself" probably mean, according to the episode?',
      [
        "Returning to your one original default setting",
        "Choosing which version to keep writing forward",
        "Behaving in exactly the same way in every room",
      ],
      1,
      "Noticing which version of you, across all these contexts, you actually want to keep writing forward",
    ),
    q(
      "Why do people feel guilty when they notice they have changed?",
      [
        "Other people judge any change very harshly",
        "Memories of the past slowly begin to fade",
        "The earlier version seems to have a claim",
      ],
      2,
      "As if the earlier version of you had a claim on the current one.",
    ),
    q(
      "How does the speaker frame the fact that the story keeps being edited?",
      [
        "A failure to stay consistent with your past",
        "A betrayal of your earlier chapters",
        "What a self does when it meets more life",
      ],
      2,
      "That's what a self actually does when it's exposed to more life.",
    ),
    q(
      'What does the expression "to dig something up" mean?',
      [
        "To bury something so that it stays out of sight",
        "To search for and uncover something hidden",
        "To plant something to grow later",
      ],
      1,
      "To search for and uncover something hidden or buried.",
    ),
  ]),
  quiz("en", "c1", "are-we-losing-the-skill-of-thinking-v2", [
    q(
      "What is new about generative tools compared with earlier tools?",
      [
        "They can produce the first attempt at a thought",
        "They only store information on our behalf all day",
        "They only carry out long and tedious calculations",
      ],
      0,
      "They can offload the first attempt at a thought itself",
    ),
    q(
      "What is the Google effect?",
      [
        "People forget how to type by hand over time",
        "People search the web far more than they read",
        "People recall where information is, not the information",
      ],
      2,
      "people remember where to find information instead of the information itself",
    ),
    q(
      "What did studies of London taxi drivers find?",
      [
        "Their memory declined faster than average with age",
        "A navigation-linked brain part was larger",
        "They navigated worse than people using phones",
      ],
      1,
      "found that a part of the brain linked to navigation was larger in them than in most people.",
    ),
    q(
      "What happens if you keep skipping the effortful first draft of your thinking?",
      [
        "You get less practised at thinking from nothing",
        "Your abilities break down in a dramatic way",
        "The tools slowly stop working properly for you",
      ],
      0,
      "You just quietly get less practiced at the specific discomfort of thinking something through from nothing",
    ),
    q(
      "What does the episode say is the more useful question?",
      [
        "Whether AI should be allowed to exist at all",
        "How quickly tools can finish our daily tasks",
        "Which parts of thinking we hand over",
      ],
      2,
      "which parts of my thinking am I comfortable handing over",
    ),
    q(
      "What habit does the episode recommend for things you want to think well about?",
      [
        "Ask the assistant first, then refine its answer",
        "Form a rough opinion before asking",
        "Avoid every tool for a whole week at a time",
      ],
      1,
      "try forming a rough opinion before you ask anything else what it thinks.",
    ),
    q(
      'What does the expression "a blanket rule" mean?',
      [
        "A rule that only applies in the cold",
        "A rule written only for experts",
        "A rule applied broadly, with no exceptions",
      ],
      2,
      "A rule applied broadly, without exceptions for specific cases.",
    ),
  ]),
  quiz("fr", "b2", "tu-ou-vous-au-travail-r2", [
    q(
      "Que marque l'emploi de « tu » entre collègues ?",
      ["Nous sommes distants", "Nous sommes proches", "Nous sommes inconnus"],
      1,
      "« Tu » dit : nous sommes proches, ou nous sommes dans le même groupe.",
    ),
    q(
      "Dans quel milieu se dit-on souvent « tu » dès le premier jour ?",
      [
        "Dans les jeunes entreprises",
        "Dans les banques traditionnelles",
        "Dans les cabinets d'avocats",
      ],
      0,
      "Dans certaines entreprises, souvent dans les jeunes entreprises, la communication ou le milieu créatif, on se dit « tu » dès le premier jour",
    ),
    q(
      "Quel est le premier conseil pour choisir entre « tu » et « vous » ?",
      ["Poser la question", "Vouvoyer tout le monde", "Observer avant de parler"],
      2,
      "Premier conseil : observez avant de parler.",
    ),
    q(
      "Que peut-on répondre à « On peut se tutoyer, si vous voulez » ?",
      ["Pas du tout", "Je m'excuse", "Avec plaisir"],
      2,
      "À ce moment-là, vous pouvez répondre : « Avec plaisir. »",
    ),
    q(
      "Peut-on utiliser le prénom de quelqu'un et continuer à le vouvoyer ?",
      ["Non, c'est interdit", "Oui, c'est courant", "Seulement avec ses amis"],
      1,
      "C'est courant dans un message professionnel : « Bonjour Marie, je vous remercie pour votre réponse. »",
    ),
    q(
      "Que dit-on pour s'excuser quand on a dit « tu » sans le vouloir ?",
      [
        "Pardon, le tutoiement m'a échappé",
        "Excusez-moi, j'ai oublié votre nom",
        "Désolé, je me suis trompé de bureau",
      ],
      0,
      "Vous pouvez simplement dire : « Pardon, le tutoiement m'a échappé. »",
    ),
    q(
      "Que peut signifier le fait qu'un responsable tutoie son équipe alors qu'elle le vouvoie ?",
      [
        "Une règle écrite dans le contrat",
        "Une erreur de langue",
        "Une simple habitude de génération",
      ],
      2,
      "c'est parfois une habitude de secteur ou de génération.",
    ),
  ]),
  quiz("fr", "a1", "demander-son-chemin", [
    q(
      "Quelle formule permet de commencer poliment quand on demande son chemin ?",
      ["Bonne journée", "Excusez-moi", "Merci beaucoup"],
      1,
      "Avec « excusez-moi », vous commencez poliment.",
    ),
    q(
      "Que veut dire « puis » dans « tout droit, puis à gauche » ?",
      ["Après", "Avant", "Jamais"],
      0,
      "« Puis » veut dire « après ».",
    ),
    q(
      "Que veut dire « je vous en prie » ?",
      ["Au revoir", "S'il vous plaît", "De rien"],
      2,
      "« je vous en prie » veut dire « de rien »",
    ),
    q(
      "Dans la conversation, à quelle distance est la gare ?",
      ["À deux minutes", "À dix minutes", "À cinq minutes"],
      2,
      "Non, c'est à cinq minutes.",
    ),
    q(
      "Que demande-t-on avec la question « C'est loin ? »",
      ["Si l'endroit est loin", "Si c'est ouvert", "Si l'endroit est grand"],
      0,
      "vous demandez si l'endroit est loin",
    ),
    q(
      "Quel endroit cherche-t-on dans l'exercice avec la personne dans la rue ?",
      ["La gare", "La poste", "Le marché"],
      1,
      "Vous cherchez la poste",
    ),
    q(
      "Que répond la personne quand on dit « Merci beaucoup » ?",
      ["Tout droit", "À gauche, merci", "Je vous en prie"],
      2,
      "Je vous en prie. Bonne journée.",
    ),
  ]),
  quiz("fr", "b2", "ecrire-un-mail-professionnel", [
    q(
      "Quelle formule d'ouverture est la plus sûre pour un premier message à quelqu'un ?",
      [
        "« Cher Monsieur », plus chaleureux",
        "« Salut », plus direct et simple",
        "« Bonjour Madame » ou « Bonjour Monsieur »",
      ],
      2,
      "la formule la plus sûre est « Bonjour Madame » ou « Bonjour Monsieur »",
    ),
    q(
      "Que conseille l'épisode face au registre de la personne qui vous écrit ?",
      [
        "Reprendre le registre de l'autre",
        "Rester toujours très formel, sans exception",
        "Choisir un ton plus familier que le sien",
      ],
      0,
      "copiez le registre de l'autre personne",
    ),
    q(
      "Selon l'épisode, comment structurer un bon message ?",
      [
        "Un long récit suivi d'une excuse polie",
        "Le motif, le détail, puis ce qu'on attend",
        "Plusieurs paragraphes de détails techniques",
      ],
      1,
      "une phrase pour dire pourquoi vous écrivez, une ou deux phrases pour le détail, et une phrase pour dire ce que vous attendez",
    ),
    q(
      "Pourquoi certains lecteurs n'aiment-ils pas « Je vous remercie par avance » ?",
      [
        "La formule est jugée trop longue",
        "Elle paraît trop familière pour un mail",
        "Elle met la pression, comme si tout était acquis",
      ],
      2,
      "« Je vous remercie par avance » met un peu de pression, comme si la réponse était déjà acquise",
    ),
    q(
      "Quelle formule de fin est la plus répandue en France ?",
      ["« Bien à vous »", "« Cordialement »", "« Bien cordialement »"],
      1,
      "La formule la plus répandue, en France, est « Cordialement ».",
    ),
    q(
      "Que veut dire « Je me permets de vous relancer » ?",
      [
        "Je rappelle poliment une demande restée sans réponse",
        "Je vous remercie de votre aide précieuse",
        "Je reste à votre disposition pour toute question",
      ],
      0,
      "C'est la façon polie de rappeler une demande restée sans réponse.",
    ),
    q(
      "Pourquoi les formules longues sont-elles moins adaptées à un mail du quotidien ?",
      [
        "Elles sont désormais jugées incorrectes",
        "Elles sont réservées aux proches collègues",
        "Elles donnent une impression de distance",
      ],
      2,
      "elles peuvent donner une impression de distance, voire de raideur",
    ),
  ]),
  quiz("fr", "b2", "la-bise-ou-la-poignee-de-main", [
    q(
      "Quel geste choisit-on en général dans un cadre professionnel ou formel ?",
      [
        "La bise, même avec un client",
        "Un simple signe de la main",
        "La poignée de main, en général",
      ],
      2,
      "poignée de main. En général, c'est elle que l'on choisit dans un cadre professionnel ou formel",
    ),
    q(
      "Que faire au milieu d'un échange de bises quand on ne connaît pas l'habitude locale ?",
      [
        "Faire systématiquement deux bises",
        "Reculer d'un pas en souriant",
        "Suivre le mouvement de l'autre",
      ],
      2,
      "suivez simplement le mouvement de l'autre personne",
    ),
    q(
      "Selon l'épisode, qu'est-ce qui change d'une région à l'autre ?",
      ["Le nombre de bises échangées", "Le geste de la main", "L'heure habituelle des salutations"],
      0,
      "deux bises à certains endroits, trois ou quatre à d'autres",
    ),
    q(
      "Que conseille-t-on avec un collègue plus ancien ou plus haut placé ?",
      [
        "Attendre un peu avant de proposer",
        "Faire la bise en premier",
        "Tendre la main sans regarder sa réaction",
      ],
      0,
      "il vaut mieux attendre un peu",
    ),
    q(
      "Comment faire comprendre gentiment qu'on préfère ne pas faire la bise ?",
      [
        "En s'éloignant de la personne",
        "Avec une main tendue et un sourire",
        "En changeant vite de sujet de conversation",
      ],
      1,
      "une main tendue et un sourire le font comprendre gentiment",
    ),
    q(
      "Quelle question peut-on poser pour proposer ce geste après quelques rencontres ?",
      [
        "« Bonjour, je m'appelle Léa ? »",
        "« C'est un plaisir de vous rencontrer ? »",
        "« On se fait la bise ? »",
      ],
      2,
      "Troisièmement : « On se fait la bise ? ». C'est la question que l'on pose pour proposer ce geste.",
    ),
    q(
      "Que veut dire « tendre la main » ?",
      [
        "Donner une poignée de main très ferme",
        "Avancer la main pour dire bonjour",
        "Embrasser sur les joues",
      ],
      1,
      "Cela veut dire avancer la main pour dire bonjour.",
    ),
  ]),
  quiz("fr", "c1", "pourquoi-le-silence-met-mal-a-laise", [
    q(
      "Quelle est l'idée centrale de l'épisode sur le silence en conversation ?",
      [
        "On le remplit tout de suite de sens",
        "Il traduit toujours un manque d'intérêt",
        "Il reste presque toujours vide",
      ],
      0,
      "en conversation, le silence n'est presque jamais vide. On le remplit tout de suite de sens.",
    ),
    q(
      "Pourquoi remarque-t-on si vite une interruption du rythme de la conversation ?",
      [
        "On parle plus lentement que l'on ne croit",
        "On redoute de manquer une information",
        "On s'habitue à une cadence très rapide",
      ],
      2,
      "Nous nous habituons à cette cadence, et quand elle s'interrompt, nous remarquons l'écart tout de suite.",
    ),
    q(
      "Pourquoi l'esprit choisit-il souvent l'explication la plus inquiétante ?",
      [
        "Les silences sont longs",
        "L'incertitude est inconfortable",
        "Les gens sont naturellement distraits",
      ],
      1,
      "Comme l'incertitude est inconfortable, l'esprit choisit souvent l'explication la plus inquiétante.",
    ),
    q(
      "Que peut signifier le silence entre des amis très proches ?",
      [
        "Une colère retenue depuis longtemps",
        "Un manque d'intérêt pour l'autre",
        "Une marque d'intimité, sans malaise",
      ],
      2,
      "Beaucoup de gens y voient même une marque d'intimité",
    ),
    q(
      "Quelle phrase transforme un blanc inquiétant en silence normal quand on cherche ses mots ?",
      [
        "« Changeons de sujet, voulez-vous ? »",
        "« Attendez, je cherche le mot. »",
        "« Excusez-moi, je n'ai rien à dire. »",
      ],
      1,
      "« Attendez, je cherche le mot. » Cette phrase transforme un blanc inquiétant en un silence normal.",
    ),
    q(
      "Que recommande l'épisode quand le silence devient vraiment lourd ?",
      ["Poser une question ouverte", "Parler de la météo", "Quitter discrètement la conversation"],
      0,
      "quand le silence devient vraiment lourd, une question ouverte fait mieux",
    ),
    q(
      "Que signifie l'expression « meubler le silence » ?",
      [
        "Rester volontairement muet un moment",
        "Décorer une pièce",
        "Parler pour ne pas laisser de vide",
      ],
      2,
      "Elle veut dire parler pour ne pas laisser de vide.",
    ),
  ]),
  quiz("fr", "c1", "pourquoi-on-aime-la-nostalgie", [
    q(
      "Pourquoi certains souvenirs nous semblent-ils meilleurs qu'ils ne l'étaient ?",
      [
        "On les consigne par écrit avec précision",
        "On les raconte chaque fois à l'identique",
        "On laisse s'effacer les petits ennuis",
      ],
      2,
      "nous laissons s'effacer l'attente, la fatigue, les petits ennuis",
    ),
    q(
      "Que change le temps, selon l'épisode, quand un événement est terminé ?",
      ["Les faits eux-mêmes", "La manière de les ressentir", "Le nom des personnes concernées"],
      1,
      "Le temps ne change pas les faits, mais il change la manière de les ressentir",
    ),
    q(
      "Qu'est-ce qui déclenche le plus souvent la nostalgie ?",
      [
        "Une odeur, un goût, une chanson",
        "Un long raisonnement personnel",
        "Un conseil donné par un proche",
      ],
      0,
      "Elle arrive par une odeur, un goût, une chanson, un objet retrouvé au fond d'un placard.",
    ),
    q(
      "Dans le roman de Proust, que provoque le goût de la madeleine ?",
      [
        "L'envie d'écrire un livre",
        "Le souvenir d'un repas de fête",
        "Le retour de tout un monde d'enfance",
      ],
      2,
      "le goût d'une madeleine trempée dans du thé fait ressurgir tout un monde d'enfance",
    ),
    q(
      "Selon plusieurs chercheurs, à quoi peut servir la nostalgie ?",
      ["À fuir le présent", "À améliorer la mémoire", "À nous réconforter"],
      2,
      "elle peut aussi nous réconforter",
    ),
    q(
      "Quand la nostalgie devient-elle un piège ?",
      [
        "Quand elle revient trop rarement dans la vie",
        "Quand on compare sans cesse présent et passé",
        "Quand elle concerne uniquement les proches",
      ],
      1,
      "La nostalgie devient un piège quand elle sert à comparer sans cesse le présent à un passé embelli",
    ),
    q(
      "Que signifie « enjoliver un souvenir » ?",
      [
        "Le rendre plus beau qu'il n'était",
        "Le raconter à voix basse à un proche",
        "Le faire revenir en mémoire par un objet",
      ],
      0,
      "Elle veut dire le rendre plus beau qu'il n'était.",
    ),
  ]),
  quiz("fr", "c1", "pourquoi-on-aime-les-ragots", [
    q(
      "Qu'est-ce qu'un potin, selon l'épisode ?",
      [
        "Une règle de conduite au bureau",
        "Une information sur une personne absente",
        "Une information sur une personne présente",
      ],
      1,
      "Un potin, c'est une information sur une personne absente",
    ),
    q(
      "Quelle est la première raison de l'attrait pour les potins ?",
      [
        "Les autres nous intéressent énormément",
        "Nous aimons surtout faire du mal aux autres",
        "Nous manquons d'occupations pendant le travail",
      ],
      0,
      "les autres nous intéressent énormément",
    ),
    q(
      "Pourquoi le ragot circule-t-il si vite ?",
      ["Il est toujours vérifié", "Il est exigé par le groupe", "Il ressemble à un cadeau"],
      2,
      "il ressemble à un cadeau, et personne n'aime refuser un cadeau",
    ),
    q(
      "Pourquoi une personne concernée par un ragot ne peut-elle pas se défendre ?",
      [
        "Elle est absente de la conversation",
        "Elle ne comprend pas la langue",
        "Elle est toujours d'accord avec tout",
      ],
      0,
      "La personne concernée est absente, donc elle ne peut pas répondre.",
    ),
    q(
      "Quel test simple beaucoup de gens utilisent-ils avant de répéter une information ?",
      [
        "Compter combien de personnes écoutent",
        "Attendre le lendemain pour en parler",
        "Imaginer le dire devant la personne",
      ],
      2,
      "est-ce que je dirais cela devant la personne ?",
    ),
    q(
      "Que fait une attitude prudente face aux ragots dans un nouveau milieu ?",
      [
        "Ajouter des détails pour mieux participer",
        "Écouter poliment et changer doucement de sujet",
        "Prendre parti dès le premier jour de travail",
      ],
      1,
      "à écouter poliment, à ne pas ajouter de détails, et à changer doucement de sujet",
    ),
    q(
      "Que signifie « un secret de Polichinelle » ?",
      [
        "Un secret que personne d'autre ne connaît",
        "Un secret confié à un seul ami proche",
        "Un secret que tout le monde connaît",
      ],
      2,
      "Elle désigne un secret que tout le monde connaît déjà.",
    ),
  ]),
  quiz("es", "a1", "preguntar-el-camino", [
    q(
      "¿Qué palabra sirve para llamar la atención de alguien de forma amable?",
      ["Dígame, señor", "Perdón", "Bravo"],
      1,
      '"Perdón" es la forma amable de llamar la atención de alguien.',
    ),
    q(
      "¿Cómo se dice que un lugar no está lejos?",
      ["Está a la derecha", "Todo recto", "Está cerca"],
      2,
      "No, está cerca. Está a dos cuadras.",
    ),
    q(
      "¿Qué es una cuadra?",
      [
        "Lo que hay entre una esquina y la siguiente",
        "Una calle muy larga de la ciudad",
        "Un edificio grande que queda cerca de la estación",
      ],
      0,
      "Una cuadra es lo que hay entre una esquina y la siguiente.",
    ),
    q(
      "¿Cómo se puede decir «todo recto» en algunos países?",
      ["Todo cerca", "A dos cuadras", "Todo derecho"],
      2,
      'En algunos países también se dice "todo derecho".',
    ),
    q(
      "En la conversación, ¿hacia dónde hay que ir después de seguir todo recto?",
      ["A la derecha", "A la izquierda", "Hacia la estación"],
      1,
      "Todo recto, y después a la izquierda.",
    ),
    q(
      "¿Qué es «Que tenga un buen día»?",
      ["Una despedida amable", "Una pregunta sobre el camino", "Un saludo"],
      0,
      '"Que tenga un buen día" es una despedida amable.',
    ),
    q(
      "¿Qué se responde cuando alguien dice gracias?",
      ["Dígame", "Perdón, señor", "De nada"],
      2,
      '"De nada" es la respuesta a gracias.',
    ),
  ]),
  quiz("es", "b2", "hacer-una-reclamacion", [
    q(
      "¿Cómo describe el episodio un reclamo?",
      ["Una pelea con la empresa para ganar", "Un trámite con un objetivo", "Una queja larga"],
      1,
      "Un reclamo no es una pelea, sino un trámite con un objetivo.",
    ),
    q(
      "¿Qué conviene reunir antes de escribir o llamar?",
      [
        "Las opiniones de otros clientes sobre la tienda",
        "El nombre del dueño",
        "El número de pedido y la fecha",
      ],
      2,
      "la fecha de la compra, el número de pedido, lo que se prometió y lo que pasó",
    ),
    q(
      "¿Por qué fracasan muchos reclamos?",
      ["No dicen qué se quiere", "Son demasiado largos", "Se envían siempre por teléfono"],
      0,
      "Muchos reclamos fracasan porque cuentan el problema, pero no dicen qué se quiere.",
    ),
    q(
      "¿Para qué sirve proponer un plazo, como «en un plazo de diez días»?",
      [
        "Para saber cuándo hay que responder",
        "Para que el producto llegue antes",
        "Para evitar tener que hablar con un supervisor",
      ],
      0,
      "la otra parte sabe cuándo debe responder",
    ),
    q(
      "¿Qué se recomienda si la primera respuesta es no o no hay ninguna?",
      [
        "Repetir el mismo mensaje con más enojo",
        "Esperar sin volver a escribir",
        "Pedir que lo vea un supervisor",
      ],
      2,
      "responder por escrito, citar la conversación anterior, y pedir que tu caso lo vea un supervisor o un encargado",
    ),
    q(
      "¿Qué se puede hacer después de una llamada para dejar constancia?",
      [
        "Llamar otra vez al día siguiente",
        "Enviar un mensaje corto que la resuma",
        "Borrar la conversación para empezar de nuevo",
      ],
      1,
      "cuando termine la conversación puedes enviar un mensaje corto que la resuma",
    ),
    q(
      "¿Qué significa «hacerse cargo»?",
      [
        "Asumir la responsabilidad de resolver algo",
        "Fijar una fecha límite para que alguien responda",
        "Dejar algo por escrito",
      ],
      0,
      "Significa asumir la responsabilidad de resolver algo.",
    ),
  ]),
  quiz("es", "b2", "discrepar-en-una-reunion", [
    q(
      "¿Qué dice el episodio de una objeción a tiempo?",
      ["Siempre molesta", "Es mejor comentarla en el pasillo", "Suele ser una forma de ayudar"],
      2,
      "una objeción a tiempo suele ser una forma de ayudar",
    ),
    q(
      "¿Cómo conviene empezar cuando se discrepa?",
      [
        "Reconociendo algo de la idea del otro",
        "Diciendo que el plan es un error",
        "Pidiendo que hable primero otra persona",
      ],
      0,
      "Un buen comienzo reconoce algo de la idea del otro antes de añadir una duda.",
    ),
    q(
      "¿Por qué es mejor decir «me preocupa que el presupuesto no cubra la segunda fase»?",
      [
        "Porque nadie puede responder a una preocupación",
        "Porque describe una preocupación sin atacar",
        "Porque acusa a la otra persona",
      ],
      1,
      "La segunda describe una preocupación, y la otra persona puede responder con datos, sin sentirse atacada.",
    ),
    q(
      "¿Qué efecto tiene ofrecer una alternativa además de señalar un problema?",
      [
        "Se oye como quien quiere ganar la discusión",
        "Se oye como quien busca soluciones",
        "Se oye como un freno",
      ],
      1,
      "quien además propone, se oye como alguien que busca soluciones",
    ),
    q(
      "¿Qué significa «matizar»?",
      [
        "Precisar una opinión para que no suene absoluta",
        "Aceptar con claridad que otra persona tiene razón",
        "Considerar con calma algo antes de tomar una decisión",
      ],
      0,
      "Significa precisar una opinión para que no suene demasiado absoluta.",
    ),
    q(
      "¿Qué puede decir quien no logra que el grupo cambie de idea?",
      [
        "Que no volverá a opinar en ninguna otra reunión",
        "Que cambió de opinión solo por cortesía hacia el grupo",
        "Que quiere que conste su preocupación y ofrece ayuda",
      ],
      2,
      "Quiero que conste mi preocupación por el plazo, y cuenta conmigo para ayudar a que salga bien",
    ),
    q(
      "¿Por qué conviene observar primero cómo se hace en tu entorno?",
      [
        "Porque en todas partes se usa tú entre colegas",
        "Porque cambia según la empresa y el país",
        "Porque las jefas no aceptan ninguna crítica",
      ],
      1,
      "En algunas empresas y países, se espera que cada persona exprese su opinión abiertamente delante de todos.",
    ),
  ]),
  quiz("es", "c1", "la-sobremesa", [
    q(
      "¿Qué idea defiende la locutora sobre la sobremesa?",
      [
        "Es un resto de tiempo sin valor",
        "Es una costumbre que ya casi desapareció",
        "Es tiempo que se elige, no que sobra",
      ],
      2,
      "la sobremesa no es tiempo que sobra, sino tiempo que se elige",
    ),
    q(
      "¿Qué advertencia hace sobre cómo se vive la sobremesa?",
      [
        "No todas las familias ni ciudades la viven igual",
        "Solo existe en un país hispanohablante concreto",
        "Es obligatoria en cualquier invitación a comer",
      ],
      0,
      "No todas las familias ni todas las ciudades viven la sobremesa de la misma manera",
    ),
    q(
      "¿Por qué funciona la sobremesa, según el episodio?",
      [
        "Porque la comida es el centro",
        "Porque se conversa sin la presión de comer",
        "Porque se evitan siempre los temas difíciles",
      ],
      1,
      "se puede conversar sin la presión de tener que comer",
    ),
    q(
      "¿Cómo puede percibirse irse justo después del postre?",
      [
        "Como una falta de hambre",
        "Como una norma estricta de cortesía",
        "Como una señal de prisa",
      ],
      2,
      "irse justo después del postre puede percibirse como prisa",
    ),
    q(
      "¿Qué lado difícil tiene la sobremesa?",
      [
        "Obliga a cocinar para todos los invitados de la casa",
        "Se puede alargar más de lo que alguien quiere",
        "Termina siempre en una discusión entre familiares",
      ],
      1,
      "A veces se alarga más de lo que alguien quiere",
    ),
    q(
      "Si quieres integrarte sin hablar mucho, ¿qué basta con hacer?",
      ["Escuchar con atención", "Contar chistes", "Ofrecerte a recoger la mesa y los platos"],
      0,
      "Escuchar con atención ya es participar.",
    ),
    q(
      "¿Qué significa «irse por las ramas»?",
      [
        "Quedarse conversando en la mesa después de comer",
        "Durar más tiempo del que estaba previsto",
        "Pasar de un tema a otro sin orden claro",
      ],
      2,
      "Significa pasar de un tema a otro sin un orden claro.",
    ),
  ]),
  quiz("es", "c1", "por-que-cuestan-las-despedidas", [
    q(
      "¿Por qué pesa una despedida, según la idea central del episodio?",
      [
        "Por lo que se pierde, y nada más que eso",
        "Por obligarnos a poner un final a algo",
        "Por las palabras que se dicen de más",
      ],
      1,
      "no pesa solo por lo que se pierde, sino por lo que nos obliga a hacer, que es poner un final a algo que queríamos seguir viviendo",
    ),
    q(
      "¿Por qué muchas personas alargan las despedidas?",
      [
        "Porque cada frase de más retrasa el final",
        "Porque no tienen ganas de verse",
        "Porque no hay nada importante que decir ya",
      ],
      0,
      "cada frase de más es una manera de retrasar el final",
    ),
    q(
      "¿Qué recordamos sobre todo de una experiencia, según la regla del pico y el final?",
      [
        "La mitad del encuentro",
        "Los momentos más tranquilos y cotidianos",
        "El momento más intenso y cómo termina",
      ],
      2,
      "solemos recordar una experiencia sobre todo por su momento más intenso y por cómo termina",
    ),
    q(
      "¿Qué cautela hace la locutora sobre esa regla?",
      [
        "Que está demostrada en todos los casos posibles",
        "Que solo vale para los viajes largos",
        "Que es discutida y no funciona igual siempre",
      ],
      2,
      "es una idea discutida, y no funciona igual en todas las situaciones",
    ),
    q(
      "¿Qué significa «irse a la francesa»?",
      ["Alargar la despedida", "Irse sin despedirse", "Perder el contacto"],
      1,
      "Significa irse de un lugar sin despedirse.",
    ),
    q(
      "¿Qué hace que el final de una visita se sienta como una pausa?",
      [
        "Tener un plan para la próxima vez",
        "Irse sin avisar a nadie de la casa",
        "Evitar cualquier promesa de volver a verse",
      ],
      0,
      "Cuando hay un plan, aunque sea vago, el final de la visita se siente más como una pausa que como una puerta cerrada.",
    ),
    q(
      "¿Cómo entender un «nos vemos» dicho sin plan?",
      [
        "Como una promesa firme de volver a verse pronto",
        "Escuchando el tono y si se propone una fecha",
        "Como una despedida definitiva entre dos amigos",
      ],
      1,
      "Escuchar el tono y ver si se propone una fecha ayuda a entender qué se quiere decir.",
    ),
  ]),
  quiz("es", "c1", "por-que-el-humor-no-se-traduce", [
    q(
      "¿Dónde vive un chiste, según la locutora?",
      [
        "Solo en las palabras que se usan para contarlo",
        "En la voz y los gestos del humorista",
        "En lo que el grupo sabe y se permite decir",
      ],
      2,
      "Vive en lo que el grupo sabe, en lo que da por sentado, y en lo que se permite decir.",
    ),
    q(
      "¿Qué pasa con un juego de palabras al traducirlo?",
      [
        "Casi siempre se pierde la gracia",
        "Gana más fuerza",
        "Se entiende igual en cualquier idioma",
      ],
      0,
      "Esa gracia suele existir en un solo idioma, y al traducirla casi siempre se pierde.",
    ),
    q(
      "¿Qué le falta a quien llegó de fuera para entender muchos chistes?",
      ["Sentido del humor para tomarse las bromas", "Las referencias del grupo", "Ganas de reírse"],
      1,
      "Quien llegó de fuera no tiene esas referencias.",
    ),
    q(
      "¿Qué pueden ser la ironía y el sarcasmo en algunos entornos?",
      ["Una forma de cariño", "Una señal de enojo", "Una prueba de inteligencia"],
      0,
      "la ironía y el sarcasmo son una forma de cariño",
    ),
    q(
      "¿Por qué ayuda ver el humor y no solo leerlo?",
      [
        "Porque se evitan por completo los juegos de palabras",
        "Porque se traduce mejor",
        "Porque el gesto, la pausa y la voz ayudan",
      ],
      2,
      "El gesto, la pausa, la voz, ayudan mucho.",
    ),
    q(
      "¿Qué puedes decir si no entendiste un chiste?",
      ["Reírte igual", "Decir que no tiene gracia", "¿Me explicas el chiste?"],
      2,
      'Puedes preguntar con una sonrisa: "¿Me explicas el chiste?". Muchas veces, la gente lo hace con gusto',
    ),
    q(
      "¿Qué significa «tomarse algo a pecho»?",
      [
        "Bromear con alguien",
        "Dar demasiada importancia y sentirse herido",
        "Agradar a alguien con una forma de ser natural",
      ],
      1,
      "Significa dar demasiada importancia a algo, y sentirse herido.",
    ),
  ]),
];
