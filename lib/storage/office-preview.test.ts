import { Document, Packer, Paragraph } from "docx";
import { expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

import { injectFileContexts } from "./file-context";
import type { StoredFileRecord } from "./file-storage";
import { createOfficePreviewResponse } from "./office-preview";

const storage = vi.hoisted(() => ({ getStoredFileBytes: vi.fn(), getStoredFilesByIds: vi.fn() }));
vi.mock("./file-storage", () => storage);

const text = "附件解析测试";
const makeWorkbook = () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["标题"], [text]]), "Sheet1");
  return XLSX.write(book, { bookType: "xlsx", type: "buffer" });
};

it.each(["docx", "xlsx"])("reads %s in both preview and chat attachment paths", async (kind) => {
  const bytes =
    kind === "xlsx"
      ? makeWorkbook()
      : await Packer.toBuffer(new Document({ sections: [{ children: [new Paragraph(text)] }] }));
  const file: StoredFileRecord = {
    id: kind,
    kind: "attachment",
    originalName: `test.${kind}`,
    userId: "local",
    contentType: "application/octet-stream",
    size: bytes.length,
    bucket: "local",
    objectKey: kind,
    createdAt: new Date(),
    updatedAt: new Date(),
    status: "ready",
  };
  const preview = await createOfficePreviewResponse(file, bytes);
  expect(await preview?.text()).toContain(text);
  storage.getStoredFilesByIds.mockResolvedValue([file]);
  storage.getStoredFileBytes.mockResolvedValue(bytes);
  const [message] = await injectFileContexts(
    [{ role: "user", content: "读附件", attachments: [{ ...file, name: file.originalName }] }],
    file.userId,
  );
  expect(message.content).toContain(text);
});
