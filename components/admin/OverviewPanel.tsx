"use client";

import {
  Ban,
  Clock3,
  MailWarning,
  MessageCircleMore,
  MessageSquareText,
  Send,
  UserPlus,
  Users,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import {
  AdminError,
  AdminSurface,
  formatBytes,
  StatusBadge,
} from "@/components/admin/AdminPrimitives";
import { OverviewDistributionChart } from "@/components/admin/OverviewDistributionChart";
import { UsageTrendChart } from "@/components/admin/UsageTrendChart";
import { cn } from "@/lib/utils";

type OverviewData = {
  fileTypes: Array<{ name: string; value: number }>;
  providerTypes: Array<{ name: string; value: number }>;
  rangeDays: number;
  refreshToken?: number;
  stats: {
    bannedUsers: number;
    emailDeliveryRate: number | null;
    failedEmails: number;
    fileBytes: number;
    files: number;
    messages: number;
    newUsers: number;
    pendingWaitlist: number;
    sessions: number;
    users: number;
    verifiedUsers: number;
  };
  activityTrend: Array<{ date: string; sessions: number }>;
  trend: Array<{
    date: string;
    files: number;
    messages: number;
    sessions: number;
    users: number;
  }>;
};

type OverviewPanelProps = {
  onBusyChange?: (busy: boolean) => void;
  rangeDays: number;
  refreshToken?: number;
};

const fileTypeLabels: Record<string, string> = {
  application: "文档与应用",
  audio: "音频",
  image: "图片",
  text: "文本",
  video: "视频",
};

const formatCount = (value: number) => new Intl.NumberFormat("zh-CN").format(Number(value) || 0);

function DashboardSection({
  title,
  description,
  extra,
  children,
  className,
}: {
  title: string;
  description: string;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AdminSurface className={cn("flex flex-col", className)}>
      <div className="flex items-start justify-between gap-3 border-b border-gray-200/70 px-4 py-3.5 md:px-5 dark:border-white/[0.07]">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{description}</p>
        </div>
        {extra && <div className="shrink-0">{extra}</div>}
      </div>
      <div className="flex-1 p-4 md:p-5">{children}</div>
    </AdminSurface>
  );
}

const weekdayLabels = ["一", "二", "三", "四", "五", "六", "日"];

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function ActivityHeatmap({ trend }: { trend: OverviewData["activityTrend"] }) {
  const values = new Map(trend.map((item) => [item.date, item.sessions]));
  const firstDate = trend[0]?.date ? new Date(`${trend[0].date}T00:00:00Z`) : new Date();
  const lastDate = trend.at(-1)?.date ? new Date(`${trend.at(-1)?.date}T00:00:00Z`) : firstDate;

  const start = new Date(firstDate);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const end = new Date(lastDate);
  end.setUTCDate(end.getUTCDate() + (6 - ((end.getUTCDay() + 6) % 7)));
  const weekCount = Math.max(
    1,
    Math.floor((end.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1,
  );
  const weeks = Array.from({ length: weekCount }, (_, weekIndex) =>
    Array.from({ length: 7 }, (_, dayIndex) => {
      const date = new Date(start);
      date.setUTCDate(start.getUTCDate() + weekIndex * 7 + dayIndex);
      return date;
    }),
  );
  const maxValue = Math.max(1, ...trend.map((item) => item.sessions));
  const gridStyle = { gridTemplateColumns: `20px repeat(${weekCount}, 13px)` };

  return (
    <div className="w-full overflow-x-auto">
      <div className="grid w-max gap-1" style={gridStyle}>
        <span aria-hidden="true" />
        {weeks.map((week, index) => {
          const monthChanged =
            index === 0 || week[0].getUTCMonth() !== weeks[index - 1][0].getUTCMonth();
          return (
            <span className="truncate text-[10px] text-gray-400" key={dateKey(week[0])}>
              {monthChanged ? `${week[0].getUTCMonth() + 1}月` : ""}
            </span>
          );
        })}
        {weekdayLabels.map((label, rowIndex) => (
          <Fragment key={label}>
            <span className="self-center text-[10px] text-gray-400">{label}</span>
            {weeks.map((week) => {
              const key = dateKey(week[rowIndex]);
              const value = values.get(key);
              const intensity =
                typeof value === "number" && value > 0 ? 0.14 + 0.86 * (value / maxValue) : 0;
              const description =
                typeof value === "number" && value > 0
                  ? `${formatCount(value)} 个新对话`
                  : "暂无数据";
              return (
                <span
                  aria-label={`${key}：${description}`}
                  className={cn(
                    "h-[13px] w-[13px] rounded-[2px] border",
                    intensity > 0
                      ? "border-transparent"
                      : "border-gray-100 bg-gray-50 dark:border-white/[0.06] dark:bg-white/[0.03]",
                  )}
                  data-markai-tooltip={`${key}：${description}`}
                  key={key}
                  style={
                    intensity > 0
                      ? { backgroundColor: `rgba(112, 182, 163, ${intensity})` }
                      : undefined
                  }
                />
              );
            })}
          </Fragment>
        ))}
      </div>
      <div className="mt-3 flex w-max items-center gap-1.5 text-[10px] text-gray-400">
        <span>低活跃</span>
        {["bg-gray-100 dark:bg-white/[0.06]", "bg-[#d6eae3]", "bg-[#a5d0c1]", "bg-[#70b6a3]"].map(
          (color) => (
            <span className={cn("h-2.5 w-2.5 rounded-[2px]", color)} key={color} />
          ),
        )}
        <span>高活跃</span>
      </div>
    </div>
  );
}

function OverviewSkeleton({ rangeDays }: { rangeDays: number }) {
  return (
    <div
      aria-busy="true"
      aria-label={`正在加载近 ${rangeDays} 天的概览数据`}
      className="animate-pulse space-y-4"
      role="status"
    >
      <AdminSurface>
        <div className="grid grid-cols-2 divide-y divide-gray-100 sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-white/[0.06]">
          {[0, 1, 2, 3].map((item) => (
            <div className="space-y-3 p-4 md:p-5" key={item}>
              <div className="h-3 w-20 rounded bg-gray-100 dark:bg-white/[0.06]" />
              <div className="h-7 w-24 rounded bg-gray-100 dark:bg-white/[0.06]" />
              <div className="h-2.5 w-28 rounded bg-gray-100/80 dark:bg-white/[0.04]" />
            </div>
          ))}
        </div>
      </AdminSurface>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <AdminSurface className="h-[410px] p-5">
          <div className="h-4 w-24 rounded bg-gray-100 dark:bg-white/[0.06]" />
          <div className="mt-6 h-[300px] rounded-lg bg-gray-50 dark:bg-white/[0.03]" />
        </AdminSurface>
        <AdminSurface className="h-[410px] p-5">
          <div className="h-4 w-24 rounded bg-gray-100 dark:bg-white/[0.06]" />
          <div className="mt-6 space-y-4">
            <div className="h-16 rounded-lg bg-gray-50 dark:bg-white/[0.03]" />
            {[0, 1, 2, 3].map((item) => (
              <div className="h-10 rounded bg-gray-50 dark:bg-white/[0.03]" key={item} />
            ))}
          </div>
        </AdminSurface>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <AdminSurface className="h-[320px] p-5" key={item}>
            <div className="h-4 w-24 rounded bg-gray-100 dark:bg-white/[0.06]" />
            <div className="mt-5 h-[220px] rounded-lg bg-gray-50 dark:bg-white/[0.03]" />
          </AdminSurface>
        ))}
      </div>
    </div>
  );
}

export function OverviewPanel({
  onBusyChange,
  rangeDays,
  refreshToken = 0,
}: OverviewPanelProps) {
  const [data, setData] = useState<OverviewData>();
  const [error, setError] = useState("");

  const requestRef = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedKey, setLoadedKey] = useState("");
  const requestKey = `${rangeDays}:${refreshToken}`;
  const busy = loading || loadedKey !== requestKey;

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  const load = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/overview?days=${rangeDays}&refresh=${refreshToken}`,
        { cache: "no-store", signal: controller.signal },
      );
      const result = await response.json();
      if (controller.signal.aborted || requestRef.current !== controller) return;
      if (!response.ok) throw new Error(result.error || "概览数据加载失败");
      setData(result);
      setLoadedKey(`${rangeDays}:${refreshToken}`);
    } catch (loadError) {
      if (controller.signal.aborted || requestRef.current !== controller) return;
      setError(loadError instanceof Error ? loadError.message : "概览数据加载失败");
    } finally {
      if (!controller.signal.aborted && requestRef.current === controller) setLoading(false);
    }
  }, [rangeDays, refreshToken]);

  useEffect(() => {
    void load();
    return () => requestRef.current?.abort();
  }, [load]);

  if (error) {
    return (
      <AdminSurface>
        <AdminError message={error} onRetry={() => void load()} />
      </AdminSurface>
    );
  }

  if (!data || busy) {
    return <OverviewSkeleton rangeDays={rangeDays} />;
  }

  const metrics = [
    {
      caption: "截至当前累计",
      icon: Users,
      label: "全部用户",
      value: formatCount(data.stats.users),
    },
    {
      caption: "所选时间范围内注册",
      icon: UserPlus,
      label: `近 ${rangeDays} 天新增`,
      value: formatCount(data.stats.newUsers),
    },
    {
      caption: "截至当前累计",
      icon: MessageCircleMore,
      label: "全部对话",
      value: formatCount(data.stats.sessions),
    },
    {
      caption: "截至当前累计",
      icon: MessageSquareText,
      label: "全部消息",
      value: formatCount(data.stats.messages),
    },
  ];

  const providers = (data.providerTypes || []).slice(0, 6);
  const fileTypes = (data.fileTypes || [])
    .map((item) => ({ ...item, name: fileTypeLabels[item.name] || item.name }))
    .sort((a, b) => b.value - a.value);

  const periodMessages = data.trend.reduce((sum, day) => sum + day.messages, 0);
  const periodSessions = data.trend.reduce((sum, day) => sum + day.sessions, 0);
  const averageDepth = periodSessions ? (periodMessages / periodSessions).toFixed(1) : "—";
  const verifiedRate = data.stats.users
    ? ((data.stats.verifiedUsers / data.stats.users) * 100).toFixed(1)
    : "0.0";

  const reminders = [
    {
      icon: Clock3,
      label: "待审批等候名单",
      status: data.stats.pendingWaitlist > 0 ? "pending" : "user",
      value: formatCount(data.stats.pendingWaitlist),
    },
    {
      icon: MailWarning,
      label: "失败邮件",
      status: data.stats.failedEmails > 0 ? "banned" : "user",
      value: formatCount(data.stats.failedEmails),
    },
    {
      icon: Ban,
      label: "已封禁用户",
      status: data.stats.bannedUsers > 0 ? "rejected" : "user",
      value: formatCount(data.stats.bannedUsers),
    },
    {
      icon: Send,
      label: "邮件投递率",
      status:
        data.stats.emailDeliveryRate === null
          ? "user"
          : data.stats.emailDeliveryRate >= 95
            ? "active"
            : "pending",
      value:
        data.stats.emailDeliveryRate === null
          ? "暂无记录"
          : `${data.stats.emailDeliveryRate.toFixed(1)}%`,
    },
  ];

  return (
    <div className="space-y-4">
      <AdminSurface>
        <div className="grid grid-cols-2 divide-y divide-gray-200/70 sm:grid-cols-4 sm:divide-x sm:divide-y-0 dark:divide-white/[0.07]">
          {metrics.map(({ caption, icon: Icon, label, value }, index) => (
            <div
              className={cn(
                "min-w-0 p-4 md:p-5",
                index % 2 === 1 && "border-l border-gray-200/70 sm:border-l-0 dark:border-white/[0.07]",
              )}
              key={label}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs text-gray-500 dark:text-gray-400">{label}</span>
                <Icon
                  aria-hidden="true"
                  className="shrink-0 text-gray-400 dark:text-gray-500"
                  size={15}
                  strokeWidth={1.7}
                />
              </div>
              <p className="mt-3 truncate font-jakarta text-2xl font-semibold tracking-tight tabular-nums text-gray-900 dark:text-gray-100 md:text-[28px]">
                {value}
              </p>
              <p className="mt-1.5 truncate text-[11px] text-gray-400">{caption}</p>
            </div>
          ))}
        </div>
      </AdminSurface>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <DashboardSection description={`近 ${rangeDays} 天 · 用户增长与对话活动`} title="使用趋势">
          <UsageTrendChart data={data.trend} />
        </DashboardSection>
        <DashboardSection description="账户验证与需要关注的事项" title="运营状态">
          <div className="border-b border-gray-200/70 pb-4 dark:border-white/[0.07]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs text-gray-500 dark:text-gray-400">邮箱验证率</span>
              <span className="font-jakarta text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                {verifiedRate}
                <span className="ml-0.5 text-xs font-normal text-gray-400">%</span>
              </span>
            </div>
            <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/[0.08]">
              <div
                className="h-full rounded-full bg-gray-800 transition-[width] duration-300 dark:bg-gray-200"
                style={{ width: `${verifiedRate}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] tabular-nums text-gray-400">
              {formatCount(data.stats.verifiedUsers)} / {formatCount(data.stats.users)} 位用户已验证
            </p>
          </div>
          <div className="mt-1 divide-y divide-gray-100 dark:divide-white/[0.06]">
            {reminders.map(({ icon: Icon, label, status, value }) => (
              <div className="flex min-h-12 items-center gap-2.5" key={label}>
                <Icon
                  aria-hidden="true"
                  className="shrink-0 text-gray-400 dark:text-gray-500"
                  size={15}
                />
                <span className="min-w-0 flex-1 truncate text-xs text-gray-600 dark:text-gray-300">
                  {label}
                </span>
                <StatusBadge label={value} status={status} />
              </div>
            ))}
          </div>
        </DashboardSection>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <DashboardSection description="累计对话数 · Top 6" title="模型服务商">
          <OverviewDistributionChart data={providers} kind="provider" />
        </DashboardSection>
        <DashboardSection
          description="按文件容量分布 · 不含头像"
          extra={
            <div className="text-right">
              <p className="font-jakarta text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                {formatBytes(data.stats.fileBytes)}
              </p>
              <p className="text-[11px] tabular-nums text-gray-400">
                {formatCount(data.stats.files)} 个文件
              </p>
            </div>
          }
          title="存储构成"
        >
          <OverviewDistributionChart data={fileTypes} kind="storage" />
        </DashboardSection>
        <DashboardSection description="过去 90 天 · 每日新建对话" title="对话节奏">
          <div className="mb-4 border-b border-gray-200/70 pb-4 dark:border-white/[0.07]">
            <p className="text-xs text-gray-500 dark:text-gray-400">
              近 {rangeDays} 天平均对话深度（消息数 / 新建对话数）
            </p>
            <p className="mt-1.5 font-jakarta text-2xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">
              {averageDepth}
              <span className="ml-1.5 font-sans text-xs font-normal text-gray-400">条 / 个</span>
            </p>
            <p className="mt-1 text-[11px] text-gray-400">包含期间在历史对话中发送的消息</p>
          </div>
          <ActivityHeatmap trend={data.activityTrend} />
        </DashboardSection>
      </div>
    </div>
  );
}
