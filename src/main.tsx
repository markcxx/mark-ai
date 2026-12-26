import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/tokens.css";
import "@/styles/ui.css";
import "@/styles/shell.css";
import "@/styles/navigation.css";
import "@/styles/chat.css";
import "@/styles/composer.css";
import "@/styles/switcher.css";
import "@/styles/rich-text.css";
import "@/styles/artifacts.css";
import App from "./App";

import { bootstrap } from "@/stores/bootstrap";
import { errorText, api, ApiError } from "@/lib/api";
const root = createRoot(document.getElementById("root")!);
async function start() {
  root.render(
    <div className="page-skeleton" role="status" aria-label="正在打开工作台">
      <i />
      <i />
      <i />
    </div>,
  );
  try {
    const share = location.pathname.match(/^\/share\/([\w.-]{1,100})\/?$/);
    if (share) {
      const { default: Snapshot } = await import("@/components/dialogs/SharedSnapshot");
      root.render(<Snapshot id={share[1]} />);
      return;
    }
    const cleanup = await bootstrap();
    import.meta.hot?.dispose(cleanup);
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (e) {
    root.render(
      <div className="empty">
        <h2>无法打开工作台</h2>
        <p>{errorText(e)}</p>
        <div className="row">
          <button className="btn" onClick={() => location.reload()}>
            重新加载
          </button>
          {e instanceof ApiError && e.status === 403 && (
            <button
              className="btn"
              onClick={() => void api("auth/logout", "POST").then(() => location.replace("/login"))}
            >
              切换账号
            </button>
          )}
        </div>
      </div>,
    );
  }
}
void start();
