"use client";

import { LoaderCircle, RotateCcw, X } from "lucide-react";
import type { AttachmentUpload } from "@/hooks/use-chat-attachments";
import type { FileAttachment } from "@/lib/chat/types";
import { AttachmentImage } from "./files/AttachmentImage";
import { FileTypeIcon } from "./files/FileTypeIcon";

const chipBaseClass =
  "inline-flex h-10 max-w-full items-center gap-1.5 rounded-lg border border-black/[0.08] bg-black/[0.025] text-xs text-gray-700 transition-colors dark:border-white/[0.09] dark:bg-white/[0.045] dark:text-gray-200 md:h-9";

export function ComposerAttachments({
  attachments,
  uploads,
  onPreview,
  onRemove,
  onCancel,
  onRetry,
}: {
  attachments: FileAttachment[];
  uploads: AttachmentUpload[];
  onPreview: (file: FileAttachment) => void;
  onRemove: (id: string) => void;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  if (!attachments.length && !uploads.length) return null;
  return (
    <div
      className="flex max-h-36 flex-wrap items-center gap-1.5 overflow-y-auto px-3 pt-2.5 md:px-3.5 md:pt-3"
      aria-label="消息附件"
    >
      {attachments.map((file) =>
        file.contentType.startsWith("image/") ? (
          <div key={file.id} className={`${chipBaseClass} pl-1 pr-1`}>
            <button
              type="button"
              aria-label={`预览 ${file.name}`}
              data-markai-tooltip={file.name}
              className="flex min-w-0 items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
              onClick={() => onPreview(file)}
            >
              <span className="h-7 w-7 shrink-0 overflow-hidden rounded-md border border-black/[0.06] dark:border-white/[0.08]">
                <AttachmentImage file={file} />
              </span>
              <span className="max-w-[min(150px,42vw)] truncate">{file.name}</span>
            </button>
            <button
              type="button"
              aria-label={`移除 ${file.name}`}
              data-markai-tooltip="移除附件"
              className="flex size-8 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-black/[0.06] hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 dark:hover:bg-white/10 dark:hover:text-white md:size-6"
              onClick={() => onRemove(file.id)}
            >
              <X size={12} />
            </button>
          </div>
        ) : (
          <div key={file.id} className={`${chipBaseClass} pl-2 pr-1`}>
            <button
              type="button"
              aria-label={`预览 ${file.name}`}
              data-markai-tooltip={file.name}
              className="flex min-w-0 items-center gap-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary/25"
              onClick={() => onPreview(file)}
            >
              <FileTypeIcon
                name={file.name}
                contentType={file.contentType}
                className="size-4 shrink-0"
              />
              <span className="max-w-[min(180px,48vw)] truncate">{file.name}</span>
            </button>
            <button
              type="button"
              aria-label={`移除 ${file.name}`}
              data-markai-tooltip="移除附件"
              className="flex size-8 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-black/[0.06] hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 dark:hover:bg-white/10 dark:hover:text-white md:size-6"
              onClick={() => onRemove(file.id)}
            >
              <X size={12} />
            </button>
          </div>
        ),
      )}
      {uploads.map((file) => (
        <div key={file.id} className={`${chipBaseClass} max-w-[260px] pl-2 pr-1`}>
          {file.stage === "error" ? (
            <button
              type="button"
              className="flex min-w-0 items-center gap-1.5 text-red-500 outline-none focus-visible:ring-2 focus-visible:ring-red-400/30"
              onClick={() => onRetry(file.id)}
              aria-label={`重试上传 ${file.name}`}
              data-markai-tooltip={file.error}
            >
              <RotateCcw size={13} className="shrink-0" />
              <span className="max-w-[120px] truncate">{file.name}</span>
              <span className="shrink-0 text-[11px]">重试</span>
            </button>
          ) : (
            <div role="status" className="flex min-w-0 items-center gap-1.5">
              <LoaderCircle size={13} className="shrink-0 animate-spin text-gray-400" />
              <span
                className="max-w-[120px] truncate text-gray-700 dark:text-gray-200"
                data-markai-tooltip={file.name}
              >
                {file.name}
              </span>
              <span className="shrink-0 text-[11px] text-gray-400 dark:text-gray-500">
                {file.stage === "preparing"
                  ? "准备中"
                  : file.stage === "uploading"
                    ? "上传中"
                    : "处理中"}
              </span>
            </div>
          )}
          <button
            type="button"
            aria-label={`取消上传 ${file.name}`}
            data-markai-tooltip="移除文件"
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25 dark:hover:bg-red-500/10 md:size-6"
            onClick={() => onCancel(file.id)}
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  );
}
