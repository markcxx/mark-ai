"use client";

import type { RefObject } from "react";
import { CircleAlert, Copy, MoreHorizontal, PencilLine, Star, Trash2, Wand2 } from "lucide-react";

import { DropdownSurface } from "@/components/ui/DropdownSurface";
import { IconButton } from "@/components/ui/IconButton";
import { InlineTextEdit } from "@/components/ui/InlineTextEdit";
import { MenuAction } from "@/components/ui/MenuAction";
import type { ChatSession } from "@/lib/chat/types";
import { cn } from "@/lib/utils";
import type { SessionGenerationStatus } from "@/stores/useSessionStore";

export function SessionRow({
  active,
  editing,
  editingTitle,
  generationStatus,
  loading,
  menuOpen,
  menuRef,
  onAutoRename,
  onCancelEditing,
  onCopyId,
  onDelete,
  onEditingTitleChange,
  onSaveEditing,
  onSelect,
  onStartRename,
  onToggleFavorite,
  onToggleMenu,
  session,
}: {
  active: boolean;
  editing: boolean;
  editingTitle: string;
  generationStatus?: SessionGenerationStatus;
  loading: boolean;
  menuOpen: boolean;
  menuRef?: RefObject<HTMLDivElement | null>;
  onAutoRename: () => void;
  onCancelEditing: () => void;
  onCopyId: () => void;
  onDelete: () => void;
  onEditingTitleChange: (title: string) => void;
  onSaveEditing: () => void;
  onSelect: () => void;
  onStartRename: () => void;
  onToggleFavorite: () => void;
  onToggleMenu: () => void;
  session: ChatSession;
}) {
  return (
    <div className="relative" ref={menuOpen ? menuRef : undefined}>
      <div
        className={cn(
          "group flex min-h-11 min-w-0 items-center gap-1 overflow-hidden rounded-lg pl-2.5 pr-0.5 text-[13.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 md:min-h-9",
          active
            ? "bg-black/[0.06] font-medium text-gray-950 dark:bg-white/[0.09] dark:text-gray-50"
            : "text-gray-700 hover:bg-black/[0.04] hover:text-gray-950 dark:text-gray-300 dark:hover:bg-white/[0.05] dark:hover:text-gray-100",
        )}
        onClick={onSelect}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelect();
          }
        }}
        role="button"
        tabIndex={0}
      >
        {editing ? (
          <InlineTextEdit
            className="h-7 min-w-0 flex-1 px-2 text-[13.5px]"
            onCancel={onCancelEditing}
            onChange={onEditingTitleChange}
            onSave={onSaveEditing}
            value={editingTitle}
          />
        ) : (
          <span className="min-w-0 flex-1 truncate text-left leading-snug">
            {session.title || "新对话"}
          </span>
        )}

        {session.favorite && (
          <IconButton
            aria-label="取消收藏"
            className="h-9 w-9 md:h-6.5 md:w-6.5"
            data-markai-tooltip="取消收藏"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onToggleFavorite();
            }}
            shape="rounded"
            size="xs"
            variant="favorite"
          >
            <Star fill="currentColor" size={13} />
          </IconButton>
        )}

        {loading || generationStatus === "generating" ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-black/15 border-t-gray-700 dark:border-white/20 dark:border-t-gray-200" />
          </span>
        ) : generationStatus === "unread" ? (
          <span
            aria-label="有新的模型回复"
            className="mx-[9px] h-2 w-2 shrink-0 rounded-full bg-primary"
          />
        ) : generationStatus === "failed" ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center text-red-500">
            <CircleAlert aria-label="生成失败" size={14} />
          </span>
        ) : (
          <IconButton
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="更多会话操作"
            className={cn(
              "h-10 w-10 opacity-100 transition-opacity md:h-7 md:w-7 md:group-hover:opacity-100 md:group-focus-within:opacity-100",
              !active && !menuOpen && "md:opacity-0 [@media(hover:none)]:opacity-100",
            )}
            data-markai-tooltip="更多"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onToggleMenu();
            }}
            shape="rounded"
            size="xs"
          >
            <MoreHorizontal size={15} />
          </IconButton>
        )}
      </div>

      {menuOpen && (
        <DropdownSurface className="absolute right-1 top-full mt-1 min-w-40">
          <MenuAction icon={Wand2} label="自动命名" onClick={onAutoRename} />
          <MenuAction icon={PencilLine} label="重命名" onClick={onStartRename} />
          <MenuAction
            icon={Star}
            label={session.favorite ? "取消收藏" : "收藏"}
            onClick={onToggleFavorite}
          />
          <MenuAction icon={Copy} label="复制 ID" onClick={onCopyId} />
          <div className="my-1 h-px bg-black/[0.06] dark:bg-white/[0.08]" />
          <MenuAction danger icon={Trash2} label="删除" onClick={onDelete} />
        </DropdownSurface>
      )}
    </div>
  );
}
