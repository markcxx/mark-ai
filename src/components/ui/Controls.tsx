import { forwardRef, type ButtonHTMLAttributes, type ReactNode, type ReactElement } from "react";
import { Check, ChevronDown, ChevronRight, X, type LucideIcon } from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import * as Pop from "@radix-ui/react-popover";
import * as Dialog from "@radix-ui/react-dialog";
import * as Switch from "@radix-ui/react-switch";
import * as Select from "@radix-ui/react-select";
import clsx from "clsx";

type Side = "top" | "bottom" | "left" | "right";
type Align = "start" | "center" | "end";

export function Hint({
  label,
  children,
  side = "top",
}: {
  label: ReactNode;
  children: ReactElement;
  side?: Side;
}) {
  if (!label) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={side} sideOffset={7} collisionPadding={8} className="hint">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    icon: LucideIcon;
    label: string;
    size?: number;
    side?: Side;
    active?: boolean;
    hideHint?: boolean;
  }
>(function IconButton(
  { icon: Icon, label, size = 17, className, active, hideHint, side, children, ...props },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={clsx("icon-btn", active && "active", className)}
      {...props}
    >
      <Icon size={size} aria-hidden />
      {children}
    </button>
  );
  return (
    <Hint label={hideHint ? null : label} side={side}>
      {button}
    </Hint>
  );
});

// Radix restores focus on a later task. A newer overlay or a deliberate focus
// handoff (for instance, Quote → composer) must win over that stale callback.
function respectNextFocus(event: Event) {
  const next = document.activeElement;
  if (
    (next && next !== document.body && next !== document.documentElement) ||
    document.querySelector("[data-app-modal], .floating[data-state='open']")
  ) {
    event.preventDefault();
  }
}

interface SurfaceProps {
  trigger: ReactElement;
  children: ReactNode;
  hint?: string;
  side?: Side;
  align?: Align;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  offset?: number;
  preserveFocus?: boolean;
}
export function Popover({
  trigger,
  children,
  hint,
  open,
  onOpenChange,
  align = "start",
  side = "bottom",
  className,
  offset = 6,
  preserveFocus,
}: SurfaceProps) {
  return (
    <Pop.Root open={open} onOpenChange={onOpenChange}>
      <Hint label={hint}>
        <Pop.Trigger asChild>{trigger}</Pop.Trigger>
      </Hint>
      <Pop.Portal>
        <Pop.Content
          onOpenAutoFocus={(e) => {
            if (preserveFocus) e.preventDefault();
          }}
          className={clsx("floating popover", className)}
          side={side}
          align={align}
          collisionPadding={10}
          sideOffset={offset}
          onCloseAutoFocus={respectNextFocus}
        >
          {children}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  );
}

export function Menu({
  trigger,
  children,
  open,
  onOpenChange,
  side = "bottom",
  align = "end",
  className,
  offset = 5,
}: SurfaceProps) {
  return (
    <Dropdown.Root modal={false} open={open} onOpenChange={onOpenChange}>
      <Dropdown.Trigger asChild>{trigger}</Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className={clsx("floating menu", className)}
          align={align}
          side={side}
          sideOffset={offset}
          collisionPadding={8}
          onCloseAutoFocus={respectNextFocus}
        >
          {children}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
export function KeyHint({ keys }: { keys: string }) {
  const apple = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <span className="key-hint" aria-hidden>
      {keys.split(" ").map((key, index) => (
        <kbd key={index}>{!apple && key === "⌘" ? "Ctrl" : key}</kbd>
      ))}
    </span>
  );
}
type ItemProps = {
  icon?: LucideIcon;
  children: ReactNode;
  trailing?: ReactNode;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
};
export function MenuItem({
  icon: Icon,
  children,
  trailing,
  onSelect,
  danger,
  disabled,
  checked,
}: ItemProps) {
  return (
    <Dropdown.Item
      disabled={disabled}
      className={clsx("menu-item", danger && "danger")}
      onSelect={onSelect}
    >
      {Icon && <Icon size={16} />}
      <span className="flex-one truncate">{children}</span>
      {checked && <Check className="menu-check" size={15} />}
      {trailing}
    </Dropdown.Item>
  );
}
export function Submenu({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <Dropdown.Sub>
      <Dropdown.SubTrigger className="menu-item">
        <Icon size={16} />
        <span className="flex-one">{label}</span>
        <ChevronRight className="menu-arrow" size={14} />
      </Dropdown.SubTrigger>
      <Dropdown.Portal>
        <Dropdown.SubContent
          className="floating menu sub-menu"
          alignOffset={-5}
          sideOffset={4}
          collisionPadding={8}
        >
          {children}
        </Dropdown.SubContent>
      </Dropdown.Portal>
    </Dropdown.Sub>
  );
}
export const Divider = () => <div className="separator" role="separator" />;

export function ModalFrame({
  title,
  children,
  onClose,
  wide = false,
  className,
  hideTitle = false,
  autoFocus = true,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
  hideTitle?: boolean;
  autoFocus?: boolean;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="backdrop" />
        <Dialog.Content
          data-app-modal=""
          className={clsx("modal-window", wide && "modal-wide", className)}
          aria-describedby={undefined}
          onCloseAutoFocus={respectNextFocus}
          onOpenAutoFocus={(e) => {
            if (!autoFocus) {
              e.preventDefault();
              return;
            }
            const modal = e.target as HTMLElement;
            const target = modal.querySelector<HTMLElement>(
              'input:not([type="hidden"],[type="file"],[disabled]),textarea:not([disabled]),[data-initial-focus]',
            );
            if (target && target.getClientRects().length) {
              e.preventDefault();
              target.focus({ preventScroll: true });
            } else {
              e.preventDefault();
              modal.focus({ preventScroll: true });
            }
          }}
        >
          <header className={clsx("modal-head", hideTitle && "sr-only")}>
            <Dialog.Title>{title}</Dialog.Title>
            {!hideTitle && (
              <Dialog.Close asChild>
                <IconButton label="关闭" icon={X} />
              </Dialog.Close>
            )}
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Switch.Root
      className="toggle"
      checked={value}
      onCheckedChange={onChange}
      aria-label={label}
      disabled={disabled}
    >
      <Switch.Thumb className="toggle-thumb" />
    </Switch.Root>
  );
}
export function Picker<T extends string>({
  label,
  icon,
  value,
  items,
  onChange,
}: {
  label: string;
  value: T;
  items: ReadonlyArray<readonly [T, string]>;
  icon?: (id: T) => ReactNode;
  onChange: (v: T) => void;
}) {
  return (
    <Select.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <Select.Trigger aria-label={label} className="btn picker">
        <Select.Value />
        <Select.Icon asChild>
          <ChevronDown size={14} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          position="popper"
          sideOffset={4}
          collisionPadding={8}
          className="floating menu select-menu"
          align="end"
        >
          <Select.Viewport>
            {items.map(([id, name]) => (
              <Select.Item key={id} value={id} className="menu-item">
                <Select.ItemText>
                  {icon ? (
                    <span className="row">
                      {icon(id)}
                      <span className="truncate">{name}</span>
                    </span>
                  ) : (
                    name
                  )}
                </Select.ItemText>
                <Select.ItemIndicator>
                  <Check size={15} />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function Segments<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: ReadonlyArray<readonly [T, ReactNode]>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {items.map(([id, content]) => (
        <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
          {content}
        </button>
      ))}
    </div>
  );
}
