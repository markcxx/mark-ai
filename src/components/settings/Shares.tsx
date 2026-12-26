import { Share2 } from "lucide-react";
import { Link2, Copy, ExternalLink, Unlink, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Section, BadgeText } from "@/components/studio/Elements";
import { RecordRow } from "@/components/studio/RecordRow";
import { LoadState } from "@/components/studio/LoadState";
import { IconButton } from "@/components/ui/Controls";
import { useRemote } from "@/hooks/useRemote";
import { ui } from "@/stores/ui";
import { api, warn } from "@/lib/api";
import { copy } from "@/lib/actions";
type Link = { id: string; title: string; created: number; expires?: number };
export function Shares() {
  const links = useRemote<Link[]>("shares");
  const revoke = (link: Link) =>
    ui.show({
      type: "confirm",
      title: "撤销分享链接？",
      detail: "撤销后，任何人都无法再通过此链接查看「" + link.title + "」。原对话会保留。",
      action: "撤销分享",
      onConfirm: async () => {
        try {
          await api("shares/" + link.id, "DELETE");
          links.reload();
          toast.success("已撤销分享");
        } catch (e) {
          warn(e);
        }
      },
    });
  if (!links.data || links.error) return <LoadState {...links} />;
  return (
    <Section
      title="已分享的对话"
      icon={Share2}
      tone="blue"
      badge={<BadgeText>{links.data.length}</BadgeText>}
      description="持有链接的人可查看创建时的快照。仅可下载分享时勾选的附件，撤销链接后停止提供下载。"
      aside={<IconButton icon={RefreshCw} size={15} label="刷新链接" onClick={links.reload} />}
    >
      {!links.data.length && (
        <RecordRow
          icon={Link2}
          title="还没有分享链接"
          description="在对话右上角点「分享」，选择要公开的问答并创建链接。"
        />
      )}
      {links.data.map((link) => {
        const url = location.origin + "/share/" + link.id;
        const expired = link.expires && link.expires <= Date.now();
        return (
          <RecordRow
            key={link.id}
            icon={Link2}
            title={link.title}
            description={
              "创建于 " +
              new Date(link.created).toLocaleString("zh-CN") +
              (expired
                ? " · 已过期"
                : link.expires
                  ? " · " + new Date(link.expires).toLocaleDateString("zh-CN") + " 到期"
                  : " · 长期有效")
            }
          >
            <IconButton
              disabled={!!expired}
              label="复制分享链接"
              icon={Copy}
              size={16}
              onClick={() => copy(url)}
            />
            <IconButton
              disabled={!!expired}
              label="打开快照"
              icon={ExternalLink}
              size={16}
              onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
            />
            <IconButton label="撤销分享" icon={Unlink} size={16} onClick={() => revoke(link)} />
          </RecordRow>
        );
      })}
    </Section>
  );
}
