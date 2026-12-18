"use client";

import type { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

type IconButtonSize = "xs" | "sm" | "md";
type IconButtonVariant = "ghost" | "danger" | "favorite";
type IconButtonShape = "circle" | "rounded";

const sizeClass: Record<IconButtonSize, string> = {
  md: "h-10 w-10",
  sm: "h-10 w-10 md:h-8 md:w-8",
  xs: "h-9 w-9 md:h-7 md:w-7",
};

const shapeClass: Record<IconButtonShape, string> = {
  circle: "rounded-full",
  rounded: "rounded-md",
};

const variantClass: Record<IconButtonVariant, string> = {
  danger:
    "text-gray-400 hover:bg-red-50 hover:text-red-600 dark:text-gray-500 dark:hover:bg-red-900/20 dark:hover:text-red-400",
  favorite:
    "text-amber-500 hover:bg-amber-500/10 hover:text-amber-600 dark:text-amber-400 dark:hover:bg-amber-400/10",
  ghost:
    "text-gray-500 hover:bg-black/[0.055] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.08] dark:hover:text-gray-100",
};

export function IconButton({
  active,
  children,
  className,
  shape = "circle",
  size = "md",
  type = "button",
  variant = "ghost",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  shape?: IconButtonShape;
  size?: IconButtonSize;
  variant?: IconButtonVariant;
}) {
  return (
    <button
      className={cn(
        "inline-flex shrink-0 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/25",
        sizeClass[size],
        shapeClass[shape],
        variantClass[variant],
        active && "bg-black/[0.07] text-gray-900 dark:bg-white/[0.12] dark:text-gray-100",
        className,
      )}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}
