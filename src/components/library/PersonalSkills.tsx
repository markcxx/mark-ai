import "@/styles/skill-editor.css";
import { useState } from "react";
import { BookOpenText, FileUp, PenLine, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ModalFrame, IconButton, Toggle } from "@/components/ui/Controls";
import { ui } from "@/stores/ui";
import { saveSkill, useSkills, removeSkill, type PersonalSkill } from "@/stores/skills";
import { currentOptions, setOptions, useChat } from "@/stores/chat";
import { requireAccount } from "@/stores/runtime";
import { tools } from "@/data/catalog";

export function SkillEditor({ item, close }: { item: PersonalSkill; close: () => void }) {
  const [draft, set] = useState(item);
  const others = useSkills((s) => s.items);
  const duplicate =
    others.some(
      (k) => k.id !== draft.id && (k.name === draft.name.trim() || k.command === draft.command),
    ) || tools.some((k) => k.id === draft.command);
  const valid =
    draft.name.trim() && draft.prompt.trim() && /^[\w-]{1,32}$/.test(draft.command) && !duplicate;
  async function read(file?: File) {
    if (!file) return;
    if (file.size > 32000) {
      toast.error("技能文件不能超过 32 KB");
      return;
    }
    let source: string;
    try {
      source = await file.text();
    } catch {
      toast.error("无法读取该文件，请选择纯文本或 Markdown 文档");
      return;
    }
    const raw = source.replaceAll("\r\n", "\n");
    const meta = raw.match(/^---\n([\s\S]+?)\n---\s*/);
    const field = (key: string) =>
      meta?.[1]
        .match(new RegExp("^" + key + ":\\s*(.+)$", "m"))?.[1]
        ?.replace(/^['"]|['"]$/g, "")
        .trim() || "";
    const name = field("name") || file.name.replace(/\.md$/i, "");
    set({
      ...draft,
      name: name.slice(0, 30),
      description: field("description").slice(0, 150),
      prompt: raw
        .slice(meta?.[0].length || 0)
        .trim()
        .slice(0, 12000),
      command: name
        .toLowerCase()
        .replace(/\s+/g, "-")
        .replace(/[^\w-]/g, "")
        .slice(0, 32),
    });
  }
  return (
    <ModalFrame title={item.name ? "编辑技能" : "新建技能"} onClose={close}>
      <form
        className="personal-skill-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          saveSkill({ ...draft, name: draft.name.trim(), prompt: draft.prompt.trim() });
          toast.success("技能已保存，输入 /" + draft.command + " 加载");
          close();
        }}
      >
        <div className="modal-body stack">
          <div className="row spread">
            <span className="caption">只加载文字指令，不执行文件内的脚本。</span>
            <label className="btn sm">
              <FileUp size={15} />
              导入 Markdown
              <input
                type="file"
                className="sr-only"
                accept=".md,.txt"
                onChange={(e) => void read(e.target.files?.[0])}
              />
            </label>
          </div>
          <label>
            技能名称
            <input
              className="field"
              maxLength={30}
              placeholder="例如，技术文档审校"
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            快捷命令
            <input
              className="field"
              maxLength={32}
              placeholder="例如，proofread"
              value={draft.command}
              onChange={(e) =>
                set({ ...draft, command: e.target.value.replace(/^\//, "").toLowerCase() })
              }
            />
          </label>
          <span className={duplicate ? "danger caption" : "caption"}>
            {duplicate ? "命令或技能名已经存在" : "输入英文字母、数字、下划线或短横线"}
          </span>
          <label>
            用途
            <input
              className="field"
              placeholder="说明什么时候使用这项技能"
              maxLength={150}
              value={draft.description}
              onChange={(e) => set({ ...draft, description: e.target.value })}
            />
          </label>
          <label>
            技能指令
            <textarea
              className="field"
              maxLength={12000}
              rows={7}
              placeholder="描述处理步骤、需要保留的内容和期望的输出格式…"
              value={draft.prompt}
              onChange={(e) => set({ ...draft, prompt: e.target.value })}
            />
          </label>
        </div>
        <footer className="modal-footer">
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button className="btn primary" disabled={!valid}>
            保存技能
          </button>
        </footer>
      </form>
    </ModalFrame>
  );
}
export function PersonalSkills({ query }: { query: string }) {
  const skills = useSkills((s) => s.items);
  const ids = useChat(currentOptions).personal || [];
  const [item, edit] = useState<PersonalSkill | null>(null);
  return (
    <section className="personal-skills">
      <div className="row spread">
        <h3>我的技能</h3>
        <button
          className="btn sm"
          onClick={() => {
            if (requireAccount())
              edit({ name: "", command: "", prompt: "", description: "", id: crypto.randomUUID() });
          }}
        >
          <Plus size={14} />
          新建技能
        </button>
      </div>
      {!skills.length && (
        <p className="caption">保存常用指令或导入 SKILL.md，在输入框中键入 / 调用。</p>
      )}
      {skills
        .filter((k) =>
          (k.name + k.command + k.description).toLowerCase().includes(query.toLowerCase().trim()),
        )
        .map((k) => (
          <div key={k.id} className="library-line">
            <button className="library-entry" onClick={() => edit(k)}>
              <span className="tool-mark">
                <BookOpenText size={18} />
              </span>
              <span className="flex-one">
                <span className="row">
                  <b>{k.name}</b>
                  <span className="caption">/{k.command}</span>
                </span>
                <span className="item-subtitle">{k.description || k.prompt.slice(0, 120)}</span>
              </span>
            </button>
            <div className="row">
              <IconButton label={"编辑" + k.name} icon={PenLine} onClick={() => edit(k)} />
              <IconButton
                label={"删除" + k.name}
                icon={Trash2}
                onClick={() =>
                  ui.show({
                    type: "confirm",
                    title: "移除「" + k.name + "」？",
                    detail: "移除技能后会保留已有的对话内容。",
                    action: "移除",
                    onConfirm: () => removeSkill(k.id),
                  })
                }
              />
              <Toggle
                label={"当前对话启用" + k.name}
                value={ids.includes(k.id)}
                onChange={(on) =>
                  setOptions({ personal: on ? [...ids, k.id] : ids.filter((v) => v !== k.id) })
                }
              />
            </div>
          </div>
        ))}
      {item && <SkillEditor item={item} close={() => edit(null)} />}
    </section>
  );
}
