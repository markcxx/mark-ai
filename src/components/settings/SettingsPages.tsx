import { lazy } from "react";
import { type SettingsPage } from "@/stores/studio";
import { ConversationSettings } from "./ConversationSettings";
import { Profile } from "./Profile";
import { ModelSettings } from "./Models";
import { Shortcuts, Storage } from "./Preferences";
import { Usage } from "./Usage";
import { Personalize } from "./Personalize";
import { Services } from "./Services";
import { Notifications, Voice } from "./Sound";
import { Shares } from "./Shares";
import { Devices, Security } from "./Security";
import { ToolSettings } from "./ToolSettings";
import { WebSettings } from "./WebSettings";
import { ProviderDirectory } from "./ProviderDirectory";
import { Statistics } from "./Statistics";
import { Labels, Trash } from "./Organization";
import { MemorySettings } from "./Memory";
import { About, Advanced, Labs } from "./SystemPreferences";
import Display from "./Display";

const Rendering = lazy(() => import("./Rendering"));
export default function SettingsPages({ page }: { page: SettingsPage }) {
  switch (page) {
    case "rendering":
      return <Rendering />;
    case "personal":
      return <Profile />;
    case "conversation":
      return <ConversationSettings />;
    case "models":
      return <ModelSettings />;
    case "usage":
      return <Usage />;
    case "shortcuts":
      return <Shortcuts />;
    case "storage":
      return <Storage />;
    case "personalize":
      return <Personalize />;
    case "services":
      return <Services />;
    case "notifications":
      return <Notifications />;
    case "voice":
      return <Voice />;
    case "security":
      return <Security />;
    case "devices":
      return <Devices />;
    case "shares":
      return <Shares />;
    case "tools":
      return <ToolSettings />;
    case "web":
      return <WebSettings />;
    case "providers":
      return <ProviderDirectory />;
    case "stats":
      return <Statistics />;
    case "trash":
      return <Trash />;
    case "labels":
      return <Labels />;
    case "memory":
      return <MemorySettings />;
    case "about":
      return <About />;
    case "advanced":
      return <Advanced />;
    case "labs":
      return <Labs />;
    case "appearance":
      return <Display />;
  }
}
