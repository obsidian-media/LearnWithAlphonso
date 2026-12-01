import type { JourneyTemplate } from "@/lib/journey-templates";

/**
 * "New job in Spain": hand-written, AI-reviewed (never native-reviewed). Spain Spanish on purpose (piso, cita previa, coger,
 * vosotros with the team), so some words differ from the Latin American Spanish of the course lessons.
 *
 * Rules every string follows (spec 13.2): the learner practises asking and saying, never a rule or a fact about a
 * system; no real organisation, address, price or date; the counterpart is a role; the tutor is an AI. Address forms
 * are fixed inside each step: tú with the flatmate, manager and team (vosotros for the team as a group), usted with
 * the bank adviser and the desk clerk. `status: "approved"` with the AI-panel review recorded (see `review`).
 */
export const spainJob: JourneyTemplate = {
  id: "spain-job",
  course: "es",
  variety: "es-ES",
  title: "New job in Spain",
  blurb:
    "Practise the conversations around starting a new job in Spain, in Spain Spanish. Some words differ from your course lessons. That is on purpose.",
  dateLabel: "Start date",
  voiceHint: { accent: "Spain" },
  status: "approved",
  review: {
    kind: "ai-panel",
    report: "docs/content-review/journeys-notification-ai-panel.md",
    date: "2026-11-30",
  },
  steps: [
    {
      key: "room",
      title: "Rent a room or flat",
      kind: "rehearsal",
      offsetDays: -30,
      helpsUnits: ["esb1p21u1", "esa1p7u1", "esa1p9u1"],
      eventKind: "housing",
      counterpart: "a flatmate",
      note: "Visit a room in a shared flat and ask whether bills are included, the rent and who lives there.",
      content: {
        setting: "A visit to a room in a shared flat, with a flatmate showing you around.",
        role: "a flatmate showing a room",
        tone: "friendly, relaxed and curious. Speak Spain Spanish. Use tú.",
        opener: "¡Hola! Pasa, te enseño el piso.",
        keyPhrases: [
          { text: "Hola, vengo a ver la habitación.", meaning: "You are here to see the room." },
          { text: "¿Están incluidos los gastos?", meaning: "Ask if the bills are included." },
          { text: "¿Cuánto es el alquiler al mes?", meaning: "Ask the rent each month." },
          {
            text: "¿Cuántas personas viven en el piso?",
            meaning: "Ask how many people live in the flat.",
          },
          { text: "¿Puedo ver la cocina?", meaning: "Ask to see the kitchen." },
          { text: "¿Cuándo me puedo mudar?", meaning: "Ask when you can move in." },
          { text: "¿Puedes repetirlo, por favor?", meaning: "Ask them to say it again." },
          {
            text: "Gracias, te aviso pronto.",
            meaning: "Thank them and say you will tell them soon.",
          },
        ],
        coreExchanges: [
          "Greeting at the door, and the learner says they are here to see the room",
          "The flatmate shows the room and the learner asks if the bills are included",
          "The learner asks the rent and who lives in the flat",
          "The learner asks to see the kitchen and when they can move in",
          "The learner says thank you and that they will answer soon",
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
              "Ask the learner a question they may not be able to answer yet, such as how long they plan to stay. Let them say they are not sure yet.",
          },
        ],
      },
    },
    {
      key: "firstday",
      title: "First day at work",
      kind: "rehearsal",
      offsetDays: 0,
      helpsUnits: ["esb1p13u1", "esa1p14u1"],
      eventKind: "first_day",
      counterpart: "your new manager",
      note: "Say hello, ask where to sit, ask about the break and greet the team.",
      content: {
        setting: "The first morning at a new workplace, with your new manager welcoming you.",
        role: "a new manager",
        tone: "warm, relaxed and professional. Speak Spain Spanish. Use tú with the learner.",
        opener: "¡Hola! Qué bien que ya estés aquí. Ven, te enseño tu sitio.",
        keyPhrases: [
          { text: "Hola, es mi primer día.", meaning: "Say it is your first day." },
          {
            text: "Encantado/a. ¿Cómo te llamas?",
            meaning: "Say nice to meet you and ask their name.",
          },
          { text: "¿Dónde me siento?", meaning: "Ask where to sit." },
          { text: "¿A qué hora es el descanso?", meaning: "Ask the break time." },
          { text: "¿Dónde está el baño?", meaning: "Ask where the toilet is." },
          {
            text: "Hola a todos, ¿cómo os llamáis?",
            meaning: "Greet the team and ask their names (vosotros: you all).",
          },
          { text: "¿Puedes repetir, por favor?", meaning: "Ask them to say it again." },
          { text: "Gracias por todo.", meaning: "Thank them for everything." },
        ],
        coreExchanges: [
          "Greeting, and the learner says it is their first day",
          "The manager shows the desk and the learner asks where to sit",
          "The learner asks about the break and where the toilet is",
          "The manager brings the team and the learner greets them all",
          "The learner thanks the manager",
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
      key: "bank",
      title: "Open a bank account",
      kind: "rehearsal",
      offsetDays: 1,
      helpsUnits: ["esa2p23u1", "esa2p7u1"],
      eventKind: "appointment",
      counterpart: "a bank adviser",
      note: "Say you would like an account, ask about monthly fees, and ask them to repeat.",
      content: {
        setting: "A bank desk, where you ask to open a simple account.",
        role: "a bank adviser",
        tone: "polite, calm and patient. Speak Spain Spanish. Use usted.",
        opener: "Buenos días. ¿En qué puedo ayudarle?",
        keyPhrases: [
          {
            text: "Buenos días, quería abrir una cuenta.",
            meaning: "You would like to open an account.",
          },
          { text: "¿Hay comisiones de mantenimiento?", meaning: "Ask if there are account fees." },
          {
            text: "¿Cómo funciona la tarjeta?",
            meaning: "Ask for a simple explanation of the card.",
          },
          { text: "¿Dónde firmo?", meaning: "Ask where to sign." },
          { text: "¿Cuánto tarda?", meaning: "Ask how long it takes." },
          { text: "¿Me puede dar una copia?", meaning: "Ask for a paper copy." },
          { text: "¿Puede hablar más despacio, por favor?", meaning: "Ask them to slow down." },
          { text: "Muchas gracias, hasta luego.", meaning: "Thank them and say goodbye." },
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
      key: "office",
      title: "Practise a visit to a public office",
      kind: "rehearsal",
      offsetDays: 2,
      helpsUnits: ["esa2p3u1", "esa1p17u1"],
      eventKind: "appointment",
      counterpart: "a desk clerk",
      note: "Practise a visit to a public office: say you have a cita previa, take a number, ask for help with a form, ask them to speak slowly.",
      content: {
        setting:
          "A general public office with a desk and a number system. No real office is named.",
        role: "a desk clerk",
        tone: "efficient, polite and a little rushed. Speak Spain Spanish. Use usted.",
        opener: "Buenos días. ¿Tiene cita previa?",
        keyPhrases: [
          {
            text: "Buenos días, tengo cita previa.",
            meaning: "Say you have an appointment booked.",
          },
          { text: "Tengo cita a las diez.", meaning: "Say your appointment is at ten." },
          { text: "¿Cojo un número?", meaning: "Ask if you take a number." },
          { text: "¿Puede ayudarme con este formulario?", meaning: "Ask for help with the form." },
          { text: "¿Dónde me siento?", meaning: "Ask where to sit." },
          { text: "¿Puede hablar más despacio, por favor?", meaning: "Ask them to slow down." },
          { text: "Perdone, no lo he entendido.", meaning: "Say you did not understand." },
          {
            text: "Muchas gracias, que tenga un buen día.",
            meaning: "Thank them and wish them a good day.",
          },
        ],
        coreExchanges: [
          "Greeting, and the learner says they have a cita previa",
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
      key: "lunch",
      title: "Lunch with the team",
      kind: "lesson",
      offsetDays: 3,
      helpsUnits: ["esa2p1u1", "esa1p24u1"],
      lessonIds: ["esa1p24l1", "esa2p1l1", "esa2p10l1"],
    },
    {
      key: "oneone",
      title: "Your first one-to-one",
      kind: "rehearsal",
      offsetDays: 14,
      helpsUnits: ["esb1p13u1", "esa1p17u1"],
      eventKind: "meeting",
      counterpart: "your manager",
      note: "Ask what is expected this month, ask a question and ask for feedback.",
      content: {
        setting: "A short one-to-one meeting with your manager after the first two weeks.",
        role: "a manager",
        tone: "friendly, direct and encouraging. Speak Spain Spanish. Use tú.",
        opener: "Hola, pasa. ¿Qué tal van estas dos semanas?",
        keyPhrases: [
          {
            text: "Bien, gracias. Estoy aprendiendo mucho.",
            meaning: "Say it is going well and you are learning a lot.",
          },
          {
            text: "¿Qué esperas de mí este mes?",
            meaning: "Ask what is expected of you this month.",
          },
          {
            text: "Tengo una pregunta sobre mi trabajo.",
            meaning: "Say you have a question about your work.",
          },
          { text: "¿Cómo lo estoy haciendo?", meaning: "Ask how you are doing." },
          { text: "¿Me puedes dar tu opinión?", meaning: "Ask for their opinion." },
          { text: "¿Puedes explicármelo otra vez?", meaning: "Ask them to explain again." },
          { text: "¿Cuándo volvemos a hablar?", meaning: "Ask when you talk again." },
          { text: "Gracias por tu tiempo.", meaning: "Thank them for their time." },
        ],
        coreExchanges: [
          "Greeting, and the manager asks how the first weeks are going",
          "The learner answers and asks what is expected this month",
          "The learner asks one question about their work",
          "The learner asks how they are doing and for an opinion",
          "The learner asks when they talk again and says thank you",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "A fast answer",
            prompt:
              "Answer quickly once. Let the learner ask you to explain again, then say it simply.",
          },
          {
            id: "h2",
            label: "A work word you do not know",
            prompt:
              "Use one everyday work word. If the learner asks, explain it simply and kindly.",
          },
          {
            id: "h3",
            label: "A question you cannot answer",
            prompt:
              "Ask what the learner would like to learn next. Let them say they are not sure yet, and help them find simple words.",
          },
        ],
      },
    },
  ],
};
