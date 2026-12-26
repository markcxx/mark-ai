import type { ReactNode } from "react";
import { Toggle } from "@/components/ui/Controls";
export function Row({
  title,
  help,
  children,
  stack = false,
}: {
  title: string;
  help?: string;
  children: ReactNode;
  stack?: boolean;
}) {
  return (
    <div data-setting={title} className={"setting-row" + (stack ? " stacked" : "")}>
      <div className="setting-text">
        <span className="title-sm">{title}</span>
        {help && <p>{help}</p>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  );
}
export function SwitchRow({
  title,
  help,
  value,
  change,
}: {
  title: string;
  help?: string;
  value: boolean;
  change: (value: boolean) => void;
}) {
  return (
    <Row title={title} help={help}>
      <Toggle label={title} value={value} onChange={change} />
    </Row>
  );
}
