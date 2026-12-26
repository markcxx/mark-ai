import { Minus, Plus } from "lucide-react";
import { setPrefs, useSettings } from "@/stores/settings";
import { IconButton } from "@/components/ui/Controls";
import { ModelIcon } from "@/components/ui/Identity";
import { Slider } from "@/components/studio/Elements";
import { Row } from "./Rows";

export function SizeControl() {
  const s = useSettings();
  return (
    <Row title="聊天字号" help="在下方预览对话内容的显示效果">
      <div className="row font-control">
        <IconButton
          icon={Minus}
          label="减小字号"
          size={15}
          disabled={s.fontSize <= 13}
          onClick={() => setPrefs({ fontSize: s.fontSize - 1 })}
        />
        <Slider
          label="聊天字号"
          value={s.fontSize}
          change={(fontSize) => setPrefs({ fontSize })}
          min={13}
          max={21}
          unit=" px"
        />
        <IconButton
          icon={Plus}
          label="增大字号"
          size={15}
          disabled={s.fontSize >= 21}
          onClick={() => setPrefs({ fontSize: s.fontSize + 1 })}
        />
      </div>
    </Row>
  );
}
export function TalkSample() {
  const s = useSettings();
  return (
    <div className="talk-sample">
      <div className="sample-question">怎样安排一天的行程？</div>
      <div className="sample-answer">
        {s.showModelIcon && <ModelIcon id="sonnet" size={20} />}
        <div>
          <strong className="latin">Claude Sonnet 4.5</strong>
          {s.timeStamps && <time>10:24</time>}
          <p>留一点空白，才有偶然的发现。上午逛寺院，下午沿鸭川慢慢散步。</p>
        </div>
      </div>
    </div>
  );
}
