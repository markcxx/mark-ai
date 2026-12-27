export type ToolId =
  | "calculator"
  | "chart"
  | "diagram"
  | "canvas"
  | "mindmap"
  | "web"
  | "draw"
  | "writing"
  | "translate";

export type Scenario =
  | "analytics"
  | "research"
  | "writing"
  | "code"
  | "diagram"
  | "html"
  | "calc"
  | "translation"
  | "mindmap"
  | "draw";
export type ThinkMode = "auto" | "quick" | "deep";

export interface ChatOptions {
  autoModel?: boolean;
  modelId: string;
  web: boolean;
  searchMode?: "auto" | "always";
  thinking: ThinkMode;
  tools: ToolId[];
  personal?: string[];
}

export interface Source {
  favicon?: string;
  publishedDate?: string;
  id: string;
  title: string;
  site: string;
  url: string;
  description: string;
  mark: string;
  color: string;
}

export interface Photo {
  previewUrl?: string;
  sourceUrl?: string;
  name: string;
  url?: string;
  alt: string;
  width: number;
  height: number;
}

export type FileKind =
  "docx" | "xlsx" | "image" | "pdf" | "markdown" | "code" | "html" | "text" | "other";

export interface WorkspaceFile {
  cloud?: boolean;
  id: string;
  name: string;
  kind: FileKind;
  size: string;
  bytes?: number;
  createdAt: number;
  origin: "output" | "upload";
  content?: string;
  rows?: string[][];
  cover?: string;
  sheetName?: string;
  url?: string;
}

export interface Step {
  kind: ToolId | "search" | "read" | "photos";
  title: string;
  running: string;
  detail: string;
  duration: number;
  executing?: boolean;
  failed?: boolean;
  error?: string;
  askTool?: ToolId;
  callId?: string;
  input?: string;
  output?: string;
  consent?: "pending" | "granted" | "declined";

  sourceIds?: string[];
}

export interface ChartSpec {
  title: string;
  labels: string[];
  series: { name: string; values: number[] }[];
  unit: string;
}

export type Block =
  | { kind: "markdown"; text: string }
  | { kind: "photos"; items: Photo[] }
  | { kind: "file"; file: WorkspaceFile }
  | { kind: "chart"; chart: ChartSpec }
  | { kind: "calculation"; expression: string; result: string };

export interface Reply {
  autoModel?: boolean;
  routing?: import("../../shared/intent").RoutingDecision;
  assistant?: string;
  id: string;
  modelId: string;
  time: number;
  steps: Step[];
  blocks: Block[];
  sources: Source[];
  /** Model-provided summaries are anchored to the number of preceding tool calls. */
  thoughts?: { afterStep: number; text: string }[];
  /** Older conversations stored a single summary. */
  summary?: string;
  duration: number;
  translation?: string;
  translator?: string;
  translationLang?: string;
  firstTokenMs?: number;
  usage?: { input: number; output: number };
  error?: string;
  pending?: boolean;
  followups?: string[];
  skills?: ToolId[];
  personal?: string[];
  thinking?: ThinkMode;
  searchMode?: ChatOptions["searchMode"];
  edited?: boolean;
  feedback?: "up" | "down";
  // A partial answer keeps its position and can be resumed after a reload.
  stopped?: Progress;
}

export type Excerpt = {
  text: string;
  time: number;
  turnId: string;
  replyId?: string;
  modelId?: string;
};
export interface Turn {
  fromVoice?: boolean;
  id: string;
  prompt: string;
  files: WorkspaceFile[];
  quotes?: Excerpt[];
  time: number;
  replies: Reply[];
  current: number;
}

export interface Thread {
  id: string;
  titleSource?: "pending" | "auto" | "manual" | "fallback";
  title: string;
  updatedAt: number;
  pinned?: boolean;
  assistant?: string;
  emoji?: string;
  options: ChatOptions;
  turns: Turn[];
}

export interface Progress {
  stage: "thinking" | "tools" | "approval" | "writing";
  doneSteps: number;
  units: number;
}

export interface Playback extends Progress {
  threadId: string;
  turnId: string;
  replyId: string;
}

export interface Draft {
  fromVoice?: boolean;
  text: string;
  quotes?: Excerpt[];
  files: WorkspaceFile[];
  example?: Scenario;
}

export interface Example {
  id: Scenario;
  name: string;
  prompt: string;
  web?: boolean;
  tools?: ToolId[];
  thinking?: ThinkMode;
}

export type Panel =
  | { type: "sources"; replyId: string; focusId?: string }
  | { type: "file"; file: WorkspaceFile }
  | { type: "outline" }
  | { type: "chart"; chart: ChartSpec }
  | { type: "tool"; step: Step; replyId: string }
  | { type: "visual"; language: string; text: string }
  | { type: "code"; text: string; language: string };

export type Modal =
  | { type: "search" | "examples" | "files" | "customize" }
  | { type: "share" | "export"; turnId?: string }
  | { type: "memory"; text: string; assistant?: string }
  | { type: "rename"; threadId: string }
  | { type: "confirm"; title: string; detail: string; action: string; onConfirm: () => void }
  | { type: "compare"; turnId: string }
  | { type: "details"; replyId: string };

export type NavId = "new" | "search" | "files" | "models" | "tools";
export type Preferences = {
  avatar: string;
  inlineAsk: boolean;
  autoPreview: boolean;
  toolDebug: boolean;
  guidePlacement: "left" | "right" | "off";
  historyMarks: "emoji" | "model" | "none";
  navOrder: NavId[];
  navHidden: NavId[];
  theme: "light" | "dark" | "system";
  uiLocale: "zh-CN" | "en" | "zh-TW" | "auto";
  customColor: string;
  motion: "agile" | "smooth";
  fontFamily: string;
  fontFallback: string[];
  monoFont: string;
  monoFallback: string[];
  antialias: boolean;
  recentCount: number;
  showSuggestions: boolean;
  suggestModels: boolean;
  assistantList: boolean;
  selectionBar: boolean;
  showLinkIcon: boolean;
  imagePreview: boolean;
  followupMode: "queue" | "interrupt";
  nextPrompts: boolean;
  completion: boolean;
  voiceEntry: boolean;
  pasteAsFile: boolean;
  pasteSize: number;
  transition: "none" | "fade" | "smooth";
  showToolDuration: boolean;
  showModelIcon: boolean;
  codeSize: number;
  codeCopy: "toolbar" | "always";
  accent:
    | "custom"
    | "red"
    | "gold"
    | "lemon"
    | "lime"
    | "pink"
    | "black"
    | "blue"
    | "teal"
    | "violet"
    | "orange"
    | "indigo"
    | "rose"
    | "green"
    | "sky";
  neutral: "stone" | "warm" | "cool" | "gray" | "sand" | "zinc" | "sage";
  codeTheme: string;
  codeLines: boolean;
  codeWrap: boolean;
  diagramTheme: string;
  chartPalette: string;
  trace: "auto" | "closed" | "open";
  timeStamps: boolean;
  actionVisibility: "always" | "hover";
  newThinking: ThinkMode;
  replyStyle: "normal" | "direct" | "detailed" | "friendly";
  nickname: string;
  role: string;
  instructions: string;
  interests: string[];
  replyLanguage: string;
  speechVoice: string;
  speechRate: number;
  speechVolume: number;
  auxiliary: Record<"title" | "translate" | "summary" | "vision", string>;
  noticeDone: boolean;
  quietStart: string;
  quietEnd: string;
  noticeSound: string;
  noticeInbox: boolean;
  noticeTools: boolean;
  noticeWeekly: boolean;
  speechPitch: number;
  speechSkipCode: boolean;
  noticeAlert: boolean;
  quiet: boolean;
  lightDocs: boolean;
  remember: boolean;
  memoryEffort: "low" | "medium" | "high";
  searchShortcut: "k" | "shift-k";
  defaultFileZoom: number;
  density: "compact" | "comfortable" | "spacious";
  fontSize: number;
  reducedMotion: boolean;
  showStats: boolean;
  showRecent: boolean;
  enterMode: "enter" | "modifier";
  wide: boolean;
  speed: "slow" | "normal" | "fast" | "instant";
  autoScroll: boolean;
  questionIndex: boolean;
  userName: string;
  userHandle: string;
  profile: string;
  defaultModel: string;
  startWithAuto: boolean;
  defaultTools: ToolId[];
  defaultSearch: boolean;
  defaultSearchMode: "auto" | "always";
  favorites: string[];
  sidebarWidth: number;
  panelWidth: number;
  collapsed: boolean;
  // Extended profile & appearance
  organization: string;
  timezone: string;
  website: string;
  messageStyle: "bubble" | "document" | "card";
  cornerRadius: "sharp" | "default" | "round";
  canvasTexture: "plain" | "dots" | "glow";
  contentWidth: "compact" | "standard" | "wide";
  // Extended chat & editor
  autoTitle: boolean;
  renderMath: boolean;
  inlineMath: boolean;
  thinkingDisplay: "expand" | "collapse" | "always";
  codeAutoFold: number;
  contextWarnThreshold: number;
  autoSaveDraft: boolean;
  quickActions: string[];
  // Extended shortcuts & storage
  enableShortcuts: boolean;
  newChatShortcut: string;
  toggleSidebarShortcut: string;
  focusInputShortcut: string;
  trashCleanupConfirmed?: boolean;
  trashRetention: "7" | "15" | "30" | "never";
  // Extended notifications & voice
  desktopNotify: boolean;
  noticeVolume: number;
  notifyMinDuration: "0" | "10" | "30" | "60";
  ttsEngine: "browser" | "cloud";
  cloudVoice: string;
  autoSpeak: boolean;
  sttLocale: string;
  vadAutoStop: boolean;
  // Extended personalize, memory & labels
  toneWarmth: number;
  toneConciseness: number;
  toneTechnical: number;
  answerStructure: "auto" | "conclusion" | "checklist" | "guided";
  emojiStyle: "none" | "moderate" | "rich";
  autoExtractMemory: boolean;
  sharedMemory: boolean;
  memoryPriority: "high" | "balanced" | "reference";
  autoTagThreads: boolean;
  showLabelsInSidebar: boolean;
  // Extended advanced & labs
  showLatencyDetails: boolean;
  multiModelCompare: boolean;
  liveCanvasSplit: boolean;
  commandPaletteV2: boolean;
};
