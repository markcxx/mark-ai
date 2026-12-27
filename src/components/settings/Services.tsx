import { MessagesSquare, Images, Settings2 } from "lucide-react";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { initialPrefs, getModel, type Model } from "@/data/catalog";
import { setGeneration, setTask, useGeneration, allowTask } from "@/stores/generation";
import { useAvailableModels, useProviders } from "@/stores/providers";
import { useRuntime } from "@/stores/runtime";
import { setPrefs, useSettings } from "@/stores/settings";
import { openAdmin, openSettings } from "@/stores/studio";
import { Toggle } from "@/components/ui/Controls";
import { Jump, Section } from "@/components/studio/Elements";
import { ModelChoice } from "./ModelChoice";
import { Row } from "./Rows";

const text = (model: Model) => !model.image;
const visual = (model: Model) => text(model) && model.features.includes("视觉");
const image = (model: Model) => !!model.image;
const follow = { key: "follow", title: "跟随消息模型" };

export function Services() {
  const admin = useRuntime((s) => s.admin);
  const site = useProviders((s) => s.facilities);
  const models = useAvailableModels();
  const { tasks, offTasks, autoCompress, autoVisionRoute } = useGeneration();
  const { auxiliary, autoTitle, nextPrompts, ttsEngine } = useSettings();
  const picks = (id: string) => [
    { key: "system", title: id ? "系统默认 · " + getModel(id).name : "系统默认" },
    follow,
  ];
  const choose = (key: keyof typeof auxiliary) => (value: string) =>
    setPrefs({ auxiliary: { ...auxiliary, [key]: value } });
  const reset = () => {
    setPrefs({ auxiliary: initialPrefs.auxiliary });
    setGeneration({ tasks: {} });
    toast.success("已恢复系统默认模型");
  };
  const rows = [
    {
      key: "title",
      name: "对话标题",
      help: "首轮回复后自动提炼简短标题。",
      enabled: autoTitle,
      change: (on: boolean) => setPrefs({ autoTitle: on }),
    },
    {
      key: "translate",
      name: "翻译模型",
      help: "只翻译选中的消息，保留代码与格式。",
      enabled: !offTasks.includes("translate"),
      change: (on: boolean) => allowTask("translate", on),
    },
    {
      key: "followup",
      name: "推荐追问",
      help: "根据最近一组问答生成后续问题。",
      enabled: nextPrompts,
      change: (on: boolean) => setPrefs({ nextPrompts: on }),
    },
    {
      key: "summary",
      name: "上下文压缩",
      help: "达到上下文阈值后，将较早的问答整理成摘要。",
      enabled: autoCompress,
      change: (on: boolean) => setGeneration({ autoCompress: on }),
    },
  ] as const;
  const availableImage = models.find(image);
  return (
    <>
      <Section
        title="对话辅助"
        icon={MessagesSquare}
        tone="blue"
        aside={
          <button className="plain-btn" onClick={reset}>
            <RotateCcw size={14} />
            恢复默认模型
          </button>
        }
      >
        {rows.map((item) => (
          <Row key={item.key} title={item.name} help={item.help}>
            {item.enabled && (
              <ModelChoice
                label={item.name}
                filter={text}
                recommend={picks(item.key === "translate" ? site.translation : site.title)}
                value={item.key === "followup" ? tasks.followup || "system" : auxiliary[item.key]}
                change={
                  item.key === "followup" ? (value) => setTask("followup", value) : choose(item.key)
                }
              />
            )}
            {!item.enabled && <span className="caption">已关闭</span>}
            <Toggle label={"启用" + item.name} value={item.enabled} onChange={item.change} />
          </Row>
        ))}
      </Section>
      <Section title="图片与语音" icon={Images} tone="violet">
        <Row
          title="图片理解"
          help="默认使用 Auto 对话模型。单独指定其他型号后，含图片的提问会改用指定型号。"
        >
          {models.some(visual) ? (
            <>
              {autoVisionRoute && (
                <ModelChoice
                  label="图片理解"
                  filter={visual}
                  value={auxiliary.vision}
                  recommend={[{ key: "system", title: "跟随 Auto 模型" }]}
                  change={choose("vision")}
                />
              )}
              <Toggle
                label="单独配置图片理解模型"
                value={autoVisionRoute}
                onChange={(on) => setGeneration({ autoVisionRoute: on })}
              />
            </>
          ) : (
            <Jump onClick={() => openSettings("providers")}>查找视觉模型</Jump>
          )}
        </Row>
        <Row title="图片生成" help="通过 /draw 调用绘图技能时使用，也可以直接选择图片模型。">
          {availableImage ? (
            <ModelChoice
              label="图片生成"
              filter={image}
              value={tasks.draw || "system"}
              recommend={[{ key: "system", title: "自动 · " + availableImage.name }]}
              change={(v) => setTask("draw", v)}
            />
          ) : (
            <Jump onClick={() => openSettings("providers")}>查找绘图模型</Jump>
          )}
        </Row>
        <Row
          title="语音朗读"
          help={
            ttsEngine === "browser"
              ? "使用当前浏览器的系统声音。"
              : site.speech.configured
                ? site.speech.model + " · " + site.speech.voice
                : "请先配置云端语音服务。"
          }
        >
          <Jump onClick={() => openSettings("voice")}>音色与语速</Jump>
        </Row>
      </Section>
      {admin && (
        <Section title="站点默认值" icon={Settings2} tone="emerald">
          <Row
            title="系统服务"
            help="集中维护全站默认模型、语音和检索服务。个人选择仅对当前账号有效。"
          >
            <button className="btn sm" onClick={() => openAdmin("facilities")}>
              管理服务
              <ArrowUpRight size={14} />
            </button>
          </Row>
        </Section>
      )}
    </>
  );
}
