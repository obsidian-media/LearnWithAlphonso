import type { JourneyTemplate } from "@/lib/journey-templates";

/**
 * "Moving to Québec": hand-written, AI-reviewed (never native-reviewed). Québec French on purpose (c'est chauffé, dîner for the
 * midday meal, bonne journée), so some words differ from the European French of the course lessons.
 *
 * Rules every string follows (spec 13.2): the learner practises asking and saying, never a rule or a fact about a
 * system; no real organisation, address, price or date; the counterpart is a role; vous with the landlord, bank adviser, clerk and clinic, tu with the manager and
 * colleagues (Québec workplaces tutoient), fixed inside each step; the tutor is an AI. `status: "approved"` with the AI-panel review recorded (see `review`).
 */
export const quebecMove: JourneyTemplate = {
  id: "quebec-move",
  course: "fr",
  variety: "fr-CA",
  title: "Moving to Québec",
  blurb:
    "Practise the conversations of your first weeks in Québec, in Québec French. Some words differ from your course lessons. That is on purpose.",
  dateLabel: "Move date",
  status: "approved",
  review: {
    kind: "ai-panel",
    report: "docs/content-review/journeys-notification-ai-panel.md",
    date: "2026-11-30",
  },
  steps: [
    {
      key: "place",
      title: "Find a place to live",
      kind: "rehearsal",
      offsetDays: -30,
      helpsUnits: ["frb1p16u1", "fra1p2u1"],
      eventKind: "housing",
      counterpart: "a landlord or leasing agent",
      note: "Visit a flat and ask simple questions: heating, move-in time, pets, the monthly price, how big.",
      content: {
        setting:
          "A visit to a flat for rent, with the landlord or leasing agent showing you around.",
        role: "a landlord or leasing agent",
        tone: "friendly, a little busy and patient. Speak Québec French. Use vous.",
        opener: "Bonjour! Entrez, je vous fais visiter le logement.",
        keyPhrases: [
          { text: "Bonjour, je viens pour la visite.", meaning: "You are here to see the flat." },
          {
            text: "Est-ce que c'est chauffé?",
            meaning: "Ask if heating is included (Québec usage).",
          },
          { text: "Quand est-ce que je peux emménager?", meaning: "Ask when you can move in." },
          { text: "C'est combien par mois?", meaning: "Ask the price each month." },
          { text: "Est-ce que les animaux sont acceptés?", meaning: "Ask if pets are allowed." },
          {
            text: "C'est un 4 et demi?",
            meaning: "Ask about the size, the Québec way of naming rooms.",
          },
          { text: "Pouvez-vous répéter, s'il vous plaît?", meaning: "Ask them to say it again." },
          {
            text: "Merci, je vais y penser.",
            meaning: "Thank them and say you will think about it.",
          },
        ],
        coreExchanges: [
          "Greeting at the door, and the learner says they are here for the visit",
          "The landlord shows a room and the learner asks if heating is included",
          "The learner asks the monthly price and how big the flat is",
          "The learner asks about pets and when they can move in",
          "The learner says thank you and that they will think about it",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "A word you do not know",
            prompt:
              "Use one slightly harder word about the flat. If the learner asks, explain it simply. Never give legal advice.",
          },
          {
            id: "h2",
            label: "Asked to repeat",
            prompt:
              "Say one answer quickly. Let the learner ask you to repeat, then say it again, slowly.",
          },
          {
            id: "h3",
            label: "A question you cannot answer yet",
            prompt:
              "Ask the learner a question they may not be able to answer yet, such as the exact day they arrive. Let them say they are not sure yet.",
          },
        ],
      },
    },
    {
      key: "bank",
      title: "Open a bank account",
      kind: "rehearsal",
      offsetDays: 2,
      helpsUnits: ["fra2p11u1", "fra1p14u1", "fra1p2u1"],
      eventKind: "appointment",
      counterpart: "a bank adviser",
      note: "Say what you would like, ask about monthly fees, and ask them to repeat.",
      content: {
        setting: "A bank desk, where you ask to open a simple account.",
        role: "a bank adviser",
        tone: "polite, calm and patient. Speak Québec French. Use vous.",
        opener: "Bonjour! Comment puis-je vous aider?",
        keyPhrases: [
          {
            text: "Bonjour, je voudrais ouvrir un compte.",
            meaning: "You would like a new account.",
          },
          {
            text: "Est-ce qu'il y a des frais mensuels?",
            meaning: "Ask if the account costs money each month.",
          },
          {
            text: "Comment fonctionne la carte?",
            meaning: "Ask for a simple explanation of the card.",
          },
          { text: "Où est-ce que je signe?", meaning: "Ask where to sign." },
          { text: "Combien de temps ça prend?", meaning: "Ask how long it takes." },
          { text: "Est-ce que je peux avoir une copie?", meaning: "Ask for a paper copy." },
          {
            text: "Pouvez-vous parler plus lentement, s'il vous plaît?",
            meaning: "Ask them to slow down.",
          },
          { text: "Merci, bonne journée!", meaning: "Thank them and say goodbye (Québec usage)." },
        ],
        coreExchanges: [
          "Greeting, and the learner says they would like to open an account",
          "The adviser asks a few simple details and the learner answers",
          "The learner asks about monthly fees and the card",
          "The adviser shows where to sign",
          "The learner asks for a copy, says thank you and goodbye",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "Spelling your details",
            prompt:
              "Ask the learner to spell their name, one letter at a time. Never ask for a real number or document.",
          },
          {
            id: "h2",
            label: "A fee question",
            prompt:
              "Mention that one service has a small fee and let the learner ask about it. Never give financial or legal advice.",
          },
          {
            id: "h3",
            label: "Asked to repeat",
            prompt:
              "Say one sentence too fast. Let the learner ask you to repeat or to speak more slowly, then do it.",
          },
        ],
      },
    },
    {
      key: "counter",
      title: "Visit a service counter",
      kind: "rehearsal",
      offsetDays: 4,
      helpsUnits: ["fra2p3u1", "fra2p16u1"],
      eventKind: "appointment",
      counterpart: "a counter clerk",
      note: "Take a number, say why you came, ask for help with a form, ask them to speak slowly.",
      content: {
        setting:
          "A general service counter in a public office, with a number system. No real office is named.",
        role: "a counter clerk",
        tone: "efficient, polite and a little rushed. Speak Québec French. Use vous.",
        opener: "Bonjour! Votre numéro, s'il vous plaît?",
        keyPhrases: [
          { text: "Bonjour, je prends un numéro?", meaning: "Ask if you take a number." },
          {
            text: "J'ai un rendez-vous à dix heures.",
            meaning: "Say you have an appointment at ten.",
          },
          {
            text: "Je voudrais remplir ce formulaire.",
            meaning: "Say you would like to fill in this form.",
          },
          {
            text: "Pouvez-vous m'aider avec ce formulaire?",
            meaning: "Ask for help with the form.",
          },
          { text: "Où est-ce que je m'assois?", meaning: "Ask where to sit." },
          {
            text: "Pouvez-vous parler plus lentement, s'il vous plaît?",
            meaning: "Ask them to slow down.",
          },
          { text: "Excusez-moi, je n'ai pas compris.", meaning: "Say you did not understand." },
          { text: "Merci beaucoup, bonne journée!", meaning: "Thank them and say goodbye." },
        ],
        coreExchanges: [
          "Greeting, and the learner asks about taking a number",
          "The clerk asks what the learner needs and the learner says it simply",
          "The clerk gives a form and the learner asks for help",
          "The clerk repeats something and the learner asks them to slow down",
          "The learner says thank you and goodbye",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "A form word you do not know",
            prompt:
              "Point to one word on the form and use it once. If the learner asks, explain it simply. Never explain rules or requirements.",
          },
          {
            id: "h2",
            label: "Speaking too fast",
            prompt: "Speak quickly once. Let the learner ask you to slow down, then speak slowly.",
          },
          {
            id: "h3",
            label: "A question you cannot answer",
            prompt:
              "Ask one thing the learner may not know. Let them say they do not know, and let the conversation go on kindly.",
          },
        ],
      },
    },
    {
      key: "clinic",
      title: "Book a clinic appointment",
      kind: "rehearsal",
      offsetDays: 12,
      helpsUnits: ["fra2p8u1", "fra1p13u1"],
      eventKind: "appointment",
      counterpart: "a clinic receptionist",
      note: "Book a visit, say how you feel in simple words, and ask about the time.",
      content: {
        setting: "The phone or the front desk of a family clinic, where you book a visit.",
        role: "a clinic receptionist",
        tone: "kind, quick and clear. Speak Québec French. Use vous.",
        opener: "Clinique, bonjour! Comment puis-je vous aider?",
        keyPhrases: [
          {
            text: "Bonjour, je voudrais prendre un rendez-vous.",
            meaning: "You would like to book a visit.",
          },
          { text: "Je ne me sens pas bien.", meaning: "You do not feel well." },
          {
            text: "J'ai mal à la gorge depuis deux jours.",
            meaning: "You have had a sore throat for two days.",
          },
          { text: "Est-ce que je peux venir demain?", meaning: "Ask if you can come tomorrow." },
          {
            text: "Est-ce que je peux arriver plus tôt?",
            meaning: "Ask if you can arrive earlier.",
          },
          {
            text: "Pouvez-vous répéter l'heure, s'il vous plaît?",
            meaning: "Ask them to repeat the time.",
          },
          { text: "Pouvez-vous l'écrire?", meaning: "Ask them to write it down." },
          { text: "Merci, à bientôt!", meaning: "Thank them and say see you soon." },
        ],
        coreExchanges: [
          "Greeting, and the learner says they would like an appointment",
          "The receptionist asks what it is about and the learner says how they feel, in simple words",
          "The receptionist offers a day and a time",
          "The learner asks to repeat the time and asks about arriving early",
          "The learner says thank you and goodbye",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "A time you did not catch",
            prompt:
              "Say the time quickly. Let the learner ask you to repeat, then say it again and write it in words.",
          },
          {
            id: "h2",
            label: "Finding a simple word",
            prompt:
              "Ask the learner to say a little more about how they feel. Accept very simple words. Never name an illness or give medical advice.",
          },
          {
            id: "h3",
            label: "The day does not work",
            prompt:
              "Offer a day that does not suit the learner. Let them ask for another day. Never give medical or insurance advice.",
          },
        ],
      },
    },
    {
      key: "firstday",
      title: "First day at work",
      kind: "rehearsal",
      offsetDays: 18,
      helpsUnits: ["fra2p19u1", "fra1p10u1"],
      eventKind: "first_day",
      counterpart: "your new manager",
      note: "Say hello, ask where to sit, ask about the lunch break and who to work with.",
      content: {
        setting: "The first morning at a new workplace, with your new manager welcoming you.",
        role: "a new manager",
        tone: "warm, relaxed and professional. Speak Québec French. Use tu (Québec workplaces tutoient).",
        opener: "Salut et bienvenue dans l'équipe! Viens, je te montre ta place.",
        keyPhrases: [
          { text: "Salut, c'est ma première journée ici.", meaning: "Say it is your first day." },
          { text: "Où est-ce que je peux m'asseoir?", meaning: "Ask where you can sit." },
          {
            text: "À quelle heure est la pause du dîner?",
            meaning: "Ask when the lunch break is.",
          },
          {
            text: "Avec qui est-ce que je travaille aujourd'hui?",
            meaning: "Ask who you work with today.",
          },
          {
            text: "Où sont les toilettes, s'il te plaît?",
            meaning: "Ask where the toilets are.",
          },
          { text: "Peux-tu me montrer, s'il te plaît?", meaning: "Ask them to show you." },
          { text: "Peux-tu répéter, s'il te plaît?", meaning: "Ask them to say it again." },
          { text: "Merci pour l'accueil!", meaning: "Thank them for the welcome." },
        ],
        coreExchanges: [
          "Greeting, and the learner says it is their first day",
          "The manager shows the desk and the learner asks where to sit",
          "The learner asks about the lunch break and who to work with",
          "The manager introduces a colleague and the learner says hello",
          "The learner thanks the manager for the welcome",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "Work words you do not know",
            prompt:
              "Use one or two everyday work words. If the learner asks, explain them simply and kindly.",
          },
          {
            id: "h2",
            label: "A fast welcome",
            prompt:
              "Say the welcome quickly once. Let the learner ask you to repeat, then say it again, slowly.",
          },
          {
            id: "h3",
            label: "A question you cannot answer",
            prompt:
              "Ask the learner a question they may not be able to answer, like where they worked before. Let them say they are not sure how to say it, and help.",
          },
        ],
      },
    },
    {
      key: "chat",
      title: "Small talk with colleagues",
      kind: "lesson",
      offsetDays: 21,
      helpsUnits: ["fra2p19u1", "fra1p1u1"],
      lessonIds: ["fra1p1l2", "fra1p1l3", "fra2p10l1"],
    },
  ],
};
