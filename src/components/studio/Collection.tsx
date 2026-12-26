import type { ReactNode } from "react";
import { Inbox, Plus, SearchX } from "lucide-react";
import { FilterInput } from "./SplitView";
import "@/styles/collections.css";

export function CollectionBar({
  label,
  query,
  search,
  children,
  add,
}: {
  label: string;
  query: string;
  search: (next: string) => void;
  children?: ReactNode;
  add?: [string, () => void];
}) {
  return (
    <div className="collection-bar row">
      <FilterInput label={label} value={query} change={search} />
      <span className="flex-one" />
      {children}
      {add && (
        <button className="btn" onClick={add[1]}>
          <Plus size={15} />
          {add[0]}
        </button>
      )}
    </div>
  );
}
export function EmptyRecords({ label, clear }: { label: string; clear?: () => void }) {
  const Icon = clear ? SearchX : Inbox;
  return (
    <div className="empty-records">
      <Icon size={25} strokeWidth={1.4} />
      <strong>{clear ? "没有匹配的记录" : label}</strong>
      {clear && (
        <button className="link" onClick={clear}>
          清空筛选
        </button>
      )}
    </div>
  );
}
export function EditForm({
  children,
  close,
  save,
  disabled = false,
  action = "保存",
}: {
  children: ReactNode;
  close: () => void;
  save: () => void;
  disabled?: boolean;
  action?: string;
}) {
  return (
    <form
      className="edit-collection"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled) save();
      }}
    >
      <div className="modal-body">{children}</div>
      <footer className="modal-footer">
        <button type="button" className="btn" onClick={close}>
          取消
        </button>
        <button type="submit" disabled={disabled} className="btn primary">
          {action}
        </button>
      </footer>
    </form>
  );
}
