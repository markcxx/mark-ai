"use client";

import { requestGuestRegister } from "@/lib/client/guest-mode";
import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Expand,
  FileJson,
  ImageDown,
  Link2,
  LogIn,
  MoreHorizontal,
  PanelLeftOpen,
  PencilLine,
  Share2,
  Shrink,
  Sparkles,
  Star,
  Trash2,
} from "lucide-react";

import { ThemeToggle } from "@/components/ThemeToggle";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DropdownSurface } from "@/components/ui/DropdownSurface";
import { IconButton } from "@/components/ui/IconButton";
import { InlineTextEdit } from "@/components/ui/InlineTextEdit";
import { MenuAction, MenuSwitchAction } from "@/components/ui/MenuAction";
import dynamic from "next/dynamic";
import type { ChatSession } from "@/lib/chat/types";

const ShareConversationDialog = dynamic(() =>
  import("./ShareConversationDialog").then((module) => module.ShareConversationDialog),
);

export function TopHeader({
  activeSession,
  shareBusy = false,
  copyConversation,
  copySessionId,
  deleteSession,
  exportSessionImage,
  exportSessionJson,
  isFavorite,
  isSidebarOpen,
  isWideChatMode,
  onOpenSidebar,
  onSignIn,
  smartRenameSession,
  toggleFavorite,
  toggleWideChatMode,
  updateSessionTitle,
}: {
  activeSession?: ChatSession;
  shareBusy?: boolean;
  copyConversation: () => void;
  copySessionId: () => void;
  deleteSession: () => void;
  exportSessionImage: () => void;
  exportSessionJson: () => void;
  isFavorite: boolean;
  isSidebarOpen: boolean;
  isWideChatMode: boolean;
  onOpenSidebar: () => void;
  /** Guest mode: replaces session actions with a sign-in entry. */
  onSignIn?: () => void;
  smartRenameSession: () => void;
  toggleFavorite: () => void;
  toggleWideChatMode: () => void;
  updateSessionTitle: (title: string) => void;
}) {
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const title = activeSession?.title || "新对话";

  useEffect(() => {
    if (!menuOpen && !shareMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      if (shareMenuRef.current?.contains(event.target as Node)) return;
      setMenuOpen(false);
      setShareMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setShareMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen, shareMenuOpen]);

  const beginRename = () => {
    setDraftTitle(title);
    setEditingTitle(true);
    setMenuOpen(false);
  };

  const saveTitle = () => {
    const nextTitle = draftTitle.trim();
    setEditingTitle(false);
    if (nextTitle && nextTitle !== title) updateSessionTitle(nextTitle);
  };

  return (
    <>
      <header className="sticky top-0 z-20 flex h-12 w-full shrink-0 items-center justify-between gap-2 border-b border-black/[0.05] bg-[var(--chat-header-bg)] px-2.5 backdrop-blur-md dark:border-white/[0.06] md:h-[52px] md:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {!isSidebarOpen && (
            <IconButton
              aria-label="展开侧栏"
              data-markai-tooltip="展开侧栏"
              onClick={onOpenSidebar}
              shape="rounded"
              size="sm"
            >
              <PanelLeftOpen size={17} />
            </IconButton>
          )}

          <div className="relative flex min-w-0 flex-1 items-center gap-1" ref={menuRef}>
            {editingTitle ? (
              <InlineTextEdit
                className="h-8 min-w-0 flex-1 max-w-[360px] text-[14.5px] font-medium"
                onCancel={() => setEditingTitle(false)}
                onChange={setDraftTitle}
                onSave={saveTitle}
                value={draftTitle}
              />
            ) : (
              <h2 className="min-w-0 truncate px-1.5 text-[14.5px] font-medium text-gray-900 dark:text-gray-100 md:px-2">
                {title}
              </h2>
            )}

            {!onSignIn && (
              <IconButton
                active={menuOpen}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="会话操作"
                data-markai-tooltip="会话操作"
                onClick={() => {
                  setShareMenuOpen(false);
                  setMenuOpen((open) => !open);
                }}
                shape="rounded"
                size="sm"
              >
                <MoreHorizontal size={16} />
              </IconButton>
            )}

            {menuOpen && !onSignIn && (
              <DropdownSurface className="absolute left-0 top-[calc(100%+6px)] w-52">
                <MenuAction
                  icon={Sparkles}
                  label="智能重命名"
                  onClick={() => {
                    setMenuOpen(false);
                    smartRenameSession();
                  }}
                />
                <MenuAction icon={PencilLine} label="重命名" onClick={beginRename} />
                <MenuAction
                  icon={Star}
                  label={isFavorite ? "取消收藏" : "收藏"}
                  onClick={() => {
                    setMenuOpen(false);
                    toggleFavorite();
                  }}
                />
                <MenuAction
                  icon={Copy}
                  label="复制会话 ID"
                  onClick={() => {
                    setMenuOpen(false);
                    copySessionId();
                  }}
                />

                <MenuSwitchAction
                  checked={isWideChatMode}
                  icon={isWideChatMode ? Shrink : Expand}
                  label="全宽显示"
                  onClick={toggleWideChatMode}
                />

                <div className="my-1 h-px bg-black/[0.06] dark:bg-white/[0.08]" />
                <MenuAction
                  danger
                  icon={Trash2}
                  label="删除会话"
                  onClick={() => {
                    setMenuOpen(false);
                    setDeleteOpen(true);
                  }}
                />
              </DropdownSurface>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <ThemeToggle />
          {onSignIn ? (
            <div className="flex items-center gap-1.5">
              <button
                className="hidden h-8 items-center rounded-lg px-2.5 text-[13px] font-medium text-gray-600 transition-colors hover:bg-black/[0.05] hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 sm:inline-flex dark:text-gray-300 dark:hover:bg-white/[0.07] dark:hover:text-white"
                onClick={onSignIn}
                type="button"
              >
                登录
              </button>
              <button
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-medium text-[var(--color-on-primary)] transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 md:h-8"
                onClick={() => (window.innerWidth < 640 ? onSignIn() : requestGuestRegister())}
                type="button"
              >
                <LogIn className="sm:hidden" size={15} />
                <span className="sm:hidden">登录</span>
                <span className="hidden sm:inline">免费注册</span>
              </button>
            </div>
          ) : (
            <div className="relative" ref={shareMenuRef}>
              <IconButton
                active={shareMenuOpen}
                aria-expanded={shareMenuOpen}
                aria-haspopup="menu"
                aria-label="分享与导出"
                data-markai-tooltip="分享与导出"
                onClick={() => {
                  setMenuOpen(false);
                  setShareMenuOpen((open) => !open);
                }}
                shape="rounded"
                size="sm"
              >
                <Share2 size={16} />
              </IconButton>

              {shareMenuOpen && (
                <DropdownSurface className="absolute right-0 top-[calc(100%+6px)] w-44">
                  {activeSession && (
                    <MenuAction
                      icon={Link2}
                      label="分享链接"
                      onClick={() => {
                        setShareMenuOpen(false);
                        setShareDialogOpen(true);
                      }}
                    />
                  )}
                  <MenuAction
                    icon={Copy}
                    label="复制对话"
                    onClick={() => {
                      setShareMenuOpen(false);
                      copyConversation();
                    }}
                  />
                  <MenuAction
                    icon={FileJson}
                    label="导出 JSON"
                    onClick={() => {
                      setShareMenuOpen(false);
                      exportSessionJson();
                    }}
                  />
                  <MenuAction
                    icon={ImageDown}
                    label="导出图片"
                    onClick={() => {
                      setShareMenuOpen(false);
                      exportSessionImage();
                    }}
                  />
                </DropdownSurface>
              )}
            </div>
          )}
        </div>
      </header>

      {shareDialogOpen && activeSession && (
        <ShareConversationDialog
          key={activeSession.id}
          sessionId={activeSession.id}
          busy={shareBusy}
          onClose={() => setShareDialogOpen(false)}
        />
      )}
      <ConfirmDialog
        confirmText="删除"
        description="该会话和其中的消息会被永久删除，此操作无法撤销。"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          deleteSession();
        }}
        open={deleteOpen}
        title="删除当前会话？"
      />
    </>
  );
}
