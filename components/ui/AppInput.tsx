"use client";

import { Eye, EyeOff } from "lucide-react";
import { forwardRef, useState } from "react";
import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

const inputClassName =
  "h-8 w-full rounded-lg border border-black/[0.1] bg-[var(--chat-panel-bg)] px-3 text-sm text-gray-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] outline-none transition-[border-color,box-shadow,background-color] placeholder:text-gray-400 hover:border-black/[0.18] focus:border-primary/50 focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-black/[0.03] disabled:text-gray-400 dark:border-white/[0.12] dark:bg-white/[0.05] dark:text-gray-100 dark:shadow-none dark:placeholder:text-gray-500 dark:hover:border-white/[0.22] dark:focus:border-white/30 dark:focus:ring-white/[0.08] dark:disabled:bg-white/[0.03]";

export const AppInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function AppInput({ className, ...props }, ref) {
    return <input className={cn(inputClassName, className)} ref={ref} {...props} />;
  },
);

export const AppPasswordInput = forwardRef<
  HTMLInputElement,
  Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { inputClassName?: string }
>(function AppPasswordInput(
  { className, disabled, inputClassName: passwordInputClassName, ...props },
  ref,
) {
  const [visible, setVisible] = useState(false);

  return (
    <span className={cn("relative block", className)}>
      <input
        className={cn(inputClassName, passwordInputClassName, "pr-10")}
        disabled={disabled}
        ref={ref}
        type={visible ? "text" : "password"}
        {...props}
      />
      <button
        aria-label={visible ? "隐藏密码" : "显示密码"}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-400 transition-colors hover:text-gray-600 disabled:pointer-events-none disabled:opacity-40 dark:hover:text-gray-200"
        data-markai-tooltip={visible ? "隐藏密码" : "显示密码"}
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
        type="button"
      >
        {visible ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
    </span>
  );
});

export const AppTextArea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function AppTextArea({ className, ...props }, ref) {
  return (
    <textarea
      className={cn(
        inputClassName,
        "h-auto min-h-20 resize-y py-2 leading-5",
        className,
      )}
      ref={ref}
      {...props}
    />
  );
});
