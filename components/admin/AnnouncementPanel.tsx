"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { AnnouncementSurface } from "@/components/AnnouncementSurface";
import { RegistrationNoticeSurface } from "@/components/RegistrationNotice";
import { AppInput, AppTextArea } from "@/components/ui/AppInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { DEFAULT_ANNOUNCEMENT, isAnnouncementUrl } from "@/lib/announcement-config";
import type { AnnouncementConfig, AnnouncementScope } from "@/lib/announcement-config";
import { AdminButton, AdminError, AdminLoading, AdminSurface } from "./AdminPrimitives";

export function AnnouncementPanel() {
  const [scope, setScope] = useState<AnnouncementScope>("current");
  return (
    <div className="max-w-3xl space-y-4">
      <div className="overflow-x-auto pb-0.5">
        <SegmentedControl<AnnouncementScope>
          className="min-h-10 md:min-h-8 [&_button]:min-h-9 [&_button]:px-3 [&_button]:text-xs sm:[&_button]:text-sm md:[&_button]:min-h-7"
          onChange={setScope}
          options={[
            { label: "站点顶部公告", value: "current" },
            { label: "注册页提示", value: "registration" },
            { label: "登录页模型展示", value: "auth-models" },
          ]}
          padding={3}
          value={scope}
        />
      </div>
      <AnnouncementEditor key={scope} scope={scope} />
    </div>
  );
}

function AnnouncementEditor({ scope }: { scope: AnnouncementScope }) {
  const registration = scope === "registration";
  const models = scope === "auth-models";
  const endpoint = `/api/admin/announcement?scope=${scope}`;
  const [form, setForm] = useState<AnnouncementConfig>(DEFAULT_ANNOUNCEMENT);
  const [saved, setSaved] = useState<AnnouncementConfig>(DEFAULT_ANNOUNCEMENT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [previewHidden, setPreviewHidden] = useState(false);

  function change(patch: Partial<AnnouncementConfig>) {
    setForm((current) => ({ ...current, ...patch }));
    setPreviewHidden(false);
  }

  function config(value: AnnouncementConfig): AnnouncementConfig {
    return Object.fromEntries(
      Object.keys(DEFAULT_ANNOUNCEMENT).map((key) => [
        key,
        value[key as keyof AnnouncementConfig] ??
          DEFAULT_ANNOUNCEMENT[key as keyof AnnouncementConfig],
      ]),
    ) as AnnouncementConfig;
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("公告加载失败，请重试");
        const { announcement } = await response.json();
        const data = config(announcement);
        setForm(data);
        setSaved(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry, endpoint]);

  async function save() {
    if (
      form.actionEnabled &&
      (!form.actionLabel.trim() || !isAnnouncementUrl(form.actionUrl.trim()))
    ) {
      toast.error("请填写按钮文字及有效的站内路径或 HTTP/HTTPS 链接或 mailto 邮箱地址");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "公告保存失败");
      const next = config(data.announcement);
      setForm(next);
      setSaved(next);
      toast.success(next.enabled && next.content ? "公告已发布" : "公告已关闭，内容已保留");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "保存失败，请重试");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <AdminSurface>
        <AdminLoading rows={5} />
      </AdminSurface>
    );
  }
  if (error) {
    return (
      <AdminSurface>
        <AdminError message={error} onRetry={() => setRetry((v) => v + 1)} />
      </AdminSurface>
    );
  }

  const toggleItems = (
    [
      ["enabled", "显示站点公告", "控制公告是否对访客和用户显示"],
      [
        "closable",
        "允许用户关闭公告",
        "开启后显示关闭按钮；用户关闭后在当前浏览器持续隐藏，发布新公告后再次显示",
      ],
      ["actionEnabled", "显示跳转按钮", "在公告右侧显示可跳转的操作按钮"],
    ] as const
  ).filter(([key]) => (models ? key === "enabled" : !registration || key !== "closable"));

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  return (
    <AdminSurface>
      <div className="border-b border-gray-200/70 px-4 py-4 md:px-5 dark:border-white/[0.07]">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          {models ? "登录页模型展示" : registration ? "注册页提示" : "站点顶部公告"}
        </h3>
        <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">
          {models
            ? "配置登录和注册页面左侧的前沿模型示例，每行一个模型名称。请按本站实际提供的模型填写；留空或关闭后隐藏。"
            : registration
              ? "在注册与申请表单底部显示安静的文字提示。内容独立保存，不影响聊天页公告；留空或关闭后不显示。"
              : "配置聊天页顶部的公告栏。关闭显示后保留内容，方便下次启用。"}
        </p>
      </div>

      <div className="divide-y divide-gray-100 px-4 md:px-5 dark:divide-white/[0.06]">
        {toggleItems.map(([key, label, description]) => {
          const displayLabel = models
            ? "显示模型示例"
            : registration && key === "enabled"
              ? "显示注册页提示"
              : label;
          const displayDescription =
            registration && key === "actionEnabled"
              ? "在提示正文后显示联系链接，支持 mailto 邮箱地址"
              : description;
          return (
            <div
              className="grid grid-cols-1 gap-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-6"
              key={key}
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  {displayLabel}
                </p>
                <p className="mt-0.5 text-xs leading-5 text-gray-500 dark:text-gray-400">
                  {displayDescription}
                </p>
              </div>
              <div className="justify-self-start sm:justify-self-end">
                <ToggleSwitch
                  aria-label={displayLabel}
                  checked={form[key]}
                  disabled={saving}
                  onChange={(checked) => change({ [key]: checked })}
                />
              </div>
            </div>
          );
        })}

        <div className="space-y-2 py-4">
          <div className="flex items-center justify-between gap-2">
            <label
              className="text-sm font-medium text-gray-900 dark:text-gray-100"
              htmlFor="announcement-content"
            >
              {models ? "模型名称（每行一个）" : "公告内容"}
            </label>
            <span className="font-jakarta text-xs tabular-nums text-gray-400">
              {form.content.length} / 1000
            </span>
          </div>
          <AppTextArea
            disabled={saving}
            id="announcement-content"
            maxLength={1000}
            onChange={(e) => change({ content: e.target.value })}
            placeholder={
              registration
                ? "例如：本站计划采用付费服务，请确认有使用需求后再申请。如需了解开通方式，请先邮件联系管理员。"
                : "输入要展示的公告文字"
            }
            rows={4}
            value={form.content}
          />
        </div>

        {!models && form.actionEnabled && (
          <div className="grid gap-4 py-4 sm:grid-cols-[1fr_2fr]">
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-gray-900 dark:text-gray-100"
                htmlFor="announcement-action-label"
              >
                按钮文字
              </label>
              <AppInput
                className="h-10 md:h-9"
                disabled={saving}
                id="announcement-action-label"
                maxLength={24}
                onChange={(e) => change({ actionLabel: e.target.value })}
                placeholder={registration ? "联系管理员" : "查看榜单"}
                value={form.actionLabel}
              />
            </div>
            <div>
              <label
                className="mb-1.5 block text-sm font-medium text-gray-900 dark:text-gray-100"
                htmlFor="announcement-action-url"
              >
                跳转地址
              </label>
              <AppInput
                className="h-10 md:h-9"
                disabled={saving}
                id="announcement-action-url"
                maxLength={2048}
                onChange={(e) => change({ actionUrl: e.target.value })}
                placeholder={
                  registration ? "mailto:你的联系邮箱" : "/rankings 或 https://example.com"
                }
                value={form.actionUrl}
              />
            </div>
          </div>
        )}

        {form.content.trim() && (
          <div className="py-4">
            <div className="mb-2 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span>显示预览{!form.enabled && " · 公告当前已关闭"}</span>
              {previewHidden && (
                <button
                  className="min-h-8 text-gray-600 underline underline-offset-4 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                  onClick={() => setPreviewHidden(false)}
                  type="button"
                >
                  重新预览
                </button>
              )}
            </div>
            {!previewHidden &&
              (models ? (
                <p className="whitespace-pre-wrap rounded-lg border border-gray-200/70 bg-gray-50/70 p-3.5 text-sm leading-7 dark:border-white/[0.07] dark:bg-white/[0.03]">
                  {form.content}
                </p>
              ) : registration ? (
                <RegistrationNoticeSurface announcement={{ ...form, enabled: true }} />
              ) : (
                <AnnouncementSurface
                  announcement={form}
                  onClose={() => setPreviewHidden(true)}
                  preview
                />
              ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-gray-200/70 px-4 py-3 md:px-5 dark:border-white/[0.07]">
        <AdminButton disabled={saving || !dirty} loading={saving} onClick={() => void save()} primary>
          {saving ? "正在保存…" : models ? "保存模型展示" : "保存公告设置"}
        </AdminButton>
      </div>
    </AdminSurface>
  );
}
