import { useEffect, useRef, useState } from "react";
import { Check, Mic, X } from "lucide-react";
import { toast } from "sonner";
import { IconButton } from "@/components/ui/Controls";
import { setDraft, currentDraft, useChat } from "@/stores/chat";
import { requireAccount } from "@/stores/runtime";
import { ui } from "@/stores/ui";
import { useSettings } from "@/stores/settings";
import { stopSpeech } from "@/lib/speech";

// Safari and Chromium still expose the prefixed version of the same interface.
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
  stop: () => void;
}
type Browser = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const errors: Record<string, string> = {
  "not-allowed": "请在浏览器中允许使用麦克风，再重试",
  "service-not-allowed": "浏览器未允许语音识别服务，请检查隐私设置",
  "audio-capture": "没有可用的麦克风，请检查输入设备",
  "no-speech": "未听清语音，请靠近麦克风重试",
  network: "语音识别服务暂时无法连接，请检查网络",
  "language-not-supported": "当前识别语言不可用，请在语音设置中切换语言",
};
export function VoiceInput() {
  const session = useRef<Recognition | null>(null);
  const [text, setText] = useState<string | null>(null);
  const key = useChat((s) => s.activeId + "/" + s.assistant);
  const timer = useRef<number>(undefined);
  function release() {
    window.clearTimeout(timer.current);
    const engine = session.current;
    session.current = null;
    engine?.abort();
  }
  useEffect(() => {
    setText(null);
    return release;
  }, [key]);
  function cancel() {
    release();
    setText(null);
    ui.focus();
  }
  function begin() {
    if (!requireAccount()) return;
    const browser = window as Browser;
    const Engine = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Engine) {
      toast.error("当前浏览器不支持语音识别，请使用支持语音输入的 Chrome 或 Safari");
      return;
    }
    stopSpeech();
    const engine = new Engine();
    const { sttLocale, vadAutoStop } = useSettings.getState();
    session.current = engine;
    engine.lang = sttLocale === "auto" ? navigator.language : sttLocale;
    engine.continuous = true;
    engine.interimResults = true;
    let transcript = "";
    engine.onresult = ({ results }) => {
      if (session.current !== engine) return;
      transcript = Array.from(results, (r) => r[0]?.transcript || "")
        .join("")
        .trim();
      setText(transcript);
      window.clearTimeout(timer.current);
      if (vadAutoStop) timer.current = window.setTimeout(() => engine.stop(), 2000);
    };
    engine.onerror = ({ error }) => {
      if (session.current !== engine) return;
      toast.error(errors[error] || "语音识别已中断，请重新录入");
      cancel();
    };
    engine.onend = () => {
      if (session.current !== engine) return;
      window.clearTimeout(timer.current);
      session.current = null;
      setText(null);
      const s = useChat.getState();
      if (s.activeId + "/" + s.assistant !== key) return;
      if (transcript)
        setDraft({ text: currentDraft(s).text + transcript, fromVoice: true, example: undefined });
      else toast("没有听到语音，请重新录入");
      ui.focus();
    };
    try {
      setText("");
      engine.start();
    } catch {
      cancel();
      toast.error("暂时无法启动麦克风，请检查浏览器权限");
    }
  }
  const active = text !== null;
  return (
    <>
      {active && (
        <div
          className="voice-strip row"
          onKeyDown={(e) => {
            if (e.key === "Escape") cancel();
          }}
        >
          <div className="voice-meter" aria-hidden>
            {Array.from({ length: 7 }, (_, i) => (
              <i key={i} style={{ animationDelay: i * -0.14 + "s" }} />
            ))}
          </div>
          <span className="flex-one">
            <span className="caption">正在聆听 · 浏览器语音识别</span>
            <span role="status" className="transcript">
              {text || "请开始说话…"}
            </span>
          </span>
          <IconButton label="取消语音输入" icon={X} onClick={cancel} />
          <IconButton label="完成并插入文字" icon={Check} onClick={() => session.current?.stop()} />
        </div>
      )}
      <IconButton
        label={active ? "结束语音输入" : "语音输入"}
        icon={Mic}
        size={18}
        active={active}
        onClick={() => (active ? session.current?.stop() : begin())}
      />
    </>
  );
}
