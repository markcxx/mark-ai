# 交互与实现参考

本项目使用本地 React 组件、Radix 的基础交互、Lucide 和本地品牌 SVG。以下链接记录设计与接口决策的依据，便于今后调整。

| 范围 | 实现 | 参考 |
| --- | --- | --- |
| 首页和输入框 | 主页齿轮和侧栏齿轮各司其职。桌面可以单击切换或悬停选策略，键盘和触屏直接打开菜单 | [LobeHub 联网入口](https://github.com/lobehub/lobehub/blob/canary/src/features/ChatInput/ActionBar/Search/index.tsx)、[联网选项](https://github.com/lobehub/lobehub/blob/canary/src/features/ChatInput/ActionBar/Search/Controls.tsx) |
| 思考和搜索 | 自绘关闭联网的地球，启用后显示地球。原子表示思考，快速回答用闪电。图标、文字和选中态同时传达当前模式 | [思考状态](https://github.com/lobehub/lobehub/blob/canary/src/features/Conversation/components/Thinking/StatusIndicator.tsx)、[模型详情](https://github.com/lobehub/lobehub/blob/canary/src/features/ModelSwitchPanel/hooks/useModelDetailPanel.ts) |
| 长对话 | 右侧按问题定位，高亮当前阅读的位置。文档、图表和引用在独立阅读区打开 | [LobeHub 对话索引](https://github.com/lobehub/lobehub/tree/canary/src/features/ChatMiniMap) |
| 个人设置 | 独立路由、分组导航、跨页搜索，表单标题、辅助文案和控件按列对齐 | [LobeHub 设置](https://github.com/lobehub/lobehub/tree/canary/src/features/Settings)、[Semi Design 表单](https://semi.design/zh-CN/input/form) |
| 服务商 | 个人侧只选可用模型。后台提供渠道列表、无外框的标题行、检测与发布入口、收起的高级连接设置 | [提供商配置](https://github.com/lobehub/lobehub/tree/canary/src/features/Settings/provider/features/ProviderConfig)、[模型列表](https://github.com/lobehub/lobehub/tree/canary/src/features/Settings/provider/features/ModelList) |

## 外部服务

- 模型推理参数在 `server/ai/reasoning-options.ts` 解析。配置渠道时核对 [OpenAI 推理接口](https://developers.openai.com/api/docs/guides/reasoning)、[Claude 自适应思考](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive) 和 [Gemini 思考](https://ai.google.dev/gemini-api/docs/generate-content/thinking)。兼容代理可单独设置参数或省略。
- 联网检索的参数可查阅 [Tavily Search](https://docs.tavily.com/documentation/api-reference/endpoint/search)。用户提供的网页与搜索图片使用独立的访问校验。
- 文件存储使用 [Cloudflare R2 的 S3 客户端接口](https://developers.cloudflare.com/r2/examples/aws/aws-sdk-js-v3/)。授权和个人文件记录由服务端处理。
- 公开评测来源为 [Artificial Analysis](https://artificialanalysis.ai/)，使用其[数据接口](https://artificialanalysis.ai/data-api/docs/reference)与[官方品牌素材](https://artificialanalysiscdn.com/brand-kit/aa_brand_kit.zip)标注。公开展示需遵守其[使用和署名要求](https://artificialanalysis.ai/api-reference)。页面将用户自己的统计单独显示，源码不包含公开评测的原始数据。
