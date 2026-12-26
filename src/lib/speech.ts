import { create } from "zustand";
import { toast } from "sonner";
import { useSettings } from "@/stores/settings";
import { useProviders } from "@/stores/registry";
import { request, errorText } from "./api";
import { refreshUsage } from "@/stores/runtime";
import { speechPhrases } from "./speechText";
import { getSpeechVoiceLabel, SYSTEM_SPEECH_VOICE } from "../../shared/speech-voices";

interface Narration {
  replyId?: string;
  status: "idle" | "loading" | "playing" | "paused" | "ended";
  voice: string;
  part: number;
  count: number;
  position: number;
  duration: number;
  rate: number;
  file?: Blob;
}
const empty: Narration = {
  status: "idle",
  voice: "",
  part: 0,
  count: 0,
  position: 0,
  duration: 0,
  rate: 1,
};
export const useNarration = create<Narration>(() => empty);
type Session = {
  stop: () => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  rate: (value: number) => void;
  changePart: (offset: number) => void;
};
let current: Session | undefined;
export function stopSpeech() {
  current?.stop();
}
export const playback = {
  toggle: () => current?.toggle(),
  seek: (seconds: number) => current?.seek(seconds),
  speed: (rate: number) => current?.rate(rate),
  move: (offset: number) => current?.changePart(offset),
};
export function narrate(replyId: string, text: string) {
  return speak(text, () => {}, replyId);
}

// Each playback owns its requests and URLs. Switching threads or starting another
// voice cancels the old playback before a late audio event can change the player.
export function speak(text: string, done: () => void, replyId?: string) {
  stopSpeech();
  const s = useSettings.getState();
  const parts = speechPhrases(text, s.speechSkipCode);
  if (!parts.length) {
    toast("没有可朗读的正文");
    done();
    return;
  }
  const browser = s.ttsEngine === "browser";
  if (browser && !window.speechSynthesis) {
    toast.error("浏览器朗读不可用，请切换为云端音色");
    done();
    return;
  }
  const voice = browser
    ? speechSynthesis.getVoices().find((v) => v.voiceURI === s.speechVoice)
    : undefined;
  const label = browser
    ? voice?.name || "系统语音"
    : getSpeechVoiceLabel(
        s.cloudVoice === SYSTEM_SPEECH_VOICE
          ? useProviders.getState().facilities.speech.voice
          : s.cloudVoice,
      );
  const cache = new Map<number, Blob>();
  let pending: AbortController | undefined;
  let audio: HTMLAudioElement | undefined;
  let part = 0;
  let rate = s.speechRate;
  let generation = 0;
  const emit = (update: Partial<Narration>) => useNarration.setState(update);
  emit({
    ...empty,
    replyId,
    status: "loading",
    voice: label || "云端语音",
    rate,
    count: parts.length,
    file: undefined,
  });
  function release() {
    generation++;
    pending?.abort();
    pending = undefined;
    if (audio) {
      audio.onplaying =
        audio.onended =
        audio.onerror =
        audio.ontimeupdate =
        audio.onloadedmetadata =
        audio.onplay =
        audio.onpause =
          null;
      audio.pause();
      URL.revokeObjectURL(audio.src);
      audio.removeAttribute("src");
      audio = undefined;
    }
    if (browser) speechSynthesis.cancel();
  }
  function stop() {
    if (current?.stop !== stop) return;
    release();
    current = undefined;
    cache.clear();
    useNarration.setState(empty, true);
    done();
  }
  function ended() {
    if (part + 1 < parts.length) void play(part + 1);
    else if (!replyId) stop();
    else emit({ status: "ended" });
  }
  function failed(message: string) {
    toast.error(message);
    stop();
  }
  function resumeAudio(el: HTMLAudioElement, key: number) {
    void el.play().catch((e) => {
      if (key !== generation || e?.name === "AbortError") return;
      if (e?.name === "NotAllowedError" && replyId) {
        emit({ status: "paused" });
        toast("请点播放按钮继续朗读");
      } else failed("无法播放音频，请更换音色或检查浏览器的播放权限");
    });
  }
  async function play(index: number) {
    if (!parts[index]) return;
    release();
    const key = generation;
    part = index;
    emit({ status: "loading", position: 0, duration: 0, file: undefined, part });
    if (browser) {
      const msg = new SpeechSynthesisUtterance(parts[index]);
      if (voice) msg.voice = voice;
      msg.lang = voice?.lang || "zh-CN";
      msg.rate = rate;
      msg.pitch = s.speechPitch;
      msg.volume = s.speechVolume;
      msg.onstart = () => {
        if (key === generation) emit({ status: "playing" });
      };
      msg.onend = () => {
        if (key === generation) ended();
      };
      msg.onerror = (e) => {
        if (key !== generation) return;
        if (["interrupted", "canceled"].includes(e.error)) stop();
        else failed("朗读不可用，请选择其他音色");
      };
      speechSynthesis.resume();
      speechSynthesis.speak(msg);
      return;
    }
    try {
      let blob = cache.get(index);
      if (!blob) {
        pending = new AbortController();
        const res = await request(
          "speech",
          "POST",
          { text: parts[index], voice: s.cloudVoice },
          pending.signal,
        );
        blob = await res.blob();
        if (key !== generation) return;
        pending = undefined;
        void refreshUsage().catch(() => {});
        cache.set(index, blob);
        let size = 0;
        for (const [i, b] of [...cache].reverse()) {
          size += b.size;
          if (size > 24 * 1024 * 1024) cache.delete(i);
        }
      }
      const el = new Audio();
      audio = el;
      el.volume = s.speechVolume;
      el.defaultPlaybackRate = rate;
      el.playbackRate = rate;
      el.onended = ended;
      el.onplaying = () => {
        if (key === generation) emit({ status: "playing" });
      };
      el.onpause = () => {
        if (key === generation && !el.ended) emit({ status: "paused" });
      };
      el.onloadedmetadata = () =>
        emit({ duration: Number.isFinite(el.duration) ? el.duration : 0 });
      el.ontimeupdate = () => emit({ position: el.currentTime });
      el.onerror = () => failed("无法播放此音频，请更换语音模型");
      emit({ file: blob });
      el.src = URL.createObjectURL(blob);
      resumeAudio(el, key);
    } catch (error) {
      if (key === generation) failed(errorText(error));
    }
  }
  current = {
    stop,
    toggle() {
      const { status } = useNarration.getState();
      if (status === "ended") {
        void play(0);
        return;
      }
      if (status === "loading") return;
      if (browser) {
        if (status === "playing") {
          speechSynthesis.pause();
          emit({ status: "paused" });
        } else {
          speechSynthesis.resume();
          emit({ status: "playing" });
        }
      } else if (audio) {
        if (audio.paused) resumeAudio(audio, generation);
        else audio.pause();
      }
    },
    rate(value) {
      if (!audio) return;
      rate = value;
      audio.playbackRate = rate;
      emit({ rate });
    },
    seek(seconds) {
      if (!audio || !Number.isFinite(audio.duration)) return;
      audio.currentTime = Math.min(audio.duration, Math.max(0, seconds));
      if (useNarration.getState().status === "ended") emit({ status: "paused" });
      emit({ position: audio.currentTime });
    },
    changePart(offset) {
      void play(part + offset);
    },
  };
  void play(0);
  return stop;
}
