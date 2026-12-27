# MarkAI 对话工作台

MarkAI 使用 React 19、Vite 与 Fastify，页面和 API 使用同一域名。对话、设置、模型配置和账号都在 PostgreSQL，文件和头像存放在 R2。管理员在站内配置模型线路，用户按厂商选择型号。

## 在本机打开

使用 Node.js 22.23 或更高的受支持版本。需要已有的 MarkAI PostgreSQL 账号表和 R2 存储。按 [运行与迁移说明](docs/operations.md) 准备站点环境。开发服务也会访问配置的真实数据，建议使用开发数据库和独立的桶。

```sh
npm ci
npm run dev
```

开发入口是 [http://localhost:3000/](http://localhost:3000/)。运行测试无需账号、外部数据库或服务密钥。

| 入口 | 可以试的操作 |
| --- | --- |
| [首页](http://localhost:3000/) | 在输入框键入 `/` 选择技能，输入 `@` 选择文件或助理。右上齿轮可定制首页，侧栏齿轮打开完整设置 |
| [技能](http://localhost:3000/tools) | 启用计算、搜索、图表、网页预览等技能，导入个人 Markdown 指令 |
| [模型](http://localhost:3000/models) 和 [评测](http://localhost:3000/rankings) | 按厂商和能力查找模型，对比公开指标和自己的实际响应速度 |
| [文件库](http://localhost:3000/files) | 预览文件或加入当前对话。已有的文档和表格保留读取入口，工作台不生成 Office 文件 |
| [代码与图表](http://localhost:3000/settings/rendering) | 用代码、流程图和图表预览挑选主题，按明暗筛选并预览效果 |
| [服务模型](http://localhost:3000/settings/services) 和 [朗读](http://localhost:3000/settings/voice) | 调整翻译、标题等辅助模型，选择云端语音或浏览器内置语音 |
| [管理后台](http://localhost:3000/admin/providers) | 添加渠道、检测连接、发布模型并[核对首选与备用线路](docs/model-routing.md)。在[系统服务](http://localhost:3000/admin/facilities)设置翻译、朗读、搜索及外部评测 |

在桌面端，点击地球可快速开启或关闭联网搜索，悬停可以指定策略。支持工具的模型可以让模型自己决定何时搜索。点击原子图标可以选择思考模式，具体强度取决于模型和接口。触摸屏上轻点即可打开相应菜单。

在回答中选中文字可以引用或就地追问。悬停当前消息或用键盘聚焦，可复制、朗读、翻译、修改和切换版本。触摸屏会直接显示常用操作。对话支持中断、续写、重新生成、选择问答和撤销分享。切到另一对话会停止本轮请求，已收到的内容留在原对话里。

## 配置服务

在「管理后台 → 提供商管理」设置地址、密钥、协议和模型，在「模型管理」检查公开目录和备用路线。「系统服务」设置默认标题、翻译、朗读、搜索和评测服务。个人偏好可以覆盖站点默认选择。

- 在提供商的「密钥轮询」里追加密钥。Tavily、Firecrawl、语音合成和评测服务各有独立的密钥列表，支持一次粘贴多行或用逗号分隔。保存后只显示编号。更换服务地址时需移除旧密钥并重新填写。
- 每个应用进程按请求轮流使用同组密钥。限流时跳过该密钥 1 分钟，鉴权或配额被拒绝时跳过 5 分钟。轮询位置和冷却时间在进程重启后重置。服务配置仍加密保存在 PostgreSQL。
- Auto 根据当前输入、所需能力、对话长度和偏好在本地选择模型。手选型号、指定助理模型和绘图绑定优先。上游提供的 GPT Compact 压缩路由只在后台展示。
- 「自动搜索」按需提供搜索工具，无法调用工具的模型只在确有联网需求时预检索。「始终搜索」在回答前检索。本轮明确拒绝联网时跳过检索。

启用自动命名后，首轮回复完成时会提炼对话标题。标题服务暂时不可用时，侧栏保留首条问题或附件名。「重命名 → 生成标题」可以再次生成，点击保存才会应用。

## 开发与验证

```sh
npm run lint
npx tsc --noEmit --incremental false
npm test
npm run test:e2e
npm run build
npm run test:built
```

两组浏览器测试按顺序运行。测试在内存中使用 PGlite、隔离的对象存储和测试上游。在 macOS 上优先用已安装的 Chrome。其他环境可执行 `npx playwright install chromium`。改动主题来源后执行 `npm run themes` 重新生成预览色板。

| 目录 | 主要职责 |
| --- | --- |
| `src/components/chat/`、`shell/`、`panels/` | 输入框、消息、工作台和文件阅读 |
| `src/components/settings/`、`studio/`、`admin/` | 设置布局与字段、模型与站点管理 |
| `src/stores/`、`src/lib/` | 界面状态、消息流、保存冲突、主题与导出 |
| `server/ai/`、`server/search/` | 模型协议、工具调用、联网检索、图片和语音 |
| `server/identity/`、`server/storage/` | 原站账号、权限、存储与文件访问 |
| `shared/`、`scripts/`、`tests/` | 前后端协议、数据库迁移、回归测试 |

参见[交互与实现参考](docs/references.md)和[素材来源](public/media/CREDITS.md)。
