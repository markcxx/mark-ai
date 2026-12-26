import { toast } from "sonner";
import { addAttachment, useChat } from "@/stores/chat";
import { ui } from "@/stores/ui";
import { fileSize } from "../../shared/files";
import { requireAccount, useRuntime } from "@/stores/runtime";
import { api, errorText } from "./api";
import type { WorkspaceFile } from "./types";
export { fileSize } from "../../shared/files";

export async function importFiles(list: FileList | File[], attach = true) {
  if (!list.length || !requireAccount()) return;
  const { activeId, assistant } = useChat.getState();
  const limit = useRuntime.getState().fileLimits?.maxFile ?? 32 * 1024 * 1024;
  const created: WorkspaceFile[] = [];
  for (const file of Array.from(list)) {
    if (!file.size || file.size > limit) {
      toast.error(file.name + " 为空或大于 " + fileSize(limit));
      continue;
    }
    const form = new FormData();
    form.append("file", file, file.name);
    const id = toast.loading("正在上传 " + file.name, { duration: Infinity });
    try {
      const item = await api<WorkspaceFile>("files", "POST", form);

      created.push(item);
      toast.dismiss(id);
    } catch (error) {
      toast.error(errorText(error), { id, duration: 3500 });
    }
  }
  if (!created.length) return;
  useChat.setState((s) => ({ uploads: [...created, ...s.uploads] }));
  if (
    attach &&
    useChat.getState().activeId === activeId &&
    assistant === useChat.getState().assistant
  ) {
    created.forEach(addAttachment);
    ui.focus();
  } else toast.success("已上传 " + created.length + " 个文件到文件库");
}
