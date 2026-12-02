import type { JourneyTemplate } from "@/lib/journey-templates";

/**
 * "Job interview in English": hand-written, AI-reviewed (never native-reviewed): the two-reviewer panel passed all 6 items on 2026-12-02.
 * Owner decision, 2026-12-02: "English journeys: (b) Job interview in English: small talk, 'tell me about yourself',
 * strengths, salary, follow-up." British English on purpose (the English course is GB): flat, CV, notice period, "Kind
 * regards". English is the source language, so the FR/ES AI panel does not apply as it stands (see the PR body).
 *
 * Rules every string follows (spec 13.2): the learner practises asking and saying, never a rule or a fact about the
 * hiring process, pay or employment law; no real organisation, address, price or date; the counterpart is a role; the
 * tutor is an AI. No hard moment ever names a figure or says what a fair salary is. `status: "approved"` with the AI-panel
 * review recorded (an approval needs a recorded review, `validateTemplate`).
 */
export const jobInterviewEn: JourneyTemplate = {
  id: "job-interview-en",
  course: "en",
  variety: "en-GB",
  title: "Job interview in English",
  blurb:
    "Practise a job interview in English, from small talk at the door to saying thank you afterwards. The English is British.",
  dateLabel: "Interview date",
  voiceHint: { accent: "British" },
  status: "approved",
  review: {
    kind: "ai-panel",
    report: "docs/content-review/job-interview-en-ai-panel.md",
    date: "2026-12-02",
  },
  steps: [
    {
      key: "smalltalk",
      title: "Small talk when you arrive",
      kind: "rehearsal",
      offsetDays: -7,
      helpsUnits: ["a1p24u1", "a1p6u1"],
      eventKind: "interview",
      counterpart: "an interviewer",
      note: "Say hello, answer a little small talk about your journey and the weather, and ask them to repeat.",
      content: {
        setting:
          "The first two minutes of a job interview: the interviewer meets you at reception and walks you to the room.",
        role: "an interviewer",
        tone: "friendly, relaxed and welcoming. Speak British English. Keep the small talk light.",
        opener: "Hello, welcome. Come on in. Did you find us all right?",
        keyPhrases: [
          { text: "Hello, I'm here for the interview.", meaning: "Say why you are here." },
          { text: "Nice to meet you.", meaning: "Greet them politely." },
          {
            text: "Yes, I found it easily, thank you.",
            meaning: "Say the journey was no problem.",
          },
          {
            text: "It's a lovely office.",
            meaning: "Say something kind about the place.",
          },
          {
            text: "Sorry, could you say that again?",
            meaning: "Ask them to repeat.",
          },
          {
            text: "A glass of water would be lovely, thanks.",
            meaning: "Accept a drink politely.",
          },
        ],
        coreExchanges: [
          "Greeting at reception, and the learner says they are here for the interview",
          "The interviewer asks about the journey and the learner answers",
          "Small talk about the weather or the office, and the learner joins in",
          "The interviewer offers a drink and the learner answers politely",
          "They walk to the room and the learner says they are ready to start",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "A quick, friendly question",
            prompt:
              "Ask a small-talk question fast, in a light British style. Let the learner ask you to say it again, then repeat it slowly.",
          },
          {
            id: "h2",
            label: "A word you do not know",
            prompt:
              "Use one everyday British word, such as 'queue' or 'lift'. If the learner asks, explain it simply and kindly.",
          },
          {
            id: "h3",
            label: "How are you feeling?",
            prompt:
              "Ask how the learner is feeling about the day. Let them say they are a bit nervous, and answer kindly.",
          },
        ],
      },
    },
    {
      key: "aboutyou",
      title: "Tell me about yourself",
      kind: "rehearsal",
      offsetDays: -5,
      helpsUnits: ["b1p13u1", "a1p12u1"],
      eventKind: "interview",
      counterpart: "an interviewer",
      note: "Give a short, clear answer about who you are, your work and what you are looking for.",
      content: {
        setting:
          "The start of the interview, when the interviewer asks you to tell them about yourself.",
        role: "an interviewer",
        tone: "warm, attentive and professional. Speak British English. Ask a short follow-up question.",
        opener: "Thanks for coming in. To start, tell me a little about yourself.",
        keyPhrases: [
          { text: "Thank you for having me.", meaning: "Thank them for the invitation." },
          {
            text: "I've worked in customer service for three years.",
            meaning: "Say what work you have done and for how long.",
          },
          {
            text: "I moved here two years ago.",
            meaning: "Say when you came to live here.",
          },
          {
            text: "I really enjoy working with people.",
            meaning: "Say what you like about work.",
          },
          {
            text: "I'm looking for a role where I can learn more.",
            meaning: "Say what you are looking for.",
          },
          {
            text: "Would you like me to say more about that?",
            meaning: "Offer more detail.",
          },
        ],
        coreExchanges: [
          "The interviewer asks the learner to tell them about themselves",
          "The learner says where they are from and what work they have done",
          "The interviewer asks a short follow-up about the work",
          "The learner says what they enjoy and what they are looking for",
          "The learner offers to say more and the interviewer moves on",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "A follow-up you did not expect",
            prompt:
              "Ask one short follow-up the learner may not have planned for, such as why they left their last job. Let them say they need a moment, then wait kindly.",
          },
          {
            id: "h2",
            label: "A word you do not know",
            prompt:
              "Use one common work word, such as 'background' or 'team player'. If the learner asks, explain it simply.",
          },
          {
            id: "h3",
            label: "Asked to repeat",
            prompt:
              "Ask the opening question quickly. Let the learner ask you to repeat or to speak more slowly, then do it.",
          },
        ],
      },
    },
    {
      key: "strengths",
      title: "Strengths and weaknesses",
      kind: "rehearsal",
      offsetDays: -3,
      helpsUnits: ["b1p14u1", "b1p13u1"],
      eventKind: "interview",
      counterpart: "an interviewer",
      note: "Say what you do well with one example, and say honestly what you are still working on.",
      content: {
        setting:
          "The middle of a job interview, where the interviewer asks about your strengths and then your weaknesses.",
        role: "an interviewer",
        tone: "friendly, curious and a little direct. Speak British English. Be kind about the weakness question.",
        opener: "Good. What would you say your main strengths are?",
        keyPhrases: [
          {
            text: "I'd say I'm reliable and well organised.",
            meaning: "Name one or two strengths.",
          },
          {
            text: "For example, last year I helped train a new colleague.",
            meaning: "Give a short example to back it up.",
          },
          {
            text: "I'm good at explaining things clearly.",
            meaning: "Say something you do well.",
          },
          {
            text: "I'm still working on speaking up in big meetings.",
            meaning: "Say honestly something you are improving.",
          },
          {
            text: "I try to improve by practising every week.",
            meaning: "Say what you do about it.",
          },
          {
            text: "Could I give you an example?",
            meaning: "Ask if you may give an example.",
          },
        ],
        coreExchanges: [
          "The interviewer asks about the learner's main strengths",
          "The learner names a strength and gives a short example",
          "The interviewer asks what the learner finds difficult",
          "The learner says honestly something they are working on, and what they do about it",
          "The interviewer thanks them and moves to the next topic",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "The weakness question",
            prompt:
              "Ask what the learner's biggest weakness is. Accept any honest answer and do not judge it.",
          },
          {
            id: "h2",
            label: "Asked for an example",
            prompt:
              "After a strength, ask 'Can you give me an example?'. Let the learner ask for a moment or say it in simple words, and help.",
          },
          {
            id: "h3",
            label: "Speaking too fast",
            prompt:
              "Ask the next question quickly once. Let the learner ask you to slow down, then speak slowly.",
          },
        ],
      },
    },
    {
      key: "salary",
      title: "Salary and notice period",
      kind: "rehearsal",
      offsetDays: -1,
      helpsUnits: ["a1p11u1", "b2p11u1"],
      eventKind: "interview",
      counterpart: "a hiring manager",
      note: "Ask about the pay, say what you were hoping for, and say when you could start.",
      content: {
        setting:
          "The end of a job interview, where a hiring manager talks about pay and when you could start. No real figures are named.",
        role: "a hiring manager",
        tone: "polite, open and businesslike. Speak British English. Do not judge any pay figure.",
        opener: "We'd like to talk about the next step. Shall we discuss pay and your start date?",
        keyPhrases: [
          { text: "Could we talk about the salary?", meaning: "Ask to talk about pay." },
          {
            text: "What is the pay range for this role?",
            meaning: "Ask how much the job pays.",
          },
          {
            text: "I was hoping for a little more than that.",
            meaning: "Say politely that you hoped for more.",
          },
          {
            text: "Is there any flexibility on that?",
            meaning: "Ask if the offer can change.",
          },
          {
            text: "I'll need to give notice.",
            meaning: "Say you will give your employer notice.",
          },
          {
            text: "Could I have a day or two to think about it?",
            meaning: "Ask for time before you answer.",
          },
        ],
        coreExchanges: [
          "The hiring manager raises pay and the learner asks about the pay range",
          "The manager asks what the learner is hoping for and the learner answers politely",
          "The learner asks if there is any flexibility",
          "The manager asks when the learner could start and the learner says they must give notice",
          "The learner asks for a day or two to think and thanks the manager",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "What are you hoping for?",
            prompt:
              "Ask what pay the learner is hoping for. Accept any answer, do not name any figure and never say whether it is fair. Never give financial or legal advice.",
          },
          {
            id: "h2",
            label: "A lower offer than hoped",
            prompt:
              "Say the offer is a little lower than the learner hoped, without a figure. Let them answer politely and ask about flexibility.",
          },
          {
            id: "h3",
            label: "A start date question",
            prompt:
              "Ask how soon the learner could start. Let them say how much notice they would need, or that they are not sure yet, and help.",
          },
        ],
      },
    },
    {
      key: "followup",
      title: "Follow-up: thanks and next steps",
      kind: "rehearsal",
      offsetDays: 1,
      helpsUnits: ["b1p22u1", "a2p22u1"],
      eventKind: "other",
      counterpart: "an interviewer",
      note: "Ask about the next steps and say thank you, then follow up a few days later by phone.",
      content: {
        setting:
          "The last minute of the interview, and then a short follow-up call a few days later.",
        role: "an interviewer",
        tone: "kind, brisk and professional. Speak British English. Use a polite, short style on the phone.",
        opener: "That's all from me. Do you have any questions for us?",
        keyPhrases: [
          {
            text: "Yes, what are the next steps?",
            meaning: "Ask what happens next.",
          },
          {
            text: "When can I expect to hear from you?",
            meaning: "Ask when they will tell you.",
          },
          {
            text: "Thank you for your time today.",
            meaning: "Thank them at the end.",
          },
          {
            text: "I really enjoyed our conversation.",
            meaning: "Say you enjoyed the interview.",
          },
          {
            text: "I'm calling to follow up on my interview.",
            meaning: "Say why you are calling a few days later.",
          },
          {
            text: "I'm still very interested in the role.",
            meaning: "Say you still want the job.",
          },
        ],
        coreExchanges: [
          "The interviewer asks if the learner has any questions and the learner asks about the next steps",
          "The learner asks when they can expect to hear and thanks the interviewer",
          "A few days later, the learner phones to follow up on the interview",
          "The interviewer says the decision is not made yet and the learner says they are still interested",
          "The learner thanks them for the update and says goodbye",
        ],
        hardMoments: [
          {
            id: "h1",
            label: "No news yet",
            prompt:
              "On the call, say there is no decision yet. Let the learner answer politely and say they are still interested.",
          },
          {
            id: "h2",
            label: "A question about you",
            prompt:
              "Ask one more question about the learner, such as why they want the role. Let them say they need a moment, and wait kindly.",
          },
          {
            id: "h3",
            label: "A bad phone line",
            prompt:
              "Speak a little quietly and fast once, as if the line is poor. Let the learner ask you to repeat, then say it again clearly.",
          },
        ],
      },
    },
  ],
};
