"use client";

import { Camera, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import AppImage from "@/components/ui/AppImage";
import { AppInput, AppTextArea } from "@/components/ui/AppInput";
import { AppNumberInput } from "@/components/ui/AppNumberInput";
import { AppSelect } from "@/components/ui/AppSelect";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { ToggleSwitch } from "@/components/ui/ToggleSwitch";
import { useSession } from "@/lib/auth-client";
import { uploadFile } from "@/lib/client/file-upload";
import { useSettingsStore } from "@/stores/useSettingsStore";
import {
  SettingRow,
  SettingsButton,
  SettingsError,
  SettingsGroup,
  SettingsSkeleton,
} from "./SettingsPrimitives";

export type UserProfile = {
  age?: number | null;
  avatar?: string | null;
  email?: string;
  fullName?: string | null;
  profileCompleted?: boolean;
  role?: string | null;
  username?: string | null;
};

export function ProfileSettings({
  embedded = false,
  initialProfile,
  fallbackName = "",
  fallbackAvatar,
  email,
  onSaved,
  onSavingChange,
  onSecurity,
}: {
  embedded?: boolean;
  initialProfile?: UserProfile | null;
  fallbackName?: string;
  fallbackAvatar?: string | null;
  email?: string;
  onSaved?: (profile: UserProfile) => void;
  onSavingChange?: (saving: boolean) => void;
  onSecurity?: () => void;
}) {
  const { data: session } = useSession();
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile || null);
  const [name, setName] = useState(initialProfile?.fullName || fallbackName);
  const [age, setAge] = useState<number | null>(initialProfile?.age ?? null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void fetch("/api/profile", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "无法加载个人资料");
        return body.user as UserProfile;
      })
      .then((user) => {
        if (controller.signal.aborted) return;
        setProfile(user);
        setName(user.fullName || fallbackName);
        setAge(typeof user.age === "number" ? user.age : null);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "无法加载个人资料");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [retry, fallbackName]);

  useEffect(() => {
    if (!avatarFile) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(avatarFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  const save = async () => {
    const fullName = name.trim();
    const years = age ?? undefined;
    if (fullName.length < 2) return toast.error("昵称至少需要 2 个字符");
    if (years !== undefined && (!Number.isInteger(years) || years < 6 || years > 120))
      return toast.error("请输入 6～120 岁之间的有效年龄");
    setSaving(true);
    onSavingChange?.(true);
    try {
      if (avatarFile) await uploadFile(avatarFile, { kind: "avatar" });
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, ...(years !== undefined ? { age: years } : {}) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "保存失败");
      const refreshed = await fetch("/api/profile", { cache: "no-store" });
      const next = await refreshed.json();
      if (!refreshed.ok) throw new Error(next.error || "资料刷新失败");
      setProfile(next.user);
      setAvatarFile(null);
      window.dispatchEvent(new CustomEvent("markai:profile-updated", { detail: next.user }));
      toast.success("个人资料已更新");
      onSaved?.(next.user);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "保存失败，请重试");
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  };

  if (loading) return <SettingsSkeleton />;
  if (error)
    return <SettingsError message={error} onRetry={() => setRetry((value) => value + 1)} />;

  const avatar = preview || profile?.avatar || fallbackAvatar || session?.user.image;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <SettingsGroup embedded={embedded} title={embedded ? undefined : "账户资料"}>
        <SettingRow description="支持 JPG、PNG 和 WebP 图片，最大 2 MB" title="头像">
          <div className="flex items-center gap-3 sm:justify-end">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-gray-500 ring-1 ring-gray-200/80 dark:bg-white/[0.08] dark:ring-white/10">
              {avatar ? (
                <AppImage
                  alt="用户头像"
                  className="object-cover"
                  height={48}
                  native
                  src={avatar}
                  width={48}
                />
              ) : (
                <UserRound size={20} />
              )}
            </span>
            <SettingsButton disabled={saving} onClick={() => input.current?.click()}>
              <Camera size={14} />
              更换头像
            </SettingsButton>
            <input
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => setAvatarFile(event.target.files?.[0] || null)}
              ref={input}
              type="file"
            />
          </div>
        </SettingRow>
        <SettingRow description="显示在工作空间个人资料中的称呼，至少 2 个字符" htmlFor="profile-name" title="昵称">
          <AppInput
            aria-label="昵称"
            className="w-full sm:w-[240px]"
            disabled={saving}
            id="profile-name"
            maxLength={40}
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
        </SettingRow>
        {profile?.username && (
          <SettingRow title="用户名">
            <span className="font-jakarta text-sm text-gray-600 dark:text-gray-300">
              {profile.username}
            </span>
          </SettingRow>
        )}
        <SettingRow title="邮箱">
          <span className="block break-all text-sm text-gray-600 dark:text-gray-300">
            {profile?.email || email || session?.user.email || "未绑定"}
          </span>
        </SettingRow>
        <SettingRow description="仅用于调整表达方式与内容边界，不对外展示" title="年龄">
          <AppNumberInput
            className="w-28"
            disabled={saving}
            max={120}
            min={6}
            onChange={setAge}
            value={age}
          />
        </SettingRow>
        {onSecurity && (
          <SettingRow description="前往账户安全页面更新登录密码" title="密码">
            <SettingsButton onClick={onSecurity}>修改密码</SettingsButton>
          </SettingRow>
        )}
        <SettingRow title="账户角色">
          <span className="inline-flex rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 dark:bg-white/[0.07] dark:text-gray-300">
            {profile?.role === "admin" ? "管理员" : "用户"}
          </span>
        </SettingRow>
      </SettingsGroup>
      <div className="mt-4 flex justify-end">
        <SettingsButton disabled={saving} primary type="submit">
          {saving ? "正在保存…" : "保存资料"}
        </SettingsButton>
      </div>
    </form>
  );
}

export function PersonalizationSettings() {
  const settings = useSettingsStore((state) => state.languageModel);
  const update = useSettingsStore((state) => state.updateLanguageModel);
  return (
    <>
      <SettingsGroup
        collapsibleOnMobile
        description="启用后，这些信息会用于后续对话的回复指导。"
        title="个人偏好"
      >
        <SettingRow description="控制是否将下方偏好附加到对话上下文" title="启用个性化">
          <ToggleSwitch
            aria-label="启用个性化"
            checked={settings.personalizationEnabled}
            onChange={(personalizationEnabled) => update({ personalizationEnabled })}
          />
        </SettingRow>
        <SettingRow description="助手在回复中对你的称呼" htmlFor="pref-name" title="如何称呼你">
          <AppInput
            aria-label="如何称呼你"
            className="w-full sm:w-[260px]"
            defaultValue={settings.preferredName}
            id="pref-name"
            maxLength={60}
            onBlur={(e) => update({ preferredName: e.target.value })}
            placeholder="例如：Mark"
          />
        </SettingRow>
        <SettingRow description="帮助模型提供更贴近工作背景的解释" htmlFor="pref-occupation" title="职业">
          <AppInput
            aria-label="职业"
            className="w-full sm:w-[260px]"
            defaultValue={settings.occupation}
            id="pref-occupation"
            maxLength={120}
            onBlur={(e) => update({ occupation: e.target.value })}
            placeholder="例如：前端工程师、产品经理"
          />
        </SettingRow>
        <SettingRow
          description="填写常见领域或关注方向，离开输入框后自动保存"
          htmlFor="pref-interests"
          stacked
          title="兴趣与背景"
        >
          <AppTextArea
            aria-label="兴趣与背景"
            defaultValue={settings.interests}
            id="pref-interests"
            maxLength={500}
            onBlur={(e) => update({ interests: e.target.value })}
            placeholder="例如：偏好简洁直接的代码示例，常用 TypeScript 与 React"
          />
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup
        collapsibleOnMobile
        description="启用个性化后应用于后续对话"
        title="回复方式"
      >
        <SettingRow description="设定助手默认使用的回复语言" title="回复语言">
          <div className="w-full sm:w-[220px]">
            <AppSelect
              aria-label="回复语言"
              onChange={(value) =>
                update({ responseLanguage: value as typeof settings.responseLanguage })
              }
              options={[
                { value: "auto", label: "跟随对话" },
                { value: "zh-CN", label: "简体中文" },
                { value: "en-US", label: "English" },
              ]}
              style={{ width: "100%" }}
              value={settings.responseLanguage}
            />
          </div>
        </SettingRow>
        <SettingRow description="控制回答的详略程度" title="回复长度">
          <SegmentedControl
            className="w-full sm:w-auto"
            onChange={(responseLength) => update({ responseLength })}
            options={[
              { value: "concise", label: "简洁" },
              { value: "balanced", label: "适中" },
              { value: "detailed", label: "详细" },
            ]}
            value={settings.responseLength}
          />
        </SettingRow>
        <SettingRow description="选择模型表达的语气风格" title="回复语气">
          <SegmentedControl
            className="w-full sm:w-auto"
            onChange={(responseTone) => update({ responseTone })}
            options={[
              { value: "direct", label: "直接" },
              { value: "friendly", label: "友好" },
              { value: "professional", label: "专业" },
            ]}
            value={settings.responseTone}
          />
        </SettingRow>
        <SettingRow
          description="描述你希望模型遵循的表达习惯与工作要求，离开输入框后自动保存"
          htmlFor="pref-instructions"
          stacked
          title="自定义指令"
        >
          <AppTextArea
            aria-label="自定义指令"
            defaultValue={settings.customInstructions}
            id="pref-instructions"
            maxLength={4000}
            onBlur={(e) => update({ customInstructions: e.target.value })}
            rows={6}
          />
        </SettingRow>
      </SettingsGroup>
    </>
  );
}
