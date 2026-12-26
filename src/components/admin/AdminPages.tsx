import { useEffect, useState } from "react";
import { api, errorText, type Catalog } from "@/lib/api";
import { hydrateCatalog, useProviders } from "@/stores/providers";
import type { AdminPage } from "@/stores/studio";
import { ModelCatalog } from "./ModelCatalog";
import { Overview } from "./Overview";
import { Announcements } from "./Announcements";
import { Audit } from "./Audit";
import { Members } from "./Members";
import "@/styles/admin.css";
import { FacilitiesPage } from "./Facilities";
import Providers from "./Providers";

export default function AdminPages({ page }: { page: AdminPage }) {
  const ready = useProviders((s) => s.adminLoaded);
  const [error, fail] = useState("");
  const [retry, load] = useState(0);
  useEffect(() => {
    if (ready) return;
    const controller = new AbortController();
    api<Catalog>("admin/catalog", "GET", undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) hydrateCatalog(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(errorText(e));
      });
    return () => controller.abort();
  }, [retry, ready]);
  if (!ready)
    return error ? (
      <div className="empty">
        {error}
        <button
          className="btn"
          onClick={() => {
            fail("");
            load((v) => v + 1);
          }}
        >
          重新加载
        </button>
      </div>
    ) : (
      <div className="catalog-loading" role="status" aria-label="正在加载管理配置">
        <i />
        <i />
        <i />
        <i />
      </div>
    );
  switch (page) {
    case "facilities":
      return <FacilitiesPage />;
    case "catalog":
      return <ModelCatalog />;
    case "members":
      return <Members />;
    case "events":
      return <Audit />;
    case "overview":
      return <Overview />;
    case "announcement":
      return <Announcements />;
    case "providers":
      return <Providers />;
  }
}
