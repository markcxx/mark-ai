import type { WordBlock } from "@/lib/importedOffice";

export function ImportedWord({ blocks, zoom }: { blocks: WordBlock[]; zoom: number }) {
  return (
    <div className="paper-canvas">
      <article
        className="doc-paper uploaded-paper"
        style={{ fontSize: zoom / 100 + "em", maxWidth: 8 * zoom }}
      >
        {blocks.map((block, index) => {
          if (block.kind === "image") return <img key={index} src={block.url} alt={block.name} />;
          if (block.kind === "table")
            return (
              <div key={index} className="sheet-scroll">
                <table>
                  <tbody>
                    {block.rows.map((row, i) => (
                      <tr key={i}>
                        {row.map((cell, j) => (
                          <td key={j}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          const Tag =
            block.level === 1 ? "h1" : block.level === 2 ? "h2" : block.level === 3 ? "h3" : "p";
          return (
            <Tag
              key={index}
              style={{ textAlign: block.centered ? "center" : undefined }}
              data-bullet={block.bullet}
            >
              {block.runs.map((r, j) => (
                <span
                  key={j}
                  style={{
                    fontWeight: r.bold ? 650 : undefined,
                    fontStyle: r.italic ? "italic" : undefined,
                  }}
                >
                  {r.text}
                </span>
              ))}
            </Tag>
          );
        })}
      </article>
    </div>
  );
}
