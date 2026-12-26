import type { ReactElement, ReactNode } from "react";
import * as HoverCard from "@radix-ui/react-hover-card";
import { useMatch } from "@/hooks/useViewport";

export function Peek({
  trigger,
  children,
  side = "left",
  offset = 16,
}: {
  trigger: ReactElement;
  offset?: number;
  children: ReactNode;
  side?: "left" | "right";
}) {
  const canHover = useMatch("(hover:hover) and (min-width:850px)");
  if (!canHover) return trigger;
  return (
    <HoverCard.Root openDelay={300} closeDelay={90}>
      <HoverCard.Trigger asChild>{trigger}</HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side={side}
          align="center"
          collisionPadding={12}
          sideOffset={offset}
          className="floating peek-card"
        >
          {children}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}
