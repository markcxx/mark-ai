import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText, MessageSquare, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { IconButton, ModalFrame } from "@/components/ui/Controls";
import { LoadState } from "@/components/studio/LoadState";
import { TextTabs } from "@/components/studio/Elements";
import { useRemote } from "@/hooks/useRemote";
import { useRuntime } from "@/stores/runtime";
import type { Member } from "@/stores/members";
import { dateLabel, timeLabel } from "@/lib/actions";
import { api, warn } from "@/lib/api";
import { deviceInfo } from "@/lib/device";
import { fileSize } from "../../../shared/files";
import {
  resourceLabels,
  type MemberResources as Page,
  type ResourceType,
} from "../../../shared/member-resources";

function ResourcePage({
  user,
  kind,
  page,
  changePage,
}: {
  user: string;
  kind: ResourceType;
  page: number;
  changePage: (n: number) => void;
}) {
  const remote = useRemote<Page>(
    "admin/member-resources?" + new URLSearchParams({ user, kind, page: String(page) }),
  );
  const { data, reload } = remote;
  const [selected, select] = useState<string[]>([]);
  const [confirm, ask] = useState(false);
  const [saving, save] = useState(false);
  const shared = useRuntime((s) => !!s.directory);
  if (!data || remote.error) return <LoadState {...remote} />;
  const items = data.items
    .filter((r) => selected.includes(r.id))
    .map(({ id, revision }) => ({ id, revision }));
  async function remove() {
    save(true);
    try {
      const { changed } = await api<{ changed: number }>("admin/member-resources", "DELETE", {
        user,
        kind,
        items,
      });
      toast.success(
        kind === "devices" ? "已退出 " + changed + " 台设备" : "已删除 " + changed + " 项",
      );
      select([]);
      reload();
    } catch (e) {
      warn(e);
      reload();
    } finally {
      ask(false);
      save(false);
    }
  }
  const note =
    kind === "devices"
      ? shared
        ? "退出设备后，对方需要重新登录。"
        : "退出后该设备将需要重新登录。"
      : data.cloud
        ? "移除会永久删除对应的云端文件。"
        : "仅显示新工作台的" + resourceLabels[kind] + "信息。";
  const action = kind === "devices" ? "退出设备" : "永久删除";
  const detail =
    kind === "devices"
      ? "选中的设备需要重新登录。"
      : kind === "threads"
        ? "删除后，关联的公开分享也会失效。此操作无法撤销。"
        : (data.cloud ? "云端文件也会被删除。" : "") +
          "对话和分享中的对应附件将无法打开。此操作无法撤销。";
  return (
    <>
      <p className="caption">{note}</p>
      <div className="resource-toolbar row">
        <label className="row">
          <input
            type="checkbox"
            checked={!!data.items.length && data.items.length === items.length}
            disabled={!data.items.length || confirm}
            onChange={(e) => select(e.target.checked ? data.items.map((i) => i.id) : [])}
          />
          选择本页
        </label>
        <span className="flex-one" />
        <span className="caption">
          共 {data.total} 项{data.bytes != null ? " · " + fileSize(data.bytes) : ""}
        </span>
        <IconButton
          icon={RefreshCw}
          label="刷新列表"
          size={15}
          disabled={saving || remote.loading}
          onClick={() => {
            select([]);
            ask(false);
            reload();
          }}
        />
      </div>
      <div className="resource-list" data-kind={kind}>
        {data.items.map((r) => {
          const device = kind === "devices" ? deviceInfo(r.name) : null;
          const Icon = device?.icon ?? (kind === "files" ? FileText : MessageSquare);
          return (
            <label key={r.id} className="row">
              <input
                type="checkbox"
                checked={selected.includes(r.id)}
                disabled={confirm}
                onChange={(e) =>
                  select(
                    e.target.checked ? [...selected, r.id] : selected.filter((id) => id !== r.id),
                  )
                }
              />
              <Icon size={17} />
              <span className="flex-one">
                <b className="truncate">{device?.name || r.name}</b>
                <small>
                  {dateLabel(r.time)} {timeLabel(r.time)}{" "}
                  {kind === "threads"
                    ? (r.removed ? " · 回收站" : "") + " · " + r.count + " 轮"
                    : kind === "files"
                      ? " · " + (r.output ? "生成" : "上传") + " · " + fileSize(r.size ?? 0)
                      : " · 最近活跃"}
                </small>
              </span>
            </label>
          );
        })}
        {!data.items.length && <div className="empty">暂无{resourceLabels[kind]}</div>}
      </div>
      {confirm ? (
        <div className="resource-confirm" role="alert">
          <strong>
            确认{action}（{items.length} 项）？
          </strong>
          <p className="caption">{detail}</p>
          <div className="row">
            <button className="btn sm" disabled={saving} onClick={() => ask(false)}>
              取消
            </button>
            <button className="btn sm danger" disabled={saving} onClick={() => void remove()}>
              确认{action}
            </button>
          </div>
        </div>
      ) : (
        <div className="resource-footer row">
          <button
            className="btn sm danger"
            disabled={!items.length || remote.loading}
            onClick={() => ask(true)}
          >
            {action}
            {items.length ? "（" + items.length + "）" : ""}
          </button>
          <span className="flex-one" />
          {data.pages > 1 && (
            <>
              <IconButton
                label="上一页"
                icon={ChevronLeft}
                disabled={data.page === 1}
                onClick={() => changePage(data.page - 1)}
              />
              <small>
                {data.page}/{data.pages}
              </small>
              <IconButton
                label="下一页"
                icon={ChevronRight}
                disabled={data.page >= data.pages}
                onClick={() => changePage(data.page + 1)}
              />
            </>
          )}
        </div>
      )}
    </>
  );
}
export function MemberResources({ member, close }: { member: Member; close: () => void }) {
  const [kind, choose] = useState<ResourceType>("devices");
  const [page, go] = useState(1);
  return (
    <ModalFrame title="设备与数据" onClose={close} className="member-resources">
      <div className="modal-body">
        <h3 className="truncate">{member.name}</h3>
        <p className="caption truncate">{member.email}</p>
        <TextTabs
          label="成员资源"
          value={kind}
          options={[
            ["devices", "登录设备"],
            ["threads", "对话"],
            ["files", "文件"],
          ]}
          onChange={(v) => {
            choose(v);
            go(1);
          }}
        />
        <ResourcePage key={kind + page} user={member.id} kind={kind} page={page} changePage={go} />
      </div>
    </ModalFrame>
  );
}
