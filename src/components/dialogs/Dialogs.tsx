import "@/styles/dialogs.css";
import "@/styles/library.css";
import { lazy, Suspense } from "react";
const Compare = lazy(() => import("./Compare"));
const CustomizeSidebar = lazy(() => import("@/components/shell/CustomizeSidebar"));

import { MemoryEditor } from "@/components/settings/Memory";
import { ui, useView } from "@/stores/ui";
import { FilePicker } from "@/components/library/Files";
import { Confirm, Details, Rename } from "./ThreadDialogs";
import { SearchPalette, Examples } from "./Explore";
import { ExportDialog } from "./ExportDialog";

export function Dialogs() {
  const modal = useView((s) => s.modal);
  if (!modal) return null;
  switch (modal.type) {
    case "customize":
      return (
        <Suspense fallback={null}>
          <CustomizeSidebar />
        </Suspense>
      );
    case "files":
      return <FilePicker />;
    case "search":
      return <SearchPalette />;
    case "examples":
      return <Examples />;
    case "memory":
      return (
        <MemoryEditor
          memory={{
            id: "",
            category: "表达偏好",
            active: true,
            text: modal.text,
            assistant: modal.assistant,
          }}
          close={() => ui.show(null)}
        />
      );
    case "compare":
      return (
        <Suspense fallback={null}>
          <Compare id={modal.turnId} />
        </Suspense>
      );
    case "confirm":
      return <Confirm modal={modal} />;
    case "details":
      return <Details id={modal.replyId} />;
    case "rename":
      return <Rename id={modal.threadId} />;
    case "share":
    case "export":
      return <ExportDialog share={modal.type === "share"} turnId={modal.turnId} />;
  }
}
