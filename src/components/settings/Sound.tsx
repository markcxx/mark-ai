import { useEffect, useState } from "react";
import { AudioLines, BellRing, Mail, Mic, MoonStar, Play, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { setPrefs, useSettings } from "@/stores/settings";
import { Picker, Segments } from "@/components/ui/Controls";
import { BadgeText, PageActions, Section, Slider } from "@/components/studio/Elements";
import { useRuntime } from "@/stores/runtime";
import { openAdmin } from "@/stores/studio";
import { useProviders } from "@/stores/providers";
import {
  SPEECH_VOICES,
  getSpeechVoiceLabel,
  SYSTEM_SPEECH_VOICE,
} from "../../../shared/speech-voices";
import { speak, stopSpeech } from "@/lib/speech";
import { Row, SwitchRow } from "./Rows";
import { playSample } from "@/lib/chime";

export function Notifications() {
  const s = useSettings();
  return (
    <>
      <PageActions
        badge={
          <BadgeText tone={s.quiet ? "warning" : "success"}>
            {s.quiet ? "免打扰已启用" : "提醒正常"}
          </BadgeText>
        }
        actions={
          <button
            className="btn sm"
            onClick={() => {
              toast.success("MarkAI · 已完成回复", { description: "测试通知已送达" });
              playSample(s.noticeSound, s.noticeVolume);
            }}
          >
            <BellRing size={14} />
            测试通知
          </button>
        }
      />

      <Section title="消息提醒" icon={BellRing} tone="amber">
        <div className="notification-example">
          <div className="row">
            <span className="notif-app-icon">
              <AudioLines size={18} />
            </span>
            <div className="flex-one">
              <div className="row spread">
                <b className="latin">MarkAI</b>
                <span className="caption">现在</span>
              </div>
              <p>回复已完成 · 打开对话查看</p>
            </div>
          </div>
        </div>
        <SwitchRow
          title="桌面推送通知"
          help="切换至其他浏览器标签页时发送系统级横幅提醒"
          value={s.desktopNotify}
          change={async (enabled) => {
            if (!enabled) {
              setPrefs({ desktopNotify: false });
              return;
            }
            if (
              !("Notification" in window) ||
              (await Notification.requestPermission()) !== "granted"
            ) {
              toast.error("请在浏览器中允许本站发送通知");
              return;
            }
            setPrefs({ desktopNotify: true });
          }}
        />
        <SwitchRow
          title="回复完成提醒"
          help="浏览其他会话或页面时显示站内提醒"
          value={s.noticeDone}
          change={(noticeDone) => setPrefs({ noticeDone })}
        />
        <Row title="最短耗时阈值" help="仅当生成耗时超过该阈值时才发出提醒，避免打扰">
          <Picker
            label="最短耗时阈值"
            value={s.notifyMinDuration}
            items={[
              ["0", "每次完成都提醒"],
              ["10", "超过 10 秒时提醒"],
              ["30", "超过 30 秒时提醒"],
              ["60", "超过 1 分钟时提醒"],
            ]}
            onChange={(notifyMinDuration) => setPrefs({ notifyMinDuration })}
          />
        </Row>
        <SwitchRow
          title="需要确认的操作"
          help="工具等待你确认时提醒"
          value={s.noticeTools}
          change={(noticeTools) => setPrefs({ noticeTools })}
        />
        <SwitchRow
          title="回复中断提醒"
          value={s.noticeAlert}
          change={(noticeAlert) => setPrefs({ noticeAlert })}
        />
        <Row title="提示音">
          <div className="row sound-pick">
            <button
              className="plain-btn"
              disabled={s.noticeSound === "none"}
              onClick={() => playSample(s.noticeSound, s.noticeVolume)}
            >
              <Volume2 size={15} />
              试听
            </button>
            <Picker
              label="提示音"
              value={s.noticeSound}
              items={[
                ["none", "静音"],
                ["bell", "风铃"],
                ["pop", "水滴"],
                ["chord", "和弦"],
              ]}
              onChange={(noticeSound) => setPrefs({ noticeSound })}
            />
          </div>
        </Row>
        {s.noticeSound !== "none" && (
          <Row title="提示音量">
            <Slider
              label="提示音量"
              min={10}
              max={100}
              step={5}
              unit="%"
              value={s.noticeVolume}
              change={(noticeVolume) => setPrefs({ noticeVolume })}
            />
          </Row>
        )}
      </Section>

      <Section title="免打扰" icon={MoonStar} tone="violet">
        <SwitchRow
          title="定时免打扰"
          help="指定时段内暂停横幅和声音提醒"
          value={s.quiet}
          change={(quiet) => setPrefs({ quiet })}
        />
        {s.quiet && (
          <Row title="静默时间">
            <div className="row time-range">
              <input
                type="time"
                className="field"
                aria-label="开始时间"
                value={s.quietStart}
                onChange={(e) => setPrefs({ quietStart: e.target.value })}
              />
              至
              <input
                type="time"
                className="field"
                aria-label="结束时间"
                value={s.quietEnd}
                onChange={(e) => setPrefs({ quietEnd: e.target.value })}
              />
            </div>
          </Row>
        )}
      </Section>

      <Section title="收件偏好" icon={Mail} tone="blue">
        <SwitchRow
          title="站点公告"
          value={s.noticeInbox}
          change={(noticeInbox) => setPrefs({ noticeInbox })}
        />
      </Section>
    </>
  );
}

export function Voice() {
  const speech = useProviders((s) => s.facilities.speech);
  const admin = useRuntime((s) => s.admin);
  const available =
    speech.provider === "openai"
      ? ["alloy", "nova", "echo", "sage", "ash", "coral", "fable", "onyx", "shimmer"].map(
          (value) => ({ label: value, value }),
        )
      : SPEECH_VOICES;

  const s = useSettings();
  const [voices, update] = useState(() => window.speechSynthesis?.getVoices() ?? []);
  const [text, setText] = useState("今天的天气适合散步。沿着鸭川慢慢走，看夕阳落到远处的山后。");
  const [playing, toggle] = useState(false);
  useEffect(() => {
    const sync = () => update(window.speechSynthesis.getVoices());
    window.speechSynthesis?.addEventListener("voiceschanged", sync);
    return () => {
      window.speechSynthesis?.removeEventListener("voiceschanged", sync);
      stopSpeech();
    };
  }, []);
  const sorted = [...new Map(voices.map((v) => [v.voiceURI, v])).values()].sort(
    (a, b) => Number(b.lang.startsWith("zh")) - Number(a.lang.startsWith("zh")),
  );
  const [scope, filter] = useState("any");
  const list = sorted.filter((v) => scope === "any" || v.lang.startsWith(scope));
  return (
    <>
      <Section
        title="朗读预览"
        icon={Volume2}
        tone="orange"
        aside={
          <Segments
            label="语音引擎"
            value={s.ttsEngine}
            items={[
              ["browser", "浏览器内置"],
              ["cloud", "云端语音"],
            ]}
            onChange={(ttsEngine) => {
              stopSpeech();
              setPrefs({ ttsEngine });
            }}
          />
        }
      >
        <div className="voice-demo">
          <textarea
            aria-label="试听内容"
            maxLength={300}
            value={text}
            rows={2}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="row">
            <button
              className="btn primary"
              disabled={!text.trim() || (s.ttsEngine === "cloud" && !speech.configured)}
              onClick={() => {
                stopSpeech();
                if (playing) {
                  toggle(false);
                  return;
                }
                toggle(true);
                speak(text, () => toggle(false));
              }}
            >
              {playing ? <Square /> : <Play />}
              {playing ? "停止" : "试听"}
            </button>
            <div className="voice-pattern" data-playing={playing}>
              {Array.from({ length: 92 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    height:
                      3 + Math.round(Math.abs(Math.sin(i * 0.47) * Math.cos(i * 0.17)) * 21) + "px",
                    animationDelay: (i % 6) * -0.12 + "s",
                  }}
                />
              ))}
            </div>
          </div>
        </div>
        {s.ttsEngine === "cloud" ? (
          <>
            <Row title="语音模型" help={speech.configured ? speech.model : "尚未配置语音服务"}>
              {admin && (
                <button className="plain-btn" onClick={() => openAdmin("facilities")}>
                  切换服务 ↗
                </button>
              )}
            </Row>
            <Row
              title="云端音色"
              help={speech.configured ? "默认使用 " + getSpeechVoiceLabel(speech.voice) : undefined}
            >
              <Picker
                label="云端音色"
                value={s.cloudVoice}
                onChange={(cloudVoice) => {
                  stopSpeech();
                  setPrefs({ cloudVoice });
                }}
                items={[
                  [SYSTEM_SPEECH_VOICE, "跟随系统设置"],
                  ...available.map(
                    (v) =>
                      [v.value, v.value === v.label ? v.label : v.label + " · " + v.value] as const,
                  ),
                ]}
              />
            </Row>
          </>
        ) : (
          <>
            <Row title="语种筛选">
              <Picker
                label="语种筛选"
                value={scope}
                items={[
                  ["any", "全部语言"],
                  ["zh", "中文"],
                  ["en", "英语"],
                  ["ja", "日语"],
                  ["ko", "韩语"],
                ]}
                onChange={filter}
              />
            </Row>
            <Row
              title="语音"
              help={
                list.length
                  ? "当前设备有 " + list.length + " 种匹配的语音"
                  : "无匹配语音，使用浏览器默认选项"
              }
            >
              <Picker
                label="语音"
                value={list.some((v) => v.voiceURI === s.speechVoice) ? s.speechVoice : "default"}
                items={[
                  ["default", "浏览器默认"],
                  ...list.map((v) => [v.voiceURI, v.name + " · " + v.lang] as const),
                ]}
                onChange={(speechVoice) => setPrefs({ speechVoice })}
              />
            </Row>
          </>
        )}
      </Section>

      <Section
        title="播放偏好"
        icon={AudioLines}
        tone="violet"
        aside={
          <button
            className="plain-btn caption"
            onClick={() =>
              setPrefs({
                speechRate: 1,
                speechPitch: 1,
                speechVolume: 0.85,
                speechVoice: "default",
              })
            }
          >
            恢复默认
          </button>
        }
      >
        <Row title="语速">
          <Slider
            label="语速"
            min={0.5}
            max={2}
            step={0.1}
            unit="×"
            value={s.speechRate}
            change={(speechRate) => setPrefs({ speechRate })}
          />
        </Row>
        {s.ttsEngine === "browser" && (
          <Row title="音调">
            <Slider
              label="音调"
              min={0.5}
              max={1.5}
              step={0.1}
              value={s.speechPitch}
              change={(speechPitch) => setPrefs({ speechPitch })}
            />
          </Row>
        )}
        <Row title="音量">
          <Slider
            label="音量"
            min={0}
            max={100}
            unit="%"
            value={Math.round(s.speechVolume * 100)}
            change={(n) => setPrefs({ speechVolume: n / 100 })}
          />
        </Row>
        <SwitchRow
          title="自动朗读新回复"
          help="语音提问后，回复生成完毕自动开始朗读"
          value={s.autoSpeak}
          change={(autoSpeak) => setPrefs({ autoSpeak })}
        />
        <SwitchRow
          title="跳过代码块"
          value={s.speechSkipCode}
          change={(speechSkipCode) => setPrefs({ speechSkipCode })}
        />
      </Section>

      <Section title="语音输入（STT）" icon={Mic} tone="cyan">
        <SwitchRow
          title="显示语音输入"
          help="由浏览器提供语音识别，可能使用浏览器厂商的在线服务。录音不会上传到 MarkAI。"
          value={s.voiceEntry}
          change={(voiceEntry) => setPrefs({ voiceEntry })}
        />
        <Row title="识别语言" help="指定默认转写语种可显著提高专业术语识别率">
          <Picker
            label="识别语言"
            value={s.sttLocale}
            items={[
              ["zh-CN", "普通话（中英混合）"],
              ["en-US", "English (US)"],
              ["ja-JP", "日本語"],
              ["auto", "跟随浏览器语言"],
            ]}
            onChange={(sttLocale) => setPrefs({ sttLocale })}
          />
        </Row>
        <SwitchRow
          title="静音自动停止录制"
          help="检测到停顿超过 2 秒后自动结束录音并转写文字"
          value={s.vadAutoStop}
          change={(vadAutoStop) => setPrefs({ vadAutoStop })}
        />
      </Section>
    </>
  );
}
