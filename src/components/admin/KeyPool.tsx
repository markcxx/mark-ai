import { useState } from "react";
import { ChevronDown, KeyRound, Plus, X } from "lucide-react";
import { IconButton } from "@/components/ui/Controls";
import { splitKeys, maxKeys } from "../../../shared/keys";
import "./key-pool.css";

export type PoolDraft = { entries: (number | string)[]; input: string };

export function savedPool(count: number): PoolDraft {
  return { entries: Array.from({ length: count }, (_, i) => i), input: "" };
}

export function poolValues({ entries, input }: PoolDraft) {
  return [...new Set([...entries, ...splitKeys(input)])];
}

export function KeyPool({
  label,
  draft,
  change,
  offset = 0,
}: {
  label: string;
  draft: PoolDraft;
  change: (next: PoolDraft) => void;
  offset?: number;
}) {
  const { entries, input } = draft;
  const [expanded, show] = useState(false);
  const collapsible = entries.length > 4;
  const action = label.endsWith("密钥") ? label : label + " 密钥";
  const pending = poolValues(draft);
  const full = entries.length + offset >= maxKeys;
  function add(value: string) {
    change({ entries: poolValues({ entries, input: value }), input: "" });
  }
  return (
    <div className="credential-pool">
      {collapsible && (
        <button
          type="button"
          className="plain-btn pool-disclosure"
          aria-expanded={expanded}
          onClick={() => show(!expanded)}
        >
          <KeyRound size={13} />
          {expanded ? "收起" : "管理"} {entries.length} 把密钥
          <ChevronDown className="disclose" size={13} />
        </button>
      )}
      {entries.length > 0 && (!collapsible || expanded) && (
        <div className="row pool-slots">
          {entries.map((entry, i) => {
            const saved = typeof entry === "number";
            const name = saved ? "密钥 " + (entry + 1 + offset) : "待添加 " + (i + 1 + offset);
            return (
              <span className="row pool-slot" data-new={!saved} key={i}>
                <KeyRound size={12} />
                {name}
                <IconButton
                  type="button"
                  label={"移除 " + label + " " + name}
                  icon={X}
                  size={13}
                  onClick={() => change({ entries: entries.filter((_, pos) => i !== pos), input })}
                />
              </span>
            );
          })}
        </div>
      )}
      {!full && (
        <div className="row pool-input">
          <input
            className="field latin"
            aria-label={label}
            type="password"
            autoComplete="new-password"
            value={input}
            placeholder="添加密钥，可粘贴多行或用逗号分隔"
            onChange={(e) => change({ entries, input: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (input.trim()) add(input);
              }
            }}
            onPaste={(e) => {
              const value = e.clipboardData.getData("text");
              if (splitKeys(value).length > 1) {
                e.preventDefault();
                add(value);
              }
            }}
          />
          <IconButton
            type="button"
            size={16}
            label={"添加 " + action}
            icon={Plus}
            disabled={!input.trim()}
            onClick={() => add(input)}
          />
        </div>
      )}
      {pending.length + offset > maxKeys && (
        <small role="alert">最多保留 {maxKeys} 把密钥，请移除多余项</small>
      )}
    </div>
  );
}
