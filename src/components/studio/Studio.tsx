import { useLabels } from "@/hooks/useLabels";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  House,
  ArrowUpRight,
  ChevronRight,
  ChevronDown,
  Link2,
  PanelLeft,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  goTo,
  leaveStudio,
  openAdmin,
  openSettings,
  pageUrl,
  type StudioRoute,
} from "@/stores/studio";

import { copy } from "@/lib/actions";
import { useMobile } from "@/hooks/useViewport";
import { IconButton } from "@/components/ui/Controls";
import { Avatar } from "@/components/ui/Identity";
import { useSettings } from "@/stores/settings";
import { ThemeMenu } from "@/components/shell/Account";
import { searchDirectory } from "./search";
import { groupsFor, titleFor } from "./catalog";
import "@/styles/studio.css";
import "@/styles/settings.css";
import "@/styles/preference.css";
import { useRuntime } from "@/stores/runtime";

const Settings = lazy(() => import("../settings/SettingsPages"));
const Admin = lazy(() => import("../admin/AdminPages"));

type Props = { route: StudioRoute };
function Directory({ route, dismiss }: { route: StudioRoute; dismiss: () => void }) {
  const tr = useLabels();
  const admin = route.scope === "admin";
  const manage = useRuntime((s) => s.admin);

  const user = useSettings((s) => s.userName);
  const queryBox = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [closed, setClosed] = useState<string[]>([]);
  const groups = useMemo(
    () =>
      groupsFor(route.scope).map((group) => ({
        label: tr(group.label),
        items: group.items.map(({ entry: [name, icon, keywords], route }) => ({
          route,
          entry: [tr(name), icon, keywords + " " + name] as [string, typeof icon, string],
        })),
      })),
    [route.scope, tr],
  );
  const [cursor, setCursor] = useState(0);
  const searching = !!query.trim();
  const results = searchDirectory(groups, query);
  const current = useRef<HTMLAnchorElement>(null);
  const searchLabel = tr(admin ? "搜索管理功能" : "搜索设置");
  function pick(next: StudioRoute) {
    setQuery("");
    setCursor(0);
    queryBox.current?.blur();
    goTo(next);
    dismiss();
  }
  useEffect(() => {
    if (searching)
      document.getElementById("settings-hit-" + cursor)?.scrollIntoView({ block: "nearest" });
    else current.current?.scrollIntoView({ block: "nearest" });
  }, [route.page, query, cursor, searching]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !document.querySelector("[role=dialog][data-app-modal]") &&
        !(
          event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,[contenteditable]")
        )
      ) {
        event.preventDefault();
        queryBox.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="studio-directory">
      <div className="studio-heading row">
        <IconButton icon={House} label={tr("返回工作台")} size={13} onClick={leaveStudio} />
        <ChevronRight size={10} />
        <strong>{tr(admin ? "管理后台" : "设置")}</strong>
        <div className="flex-one" />
        <IconButton className="mobile-only" icon={X} label="关闭导航" onClick={dismiss} />
      </div>
      <label className="directory-search row">
        <Search size={16} />
        <input
          ref={queryBox}
          aria-label={searchLabel}
          placeholder={searchLabel + " ..."}
          value={query}
          aria-controls="settings-results"
          aria-activedescendant={results[cursor] ? "settings-hit-" + cursor : undefined}
          onChange={(e) => {
            setCursor(0);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && results[cursor]) pick(results[cursor].route);
            if (["ArrowDown", "ArrowUp"].includes(e.key) && results.length) {
              e.preventDefault();
              setCursor(
                (c) => (c + results.length + (e.key === "ArrowDown" ? 1 : -1)) % results.length,
              );
            }
            if (e.key === "Escape" && query) {
              e.preventDefault();
              e.stopPropagation();
              setQuery("");
            }
          }}
        />
        {query ? (
          <IconButton icon={X} label="清空搜索" size={14} onClick={() => setQuery("")} />
        ) : (
          <kbd>/</kbd>
        )}
      </label>
      <nav
        id="settings-results"
        className="directory-links"
        aria-label={admin ? "管理导航" : "设置导航"}
      >
        {searching ? (
          <div className="setting-hits">
            <div className="row caption" role="status">
              {results.length} 项结果
            </div>
            {results.map(({ name, section, route: next, icon: Icon }, i) => (
              <a
                id={"settings-hit-" + i}
                className="directory-item"
                href={pageUrl(next)}
                key={next.page + name}
                data-highlighted={cursor === i}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  pick(next);
                }}
              >
                <Icon size={16} />
                <span>
                  <strong>{name}</strong>
                  <small>{section}</small>
                </span>
                {cursor === i && <kbd>↵</kbd>}
              </a>
            ))}
          </div>
        ) : (
          groups.map(({ label, items }) => {
            const expanded = !!query || !closed.includes(label);
            return (
              <section key={label}>
                <button
                  className="directory-group"
                  aria-expanded={expanded}
                  onClick={() => {
                    setQuery("");
                    setClosed(expanded ? [...closed, label] : closed.filter((s) => s !== label));
                  }}
                >
                  {label}
                  <ChevronDown size={12} />
                </button>
                {expanded &&
                  items.map(({ entry: [name, Icon], route: next }) => {
                    const active = next.page === route.page;
                    return (
                      <a
                        key={next.page}
                        aria-label={name}
                        href={pageUrl(next)}
                        ref={active ? current : null}
                        aria-current={active ? "page" : undefined}
                        className="directory-item"
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                          e.preventDefault();
                          pick(next);
                        }}
                      >
                        {next.page === "personal" ? <Avatar size={26} /> : <Icon size={16} />}
                        <span className="truncate">{next.page === "personal" ? user : name}</span>
                      </a>
                    );
                  })}
              </section>
            );
          })
        )}
        {searching && !results.length && (
          <div className="empty">
            没有匹配项
            <button className="link" onClick={() => setQuery("")}>
              显示全部
            </button>
          </div>
        )}
      </nav>
      <div className="studio-foot row">
        <ThemeMenu />
        {admin ? (
          <button
            className="directory-item"
            onClick={() => {
              dismiss();
              openSettings("personal");
            }}
          >
            <SettingsIcon size={16} />
            <span>{tr("个人设置")}</span>
            <ArrowUpRight size={12} />
          </button>
        ) : (
          manage && (
            <button
              className="directory-item"
              onClick={() => {
                dismiss();
                openAdmin();
              }}
            >
              <ShieldCheck size={15} />
              <span>{tr("管理后台")}</span>
              <ArrowUpRight size={12} />
            </button>
          )
        )}
      </div>
    </div>
  );
}

export default function Studio({ route }: Props) {
  const [drawer, setDrawer] = useState(false);
  const mobile = useMobile();
  const tr = useLabels();
  const title = tr(titleFor(route));
  const admin = route.scope === "admin";
  const full = route.page === "providers" || route.page === "tools";
  const content = useRef<HTMLDivElement>(null);
  const navigation = <Directory key={route.scope} route={route} dismiss={() => setDrawer(false)} />;
  useEffect(() => {
    document.title = title + " · " + (admin ? "管理后台" : "设置") + " · MarkAI";
    content.current?.scrollTo(0, 0);
    const root = content.current;
    if (!root || !route.target || route.page === "providers") return;
    let timeout = 0;
    const observer = new MutationObserver(reveal);
    function reveal() {
      const item = Array.from(root?.querySelectorAll<HTMLElement>("[data-setting]") ?? []).find(
        (el) => el.dataset.setting === route.target,
      );
      if (!item) return;
      observer.disconnect();
      item.scrollIntoView({
        block: "center",
        behavior: document.documentElement.dataset.reduceMotion === "true" ? "instant" : "smooth",
      });
      item.classList.add("setting-found");
      timeout = window.setTimeout(() => item.classList.remove("setting-found"), 2400);
    }
    observer.observe(root, { childList: true, subtree: true });
    reveal();
    return () => {
      window.clearTimeout(timeout);
      observer.disconnect();
    };
  }, [title, admin, route]);
  return (
    <div className={"workspace studio " + route.scope}>
      {mobile ? (
        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <Dialog.Portal>
            <Dialog.Overlay className="backdrop" />
            <Dialog.Content className="drawer studio-drawer" aria-describedby={undefined}>
              <Dialog.Title className="sr-only">{admin ? "管理导航" : "设置导航"}</Dialog.Title>
              {navigation}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : (
        <aside>{navigation}</aside>
      )}
      <main className="work-panel">
        <header className={"topbar studio-title" + (full ? " mobile-only" : "")}>
          <IconButton
            className="mobile-only"
            label="展开导航"
            icon={PanelLeft}
            onClick={() => setDrawer(true)}
          />
          <h1 className="truncate">{title}</h1>
          <div className="top-actions">
            <IconButton
              className="desktop-only"
              label="复制当前页链接"
              icon={Link2}
              onClick={() => copy(location.href)}
            />
            <span className="vertical-line desktop-only" />
            <IconButton
              icon={X}
              label={admin ? "关闭管理后台" : "关闭设置"}
              size={19}
              onClick={leaveStudio}
            />
          </div>
        </header>
        <div
          ref={content}
          data-section={route.page}
          className={"studio-scroll" + (full ? " studio-split" : "")}
        >
          <div className="studio-inner" key={route.page + (route.target ?? "")}>
            <Suspense
              fallback={
                <div className="page-skeleton" aria-label="正在加载">
                  <i />
                  <i />
                  <i />
                </div>
              }
            >
              {route.scope === "admin" ? (
                <Admin page={route.page} />
              ) : (
                <Settings page={route.page} />
              )}
            </Suspense>
          </div>
        </div>
      </main>
    </div>
  );
}
