import { consumeCommands } from "@/lib/commands";
import { SearchControl, ThinkingControl } from "./Modes";
import { useLabels } from "@/hooks/useLabels";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Send,
  Globe,
  Check,
  Clock3,
  Files,
  Gauge,
  Maximize2,
  Minimize2,
  Plus,
  Type,
  History,
  Square,
  Upload,
} from "lucide-react";
import clsx from "clsx";
import { useRuntime, requireAccount } from "@/stores/runtime";
import { useSkills } from "@/stores/skills";
import { X } from "lucide-react";
import { getModel, getTool } from "@/data/catalog";
import {
  currentOptions,
  setOptions,
  currentDraft,
  restoreQueue,
  send,
  setDraft,
  stop,
  useChat,
} from "@/stores/chat";
import { ui, useView } from "@/stores/ui";
import { useAssistants, mentionedAssistant } from "@/stores/assistants";
import { Portrait } from "@/components/agents/Portrait";
import { useSettings } from "@/stores/settings";
import { Divider, Hint, IconButton, KeyHint, Menu, MenuItem } from "@/components/ui/Controls";
import { useMatch } from "@/hooks/useViewport";
import { importFiles } from "@/lib/uploads";
import { Excerpts } from "../references/Excerpts";
import { FileRow } from "../Attachments";
import { ModelSelector } from "./ModelSelector";
import { Options } from "./Options";
import { ContextUsage, ContextDialog } from "./ContextUsage";
import { Suggestions, suggestionsFor } from "./Suggestions";
import { applyFormat, FormattingBar, InputHistory } from "./Editing";
import { VoiceInput } from "./VoiceInput";

function Pending() {
  const queued = useChat((s) => s.queued);
  if (!queued) return null;
  return (
    <div className="draft-note">
      <Clock3 size={15} />
      <span className="caption">
        等待发送
        <span className="desktop-only queue-model">
          {" "}
          · {queued.options.autoModel ? "Auto" : getModel(queued.options.modelId).name}
        </span>
      </span>
      <span className="flex-one truncate">{queued.text || queued.files[0]?.name}</span>
      <button className="plain-btn" onClick={restoreQueue}>
        撤回编辑
      </button>
    </div>
  );
}

export function ComposerNotice() {
  const sync = useRuntime((s) => s.sync);
  return (
    <div className="composer-notice" aria-live="polite">
      {sync === "error" ? (
        <span className="danger">有修改尚未保存</span>
      ) : (
        <span>内容由 AI 生成，请核对重要信息</span>
      )}
    </div>
  );
}
function ActiveSkills() {
  const opts = useChat(currentOptions);
  const custom = useSkills((s) => s.items);
  const loaded = [
    ...opts.tools.map((id) => ({
      name: getTool(id)?.name || id,
      id,
      remove: () => setOptions({ tools: opts.tools.filter((k) => k !== id) }),
    })),
    ...custom
      .filter((k) => opts.personal?.includes(k.id))
      .map((k) => ({
        name: k.name,
        id: k.id,
        remove: () => setOptions({ personal: opts.personal?.filter((x) => x !== k.id) }),
      })),
  ];
  const image = getModel(opts.modelId).image || opts.tools.includes("draw");
  if (!loaded.length && !image) return null;
  return (
    <div className="active-skills row">
      {image && <small className="caption">图片模式 · 其他技能暂停</small>}
      {loaded
        .filter((k) => !image || k.id === "draw")
        .map((k) => (
          <button key={k.id} className="row" aria-label={"移除技能 " + k.name} onClick={k.remove}>
            <span className="truncate">{k.name}</span>
            <X size={12} />
          </button>
        ))}
    </div>
  );
}
export function Composer({
  welcome = false,
  agentHome = false,
}: {
  welcome?: boolean;
  agentHome?: boolean;
}) {
  const label = useLabels();
  const options = useChat(currentOptions);
  const draft = useChat(currentDraft),
    playing = useChat((s) => !!s.run),
    queued = useChat((s) => !!s.queued);
  const colleague = useAssistants((s) => mentionedAssistant(draft.text, s.items));
  const enter = useSettings((p) => p.enterMode);
  const searchShortcut = useSettings((s) => s.searchShortcut);
  const voice = useSettings((s) => s.voiceEntry);
  const completion = useSettings((s) => s.completion);
  const interrupt = useSettings((s) => s.followupMode === "interrupt");
  const threads = useChat((s) => s.threads);
  const [caret, setCaret] = useState(draft.text.length);
  const match =
    caret === draft.text.length && completion && draft.text.trim().length >= 2
      ? threads
          .flatMap((t) => t.turns)
          .find(
            (t) =>
              t.prompt.startsWith(draft.text) &&
              t.prompt.length > draft.text.length &&
              t.prompt.length < 1000,
          )
      : undefined;
  const focusRequest = useView((s) => s.focusRequest);
  const input = useRef<HTMLTextAreaElement>(null);
  const uploader = useRef<HTMLInputElement>(null);
  const [showContext, setShowContext] = useState(false);
  const [styling, setStyling] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [suggest, setSuggest] = useState(false);
  const choices = suggest ? suggestionsFor(draft.text, caret) : null;
  const restoreCaret = (position: number) => {
    setCaret(position);
    requestAnimationFrame(() => {
      const el = input.current;
      if (!el || useView.getState().modal) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(position, position);
    });
  };
  // Native selectionchange also covers mobile selection handles and IME caret moves.
  useEffect(() => {
    const control = input.current;
    if (!control) return;
    function selection() {
      if (document.activeElement !== control || !control) return;
      const { selectionStart: start, selectionEnd: end } = control;
      if (start === end && start !== caret) {
        setCaret(start);
        setHighlight(0);
        setSuggest(true);
      }
      if (start !== end) {
        setCaret(-1);
        setSuggest(false);
      }
    }
    control.addEventListener("selectionchange", selection);
    return () => control.removeEventListener("selectionchange", selection);
  }, [caret]);
  const smallScreen = useMatch("(max-width:428px)");
  const ready = !!(draft.text.trim() || draft.files.length);
  const index = Math.min(highlight, (choices?.length || 1) - 1);
  const choose = (i: number) => {
    setSuggest(false);
    const position = choices?.[i]?.select();
    if (position !== undefined) restoreCaret(position);
  };
  useEffect(() => {
    if (!focusRequest) return;
    const timer = requestAnimationFrame(() => {
      // A new passage can be selected between removing a quote and this frame.
      const selection = document.getSelection();
      if (
        selection &&
        !selection.isCollapsed &&
        selection.rangeCount &&
        document
          .querySelector(".message-scroll")
          ?.contains(selection.getRangeAt(0).commonAncestorContainer)
      )
        return;
      if (
        !useView.getState().modal &&
        !useView.getState().find &&
        !document.querySelector(".floating[data-state=open]")
      )
        input.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(timer);
  }, [focusRequest]);
  useLayoutEffect(() => {
    const control = input.current;
    if (!control) return;
    const resize = () => {
      control.style.height = "0";
      control.style.height = expanded || !control.value ? "" : control.scrollHeight + "px";
    };
    resize();
    let width = control.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width !== control.clientWidth) {
        width = control.clientWidth;
        resize();
      }
    });
    observer.observe(control);
    return () => observer.disconnect();
  }, [draft.text, expanded]);
  function submit() {
    if (!ready) return;
    if (playing && interrupt && !queued) stop();
    send();
    setSuggest(false);
    setExpanded(false);
    ui.focus();
  }
  function keyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if ((e.metaKey || e.ctrlKey) && ["b", "i"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      applyFormat(input.current, e.key.toLowerCase() === "b" ? 1 : 2);
      return;
    }
    if (!choices?.length && match && e.key === "Tab" && !e.shiftKey) {
      e.preventDefault();
      setDraft({ text: match.prompt, example: undefined });
      return;
    }
    if (choices && e.key === "Escape") {
      e.stopPropagation();
      setSuggest(false);
      return;
    }
    if (choices?.length) {
      if (["ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        setHighlight((index + choices.length + (e.key === "ArrowUp" ? -1 : 1)) % choices.length);
        return;
      }
      if (!e.shiftKey && (e.key === "Tab" || e.key === "Enter")) {
        e.preventDefault();
        choose(index);
        return;
      }
    }
    if (expanded && e.key === "Escape") {
      e.stopPropagation();
      setExpanded(false);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey && (enter === "enter" || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  }
  const sendLabel = playing
    ? interrupt
      ? "中断并发送"
      : "加入发送队列"
    : enter === "enter"
      ? "发送消息 (Enter)"
      : "发送消息 (⌘/Ctrl + Enter)";
  return (
    <div
      className={clsx(
        "composer",
        expanded && "expanded",
        welcome && "welcome-composer",
        agentHome && "agent-composer",
      )}
    >
      {choices && (
        <Suggestions
          items={choices}
          index={index}
          files={/@[^\s]*$/.test(draft.text.slice(0, caret))}
          onHighlight={setHighlight}
          choose={choose}
        />
      )}
      {match && !choices && (
        <button
          className="completion-prompt row"
          onClick={() => {
            setDraft({ text: match.prompt, example: undefined });
            ui.focus();
          }}
        >
          <span className="truncate">{match.prompt}</span>
          <KeyHint keys="Tab" />
        </button>
      )}
      <Pending />
      {styling && <FormattingBar editor={input} dismiss={() => setStyling(false)} />}
      <ActiveSkills />
      <Excerpts quotes={draft.quotes} draft />
      {draft.files.length > 0 && (
        <div className="draft-files">
          {draft.files.map((file) => (
            <FileRow
              key={file.id}
              file={file}
              compact
              onRemove={() => setDraft({ files: draft.files.filter((f) => f.id !== file.id) })}
            />
          ))}
        </div>
      )}
      <div className="composer-text">
        <textarea
          aria-label="消息输入框"
          aria-controls={choices ? "suggestions" : undefined}
          aria-activedescendant={choices?.length ? "choice-" + index : undefined}
          ref={input}
          rows={1}
          placeholder={
            agentHome
              ? "输入 / 加载技能，@ 邀请助理或引用文件"
              : welcome
                ? label("提问或创作，输入 / 加载技能，@ 引用文件或助理")
                : smallScreen
                  ? playing
                    ? "输入下一条消息…"
                    : "发送消息，/ 指令，@ 文件"
                  : playing
                    ? "继续输入，下一条消息会排队发送…"
                    : "发送消息，输入 / 加载技能，@ 邀请助理或引用文件"
          }
          value={draft.text}
          onChange={(e) => {
            const { value, selectionStart: pos } = e.target;
            const result =
              !getModel(options.modelId).image &&
              value.startsWith("/") &&
              useRuntime.getState().actor &&
              !(e.nativeEvent as InputEvent).isComposing
                ? consumeCommands(value, options, {
                    installed: useSettings.getState().installed,
                    custom: useSkills.getState().items,
                  })
                : null;
            if (result?.consumed) {
              setOptions(result.options);
              setDraft({ text: result.text, example: undefined });
              restoreCaret(Math.max(0, pos - result.consumed));
            } else {
              setCaret(pos);
              setDraft({ text: value, example: undefined });
            }
            setSuggest(true);
            setHighlight(0);
          }}
          onSelect={(e) => {
            const { selectionStart: start, selectionEnd: end } = e.currentTarget;
            if (start !== end) {
              setCaret(-1);
              setSuggest(false);
            } else if (start !== caret) {
              setCaret(start);
              setHighlight(0);
              setSuggest(true);
            }
          }}
          onBlur={() => setSuggest(false)}
          onFocus={(e) => {
            setSuggest(true);
            setCaret(e.target.selectionStart);
          }}
          onKeyDown={keyDown}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              void importFiles(e.clipboardData.files);
              return;
            }
            const { pasteAsFile, pasteSize } = useSettings.getState();
            const contents = e.clipboardData.getData("text/plain");
            if (pasteAsFile && contents.length >= pasteSize) {
              e.preventDefault();
              void importFiles([new File([contents], "粘贴文本.txt", { type: "text/plain" })]);
            }
          }}
        />
        <IconButton
          icon={expanded ? Minimize2 : Maximize2}
          size={15}
          className="expand-input"
          label={expanded ? "收起输入框" : "展开输入框"}
          onClick={() => {
            setExpanded(!expanded);
            ui.focus();
          }}
        />
      </div>
      <div className="composer-bar">
        <input
          hidden
          type="file"
          aria-label="选择本地文件"
          multiple
          ref={uploader}
          onChange={(e) => {
            if (e.target.files) void importFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <Menu
          align="start"
          side="top"
          trigger={<IconButton label="添加附件" icon={Plus} size={17} />}
        >
          <MenuItem
            icon={Upload}
            onSelect={() => {
              if (requireAccount()) uploader.current?.click();
            }}
          >
            从设备上传
          </MenuItem>
          <MenuItem
            icon={Files}
            trailing={<KeyHint keys="@" />}
            onSelect={() => ui.show({ type: "files" })}
          >
            从文件库选择
          </MenuItem>
          <Divider />
          <MenuItem
            icon={Globe}
            checked={options.web}
            onSelect={() => {
              if (!requireAccount()) return;
              if (!getModel(options.modelId).image) setOptions({ web: !options.web });
              else ui.navigate("models");
            }}
          >
            联网搜索
          </MenuItem>
          <MenuItem
            icon={Type}
            onSelect={() => {
              setStyling(!styling);
              ui.focus();
            }}
          >
            {styling ? "收起格式栏" : "文本格式"}
          </MenuItem>
          <MenuItem
            icon={History}
            trailing={<KeyHint keys={searchShortcut === "k" ? "⌘ K" : "⇧ ⌘ K"} />}
            onSelect={() => ui.show({ type: "search" })}
          >
            搜索历史对话
          </MenuItem>
          {!getModel(options.modelId).image && !options.tools.includes("draw") && (
            <MenuItem
              icon={Gauge}
              onSelect={() => {
                if (requireAccount()) setShowContext(true);
              }}
            >
              上下文用量
            </MenuItem>
          )}
          <MenuItem icon={Plus} onSelect={() => ui.show({ type: "examples" })}>
            快捷提问
          </MenuItem>
        </Menu>
        {showContext && <ContextDialog close={() => setShowContext(false)} />}
        <Options minimal={welcome || agentHome} />
        <SearchControl />
        <ThinkingControl />
        {!welcome && !agentHome && (
          <>
            <IconButton
              className="format-toggle"
              icon={Type}
              active={styling}
              label="文本格式"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setStyling(!styling);
                ui.focus();
              }}
            />
            <InputHistory />
          </>
        )}
        <span className="flex-one" />
        {!welcome && !agentHome && <ContextUsage />}
        {colleague ? (
          <Hint label={"这条消息由" + colleague.name + "回复，点击取消指派"}>
            <button
              className="assigned-agent row"
              onClick={() => {
                setDraft({ text: draft.text.replace("@" + colleague.name, "").trimStart() });
                ui.focus();
              }}
            >
              <Portrait icon={colleague.icon} size={18} />
              <span className="truncate">{colleague.name}</span>
            </button>
          </Hint>
        ) : (
          <ModelSelector />
        )}
        {voice && <VoiceInput />}
        {(!playing || ready) && (
          <Hint label={queued ? "已有一条等待发送的消息" : sendLabel}>
            <button
              className={clsx("send-button", playing && "queue-button")}
              aria-label={sendLabel}
              disabled={!ready || queued}
              onClick={submit}
            >
              {queued ? (
                <Check size={17} />
              ) : (
                <Send size={welcome ? 13 : 15} fill="currentColor" className="send-glyph" />
              )}
            </button>
          </Hint>
        )}
        {playing && (
          <Hint label="停止生成">
            <button className="send-button stop-button" aria-label="停止生成" onClick={stop}>
              <Square size={13} fill="currentColor" />
            </button>
          </Hint>
        )}
      </div>
    </div>
  );
}
