import { useRuntime } from "@/stores/runtime";
import { useAgentWorkspace } from "@/hooks/useAgentWorkspace";
import { listenForNavigation, useStudio } from "@/stores/studio";
import { lazy, Suspense, useEffect } from "react";
import { LazyMotion, domAnimation, MotionConfig } from "motion/react";

import { useView } from "@/stores/ui";

import { Toaster } from "sonner";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Conversation } from "@/components/chat/Conversation";
import { Sidebar } from "@/components/shell/Sidebar";
import { useAppearance, useShortcuts } from "@/hooks/useWorkspace";
import { useNotifications } from "@/hooks/useNotifications";

const Access = lazy(() => import("@/components/auth/Access"));
const AgentWorkspace = lazy(() => import("@/components/agents/AgentWorkspace"));
const Studio = lazy(() => import("@/components/studio/Studio"));
const Rankings = lazy(() => import("@/components/library/Rankings"));
const Library = lazy(() =>
  import("@/components/library/Library").then((m) => ({ default: m.Library })),
);
const Dialogs = lazy(() =>
  import("@/components/dialogs/Dialogs").then((m) => ({ default: m.Dialogs })),
);
const Inspector = lazy(() =>
  import("@/components/panels/Inspector").then((m) => ({ default: m.Inspector })),
);

export default function App() {
  const auth = useRuntime((s) => s.auth);
  const theme = useAppearance();
  const route = useStudio((s) => s.route);
  useEffect(listenForNavigation, []);
  const section = useView((s) => s.section);
  const view = useView((s) => s.view);
  const hasPanel = useView((s) => !!s.panel);
  const hasModal = useView((s) => !!s.modal);

  useAgentWorkspace();

  useNotifications();
  useShortcuts();
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domAnimation}>
        <Tooltip.Provider delayDuration={460} skipDelayDuration={150}>
          {auth ? (
            <Suspense
              fallback={
                <div className="page-skeleton">
                  <i />
                  <i />
                  <i />
                </div>
              }
            >
              <Access />
            </Suspense>
          ) : route ? (
            <Suspense
              fallback={
                <div className="page-skeleton">
                  <i />
                  <i />
                  <i />
                </div>
              }
            >
              <Studio route={route} />
            </Suspense>
          ) : (
            <div className="workspace">
              <Sidebar />
              <main className="work-panel">
                {section !== "chat" ? (
                  <Suspense
                    fallback={
                      <div className="page-skeleton">
                        <i />
                        <i />
                        <i />
                      </div>
                    }
                  >
                    <AgentWorkspace />
                  </Suspense>
                ) : view === "chats" ? (
                  <Conversation />
                ) : (
                  <Suspense
                    fallback={
                      <div className="page-skeleton" role="status" aria-label="正在加载">
                        <i />
                        <i />
                        <i />
                      </div>
                    }
                  >
                    {view === "rankings" ? (
                      <Rankings dark={theme === "dark"} />
                    ) : (
                      <Library key={view} kind={view} />
                    )}
                  </Suspense>
                )}
              </main>
              {hasPanel && (
                <Suspense fallback={null}>
                  <Inspector />
                </Suspense>
              )}
            </div>
          )}
          {!auth && hasModal && (
            <Suspense fallback={null}>
              <Dialogs />
            </Suspense>
          )}
          <Toaster
            position="top-center"
            theme={theme}
            duration={2200}
            toastOptions={{ style: { fontFamily: "var(--font)" } }}
          />
        </Tooltip.Provider>
      </LazyMotion>
    </MotionConfig>
  );
}
