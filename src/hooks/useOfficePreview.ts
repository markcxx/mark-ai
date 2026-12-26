import { useEffect, useState } from "react";
import type { WorkspaceFile } from "@/lib/types";
import type { OfficePreview } from "@/lib/importedOffice";

export function useOfficePreview(file: WorkspaceFile) {
  const local =
    file.origin === "upload" && !!file.url && (file.kind === "docx" || file.kind === "xlsx");
  const [preview, set] = useState<OfficePreview>();
  const [failure, fail] = useState("");
  useEffect(() => {
    if (!local) return;
    const controller = new AbortController();
    const urls: string[] = [];
    function register(blob: Blob) {
      controller.signal.throwIfAborted();
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return url;
    }
    async function read() {
      try {
        const { readOfficePreview } = await import("@/lib/importedOffice");
        const parsed = await readOfficePreview(file, controller.signal, register);
        if (!controller.signal.aborted) set(parsed);
      } catch (error) {
        if (!controller.signal.aborted)
          fail(
            error instanceof Error && /[\u4e00-\u9fa5]/.test(error.message)
              ? error.message
              : "无法读取此文件。请检查文件是否损坏或加密，也可以下载后用本地应用查看。",
          );
      }
    }
    void read();
    return () => {
      controller.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [file, local]);
  return { preview, failure, loading: local && !preview && !failure };
}
