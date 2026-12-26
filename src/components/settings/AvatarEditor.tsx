import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Area } from "react-easy-crop";
import { ImagePlus, PenLine, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/Identity";
import { EmojiPicker, avatars } from "@/components/ui/EmojiPicker";
import { ModalFrame } from "@/components/ui/Controls";
import { fileSize } from "../../../shared/files";
import { setPrefs, useSettings } from "@/stores/settings";
import { useRuntime } from "@/stores/runtime";
import { api, warn } from "@/lib/api";
import { flush } from "@/lib/sync";
import { Row } from "./Rows";

const Cropper = lazy(() => import("react-easy-crop"));

function CropPhoto({ file, close }: { file: File; close: () => void }) {
  const actor = useRuntime((s) => s.actor);
  const shared = useRuntime((s) => s.fileLimits?.sharedAvatar);
  const [zoom, setZoom] = useState(1);
  const [crop, move] = useState({ x: 0, y: 0 });
  const [area, select] = useState<Area>();
  const [busy, working] = useState(false);
  const [failed, broken] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const [url, preview] = useState("");
  useEffect(() => {
    const link = URL.createObjectURL(file);
    preview(link);
    return () => URL.revokeObjectURL(link);
  }, [file]);
  async function save() {
    const image = frame.current?.querySelector("img");
    if (!actor || !area || !image || busy) return;
    working(true);
    try {
      // Only the selected square leaves the browser. Do not upload the original file.
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 384;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        toast.error("当前浏览器无法裁剪图片");
        return;
      }
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, 384, 384);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
      if (!blob) {
        toast.error("无法压缩图片，请尝试更新浏览器");
        return;
      }
      const data = new FormData();
      data.append("file", blob, "avatar.png");
      const { avatar } = await api<{ avatar: string }>("profile/avatar", "POST", data);
      useRuntime.setState({ actor: { ...actor, avatar } });
      setPrefs({ avatar: "account" });
      close();
      await flush("preferences");
      toast.success(shared ? "已更新站点头像" : "头像已更新");
    } catch (e) {
      warn(e);
    } finally {
      working(false);
    }
  }
  return (
    <ModalFrame
      title="调整头像"
      className="crop-dialog"
      onClose={() => {
        if (!busy) close();
      }}
    >
      <div className="modal-body">
        <div className="crop-stage" ref={frame}>
          {failed ? (
            <p role="alert">无法读取图片，请重新选择</p>
          ) : (
            <Suspense fallback={<div className="crop-skeleton" />}>
              {url && (
                <Cropper
                  image={url}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  onCropChange={move}
                  onZoomChange={setZoom}
                  mediaProps={{ onError: () => broken(true) }}
                  cropperProps={{ "aria-label": "拖动或使用方向键调整照片位置" }}
                  onCropComplete={(_, pixels) => select(pixels)}
                />
              )}
            </Suspense>
          )}
        </div>
        <label className="crop-scale">
          <ZoomOut size={16} />
          <input
            type="range"
            aria-label="缩放头像"
            min={1}
            max={3}
            step={0.01}
            value={zoom}
            aria-valuetext={Math.round(zoom * 100) + "%"}
            onChange={(e) => setZoom(+e.target.value)}
          />
          <ZoomIn size={16} />
        </label>
        <p className="caption">
          {shared
            ? "头像将同步到所有设备，可通过公开链接访问。"
            : "仅保存裁剪后的图片。可拖动照片或用方向键调整位置。"}
        </p>
      </div>
      <footer className="modal-footer">
        <button className="btn" onClick={close} disabled={busy}>
          取消
        </button>
        <button className="btn primary" disabled={!area || busy || failed} onClick={save}>
          {busy ? "保存中…" : "保存头像"}
        </button>
      </footer>
    </ModalFrame>
  );
}

export function AvatarEditor() {
  const input = useRef<HTMLInputElement>(null);
  const [file, set] = useState<File>();
  const actor = useRuntime((s) => s.actor);
  const max = useRuntime((s) => s.fileLimits?.maxAvatar ?? 5 * 1024 * 1024);
  const avatar = useSettings((s) => s.avatar);
  function open(file?: File) {
    if (!file) return;
    if (
      !file.size ||
      file.size > max ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      toast.error("请选择 " + fileSize(max) + " 以内的 PNG、JPG 或 WebP 图片");
      return;
    }
    set(file);
  }
  return (
    <Row title="头像">
      {actor?.avatar && avatar !== "account" && (
        <button className="plain-btn" onClick={() => setPrefs({ avatar: "account" })}>
          恢复头像
        </button>
      )}
      <button className="btn sm" onClick={() => input.current?.click()}>
        <ImagePlus size={14} />
        上传头像
      </button>
      <input
        type="file"
        aria-label="头像图片"
        ref={input}
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          open(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="avatar-editor">
        <Avatar size={40} />
        <EmojiPicker
          label="选择个人头像"
          value={avatar}
          change={(avatar) => setPrefs({ avatar })}
          items={avatars}
        />
        <span>
          <PenLine size={14} />
        </span>
      </div>
      {file && <CropPhoto file={file} close={() => set(undefined)} />}
    </Row>
  );
}
