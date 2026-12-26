import { useState } from "react";
import { Check, CircleAlert, Image, LoaderCircle, MessageCircle, Wrench, Zap } from "lucide-react";
import { toast } from "sonner";
import { modeLabels, type CheckMode, type CheckStamp } from "../../../shared/model-checks";
import { Hint, IconButton, Menu, MenuItem } from "@/components/ui/Controls";
import type { HostedModel } from "@/data/providers";
import { warn } from "@/lib/api";
import { checkModel, useProviders } from "@/stores/providers";
import { ui } from "@/stores/ui";

function elapsed(ms: number) {
  return ms < 1000 ? ms + " ms" : (ms / 1000).toFixed(1) + " 秒";
}

function detail(mode: CheckMode, result: CheckStamp) {
  const outcome = result.ok ? ["已验证", elapsed(result.latency)].join(" · ") : result.error;
  return [
    modeLabels[mode],
    outcome,
    new Date(result.time).toLocaleString("zh-CN", { hour12: false }),
  ].join(" · ");
}

export function CheckSummary({ id }: { id: string }) {
  const result = useProviders((s) => s.checks[id]);
  if (!result) return null;
  return (
    <span className="model-evidence row">
      {(["chat", "tools", "image"] as const).map((mode) => {
        const stamp = result[mode];
        if (!stamp) return null;
        const label = detail(mode, stamp);
        return (
          <Hint key={mode} label={label}>
            <span className={stamp.ok ? "verified" : "failed"} tabIndex={0} aria-label={label}>
              {stamp.ok ? <Check size={11} /> : <CircleAlert size={11} />}
              {modeLabels[mode]}
            </span>
          </Hint>
        );
      })}
    </span>
  );
}

export function ModelCheckMenu({ providerId, model }: { providerId: string; model: HostedModel }) {
  const [busy, setBusy] = useState(false);
  const checks = useProviders((s) => s.checks[model.id]);
  async function test(mode: CheckMode) {
    if (busy) return;
    setBusy(true);
    const label = model.name + " · " + modeLabels[mode];
    const id = toast.loading(label + "测试中…", { duration: Infinity });
    try {
      const stamp = await checkModel(providerId, model.id, mode);
      if (stamp.ok)
        toast.success(label + "验证通过 · " + elapsed(stamp.latency), { id, duration: 3800 });
      else toast.error(stamp.error || label + "验证失败", { id, duration: 6500 });
    } catch (e) {
      toast.dismiss(id);
      warn(e);
    } finally {
      setBusy(false);
    }
  }
  const modes: CheckMode[] = model.image ? ["image"] : ["chat", "tools"];
  return (
    <Menu
      className="model-check-menu"
      trigger={
        <IconButton
          label={"测试 " + model.name}
          icon={busy ? LoaderCircle : Zap}
          size={15}
          disabled={busy}
          className={busy ? "spin" : ""}
        />
      }
    >
      <div className="menu-label">仅测试当前渠道 · 会消耗上游用量</div>
      {modes.map((mode) => {
        const last = checks?.[mode];
        return (
          <MenuItem
            key={mode}
            icon={{ image: Image, chat: MessageCircle, tools: Wrench }[mode]}
            onSelect={() => {
              if (mode === "image")
                ui.show({
                  type: "confirm",
                  title: "生成一张测试图？",
                  detail:
                    "将通过 " +
                    model.name +
                    " 生成并解码一张图片，可能产生上游费用。测试图片不会保存到资料库。",
                  action: "生成测试图",
                  onConfirm: () => test(mode),
                });
              else void test(mode);
            }}
          >
            <span className="probe-action">
              {{ chat: "测试对话", tools: "验证工具调用与回填", image: "生成测试图" }[mode]}
              {last && <small className={last.ok ? "" : "danger"}>{detail(mode, last)}</small>}
            </span>
          </MenuItem>
        );
      })}
    </Menu>
  );
}
