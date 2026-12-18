"use client";

import type { RefObject } from "react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ChevronDown,
  CornerDownRight,
  LoaderCircle,
  SendHorizontal,
  Square,
  X,
} from "lucide-react";

import type {
  ConfiguredModel,
  FileAttachment,
  Message,
  QueuedChatMessage,
  QuotedSelection,
} from "@/lib/chat/types";
import { isImageGenerationModel } from "@/lib/chat/image-models";
import { getModelDisplayName } from "@/lib/chat/helpers";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/useUIStore";
import { ComposerMenu } from "./ComposerMenu";
import { ContextWindowIndicator } from "./ContextWindowIndicator";
import { FilePreviewDialog } from "./FilePreviewDialog";
import { NewModelsBar } from "./NewModelsBar";
import { ModelSelectorDialog } from "./ModelSelectorDialog";
import { ModelBrandIcon } from "./ModelBrandIcon";
import { ComposerAttachments } from "./ComposerAttachments";
import type { AttachmentUpload } from "@/hooks/use-chat-attachments";

export function ChatInput({
  availableModels,
  input,
  isLoading,
  isLoadingModels,
  modelSearchKeyword,
  messages,
  onAttachment,
  onDropFiles,
  attachments,
  attachmentUploading,
  uploads,
  onCancelUpload,
  onRetryUpload,
  onRemoveAttachment,
  onInput,
  onKeyDown,
  onPaste,
  onClearQuote,
  onScrollToBottom,
  onCancelQueuedMessage,
  onSendQueuedMessageNow,
  onSend,
  placement = "bottom",
  providerNames,
  pendingQuote,
  queuedMessage,
  showScrollToBottom = false,
  selectedModel,
  selectedModelKey,
  setModelSearchKeyword,
  setSelectedModelKey,
  textareaRef,
  webSearchEnabled,
  onToggleWebSearch,
}: {
  availableModels: ConfiguredModel[];
  attachments: FileAttachment[];
  attachmentUploading: boolean;
  uploads: AttachmentUpload[];
  onCancelUpload: (id: string) => void;
  onRetryUpload: (id: string) => void;
  input: string;
  isLoading: boolean;
  isLoadingModels: boolean;
  modelSearchKeyword: string;
  messages: Message[];
  onAttachment: () => void;
  onDropFiles: (files: File[] | FileList) => Promise<void>;
  onRemoveAttachment: (id: string) => void;
  onInput: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  onClearQuote: () => void;
  onScrollToBottom?: () => void;
  onCancelQueuedMessage: () => void;
  onSendQueuedMessageNow: () => void;
  onSend: () => void;
  placement?: "bottom" | "center";
  providerNames: Record<string, string>;
  pendingQuote: QuotedSelection | null;
  queuedMessage: QueuedChatMessage | null;
  showScrollToBottom?: boolean;
  selectedModel?: ConfiguredModel;
  selectedModelKey: string;
  setModelSearchKeyword: (keyword: string) => void;
  setSelectedModelKey: (key: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  webSearchEnabled: boolean;
  onToggleWebSearch: () => void;
}) {
  const dragDepthRef = useRef(0);
  const [attachmentDragActive, setAttachmentDragActive] = useState(false);
  const [isModelDialogOpen, setIsModelDialogOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState<FileAttachment | null>(null);
  const wideChatMode = useUIStore((state) => state.wideChatMode);
  const hasDraft = Boolean(input.trim() || attachments.length > 0);
  const stopping = isLoading && !hasDraft;
  const imageGenerationModel = isImageGenerationModel(selectedModel?.id);
  const composerRef = useRef<HTMLDivElement>(null);
  const modelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (placement !== "bottom" || !composerRef.current) return;
    const composer = composerRef.current;
    const panel = composer.closest("main");
    if (!panel) return;
    const scrollArea = panel.querySelector<HTMLElement>("[data-chat-message-scroll]");
    const updateHeight = () => {
      panel.style.setProperty("--chat-composer-height", `${composer.offsetHeight}px`);
      if (scrollArea) {
        panel.style.setProperty(
          "--chat-scrollbar-width",
          `${scrollArea.offsetWidth - scrollArea.clientWidth}px`,
        );
      }
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(composer);
    if (scrollArea) observer.observe(scrollArea);
    return () => {
      observer.disconnect();
      panel.style.removeProperty("--chat-composer-height");
      panel.style.removeProperty("--chat-scrollbar-width");
    };
  }, [placement]);

  const selectedModelLabel = selectedModel
    ? selectedModel.presentation?.displayName || getModelDisplayName(selectedModel.id)
    : "";
  const sendActionLabel = stopping ? "停止生成" : isLoading ? "加入待发送" : "发送消息";

  return (
    <>
      <div
        ref={composerRef}
        className={cn(
          placement === "bottom"
            ? "absolute bottom-0 left-0 right-[var(--chat-scrollbar-width,0px)] z-20 flex justify-center bg-[var(--chat-panel-bg)] px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5 md:px-8 md:pb-5"
            : "w-full",
        )}
      >
        <div
          className={cn(
            "relative flex w-full flex-col transition-[max-width] duration-300 ease-out",
            placement === "bottom"
              ? wideChatMode
                ? "pointer-events-auto max-w-full"
                : "pointer-events-auto max-w-[840px]"
              : "max-w-[740px]",
          )}
        >
          {placement === "bottom" && showScrollToBottom && onScrollToBottom && (
            <button
              className="mx-auto mb-2 flex h-8 items-center gap-1.5 rounded-xl border border-black/[0.08] bg-[var(--chat-input-bg)] px-3 text-xs font-medium text-gray-600 shadow-[0_4px_14px_rgba(15,23,42,0.08)] transition-colors hover:border-black/[0.15] hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 dark:border-white/[0.1] dark:text-gray-300 dark:shadow-[0_6px_18px_rgba(0,0,0,0.3)] dark:hover:text-white"
              onClick={onScrollToBottom}
              type="button"
            >
              <ArrowDown size={13} />
              回到底部
            </button>
          )}
          {queuedMessage && (
            <div className="relative z-10 mx-auto -mb-1 flex h-10 w-[calc(100%-24px)] min-w-0 items-center rounded-xl border border-black/[0.08] bg-[var(--chat-input-bg)] pl-3 pr-1 text-xs text-gray-500 shadow-[0_4px_14px_rgba(15,23,42,0.06)] dark:border-white/[0.1] dark:text-gray-400 dark:shadow-[0_6px_18px_rgba(0,0,0,0.28)] md:h-9">
              <LoaderCircle className="shrink-0 animate-spin text-primary" size={13} />
              <span className="ml-2 shrink-0 font-medium text-gray-700 dark:text-gray-200">
                等待发送
              </span>
              <span className="ml-2 min-w-0 flex-1 truncate">
                {queuedMessage.content}
                {queuedMessage.attachments.length > 0
                  ? ` · ${queuedMessage.attachments.length} 个附件`
                  : ""}
                {queuedMessage.quote ? " · 含引用" : ""}
              </span>
              <button
                aria-label="立即发送待发送消息"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-black/[0.05] hover:text-gray-900 dark:hover:bg-white/[0.08] dark:hover:text-white md:h-7 md:w-7"
                data-markai-tooltip="停止当前回复并立即发送"
                onClick={onSendQueuedMessageNow}
                type="button"
              >
                <SendHorizontal size={13} />
              </button>
              <button
                aria-label="取消待发送消息"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-black/[0.05] hover:text-red-500 dark:hover:bg-white/[0.08] md:h-7 md:w-7"
                data-markai-tooltip="取消待发送"
                onClick={onCancelQueuedMessage}
                type="button"
              >
                <X size={13} />
              </button>
            </div>
          )}
          <div
            className="relative z-20 flex flex-col rounded-xl border border-black/[0.09] bg-[var(--chat-input-bg)] shadow-[0_2px_12px_rgba(15,23,42,0.04),0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] duration-200 focus-within:border-black/[0.2] focus-within:ring-[3px] focus-within:ring-primary/[0.08] dark:border-white/[0.1] dark:shadow-[0_6px_24px_rgba(0,0,0,0.32)] dark:focus-within:border-white/[0.22] dark:focus-within:ring-white/[0.06]"
            onDragEnter={(event) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              dragDepthRef.current += 1;
              setAttachmentDragActive(true);
            }}
            onDragLeave={(event) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
              if (dragDepthRef.current === 0) setAttachmentDragActive(false);
            }}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              event.stopPropagation();
              event.dataTransfer.dropEffect = "copy";
            }}
            onDrop={(event) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              event.stopPropagation();
              dragDepthRef.current = 0;
              setAttachmentDragActive(false);
              const files = Array.from(event.dataTransfer.items)
                .filter((item) => item.kind === "file" && !item.webkitGetAsEntry?.()?.isDirectory)
                .map((item) => item.getAsFile())
                .filter((file): file is File => file !== null);
              if (event.dataTransfer.items.length && !files.length) {
                toast.error("暂不支持上传文件夹，请拖入具体文件");
                return;
              }
              void onDropFiles(event.dataTransfer.items.length ? files : event.dataTransfer.files);
            }}
          >
            {attachmentDragActive && (
              <div
                role="status"
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-xl border-2 border-dashed border-primary/50 bg-[var(--chat-input-bg)] text-sm font-medium text-gray-700 dark:text-gray-200"
              >
                松开即可添加附件
              </div>
            )}
            {pendingQuote && (
              <div className="mx-3 mt-2.5 flex min-w-0 items-start gap-2 rounded-lg bg-black/[0.03] px-3 py-2 text-xs leading-5 text-gray-500 dark:bg-white/[0.05] dark:text-gray-400 md:mx-3.5">
                <CornerDownRight className="mt-0.5 shrink-0 text-gray-400" size={14} />
                <span className="line-clamp-3 min-w-0 flex-1">{pendingQuote.content}</span>
                <button
                  aria-label="移除引用"
                  className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-black/[0.06] hover:text-gray-800 dark:hover:bg-white/10 dark:hover:text-gray-100"
                  data-markai-tooltip="移除引用"
                  onClick={onClearQuote}
                  type="button"
                >
                  <X size={14} />
                </button>
              </div>
            )}
            <ComposerAttachments
              attachments={attachments}
              uploads={uploads}
              onPreview={setPreviewFile}
              onRemove={onRemoveAttachment}
              onCancel={onCancelUpload}
              onRetry={onRetryUpload}
            />

            <textarea
              data-markai-composer
              className="max-h-[36dvh] min-h-[52px] w-full resize-none border-none bg-transparent px-3.5 pb-1.5 pt-3 text-[16px] leading-relaxed text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-0 dark:text-gray-100 dark:placeholder:text-gray-500 md:max-h-[200px] md:min-h-[60px] md:px-4 md:pb-2 md:pt-3.5 md:text-[15px]"
              disabled={!selectedModel}
              onChange={onInput}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              placeholder={
                selectedModel
                  ? imageGenerationModel
                    ? "描述想生成的画面，或上传图片继续修改…"
                    : "尽管问，带图也行…"
                  : "正在加载可用模型列表……"
              }
              ref={textareaRef}
              rows={1}
              value={input}
            />

            <div className="flex flex-wrap items-center justify-between gap-y-1 px-2 pb-2 pt-1 md:px-2.5 md:pb-2.5">
              <ComposerMenu
                attachmentDisabled={attachmentUploading || attachments.length + uploads.length >= 4}
                disabled={isLoading}
                model={selectedModel}
                onAttachment={onAttachment}
                onToggleWebSearch={onToggleWebSearch}
                webSearchEnabled={webSearchEnabled}
              />
              <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-1.5">
                {messages.length > 0 && (
                  <span className="shrink-0">
                    <ContextWindowIndicator
                      attachments={attachments}
                      draft={pendingQuote ? `${pendingQuote.content}\n\n${input}` : input}
                      messages={messages}
                      modelId={selectedModel?.id}
                      model={selectedModel}
                      webSearchEnabled={webSearchEnabled}
                    />
                  </span>
                )}
                <button
                  className={cn(
                    "flex h-10 max-w-[220px] items-center gap-1.5 rounded-lg px-2 text-sm text-gray-700 transition-colors hover:bg-black/[0.045] hover:text-gray-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-60 dark:text-gray-300 dark:hover:bg-white/[0.07] dark:hover:text-white md:h-8",
                    isModelDialogOpen && "bg-black/[0.055] text-gray-950 dark:bg-white/[0.09] dark:text-white",
                  )}
                  disabled={isLoadingModels || availableModels.length === 0}
                  aria-expanded={isModelDialogOpen}
                  aria-haspopup="dialog"
                  onClick={() => {
                    if (availableModels.length > 0) setIsModelDialogOpen((value) => !value);
                  }}
                  ref={modelButtonRef}
                  aria-label={
                    selectedModel ? `选择模型，当前 ${selectedModelLabel}` : "选择模型"
                  }
                  data-markai-tooltip={
                    selectedModel
                      ? `${selectedModel.id} · ${providerNames[selectedModel.provider] || selectedModel.provider}`
                      : "选择模型"
                  }
                  type="button"
                >
                  {selectedModel ? (
                    <>
                      <ModelBrandIcon
                        model={selectedModel.id}
                        provider={selectedModel.provider}
                        size={18}
                      />
                      <span className="hidden max-w-[152px] truncate font-jakarta text-[13px] font-medium sm:inline">
                        {selectedModelLabel}
                      </span>
                    </>
                  ) : (
                    <span className="max-w-[120px] truncate text-[13px]">
                      {isLoadingModels ? "加载中" : "未配置模型"}
                    </span>
                  )}
                  <ChevronDown
                    className={cn(
                      "shrink-0 text-gray-400 transition-transform duration-150 dark:text-gray-500",
                      isModelDialogOpen && "rotate-180",
                    )}
                    size={13}
                  />
                </button>
                <button
                  aria-label={sendActionLabel}
                  className={cn(
                    "relative flex h-10 w-10 min-w-10 items-center justify-center overflow-hidden rounded-full bg-primary text-[var(--color-on-primary)] shadow-xs transition-[transform,opacity,background-color] duration-150 ease-out hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:cursor-not-allowed disabled:bg-black/[0.1] disabled:text-gray-400 disabled:opacity-100 disabled:shadow-none dark:disabled:bg-white/[0.1] dark:disabled:text-gray-500 md:h-8 md:w-8 md:min-w-8",
                    stopping &&
                      "bg-red-500 text-white hover:bg-red-600 dark:bg-red-500 dark:text-white dark:hover:bg-red-600",
                  )}
                  data-markai-tooltip={stopping ? "停止生成" : isLoading ? "加入待发送" : "发送"}
                  disabled={
                    (!input.trim() && attachments.length === 0 && !isLoading) ||
                    !selectedModel ||
                    attachmentUploading ||
                    (isLoading && Boolean(queuedMessage) && hasDraft)
                  }
                  onClick={onSend}
                  type="button"
                >
                  {stopping ? (
                    <>
                      <span className="absolute inset-1 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      <Square className="relative z-10" fill="currentColor" size={10} />
                    </>
                  ) : (
                    <SendHorizontal size={15} />
                  )}
                </button>
              </div>
            </div>
          </div>

          {placement === "center" && (
            <NewModelsBar
              models={availableModels}
              selectedModelKey={selectedModelKey}
              onSelect={setSelectedModelKey}
            />
          )}
          <p className="mt-2 hidden text-center text-[11px] text-gray-400/80 dark:text-gray-500 sm:block">
            内容由 AI 生成，请注意甄别。
          </p>
        </div>
      </div>

      <ModelSelectorDialog
        anchorRef={modelButtonRef}
        availableModels={availableModels}
        modelSearchKeyword={modelSearchKeyword}
        onClose={() => {
          setIsModelDialogOpen(false);
          setModelSearchKeyword("");
        }}
        open={isModelDialogOpen}
        providerNames={providerNames}
        selectedModelKey={selectedModelKey}
        setModelSearchKeyword={setModelSearchKeyword}
        setSelectedModelKey={setSelectedModelKey}
      />
      <FilePreviewDialog file={previewFile} onClose={() => setPreviewFile(null)} />
    </>
  );
}
