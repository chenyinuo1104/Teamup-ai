# TeamUp AI 数据库设计初稿

> 状态：评审初稿，尚未创建任何 Supabase 表或连接。  
> 依据：`reference/handoff/搭子平台交接包/FRONTEND.md`（与 `前端源码/docs/FRONTEND.md` 内容一致）、产品说明书 V1.0 摘要及原型源码。根目录旧 `前端源码/FRONTEND.md` 与 `API.md` 仅作历史参考。  
> 目标：先把真实业务数据、权限和并发规则设计清楚；不把原型的 Mock 字段直接当生产数据库结构。

## 1. 总体建议

- 使用 Supabase Auth 管理邮箱、密码和会话。应用业务表不保存密码、访问令牌或会话内容。
- 所有业务主键建议使用 `uuid`；用户主键直接引用 `auth.users.id`。
- 时间使用 `timestamptz`，服务端统一写入 UTC，界面按 Asia/Shanghai 显示。只有“招募截止日”是否需要精确到时分仍待确认。
- 字典值先按文本保存，并在接口层统一校验。因为 V1.0 允许技能、角色自定义，过早做死枚举表会妨碍后续确认。
- “队长”是某支队伍中的权限，不是全局账号角色。不能用一个全局 `role` 字段授权管理队伍。

## 2. 表与字段

以下为建议结构；“必填”指数据库层面。业务表均建议含 `created_at timestamptz not null default now()`、`updated_at timestamptz not null default now()`，由触发器维护 `updated_at`。

### 2.1 `profiles`：用户能力档案

与 Supabase Auth 一对一，对应个人资料、能力与参赛意向。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `user_id` | `uuid` | PK、FK、必填 | 引用 `auth.users(id)`，删除认证用户时同步删除档案。 |
| `name` | `text` | 必填，默认 `''` | 昵称；长度最终由 Q09 确认。 |
| `avatar_url` | `text` | 可空，默认 `null` | 当前不做上传或头像链接输入；保留给以后已有头像展示。 |
| `school` | `text` | 必填，默认 `''` | 学校自由文本，不能据此假装完成学校认证。 |
| `major` | `text` | 可空，默认 `''` | 专业。 |
| `grade` | `text` | 可空，默认 `null` | 年级字典待确认。 |
| `bio` | `text` | 可空，默认 `''` | 个人简介。 |
| `tools` | `text` | 可空，默认 `''` | 擅长工具的自由文本。 |
| `experience` | `text` | 可空，默认 `''` | 参赛经历的自由文本。 |
| `awards` | `text` | 可空，默认 `''` | 获奖经历的自由文本。 |
| `portfolio_url` | `text` | 可空，默认 `null` | 后续服务端限制为 `http/https`；是否允许空与长度见 Q09。 |
| `interests` | `text` | 可空，默认 `''` | 感兴趣比赛或意向说明。 |
| `competition_category` | `text` | 可空，默认 `null` | 个人意向比赛类别；单选/多选由 Q03 确认。 |
| `desired_role` | `text` | 可空，默认 `null` | 个人意向角色，不用于授权。 |
| `weekly_hours` | `numeric(5,2)` | 可空，默认 `null` | 每周可投入时间；范围、小数规则待确认。 |
| `goal` | `text` | 可空，默认 `null` | V1.0 参赛目标。 |
| `cross_school_accepted` | `boolean` | 可空，默认 `null` | `null` 表示未填写，不能当成允许或拒绝。 |
| `accepts_invitations` | `boolean` | 可空，默认 `null` | 是否接收邀请；默认值待确认。 |
| `is_public` | `boolean` | 建议必填，默认 `true` | 仅是建议。档案公开范围仍由 Q12 决定。 |

### 2.2 `profile_skills`：档案技能

一位用户有多项技能，采用独立表而非把数组塞进 `profiles`，方便岗位匹配和查询。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `id` | `uuid` | PK、必填、自动生成 | 技能记录 ID。 |
| `user_id` | `uuid` | FK、必填 | 引用 `profiles.user_id`。 |
| `name` | `text` | 必填 | 具体技能名，如 Python；允许自定义，需去空格、去重。 |
| `proficiency` | `text` | 必填 | 初始值为入门、基础、熟练、进阶、精通，正式编码见 Q04。 |
| `category` | `text` | 可空 | 技能类别；自定义技能可为空或“其他”，口径待确认。 |

约束：建议唯一键 `unique(user_id, name)`，防止同一用户重复保存同名技能。

### 2.3 `profile_collaboration_modes`：可接受协作方式

替代原型中的 `online` 布尔值，支持线上协作、线下协作、混合协作多选。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `user_id` | `uuid` | PK 组成、FK、必填 | 引用 `profiles.user_id`。 |
| `mode` | `text` | PK 组成、必填 | V1.0 协作方式字典值。 |

### 2.4 `competitions`：比赛资料

同一比赛可被多支队伍关联。是否复用同名比赛记录、资料来源和维护方式必须先确认（Q07）。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `id` | `uuid` | PK、必填、自动生成 | 比赛 ID。 |
| `name` | `text` | 必填 | 比赛名。是否全局唯一暂不设定，避免错误合并同名赛事。 |
| `category` | `text` | 必填 | V1.0 比赛类别。 |
| `intro` | `text` | 可空 | 比赛简介。 |
| `registration_deadline` | `timestamptz` | 可空 | 报名截止；日期精度由 Q11/Q07 确认。 |
| `submission_deadline` | `timestamptz` | 可空 | 作品提交截止。 |
| `eligibility` | `text` | 可空 | 资格原文，仅供展示与辅助判断。 |
| `member_limit_min` | `integer` | 可空 | 已知时必须大于等于 1。 |
| `member_limit_max` | `integer` | 可空 | 已知时必须大于等于 min。 |
| `website_url` | `text` | 可空 | 建议仅允许 `http/https`。 |

### 2.5 `teams`：队伍与招募规则

一支队伍只关联一场比赛，有一名队长。队长必须同时在 `team_members` 中。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `id` | `uuid` | PK、必填、自动生成 | 队伍 ID。 |
| `competition_id` | `uuid` | FK、必填 | 引用 `competitions.id`。 |
| `captain_id` | `uuid` | FK、必填 | 引用 `profiles.user_id`；由当前会话决定，客户端不能任意传入。 |
| `name` | `text` | 必填 | 队伍名称。 |
| `intro` | `text` | 必填 | 项目简介。 |
| `idea` | `text` | 必填 | 项目创意方向。 |
| `target_member_count` | `integer` | 必填 | 含队长的目标总人数；必须大于等于现有有效成员数。 |
| `goal` | `text` | 必填 | 参赛目标。 |
| `weekly_hours` | `numeric(5,2)` | 必填 | 队伍每周投入要求。 |
| `collaboration_mode` | `text` | 可空 | 标准协作方式；发布是否必须填由 Q03/Q20 确认。 |
| `collaboration_note` | `text` | 可空 | 如每周讨论安排，只做补充。 |
| `cross_school_allowed` | `boolean` | 可空 | 未知不能默认允许。 |
| `school_restrictions` | `text[]` | 必填，默认 `{}` | 有值时为允许学校名单；是否需要该能力由 Q20 确认。 |
| `recruitment_deadline` | `date` 或 `timestamptz` | 必填 | 当前原型是日期；最终精度与时区由 Q11 确认。 |
| `recruitment_status` | `text` | 必填，默认 `招募中` | 草稿、招募中、暂停招募、招募完成、已结束；状态转换见 Q05。 |

建议索引：`competition_id`、`captain_id`、`recruitment_status`、`recruitment_deadline`。

### 2.6 `positions`：队伍招募岗位

一个岗位对应一个精确 ID，申请和邀请必须引用 ID，绝不能用角色文本匹配同名岗位。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `id` | `uuid` | PK、必填、自动生成 | 岗位 ID。 |
| `team_id` | `uuid` | FK、必填 | 引用 `teams.id`。 |
| `role` | `text` | 必填 | V1.0 角色或已确认的自定义标签。 |
| `total_count` | `integer` | 必填 | 岗位计划招募人数，必须大于等于 0。 |
| `recruitment_enabled` | `boolean` | 必填，默认 `true` | 岗位是否手动开放招募。 |

`recruited_count`、`remaining_count`、`status`不落库，按第 4 节计算。这样可避免“总数、已招、剩余、状态”四份数据互相矛盾。

### 2.7 `position_skills`：岗位技能要求

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `position_id` | `uuid` | PK 组成、FK、必填 | 引用 `positions.id`。 |
| `skill_name` | `text` | PK 组成、必填 | 岗位要求的具体技能名称。 |

发布前每个开放岗位是否至少一项技能，需由 Q09/Q17 定稿。

### 2.8 `team_members`：有效在队成员

用户可以加入多支队伍。P0 只需要“在队”成员，不预先增加离队、踢人等未确认业务。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `team_id` | `uuid` | PK 组成、FK、必填 | 引用 `teams.id`。 |
| `user_id` | `uuid` | PK 组成、FK、必填 | 引用 `profiles.user_id`；同队最多一条成员关系。 |
| `role` | `text` | 必填 | 用户在此队实际担任的角色。 |
| `position_id` | `uuid` | FK、可空 | 引用 `positions.id`；通过申请/邀请加入时必须填，创建时已有成员可为空。必须属于同一 `team_id`，用事务/RPC 校验。 |
| `joined_at` | `timestamptz` | 可空 | 新加入成员必填，历史未知可为 `null`，不得伪造。 |
| `member_status` | `text` | 必填，默认 `在队` | P0 固定为在队，后续状态变更另行确认。 |

### 2.9 `requests`：申请与邀请记录

统一存储“加入申请”和“组队邀请”，保证两条流程使用同一状态机。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `id` | `uuid` | PK、必填、自动生成 | 请求唯一 ID。 |
| `type` | `text` | 必填 | `application` 或 `invitation`；与中文展示值统一映射。 |
| `team_id` | `uuid` | FK、必填 | 引用 `teams.id`。 |
| `position_id` | `uuid` | FK、必填 | 引用 `positions.id`，且必须属于该队。 |
| `person_id` | `uuid` | FK、必填 | 即将加入的人：申请时为当前用户，邀请时为被邀请者。 |
| `from_id` | `uuid` | FK、必填 | 发送人，由会话推导。 |
| `to_id` | `uuid` | FK、必填 | 接收人：申请时为队长，邀请时为候选人。 |
| `message` | `text` | 必填 | 留言；长度与是否允许空由 Q09 确认。 |
| `status` | `text` | 必填，默认 `待处理` | 待处理、已接受、已拒绝、已撤回、已失效。 |
| `created_at` | `timestamptz` | 必填，默认 `now()` | 发送时间。 |
| `processed_at` | `timestamptz` | 可空 | 进入终态时写入；待处理为 `null`。 |
| `event_version` | `integer` | 必填，默认 `1` | 状态或可见消息内容变化时递增，用于已读和确认并发控制。 |
| `idempotency_key` | `uuid` 或 `text` | 可空 | 同一用户重复提交时可复用，具体协议仍待确认。 |

建议索引：`to_id, created_at desc`、`from_id, created_at desc`、`team_id, position_id`。建议部分唯一索引：同一 `team_id + position_id + person_id` 在 `status='待处理'` 时只能有一条记录；是否跨申请/邀请合并为同一重规则由 Q10 确认。

### 2.10 `request_reads`：消息已读状态

已读是“某用户已读某一条请求的哪个版本”，不能放在 `requests` 上做一个全局布尔值。

| 字段 | 类型 | 键/必填/默认 | 说明与约束 |
|---|---|---|---|
| `request_id` | `uuid` | PK 组成、FK、必填 | 引用 `requests.id`。 |
| `user_id` | `uuid` | PK 组成、FK、必填 | 只允许请求参与者保存自己的阅读状态。 |
| `seen_version` | `integer` | 必填，默认 `0` | 用户已读到的最大版本，不能超过当前 `event_version`。 |
| `updated_at` | `timestamptz` | 必填，默认 `now()` | 最近标记阅读时间。 |

未读计算：`seen_version < requests.event_version`。四类计数按当前用户作为收件/发件人和请求类型计算，不能用“待处理数量”代替。

## 3. 关联关系

```text
auth.users 1 ── 1 profiles
profiles 1 ── N profile_skills / profile_collaboration_modes
competitions 1 ── N teams
profiles 1 ── N teams (captain_id)
teams 1 ── N positions ── N position_skills
teams N ── N profiles (team_members)
teams / positions / profiles ── N requests
requests N ── N profiles (request_reads)
```

## 4. 由后端计算，不单独存储的值

| 值 | 计算方法 |
|---|---|
| 队伍当前人数 | `team_members` 中状态为在队的成员数。 |
| 岗位已招人数 | 该岗位 ID 对应的在队成员数。 |
| 岗位剩余名额 | `positions.total_count - 已招人数`。 |
| 岗位状态 | 已关闭（`recruitment_enabled=false`）优先；否则剩余为 0 是已招满；其余为招募中。 |
| 是否可申请/邀请 | 队伍招募中、未过期、岗位开放且有余量、队伍未满、资格与学校规则满足、用户未在本队。 |
| 消息未读与四分类未读数 | 当前用户 `seen_version < event_version` 的请求计数。 |
| 队长身份 | `teams.captain_id = team_members.user_id`，不另外写 `is_captain`。 |

## 5. Supabase Auth 与档案关联

注册成功后，用受限的数据库触发器或受控服务端流程创建空白 `profiles` 行，`user_id = auth.users.id`。邮箱、密码、登录会话只在 Supabase Auth 中管理：公开档案、队伍卡片、人才详情和匹配结果不得返回邮箱、密码、JWT 或其他认证字段。

新用户不可复制原型的种子用户资料。首次是否强制完整建档、哪些字段为最低要求，要等 Q03 确认后在服务端校验。

## 6. 请求状态与原子更新规则

### 6.1 创建申请或邀请

1. 服务端从登录会话得到操作者，忽略客户端伪造的 `fromId`、`captainId`。
2. 校验队伍、岗位、状态、截止日期、资格、学校限制、邀请意愿、成员关系和重复待处理规则。
3. 写入一条 `requests(status='待处理', event_version=1)`；不增加成员、不扣岗位名额。
4. 给发送方写自己的初始已读版本，接收方保持未读。

### 6.2 接受

在一个数据库事务/RPC 中处理：锁定该请求、对应队伍和岗位；验证操作人是 `to_id`；校验请求仍待处理、`expectedEventVersion` 正确、名额和总人数仍可用；新增 `team_members`；将该请求改为已接受并写 `processed_at`、递增 `event_version`；更新双方阅读状态。任何一步失败则整笔事务回滚。

接受只影响这一个请求。其他申请与邀请保持原状态；之后各自处理时再做一次名额校验，必要时才变为已失效。

### 6.3 拒绝、撤回、失效

- 拒绝：仅 `to_id` 可执行；改为已拒绝、写 `processed_at`、递增版本；不变更成员和名额。
- 撤回：仅 `from_id` 可执行；改为已撤回、写 `processed_at`、递增版本；不变更成员和名额。
- 失效：由服务端在处理/读取时发现岗位已满、队伍关闭、截止或用户已入队时写入；客户端不能直接提交“已失效”。

终态后是否允许同人同岗位重新发送，由 Q10 决定。

## 7. RLS（行级安全）初步建议

RLS 是数据库最后一层权限控制；API 仍须进行业务验证和事务处理。

| 数据 | 建议策略 |
|---|---|
| `profiles` | 本人可读写自己的完整档案；他人只经“公开档案视图/安全函数”读取已允许公开字段，绝不直接看到 Auth 邮箱。公开范围由 Q12 定稿。 |
| `profile_skills` / `profile_collaboration_modes` | 本人可增改删自己的记录；公共匹配和展示只读取经受控查询允许的字段。 |
| `competitions` | 已发布队伍关联的比赛允许按最终公开规则读取；创建、修改范围取决于 Q07 的比赛资料维护方案。 |
| `teams` / `positions` | 可见性按 Q12；只有 `captain_id = auth.uid()` 的用户能更新自己的队伍与岗位。成员只读，不得因访问管理页获得写权限。 |
| `team_members` | 本队成员可读成员名单；新增成员只能由服务端“接受请求”事务完成，前端不能直接插入任意成员。 |
| `requests` | 仅 `from_id = auth.uid()` 或 `to_id = auth.uid()` 可读取；创建、接受、拒绝、撤回应调用受控函数/API，不能开放通用 update。 |
| `request_reads` | 仅 `user_id = auth.uid()` 可读写；还要验证该用户确实参与对应请求。 |

## 8. 匹配结果和 AI 结果要不要独立存表

当前建议：**P0 不创建 `matches`、`ai_analyses` 或 `diagnoses` 正式业务表。**

- 匹配结果依赖当时的档案、队伍、岗位状态和本次补充需求，会随成员、岗位、时间、偏好变化。P0 可按请求实时计算并返回，不需要持久化一份容易过期的分数。
- 创建队伍时的 AI 解析只用于给用户建议岗位，最终发布以用户编辑确认的 `positions` 为准。未确认的解析不应写成正式队伍数据。
- 团队诊断同样可根据当前成员和岗位实时生成；模型异常时不能阻断普通浏览和业务操作。

若将来要做“查看历史解析”“人工审核”“降低模型费用”或“审计模型版本”，再考虑增加只读的 `ai_runs`/`match_snapshots`，并包含输入快照、模型版本、结果、状态和过期策略。那是后续产品需求，不是现在为凑表而建。

## 9. 建表前的阻断点

核心表可以先画好，但以下会影响字段含义、约束或权限，必须先由产品与前端确认：认证语义、档案与字典、岗位容量和成员岗位关系、比赛资料来源、匹配算法、请求防重与重发、三种截止时间、公开范围、已有成员来源、已读版本协议、筛选规则、跨校与协作规则。完整清单见 `docs/DEVELOPMENT_REVIEW.md`。
