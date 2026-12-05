-- The New Lead: eight new branching stories (EN, B2 to C1), sort_order 201-208. Additive data seed, no schema change.
-- The owner approved the text on 2026-12-05; it is seeded exactly as written. Cast: Amara, Jonas, Ines, Theo, Farah,
-- Mr. Halvorsen, Yusuf, Greta, Ms. Rennick, Dr. Brandt, Ms. Varga (all invented; Northlight and Castellan are invented companies).
-- Scene art keys are en/<slug>/<stem>.jpg in the public story-art bucket (uploaded separately; a missing key shows a placeholder).
-- Seeded HIDDEN (published = false) with needs_review = false (text reviewed). To publish, once narration is recorded:
--   UPDATE public.stories SET published = true, published_at = now() WHERE course = 'en' AND slug IN (...the 8 slugs below...);
-- Joined to public.levels so a database without level rows (a fresh local or CI one) seeds nothing. Idempotent:
-- ON CONFLICT (course, slug) DO NOTHING.
--
-- Rollback:
--   DELETE FROM public.stories WHERE course = 'en' AND slug IN ('nl-day-one', 'nl-hard-conversation', 'nl-angry-client', 'nl-pushing-back', 'nl-two-sides', 'nl-reading-the-room', 'nl-off-the-record', 'nl-the-offer');

-- 201: Day One (B2)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-day-one', 'Day One', '[]'::jsonb, true, $nodes$
{
  "start": "lift_up",
  "map": {
    "lift_up": {
      "art": "en/nl-day-one/n1-harbour-morning.jpg",
      "segments": [
        "At ten to eight on Monday morning, Amara stood in the lift with her dark-green notebook pressed against her chest, watching the floor numbers climb faster than her heartbeat.",
        "Three weeks earlier she had been one of five people on this team. Then Greta, who had led it for six years, had cleared her desk in a single afternoon and left for a competitor, and Farah, the regional director, had offered Amara the job in a corridor, almost in passing. “You know the work, and they trust you,” Farah had said. Amara had said yes before she had finished being surprised.",
        "The doors slid open on the smell of coffee and warm carpet. Beyond the glass, the harbour was waking up: cranes swinging slowly against a pale sky, and a container ship easing towards its berth as if it were trying not to wake anyone."
      ],
      "next": "corner_desk"
    },
    "corner_desk": {
      "art": "en/nl-day-one/n2-corner-desk.jpg",
      "segments": [
        "Her new desk stood in the glass-walled corner that had been Greta's for six years. Amara had carried her things in on Friday evening, when the floor was empty, and the chair still seemed to remember someone else's shoulders.",
        "Across the room, her old desk sat by the window with its plant and its pushed-in chair, waiting for a colleague nobody had hired. It was a strange little gap in the office, and she tried not to look at it.",
        "One by one the team drifted in. Theo arrived first, a box of pastries balanced on one arm, his cowlick already standing up in protest. Inès came next, laptop under her arm, and gave the glass corner one long, unreadable look. Jonas arrived last, at two minutes to nine, coffee in hand. “Morning, boss,” he said, in a voice so light that it had to be on purpose."
      ],
      "next": "first_meeting"
    },
    "first_meeting": {
      "art": "en/nl-day-one/n3-first-meeting.jpg",
      "segments": [
        "At nine they sat round the long table, four chairs in a room built for ten. Amara opened her notebook, took a breath and thanked everyone for coming, which sounded to her own ears like a speech from someone else's life.",
        "Jonas leaned back with his arms crossed and a dry half-smile on his face. “Quick question before we start, boss,” he said. “Are we still allowed to disagree with you, or is that a new policy?”",
        "Theo stopped chewing. Inès's eyebrow rose slowly, like a drawbridge. Everyone was looking at Amara, and nobody was pretending otherwise."
      ],
      "choice": {
        "prompt": "How does Amara answer?",
        "options": [
          {
            "label": "“That's not funny, Jonas. This is my meeting now, so let's keep the jokes for lunch, and please don't test me in front of the whole team.”",
            "goto": "b_the_chill",
            "clue": false
          },
          {
            "label": "“Fair question, and honestly, this is strange for both of us. I'd rather you disagreed with me in this room than after it. I'll need that from all of you.”",
            "goto": "a_room_breathes",
            "clue": true
          },
          {
            "label": "“Oh, no, please do disagree! Sorry, I know it's all a bit awkward. I'm sure I'll get a lot of this wrong in the first weeks, so just tell me whenever you like.”",
            "goto": "b_the_chill",
            "clue": false
          }
        ]
      }
    },
    "a_room_breathes": {
      "art": "en/nl-day-one/n4-room-breathes.jpg",
      "segments": [
        "Jonas blinked. For a moment the half-smile slipped, and something more honest showed underneath. “Fair enough,” he said, and uncrossed his arms, though only by about an inch.",
        "“Good,” said Inès. “Then I disagree with the agenda. There isn't one.” Theo laughed, too loudly, turned it into a cough, and just like that the room could breathe again.",
        "Amara looked at the three faces turned towards her and realised that they were all waiting for the same thing: not a speech, but a sign of what the next few weeks would be like. Whatever she said now would be remembered."
      ],
      "choice": {
        "prompt": "What does she say about the weeks ahead?",
        "options": [
          {
            "label": "“This week I'll meet each of you one to one. I'd like to hear what you'd keep and what you'd change, and nothing big will be decided until I've listened.”",
            "goto": "a_after_hours",
            "clue": true
          },
          {
            "label": "“Honestly, I'm sure we'll find our rhythm as we go. Let's see how the week goes and not worry too much about it, because these things usually sort themselves out.”",
            "goto": "a_after_hours",
            "clue": false
          },
          {
            "label": "“I'm the lead now, so I'll decide what changes and tell you all by Friday. I'd just ask you to trust me on it, because I know how this team works.”",
            "goto": "a_after_hours",
            "clue": false
          }
        ]
      }
    },
    "a_after_hours": {
      "art": "en/nl-day-one/n5-after-hours.jpg",
      "segments": [
        "The day went by in small, ordinary pieces: a client call, a spreadsheet argument with Inès, a quiet question from Theo about a customs form. By six, the cranes outside had turned into slow black shapes against an orange sky, and the open-plan floor had emptied.",
        "Amara was still at her desk when somebody knocked on the glass. Jonas stood in the doorway with his jacket over one shoulder. “You look good in the box,” he said, not quite smiling. “It suits you.”",
        "It was meant lightly, and it did not land lightly. Behind the joke she could see a man who had worked here for five years and had watched somebody else walk into that corner. He made no move to leave, so she knew he was waiting to see what she would do."
      ],
      "choice": {
        "prompt": "What does she say to Jonas?",
        "options": [
          {
            "label": "“Let's put it behind us, Jonas. It's done, and we've got a lot of work to get through this week, so let's focus on the Halvorsen schedule.”",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "“I'm so sorry you didn't get it. You'd have been a better lead than me, honestly. I feel terrible about it, and I'd understand if you're angry.”",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "“I know you wanted this job, and I'd have felt the same. I won't pretend that isn't there. What would help you most from me?”",
            "goto": "end_good",
            "clue": true
          }
        ]
      }
    },
    "b_the_chill": {
      "art": "en/nl-day-one/n6-the-chill.jpg",
      "segments": [
        "Whatever the words had been, they had landed badly. Jonas's smile went flat, as though he had been proved right about something. Theo became deeply interested in his tablet, and Inès glanced at the ceiling, as if she expected it to start raining indoors.",
        "Amara felt the heat climb up her neck. The meeting was two minutes old and already it had a bad atmosphere, and she was the one who had made it. She had about three seconds to choose between ploughing on and putting it right."
      ],
      "choice": {
        "prompt": "What does she do?",
        "options": [
          {
            "label": "“Right. Moving on. The first item is the Halvorsen schedule, so let's go through the dates together and see where we stand before lunch.”",
            "goto": "b_polite_afternoon",
            "clue": false
          },
          {
            "label": "“Let me start that again, because it came out wrong. What I meant is: I want you to challenge me, and I'd rather hear it in this room.”",
            "goto": "b_polite_afternoon",
            "clue": true
          },
          {
            "label": "“Sorry, sorry, ignore me. I think I'm handling this terribly. Maybe we should all take five minutes and start again after a coffee?”",
            "goto": "b_polite_afternoon",
            "clue": false
          }
        ]
      }
    },
    "b_polite_afternoon": {
      "art": "en/nl-day-one/n7-packing-up.jpg",
      "segments": [
        "The meeting ended on time, which was the kindest thing that could be said about it. The rest of the day was careful and polite, like people carrying full cups across a crowded room.",
        "By half past five the office was thinning out. Through the glass, Amara watched Jonas pack his laptop bag, pull his headphones round his neck and glance, just once, towards the corner. The moment would not stay open for long."
      ],
      "choice": {
        "prompt": "What does Amara do?",
        "options": [
          {
            "label": "She steps out and says, “Jonas, have you got ten minutes? I'd like to start today again. I know you wanted this job, and I'd rather hear it from you than guess.”",
            "goto": "end_ok",
            "clue": true
          },
          {
            "label": "She calls out a bright “Night, Jonas!” and tells herself that tomorrow, with a properly prepared speech and a calmer head, will be a far better time for this.",
            "goto": "end_lesser",
            "clue": false
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-day-one/n8-the-glass-corner.jpg",
      "segments": [
        "Jonas was quiet for a moment. “Honestly? Nobody's asked me that,” he said. He looked out at the harbour, then back at her. “Ask me before you change anything on the Halvorsen account. I know its history, and I'd rather be part of the plan than a surprise to it.”",
        "“Done,” said Amara, and meant it. He nodded once, tapped the glass frame like a man knocking on a door he might yet walk through, and went home.",
        "She had just closed her notebook when Farah appeared in the doorway, in her plum suit, reading glasses pushed up into her silver-streaked hair. “A minute, Amara?” She shut the door behind her and waited until the lift had pinged and gone. “Keep this quiet,” she said. “We may be sold.”",
        "Down in the harbour a ship sounded its horn, long and low, and Amara found that she was holding the green notebook very tightly indeed."
      ],
      "ending": {
        "id": "strange-for-both-of-us",
        "title": "Strange for Both of Us",
        "quality": "good",
        "wrap": "Naming the awkwardness (“this is strange for both of us”) took the heat out of the room, and “What would help you most from me?” turned a rival back into a colleague."
      }
    },
    "end_ok": {
      "art": "en/nl-day-one/n9-a-truce.jpg",
      "segments": [
        "The first day ended in a truce rather than a friendship. Jonas listened, nodded, said, “We'll see, boss,” and went off down the corridor with his hands in his pockets, whistling something tuneless.",
        "It was not a bad start. The team was still in one piece, Theo had eaten two pastries and looked relieved, and Inès, on her way out, had said, “Better than I expected,” which from Inès was practically applause. But Amara knew that something had been left half-said, and that it would still be there on Tuesday.",
        "She was still thinking about it when Farah appeared in the doorway, in her plum suit, reading glasses pushed up into her silver-streaked hair. She closed the door and waited for the lift to ping and go. “Keep this quiet,” she said. “We may be sold.”",
        "Outside, the cranes went on lifting their boxes, as calmly as ever."
      ],
      "ending": {
        "id": "a-truce-not-yet-trust",
        "title": "A Truce, Not Yet Trust",
        "quality": "ok",
        "wrap": "A truce is a start. Saying it out loud (“this is strange for both of us”) is what turns a truce into trust."
      }
    },
    "end_lesser": {
      "art": "en/nl-day-one/n10-tidy-cupboard.jpg",
      "segments": [
        "Amara told herself she would deal with it tomorrow, once she had found exactly the right words. So she did what anxious people do at six o'clock: she reorganised the stationery cupboard. By seven it had a system, a rainbow of pens and a shelf for sticky notes that nobody had asked for.",
        "Jonas had left at five on the dot with a cheerful “Night, boss” that somehow weighed a kilo. Theo had put a pastry on a napkin on her desk, in case she was hungry, and Inès had said only, “You do know it's Monday?” Nobody was angry, but nobody was quite sure of her either.",
        "“Impressive cupboard,” said a voice from the doorway. It was Farah, in her plum suit, reading glasses pushed up into her silver-streaked hair. She closed the door and waited for the lift to ping and go. “Keep this quiet,” she said. “We may be sold.”",
        "Amara looked at her perfect rows of pens and thought: so much for tidying."
      ],
      "ending": {
        "id": "a-very-tidy-cupboard",
        "title": "A Very Tidy Cupboard",
        "quality": "lesser",
        "wrap": "Putting off the awkward talk never makes it smaller. A simple opener like “Have you got ten minutes?” is easier than any speech you could prepare."
      }
    }
  }
}
$nodes$::jsonb, 201, false, false, NULL
FROM public.levels l WHERE l.id = 'B2'
ON CONFLICT (course, slug) DO NOTHING;

-- 202: The Hard Conversation (B2)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-hard-conversation', 'The Hard Conversation', '[]'::jsonb, true, $nodes$
{
  "start": "two_weeks_in",
  "map": {
    "two_weeks_in": {
      "art": "en/nl-hard-conversation/n1-two-weeks-in.jpg",
      "segments": [
        "Two weeks into the job, Amara had learned that being a team lead mostly meant being interrupted, and that the biggest interruption of all was always about to arrive.",
        "Her team was small. There was Jonas, who had wanted her job and still watched her carefully; Inès, who loved numbers and disliked vagueness; and Theo, the youngest, who noticed everything and apologised for most of it. Their old lead, Greta, had left for a competitor. And Farah, the regional director, had told Amara something in confidence on her first day, which Amara was now carrying around like a full cup of coffee, trying not to spill a drop.",
        "On Thursday morning the cup nearly spilled for a different reason. The biggest shipment of the quarter, forty pallets of engine parts for Halvorsen Freight, Northlight's most important client, had left the port two days late."
      ],
      "next": "the_evidence"
    },
    "the_evidence": {
      "art": "en/nl-hard-conversation/n2-the-evidence.jpg",
      "segments": [
        "Inès found the reason in under ten minutes, which was her way of being kind. She stood at the glass door with her laptop open and one eyebrow raised. “The slot was booked for the wrong vessel,” she said. “Thursday's sailing, not Tuesday's. The booking has Theo's name on it.”",
        "Amara looked out across the office. Theo sat at his desk, very still, with the particular stillness of someone who already knows. His tablet lay face down beside his hand, and his cowlick had never looked so guilty.",
        "She could send a sharp email and have the matter closed by lunch. But Theo was twenty-three, and good at his job, and Amara remembered exactly what it felt like to be the one who got it wrong. So at four o'clock, when the floor had quietened, she asked him to come in and close the door. He sat on the very edge of the chair with his small grey backpack on his knee, as if he might need to leave quickly."
      ],
      "next": "the_closed_door"
    },
    "the_closed_door": {
      "art": "en/nl-hard-conversation/n3-closed-door.jpg",
      "segments": [
        "Through the glass wall the harbour was turning gold, and somewhere below a crane was lowering a container as gently as a mother putting down a baby. The room, by contrast, felt very small.",
        "Theo was looking at the carpet. He was waiting for the first sentence, and Amara knew that the first sentence would decide the whole conversation."
      ],
      "choice": {
        "prompt": "How does Amara begin?",
        "options": [
          {
            "label": "“Theo, you booked the wrong vessel, and Halvorsen is our biggest client. How on earth did you let this happen, and what exactly are you going to do about it now?”",
            "goto": "b_the_apology_loop",
            "clue": false
          },
          {
            "label": "“Oh, it's nothing, really, we all make mistakes! I just thought we could have a little chat about how things are going, nothing serious at all.”",
            "goto": "b_the_apology_loop",
            "clue": false
          },
          {
            "label": "“Thanks for coming in. I'd like to talk about the Halvorsen booking. Here's what I know so far, and then I'd like to hear what happened from your side.”",
            "goto": "a_his_side",
            "clue": true
          }
        ]
      }
    },
    "a_his_side": {
      "art": "en/nl-hard-conversation/n4-his-side.jpg",
      "segments": [
        "Theo breathed out, as if he had been holding that breath since Tuesday. Then it all came, quickly and in the wrong order. The confirmation email had arrived late. Two sailings had almost the same code. He had copied the code from the previous booking because he was in a hurry, and he had not checked, because he didn't want to bother anyone who looked busy.",
        "“I knew something felt off,” he said, to the carpet. “I just didn't want to be the one asking a stupid question.”",
        "Amara felt two things at once. One was real irritation at the cost of the mistake. The other was warmer, because this was not carelessness, it was fear. A team where a clever young man was afraid to ask a question was a team with a problem, and not only his."
      ],
      "choice": {
        "prompt": "What does Amara say next?",
        "options": [
          {
            "label": "“Honestly, it could have happened to anyone. Please don't worry about it at all, Theo. I'll deal with Halvorsen myself and nobody else needs to hear about it, so let's just forget it ever happened.”",
            "goto": "a_the_plan",
            "clue": false
          },
          {
            "label": "“It was a real mistake with a real cost, and I won't pretend otherwise. But it's fixable, and our process let you down too. What would have made it easier to check?”",
            "goto": "a_the_plan",
            "clue": true
          },
          {
            "label": "“That's exactly the kind of mistake we can't afford right now, Theo. It can't happen again, and next time there will be consequences. Is that clear?”",
            "goto": "a_the_plan",
            "clue": false
          }
        ]
      }
    },
    "a_the_plan": {
      "art": "en/nl-hard-conversation/n5-the-plan.jpg",
      "segments": [
        "After a pause, Theo offered an idea, hesitantly, the way he did everything. “A second pair of eyes,” he said slowly. “Before anything for a big client is confirmed. If it's the rule, then nobody has to feel silly asking.”",
        "It was a better answer than the one she had written in her notebook. Behind him a tug pulled a barge across the water, steady as a metronome, and for the first time that day Amara's shoulders came down from around her ears.",
        "“And Halvorsen?” Theo added, very quietly. “Do they know yet?” The question hung between them. Someone would have to call that office, and someone would have to say sorry, and it mattered a great deal who and how."
      ],
      "choice": {
        "prompt": "How does she close the conversation?",
        "options": [
          {
            "label": "“Good idea, so that's the rule from today. And I'd like you to write the apology to Halvorsen's office. I'll read it through with you before it goes.”",
            "goto": "end_good",
            "clue": true
          },
          {
            "label": "“Right. Just be a bit more careful next time, please. I'm sure you'll be fine, and we won't say any more about it. Let's get back to work, there's plenty to do.”",
            "goto": "end_ok",
            "clue": false
          }
        ]
      }
    },
    "b_the_apology_loop": {
      "art": "en/nl-hard-conversation/n6-apology-loop.jpg",
      "segments": [
        "However she had begun, Theo had heard the same thing: trouble. He started to apologise, fast and in a loop. He was sorry, he was so sorry, he would pay the extra port fees out of his own salary if he had to. His hands twisted the strap of his backpack into a knot.",
        "Amara had not meant any of this. The conversation had gone sideways in less than a minute, and now they were talking past each other: Theo drowning in guilt, and Amara unable to get a single fact out of him. Someone had to change the shape of the conversation, and she was the lead."
      ],
      "choice": {
        "prompt": "What does Amara do?",
        "options": [
          {
            "label": "“Theo, stop for a second, please. That came out the wrong way. The mistake is real, but I'm not here to flatten you. Walk me through it, step by step.”",
            "goto": "b_the_real_story",
            "clue": true
          },
          {
            "label": "“Okay. Well. Tell me what happened, then. Briefly, please, because I have a call at five and I need the facts before I speak to anyone else, so please keep it short.”",
            "goto": "b_the_real_story",
            "clue": false
          }
        ]
      }
    },
    "b_the_real_story": {
      "art": "en/nl-hard-conversation/n7-the-real-story.jpg",
      "segments": [
        "It came out in pieces: the late confirmation email, two sailings with almost the same code, the code copied from last week's booking. “I knew something felt off,” Theo said, to his shoelaces. “I just didn't want to ask a stupid question.”",
        "Amara listened, and some of her irritation changed shape. This was not carelessness, it was fear. A team that frightened a clever young man into silence had a problem that was not only his.",
        "The harbour light had turned gold, and there was a decision to make about who looked after the Halvorsen account now, and how."
      ],
      "choice": {
        "prompt": "How does she close the conversation?",
        "options": [
          {
            "label": "“Right. I'll handle Halvorsen myself from now on, and you can stay off their account for a while. I think it's better for everyone if I take it from here, Theo, and we'll review it in the spring.”",
            "goto": "end_lesser",
            "clue": false
          },
          {
            "label": "“Thank you for telling me straight. Let's agree one rule: key-client bookings get a second look before they're confirmed. Then we'll decide together what Halvorsen hears.”",
            "goto": "end_ok",
            "clue": true
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-hard-conversation/n8-brave-enough.jpg",
      "segments": [
        "Theo wrote it that afternoon: three drafts and one deleted exclamation mark. Amara read it through with him at the long table. “The second line is in the passive,” she said gently. “‘A mistake was made’ makes it sound as if the booking booked itself. Say what you did, and what you're doing about it.” He fixed it, grinned for the first time in two days, and pressed send.",
        "At the door he stopped, one hand on the frame, and turned his backpack round nervously. “There's something else. When I rang Halvorsen's office to check the new sailing, the assistant said, ‘Yes, thank you, we know. Since Monday.’ Monday, Amara. Nobody here had even found the mistake on Monday.” He swallowed. “They already knew about the delay before any of us told them.”",
        "Amara stood very still. “Who told them?” she asked. “That's what I'd like to know,” said Theo. Outside, the cranes went on lifting their boxes, but the harbour suddenly looked like a place where everybody was listening."
      ],
      "ending": {
        "id": "brave-enough-to-say-it",
        "title": "Brave Enough to Say It",
        "quality": "good",
        "wrap": "Honest feedback worked because it named the mistake plainly and then asked, “What would have made it easier to check?” That question also made Theo brave enough to tell you what he'd noticed."
      }
    },
    "end_ok": {
      "art": "en/nl-hard-conversation/n9-foggy-plan.jpg",
      "segments": [
        "The conversation finished in a sensible but slightly foggy way. Theo understood what had gone wrong, though perhaps not exactly what was expected of him next, and the plan, such as it was, was thinner than either of them would have liked. He left with his backpack on one shoulder, a little lighter than he had arrived.",
        "At the door he hesitated, one hand on the frame. “It's probably nothing,” he said, “but when I rang Halvorsen's office, the assistant said they already knew about the delay. Since Monday. Before any of us had told them.” He gave an apologetic little shrug, as if noticing it were another mistake.",
        "It was not nothing. Amara sat very still while the lift pinged and the office emptied around her, and the cold, quiet question settled in her chest: who had told the client, and why had nobody told her?"
      ],
      "ending": {
        "id": "probably-nothing",
        "title": "Probably Nothing",
        "quality": "ok",
        "wrap": "A workable plan, if a half-clear one. “What would have made it easier to check?” turns a telling-off into a fix, and Theo's “it's probably nothing” turned out to be quite something."
      }
    },
    "end_lesser": {
      "art": "en/nl-hard-conversation/n10-stapler-census.jpg",
      "segments": [
        "Amara announced that she would take care of Halvorsen herself and that Theo should stay off key accounts “for a little while”. She meant it kindly. Theo heard something else. By Friday he was in charge of the office supplies, which he tackled with the grim devotion of a man doing penance, and he had counted every stapler on the floor twice.",
        "On Friday evening he lingered at her glass door, the grey backpack on one shoulder. “I know I'm not allowed near Halvorsen,” he said. “But I think you should know something. When I rang their office this week, the assistant said they already knew about the delay. Since Monday. Before any of us had told them.”",
        "Amara looked at him, then at the stapler list in his hand, and felt a little ashamed. The one person she had moved away from the problem was the one who had noticed it."
      ],
      "ending": {
        "id": "the-stapler-census",
        "title": "The Stapler Census",
        "quality": "lesser",
        "wrap": "Taking someone off the work can feel like protection, but to them it feels like punishment. “What would have made it easier to check?” keeps the person and fixes the problem."
      }
    }
  }
}
$nodes$::jsonb, 202, false, false, NULL
FROM public.levels l WHERE l.id = 'B2'
ON CONFLICT (course, slug) DO NOTHING;

-- 203: The Angry Client (B2)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-angry-client', 'The Angry Client', '[]'::jsonb, true, $nodes$
{
  "start": "the_call",
  "map": {
    "the_call": {
      "art": "en/nl-angry-client/n1-phone.jpg",
      "segments": [
        "The phone on Amara's desk buzzed across the glass like an angry insect. She didn't need to read the name. For three days, ever since the Halvorsen shipment had left the quay late, she had been waiting for exactly this call.",
        "Amara had been team lead at Northlight for just two weeks, since Greta left for Castellan Freight, the rival company across the harbour, and she still felt like a guest in Greta's old glass-walled corner. Her team was small: Jonas, who had wanted her job; Inès, who hated vague answers; and Theo, whose wrong vessel slot had caused the delay. Halvorsen Freight was their biggest client, and Mr. Halvorsen was famous for phoning, never emailing, when he was angry.",
        "Beyond the window, the cranes swung slowly over the harbour, as calm as if nothing were wrong. Amara straightened her blazer, as though he could see her, and picked up."
      ],
      "next": "the_shouting"
    },
    "the_shouting": {
      "art": "en/nl-angry-client/n2-shouting.jpg",
      "segments": [
        "“Three days!” Mr. Halvorsen's voice filled the room before she had finished saying hello. “Three days my cargo sat on a cold quay while my customers asked where it was. And now I hear Northlight wants to push up my prices in the new contract. After eleven years! Is this how you treat your best client?”",
        "Amara held the receiver a little away from her ear. Across the open-plan office, Theo had gone very still behind his tablet, and Jonas had raised one eyebrow without looking up. Her notebook lay open and empty on the desk, and her heart was beating faster than she liked.",
        "She had about three seconds to decide what kind of manager she was going to be."
      ],
      "choice": {
        "prompt": "What does Amara say first?",
        "options": [
          {
            "label": "“Mr. Halvorsen, a booking error caused the delay, and it has been corrected. Your cargo will be at your warehouse on Thursday.”",
            "goto": "b_cold_line",
            "clue": false
          },
          {
            "label": "“Mr. Halvorsen, you have every right to be angry. I'd like to hear everything before I say anything else. Please, go on.”",
            "goto": "a_he_talks",
            "clue": true
          },
          {
            "label": "“I'm so sorry, Mr. Halvorsen, truly. It's all our fault, completely, and we'll do whatever you want to put it right.”",
            "goto": "b_cold_line",
            "clue": false
          }
        ]
      }
    },
    "a_he_talks": {
      "art": "en/nl-angry-client/n3-listening.jpg",
      "segments": [
        "For a moment there was only breathing on the line, the sound of a man who has run out of air rather than anger. Then it all came out, more slowly now: the shop manager waiting beside empty shelves, the customer who had threatened to go elsewhere, and the tracking page that had told him about the delay before anyone at Northlight had picked up a phone.",
        "Amara did not interrupt once. She listened, the phone warm against her ear, and wrote two words in her notebook: nobody called. She underlined them twice, because she knew that was the real wound, and that no excuse about vessel slots would reach it.",
        "“The three days I can survive,” he said at last, in a lower voice. “What I cannot forgive is finding out from a website. So tell me straight, and no speeches. Whose mistake was this?”"
      ],
      "choice": {
        "prompt": "He wants a straight answer. Amara says:",
        "options": [
          {
            "label": "“The booking was handled wrongly on our side, and I'm sorry you heard it from a website. That shouldn't have happened. I'll tell you what we're changing so it doesn't happen again.”",
            "goto": "a_video_call",
            "clue": true
          },
          {
            "label": "“One of my junior colleagues booked the wrong vessel slot. It was an honest mistake, Mr. Halvorsen, and I can promise you it will never happen again, whatever it takes, and you have my word on that.”",
            "goto": "b_video_call",
            "clue": false
          },
          {
            "label": "“Honestly, everything went wrong on our side: the delay, the communication, the contract talks, all of it. We have let you down badly, and I can only apologise.”",
            "goto": "b_video_call",
            "clue": false
          }
        ]
      }
    },
    "a_video_call": {
      "art": "en/nl-angry-client/n4-video-call.jpg",
      "segments": [
        "“Good. Then I have two more questions, and I don't want to ask them on a telephone,” said Mr. Halvorsen. “Two o'clock. Video. I want to see who I am dealing with.”",
        "At two, Amara sat alone in the small meeting room with a laptop and a glass of water she was too nervous to drink. Mr. Halvorsen filled the screen, his white hair swept back, his heavy overcoat still on indoors, his bushy eyebrows lowered like two storm clouds. Through the glass wall, Inès gave her a tiny nod that meant courage.",
        "“First,” he said, “what do I get for three days of my life? And second, this talk of a higher price. I do not negotiate with people who smile at me in one direction and plan in another. Answer me both.”"
      ],
      "choice": {
        "prompt": "Amara answers:",
        "options": [
          {
            "label": "“I'm afraid I can't promise anything about the price today, Mr. Halvorsen. The contract isn't my decision alone, and I'd rather not discuss it on this call.”",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "“All right, you win. The old price stays for next year, this shipment is free, and I'll explain it all to my director afterwards. Please don't be angry.”",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "“For the delay, I can offer a credit on this shipment and a call from me before anything is ever late again. The contract deserves a separate conversation. Could we set a date this week?”",
            "goto": "end_good",
            "clue": true
          }
        ]
      }
    },
    "b_cold_line": {
      "art": "en/nl-angry-client/n5-cold-line.jpg",
      "segments": [
        "Her answer hung in the air. When Mr. Halvorsen spoke again he was no longer shouting, and that was worse.",
        "“Forty years in business,” he said quietly, “and I can tell the difference between someone who has understood my problem and someone who only wants this call to end.”",
        "Amara felt her ears turn hot. Across the office, Inès looked up from her silver laptop, reading the situation from Amara's shoulders alone. The door to a better conversation was still open, but only just."
      ],
      "choice": {
        "prompt": "Amara tries to rescue the call. She says:",
        "options": [
          {
            "label": "“I'll send you a full written report this afternoon, and I'll ask my director to phone you personally as well, today.”",
            "goto": "b_video_call",
            "clue": false
          },
          {
            "label": "“That's fair, Mr. Halvorsen. Let me stop talking and ask instead: what happened on your side when the cargo didn't arrive?”",
            "goto": "b_video_call",
            "clue": true
          },
          {
            "label": "“I really do understand, and I'd like to apologise again. I'm just so sorry for all the trouble and the worry this has caused you.”",
            "goto": "b_video_call",
            "clue": false
          }
        ]
      }
    },
    "b_video_call": {
      "art": "en/nl-angry-client/n6-video-cold.jpg",
      "segments": [
        "In the end, Mr. Halvorsen lost patience with telephones. “Two o'clock. Video,” he said. “I want to see your face when you answer me.”",
        "At two, Amara sat alone in the small meeting room with a laptop and a glass of water she was too nervous to drink. Mr. Halvorsen filled the screen, his heavy overcoat still on indoors, his bushy eyebrows lowered like two storm clouds. Through the glass wall, Theo watched her with the face of a man waiting for a verdict.",
        "“Two questions,” he said. “What do I get for three days of my life? And what is this talk of a higher price? Answer both, and answer clearly.”"
      ],
      "choice": {
        "prompt": "Amara answers:",
        "options": [
          {
            "label": "“For the delay, I can offer a credit on this shipment and a call from me before anything is ever late again. The contract deserves a separate conversation, and I won't rush it.”",
            "goto": "end_ok",
            "clue": true
          },
          {
            "label": "“Honestly, Mr. Halvorsen, I'm quite new in this chair, and I'm not sure what I'm allowed to promise. Perhaps I should check and come back to you before the end of the day, if that's all right?”",
            "goto": "end_lesser",
            "clue": false
          },
          {
            "label": "“The price? Oh, that's just routine. Everybody's contract is reviewed now and then. Please don't worry about it, it's really nothing.”",
            "goto": "end_lesser",
            "clue": false
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-angry-client/n7-credit.jpg",
      "segments": [
        "Mr. Halvorsen said nothing for a long moment. Then, to her astonishment, the corner of his mouth moved. “You are the first person at Northlight this week who has not tried to sell me a story,” he said. “A credit, then. And your call. Friday, ten o'clock, we talk about the contract. Properly.”",
        "Amara breathed out. Through the glass, Theo gave her a shaky thumbs-up, and she realised her shoulders had been up around her ears for an hour. She had not won anything yet, but for the first time in three days the conversation was moving forward instead of in circles.",
        "“One more thing,” he added, and the storm clouds came back. “Do not come on Friday and tell me what your price floor allows. I already know it. To the last decimal.” He named the figure, slowly, every digit of it, and the screen went dark.",
        "Amara sat very still. It was the exact number Inès had built into her model only two weeks ago, the price floor, the one figure below which Northlight would never go. It lived in one folder, and only a handful of people had ever opened it, most of whom worked within thirty metres of where she sat. Beyond the window the cranes kept swinging, and Amara, for the first time that day, felt cold."
      ],
      "ending": {
        "id": "calm-and-clear",
        "title": "Calm and Clear",
        "quality": "good",
        "wrap": "You apologised for what was really your side (“I'm sorry you heard it from a website”) and kept the delay and the contract apart (“The contract deserves a separate conversation”). That is how an angry client starts to trust you again."
      }
    },
    "end_ok": {
      "art": "en/nl-angry-client/n8-grunt.jpg",
      "segments": [
        "Mr. Halvorsen grunted, which, Amara had learned, could mean anything from approval to indigestion. “Some kind of credit. Fine. It will do. And you will call me on Friday, ten o'clock, about the contract.” It was not warm, but it was an agreement, and she would take it.",
        "She let out a long breath. Through the glass, Inès raised an eyebrow that, from her, counted as applause.",
        "“One more thing,” he said, before he ended the call. “Do not tell me on Friday what your price floor allows. I know it already. To the last decimal.” He said the figure, slowly, every digit of it.",
        "Amara went cold. It was the number Inès had built into her model only two weeks earlier, the price floor, the one figure below which Northlight would never go. Only a handful of people had ever seen it, and most of them worked within thirty metres of this room."
      ],
      "ending": {
        "id": "a-rocky-agreement",
        "title": "A Rocky Agreement",
        "quality": "ok",
        "wrap": "A credit plus a separate talk about the contract was the right offer, but the shaky start cost some of his trust. Next time, listen first, then say: “The contract deserves a separate conversation.”"
      }
    },
    "end_lesser": {
      "art": "en/nl-angry-client/n9-honest.jpg",
      "segments": [
        "Mr. Halvorsen looked at her for a long, long moment. “You are very polite,” he said at last, “and I have understood nothing. Next time, bring someone who can decide, and who can tell me the truth.” It stung, but he said it almost kindly, the way a tired uncle might.",
        "Nothing was settled, except that Friday would be “a conversation with your director in the room.” Amara closed the laptop and let her forehead rest gently on the cool table. Through the glass, Theo winced on her behalf.",
        "“One more thing,” said Mr. Halvorsen, and the screen froze on his frown. “Do not imagine I need your price floor explained to me. I know it already. To the last decimal.” He said the figure, slowly, every digit of it.",
        "Amara lifted her head. It was the number Inès had built into her model only two weeks earlier, the price floor, the one figure below which Northlight would never go. Only a handful of people had ever seen it, and most of them worked within thirty metres of this room."
      ],
      "ending": {
        "id": "nothing-decided",
        "title": "Nothing Decided",
        "quality": "lesser",
        "wrap": "Polite but vague answers leave an angry client without a plan. Try something concrete next time: “For the delay, I can offer a credit on this shipment” and “The contract deserves a separate conversation.”"
      }
    }
  }
}
$nodes$::jsonb, 203, false, false, NULL
FROM public.levels l WHERE l.id = 'B2'
ON CONFLICT (course, slug) DO NOTHING;

-- 204: Pushing Back (B2)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-pushing-back', 'Pushing Back', '[]'::jsonb, true, $nodes$
{
  "start": "the_summons",
  "map": {
    "the_summons": {
      "art": "en/nl-pushing-back/n1-summons.jpg",
      "segments": [
        "The message from Farah arrived at 8.52, which was never a good sign. It was only four words: “My office. Now, please.” Amara put down her coffee, picked up her dark-green notebook, and climbed the stairs to the top floor with the feeling of a student called to the headmaster.",
        "She had been leading the team at Northlight for a few weeks, and the last one had been rough. Theo's wrong vessel slot had delayed a shipment for Halvorsen Freight, their biggest client, and Mr. Halvorsen had been furious, first on the phone and then on a video call. Worse, he had quoted a confidential figure that almost nobody outside Amara's small team of Jonas, Inès and Theo should have known.",
        "And she was carrying one thing more: Farah's secret, shared in private on Amara's first day, that Northlight might be sold. Nobody else knew. It sat in her chest like a stone every time she looked at her team."
      ],
      "next": "the_demand"
    },
    "the_demand": {
      "art": "en/nl-pushing-back/n2-office.jpg",
      "segments": [
        "Farah's glass office was the quietest room in the building. The harbour lay behind her, grey and bright, and a rust-coloured ship was being tugged slowly towards the quay. Farah herself stood by the window, reading glasses pushed up into her silver-streaked hair, and did not sit down, which meant she did not intend the meeting to be long.",
        "“The Halvorsen recovery proposal,” she said. “The new terms, the pricing, the service plan, all of it. We agreed on two weeks. I need it on my desk by Wednesday morning.” Amara did the sum quickly: it was Monday. Forty-eight hours. “It isn't negotiable,” Farah added, though her voice sounded tired rather than hard. “There is pressure from above, and I can't explain all of it.”",
        "Amara's team was already working late. Inès needed five days just to rebuild the pricing model. And a rushed proposal was exactly how Northlight had lost three days on a quay in the first place."
      ],
      "choice": {
        "prompt": "What does Amara say?",
        "options": [
          {
            "label": "“Of course, Farah. Wednesday it is. We'll make it work somehow, even if we have to stay up all night and cancel everything else we have planned this week.”",
            "goto": "b_the_silence",
            "clue": false
          },
          {
            "label": "“I'm sorry, Farah, but that's impossible. Two weeks was already tight, and my team is stretched as it is. Nobody can do this properly in two days, and I won't pretend otherwise.”",
            "goto": "b_the_silence",
            "clue": false
          },
          {
            "label": "“Can I ask what's behind the new date? If I understand what you need by Wednesday, I can tell you what's realistic and what the options are.”",
            "goto": "a_the_reason",
            "clue": true
          }
        ]
      }
    },
    "a_the_reason": {
      "art": "en/nl-pushing-back/n3-reason.jpg",
      "segments": [
        "Farah's eyebrows rose a fraction, the way they did when someone surprised her pleasantly. She took the glasses off her head and turned them over in her fingers. “Fair question,” she said. “Let's say there are people who want Halvorsen settled before the end of the month. They want a clear plan, a clean relationship and no more surprises.”",
        "She did not say who the people were, and Amara did not ask. She had her suspicions about the reason, and they were the same ones she wasn't allowed to mention. Instead she thought about Inès, a model that had to be checked twice, and the particular face Theo made when he was afraid of a second mistake.",
        "“So,” said Farah. “Can you do it, or can't you? I'd like a yes or a no.”"
      ],
      "choice": {
        "prompt": "Amara answers:",
        "options": [
          {
            "label": "“I want to give you what you actually need, so I have to be honest: the full proposal in 48 hours isn't realistic. A rushed price is the last thing we can afford. May I show you what we could deliver instead?”",
            "goto": "a_the_options",
            "clue": true
          },
          {
            "label": "“Honestly? I'll try my very best, Farah. I can't promise anything, and it might not be perfect, but I'll try, and maybe we'll get lucky with the data if the whole team helps me and nothing else goes wrong this week.”",
            "goto": "b_the_ask",
            "clue": false
          },
          {
            "label": "“Nobody could write a proposal like that in 48 hours. Frankly, it's an unreasonable request, and I think someone above you should be told so before anyone burns out or leaves.”",
            "goto": "b_the_ask",
            "clue": false
          }
        ]
      }
    },
    "a_the_options": {
      "art": "en/nl-pushing-back/n4-options.jpg",
      "segments": [
        "“Go on,” said Farah. She put her glasses on, picked up a pen and, for the first time that morning, sat down. Amara took it as a small victory, and noticed that her hands were steady.",
        "The truth was that she had already thought it through on the stairs. There were two ways of doing this, and Farah was a woman who liked to choose between clear things rather than argue about vague ones. Amara opened her notebook, not because she needed it, but because it gave her something solid to hold."
      ],
      "choice": {
        "prompt": "Amara lays out the choice:",
        "options": [
          {
            "label": "“Let me work all weekend and write the whole thing myself. I'll deliver everything on Wednesday, even if it takes every hour I have, and I'll check every figure twice, so nothing goes wrong and nobody can blame me.”",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "“Two options. One: a short summary on Wednesday, with the service plan and a price range, and the full proposal a week later. Two: everything on Wednesday, but with more risk. I'd recommend the first. Which do you prefer?”",
            "goto": "end_good",
            "clue": true
          },
          {
            "label": "“We could do a smaller version by Wednesday, if you like, or something different, perhaps. Whatever suits you best, Farah, really. I'm happy to go with what you think is better.”",
            "goto": "end_ok",
            "clue": false
          }
        ]
      }
    },
    "b_the_silence": {
      "art": "en/nl-pushing-back/n5-silence.jpg",
      "segments": [
        "Farah took her reading glasses off her head and looked at Amara over them, slowly.",
        "“Which is it?” she asked. “Because ‘somehow’ and ‘impossible’ are both answers I can't plan around. I don't need heroics, and I don't need a wall. I need to know what is actually possible.”",
        "In the quiet, Amara heard the heating tick and a distant phone ringing on the floor below. She had a feeling that this was the real test, and that it hadn't started with the proposal at all."
      ],
      "choice": {
        "prompt": "Amara tries again. She says:",
        "options": [
          {
            "label": "“You're right, and I owe you a clearer answer. The full proposal by Wednesday isn't realistic, but a solid summary is. May I explain why, and what I'd need from you?”",
            "goto": "b_the_ask",
            "clue": true
          },
          {
            "label": "“Yes. No. Yes, it's possible. Definitely. Forget what I said before, Farah, I was just thinking aloud, that's all. I'm sure we can find a way somehow, so please ignore my earlier answer.”",
            "goto": "b_the_ask",
            "clue": false
          },
          {
            "label": "“I should probably ask the team what they think, and then get back to you later today with a proper answer. I don't want to promise something I can't deliver, Farah, and I'd rather be honest with you.”",
            "goto": "b_the_ask",
            "clue": false
          }
        ]
      }
    },
    "b_the_ask": {
      "art": "en/nl-pushing-back/n6-the-ask.jpg",
      "segments": [
        "Farah folded her hands on the desk. The ship outside had reached the quay, and the tugs were backing away with a long, low horn. “Let's stop going round in circles,” she said. “I'm not asking you to be a hero. I'm asking what you need from me to make this work. Be specific.”",
        "It was a generous opening, and Amara knew it would not be offered twice."
      ],
      "choice": {
        "prompt": "Amara says:",
        "options": [
          {
            "label": "“Nothing at all, really. We'll manage. I only wanted to say that it was tight, and I didn't want to complain. Please don't worry about us, Farah, it's fine, we always find a way.”",
            "goto": "end_lesser",
            "clue": false
          },
          {
            "label": "“A bit more time, maybe a bigger team, possibly some different deadlines, and, if it's not too much, a very long holiday for everyone after the Halvorsen pitch, because we will certainly need it.”",
            "goto": "end_lesser",
            "clue": false
          },
          {
            "label": "“Two things. Release Halvorsen's volume data to Inès today, and let the price section follow a week later. In return, you'll have the service plan and a clear summary on Wednesday.”",
            "goto": "end_ok",
            "clue": true
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-pushing-back/n7-agreement.jpg",
      "segments": [
        "Farah was silent while she read the plan again in her head; then she smiled, a real smile, which Amara had seen perhaps twice. “Option one,” she said. “A summary on Wednesday, the full proposal the Wednesday after. And thank you for giving me a choice instead of a problem.”",
        "She wrote something in her own notebook, and Amara felt the weight lift from her shoulders for the first time since breakfast. She was nearly at the door, her hand on the cool glass, when Farah spoke again, in a different voice, lower and careful.",
        "“Amara. Halvorsen knows our number, and someone gave it to him. I have to be fair to you: I don't know who. But I'm telling you plainly. If the leak is on your team, it's your problem. I need you to find it, and to handle it well.”",
        "“Understood,” said Amara, and was proud that her voice didn't shake. Back on her own floor, the open-plan office was bright and busy, and her eyes drifted, without permission, to Jonas's empty chair, still pushed back from his desk, his coffee gone cold beside the keyboard. She looked away quickly. She did not like what her eyes had just decided."
      ],
      "ending": {
        "id": "a-choice-not-a-problem",
        "title": "A Choice, Not a Problem",
        "quality": "good",
        "wrap": "You asked why before answering, then said no to the impossible and yes to something real. “I'd recommend the first. Which do you prefer?” gave your boss a decision instead of a complaint."
      }
    },
    "end_ok": {
      "art": "en/nl-pushing-back/n8-compromise.jpg",
      "segments": [
        "Farah thought it over, tapping her pen on the desk. “It isn't the neat plan I wanted,” she said at last. “But it's a deadline I can defend. A summary on Wednesday, and we'll agree the rest later.” It was not a clean victory, but it was a deadline Amara could live with, and she took it.",
        "She was nearly at the door when Farah spoke again, lower and careful. “Amara. Halvorsen knows our number, and someone gave it to him. If the leak is on your team, it's your problem. I need you to deal with it.”",
        "“Understood,” said Amara. On the way back down, the stairs seemed longer than before. In the open-plan office, her eyes drifted, without permission, to Jonas's empty chair, still pushed back from his desk, his coffee gone cold beside the keyboard. She looked away quickly. She did not like what her eyes had just decided."
      ],
      "ending": {
        "id": "a-deadline-i-can-defend",
        "title": "A Deadline I Can Defend",
        "quality": "ok",
        "wrap": "You got a workable deadline, but it came out of the conversation rather than from a clear proposal. Next time, lead with options and a recommendation: “I'd recommend the first. Which do you prefer?”"
      }
    },
    "end_lesser": {
      "art": "en/nl-pushing-back/n9-lesser.jpg",
      "segments": [
        "Farah waited, pen in the air, for a plan that didn't come. Then, kindly enough, she put the pen down. “I'll tell you what we're going to do,” she said. “A summary on Wednesday. The rest by Friday week. I'll talk to the other teams. And next time, Amara, tell me what you need. I can fix problems I can hear.”",
        "Amara felt her face go warm, but Farah's tone was not unkind, and a small, grateful laugh escaped her. She was nearly at the door when Farah spoke again, lower and careful. “One more thing. Halvorsen knows our number, and someone gave it to him. If the leak is on your team, it's your problem. I need you to deal with it.”",
        "“Understood,” said Amara. Back on her own floor, her eyes drifted, without permission, to Jonas's empty chair, still pushed back from his desk, his coffee gone cold beside the keyboard. She looked away quickly. She did not like what her eyes had just decided."
      ],
      "ending": {
        "id": "i-can-fix-what-i-hear",
        "title": "I Can Fix What I Hear",
        "quality": "lesser",
        "wrap": "Saying “nothing” or asking for everything leaves your boss guessing. Try being specific: “Two things. Release Halvorsen's volume data to Inès today, and let the price section follow a week later.”"
      }
    }
  }
}
$nodes$::jsonb, 204, false, false, NULL
FROM public.levels l WHERE l.id = 'B2'
ON CONFLICT (course, slug) DO NOTHING;

-- 205: Two Sides (C1)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-two-sides', 'Two Sides', '[]'::jsonb, true, $nodes$
{
  "start": "the_open_plan",
  "map": {
    "the_open_plan": {
      "art": "en/nl-two-sides/n1-open-plan.jpg",
      "segments": [
        "Four weeks into the job, Amara still half expected Greta to stride back in and reclaim the glass-walled corner. Greta, who had led the team for six years, had left for Castellan Freight, and ever since, Northlight's figures had been turning up where they had no business being: Mr. Halvorsen, the biggest client, had quoted the price floor down the phone as casually as a man reading a menu.",
        "Farah had made her position plain, that if the leak was on the team it was Amara's problem. And Amara carried one more thing that nobody else on the floor knew, a sentence spoken to her in confidence: the company might be sold.",
        "It was a quarter past ten on a grey Tuesday when Inès's voice carried across the open-plan floor, clear as a bell and twice as hard. \"Eleven times,\" she said, standing over Jonas's desk with her silver laptop clutched to her chest like a shield. \"Eleven late calls since October, taken outside in the cold with the door pulled shut behind you. And on Thursday there was a Castellan lanyard in your bag. So do you want to explain that, or shall I?\"",
        "Theo froze with his mug an inch from his mouth. Two people from accounts, passing with folders, slowed to a stroll."
      ],
      "next": "the_silence"
    },
    "the_silence": {
      "art": "en/nl-two-sides/n2-silence.jpg",
      "segments": [
        "Jonas did not stand. He tipped his chair back until it creaked, arms folded, wearing the dry half-smile that Amara had learned, over years as his peer, to read as a flinch in work clothes. \"Fascinating,\" he said. \"Please, go on. Is there a motive in the file, or are you saving that for the encore?\"",
        "Inès's eyebrow climbed. \"The motive is that you wanted this job,\" she said, \"and you didn't get it.\"",
        "There it was: the sentence everyone had been tiptoeing around for a month, now laid on the table in front of accounts. Beyond the glass the cranes went on swinging containers onto the quay. Then, not towards each other but towards her, two faces turned. It was no longer about a lanyard. It was about what kind of lead Amara was going to be, and every person on the floor was waiting to find out."
      ],
      "choice": {
        "prompt": "Amara steps out of the glass corner. What does she say first?",
        "options": [
          {
            "label": "\"Inès, that's a serious accusation to throw around in public. Do you actually have proof, or is it only what you happened to glimpse?\"",
            "goto": "b_the_floor",
            "clue": false
          },
          {
            "label": "\"Inès, thank you for bringing this to me, and Jonas, you'll get a proper hearing too. Both of you, the small meeting room, now. This isn't a conversation for the floor.\"",
            "goto": "a_closed_door",
            "clue": true
          },
          {
            "label": "\"Right, everyone, the show's over. Back to your screens, please. We'll deal with all of this properly, in due course, and not before an audience.\"",
            "goto": "b_the_floor",
            "clue": false
          }
        ]
      }
    },
    "a_closed_door": {
      "art": "en/nl-two-sides/n3-meeting-room.jpg",
      "segments": [
        "The small meeting room had a door that closed properly, which was, Amara reflected, the most valuable feature in the whole building. Inès set her laptop on the table and turned it towards Amara, but she spoke without looking at it; she knew the dates by heart. Every figure that had reached Mr. Halvorsen came from the pricing model she had built, and until last week only four people could open it.",
        "\"I am not saying this with pleasure,\" she said. It was the second time she had mentioned that the model was hers, and Amara filed that away. Inès was hunting, yes, but underneath she was frightened that the finger would eventually swing round to point at her.",
        "Jonas listened with his jaw working. \"Let me save you some time,\" he said at last. \"Yes, I take calls outside. Yes, there was a lanyard. Both of those are true, and neither means what you'd like it to mean.\" He did not say what they did mean. Amara noticed that, and noticed Inès noticing."
      ],
      "next": "a_the_guess"
    },
    "a_the_guess": {
      "art": "en/nl-two-sides/n4-the-guess.jpg",
      "segments": [
        "Then he leaned forward and changed the subject, the way a chess player changes the board. \"Here's what I'd like to know. Nobody leaks a price floor to a competitor for fun. People pay for numbers like that when they're about to buy something.\" His grey-blue eyes settled on her and stayed. \"Northlight's for sale, isn't it, Amara? You've had that look for a month, the look of someone carrying something heavy and trying to pass it off as a handbag.\"",
        "The room went very still. Inès's eyebrow did not move at all, which was worse. Amara could feel the true answer sitting in her mouth like a stone: Farah's confidence, her own word, and a rumour that would cross the floor in under an hour."
      ],
      "choice": {
        "prompt": "Both of them are watching her. What does she say?",
        "options": [
          {
            "label": "\"I'm not in a position to comment on that, Jonas, and I'd rather you didn't read an answer into it. What I can say is that Inès has raised something serious, and I intend to deal with it fairly.\"",
            "goto": "a_both_sides",
            "clue": true
          },
          {
            "label": "\"No. Absolutely not. Nobody is selling anything, Jonas, and frankly I'd ask you not to start rumours when we have a real problem here that needs solving, and a colleague who has raised it in good faith.\"",
            "goto": "b_corridor",
            "clue": false
          },
          {
            "label": "\"Where did you hear that? Who has been talking to you? Because if somebody has, that is exactly the kind of thing we are here to get to the bottom of, so let's start with your source.\"",
            "goto": "b_corridor",
            "clue": false
          }
        ]
      }
    },
    "a_both_sides": {
      "art": "en/nl-two-sides/n5-both-sides.jpg",
      "segments": [
        "Jonas sat back slowly. \"Well,\" he said, \"that's the most honest non-answer I've had all year.\" It wasn't quite approval, but something in his shoulders came down half an inch. Inès let out a breath she seemed to have been holding since the open floor.",
        "Amara saw the shape of it then. Inès wanted cover as much as she wanted an answer. Jonas wanted, above all, not to be cast as the obvious suspect twice in one year, first for the job and now for this. The facts were thin: a lanyard, some phone calls, a feeling. What she said next would decide whether this stayed a question or hardened into a verdict, and whether she kept two colleagues or only one and a half."
      ],
      "choice": {
        "prompt": "Time to land it. Amara says:",
        "options": [
          {
            "label": "\"Jonas, I need a straight answer, and I need it right now. Whose lanyard was it, and who were those calls with? Give me names, and then we can all get on with our day, and I can tell Farah it is under control.\"",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "\"Here's where I am. Inès, you were right to bring this to me; a lanyard is a question, not a verdict. Jonas, you don't owe me your private life, but I need your help. I'll ask Yusuf for the logs, and until then nobody is guilty.\"",
            "goto": "end_good",
            "clue": true
          },
          {
            "label": "\"I think we're all too hot to decide anything today. Let's take twenty-four hours, let me think properly about the next steps, and we'll regroup tomorrow with cooler heads, a clearer idea of the facts, and a decent night's sleep behind us.\"",
            "goto": "end_ok",
            "clue": false
          }
        ]
      }
    },
    "b_the_floor": {
      "art": "en/nl-two-sides/n6-the-floor.jpg",
      "segments": [
        "On the open floor the question had not gone away; it had simply been made public, which is a different thing altogether. Inès, to her credit, did not retreat. \"The dates, the lanyard, and a pricing model that only four of us could open.\" \"Four,\" said Jonas pleasantly. \"And whose model is it, Inès? Funny how that never comes up.\"",
        "Then he swivelled his chair so that the whole floor could see his face, and asked the thing nobody dared. \"The better question is why anyone would pay for our numbers in the first place. People do that when they're about to buy something. Northlight is for sale, isn't it? Come on, Amara. Everybody is thinking it.\"",
        "Accounts had stopped pretending to walk. Theo's mug had finally come down. Somewhere above them the air-conditioning hummed, and every face on the floor tilted a few degrees towards her, as if she had stepped out of the glass corner into a spotlight."
      ],
      "choice": {
        "prompt": "Amara has about two seconds. She says:",
        "options": [
          {
            "label": "\"No, of course not. That is complete nonsense, and I won't have rumours like that started on this floor, Jonas, least of all while we are in the middle of a serious complaint.\"",
            "goto": "b_corridor",
            "clue": false
          },
          {
            "label": "\"Jonas, you're the one under suspicion here, so I'd think very carefully before you start putting the questions to me, or to anybody else on this floor.\"",
            "goto": "b_corridor",
            "clue": false
          },
          {
            "label": "\"I'm not in a position to comment on that, and I'm not going to discuss anything else in front of the whole floor either. Jonas, Inès: with me, please.\"",
            "goto": "b_corridor",
            "clue": true
          }
        ]
      }
    },
    "b_corridor": {
      "art": "en/nl-two-sides/n7-corridor.jpg",
      "segments": [
        "The conversation did not end so much as run out of road. Inès went to stand at the window with her arms wrapped round her laptop. Jonas went out into the corridor by the lifts, and Amara, whose last words had not helped anyone, went after him.",
        "He was looking at the harbour through the long window, and he didn't turn round. \"You know,\" he said, \"it isn't being suspected that bothers me. It's being the first name on the list. Again.\""
      ],
      "choice": {
        "prompt": "Amara stops beside him. She:",
        "options": [
          {
            "label": "says, \"I got this wrong, and I'm sorry. You deserved a hearing before you got an audience, not the other way round. Come back in with me, and let's start again properly.\"",
            "goto": "end_ok",
            "clue": true
          },
          {
            "label": "tries to lighten it: \"Team lunch, on me, everybody, right now. Dumplings all round, and nobody says the word lanyard until the second round, I promise, not even Theo.\"",
            "goto": "end_lesser",
            "clue": false
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-two-sides/n8-good.jpg",
      "segments": [
        "For a long moment nobody spoke. Then Jonas nodded, once, the way a man signs for a parcel he hasn't opened. \"Fine. Pull the logs.\" His phone buzzed against the table; he turned it face down without looking at it, which is exactly what people do when they have already looked. \"I'll prove it wasn't me,\" he said quietly, and for once there was no performance in it at all.",
        "Inès gathered her laptop. \"I'm not trying to hang anyone,\" she said, to the table rather than to either of them. \"I just can't stand not knowing.\" \"Nobody can,\" said Amara, and meant it.",
        "Back in the glass corner, she turned it all over. She had kept both of them in the room. She had kept Farah's secret without telling a single lie. And she had a promise from the one colleague she could not quite read, a man whose phone she could still hear buzzing in her head."
      ],
      "ending": {
        "id": "both-people-kept",
        "title": "Both People Kept",
        "quality": "good",
        "wrap": "Treating a lanyard as a question rather than a verdict kept both colleagues on board, and \"I'm not in a position to comment on that\" guarded a secret without a single lie."
      }
    },
    "end_ok": {
      "art": "en/nl-two-sides/n9-ok.jpg",
      "segments": [
        "The meeting that followed ended in a truce rather than a peace. Inès had been heard, after a fashion; Jonas had been heard, after a fashion; and Amara had the uneasy sense that two people who had walked in as colleagues were walking out as litigants.",
        "In the doorway Jonas paused. \"You want proof? Fine. I'll prove it wasn't me,\" he said, evenly, and left with his phone already in his hand, thumb already moving. Whatever he was about to type, it wasn't for her.",
        "Theo knocked a minute later with three teas on a tray and the careful face of a man who had not been listening at the door. Not a disaster, then, and not a win. The question of that lanyard still sat in the middle of the room, like a piece of furniture nobody wanted to claim."
      ],
      "ending": {
        "id": "a-truce-not-a-peace",
        "title": "A Truce, Not a Peace",
        "quality": "ok",
        "wrap": "A question that opens a door does more than one that demands a yes or no, or a pause that postpones the whole thing. Inès needed to hear that \"a lanyard is a question, not a verdict\", and Jonas needed a hearing."
      }
    },
    "end_lesser": {
      "art": "en/nl-two-sides/n10-lesser.jpg",
      "segments": [
        "Within twenty minutes Theo was radiant over a tower of dumplings, Inès was eating hers in a silence you could have iced a cake on, and Jonas had taken exactly one, out of politeness. \"Nobody mentions lanyards until the second round,\" Amara said brightly, which was somehow worse.",
        "Nobody had been humiliated, quite. Nothing had been settled, either. At the lift Jonas stopped beside her with the dumpling box in one hand and spoke without turning his head. \"I'll prove it wasn't me,\" he said. \"Not for them. For you.\" The lift pinged, he stepped in, and she was left on the carpet wondering what exactly he meant to prove, and how."
      ],
      "ending": {
        "id": "dumplings-diplomacy",
        "title": "Dumpling Diplomacy",
        "quality": "lesser",
        "wrap": "Lunch is a lovely gesture and a poor substitute for a hearing. \"I got this wrong, and I'm sorry\" would have cost her one awkward minute, not a whole afternoon of carbs."
      }
    }
  }
}
$nodes$::jsonb, 205, false, false, NULL
FROM public.levels l WHERE l.id = 'C1'
ON CONFLICT (course, slug) DO NOTHING;

-- 206: Reading the Room (C1)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-reading-the-room', 'Reading the Room', '[]'::jsonb, true, $nodes$
{
  "start": "the_boardroom",
  "map": {
    "the_boardroom": {
      "art": "en/nl-reading-the-room/n1-boardroom.jpg",
      "segments": [
        "On the fourteenth floor the boardroom smelled of coffee and polished wood, and Amara, who had rehearsed the Halvorsen recovery plan in the shower, in the lift and, very briefly, in her sleep, took her seat at the foot of the long table with her dark-green notebook squared neatly in front of her.",
        "She ran through where things stood, as a pilot runs through a checklist. Greta had led the team for six years and left for Castellan Freight; since then Northlight's confidential figures had kept reaching Mr. Halvorsen, the biggest client of all. Only yesterday Inès had accused Jonas of the leak in front of the whole open-plan floor, and Jonas had sworn he would prove her wrong. And Farah, the regional director, who sat at the corner of the table with her reading glasses pushed up into her silver-streaked hair, was the only person in the room who knew what else Amara was carrying: the confidence that the company might be sold.",
        "The presentation went better than she had dared to hope. A revised delivery schedule, a named contact for Halvorsen, a credit that stung without drawing blood. Heads nodded. Ms. Varga, the chair, made a small, approving note. Behind the board the harbour glittered, and a container ship slid out to sea with enormous indifference."
      ],
      "next": "the_question"
    },
    "the_question": {
      "art": "en/nl-reading-the-room/n2-the-question.jpg",
      "segments": [
        "Then Dr. Brandt, the board's finance member, who had not nodded once, set down his pen with a click that echoed. \"It's a tidy plan,\" he said. \"Tidy plans make me nervous. I keep hearing rumours of a leak. Our largest client appears to know our numbers better than some of us do. So I'd like to know: is the plan tidy because the problem is?\"",
        "Nobody moved. Amara read the room the way a sailor reads water, not the surface but the pull beneath it. Brandt was not only asking about the leak. He was testing whether the new lead would flinch, or throw a colleague overboard to lighten her own boat. Ms. Varga watched without expression. And Farah, perfectly still, did not so much as lift her pen, which in Farah was a signal, and the signal said: your move, and don't hurry."
      ],
      "choice": {
        "prompt": "Amara takes a breath. She begins:",
        "options": [
          {
            "label": "\"With respect, Dr. Brandt, rumours are only rumours. The plan stands on its own merits, so perhaps we could stay with the agenda, which is what the board is here to approve this morning, and I think that is fair.\"",
            "goto": "b_cold_room",
            "clue": false
          },
          {
            "label": "\"It's a fair question, and I'd rather answer it than step around it. Some figures did reach the client that shouldn't have. Let me tell you what we know, what we don't, and what we're doing.\"",
            "goto": "a_the_facts",
            "clue": true
          },
          {
            "label": "\"Frankly, yes, there's been a leak, and I suspect someone on my team has been talking to Castellan. I expect to be able to give you a name before very long, I promise.\"",
            "goto": "b_cold_room",
            "clue": false
          }
        ]
      }
    },
    "a_the_facts": {
      "art": "en/nl-reading-the-room/n3-the-facts.jpg",
      "segments": [
        "She gave them the facts as plainly as she could, with no drumroll. Certain pricing figures had reached an outside party; the timing suggested the source was recent; a review of access to the shared drive had begun, led by IT, and was already turning up questions. \"What I won't do,\" she added, \"is dress up a guess as a finding.\"",
        "A faint stir ran along the table, and Ms. Varga's pen moved. Brandt, however, was not a man to be soothed by a straight answer. He leaned forward on his elbows and made his voice softer, which was how she knew it would be worse. \"Admirable. But you've said 'an outside party' and 'access to the drive' in the same breath. So let me ask it plainly. Is it someone on your team?\""
      ],
      "choice": {
        "prompt": "Every eye in the room is on her. She answers:",
        "options": [
          {
            "label": "\"I'd be very surprised. I'd vouch for every one of them personally, and I'd stake my own position on their honesty if I had to, because I know these people well and trust them.\"",
            "goto": "b_recovery",
            "clue": false
          },
          {
            "label": "\"I'm afraid I'm simply not able to say anything about that at all, Dr. Brandt. I'm sure you'll understand why I can't, and I hope the board will bear with me while the review runs its course.\"",
            "goto": "b_recovery",
            "clue": false
          },
          {
            "label": "\"I'm not going to speculate about individuals while we're still gathering facts. It wouldn't be fair to them, and it wouldn't be useful to you. You'll have the audit's findings in writing by Friday.\"",
            "goto": "a_the_demand",
            "clue": true
          }
        ]
      }
    },
    "a_the_demand": {
      "art": "en/nl-reading-the-room/n4-the-demand.jpg",
      "segments": [
        "Brandt held her gaze a beat longer than courtesy required, then sat back. Something like grudging respect crossed his face and did not stay long. \"Friday, then. But I'll tell you what I'd do in your position. Suspend access to the shared drive for the entire team until the audit is done. Cut everyone off, no exceptions. If it isn't them, it costs you nothing.\"",
        "It was a clever trap and a reasonable one, which is the dangerous kind. Refusing would sound like having something to hide; agreeing would freeze the Halvorsen recovery before it had begun, since every schedule she had just presented lived in that folder. Down the table Ms. Varga raised her eyes to see which way she would jump. And Amara felt, rather than saw, the smallest of nods from Farah. Hold."
      ],
      "choice": {
        "prompt": "Amara says:",
        "options": [
          {
            "label": "\"I'd advise against a blanket suspension, because it would stall the very plan you've just heard. May I suggest something narrower: an audit of every account with access to the drive, reported to this board by Friday.\"",
            "goto": "end_good",
            "clue": true
          },
          {
            "label": "\"Of course, whatever the board thinks best. We'll cut the whole team off the drive this afternoon, and I'll deal with the Halvorsen fallout as and when it comes, however bad it gets.\"",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "\"With respect, you're welcome to try. But if you freeze that drive, then you can explain to Mr. Halvorsen yourselves why his deliveries have stopped, because I certainly won't be doing it.\"",
            "goto": "end_ok",
            "clue": false
          }
        ]
      }
    },
    "b_cold_room": {
      "art": "en/nl-reading-the-room/n5-cold-room.jpg",
      "segments": [
        "It had not closed the question; it had only moved it somewhere louder. In a boardroom, a question refused or answered too freely does nothing but grow, and the silence that followed was the kind in which you can hear the ice settling in the water glasses.",
        "Dr. Brandt folded his hands. \"So the plan is tidy, but you can't or won't tell us how the figures got out. Is that where we are?\" Ms. Varga lifted her eyes from her notes. Farah still had not moved, but her stillness had changed temperature."
      ],
      "choice": {
        "prompt": "Amara has one chance to recover the room. She says:",
        "options": [
          {
            "label": "\"Perhaps that's best taken offline with Farah after the meeting. I wouldn't want to use up the board's time with it this morning, when there is so much else on the agenda.\"",
            "goto": "b_recovery",
            "clue": false
          },
          {
            "label": "\"I'm afraid I really can't say any more than that, and I do apologise. I know it isn't what you were hoping to hear from me, and I wish I had more to offer.\"",
            "goto": "b_recovery",
            "clue": false
          },
          {
            "label": "\"That's a fair summary, and I'm sorry for the sidestep. Here is the short, true version: figures reached the client that shouldn't have, and we don't yet know how.\"",
            "goto": "b_recovery",
            "clue": true
          }
        ]
      }
    },
    "b_recovery": {
      "art": "en/nl-reading-the-room/n6-recovery.jpg",
      "segments": [
        "Ms. Varga, who had so far said very little, laid down her pen. \"Let's draw a line under this and be practical,\" she said. \"Dr. Brandt will want a review, and I'd rather it was done properly than done loudly. What do you need from this board?\"",
        "It was a lifeline, and Amara knew it, and it was possible to fumble it in more than one direction."
      ],
      "choice": {
        "prompt": "Amara says:",
        "options": [
          {
            "label": "\"I'm so sorry, truly, once again, for all of this. I should have handled the question better, and I'll do whatever the board wants, however long it takes, whatever it costs me.\"",
            "goto": "end_lesser",
            "clue": false
          },
          {
            "label": "\"One week, and the freedom to run the review properly. If I can report to this board in writing by Friday, you'll have a clear account of what happened and what we're changing.\"",
            "goto": "end_ok",
            "clue": true
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-reading-the-room/n7-good.jpg",
      "segments": [
        "Ms. Varga looked at Brandt, and Brandt, to his credit, laughed shortly through his nose. \"A narrower scope and a hard date. Fine. Friday.\" The board approved the plan, the audit and the deadline in under three minutes, which in that room amounted to a standing ovation.",
        "Afterwards, in the corridor, Farah fell into step beside her and said, without moving her lips much, \"That was well held. You answered every question you could, and you didn't answer the one you shouldn't.\" From Farah, it was the equivalent of a bouquet.",
        "Yusuf was waiting by the lifts with his usual grin and an unlabelled mug, the grin noticeably dimmed. \"I wasn't going to interrupt,\" he said, \"but you ought to hear it before Friday. I've been through the access log. There's an account in it that shouldn't exist.\""
      ],
      "ending": {
        "id": "well-held",
        "title": "Well Held",
        "quality": "good",
        "wrap": "Saying what you know, declining to guess, and offering a narrower alternative held both the board and the team: \"I'm not going to speculate about individuals while we're still gathering facts.\""
      }
    },
    "end_ok": {
      "art": "en/nl-reading-the-room/n8-ok.jpg",
      "segments": [
        "However the last exchange had gone, the board approved the plan, with strings. The review would proceed, but Farah's office would countersign every report, and the shared drive would stay locked to the team until the audit was finished. It was a decision, if not a triumph, and Amara noted in her green notebook that the room had been managed rather than won.",
        "In the corridor Farah said only, \"Next time, choose your ground sooner,\" and gave a small nod that could be read as encouragement by anyone who wanted to.",
        "Yusuf was lurking by the lifts with his mug, looking like a man trying to be casual with a secret. \"Sorry, I know the timing's awful,\" he murmured. \"But I've been through the log, and there's an account in it that shouldn't exist.\""
      ],
      "ending": {
        "id": "strings-attached",
        "title": "Strings Attached",
        "quality": "ok",
        "wrap": "The plan survived, though the board wrote the terms. Choosing your ground early, and offering \"something narrower\" instead of giving way or pushing back, is how you keep the terms yours."
      }
    },
    "end_lesser": {
      "art": "en/nl-reading-the-room/n9-lesser.jpg",
      "segments": [
        "Amara apologised a third time, then a fourth. By the fifth, Ms. Varga was looking at her with the soft pity usually reserved for lost umbrellas, and Dr. Brandt had begun, quietly, to doodle. Farah slid a glass of water an inch towards her, the way one offers a drink to someone who has been talking for too long.",
        "The board approved the plan in the end, mostly out of kindness, and asked her to come back on Friday with something firmer than regret.",
        "Yusuf caught her at the lift. \"You look like you've been through a tumble dryer,\" he said, kindly. Then the grin faded. \"Before Friday: I've been through the log, and there's an account in it that shouldn't exist.\""
      ],
      "ending": {
        "id": "sorry-sorry-sorry",
        "title": "Sorry, Sorry, Sorry",
        "quality": "lesser",
        "wrap": "An apology is a tool, not a plan. Say it once, then ask clearly for what you need: \"One week, and the freedom to run the review properly.\""
      }
    }
  }
}
$nodes$::jsonb, 206, false, false, NULL
FROM public.levels l WHERE l.id = 'C1'
ON CONFLICT (course, slug) DO NOTHING;

-- 207: Off the Record (C1)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-off-the-record', 'Off the Record', '[]'::jsonb, true, $nodes$
{
  "start": "the_log",
  "map": {
    "the_log": {
      "art": "en/nl-off-the-record/n1-log.jpg",
      "segments": [
        "The log was nothing but a column of timestamps, and Amara read it three times, the way you reread a sentence that changes its meaning halfway through.",
        "Every night at 02:14, an account that should have been closed three weeks ago opened the team folder and collected whatever was new. It was Greta's: the woman who had led this team for six years, left for Castellan Freight in a hurry, and whose glass-walled corner Amara now sat in, her own old desk standing empty across the floor.",
        "It explained a great deal and excused nothing yet. A client quoting Northlight's price floor back at them. A director saying that if the leak was on Amara's team, it was her problem. Inès accusing Jonas in front of everyone, and Jonas promising, very quietly, to prove it wasn't him. And through it all, Farah's secret, carried like a cup filled to the brim: Northlight might be sold.",
        "Yusuf had found the line at the bottom of the log and then said nothing for nearly a minute, which was how she knew it mattered. Amara forwarded it to no one. She sent one message instead: 'Café on Harbour Street, five o'clock? Just us.' Greta replied within the minute. 'I'll be there.' A shade too quick, as though she had been waiting."
      ],
      "next": "the_cafe"
    },
    "the_cafe": {
      "art": "en/nl-off-the-record/n2-cafe.jpg",
      "segments": [
        "The café sat two streets back from the water, far enough from Northlight that nobody would wander in wearing a lanyard and a curious eyebrow. Greta had taken the table at the back. She still had her trench coat on, the way people do when they want the option of leaving early, and both hands were wrapped around a cup she hadn't touched.",
        "She looked tired, and not the polished kind of tired Amara remembered from budget season. This was the tiredness of someone who has rehearsed a conversation for three weeks and cannot remember the first line.",
        "'You wanted to see me,' Greta said. 'I assumed it wasn't about the weather.'",
        "Amara set her dark-green notebook on the table, unopened. The next ten seconds would decide whether she got an explanation or a closed door."
      ],
      "choice": {
        "prompt": "How does Amara begin?",
        "options": [
          {
            "label": "\"I know about the sync, Greta. Your account has been pulling our files every night, and Halvorsen knew our floor. I want an explanation, and then we'll talk about what happens to you.\"",
            "goto": "b_bristle",
            "clue": false
          },
          {
            "label": "\"I'm not here to put you on trial. There are a few facts I'd like to lay out, and then I'd very much like to hear how it looks from your side.\"",
            "goto": "a_confession",
            "clue": true
          },
          {
            "label": "\"It's good to see you. Tell me everything about Castellan: how are you settling in, and is the commute any better?\"",
            "goto": "b_bristle",
            "clue": false
          }
        ]
      }
    },
    "a_confession": {
      "art": "en/nl-off-the-record/n3-confession.jpg",
      "segments": [
        "Something in Greta's shoulders let go. 'Thank you,' she said. 'You could have walked in with a printout and a speech. I'd have deserved it, and I'd have heard nothing.' She turned the cup a quarter-turn. 'My laptop never stopped syncing the team folder. By the second week I knew exactly what it was, and I let it run. I told myself I was only keeping an eye on my old team. You don't resign from six years in a morning.'",
        "Then, like someone lifting something heavy: 'There was a dinner with Halvorsen. Three courses and a very good red. He asked, in that offhand way of his, where the floor sat on the renewal, and I gave him the figure. Not as a plan. Carelessly, the way you'd hand a spare key to someone who asked nicely.'",
        "She looked up. 'You should also know that Castellan, my new employer, is the company buying yours. I wasn't meant to know that either.' 'I'm not in a position to comment on that,' Amara said, evenly, and Greta very nearly smiled. It was Farah's sentence, and she knew whose."
      ],
      "choice": {
        "prompt": "Greta waits. What does Amara say she needs?",
        "options": [
          {
            "label": "\"Honestly, Greta, let's keep this between the two of us. Close the account tonight, I'll say nothing to Farah or anyone else, and nobody has to feel embarrassed about any of it.\"",
            "goto": "b_jonas",
            "clue": false
          },
          {
            "label": "\"Then I think the leadership should hear it in your own words, at the next meeting, and I'll make sure the whole office understands exactly how this happened and whose doing it was.\"",
            "goto": "b_jonas",
            "clue": false
          },
          {
            "label": "\"What matters now is the consequence: one figure cost us a client's trust. I need the sync cut tonight and the files wiped, and I'll tell Farah myself, plainly, without making a spectacle of you.\"",
            "goto": "a_jonas",
            "clue": true
          }
        ]
      }
    },
    "a_jonas": {
      "art": "en/nl-off-the-record/n4-glass-room.jpg",
      "segments": [
        "Greta agreed before the coffee went cold. She would cut the sync that night, delete what she held, and write down every word she remembered from that dinner. Yusuf would close the account by midnight, and Farah would hear it all from Amara in the morning: no ambush, no audience. They shook hands at the door, and neither mentioned that Greta's eyes were wet.",
        "It was nearly seven when Amara reached the fourteenth floor. The cranes had turned into black paper cut-outs against the dusk. Jonas was still at his desk, arms crossed over a dark screen, and the dry half-smile arrived a moment late, like a man checking whether it was still allowed.",
        "'You look like someone with news,' he said. 'It wasn't you,' Amara said. 'It was never you.' Something moved in his face and was put back in order. 'Well,' he said. 'That's a strange thing to feel relieved and insulted about at the same time.'",
        "She had rehearsed a speech on the stairs, and it had deserted her. What was left was a plain truth, and a man who deserved better than the way she'd looked at him for a week."
      ],
      "choice": {
        "prompt": "What does Amara say to Jonas?",
        "options": [
          {
            "label": "\"I owe you an apology, and a plain one. I suspected you without asking, and I let it show. You needn't explain the late calls, but I'd rather hear it from you than guess.\"",
            "goto": "end_good",
            "clue": true
          },
          {
            "label": "\"Sorry about the misunderstanding, truly. Water under the bridge, yes? Now, about those late calls and that lanyard of yours, what exactly were they, if you don't mind my asking?\"",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "\"I'm sorry, but in fairness, with the late calls and that lanyard, you hardly made it difficult for anyone to suspect you. Anyone would have wondered, frankly, in my position.\"",
            "goto": "end_ok",
            "clue": false
          }
        ]
      }
    },
    "b_bristle": {
      "art": "en/nl-off-the-record/n5-bristle.jpg",
      "segments": [
        "Something between them turned brittle. Greta set her cup down with a small, exact click, glanced at the notebook, then out at the rain-smeared window, and when she spoke it was in her budget-meeting voice, the one that gave nothing away.",
        "'You've found something,' she said. 'So say it, Amara. Say what you think I did.' She did not raise her voice; she never had needed to. But her hand had found the strap of her bag, and Amara understood that the next sentence would either keep Greta at the table or send her out of the door, and with her the only complete account of what had happened."
      ],
      "choice": {
        "prompt": "Amara draws a breath and says:",
        "options": [
          {
            "label": "\"Let me start again, because I came at this badly. Your account has synced our team folder every night since you left. How the price floor reached Halvorsen, I'd rather hear from you.\"",
            "goto": "b_jonas",
            "clue": true
          },
          {
            "label": "\"Fine. You've been leaking to Halvorsen, you've cost us his trust, and I'm taking all of it straight to Farah and the entire leadership team, tonight, exactly as it stands.\"",
            "goto": "b_jonas",
            "clue": false
          },
          {
            "label": "\"I think we're both tired, Greta. Let's say no more about it, and I'll ask Yusuf to close the account quietly, and we'll carry on as if nothing had happened at all.\"",
            "goto": "b_jonas",
            "clue": false
          }
        ]
      }
    },
    "b_jonas": {
      "art": "en/nl-off-the-record/n6-empty-floor.jpg",
      "segments": [
        "In the end Greta gave it up, though less gracefully than Amara would have liked: a laptop that had never stopped syncing, a dinner with Halvorsen, one figure let slip over dessert, and the news that Castellan, her own new employer, was the company buying Northlight. 'I'm not in a position to comment on that,' Amara had said, and left it there. By midnight the account would be closed.",
        "It was nearly seven when she reached the fourteenth floor. The harbour lights were coming on, and the cranes had turned into black paper cut-outs. Jonas was still at his desk, arms crossed over a dark screen, and the dry half-smile arrived a moment late, like a man checking whether it was still allowed.",
        "'You look like someone with news,' he said. 'It wasn't you,' Amara said. 'It was never you.' Something moved in his face and was put back in order. 'Well,' he said. 'That's a strange thing to feel relieved and insulted about at the same time.'",
        "She had rehearsed a speech on the stairs, and it had deserted her. What was left was a plain truth, and a man who deserved better than the way she'd looked at him for a week."
      ],
      "choice": {
        "prompt": "What does Amara say to Jonas?",
        "options": [
          {
            "label": "\"Jonas, it wasn't you, and that's that. Let's draw a line under it and move on. I need you sharp for tomorrow, so let's not dwell on any of this tonight.\"",
            "goto": "end_lesser",
            "clue": false
          },
          {
            "label": "\"I was wrong about you, and I'm sorry. You needn't explain, but if there's something you've been carrying alone, I'm listening, and it stays with me.\"",
            "goto": "end_ok",
            "clue": true
          },
          {
            "label": "\"Look, it turns out it had nothing to do with you. Pity you didn't simply say where those late calls were coming from, though. It would have saved us all a week.\"",
            "goto": "end_lesser",
            "clue": false
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-off-the-record/n7-truce.jpg",
      "segments": [
        "'Castellan,' Jonas said after a while, as if tasting the word. 'Since March. I was sulking, a recruiter flattered me, and it ran to four interviews. The late calls, the lanyard: all true. I should have told you before Inès said it for me.' He rubbed his jaw. 'And I'm sorry. I took the job going elsewhere out on your first month, and that wasn't fair.'",
        "'Nobody hears it from me,' Amara said. 'What you do next is yours.' He nodded slowly. 'I haven't answered them. I'm not sure I want to. I'll tell you before I tell them.'",
        "Her phone buzzed. Farah. 'Seven tomorrow, my office, for the account. And the team at eight. The sale to Castellan will be announced tomorrow, and I'd rather they heard it from us.' Jonas, who had caught enough of the call, said 'Castellan,' laughed until he had to sit down, and added, 'Of course. The company I've been interviewing with is buying the one I'm sitting in.'",
        "A text from Yusuf arrived a minute later: 'Account closed. Also, there is cake.'"
      ],
      "ending": {
        "id": "heard-it-from-you",
        "title": "Heard It From You",
        "quality": "good",
        "wrap": "Stating the facts and the consequence, without blame, kept two people's dignity intact, and the same calm brought Jonas's truth into the open. 'I'd rather hear it from you than guess' is a sentence worth keeping."
      }
    },
    "end_ok": {
      "art": "en/nl-off-the-record/n8-awkward-truce.jpg",
      "segments": [
        "It was not quite the evening Amara had scripted. Greta's account was closed by midnight, the files wiped and the dinner written down at last, though some of it had been done gracefully and some with a clatter, and it was the clatter she kept hearing.",
        "Jonas told her anyway. Castellan, since March, four interviews, bruised pride and a recruiter's flattery. He said it with his arms crossed and his eyes on the window, and when he had finished there was a silence in which neither knew who should apologise next. 'Thank you for telling me,' she said at last. 'I wish I'd gone about it better.' 'Yes,' he said. 'So do I.' And then, because he was Jonas: 'On the bright side, nobody's been sacked.'",
        "Her phone buzzed with Farah's name. 'Seven tomorrow, my office. And the team at eight: the sale to Castellan will be announced tomorrow, and I want them to hear it from us.' Jonas had caught enough of the call to repeat, 'Castellan?' in the flat voice of a man whose last three months had just been rearranged. They would mend this, Amara thought. It would only take longer, and more coffee, than it might have."
      ],
      "ending": {
        "id": "a-crooked-apology",
        "title": "A Crooked Apology",
        "quality": "ok",
        "wrap": "The truth came out and the repair began, but a gentler opening would have spared you a rockier evening. 'I wish I'd gone about it better' is a good sentence to carry into the next conversation."
      }
    },
    "end_lesser": {
      "art": "en/nl-off-the-record/n9-closed-door.jpg",
      "segments": [
        "Jonas received the sentence the way a wall receives a ball. 'Noted,' he said, and turned back to his dark screen, and a conversation that might have been a door closed to the width of a letterbox. He was perfectly courteous, in the careful way of someone carrying a full cup across a room.",
        "Greta's account was closed by midnight. At nine that evening, as Amara was leaving, Farah's message came through: 'Team at eight tomorrow. The sale to Castellan will be announced tomorrow, and I'd like them to hear it from us.' Amara read it twice. Jonas, glancing up, saw that her face did not change at all.",
        "'You knew,' he said, not unkindly. 'I was asked not to say.' He nodded. 'That's fair. It's also the first honest thing anyone's told me all week.' He picked up his jacket, lingered a second as though he might say more, and went.",
        "The cranes went on turning. Tomorrow, she thought, there would be a great deal to mend, and she had better begin with a sentence that started with 'sorry' and did not end with 'but'."
      ],
      "ending": {
        "id": "the-letterbox",
        "title": "The Letterbox",
        "quality": "lesser",
        "wrap": "Brushing past the apology, or answering it with a defence, kept the door shut. 'I was wrong about you, and I'm sorry' opens it, and it is never too late to say it."
      }
    }
  }
}
$nodes$::jsonb, 207, false, false, NULL
FROM public.levels l WHERE l.id = 'C1'
ON CONFLICT (course, slug) DO NOTHING;

-- 208: The Offer (C1)
INSERT INTO public.stories (course, level_id, slug, title, segments, branching, nodes, sort_order, needs_review, published, published_at)
SELECT 'en', l.id, 'nl-the-offer', 'The Offer', '[]'::jsonb, true, $nodes$
{
  "start": "the_announcement",
  "map": {
    "the_announcement": {
      "art": "en/nl-the-offer/n1-announcement.jpg",
      "segments": [
        "At nine o'clock the fourteenth floor went quiet, the way a theatre does a second before the curtain. Farah stood at the front with her reading glasses pushed up into her silver-streaked hair and said, without preamble, that Northlight had agreed to be acquired by Castellan Freight.",
        "Amara had carried that sentence around for weeks like a stone in her shoe, and now she watched the room take it in. Theo's mouth fell open. Inès's eyebrow rose and stayed there. Jonas gave Amara the smallest shrug across the open-plan floor, a truce.",
        "It had been a long road to this room: the late Halvorsen shipment, the leaked price floor, a leak that turned out to be an old account nobody had closed, and Amara's own wobbling first season as lead. Even Mr. Halvorsen had come, in his heavy navy overcoat, because Castellan had invited its biggest clients.",
        "He found her afterwards in the crush of coffee cups. 'I don't care who owns the building,' he said, with a frown that nearly became a smile. 'I care who answers the telephone when my freight is late. Last month that was you and your people. Remember it.' Then he was gone, and in his place stood a tall woman in a charcoal coat. 'Ms. Rennick, Castellan integration,' she said. 'Could I borrow twenty minutes? It may be to your advantage.'"
      ],
      "next": "the_offer_room"
    },
    "the_offer_room": {
      "art": "en/nl-the-offer/n2-offer-room.jpg",
      "segments": [
        "The glass meeting room on the corner had the best view on the floor: cranes, a ferry sliding out under a pewter sky, the whole harbour laid out like a promise. Ms. Rennick stood at the window, as people do when they have rehearsed something and want it not to show.",
        "'Castellan is creating a Northern Corridor desk at headquarters,' she said. 'It needs a head. We'd like it to be you: two grades above where you are now, a salary to match, and a seat where the corridor's routes are decided. Greta put your name forward before she had found the canteen.'",
        "Amara felt the pleasant dizziness of being wanted. Then the next sentence arrived, so smoothly that it was easy to miss. 'Your present team will be absorbed into our regional groups, following the usual review. We would need your answer by Friday.' Nobody had said a word about three particular people. The sentence had been built so that nobody needed to."
      ],
      "choice": {
        "prompt": "Amara answers:",
        "options": [
          {
            "label": "\"That's very generous, truly, but I won't leave my team behind. So the answer will have to be no, and I'm sorry to give it so quickly, but I'd rather be honest at once.\"",
            "goto": "b_morning_after",
            "clue": false
          },
          {
            "label": "\"I'm honoured. Before I answer, I'd like to understand what 'absorbed' would mean for the three people I'd vouch for. May I give you my answer on Friday?\"",
            "goto": "a_thursday",
            "clue": true
          }
        ]
      }
    },
    "a_thursday": {
      "art": "en/nl-the-offer/n3-thursday.jpg",
      "segments": [
        "By Thursday evening the floor had thinned to its last few lamps. Amara sat in Greta's old glass corner with the offer in her notebook and the harbour going violet beyond the window, no clearer in her mind than before.",
        "Farah's message had arrived at six: 'Rennick told me. Don't be dazzled by the title. What Castellan needs is for Halvorsen to stay and the Corridor to run calmly. Those are things your team does.' It sounded like encouragement, Amara reflected, and was really a map.",
        "'Light's on late,' said a dry voice at the door. Jonas leaned on the frame and, unusually, made no joke. 'They offered you something, didn't they? Whatever it is, don't turn it down for our sake. I spent most of last spring learning what resentment does to a person, and it's a poor use of a year.'",
        "He was waiting, not quite looking at her. She could say more than she should, or less than she owed him, or simply say no and make the question go away."
      ],
      "choice": {
        "prompt": "Amara says:",
        "options": [
          {
            "label": "\"There is an offer. I haven't answered, and I won't decide for you or behind your back. Whatever I say on Friday, you'll hear it from me first, and straight.\"",
            "goto": "a_counter",
            "clue": true
          },
          {
            "label": "\"Honestly, Jonas, it's already decided. I'm saying no, so none of you need to worry about a thing. Consider it settled, and let's all get back to work on the Halvorsen files.\"",
            "goto": "b_the_team",
            "clue": false
          }
        ]
      }
    },
    "a_counter": {
      "art": "en/nl-the-offer/n4-counter.jpg",
      "segments": [
        "On Friday the glass room was exactly as she remembered it, down to the ferry on the water, but Ms. Rennick had brought a folder this time, and she kept squaring its corners against the table.",
        "'Let me be direct,' she said. 'Castellan does not move teams. It reorganises them. That is policy.' She paused. 'Mr. Halvorsen telephoned my director at eight this morning. Not a gentle call. The gist was that his freight goes where Amara's people are. I mention it only so we both know what the table looks like.'",
        "Amara did not smile. The subtext lay there like a coat thrown over a chair: the policy was real, and so was the pressure on it, and Ms. Rennick had just told her which would give. Everything depended on the half-second of silence that followed."
      ],
      "choice": {
        "prompt": "Amara says:",
        "options": [
          {
            "label": "\"I'm grateful, but policy is policy, and I won't go without my people. I'll have to say no, and thank you for thinking of me. I mean that, genuinely, Ms. Rennick.\"",
            "goto": "end_ok",
            "clue": false
          },
          {
            "label": "\"Wonderful, then it's a yes. Send the papers over, and I'll sort out the team afterwards. I'll message them tonight with the good news, and we'll celebrate properly.\"",
            "goto": "end_lesser",
            "clue": false
          },
          {
            "label": "\"Then let me propose something that serves us both. I'd say yes if the four of us came across together as the Corridor desk for a year, and I'd tell my team myself, today.\"",
            "goto": "end_good",
            "clue": true
          }
        ]
      }
    },
    "b_morning_after": {
      "art": "en/nl-the-offer/n5-morning-after.jpg",
      "segments": [
        "Ms. Rennick had taken the refusal with perfect courtesy, which was somehow worse than a protest. 'Of course,' she had said. 'The offer stays open until Friday, should you wish to reconsider.' Amara had walked out feeling noble, and by the following morning she was no longer sure she felt anything of the kind.",
        "Farah called her in and closed the door. 'I heard,' she said. 'You said no before Rennick had finished her sentence.' She took off her glasses and folded them. 'A refusal like that is a gift to them. They will assume that loyalty is the whole of what you are worth, and plan accordingly. They would very likely have paid for what you didn't ask for.'"
      ],
      "choice": {
        "prompt": "Amara replies:",
        "options": [
          {
            "label": "\"It was the loyal thing to do, and I'd do it again. I'm not going to haggle over my own team as if they were freight, Farah, whatever it costs me.\"",
            "goto": "b_the_team",
            "clue": false
          },
          {
            "label": "\"You're right, I answered too quickly. Could you help me ask Ms. Rennick for another conversation, one where I put the team's value on the table?\"",
            "goto": "a_counter",
            "clue": true
          }
        ]
      }
    },
    "b_the_team": {
      "art": "en/nl-the-offer/n6-the-team.jpg",
      "segments": [
        "Word travelled the way it always does on a glass floor, which is to say instantly and with improvements. By Friday afternoon everyone knew that Amara had turned Castellan down, and the team had gathered at her door in the unmistakable posture of people who have been discussing you.",
        "Theo spoke first, wide-eyed. 'Is it because of us?' Inès, who had no interest in being spared anything, said, 'Did anyone consider asking what we wanted before you decided it for us?' And Jonas, from the back, dry as toast: 'Don't mind her. She's being noble. It's very tiring to watch.' Under the jokes lay something much less comfortable, and all three of them were waiting.",
        "The truth was that she had answered faster than she had thought, and none of them had had a say in a decision that was partly theirs."
      ],
      "choice": {
        "prompt": "Amara says:",
        "options": [
          {
            "label": "\"Yes, I answered too fast, and I decided something partly yours without asking you. I'm sorry. Here is everything I know, and now I'd like to hear what you would have wanted.\"",
            "goto": "end_ok",
            "clue": true
          },
          {
            "label": "\"Fine. You want decisive? Watch.\" She picks up the phone and tells Ms. Rennick, in front of all three of them, that she has changed her mind and will take the job after all.",
            "goto": "end_lesser",
            "clue": false
          }
        ]
      }
    },
    "end_good": {
      "art": "en/nl-the-offer/n7-good-close.jpg",
      "segments": [
        "Ms. Rennick studied her for a long moment, and then did what Amara had been hoping for: she uncapped her pen. 'I can't promise four permanent seats,' she said. 'I can offer the four of you as a single desk for twelve months, a review in the summer, and one of you at my right hand from the first day. I assume Jonas. The panel who interviewed him called him sharp, sardonic and wasted. I rather liked the sardonic.'",
        "Amara told them at four, all four standing because there were not enough chairs. She said what was settled and what was not, and dressed up neither. Theo looked as if he might cry and cheer at once. Inès asked for the terms in writing, and was delighted to hear they were on their way. Jonas said nothing for a while. Then the half-smile arrived, slowly. 'You asked for us. All of us. Nobody does that.' 'Somebody had to,' said Amara.",
        "Yusuf appeared with a mug that said nothing and announced that the Corridor desk's access permissions were already his favourite problem. Farah, passing the glass, raised two fingers in salute. And before the day was out, a card arrived in heavy ink: 'Straight talk, as promised. I stay. H.'",
        "Across the floor, her old desk sat empty, and she found she no longer minded. The new job was bigger than the last, and she was not carrying it alone."
      ],
      "ending": {
        "id": "the-third-way",
        "title": "The Third Way",
        "quality": "good",
        "wrap": "She treated 'policy' as an opening position rather than a wall, asked for what the whole team needed, and told them herself, plainly. 'I'd say yes if the four of us came across together' is a sentence worth keeping."
      }
    },
    "end_ok": {
      "art": "en/nl-the-offer/n8-staying.jpg",
      "segments": [
        "In the end, Amara stayed where she was. Ms. Rennick's face did something polite and unreadable: not disappointment, exactly, but the look of someone who had prepared a further move and would not now need it. A month later the Corridor desk went to a stranger from Castellan's headquarters, and the Halvorsen account stayed calm anyway, because the team stayed. Which was, Farah observed over coffee, precisely what Castellan had hoped to buy, and had received for nothing.",
        "The team took it with a mixture of gratitude and mild exasperation. Theo thanked her twice. Inès asked, reasonably, what Castellan might have offered for them. Jonas, who had spent a spring learning what resentment does to a person, said only, 'I'm touched, and slightly appalled. Next time, ask first.' She promised that she would."
      ],
      "ending": {
        "id": "too-quick-a-no",
        "title": "Too Quick a No",
        "quality": "ok",
        "wrap": "Loyalty was a fine instinct, but answering before she had asked what was possible left value on the table. 'Before I answer, I'd like to understand what 'absorbed' would mean' would have bought her time."
      }
    },
    "end_lesser": {
      "art": "en/nl-the-offer/n9-the-message.jpg",
      "segments": [
        "The yes, once it came, came fast, and the news after it came faster. That evening, from the lift, Amara sent the team a message: 'Big news!! Corridor desk at HQ, I start in six weeks, fab. Details to follow. x' She was rather pleased with the 'x'.",
        "Theo replied within a minute with seven exclamation marks, and ninety seconds later with: 'Wait. What about us?' Inès wrote: 'Is that the entire announcement?' Jonas wrote nothing at all, which was worse, and in the morning he appeared at her door with two coffees and the expression of a man who has decided to be kind on purpose. 'Congratulations, I mean it,' he said. 'But I'd have preferred to hear it in a room.'",
        "She told them properly that afternoon, with what she knew and what she did not. The review would take six weeks, and whatever it said, the four of them agreed to face it together. It was not the speech she would have chosen to begin with, but it was a good deal better than the message, and nobody let her forget the 'x'."
      ],
      "ending": {
        "id": "the-x-at-the-end",
        "title": "The X at the End",
        "quality": "lesser",
        "wrap": "Saying yes before asking, and telling the team by message, left the people who mattered finding out like everyone else. In person, and first, is how news like this should travel."
      }
    }
  }
}
$nodes$::jsonb, 208, false, false, NULL
FROM public.levels l WHERE l.id = 'C1'
ON CONFLICT (course, slug) DO NOTHING;

