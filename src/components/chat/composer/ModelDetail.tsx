import { Atom, Check, Eye, Minus, Wrench, Image } from "lucide-react";
import { ModelIcon } from "@/components/ui/Identity";
import type { Model } from "@/data/catalog";

const features = [
  ["绘图", "图像生成", Image],
  ["视觉", "图像理解", Eye],
  ["工具", "工具调用", Wrench],
  ["推理", "推理模式", Atom],
] as const;
export function ModelDetail({ model }: { model: Model }) {
  return (
    <div className="model-detail">
      <div className="row">
        <ModelIcon id={model.id} size={28} />
        <div className="flex-one">
          <b className="latin">{model.name}</b>
          <p className="caption">{model.family}</p>
        </div>
      </div>
      <p>{model.description}</p>
      {!model.image && (
        <div className="model-capacity">
          <div className="row spread">
            <span>上下文窗口</span>
            <b className="latin">{model.context}K</b>
          </div>
          <progress max={Math.max(1000, model.context)} value={model.context} />
        </div>
      )}
      {features
        .filter(([id]) => (model.image ? id === "绘图" || id === "视觉" : id !== "绘图"))
        .map(([id, label, Icon]) => (
          <div className="row" key={id}>
            <Icon size={15} />
            <span className="flex-one">{label}</span>
            {model.features.includes(id) ? (
              <Check size={14} />
            ) : (
              <Minus size={14} className="muted" />
            )}
          </div>
        ))}
      <span className="caption truncate latin">{model.id}</span>
    </div>
  );
}
