import { Download } from "lucide-react";
import { useEffect } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Brand } from "@/components/ui/Identity";
import { useRemote } from "@/hooks/useRemote";
import { LoadState } from "@/components/studio/LoadState";
import "@/styles/snapshot.css";

export type PublicTurn = {
  question: string;
  answer: string;
  model: string;
  files?: { name: string; id: string; size: string }[];
};
export function SharedTurns({ turns, shareId }: { turns: PublicTurn[]; shareId?: string }) {
  return turns.map(({ question, model, answer, files }, index) => (
    <section key={index}>
      {question && <h2>{question}</h2>}
      <div className="snap-subtitle">{model || "MarkAI"}</div>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          img: () => null,
          a: ({ href, children }) =>
            href && /^https?:\/\//i.test(href) ? (
              <a href={href} rel="noreferrer" target="_blank">
                {children}
              </a>
            ) : (
              <>{children}</>
            ),
        }}
      >
        {answer}
      </Markdown>
      {files?.map((f) => (
        <a
          key={f.id}
          className="snapshot-file"
          href={
            shareId
              ? "/api/public/shares/" +
                encodeURIComponent(shareId) +
                "/files/" +
                encodeURIComponent(f.id)
              : undefined
          }
          download={f.name}
        >
          <Download size={16} />
          <span className="truncate">{f.name}</span>
          <small>{f.size}</small>
        </a>
      ))}
    </section>
  ));
}

export default function SharedSnapshot({ id }: { id: string }) {
  const snapshot = useRemote<{ title: string; turns: PublicTurn[] }>(
    "public/shares/" + encodeURIComponent(id),
  );
  useEffect(() => {
    document.title = (snapshot.data?.title || "对话分享") + " · MarkAI";
  }, [snapshot.data]);
  return (
    <main className="shared-page">
      <header className="row spread">
        <Brand />
        <a href="/" className="btn sm">
          打开工作台
        </a>
      </header>
      {snapshot.data && !snapshot.error ? (
        <article className="snapshot">
          <h1>{snapshot.data.title}</h1>
          <small>只读分享 · {snapshot.data.turns.length} 组问答</small>
          <SharedTurns turns={snapshot.data.turns} shareId={id} />
          <footer>内容由用户分享，AI 生成的信息请注意核实。</footer>
        </article>
      ) : (
        <LoadState {...snapshot} />
      )}
    </main>
  );
}
