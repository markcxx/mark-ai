import { useSettings } from "@/stores/settings";
import type { ComponentProps } from "react";
import Markdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

export default function MathMarkdown({ remarkPlugins, ...props }: ComponentProps<typeof Markdown>) {
  const inline = useSettings((s) => s.inlineMath);
  return (
    <Markdown
      {...props}
      remarkPlugins={[...(remarkPlugins ?? []), [remarkMath, { singleDollarTextMath: inline }]]}
      rehypePlugins={[rehypeKatex]}
    />
  );
}
