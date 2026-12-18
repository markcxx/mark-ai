"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Download,
  Eye,
  FileText,
  Save,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";

import {
  AdminButton,
  AdminCheckbox,
  AdminEmpty,
  AdminError,
  AdminLoading,
  AdminSurface,
  formatBytes,
  formatDateTime,
  StatusBadge,
} from "@/components/admin/AdminPrimitives";
import dynamic from "next/dynamic";
import type { Message } from "@/lib/chat/types";
import { FilePreviewDialog } from "@/components/chat/FilePreviewDialog";
import { AppDialog } from "@/components/ui/AppDialog";
import { AppInput, AppTextArea } from "@/components/ui/AppInput";
import { AppNumberInput } from "@/components/ui/AppNumberInput";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { AppSelect } from "@/components/ui/AppSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import type { UserPlatformUsage } from "@/lib/client-platform";
import { UserPlatformHistory } from "./UserPlatforms";

type UserDetail = {
  platforms?: UserPlatformUsage[];
  accounts: Array<{ createdAt: string; providerId: string }>;
  loginSessions: Array<{
    createdAt: string;
    expiresAt: string;
    id: string;
    ipAddress?: string;
    updatedAt: string;
    userAgent?: string;
  }>;
  user: {
    age?: number;
    banExpires?: string;
    banned?: boolean;
    banReason?: string;
    createdAt: string;
    email: string;
    emailVerified: boolean;
    fullName?: string;
    id: string;
    profileCompleted: boolean;
    role?: string;
    updatedAt: string;
    username?: string;
  };
};

type StoredFile = {
  contentType: string;
  createdAt: string;
  id: string;
  originalName: string;
  size: number;
  status: string;
};

type Conversation = {
  createdAt: string;
  id: string;
  model?: string;
  provider?: string;
  title: string;
  updatedAt: string;
};

const ReadonlyConversation = dynamic(
  () =>
    import("@/components/chat/ReadonlyConversation").then((module) => module.ReadonlyConversation),
  { loading: () => <AdminLoading /> },
);
type Tab = "conversations" | "files" | "profile" | "security";

const tabs = [
  { label: "资料", value: "profile" as const },
  { label: "安全", value: "security" as const },
  { label: "文件", value: "files" as const },
  { label: "对话", value: "conversations" as const },
];

export function UserManagementView({
  onChanged,
  onBack,
  showHeader = true,
  userId,
}: {
  onChanged: () => void;
  onBack: () => void;
  showHeader?: boolean;
  userId: string;
}) {
  const [detail, setDetail] = useState<UserDetail>();
  const [detailError, setDetailError] = useState("");
  const [tab, setTab] = useState<Tab>("profile");
  const [loading, setLoading] = useState(false);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [filePreview, setFilePreview] = useState<StoredFile>();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [selectedConversationIds, setSelectedConversationIds] = useState<string[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation>();
  const conversationRequest = useRef(0);
  const [conversationError, setConversationError] = useState("");
  const [conversationDetailLoading, setConversationDetailLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    kind: "conversation" | "conversations" | "file" | "files" | "user";
    label: string;
  }>();

  const loadDetail = useCallback(async () => {
    setDetailError("");
    try {
      const response = await fetch(`/api/admin/users/${userId}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "用户详情加载失败");
      setDetail(data);
    } catch (loadError) {
      setDetailError(loadError instanceof Error ? loadError.message : "用户详情加载失败");
    }
  }, [userId]);

  useEffect(() => {
    setDetail(undefined);
    setDetailError("");
    setTab("profile");
    setFiles([]);
    setSelectedFileIds([]);
    setFilePreview(undefined);
    setConversations([]);
    setSelectedConversationIds([]);
    setActiveConversation(undefined);
    setConversationDetailLoading(false);
    setMessages([]);
    void loadDetail();
  }, [loadDetail, userId]);

  const loadFiles = useCallback(async () => {
    setFilesLoading(true);
    try {
      const response = await fetch(`/api/admin/users/${userId}/files?limit=100`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "文件列表加载失败");
      setFiles(data.files || []);
      setSelectedFileIds([]);
    } catch (loadError) {
      toast.error(loadError instanceof Error ? loadError.message : "文件列表加载失败");
    } finally {
      setFilesLoading(false);
    }
  }, [userId]);

  const loadConversations = useCallback(async () => {
    setConversationsLoading(true);
    try {
      const response = await fetch(`/api/admin/users/${userId}/conversations?limit=100`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "对话列表加载失败");
      setConversations(data.sessions || []);
      setSelectedConversationIds([]);
    } catch (loadError) {
      toast.error(loadError instanceof Error ? loadError.message : "对话列表加载失败");
    } finally {
      setConversationsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (tab === "files") void loadFiles();
    if (tab === "conversations") void loadConversations();
  }, [loadConversations, loadFiles, tab]);

  const patchUser = async (updates: Record<string, unknown>) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/admin/users/${userId}`, {
        body: JSON.stringify(updates),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "保存失败");
      toast.success("用户信息已更新");
      await loadDetail();
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存失败");
    } finally {
      setLoading(false);
    }
  };

  const openFile = async (file: StoredFile, action: "download" | "preview") => {
    if (action === "preview") {
      setFilePreview(file);
      void fetch(`/api/admin/users/${userId}/files/${file.id}?action=preview`).catch(
        () => undefined,
      );
      return;
    }
    try {
      const response = await fetch(`/api/admin/users/${userId}/files/${file.id}?action=${action}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "文件访问失败");
      if (action === "download") {
        window.open(data.url, "_blank", "noopener,noreferrer");
      }
    } catch (openError) {
      toast.error(openError instanceof Error ? openError.message : "文件访问失败");
    }
  };

  const openConversation = async (conversation: Conversation) => {
    const requestId = ++conversationRequest.current;
    setActiveConversation(conversation);
    setMessages([]);
    setConversationError("");
    setConversationDetailLoading(true);
    try {
      const response = await fetch(`/api/admin/users/${userId}/conversations/${conversation.id}`, {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "对话加载失败");
      if (requestId === conversationRequest.current) setMessages(data.messages || []);
    } catch (error) {
      if (requestId === conversationRequest.current)
        setConversationError(error instanceof Error ? error.message : "对话加载失败，请重试");
    } finally {
      if (requestId === conversationRequest.current) setConversationDetailLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setLoading(true);
    try {
      const path =
        deleteTarget.kind === "user"
          ? `/api/admin/users/${userId}`
          : deleteTarget.kind === "file"
            ? `/api/admin/users/${userId}/files/${deleteTarget.id}`
            : deleteTarget.kind === "files"
              ? `/api/admin/users/${userId}/files`
              : deleteTarget.kind === "conversations"
                ? `/api/admin/users/${userId}/conversations`
                : `/api/admin/users/${userId}/conversations/${deleteTarget.id}`;
      const batchIds =
        deleteTarget.kind === "files"
          ? selectedFileIds
          : deleteTarget.kind === "conversations"
            ? selectedConversationIds
            : undefined;
      const response = await fetch(path, {
        body: batchIds ? JSON.stringify({ ids: batchIds }) : undefined,
        headers: batchIds ? { "Content-Type": "application/json" } : undefined,
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "删除失败");
      toast.success("已删除");
      setDeleteTarget(undefined);
      if (deleteTarget.kind === "user") onBack();
      if (deleteTarget.kind === "file" || deleteTarget.kind === "files") {
        setFilePreview(undefined);
        await loadFiles();
      }
      if (deleteTarget.kind === "conversation" || deleteTarget.kind === "conversations") {
        setActiveConversation(undefined);
        await loadConversations();
      }
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "删除失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="min-h-[560px] sm:min-h-[680px]">
        {showHeader && (
          <div className="mb-5 flex min-h-14 items-center gap-3">
            <button
              aria-label="返回用户列表"
              className="flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-white/[0.07]"
              data-markai-tooltip="返回用户列表"
              onClick={onBack}
              type="button"
            >
              <ArrowLeft size={17} />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{detail?.user.email || "用户详情"}</p>
              <p className="text-xs text-gray-400">用户管理 / 详细信息</p>
            </div>
          </div>
        )}
        {detailError ? (
          <AdminError message={detailError} onRetry={() => void loadDetail()} />
        ) : !detail ? (
          <AdminLoading rows={8} />
        ) : (
          <div className="min-h-[520px] sm:min-h-[620px]">
            <div className="overflow-x-auto pb-1">
              <div className="min-w-[430px] sm:min-w-0">
                <SegmentedControl
                  onChange={(value) => setTab(value as Tab)}
                  options={tabs}
                  padding={4}
                  value={tab}
                />
              </div>
            </div>
            <div className="mt-5 min-h-0 sm:mt-7">
              {tab === "profile" && (
                <ProfileEditor
                  detail={detail}
                  loading={loading}
                  onDelete={() =>
                    setDeleteTarget({ id: detail.user.id, kind: "user", label: detail.user.email })
                  }
                  onSave={patchUser}
                />
              )}
              {tab === "security" && (
                <SecurityPanel detail={detail} onChanged={loadDetail} userId={userId} />
              )}
              {tab === "files" && (
                <div>
                  <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <AdminCheckbox
                        checked={files.length > 0 && selectedFileIds.length === files.length}
                        indeterminate={
                          selectedFileIds.length > 0 && selectedFileIds.length < files.length
                        }
                        label="全选当前文件"
                        onChange={(checked) =>
                          setSelectedFileIds(checked ? files.map((file) => file.id) : [])
                        }
                      />
                      已选择 {selectedFileIds.length} 个文件
                    </div>
                    {selectedFileIds.length > 0 && (
                      <AdminButton
                        danger
                        onClick={() =>
                          setDeleteTarget({
                            id: "batch",
                            kind: "files",
                            label: `${selectedFileIds.length} 个文件`,
                          })
                        }
                      >
                        <Trash2 size={14} /> 批量删除
                      </AdminButton>
                    )}
                  </div>
                  {filesLoading ? (
                    <AdminLoading rows={7} />
                  ) : !files.length ? (
                    <AdminEmpty title="该用户没有上传文件" />
                  ) : (
                    <div className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
                      {files.map((file) => (
                        <div
                          className="grid grid-cols-[28px_minmax(0,1fr)_64px] items-center gap-2 px-2 py-2.5 transition-colors hover:bg-gray-50/80 sm:grid-cols-[28px_minmax(0,1fr)_110px_170px_92px] sm:gap-3 sm:px-3 dark:hover:bg-white/[0.03]"
                          key={file.id}
                        >
                          <AdminCheckbox
                            checked={selectedFileIds.includes(file.id)}
                            label={`选择文件 ${file.originalName}`}
                            onChange={(checked) =>
                              setSelectedFileIds((current) =>
                                checked
                                  ? [...current, file.id]
                                  : current.filter((id) => id !== file.id),
                              )
                            }
                          />
                          <button
                            className="flex min-w-0 items-center gap-2 text-left"
                            onClick={() => void openFile(file, "preview")}
                            type="button"
                          >
                            <FileText className="shrink-0 text-gray-400" size={17} />
                            <span className="truncate text-sm font-medium">
                              {file.originalName}
                            </span>
                          </button>
                          <span className="hidden truncate text-xs text-gray-400 sm:block">
                            {file.contentType}
                          </span>
                          <span className="hidden text-xs text-gray-400 sm:block">
                            {formatDateTime(file.createdAt)}
                          </span>
                          <div className="flex items-center justify-end gap-1">
                            <button
                              aria-label={`下载 ${file.originalName}`}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 md:h-7 md:w-7 dark:hover:bg-white/[0.07] dark:hover:text-gray-200"
                              data-markai-tooltip={`下载 · ${formatBytes(file.size)}`}
                              onClick={() => void openFile(file, "download")}
                              type="button"
                            >
                              <Download size={14} />
                            </button>
                            <button
                              aria-label={`删除 ${file.originalName}`}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-gray-400 hover:bg-red-50 hover:text-red-600 md:h-7 md:w-7 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                              data-markai-tooltip="删除"
                              onClick={() =>
                                setDeleteTarget({
                                  id: file.id,
                                  kind: "file",
                                  label: file.originalName,
                                })
                              }
                              type="button"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {tab === "conversations" && (
                <div>
                  <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <AdminCheckbox
                        checked={
                          conversations.length > 0 &&
                          selectedConversationIds.length === conversations.length
                        }
                        indeterminate={
                          selectedConversationIds.length > 0 &&
                          selectedConversationIds.length < conversations.length
                        }
                        label="全选当前对话"
                        onChange={(checked) =>
                          setSelectedConversationIds(
                            checked ? conversations.map((conversation) => conversation.id) : [],
                          )
                        }
                      />
                      已选择 {selectedConversationIds.length} 个对话
                    </div>
                    {selectedConversationIds.length > 0 && (
                      <AdminButton
                        danger
                        onClick={() =>
                          setDeleteTarget({
                            id: "batch",
                            kind: "conversations",
                            label: `${selectedConversationIds.length} 个对话`,
                          })
                        }
                      >
                        <Trash2 size={14} /> 批量删除
                      </AdminButton>
                    )}
                  </div>
                  {conversationsLoading ? (
                    <AdminLoading rows={7} />
                  ) : !conversations.length ? (
                    <AdminEmpty title="暂无对话" />
                  ) : (
                    <div className="divide-y divide-gray-100 border-t border-gray-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
                      {conversations.map((conversation) => (
                        <div
                          className="grid grid-cols-[28px_minmax(0,1fr)_42px] items-center gap-2 px-2 py-3 transition-colors hover:bg-gray-50/80 sm:grid-cols-[28px_minmax(0,1fr)_140px_120px] sm:gap-3 sm:px-3 dark:hover:bg-white/[0.03]"
                          key={conversation.id}
                        >
                          <AdminCheckbox
                            checked={selectedConversationIds.includes(conversation.id)}
                            label={`选择对话 ${conversation.title}`}
                            onChange={(checked) =>
                              setSelectedConversationIds((current) =>
                                checked
                                  ? [...current, conversation.id]
                                  : current.filter((id) => id !== conversation.id),
                              )
                            }
                          />
                          <button
                            className="min-w-0 text-left"
                            onClick={() => void openConversation(conversation)}
                            type="button"
                          >
                            <p className="truncate text-sm font-medium">{conversation.title}</p>
                            <p className="mt-0.5 text-xs text-gray-400">
                              {conversation.provider || "未知服务商"} ·{" "}
                              {conversation.model || "未知模型"}
                            </p>
                          </button>
                          <span className="hidden text-xs text-gray-400 sm:block">
                            {formatDateTime(conversation.updatedAt)}
                          </span>
                          <div className="flex justify-end">
                            <button
                              aria-label={`查看对话 ${conversation.title}`}
                              className="flex h-8 w-8 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 sm:hidden dark:hover:bg-white/[0.07]"
                              data-markai-tooltip="查看对话"
                              onClick={() => void openConversation(conversation)}
                              type="button"
                            >
                              <Eye size={15} />
                            </button>
                            <span className="hidden sm:block">
                              <AdminButton
                                compact
                                onClick={() => void openConversation(conversation)}
                                secondary
                              >
                                查看对话
                              </AdminButton>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <FilePreviewDialog
        downloadUrl={
          filePreview
            ? `/api/admin/users/${userId}/files/${filePreview.id}?action=download-content`
            : undefined
        }
        file={
          filePreview
            ? {
                contentType: filePreview.contentType,
                id: filePreview.id,
                name: filePreview.originalName,
                size: filePreview.size,
              }
            : null
        }
        onClose={() => setFilePreview(undefined)}
        previewUrl={
          filePreview
            ? `/api/admin/users/${userId}/files/${filePreview.id}?action=content`
            : undefined
        }
      />
      <AppDialog
        bodyClassName="min-h-0 overflow-y-auto"
        height="min(88dvh, 880px)"
        onClose={() => {
          conversationRequest.current += 1;
          setActiveConversation(undefined);
          setMessages([]);
        }}
        open={!!activeConversation}
        panelClassName="overflow-hidden"
        title={activeConversation?.title || "对话预览"}
        width="min(94vw, 1080px)"
        zIndex={95}
      >
        <div className="min-h-full bg-[var(--chat-panel-bg)]">
          {conversationDetailLoading ? (
            <div className="mx-auto max-w-[840px] space-y-8 p-6" aria-label="正在加载对话">
              <div className="ml-auto h-20 w-2/3 animate-pulse rounded-xl bg-gray-100 dark:bg-white/5" />
              <div className="h-48 animate-pulse rounded-xl bg-gray-100 dark:bg-white/5" />
            </div>
          ) : conversationError ? (
            <div className="p-6 text-center text-sm">
              <p>{conversationError}</p>
              <AdminButton
                onClick={() => activeConversation && void openConversation(activeConversation)}
              >
                重新加载
              </AdminButton>
            </div>
          ) : activeConversation ? (
            <>
              <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3 text-xs text-gray-400 dark:border-white/10">
                <span>只读预览 · {messages.length} 条消息</span>
                <AdminButton
                  danger
                  onClick={() =>
                    setDeleteTarget({
                      id: activeConversation.id,
                      kind: "conversation",
                      label: activeConversation.title,
                    })
                  }
                >
                  <Trash2 size={14} /> 删除对话
                </AdminButton>
              </div>
              <ReadonlyConversation messages={messages} adminUserId={userId} />
            </>
          ) : null}
        </div>
      </AppDialog>
      <ConfirmDialog
        description={
          deleteTarget?.kind === "user"
            ? `将永久删除“${deleteTarget.label}”的账户、登录会话、全部聊天与消息、用户设置、模型配置，以及对象存储中的全部上传文件。此操作不可撤销。`
            : `“${deleteTarget?.label || ""}”将被永久删除，此操作会写入审计日志。`
        }
        loading={loading}
        onCancel={() => setDeleteTarget(undefined)}
        onConfirm={() => void confirmDelete()}
        open={!!deleteTarget}
        title={deleteTarget?.kind === "user" ? "删除用户及全部数据？" : "确认删除？"}
      />
    </>
  );
}

export function UserManagementDrawer({
  onChanged,
  onClose,
  open,
  userId,
}: {
  onChanged: () => void;
  onClose: () => void;
  open: boolean;
  userId?: string;
}) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && userId && (
        <motion.div
          animate={{ opacity: 1 }}
          className="fixed inset-0 z-[70] bg-black/25"
          exit={{ opacity: 0 }}
          initial={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          <motion.section
            animate={{ y: 0 }}
            aria-label="用户详情"
            aria-modal="true"
            className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-[var(--chat-app-bg)] text-gray-900 shadow-[0_-24px_80px_rgba(0,0,0,0.18)] dark:text-gray-100"
            exit={{ y: "100%" }}
            initial={{ y: "100%" }}
            role="dialog"
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            <header className="relative shrink-0 border-b border-gray-200/70 bg-[var(--chat-header-bg)] px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-white/[0.07] sm:px-6 sm:pt-0">
              <div className="mx-auto flex h-14 max-w-6xl items-center pr-11">
                <div>
                  <h2 className="text-[15px] font-semibold leading-6 text-gray-900 dark:text-gray-100">
                    用户详情
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    管理账户资料、安全、文件与对话
                  </p>
                </div>
              </div>
              <button
                aria-label="关闭用户详情"
                className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-white/[0.08] sm:right-5 sm:h-8 sm:w-8"
                data-markai-tooltip="关闭用户详情"
                onClick={onClose}
                type="button"
              >
                <X size={18} />
              </button>
            </header>
            <main className="min-h-0 flex-1 overflow-y-auto">
              <div className="mx-auto min-h-full max-w-6xl px-3 py-4 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
                <AdminSurface className="p-4 sm:p-6">
                  <UserManagementView
                    onBack={onClose}
                    onChanged={onChanged}
                    showHeader={false}
                    userId={userId}
                  />
                </AdminSurface>
              </div>
            </main>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function ProfileEditor({
  detail,
  loading,
  onDelete,
  onSave,
}: {
  detail: UserDetail;
  loading: boolean;
  onDelete: () => void;
  onSave: (updates: Record<string, unknown>) => Promise<void>;
}) {
  const banExpires = detail.user.banExpires
    ? new Date(
        new Date(detail.user.banExpires).getTime() -
          new Date(detail.user.banExpires).getTimezoneOffset() * 60_000,
      )
        .toISOString()
        .slice(0, 16)
    : "";
  const [form, setForm] = useState({
    age: detail.user.age?.toString() || "",
    banExpires,
    banReason: detail.user.banReason || "",
    banned: !!detail.user.banned,
    email: detail.user.email,
    fullName: detail.user.fullName || "",
    role: detail.user.role || "user",
    username: detail.user.username || "",
  });
  return (
    <form
      className="max-w-4xl space-y-8"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave({
          ...form,
          age: form.age ? Number(form.age) : null,
          banExpires: form.banExpires ? new Date(form.banExpires).toISOString() : null,
        });
      }}
    >
      <div>
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">基本资料</h3>
        <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">修改用户公开资料与账户属性</p>
      </div>
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
        {(
          [
            ["fullName", "昵称"],
            ["username", "用户名"],
            ["email", "邮箱"],
          ] as const
        ).map(([key, label]) => (
          <label className="block text-sm font-medium text-gray-900 dark:text-gray-100" key={key}>
            {label}
            <AppInput
              className="mt-1.5 h-10 md:h-9"
              onChange={(event) =>
                setForm((current) => ({ ...current, [key]: event.target.value }))
              }
              value={form[key]}
            />
          </label>
        ))}
        <label className="block text-sm font-medium text-gray-900 dark:text-gray-100">
          年龄
          <AppNumberInput
            className="mt-1.5 w-full"
            max={120}
            min={6}
            onChange={(value) =>
              setForm((current) => ({ ...current, age: value === null ? "" : String(value) }))
            }
            value={form.age ? Number(form.age) : null}
          />
        </label>
        <label className="block text-sm font-medium text-gray-900 dark:text-gray-100">
          角色
          <AppSelect
            classNames={{ trigger: "min-h-10 md:min-h-9" }}
            onChange={(value) =>
              typeof value === "string" && setForm((current) => ({ ...current, role: value }))
            }
            options={[
              { label: "普通用户", value: "user" },
              { label: "管理员", value: "admin" },
            ]}
            style={{ marginTop: 6, width: "100%" }}
            value={form.role}
          />
        </label>
        <label className="block text-sm font-medium text-gray-900 dark:text-gray-100">
          账户状态
          <AppSelect
            classNames={{ trigger: "min-h-10 md:min-h-9" }}
            onChange={(value) =>
              typeof value === "string" &&
              setForm((current) => ({ ...current, banned: value === "banned" }))
            }
            options={[
              { label: "正常", value: "active" },
              { label: "封禁", value: "banned" },
            ]}
            style={{ marginTop: 6, width: "100%" }}
            value={form.banned ? "banned" : "active"}
          />
        </label>
      </div>
      {form.banned && (
        <div className="grid gap-5 md:grid-cols-2">
          <label className="block text-sm font-medium text-gray-900 dark:text-gray-100">
            封禁原因
            <AppTextArea
              className="mt-1.5 min-h-20"
              onChange={(event) =>
                setForm((current) => ({ ...current, banReason: event.target.value }))
              }
              value={form.banReason}
            />
          </label>
          <label className="block text-sm font-medium text-gray-900 dark:text-gray-100">
            封禁到期时间
            <AppInput
              className="mt-1.5 h-10 md:h-9"
              onChange={(event) =>
                setForm((current) => ({ ...current, banExpires: event.target.value }))
              }
              type="datetime-local"
              value={form.banExpires}
            />
            <span className="mt-1.5 block text-xs font-normal text-gray-400">留空表示永久封禁</span>
          </label>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 pt-2 sm:flex sm:items-center sm:justify-between">
        <AdminButton danger onClick={onDelete}>
          <Trash2 size={14} /> 删除用户
        </AdminButton>
        <AdminButton loading={loading} primary type="submit">
          <Save size={14} /> 保存修改
        </AdminButton>
      </div>
    </form>
  );
}

function SecurityPanel({
  detail,
  onChanged,
  userId,
}: {
  detail: UserDetail;
  onChanged: () => Promise<void>;
  userId: string;
}) {
  const revoke = async (sessionId: string) => {
    const response = await fetch(`/api/admin/users/${userId}/login-sessions/${sessionId}`, {
      method: "DELETE",
    });
    if (!response.ok) return toast.error("撤销会话失败");
    toast.success("登录会话已撤销");
    await onChanged();
  };
  return (
    <div className="max-w-4xl space-y-10">
      <UserPlatformHistory platforms={detail.platforms} />
      <div>
        <h3 className="font-semibold">登录方式</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {detail.accounts.map((account) => (
            <StatusBadge
              key={`${account.providerId}-${account.createdAt}`}
              label={account.providerId}
              status="approved"
            />
          ))}
          {!detail.accounts.length && <span className="text-sm text-gray-400">暂无关联账户</span>}
        </div>
      </div>
      <div>
        <h3 className="font-semibold">活跃登录会话</h3>
        <div className="mt-3 divide-y divide-gray-100 border-t border-gray-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
          {detail.loginSessions.map((session) => (
            <div
              className="flex items-start gap-2.5 px-2 py-3 transition-colors hover:bg-gray-50/80 sm:items-center sm:gap-3 dark:hover:bg-white/[0.03]"
              key={session.id}
            >
              <Shield className="shrink-0 text-gray-400" size={16} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{session.userAgent || "未知设备"}</p>
                <p className="mt-0.5 text-xs text-gray-400">
                  {session.ipAddress || "未知 IP"} · {formatDateTime(session.updatedAt)}
                </p>
              </div>
              <span className="shrink-0">
                <AdminButton compact danger onClick={() => void revoke(session.id)}>
                  撤销
                </AdminButton>
              </span>
            </div>
          ))}
          {!detail.loginSessions.length && <AdminEmpty title="暂无活跃登录会话" />}
        </div>
      </div>
    </div>
  );
}
