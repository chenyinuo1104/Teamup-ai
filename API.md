# teamup｜前端联调约定（待后端确认）

当前远程后端只有 `/api/health`，没有最终 API 协议或六表实现。本文件是前端待确认清单，不代表接口已存在。默认运行 Mock，AI 明确显示“模拟结果”。原始历史说明保留于 frontend-prototype，仅同步品牌文字，功能与协议不变。

## 启动与验证

仓库根目录 `npm ci`、`npm run dev`，打开首页即可使用九页前端（保留 `#/…` 路由）。`npm run build`、`npm run typecheck`、`npm run lint`、`npm test`；浏览器安装 `npx playwright install chromium` 后运行 `npm run test:ui`（使用生产构建，默认端口 3001，可通过 CHROMIUM_PATH 指定现有 Chromium）。

视觉对照另运行 `npm ci --prefix frontend-prototype`、`npm run test:visual`，仅为启动只读的原型基准，不改动其源码。

## 已提供的服务边界

页面仅调用 `loadScreen` 与异步 `command`，不读取 Mock 数据库。类型位于 `src/features/teamup/types.ts`。`services/six-table-adapter.ts` 负责六表 DTO → 前端视图模型，DTO 中的 snake_case 是待确认别名，不是数据库迁移或已确认列名。

后端可在 `services/service.ts` 中组装各真实接口，也可将已确认的 URL/方法传入 `configureService`。开发时可使用 localStorage 的 `teamup-service-config` JSON 配置 `mode: "api"`、`endpoints`（操作名 → `{url, method}`）及 `responseFormat: "six-tables"`。不内置未经确认的业务 URL。缺少 screen/业务接口时显式报错；默认全 Mock 可独立开发，API 模式默认不降级；仅在显式配置 `mockAI: true` 且未配置真实 AI 需求解析接口时，才使用带 demo 标记的模拟结果；已配置真实接口的 HTTP/网络错误始终向页面反馈，不回退 Mock，不将真实会话的写操作混入 Mock 库。API 模式不可切换测试账号。

`screen` 是前端服务的聚合操作，不要求后端新增同名端点。可按页面聚合后端现有接口。使用 GET 映射时当前封装将查询作为 JSON `query` 参数，需按最终协议改映射；不应未经确认直接把它视为后端协议。

## 待确认项目

| 领域 | 需要后端确认 |
| --- | --- |
| Auth | Supabase Auth 登录/注册/退出/会话恢复方式、邮箱确认流程、Cookie 或 Bearer、401/403、CSRF 与刷新机制。当前 fetch 为同源 Cookie。 |
| profiles | 公开档案字段、技能 `{name,level,category?}`；公开返回不得含密码、私密偏好或私人邮箱。 |
| profile_preferences | 本人可读写偏好字段；保存适配为 `{profile,preferences}` 两部分，公开详情不展示他人私密偏好。 |
| teams | 比赛名称及类别内嵌；服务组装 `competition`，无独立 competitionId 要求；`memberCount`、`roleSummary`、有效招募状态以后端为准。 |
| positions | 岗位技能 `string[]`、`remaining_count` 的最终名称、目标人数约束、满员及截止后错误。 |
| team_members | 队长自动加入、`positionId`、`joinedAt`；其他成员只由申请/邀请确认加入；接受操作须事务化扣减岗位名额。 |
| requests | 申请/邀请枚举、发起/接收人、状态、事件版本、双方独立已读版本；撤回、拒绝、失效、重复处理、并发抢最后名额的返回格式。 |
| 权限 | 游客只能获得队伍信息、数量和角色摘要；登录者可查成员与公开档案；队长可管理；须由 API/RLS 强制执行，前端限制不能替代。 |
| AI | 需求解析 Analysis、团队诊断及双向匹配 Match 的请求/返回、超时、错误与模拟标志。 |
| 通用 | 端点、分页/排序、字段命名、错误格式、时间格式、请求幂等及并发版本冲突、屏幕聚合映射。 |

Mock 中的示例成员、账号及消息仅用于演示。真实接口联调、Supabase RLS、事务和并发安全仍需在后端可用后验证。
