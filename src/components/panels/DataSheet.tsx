import { useGeneration } from "@/stores/generation";
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Sheet,
} from "lucide-react";
import { copy } from "@/lib/actions";
import { IconButton, Menu, MenuItem } from "@/components/ui/Controls";

type Position = { row: number; col: number };
function letter(index: number): string {
  return (
    (index > 25 ? letter(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + (index % 26))
  );
}

const pageSize = 80;
function compare(a: string, b: string) {
  if (a.trim() && b.trim() && Number.isFinite(+a) && Number.isFinite(+b)) return +a - +b;
  return a.localeCompare(b, "zh-CN", { numeric: true });
}
export function DataSheet({
  rows,
  title = "经营数据",
  zoom = 100,
  sheets,
  selectSheet,
}: {
  rows: string[][];
  title?: string;
  zoom?: number;
  sheets?: string[];
  selectSheet?: (n: number) => void;
}) {
  const [page, change] = useState(0);
  const offset = page * pageSize;
  const [order, setOrder] = useState<{ index: number; desc: boolean } | null>(null);
  const [selection, select] = useState<Position>({
    row: rows.length > 1 ? 1 : 0,
    col: (rows[0]?.length ?? 0) > 1 ? 1 : 0,
  });
  const table = useRef<HTMLTableElement>(null);
  const head = rows[0] ?? [];
  const count = Math.max(rows.length - 1, 0);
  const sorted = useMemo(() => {
    if (!order) return rows;
    const [top, ...rest] = rows;
    return [
      top,
      ...rest.sort(
        (a, b) => compare(a[order.index] ?? "", b[order.index] ?? "") * (order.desc ? -1 : 1),
      ),
    ];
  }, [order, rows]);
  const w = Math.max(head.length, 10);
  const h = Math.max(Math.min(count - offset, pageSize) + 1, 39);
  const rowAt = (index: number) => (index === 0 ? 0 : index + offset);
  const current = sorted[rowAt(selection.row)]?.[selection.col] ?? "";
  const address = letter(selection.col) + (rowAt(selection.row) + 1);
  function handleKeys(e: KeyboardEvent) {
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      Enter: [1, 0],
    };
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      e.preventDefault();
      void copy(current);
      return;
    }
    if (!offsets[e.key]) return;
    e.preventDefault();
    const [dy, dx] = offsets[e.key];
    const row = Math.min(h - 1, Math.max(0, selection.row + dy)),
      col = Math.min(w - 1, Math.max(0, selection.col + dx));
    select({ row, col });
    table.current?.rows[row + 1]?.cells[col + 1]?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }
  const color = useGeneration((s) => s.customTools.sheet);
  return (
    <div className="sheet-view" data-color={color}>
      <div className="formula-bar row">
        <b>{address}</b>
        <i>ƒx</i>
        <span className="flex-one truncate">{current}</span>
        <IconButton
          size={14}
          label="复制单元格"
          icon={Copy}
          onClick={() => copy(current)}
          disabled={!current}
        />
      </div>
      <div
        key={page}
        className="sheet-scroll"
        tabIndex={0}
        onKeyDown={handleKeys}
        aria-label={title + "，使用方向键选择单元格"}
      >
        <table ref={table} style={{ fontSize: zoom * 0.125 }} className="workbook">
          <thead>
            <tr>
              <th />
              <>
                {Array.from({ length: w }, (_, col) => (
                  <th key={col} data-selected={col === selection.col}>
                    {letter(col)}
                  </th>
                ))}
              </>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: h }, (_, row) => (
              <tr key={row}>
                <th data-selected={row === selection.row}>{rowAt(row) + 1}</th>
                {Array.from({ length: w }, (_, col) => {
                  const value = sorted[rowAt(row)]?.[col];
                  const active = selection.row === row && selection.col === col;
                  const header = row === 0 && col < head.length;
                  const inner = <span className="truncate">{value}</span>;
                  return (
                    <td
                      key={col}
                      data-header={header}
                      aria-selected={active}
                      data-numeric={value !== undefined && !!value.trim() && !isNaN(+value)}
                      aria-label={letter(col) + (rowAt(row) + 1) + " " + (value ?? "")}
                      onClick={() => select({ row, col })}
                    >
                      {header ? (
                        <button
                          className="row"
                          aria-label={"按" + value + "排序"}
                          onClick={() => {
                            change(0);
                            setOrder({ index: col, desc: order?.index === col && !order.desc });
                            select({ row, col });
                          }}
                        >
                          {inner}
                          {order?.index === col ? (
                            order.desc ? (
                              <ArrowDown size={12} />
                            ) : (
                              <ArrowUp size={12} />
                            )
                          ) : (
                            <ChevronDown size={12} />
                          )}
                        </button>
                      ) : (
                        inner
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="sheet-footer row spread">
        {sheets && sheets.length > 1 ? (
          <Menu
            align="start"
            side="top"
            trigger={
              <button className="row sheet-switch" aria-label={"切换工作表，" + title}>
                <Sheet size={14} />
                <span className="truncate">{title}</span>
                <ChevronDown size={13} />
              </button>
            }
          >
            {sheets.map((name, i) => (
              <MenuItem key={i} checked={title === name} onSelect={() => selectSheet?.(i)}>
                {name}
              </MenuItem>
            ))}
          </Menu>
        ) : (
          <span className="row truncate">
            <Sheet size={14} />
            {title}
          </span>
        )}
        {count > pageSize && (
          <div className="row sheet-pager">
            <IconButton
              icon={ChevronLeft}
              size={15}
              label="上一页数据"
              disabled={!page}
              onClick={() => {
                change(page - 1);
                select({ row: 1, col: 0 });
              }}
            />
            <span>
              {page + 1} / {Math.ceil(count / pageSize)}
            </span>
            <IconButton
              icon={ChevronRight}
              size={15}
              label="下一页数据"
              disabled={offset + pageSize >= count}
              onClick={() => {
                change(page + 1);
                select({ row: 1, col: 0 });
              }}
            />
          </div>
        )}
        <span>
          {count} 行 · {head.length} 列
        </span>
      </div>
    </div>
  );
}
