"use client";

import { AlertCircle, ChevronDown } from "lucide-react";
import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SettingsDivider({ dashed = false }: { dashed?: boolean }) {
  return <hr className="markai-settings-divider" data-dashed={dashed} />;
}

export function SettingsGroup({
  title,
  description,
  children,
  extra,
  bodyClassName,
  collapsibleOnMobile = false,
  defaultMobileOpen = true,
  embedded = false,
}: {
  title?: ReactNode;
  description?: string;
  children: ReactNode;
  extra?: ReactNode;
  bodyClassName?: string;
  collapsibleOnMobile?: boolean;
  defaultMobileOpen?: boolean;
  embedded?: boolean;
}) {
  const [mobileOpen, setMobileOpen] = useState(defaultMobileOpen);

  if (embedded) {
    return (
      <div className={cn("min-w-0 divide-y divide-gray-200/60 dark:divide-white/[0.07]", bodyClassName)}>
        {children}
      </div>
    );
  }

  return (
    <section className="mb-7 min-w-0 last:mb-0">
      {title !== undefined && (
        <div className="mb-2.5 flex flex-wrap items-end justify-between gap-2 px-0.5">
          {collapsibleOnMobile ? (
            <button
              aria-expanded={mobileOpen}
              className="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-2 text-left sm:pointer-events-none sm:min-h-0"
              onClick={() => setMobileOpen((value) => !value)}
              type="button"
            >
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
                {description && (
                  <p className="mt-0.5 text-xs leading-5 font-normal text-gray-500 dark:text-gray-400">
                    {description}
                  </p>
                )}
              </div>
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "shrink-0 text-gray-400 transition-transform duration-150 sm:hidden",
                  !mobileOpen && "-rotate-90",
                )}
                size={15}
              />
            </button>
          ) : (
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
              {description && (
                <p className="mt-0.5 text-xs leading-5 font-normal text-gray-500 dark:text-gray-400">
                  {description}
                </p>
              )}
            </div>
          )}
          {extra && <div className="shrink-0">{extra}</div>}
        </div>
      )}
      <div
        className={cn(
          "min-w-0 overflow-hidden rounded-xl border border-gray-200/80 bg-[var(--chat-panel-bg)] px-4 dark:border-white/[0.08]",
          collapsibleOnMobile && !mobileOpen && "hidden sm:block",
          bodyClassName,
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** Three-part form row: Label -> Control -> Description (stacked on narrow screens, aligned grid on desktop). */
export function SettingRow({
  children,
  description,
  htmlFor,
  title,
  stacked = false,
}: {
  children: ReactNode;
  description?: string;
  htmlFor?: string;
  title: string;
  stacked?: boolean;
}) {
  const labelNode = htmlFor ? (
    <label
      className="text-sm font-medium leading-5 text-gray-900 dark:text-gray-100"
      htmlFor={htmlFor}
    >
      {title}
    </label>
  ) : (
    <div className="text-sm font-medium leading-5 text-gray-900 dark:text-gray-100">{title}</div>
  );

  if (stacked) {
    return (
      <div className="flex min-w-0 flex-col gap-2 border-b border-gray-100 py-3.5 last:border-0 dark:border-white/[0.06]">
        {labelNode}
        <div className="min-w-0 max-w-full [&>*]:max-w-full">{children}</div>
        {description && (
          <p className="text-xs leading-5 text-gray-500 dark:text-gray-400">{description}</p>
        )}
      </div>
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-y-2 border-b border-gray-100 py-3.5 last:border-0 dark:border-white/[0.06] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-8 sm:gap-y-0.5">
      <div className="min-w-0 sm:col-start-1 sm:row-start-1">{labelNode}</div>
      <div
        className={cn(
          "min-w-0 max-w-full [&>*]:max-w-full sm:col-start-2 sm:row-start-1 sm:justify-self-end",
          description && "sm:row-span-2 sm:self-center",
        )}
      >
        {children}
      </div>
      {description && (
        <p className="min-w-0 text-xs leading-5 text-gray-500 dark:text-gray-400 sm:col-start-1 sm:row-start-2">
          {description}
        </p>
      )}
    </div>
  );
}

export function SettingsProfileRow({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <SettingRow description={description} title={title}>
      <div className="flex min-w-0 items-center justify-between gap-2.5 sm:justify-end">
        {children}
      </div>
    </SettingRow>
  );
}

export function SettingsButton({
  className,
  danger,
  primary,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  danger?: boolean;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 md:min-h-8",
        primary
          ? "bg-primary text-white hover:opacity-90 [html.dark[data-primary-color='black']_&]:text-gray-950"
          : danger
            ? "border border-gray-200/90 bg-white text-red-600 hover:border-red-200 hover:bg-red-50 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-red-400 dark:hover:bg-red-500/10"
            : "border border-gray-200/90 bg-white text-gray-700 hover:bg-gray-50 dark:border-white/[0.12] dark:bg-white/[0.04] dark:text-gray-200 dark:hover:bg-white/[0.08]",
        className,
      )}
      {...props}
    />
  );
}

export function SettingsSkeleton() {
  return (
    <div aria-busy="true" aria-label="正在加载设置" className="animate-pulse space-y-6" role="status">
      {[0, 1].map((i) => (
        <div className="space-y-2.5" key={i}>
          <div className="h-4 w-24 rounded bg-gray-100 dark:bg-white/[0.07]" />
          <div className="divide-y divide-gray-100 rounded-xl border border-gray-200/80 px-4 dark:divide-white/[0.06] dark:border-white/[0.08]">
            {[0, 1, 2].map((row) => (
              <div className="flex h-14 items-center justify-between gap-4" key={row}>
                <div className="space-y-1.5">
                  <div className="h-3.5 w-28 rounded bg-gray-100 dark:bg-white/[0.07]" />
                  <div className="h-2.5 w-44 rounded bg-gray-100/80 dark:bg-white/[0.04]" />
                </div>
                <div className="h-7 w-24 rounded-md bg-gray-100 dark:bg-white/[0.07]" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function SettingsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200/80 bg-red-50/70 p-4 text-sm text-red-700 dark:border-red-400/20 dark:bg-red-400/5 dark:text-red-300"
      role="alert"
    >
      <AlertCircle className="shrink-0" size={16} />
      <span className="min-w-0 flex-1">{message}</span>
      <SettingsButton onClick={onRetry}>重试</SettingsButton>
    </div>
  );
}

export function SettingsEmpty({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-sm font-medium text-gray-700 dark:text-gray-200">{title}</p>
      <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-gray-500 dark:text-gray-400">
        {description}
      </p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
