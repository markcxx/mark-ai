import type { CSSProperties } from "react";
import {
  AudioLines,
  Check,
  Download,
  Ellipsis,
  LoaderCircle,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react";
import { useNarration, playback, stopSpeech } from "@/lib/speech";
import { IconButton, Menu, MenuItem, Divider } from "@/components/ui/Controls";
import { download } from "@/lib/actions";
import "@/styles/narration.css";

function time(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds) % 60).padStart(2, "0");
}
function Player() {
  const { status, voice, part, count, position, duration, rate, file } = useNarration();
  const loading = status === "loading";
  const ended = status === "ended";
  const playing = status === "playing";
  const action = loading ? "正在生成语音" : ended ? "重新播放" : playing ? "暂停朗读" : "继续朗读";
  const label = count > 1 ? "第 " + (part + 1) + " / " + count + " 段" : "";
  function save() {
    if (!file) return;
    const format = file.type.includes("mpeg")
      ? "mp3"
      : file.type.includes("ogg")
        ? "ogg"
        : file.type.includes("mp4")
          ? "m4a"
          : "wav";
    download(file, "MarkAI 朗读" + (label ? " " + (part + 1) : "") + "." + format);
  }
  return (
    <section className="narration-bar row" aria-label="语音播放器">
      <IconButton
        className="narration-main"
        icon={loading ? LoaderCircle : ended ? RotateCcw : playing ? Pause : Play}
        size={16}
        label={action}
        disabled={loading}
        onClick={playback.toggle}
      />
      <div className="narration-body">
        <div className="row">
          <AudioLines size={15} />
          <span className="truncate">{voice}</span>
          <span className="caption">{label}</span>
          <span className="flex-one" />
          {duration > 0 ? (
            <span className="narration-time">
              {time(position)} / {time(duration)}
            </span>
          ) : (
            <small role="status">
              {loading ? "生成中…" : ended ? "已结束" : playing ? "朗读中" : "已暂停"}
            </small>
          )}
        </div>
        {duration > 0 && (
          <input
            style={
              { "--played": Math.min(100, (100 * position) / duration) + "%" } as CSSProperties
            }
            type="range"
            aria-label="本段播放进度"
            aria-valuetext={time(position) + " / " + time(duration)}
            min={0}
            max={duration}
            step={0.1}
            value={position}
            onChange={(e) => playback.seek(Number(e.target.value))}
          />
        )}
      </div>
      {(file || count > 1) && (
        <Menu
          side="top"
          align="end"
          trigger={<IconButton icon={Ellipsis} size={16} label="朗读选项" />}
        >
          {count > 1 && (
            <>
              <MenuItem icon={SkipBack} disabled={!part} onSelect={() => playback.move(-1)}>
                上一段
              </MenuItem>
              <MenuItem
                icon={SkipForward}
                disabled={part === count - 1}
                onSelect={() => playback.move(1)}
              >
                下一段
              </MenuItem>
            </>
          )}
          {file && (
            <>
              <div className="menu-label">播放速度</div>
              {[0.75, 1, 1.25, 1.5, 2].map((speed) => (
                <MenuItem
                  key={speed}
                  onSelect={() => playback.speed(speed)}
                  trailing={speed === rate ? <Check size={14} /> : null}
                >
                  {speed}×
                </MenuItem>
              ))}
              <Divider />
              <MenuItem icon={Download} onSelect={save}>
                {count > 1 ? "下载本段音频" : "下载音频"}
              </MenuItem>
            </>
          )}
        </Menu>
      )}
      <IconButton icon={X} size={15} label="关闭语音播放器" onClick={stopSpeech} />
    </section>
  );
}
export function NarrationBar({ replyId }: { replyId: string }) {
  const visible = useNarration((s) => s.replyId === replyId);
  return visible ? <Player /> : null;
}
