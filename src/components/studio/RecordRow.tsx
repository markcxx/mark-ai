import type { ReactNode } from "react";
import { type LucideIcon } from "lucide-react";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  emblem?: ReactNode;
  children?: ReactNode;
  extra?: ReactNode;
};
export function RecordRow({ title, description, icon: Icon, emblem, children, extra }: Props) {
  return (
    <div className="record-row">
      {emblem ??
        (Icon && (
          <span className="record-icon">
            <Icon size={20} />
          </span>
        ))}
      <div className="record-text">
        <div className="row record-title">
          <span className="truncate">{title}</span>
          {extra}
        </div>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="record-actions row">{children}</div>}
    </div>
  );
}
