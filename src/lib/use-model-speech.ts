import { useCallback, useEffect, useRef } from "react";
import { track } from "./analytics";
import { voicePlayback } from "./voice-playback";
import { localeForCourse, type Course } from "@/data/course-meta";
import { authHeaders } from "./auth-headers";
import { canSpeak, speak } from "./speech";
import { voiceFor, voiceForStep } from "./voice-prefs";

/** The existing /api/tts voice (the learner's chosen Alphonso voice) for `text`, as an audio blob. Throws on failure. */
export async function fetchModelSpeech(
  text: string,
  course: Course,
  /** A journey step's own default voice (used only when the learner has chosen none); absent for everything else. */
  defaultVoice?: string | null,
): Promise<Blob> {
  const voice = defaultVoice
    ? await voiceForStep("alphonso", course, defaultVoice)
    : await voiceFor("alphonso", course);
  const resp = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ text, course, voice }),
  });
  if (!resp.ok) throw new Error("tts");
  return resp.blob();
}

/**
 * Plays a model pronunciation: the existing /api/tts voice (the learner's chosen Alphonso voice) on the app's one
 * persistent audio element, and the device voice when that is unavailable or the browser refuses to play it, so a miss
 * always teaches something audible when the device can speak at all. It returns once the clip has started loading, not
 * when it ends.
 */
export function useModelSpeech(
  course: Course,
  /** Told when the model starts and when it has finished, so a screen can keep its microphone closed under it. */
  onSpeaking?: (speaking: boolean) => void,
) {
  const run = useRef(0);
  const speakingRef = useRef(onSpeaking);
  speakingRef.current = onSpeaking;
  useEffect(
    () => () => {
      // Leaving the screen stops its voice.
      run.current += 1;
      voicePlayback().stop();
    },
    [],
  );
  return useCallback(
    async (text: string) => {
      const playback = voicePlayback();
      const mine = ++run.current;
      playback.stop();
      // Inside the tap that asked for it, so the element may play after the fetch below.
      playback.unlock();
      const device = () => {
        if (mine === run.current && canSpeak()) {
          speak(text, localeForCourse(course));
          // The device voice reports no end; give a word its time, then let the screen listen.
          setTimeout(() => {
            if (mine === run.current) speakingRef.current?.(false);
          }, 1800);
        } else if (mine === run.current) speakingRef.current?.(false);
      };
      speakingRef.current?.(true);
      try {
        const blob = await fetchModelSpeech(text, course);
        if (mine !== run.current) return;
        void playback.play(blob).then((outcome) => {
          if (outcome.result !== "blocked" && outcome.result !== "error") {
            if (mine === run.current) speakingRef.current?.(false);
            return;
          }
          void track("voice_playback_failed", {
            surface: "model_speech",
            reason: outcome.result === "blocked" ? "play_blocked" : "play_error",
            error_kind: outcome.errorName,
          });
          device();
        });
      } catch {
        device();
      }
    },
    [course],
  );
}
