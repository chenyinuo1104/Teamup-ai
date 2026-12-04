# teamup 后端接入说明

本文档描述当前仓库中**已实现**的后端能力：Supabase 数据库结构、Auth 会话、服务层三模式切换、
以及尚未完成的 AI 能力。所有内容以仓库中的真实代码与迁移文件为准。

- 服务层入口：`src/features/teamup/services/service.ts`
- Supabase 实现：`src/features/teamup/services/supabase-service.ts`
- 数据库结构与 RPC：`supabase/migrations/*.sql`
- 健康检查：`src/app/api/health/supabase/route.ts`

---

## 1. 技术架构

| 层 | 选型 | 说明 |
| --- | --- | --- |
| 框架 | Next.js 16（App Router） | 生产构建使用 `next build --webpack` |
| UI | React 19 + Tailwind CSS 4 | 单页入口 `src/app/page.tsx` → `src/features/teamup/TeamUp.tsx` |
| 路由 | Hash 路由 | `#/teams`、`#/my-teams`、`#/messages` 等，无服务端路由表 |
| 数据库 | Supabase Postgres | 六张业务表 + RLS，写入全部经由 RPC |
| Auth | Supabase Auth + `@supabase/ssr` | Cookie 会话，服务端与浏览器共用同一 session |
| 服务层 | mock / api / supabase 三模式 | `configureService({ mode })` 决定数据来源 |

数据流：页面 → `command()` / `loadScreen()`（`service.ts`）→ 按模式分发到
`mock/api.js`、远端 HTTP 接口、或 `supabase-service.ts`。

前端只使用 `NEXT_PUBLIC_*` 级（publishable / anon）密钥，**不包含也不允许引入
`service_role` 或数据库密码**。所有跨表、带状态机的写入都由 `SECURITY DEFINER` RPC 完成，
前端无法直接 `insert` / `update` 这些表。

---

## 2. Supabase 配置方法

1. 在 Supabase 控制台创建项目，记录 **Project URL** 与 **publishable（anon）key**。
2. 复制 `.env.example` 为 `.env.local`，填入：

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-or-anon-key>
```

3. `.env.local` 已被 `.gitignore` 忽略（`.env*` + `!.env.example`），不要提交。
4. 变量读取位置：`src/lib/supabase/config.ts`（缺失时抛出
   `无法连接真实数据库：未配置 Supabase 连接信息…`，页面直接提示错误，
   不会回退到演示数据）。
5. 客户端 / 服务端工厂：
   - 浏览器：`src/lib/supabase/client.ts` → `createBrowserClient`
   - Server Component / Route Handler：`src/lib/supabase/server.ts` → `createServerClient` + `cookies()`
6. 可选自检：开发环境访问 `GET /api/health/supabase`。返回
   `{ status: "ok", client: "initialized", project: "reachable" }` 表示配置可用；
   生产环境该路由固定返回 404。

---

## 3. SQL 迁移执行顺序

必须按文件名时间戳顺序执行，三份文件互不重复、后者依赖前者：

| 顺序 | 文件 | 作用 |
| --- | --- | --- |
| 1 | `20261130170000_initial_six_table_schema.sql` | 六张表、约束、索引、RLS、`updated_at` 触发器、`handle_new_user` 触发器、核心 RPC |
| 2 | `20261201210000_leave_team_rpc.sql` | 普通成员主动退队 RPC `leave_team` |
| 3 | `20261201223000_invitable_talents_rpc.sql` | 「找人才」只读 RPC `list_invitable_talents` |

在 Supabase SQL Editor 中逐份执行，或在本地用 Supabase CLI：

```bash
supabase db push
```

> 若客户端报 `Could not find the function public.xxx in the schema cache`，
> 说明对应的迁移尚未在该数据库执行，或 PostgREST 缓存未刷新。
> 执行完迁移后可运行 `notify pgrst, 'reload schema';`。

---

## 4. 六张数据表与 RLS

| 表 | 用途 | RLS 策略要点 |
| --- | --- | --- |
| `profiles` | 公开能力档案，与 `auth.users` 一对一 | 仅登录用户可读；只能 `update` 自己的行 |
| `profile_preferences` | 匹配偏好（含 `accepts_invitations`） | **仅本人可读写**，他人不可读；因此「谁愿意接收邀请」必须通过 RPC 间接查询 |
| `teams` | 队伍主体、招募状态、截止日期 | 公开可读；仅队长可 `update` 自己的队伍 |
| `positions` | 岗位、技能要求、`total_count` | 公开可读；写入只能经由 RPC |
| `team_members` | 正式成员 | 仅同队成员可读；无直接写入策略，入队/退队走 RPC |
| `requests` | 申请与邀请统一表，共用状态机 | 仅申请/邀请双方可读；无直接写入策略，全部走 RPC |

六张表均已 `enable row level security`。

`requests.status` 枚举：`待处理` / `已接受` / `已拒绝` / `已撤回` / `已失效`。
唯一索引 `requests_no_duplicate_idx` 只约束 `待处理` 与 `已拒绝`，
因此撤回后可以重新发起。

---

## 5. 已实现的 RPC

全部为 `security definer` + `set search_path = ''`，仅授予 `authenticated`。

| RPC | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `create_team_with_captain` | `team_name, team_intro, team_idea, target_count, team_goal, team_hours, collab_mode, cross_allowed, deadline, comp_name, comp_category, comp_intro?, reg_deadline?, sub_deadline?, elig?, min_limit?, max_limit?, web_url?, position_inputs jsonb` | `teams` | 建队并写入队长成员记录；岗位容量在事务内校验 |
| `update_position` | `op ('add'/'update'/'delete'), pos_team_id, pos_id?, pos_role?, pos_skills text[]?, pos_total_count?, pos_enabled?` | `positions` | 岗位增删改；校验 `sum(total_count) <= target_count - 1` |
| `create_request` | `req_type ('application'/'invitation'), req_team_id, req_position_id, req_target_id, req_message?` | `requests` | 申请/邀请统一入口；校验招募中、截止日、名额、岗位开放、跨校、重复提交、是否愿意接收邀请 |
| `respond_to_request` | `request_id, new_status ('已接受'/'已拒绝'/'已撤回')` | `requests` | 状态机流转；接受时写 `team_members` 并复核名额与岗位 |
| `mark_requests_read` | `category ('pending' 等)` | `void` | 按收件箱分类批量置为已读 |
| `get_team_summary` | `team_uuid` | `table(...)` | 只读汇总，返回队伍人数与岗位剩余名额等派生数据 |
| `leave_team` | `p_team_id uuid` | `void` | 普通成员退队；队长不可退；本人待处理请求置「已失效」 |
| `list_invitable_talents` | `p_team_id uuid` | `table(user_id, name, ...)` | 仅队长可调；只返回公开档案字段，DB 内过滤「愿意接收邀请」并排除本人与现有队员 |

辅助函数（内部使用，不建议前端直接调用）：`_normalize_school`、`_schools_equal`、
`_validate_cross_school`、`is_team_member`、`set_updated_at`、`handle_new_user`。

`handle_new_user` 为 `auth.users` 的 `after insert` 触发器，注册时自动补建
`profiles` 与 `profile_preferences` 行。

---

## 6. Auth 登录会话方式

- 使用 `@supabase/ssr` 的 Cookie 会话；浏览器端 `createBrowserClient`，
  服务端 `createServerClient` 读取同一份 Cookie，因此刷新页面不会丢失登录态。
- 注册：`supabase.auth.signUp({ email, password })`。若项目开启邮箱验证，
  `data.session` 为空，前端提示「注册成功，请先到邮箱验证后再登录」。
- 登录：`supabase.auth.signInWithPassword({ email, password })`。
- 登出：`supabase.auth.signOut()`。
- 身份判定：所有写操作前调用 `supabase.auth.getUser()`；未登录时抛
  `NOT_AUTHENTICATED`，前端提示先登录。数据库侧同样以 `auth.uid()` 为准，
  不接受前端传入的用户 ID。
- 真实库模式不支持「切换测试账号」（`switchUser` 会被拒绝），该能力仅 Mock 模式可用。

> `src/lib/supabase/server.ts` 中的 `setAll` 对写 Cookie 失败做了静默处理，
> 这是 Server Component 的正常限制。若后续需要在服务端刷新会话，
> 应补充 middleware（或 proxy）来统一续期。

---

## 7. Mock 与 Supabase 模式切换

服务层支持三种模式，定义于 `ServiceConfig`：

- `mock`：纯前端演示数据，写入 `localStorage`，无网络请求（默认）。
- `api`：请求后端 HTTP 接口，端点需在 `configureService` 的 `endpoints` 中显式给出；
  未配置时抛 501 并提示可切回 Mock。
- `supabase`：直连 Supabase（Auth + RLS + RPC）。

页面内切换方式：页头右侧按钮「演示模式 / 真实数据库」。切换结果写入
`localStorage` 的 `teamup-service-config`，刷新后保持；读取使用
`useSyncExternalStore`，首屏服务端快照与客户端一致，不会产生 hydration mismatch。

Mock 与真实库的行为差异（属预期）：

- Mock 模式可切换多个演示账号；真实库模式必须用真实邮箱登录。
- 真实库模式隐藏「AI 为我推荐」入口（无匹配算法，见第 9 节）。
- 真实库模式「目标人数」不可在线修改，仅 Mock 模式可编辑。

---

## 8. 本地启动方式

```bash
npm ci                # 严格按 package-lock.json 安装
cp .env.example .env.local   # 填入 Supabase URL 与 publishable key
npm run dev           # http://localhost:3000
```

质量检查：

```bash
npm run lint
npm run typecheck
npm test              # node --test，覆盖服务层与迁移静态断言
npm run build         # next build --webpack
```

其他脚本：`npm run test:ui`、`npm run test:visual`（Playwright 视觉检查，需本地服务已启动）。

---

## 9. AI 能力现状

### 9.1 招募需求解析（已接入 DeepSeek）

真实库模式（`mode: "supabase"`）的 `analyze` 会调用服务端路由
`POST /api/ai/analyze`，由服务端持有 `DEEPSEEK_API_KEY` 并请求
`POST {DEEPSEEK_BASE_URL}/chat/completions`。浏览器只发送比赛/项目文本、
目标人数、每周投入时间、现有成员角色和招募需求，**不发送 userId、邮箱或令牌**。

- 路由先用 `supabase.auth.getUser()` 校验登录，未登录返回 401。
- 未配置 `DEEPSEEK_API_KEY` 时返回 503 `AI_NOT_CONFIGURED`，**不会回退到模拟结果**。
- 请求参数：`stream: false`、`response_format: { type: "json_object" }`、
  `thinking: { type: "disabled" }`、`max_tokens: 900`、30 秒超时。
- 服务端将模型 JSON 做结构校验与容量裁剪：`sum(totalCount) <= target - 成员数`，
  每个岗位人数为正整数，`count` 与 `totalCount` 一致，并生成岗位 id。
- `existing` 始终取真实传入的成员角色，模型无法编造现有成员能力。
- 失败（鉴权、额度、限流、超时、网络、非法 JSON/结构）返回带 `error.code` 与
  中文 `error.message` 的响应，前端直接展示，不会伪造成功。

环境变量（均为服务端变量，不能加 `NEXT_PUBLIC_` 前缀）：

| 变量 | 必填 | 默认值 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 是 | 无，缺失时 AI 分析不可用 |
| `DEEPSEEK_BASE_URL` | 否 | `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | 否 | `deepseek-flash` |

Mock 模式仍使用 `mock/api.js` 的本地模板分析，结果标记 `demo: true`，
UI 显示「模拟结果」；只有真实 DeepSeek 调用成功的结果才是 `demo: false`。

### 9.2 仍未实现的能力

| 能力 | 现状 | 位置 |
| --- | --- | --- |
| AI 人才推荐 / 匹配打分 | **未实现**。真实库模式已隐藏「AI 为我推荐」入口；「找人才」仅按「愿意接收邀请」列出人才，不排序、不打分 | `TeamUp.tsx`、`list_invitable_talents` |
| 团队能力诊断 | 已下线（原 Mock 诊断面板被「找人才」取代） | — |

API 模式（`mode: "api"`）的 `analyze` 行为保持不变：配置了 `endpoints.analyze`
时走远端，否则按 `mockAI` 使用本地模拟；它不经过上述 DeepSeek 路由。
