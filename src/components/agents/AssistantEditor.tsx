import { useState } from "react";
import { Check, Globe, Blocks } from "lucide-react";
import { toast } from "sonner";
import { tools } from "@/data/catalog";
import { uid } from "@/lib/id";
import { flush } from "@/lib/sync";
import {
  assistantNameError,
  saveAssistant,
  useAssistants,
  type Assistant,
} from "@/stores/assistants";
import { useSettings } from "@/stores/settings";
import { requireAccount } from "@/stores/runtime";
import { useSkills } from "@/stores/skills";
import { useAvailableModels } from "@/stores/registry";
import { ModalFrame, Toggle } from "@/components/ui/Controls";
import { ModelChoice } from "@/components/settings/ModelChoice";
import { AssistantAvatar } from "./AssistantAvatar";

export function EditAssistant({ initial, close }: { initial: Assistant; close: () => void }) {
  const [draft, set] = useState(() => ({ ...initial, id: initial.id || uid() }));
  const [busy, save] = useState(false);
  const others = useAssistants((s) => s.items);
  const personal = useSkills((s) => s.items);
  const installed = useSettings((s) => s.installed);
  const models = useAvailableModels();
  const model = models.find((m) => m.id === draft.model);
  const patch = (v: Partial<Assistant>) => set((prev) => ({ ...prev, ...v }));
  const error = assistantNameError(draft.name, draft.id, others);
  const enabled = (draft.tools ?? []).filter((t) => t !== "web" && installed.includes(t));
  const custom = personal.filter((s) => draft.personal?.includes(s.id)).map((s) => s.id);
  const count = enabled.length + custom.length;
  const drawing = model?.image || enabled.includes("draw");
  async function submit() {
    if (busy || !draft.name.trim() || error || !requireAccount()) return;
    save(true);
    saveAssistant({
      ...draft,
      name: draft.name.trim(),
      model: model?.id,
      tools: enabled,
      personal: custom,
      web: draft.web && installed.includes("web"),
      description: draft.description.trim() || "今天要一起完成什么？",
      prompt: draft.prompt?.trim(),
    });
    try {
      await flush("assistants");
      close();
      toast.success(initial.id ? "已更新助理" : "已添加到侧边栏");
    } catch {
      save(false);
    }
  }
  return (
    <ModalFrame
      title={initial.id ? "编辑助理" : "添加助理"}
      onClose={close}
      className="assistant-editor"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="modal-body">
          <div className="assistant-title row">
            <AssistantAvatar value={draft.icon} change={(icon) => patch({ icon })} />
            <div className="flex-one">
              <input
                autoFocus
                className="field"
                aria-label="助理名称"
                maxLength={24}
                placeholder="为助理取个名字"
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
              {error ? (
                <span role="alert" className="caption danger">
                  {error}
                </span>
              ) : (
                <span className="caption">
                  输入 <b>@{draft.name.trim() || "助理名称"}</b> 可在其他对话中邀请它
                </span>
              )}
            </div>
          </div>
          <label>
            简短介绍
            <input
              className="field"
              aria-label="简短介绍"
              maxLength={120}
              value={draft.description}
              onChange={(e) => patch({ description: e.target.value })}
              placeholder="例如，整理技术文档，找出前后矛盾的地方"
            />
          </label>
          <label>
            角色指令
            <textarea
              rows={3}
              className="field"
              aria-label="角色指令"
              maxLength={12000}
              placeholder="希望助理如何回答？例如，先给出结论，再逐条列出依据。"
              value={draft.prompt ?? ""}
              onChange={(e) => patch({ prompt: e.target.value })}
            />
          </label>
          <div className="assistant-binding">
            <div className="row spread">
              <span>对话模型</span>
              <ModelChoice
                value={model?.id || "default"}
                label="助理模型"
                recommend={[{ key: "default", title: "跟随默认设置" }]}
                change={(id) => patch({ model: id === "default" ? undefined : id })}
              />
            </div>
            {installed.includes("web") && (
              <div className="row spread">
                <span className="row">
                  <Globe size={15} /> 联网搜索
                </span>
                <Toggle
                  label="助理联网搜索"
                  disabled={drawing}
                  value={!drawing && draft.web}
                  onChange={(web) => patch({ web })}
                />
              </div>
            )}
          </div>
          <div className="assistant-preload">
            <div className="row spread">
              <span>默认加载的技能</span>
              <span className="caption">{count ? "已选 " + count + " 项" : "可多选"}</span>
            </div>
            <div className="assistant-skills">
              {tools
                .filter((t) => t.id !== "web" && installed.includes(t.id))
                .map((t) => {
                  const on = enabled.includes(t.id);
                  return (
                    <button
                      type="button"
                      key={t.id}
                      className="btn sm"
                      aria-pressed={on}
                      onClick={() =>
                        patch({
                          tools: on ? enabled.filter((k) => k !== t.id) : [...enabled, t.id],
                        })
                      }
                    >
                      {on ? <Check /> : <t.icon />}
                      {t.name}
                    </button>
                  );
                })}
              {personal.map((k) => {
                const on = custom.includes(k.id);
                return (
                  <button
                    type="button"
                    key={k.id}
                    className="btn sm"
                    aria-pressed={on}
                    onClick={() =>
                      patch({
                        personal: on ? custom.filter((id) => id !== k.id) : [...custom, k.id],
                      })
                    }
                  >
                    {on ? <Check /> : <Blocks />}
                    {k.name}
                  </button>
                );
              })}
              {!installed.some((t) => t !== "web") && !personal.length && (
                <span className="caption">在技能中心安装技能后，可将它们分配给助理。</span>
              )}
            </div>
            {drawing && (
              <span className="caption">图片生成模式下，其他技能和联网搜索会暂停使用。</span>
            )}
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn" type="button" onClick={close}>
            取消
          </button>
          <button
            className="btn primary"
            type="submit"
            disabled={!draft.name.trim() || !!error || busy}
          >
            {busy ? "保存中…" : "保存"}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
