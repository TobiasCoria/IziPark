import * as Speech from "expo-speech";
import { VoiceQuality } from "expo-speech";
import type { Voice } from "expo-speech";

export const COPILOT_SPEECH_VOICE_KEY = "izipark:copilot:android-speech-voice";
export const COPILOT_VOICE_PREFERENCE_KEY = "izipark:copilot:brief-voice";
export const COPILOT_SPEECH_VOLUME = 0.85;

export async function getAndroidSpanishVoices(): Promise<Voice[]> {
  const voices = await Speech.getAvailableVoicesAsync();
  return voices.filter((voice) => /^es(?:[-_]|$)/i.test(voice.language));
}

export function getDefaultAndroidSpanishVoice(voices: Voice[]) {
  return (
    voices.find(
      (voice) =>
        /^es[-_]AR$/i.test(voice.language) &&
        voice.quality === VoiceQuality.Enhanced,
    ) ??
    voices.find((voice) => voice.quality === VoiceQuality.Enhanced) ??
    voices.find((voice) => /^es[-_]AR$/i.test(voice.language)) ??
    voices[0]
  );
}

export function getSpanishVoiceLocaleLabel(language: string) {
  const locale = language.replace("_", "-").toLowerCase();
  if (locale === "es-ar") return "Español · Argentina";
  if (locale === "es-mx") return "Español · México";
  if (locale === "es-es") return "Español · España";
  if (locale === "es-us") return "Español · Estados Unidos";
  return "Español";
}
