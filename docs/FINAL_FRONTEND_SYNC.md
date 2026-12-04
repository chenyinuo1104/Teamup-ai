# 最终 UI 与真实后端同步

## 代码基础

- 以 `frontend` 分支的 `c0f56b23ccf6dbfc368252afd7080c38da7f84bd` 为基础保留后端整合及部署修复。
- 合并经过网页批注验收的最终 UI，确认项见 `docs/UI_BASELINE.md`。
- 保留 Supabase Auth、RLS/RPC、会话、岗位容量校验及服务端 DeepSeek 路由。
- 生产环境保持真实数据库模式，不允许历史 localStorage 设置切回演示数据。
- 没有新增数据库表，也没有重新执行已有迁移。

## 部署

实际运行地址：https://teamup-ai-seven.vercel.app/

继续使用 Vercel 项目原有环境变量：

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `DEEPSEEK_API_KEY`（仅服务端）
- 可选的 `DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL`

无需把 `.env.local` 或任何密钥提交到 GitHub。

## 两种 AI 能力的区别

1. 发起组队时的招募需求分析：已有 `POST /api/ai/analyze`，使用真实 DeepSeek。保留原有实现。
2. AI 为我推荐队伍：仓库尚未提供真实匹配接口。保留已确认的入口、单列卡片、横向匹配信息条、维度及依据分组；开发演示模式继续可用。真实库模式显示暂不可用及浏览全部队伍入口，不展示模拟匹配分数。

## 本次验证

- TypeScript 检查通过。
- 56 项已有自动化测试通过，包含生产模式、隐私、邀请及容量规则。
- Next.js 生产构建通过。
- 已检查 Vercel 站点可匿名读取真实队伍和招募信息。
- 未获得真实联调账号，未创建用户、队伍、申请或邀请，也未代用户处理真实请求。登录后写入与真实 DeepSeek 调用的验收仍需联调账号。

设计体验页保留演示数据以复核全部 UI；真实运行与服务端 AI 以 Vercel 部署为准。
