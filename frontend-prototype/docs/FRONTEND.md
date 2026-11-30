# AI 智能组队平台｜前端数据需求说明书

> 状态：前后端协作评审稿，不是已确认的后端协议。  
> 整理日期：2026-11-27（Asia/Shanghai）。  
> 适用范围：9 个 P0 页面及页面内模块；竖屏小程序交互，以网页原型展示。  
> 本次仅修订本文档，不修改页面、业务代码、Mock数据或已有接口。

## 1. 业务依据、证据与使用方法

### 1.1 业务依据及优先级

1. **用户本轮提供的《AI 智能组队平台｜产品说明书 V1.0》完整正文，是业务范围和完整初始字典的唯一产品基线。** 包含九页P0、核心数据需求、双向匹配、50%/20%/15%/15%的初始建议权重及最终验收要求。
2. 已明确确认的界面/交互调整继续保留：竖屏网页演示；首页双入口；普通与AI模式区分；补充需求实际生效；删除头像链接输入；卡片只显示已有角色；消息未读与逐条确认。原型的临时简化不能缩小V1.0业务范围。
3. README、旧交接文档及代码只证明当前实现，不是额外业务授权。仓库尚无独立PRD文件，但本轮已取得V1.0正文，**不再缺少字典来源**；后续文件归档仅为协作文档事项。

V1.0规定字典为“初始选项，正式开发前共同确认”，因此本稿恢复全部条目，但不将其编码、字段类型或接口格式视为最终协议。比赛新增可选信息属于V1.0已有数据范围，并非P1/P2。正式验收需真实数据保存、真实AI需求解析和数据库记录匹配；当前原型仍是Mock演示，不能把演示通过等同最终验收。产品给出的交付期限为12月4日，本稿不自行扩写具体交付时刻。

### 1.2 已读取的原型来源

| 来源 | 内容与本文件用途 |
|---|---|
| `../src/pages/index.js` | 全部 9 页、页内切换、表单字段、详情和管理视图 |
| `../src/components/index.js` | 卡片、档案、匹配分数/理由、岗位、发送及处理确认弹层、状态组件 |
| `../src/app.js` | 路由、用户操作、提交数据转换、账号切换、未读合计、成功和失败反馈 |
| `../src/services/api.js` | 本地服务契约、读写、鉴权模拟、分析、匹配、发布和请求状态转换 |
| `../src/services/matching.js` | 自然语言补充需求的关键词解析、约束筛选 |
| `../src/services/message-read.js` | 每账号、每请求版本的已读记录与四分类未读计数 |
| `../src/data/mock.js`、`../src/data/message-examples.js` | 字典、关联实体、消息演示数据及一次性补充逻辑 |
| `../src/types.d.ts` | 当前字段和枚举类型；不视为后端已签署的数据契约 |
| `../src/style.css`、`../index.html`、`../package.json` | 竖屏容器、单列布局、弹层、运行方式和前端工程边界 |
| `../tests/` 中现有测试 | 闭环、逐条处理、未读、匹配、布局的已有验证范围；不以已有测试通过替代需求完整性审查 |

### 1.3 文中标记

- **【确认】**：来自产品说明书V1.0或用户明确调整的业务要求；字段格式仍需双方定稿。
- **【现状】**：代码当前行为，包括 Mock 简化和缺口。
- **【建议】**：为联调提出的字段形态、必填规则、默认值、错误码、API 路径与返回包装，均需双方确认。
- **【待确认】**：已有业务尚未明确到可实现协议的细节，列入第 13 节。

下文 HTTP 路径、JSON 包装、具体字段名/类型、长度、分页及并发实现均为【建议】。V1.0已列明的数据内容不是待新增业务；本稿为其提出的协议表达仍待共同确认。表格中的“必填”区分提交要求和响应要求，不代表产品已确认所有表单项必须填写。

### 1.4 P0 边界

【确认】同一用户可创建队伍、申请其他队伍，不设固定队长/成员账号身份；队长权限由具体队伍的 `captainId` 决定。AI 分析和推荐不能代替用户确认。发送申请/邀请不占名额；接受后更新对应成员和剩余名额。

【确认】仅 9 页。AI 队伍推荐在广场；团队诊断和人才推荐在我的队伍；需求解析在创建流程；申请、邀请和操作确认使用弹层；记录统一在消息中心。

不包含独立人才广场、比赛广场、AI 推荐页、即时聊天、社区动态，也不加入支付、关注、评价、额外通知渠道、管理员后台等功能。邮箱登录仍是当前确认范围；最终小程序是否改用其他登录方式另行确认，本文件不新增微信登录协议。

## 2. 页面架构与权限

| 页码 | 页面 / 原型路由 | 内部 P0 模块 | 访问及写入权限 |
|---|---|---|---|
| P01 | 首页 `#/` | 双入口、招募预览、既有导航 | 【现状】访客可浏览；创建等写入操作需登录 |
| P02 | 登录注册 `#/auth` | 注册、登录、退出、首次档案引导；测试账号切换仅演示 | 注册/登录无需已有会话；退出作用于当前会话 |
| P03 | 个人能力档案 `#/profile` | 基础信息、能力、经历、意向、查看/编辑/保存 | 当前登录用户只能修改本人档案 |
| P04 | 队伍广场 `#/teams` | 全部队伍、搜索筛选、AI 为我推荐、补充需求、重新匹配 | 普通浏览【现状】访客可用；个人推荐需登录 |
| P05 | 队伍详情 `#/teams/:id` | 比赛与项目、成员、岗位、要求、申请弹层 | 详情【现状】访客可用；申请需登录且岗位可招募、本人未入队 |
| P06 | 发起组队 `#/create` | 五步表单、已有能力、AI 需求解析、编辑确认发布 | 登录用户；发布时服务端决定队长身份 |
| P07 | 我的队伍 `#/my-teams` | 创建/加入列表、队内管理、申请审核入口、能力诊断、人才推荐 | 本队成员可看；仅本队队长可修改、诊断、推荐、邀请和审核 |
| P08 | 人才详情 `#/talent/:id` | 完整公开能力档案、选择队伍/岗位邀请 | 公开档案访问范围【待确认】；当前匿名可看。邀请必须为所选队伍队长 |
| P09 | 消息中心 `#/messages` | 四分类、未读、关联详情、逐条接受/拒绝/撤回、确认弹层 | 仅当前用户参与的记录；接收方接受/拒绝，发送方撤回 |

【建议】访客可见范围最终由产品确认，后端对每个读取接口执行相同规则，不能仅依赖隐藏按钮。成员不能因进入别人的管理路由而获得权限。人才详情任何情况下均不得返回登录邮箱、密码或会话凭据。

竖屏展示基准为 390 × 844 CSS 像素，实际手机按可用屏幕适配；底部五栏：首页、队伍广场、我的队伍、消息中心、个人档案。尺寸、当前 Tab、表单步骤、弹层开关、筛选折叠属于前端展示状态，不作为数据库实体。

## 3. 全局公共数据对象：唯一字段定义

### 3.1 通用约定

- `Id`：建议为不透明 `string`，前端不解析 UUID/数字含义。前端临时 ID 不等于数据库 ID。
- `Date`：`YYYY-MM-DD`；`DateTime`：带时区的 ISO 8601 字符串，建议服务器统一 UTC，界面按 Asia/Shanghai 展示。
- 响应中的数组无数据时返回 `[]`，不要在 `null`、空字符串、对象间切换。布尔值用 JSON boolean，不用字符串。
- 下文 `profile.*` 是同一个完整能力档案的字段；基础、能力和意向仅分表解释，不创建重复定义或额外业务页面。
- 读取的已有值与新建默认值必须区分。某字段没有产品确认的默认值时返回 `null`/空值，不从其他用户复制。
- 示例字段长度均为建议；当前浏览器的 `required/min/max` 仅记录在字段表，不是已确认的后端校验规则。
- 不使用 `role` 判断全局账号身份；`profile.role` 是意向角色，`member.role` 是已担任角色，`position.role` 是招募岗位。

### 3.2 Account / Credentials / Session

| 字段 | 建议类型 | 必填/默认 | 来源 | 使用与约束 |
|---|---|---|---|---|
| `account.id` | Id | 响应必有；后端生成 | 数据库 | 关联所有本人业务 |
| `account.email` | string | 注册/登录提交必有；默认空 | 用户输入→数据库 | 仅本人账号接口返回；唯一性及大小写标准化待确认 |
| `credentials.password` | string | 注册/登录提交必有；默认空 | 用户输入 | 仅提交，不进入资料读取响应；原型为明文演示，不可沿用生产存储 |
| `session.userId` | Id | 登录成功必有 | 会话计算 | 当前用户身份，不能由请求体指定其他人 |
| `session.expiresAt` | DateTime | 建议成功必有；服务器产生 | 后端计算 | 失效后重新登录 |
| `onboardingRequired` | boolean | 注册成功建议必有；无业务默认 | 后端计算 | 首次进入档案编辑，不等于强制新增产品流程 |

【现状】`api.auth(email,password,register)` 校验本地邮箱和密码；注册的档案从种子用户复制后改名，不能视为真实新用户默认资料。密码表单最少 6 位，其他密码规则尚未确认。退出仅清空 `currentUserId`。测试账号切换及账号全表不允许作为生产接口。

### 3.3 CapabilityProfile：基础信息

| 统一字段 | 建议类型 | 提交/响应必填、默认值 | 来源 | 说明 |
|---|---|---|---|---|
| `profile.userId` | Id | 响应建议必有；写入由会话绑定 | 数据库 | 当前 Mock 由外层 `user.id` 表达，适配层映射，不重复建账号 |
| `profile.name` | string | 保存建议必填；新建 `""` | 用户输入→数据库 | 昵称；原型必填；长度建议 1–30，待确认 |
| `profile.avatar` | string / null | 可空；建议 null | 现存数据库 | 后续明确删除头像链接输入；不新增上传功能。缺省用昵称首字展示，保存其他字段不得覆盖现有头像 |
| `profile.school` | string | 保存建议必填；新建 `""` | 用户输入→数据库 | 原型必填；不擅自引入学校认证/学校库 |
| `profile.major` | string | 可空；`""` | 用户输入→数据库 | 原型无 required；是否匹配必需 Q03 |
| `profile.grade` | Grade / null | 保存建议必填；新建 null | 用户选择→数据库 | 原型选择已有值，没有独立未选择状态 |
| `profile.bio` | string | 可空；`""` | 用户输入→数据库 | 个人简介；长度建议 ≤500，待确认 |

### 3.4 CapabilityProfile：能力信息

| 统一字段 | 建议类型 | 必填/默认 | 来源 | 说明 |
|---|---|---|---|---|
| `profile.skills` | Skill[] | 响应必有；新建 `[]`；完成匹配所需最低项待确认 | 用户输入→数据库 | 与岗位使用同一技能字典；不提交 textarea 原始格式 |
| `Skill.name` | string | 数组项必填；无默认 | 用户输入/字典 | 当前为名称匹配；是否改 `skillId` 见 Q04，未确认前不能混用两种主键 |
| `Skill.level` | Proficiency | 数组项必填；建议不隐式默认 | 用户选择/输入 | 完整初始字典：入门、基础、熟练、进阶、精通；原型“了解”不是正式初始值 |
| `Skill.category` | SkillCategory / null | 【建议】可空，默认null | 统一技能分类/用户确认 | 使用第4节完整技能类别；自定义技能可归“其他”，不得由各页自行生成不同分类 |
| `profile.tools` | string | 可空；`""` | 用户输入→数据库 | 当前自由文本；不擅自升级为工具管理模块 |
| `profile.experience` | string | 可空；`""` | 用户输入→数据库 | 参赛经历，目前为文本，不预设比赛 ID/年份结构 |
| `profile.awards` | string | 可空；`""` | 用户输入→数据库 | 获奖经历，不附加审核流程 |
| `profile.portfolio` | string | 可空；`""` | 用户输入→数据库 | 单个作品集 URL；原型仅展示 http/https 链接；多链接需求未确认 |

【现状】技能每行 `技能:熟练度`，前端转换为 `skills[]`；工具、经历、奖项皆为单行文本输入。重复技能、空技能名和字典外技能尚无完整服务层校验。是否多段经历/多链接可结构化属于字段协议问题，不能据此添加 P1 页面。

### 3.5 CapabilityProfile：参赛意向（ParticipationIntent 字段组）

| 统一字段 | 建议类型 | 必填/默认 | 来源 | 说明 |
|---|---|---|---|---|
| `profile.interests` | string | 可空；`""` | 用户输入→数据库 | 感兴趣的比赛名称或意向说明；当前自由文本 |
| `profile.category` | CompetitionCategory / null | 推荐建议有值；新建 null | 用户选择→数据库 | 当前单选；原始“类别”是否多选见 Q03 |
| `profile.role` | Role / null | 推荐建议有值；新建 null | 用户选择→数据库 | 当前单个意向角色；不是权限身份 |
| `profile.hours` | number / null | 保存/匹配建议必填；新建 null | 用户输入→数据库 | 每周可投入小时；原型整数输入范围 1–100，真实范围/小数待确认 |
| `profile.goal` | Goal / null | 推荐建议有值；新建 null | 用户选择→数据库 | 参赛目标 |
| `profile.cross` | boolean / null | 新建建议 null；保存是否必选待确认 | 用户选择→数据库 | 是否接受跨校；不可将未填写等同拒绝 |
| `profile.collaborationModes` | CollaborationMode[] | 【建议】正式保存需明确选择；未填 `[]` | 用户选择→数据库 | 可接受的标准协作方式；与team.collaboration同字典，不能把未填当拒绝 |
| `profile.online`（旧原型兼容） | boolean / null | 仅旧Mock字段 | 原型 | 正式方案建议用collaborationModes替代，不双写两个可能矛盾的偏好；迁移不擅自猜测线下/混合偏好 |
| `profile.invitations` | boolean | 保存建议必有；默认待确认 | 用户选择→数据库 | 是否接收邀请；原型初始 true，不视为用户已同意 |

以上默认是建议空白初始化，原型种子档案的学校、专业、年级、小时、目标和偏好是演示内容，不能用于正式新用户。多选/单选、空值/布尔的最终方案需共同确认，本文 JSON 示例采用当前单选字段形态，不声称已确定多选协议。

### 3.6 Competition / Team / Member / Position

本节业务内容来自V1.0及本次明确要求；**字段名、类型、默认值和派生方案均为建议表达，待前后端确认**。

| 对象.字段 | 建议类型 | 必填/默认 | 来源 | 说明 |
|---|---|---|---|---|
| `competition.id` | Id | 响应必有；后端生成 | 数据库 | 一场比赛关联多队 |
| `competition.name` | string | 创建比赛信息必填；空初值 | 用户输入→数据库 | 比赛名称 |
| `competition.category` | CompetitionCategory | 必填；无默认 | 用户选择→数据库 | 第4节完整初始字典，不能限于Mock四项 |
| `competition.intro` | string / null | **可选**；null | 用户提供/数据库 | 比赛简介；不是队伍或项目简介 |
| `competition.registrationDeadline` | DateTime / null | **可选**；null | 用户提供/数据库 | 报名截止时间；仅有日期时截止时点需统一，不由前端猜 |
| `competition.submissionDeadline` | DateTime / null | **可选**；null | 用户提供/数据库 | 作品提交截止时间；不混用招募截止日期 |
| `competition.eligibility` | string / null | **可选**；null | 用户提供/数据库 | 参赛资格原文，供展示和AI理解；未结构化/资料不足时不得声称已通过资格校验 |
| `competition.memberLimits` | `{min:integer|null,max:integer|null}` / null | **可选**；null | 用户提供/数据库 | 人数限制；min/max各自可空，已知值≥1且min≤max；null不是0 |
| `competition.website` | string / null | **可选**；null | 用户提供/数据库 | 官网URL，建议仅http/https；不新增独立比赛页面 |
| `team.id` | Id | 响应必有 | 数据库 | 队伍引用 |
| `team.competitionId` | Id | 已发布必有 | 数据库 | 关联Competition；不在Team另存不同的比赛类别 |
| `team.captainId` | Id | 响应必有；取会话 | 后端 | 队长也是本队成员，不能信任任意客户端指定值 |
| `team.name` | string | 创建/保存必填；初值空 | 用户输入→数据库 | 长度建议≤60，待确认 |
| `team.intro` | string | 创建/保存建议必填；初值空 | 用户输入→数据库 | 项目简介 |
| `team.idea` | string | 创建建议必填；初值空 | 用户输入→数据库 | 项目创意方向 |
| `team.target` | integer | 创建/保存必填；无正式默认 | 用户输入→数据库 | 含队长的总人数；已知比赛memberLimits应约束target |
| `team.goal` | Goal | 创建/保存必填；无默认 | 用户选择→数据库 | 体验学习、积累作品、完成项目、冲击奖项 |
| `team.hours` | number | 创建/保存必填 | 用户输入→数据库 | 每周要求小时；范围和小数规则待确认 |
| `team.collaboration` | CollaborationMode | 创建/保存建议必填；未填null | 用户选择→数据库 | 线上协作、线下协作、混合协作；不再用自由文本做规则匹配 |
| `team.collaborationNote` | string / null | 【建议】可选；null | 用户输入→数据库 | 如“每周一次讨论”，仅补充说明，不代替标准协作值 |
| `team.crossSchoolAllowed` | boolean / null | 【建议】发布前明确；旧数据null | 用户确认→数据库 | 是否允许跨校成员；null表示未知，不能默认为允许 |
| `team.schoolRestrictions` | string[] | 【建议】可选；`[]` | 用户确认→数据库 | 有值为允许学校名单，空表示不额外限校；仍受crossSchoolAllowed与比赛资格约束 |
| `team.deadline` | Date | 创建/保存必填；无默认 | 用户输入→数据库 | 队伍招募截止，独立于比赛报名/作品提交截止 |
| `team.status` | RecruitmentStatus | 发布后招募中 | 队长确认/后端 | 完整字典含草稿、招募中、暂停招募、招募完成、已结束；字典存在不等于新增草稿箱 |
| `team.members` | Member[] | 响应必有；至少队长 | 数据库/后端事务 | 可独立建表，不要求照搬嵌套结构 |
| `team.positions` | Position[] | 响应必有；草稿`[]` | 用户确认→数据库 | 只发布最终确认岗位 |
| `team.currentCount` | integer | 【建议】只读 | 后端计算 | 有效在队Member数；若返回，不能再由前端独立维护另一人数 |
| `member.userId` | Id | 必填 | 数据库 | 指向公开档案 |
| `member.role` | Role | 必填 | 用户确认/接受时后端 | 已担任角色，不等于意向角色 |
| `member.positionId` | Id / null | 招募入队建议必有；既有成员可null | 后端 | 计算岗位已招募人数的准确关联，不能按同名role猜 |
| `member.joinedAt` | DateTime / null | 新加入必有；旧未知可null | 后端 | 接受成功时写事务时间，队长发布入队时写实际时间；不拿注册时间或读取时间冒充 |
| `member.isCaptain` | boolean | 【建议】只读 | 后端计算 | 等于userId===team.captainId，不另存一份队长身份 |
| `member.status` | string | 【建议】本P0有效成员为“在队” | 后端 | V1.0要求成员状态但未给枚举；其他历史状态开发前确认，不新增退出/移除功能 |
| `position.id` | Id | 已发布必有 | 数据库 | 所有申请/邀请使用此ID |
| `position.teamId` | Id | 独立岗位响应建议必有；嵌套可由父级确定 | 后端 | 必须与请求teamId相同 |
| `position.role` | Role / 自定义标签 | 必填；无默认 | AI建议→用户确认 | 初始完整角色及自定义规则见第4节 |
| `position.skills` | string[] | 响应必有；建议发布至少一项 | AI建议→用户确认 | 指向统一技能名称与分类资料 |
| `position.totalCount` | integer | 写入必填；默认待确认 | 用户确认→数据库 | **岗位计划总招募人数**，唯一可编辑人数基础值；不含未关联该岗位的既有成员 |
| `position.recruitedCount` | integer | 只读；创建0 | 后端计算 | 有效Member中positionId等于该岗位的人数，不允许前端回写 |
| `position.remainingCount` | integer | 只读；创建等于totalCount | 后端计算 | totalCount−recruitedCount，不独立存储第二份剩余数 |
| `position.recruitmentEnabled` | boolean | 【建议】写入字段；初始true | 队长确认→数据库 | 手动开启/关闭该岗位的唯一控制值 |
| `position.status` | PositionStatus | 只读；按3.6.1计算 | 后端计算 | 招募中、已招满、已关闭；不再与人数各自独立写入 |

#### 3.6.1 岗位人数与状态的唯一口径（建议方案，开发前确认）

- 数据基础只保存**totalCount、recruitmentEnabled和真实成员关系**；recruitedCount、remainingCount、status为同一次查询的后端派生结果，不同时独立修改四个数/状态。
- `recruitedCount = count(在队Member且Member.positionId==Position.id)`；`remainingCount = totalCount - recruitedCount`，必须≥0。降低totalCount不得低于recruitedCount。
- `status = 已关闭`（recruitmentEnabled=false）；否则remainingCount=0为已招满，否则为招募中。已关闭优先于已招满，关闭不删除成员，也不把remainingCount硬写为0。
- `canRecruit = team.status==招募中 && 未过招募截止 && position.status==招募中 && remainingCount>0 && 符合资格/学校条件`。岗位状态和队伍状态是不同维度。
- `team.currentCount=有效在队成员数`，不得超过target；所有**开启岗位**的remainingCount合计不得超过`target-currentCount`。关闭岗位未用额度不作为当前可招募额度；重新开启须校验容量，不自动转给另一岗位。
- 接受仅新增一条关联Member，再重新计算recruitedCount/remainingCount/status；totalCount保持不变。拒绝、撤回、已读和取消都不改变任何岗位人数。
- 队伍是否自动变为“招募完成”尚需确认；人数达到target时必须不可再加入，但不得因此批量处理其他请求。
- **兼容边界：** 原型`position.count`只表示剩余名额。正式建议JSON不再发送count。旧数据若缺少Member.positionId，不能仅按role推断已招募人数或用count直接冒充totalCount，迁移须核对成员关联。本文不执行数据迁移。

#### 3.6.2 跨校与协作方式的双向校验（建议规则，开发前确认）

- 队伍对人：crossSchoolAllowed=false时，仅同校候选可加入；“本校”建议以队长school为基准，基准定义待确认。若有schoolRestrictions，候选school还必须在名单内；同时校验比赛已知资格。
- 个人对队伍：profile.cross=false时，不推荐已知含异校有效成员、会形成跨校组队的队伍。profile.cross=true表示接受，不表示必须跨校。
- 协作匹配采用`profile.collaborationModes`与`team.collaboration`的明确交集，混合协作是独立选项，不能用“含线上两个字”替代规则。
- parsedNeed中的明确同校/跨校及协作条件可覆盖本次偏好，不修改已保存Profile；约束冲突时说明冲突，不给满分。
- 学校、偏好或资格未知时展示“待确认”风险；明确必要条件不满足则排除。是否允许“资料未知但带风险”进入推荐必须在开发前定稿，不能将未知视为已符合。
- 比赛资格原文与学校名自由文本尚不能天然完成机器验证；后端/AI只使用可核实信息，不自创资格。无需因此增加学校认证或线下地点管理页面。

### 3.7 CreateTeamDraft / RecruitmentAnalysis / TeamDiagnosis

| 统一字段 | 建议类型 | 必填/默认 | 来源 | 说明 |
|---|---|---|---|---|
| `draft.competitionName` | string | 第一步/发布必填；`""` | 用户输入 | 当前创建态字段，发布后归入 Competition.name |
| `draft.category` | CompetitionCategory | 第一步/发布必填 | 用户选择 | 归入 Competition.category，不再当 Team 独立类别 |
| `draft.competitionDetails` | 第3.6节Competition六个可选信息字段的对象 | 【建议】可选；省略或null | 已有比赛数据/用户补充 | intro、registrationDeadline、submissionDeadline、eligibility、memberLimits、website复用唯一字段定义；不新增比赛管理页 |
| `draft.name/intro/idea/target/goal/hours/collaboration/collaborationNote/crossSchoolAllowed/schoolRestrictions/deadline` | 同 Team 定义 | 按上表 | 用户输入 | 复用定义，不另定义 teamName、weeklyHours 等同义字段 |
| `draft.members` | Member[] | 分析/发布必有 | 用户确认的既有成员 | 队长必须存在；不能凭选择任意账号绕过成员确认 |
| `draft.need` | string | 分析必填；`""` | 用户输入 | 自然语言招募需求 |
| `draft.positions` | PositionInput[] | 发布必有；分析前 `[]` | AI→用户编辑确认 | `PositionInput` 只含 role/skills/totalCount/recruitmentEnabled，临时 ID 可在适配层剥离 |
| `analysis.demo` | boolean | 响应必有；当前 true | 后端/服务适配器 | true 必须显示模拟结果；不能由用户提交决定是否真实 |
| `analysis.existing` | string[] | 响应必有；`[]` | 后端汇总/AI | 已有能力摘要 |
| `analysis.gaps` | string[] | 响应必有；`[]` | AI | 能力缺口；当前原型填角色名称，与能力维度不完全等同 |
| `analysis.positions` | PositionSuggestion[] | 响应必有；`[]` | AI | role、skills、recommendedCount；recommendedCount是AI建议人数，用户确认后映射为PositionInput.totalCount，AI不直接写剩余名额 |
| `analysis.need` | string | 响应必有；原文回显 | 用户输入 | 原始需求，不由AI改写替代 |
| `analysis.confirmed` | boolean | 【建议】解析时false | 用户确认 | 表示解析结果是否经用户确认；不新增独立确认页面或接口 |
| `draft.analysisConfirmed` | boolean | 【建议】发布提交true，编辑前false | 用户明确确认 | 最终确认并发布动作产生；不凭AI响应自动变true |
| `suggestion.recommendedCount` | integer | 【建议】每项必有、≥0 | AI | 仅AI建议人数；用户最终确认后成为totalCount，不直接写recruitedCount或remainingCount |
| `analysis.reason` | string | 建议响应必有；无结果可 `""` | AI | 解析依据；当前只是回显原始 need |
| `diagnosis.existing` | string[] | 响应必有 | 后端汇总/AI | 已有团队能力，复用 existing 语义 |
| `diagnosis.gaps` | string[] | 响应必有 | AI | 能力缺口；不能仅将剩余岗位标签作为诊断结论 |
| `diagnosis.reason` | string | 建议响应必有 | AI | 诊断解释，数据不足时说明不足，不编造能力 |
| `diagnosis.demo` | boolean | 响应必有；当前 true | 服务 | 与 Analysis 一致的模拟标识 |

`TeamDiagnosis` 是 P07 内部模块返回对象，不是新增页面。【现状】原型无独立诊断服务结果，直接拼接成员技能和待招岗位，属待补齐项。解析可直接返回完整结果，发布以用户最终编辑值为准；不强制新增分析任务ID、独立存储表或额外技术流程。

### 3.8 MatchResult / ParsedNeed

【确认·V1.0】后端按明确规则计算综合匹配度；AI负责需求理解、语义分析及推荐理由。输出推荐对象ID、真实岗位ID、综合分、四维分、理由、能力互补与潜在不匹配因素。**下表字段表达和计算细节为建议；不能让AI随意编造综合分或对象。**

| 统一字段 | 建议类型 | 必填/默认 | 来源 | 说明 |
|---|---|---|---|---|
| `items[].teamId` / `items[].userId` | Id | 按推荐方向必有 | 数据库记录 | 队伍推荐用teamId；人才推荐用userId，所在teamId来自接口路径；不得推荐虚构对象 |
| `match.demo` | boolean | 响应必有 | 服务 | 原型true；真实服务不可由前端伪装 |
| `match.positionId` | Id | 有推荐必有 | 后端筛选 | 必须属于对应Team且可招募；不再根据role字符串二次猜岗位 |
| `match.role` | Role / 自定义标签 | 有推荐必有 | Position.role | 用于展示，与positionId指向岗位一致 |
| `match.score` | number / null | 可计算时0–100；不足时null | **后端明确规则计算** | 非录取概率；无依据不补满分 |
| `match.dimensions` | MatchDimensions | 响应必有；不足维度可null | 后端计算，AI可提供可核实语义依据 | 技能匹配度、时间适配度、兴趣匹配度、目标一致性 |
| `match.reason` | string | 有推荐建议必有 | AI基于事实生成 | 说明为何该人/队与该岗位匹配，不仅复述岗位要求 |
| `match.complementaryAbilities` | string[] | 有推荐必有；无可证明项为`[]` | 后端事实+AI解释 | 能补充哪些团队能力；不得把候选人未声明技能当已具备 |
| `match.risk` | string | 可空；空字符串 | 规则校验/AI | 具体不匹配或未知条件；可分行展示多个因素 |
| `matchedSkills` | string[] | 建议推荐条目必有；`[]` | 后端计算 | 交集是事实投影，不等于能力互补解释 |
| `parsedNeed.text` | string | 必有；空需求为空字符串 | 用户输入回显 | 对应本次请求 |
| `parsedNeed.recognized` | boolean | 必有 | AI理解/原型规则 | 表示识别到条件，不保证整句全部正确 |
| `parsedNeed.labels` | string[] | 必有；`[]` | 后端/AI | 展示本次已识别条件 |
| `parsedNeed.categories/roles/skills/goals/named` | `{positive:string[],negative:string[]}` | 各项默认空数组 | 后端/AI | named为比赛ID；其余使用正式初始字典/允许的自定义技能角色，不用Mock枚举限制 |
| `parsedNeed.hours` | number / null | 可空；null | 后端/AI | 本次可投入小时 |
| `parsedNeed.cross` | boolean / null | 【建议】可空；null | 后端/AI | 明确接受跨校/仅同校条件；null未指定 |
| `parsedNeed.collaborationModes` | CollaborationMode[] | 【建议】未指定`[]` | 后端/AI | 与个人、队伍共用协作字典；替代旧parsedNeed.online |

**匹配输入核对：**

| 输入 | 个人找队伍 | 队伍找人才 |
|---|---|---|
| 个人能力 | 本人技能及熟练度、工具、经历、作品集 | 候选同一Profile公开投影 |
| 个人意向 | 比赛类别/具体比赛、角色、小时、目标、跨校、协作 | 候选同一意向字段及邀请意愿 |
| 队伍/岗位 | 项目、比赛资格/人数限制、现有角色和能力、具体岗位技能、名额/状态、时间、目标、跨校与协作 | 相同Team/Member/Position数据，分析团队缺口和互补 |
| 本次补充 | need→parsedNeed，明确约束优先于旧偏好 | 队长选定岗位及队伍需求；不新增额外独立推荐页 |
| 先过滤 | 不符合必要资格、招募关闭、名额满、已在本队等无效对象；未知条件的处理先确认 | 同上，且候选愿意接收邀请 |
| 再计算/解释 | 后端评分排序，AI解释为何适合该岗位及风险 | 同一基础评分逻辑，AI解释能补充的团队能力 |

V1.0的**建议权重**为技能50%、时间20%、兴趣15%、目标15%；双方确认后才实施。本稿JSON示例采用此建议权重和四舍五入到整数展示：`score=round(技能×0.50+时间×0.20+兴趣×0.15+目标×0.15)`。维度归一化、缺失值和正式舍入规则仍待确认。原型四维平均、类别95/55、目标100/60只描述现状，不能继续作为正式算法。

无有效岗位时返回空items，不用`positionId:null`拼造一个推荐。模型异常不能阻断普通浏览/搜索/申请。补充需求不直接写Profile，不自动改岗位、发邀请或增加成员。

### 3.9 TeamRequest / ReadState / UnreadCounts

| 统一字段 | 建议类型 | 必填/默认 | 来源 | 说明 |
|---|---|---|---|---|
| `request.id` | Id | 响应必有；后端生成 | 数据库 | 所有确认、撤回必须精确传此 ID |
| `request.type` | RequestType | 发送必填 | 用户操作 | application / invitation |
| `request.teamId` | Id | 发送必填 | 页面上下文/用户选择 | 必须是岗位所属队伍 |
| `request.positionId` | Id | 发送必填 | 用户选择 | 实际岗位 ID，不以 role 文本代替 |
| `request.personId` | Id | 响应必有；后端计算 | 后端 | 被申请入队/邀请入队的人；application=本人，invitation=targetId |
| `request.fromId` | Id | 响应必有；由会话产生 | 后端 | 发送人；客户端不能冒名指定 |
| `request.toId` | Id | 响应必有；由关系产生 | 后端 | application=队长；invitation=候选人 |
| `request.message` | string | 当前表单必填；建议 1–1000 字 | 用户输入→数据库 | 申请/邀请留言；是否允许空留言 Q09 |
| `request.status` | RequestStatus | 响应必有；发送后“待处理” | 后端状态机 | 不得由发送接口指定已接受等状态 |
| `request.createdAt` | DateTime | 响应必有；服务器时间 | 后端 | 排序及时间显示 |
| `request.processedAt` | DateTime / null | 待处理null；新终态必有 | 后端 | 接受、拒绝、撤回或当前记录失效时的处理时间；旧未知不伪造 |
| `request.eventVersion` | integer | 【建议】首次1；有消息内容/业务状态变化则递增 | 后端 | 消息事件版本；A14、A17、A20返回同一字段，具体协议待确认 |
| `request.isRead` | boolean | 【建议】列表响应按当前人计算 | 后端 | 只读投影，独立于业务状态，不在Request上存一份全局已读 |
| `action.expectedEventVersion` | integer | 【建议】处理时带A17所得eventVersion | 前端转交 | 防止确认弹层基于过期消息处理；不复用数据库存储版本 |
| `targetId` | Id | invitation 提交必填；application 不提交 | 用户选择/上下文 | 发送参数，映射 personId/toId，不与字段 personId 重复维护 |
| `action.status` | 接受/拒绝/撤回对应状态 | 处理操作必填 | 用户最终确认 | 仅已接受、已拒绝、已撤回；已失效只能由校验结果产生 |
| `readState.userId/requestId/seenVersion` | Id / Id / integer | 【建议】缺省seenVersion=0，最大已读版本 | 后端 | seenVersion直接复制A17的request.eventVersion；不得自行拼造event-1或拿createdAt代替 |
| `unreadCounts.applications` | integer | 响应必有；0 | 后端计算 | 收到的加入申请未读数 |
| `unreadCounts.invitations` | integer | 响应必有；0 | 后端计算 | 收到的组队邀请未读数 |
| `unreadCounts.sentapps` | integer | 响应必有；0 | 后端计算 | 发出的申请的新结果未读数/历史未读 |
| `unreadCounts.sentinvites` | integer | 响应必有；0 | 后端计算 | 发出的邀请的新结果未读数/历史未读 |
| `unreadCounts.total` | integer | 响应建议必有；四类之和 | 后端计算 | 底部导航，与分类同一口径，不是待处理条数 |

消息列表还需关联 `team.name`、`position.role`、对方 `profile.name` 和公开档案 ID。当前显示“对方”为收到记录的 fromId、发出记录的 toId，不意味着修改当前登录人。

【建议】可返回请求创建时的队伍/岗位显示快照，或明确历史记录跟随最新名称；否则岗位编辑/失效后无法稳定解释原请求。快照字段及删除策略未确认，不在本文件假定已经存在。

### 3.10 必要的通用约定（建议，不限定实现）

只要求身份权限、数据校验、重复防护、单条处理与名额一致性。如何存表、加锁或选择会话技术由后端负责，不将特定技术栈、任务队列、缓存框架或全实体版本号设为前置要求。

| 字段/约定 | 建议类型与默认 | 用途 |
|---|---|---|
| `idempotencyKey` | 可选string，同一提交重试复用 | 可选重复提交防护手段；不论是否采用，后端都必须避免重复待处理请求/成员和重复扣名额 |
| `eventVersion/seenVersion/expectedEventVersion` | integer；见3.9和9.3 | 仅消息阅读与当前请求确认所需的明确版本，不强制每个实体另设version |
| `cursor/nextCursor` | 可选string/null | 大列表如需分页再约定；未分页也不能只统计屏幕内卡片 |
| `limit` | 可选integer，建议20 | 页面批量读取大小，不是新业务 |
| `total` | integer | 列表结果总数，与未读和队伍人数分开 |
| `outcome` | string | 建议处理结果joined/request_updated/not_joined；失败时不能按200或提示文案误判入队 |
| `permissions.canManage/canApply` | boolean，只读 | 建议可操作权限投影，分别表示本队管理/当前申请资格；后端仍需校验写入 |
| `code/message/fieldErrors` | string/string/object | 统一成功、核心业务异常和字段错误；不暴露堆栈 |

本稿不再要求Profile、Team、AI任务等全部增加统一version，也不规定追踪requestId等非必要字段。并发和重试的一致性是必须达到的结果，具体技术方案待共同确认。

## 4. 统一数据字典与关联关系

### 4.1 V1.0完整初始字典及业务语义

**来源：用户本轮提供的产品说明书V1.0第六节。以下为完整初始条目，不是从Mock扩展猜测；V1.0同时要求正式开发前双方共同确认，因此不擅自确定最终编码或禁止后续调整。**

| 字典 | V1.0完整初始选项 | 使用范围 |
|---|---|---|
| 技能类别 SkillCategory | 技术开发、视觉设计、内容创作、视频制作、市场营销、商业分析、数据分析、科研与专业技术、项目管理、其他 | Skill.category及技能资料分类 |
| 团队角色 Role | 产品经理、前端开发、后端开发、AI开发、UI/UX设计师、平面设计师、视频剪辑师、文案策划、市场运营、数据分析师、项目管理、其他 | 个人意向、成员角色、岗位角色共用 |
| 比赛类别 CompetitionCategory | 创新创业、广告创意、视觉设计、科技创新、软件开发、商业案例、学科竞赛、科研项目、其他 | 比赛、个人意向、筛选、AI解析共用 |
| 技能熟练度 Proficiency | 入门、基础、熟练、进阶、精通 | Skill.level；不等于评分百分比 |
| 参赛目标 Goal | 体验学习、积累作品、完成项目、冲击奖项 | Profile.goal与Team.goal及AI解析共用 |
| 协作方式 CollaborationMode | 线上协作、线下协作、混合协作 | team.collaboration与profile/parsedNeed.collaborationModes共用 |
| 队伍状态 RecruitmentStatus | 草稿、招募中、暂停招募、招募完成、已结束 | 草稿可仅属于创建态，不据此新增草稿箱；招募完成转换规则待确认 |
| 岗位状态 PositionStatus | 招募中、已招满、已关闭 | 建议按3.6.1派生，不独立双写 |
| 请求类型 RequestType | 加入申请、组队邀请 | 本稿建议仍用application/invitation作技术值，标签按V1.0；映射待双方确认 |
| 请求状态 RequestStatus | 待处理、已接受、已拒绝、已撤回、已失效 | 逐条处理；通过申请保存为已接受 |

V1.0明确**技能和角色支持自定义标签**。具体字段表达建议继续使用字符串名称，技能可附标准category；如后端采用ID/code，必须一次性给出统一映射。本稿不擅自让比赛类别、目标或状态也接受任意自定义值。

技能名称本身不是技能类别：Python、Figma、JavaScript是具体标签，不是完整正式技能目录。既有Mock的“算法开发、产品设计、商业策划、了解、商业创业、设计创意、数据科学、冲击国奖、积累经验、作品落地”等不能冒充V1.0初始选项；历史值应另行确认迁移映射或作为允许的自定义角色，不能全库按相似字面强行替换。

补充字典：Grade在V1.0未列枚举，当前原型为大一、大二、大三、大四、研究生，正式范围待确认；MemberStatus亦未列枚举，本稿仅建议在队为P0有效成员状态，不增加离队业务。消息分类仍为applications/invitations/sentapps/sentinvites；匹配四维键为技能匹配度、时间适配度、兴趣匹配度、目标一致性。

术语：Competition=比赛，Team=队伍，Position=招募岗位，Member=团队成员，Profile=能力档案，TeamRequest=申请/邀请记录。totalCount=岗位总招募人数，recruitedCount=已招募人数，remainingCount=剩余名额。已读不是已处理，匹配度不是成功率。

### 4.2 对象关系

```text
Account.id 1 ── 1 CapabilityProfile.userId（Mock 中为 user.profile）
Competition.id 1 ── N Team.competitionId
Account.id 1 ── N Team.captainId（队长也是该队 Member）
Team.id 1 ── N Member；Member.userId ── Account.id
Team.id 1 ── N Position
TeamRequest.teamId ── Team.id
TeamRequest.positionId ── 该 Team 下 Position.id
TeamRequest.fromId / toId / personId ── Account.id
ReadState(userId, requestId, seenVersion) ── 当前用户与该请求的状态版本
Analysis ── 创建时的 draft + members + need；不自动发布
Diagnosis ── 已发布 Team + 成员公开能力
MatchResult ── Team + Position + 用户 Profile + 本次补充需求
```

不要求数据库直接复制嵌套 DTO。一个用户可属于多队、创建多队，没有已确认的全局“只能加入一队”限制；拒绝某队不得自动加入另一队。

### 4.3 不变条件与单条请求状态机

1. 队长必须存在于成员列表；同一队伍不能重复添加同一 userId。
2. `有效在队成员数 <= team.target`；每个remainingCount=totalCount−recruitedCount且≥0；开启岗位剩余名额合计≤target−有效在队成员数。
3. 申请/邀请发送时、最终接受时都校验队伍可招募、截止日期、岗位归属、名额、已有成员和权限。
4. 发送只创建待处理记录，不增加成员、不扣名额；读取消息、匹配、分析、拒绝和撤回均不增加成员。
5. 接受事务必须同时成功：当前 request.status=已接受、该队新增该人及岗位角色、该岗位关联成员增加后重新计算recruitedCount/remainingCount/status（totalCount不变）、相关未读事件更新。任一步失败不得半完成。
6. **确认弹层是单条操作。** 接受、拒绝、撤回只操作当前 request.id；取消不发送写入。不得将其他队伍/用户/记录批量接受、拒绝、撤回或代入队。
7. 按最新确认，接受后不批量把同岗位其他请求改为失效。其他请求保持待处理，用户日后逐条确认时再次校验，无法接受则只更新该条为已失效并提示。
8. 【现状】同一teamId+personId有任意待处理记录就拦截，范围过宽。V1.0已明确同一用户相同岗位的待处理请求防重复；建议按teamId+positionId+personId校验，跨申请/邀请方向是否共用唯一范围开发前确认（Q10），不能继续阻止不同岗位的独立请求。

| 当前状态 | 动作/操作者 | 条件 | 结果与副作用 |
|---|---|---|---|
| 不存在 | 申请者发送申请 / 队长发送邀请 | 登录、可招募、岗位有效、非成员、未重复；邀请对象接收邀请 | 新建待处理；无成员/名额变更 |
| 待处理 | 接收方明确接受 | 二次校验通过 | 仅当前已接受；只更新对应成员关联，派生当前岗位人数/状态 |
| 待处理 | 接收方明确拒绝 | 权限通过 | 仅当前已拒绝；无成员变更 |
| 待处理 | 发送方明确撤回 | 权限通过 | 仅当前已撤回；无成员变更 |
| 待处理 | 用户确认接受，但岗位满/队伍停止/已入队等 | 校验失败 | 当前已失效、成员不变；返回明确业务结果，不可显示“加入成功” |
| 任一终态 | 再次操作 | 不满足待处理 | 冲突响应及最新状态；不得重复扣名额 |

请求自动定时失效、截止当天的精确时点、重新发起已拒绝记录的规则见 Q10/Q11。当前不设计后台定时批量改状态功能。

## 5. 公共组件的数据依赖

| 组件 | 输入数据 / 字段来源 | 操作输出与影响 |
|---|---|---|
| TeamCard | Competition.name/category，Team.id/name/intro/target/goal/status，Member.role，Position.role/skills/totalCount/recruitedCount/remainingCount/status；AI 时另加 MatchResult、本人 profile.skills、本次need及match.complementaryAbilities | 查看 Team.id；卡片只显示已有角色，**不恢复已删除的已有技能区**；普通/AI 共用 |
| TalentCard | 候选公开 name/school/grade/skills(level)、Team、MatchResult | 打开 userId 对应人才详情；不把邮箱带入卡片 |
| ProfileView | 同一 CapabilityProfile 的基础、能力和意向字段 | 只读；本人/人才详情共用；缺头像用昵称首字 |
| SkillTag | Skill 或技能名称 | 当前仅展示，不擅自赋予筛选/编辑行为 |
| RoleTag | Role | 当前仅展示 |
| MatchScore | score、四维 dimensions | 无写入；模拟标识由结果元信息决定 |
| MatchReason | 推荐positionId/role、岗位skills、本人/候选skills、need、reason、complementaryAbilities、risk | 当前自行算交集且未渲染 match.reason，详见差异 G04；正式推荐理由应由结果提供 |
| PositionCard | Position.role/skills/totalCount/recruitedCount/remainingCount/status | 展示剩余名额；选择行为在发送弹层 |
| RequestDialog | type、可用 Team[]、每队 Position[]、invitation 的 targetId、message | 输出发送参数；切换队伍必须清空旧 positionId 后取新岗位 |
| RequestConfirmDialog | 当前 request.id/type、Team.name、Position.role、personId 的公开姓名、待执行 status | 取消无写入；确认提交唯一 request.id + status，不提交整张列表 |
| StatusTag | RequestStatus / RecruitmentStatus / PositionStatus | 不能把未读状态当业务状态 |
| LoadingState | 操作名称与 loading 状态 | 禁止重复提交，保留已输入内容 |
| EmptyState | 当前模块的空结果原因 | 无结果≠失败；不伪造推荐以填满列表 |
| ErrorState | 统一错误码/文案、重试动作 | 同一次写入重试不得重复成员；幂等键是可选实现手段 |
| 全局导航/分类角标 | 当前会话、unreadCounts | 四分类和底部均用未读数；0 隐藏、显示可封顶 99+，精确数保留在返回值 |

当前 TeamCard/TalentCard/MatchReason 内部仍会直接调用本地 api.read/match。正式异步接口建议先组装页面 DTO 再传组件，不要求组件暴露整个数据库。

## 6. 逐页数据需求（严格 9 页）

本节“字段”均引用第 3 节唯一模型定义；每页仅定义该页额外的查询/临时输入。各操作对应第 9 节接口编号，返回成功和失败包装见第 10 节。同步清单中的“重新匹配”指使旧结果失效、由用户重新触发，不自动修改档案、岗位或发送请求。

### P01 首页

**功能与权限：**【确认】双入口、招募预览、通往其他既有页的导航。按后续调整不再展示宣传标题、解释段落和本地存储页脚。普通浏览对访客开放为当前行为，最终权限见 Q12。

**输入与展示字段：** 无需用户业务输入。预览查询 `limit`（integer，可选，建议 3，原型 slice(0,3)）和服务端招募可用条件。展示 TeamCard：competition.name/category；team.name/intro/status/goal/target；member.role；position.role/skills/totalCount/recruitedCount/remainingCount/status；当前人数由 members 计算。登录状态与导航未读来自 Session / UnreadCounts。

| 操作/触发 | 向后端提交 | 成功返回 | 失败/空状态 | 同步更新 |
|---|---|---|---|---|
| 进入/刷新首页，A05 | `limit=3` 及当前会话（若有） | 招募摘要 items、相关 Competition/成员角色/岗位，建议 total | 无队伍显示空预览；网络失败可重试；不把错误作为空列表 | 仅首页读缓存 |
| 我要组队 | 本次跳转无写入 | 已登录→P06；未登录→P02 | 会话失效重新登录 | 不创建 Team |
| 我要加入/查看全部 | 无写入 | P04 全部队伍 | 路由异常显示可恢复错误 | 不发申请 |
| 查看队伍/完善档案 | teamId 或本人路由 | P05 / P03 | 不存在→404 状态 | 不改人数或档案 |
| 全局未读加载，A18 | 当前会话 | unreadCounts | 计数失败不可拿待处理数替代 | 全局导航 |

**加载/权限：** 预览加载保留双入口；列表空可保留去广场入口；访客不请求个人未读。创建、发布、状态变化或接受入队后需重新获取首页可用队伍摘要。

**原型差异：** 只按 `status==='招募中'` 取前三队，未按截止时间、是否有岗位名额过滤；与广场的有效招募条件不一致（G01）。

### P02 登录注册

**功能与权限：** 邮箱注册/登录/退出；注册后引导完善档案；账号不固定为队长或成员。测试账号切换仅用于当前演示，不是产品的用户枚举能力。

**输入：** `email` string（必填、默认空）、`password` string（必填、默认空）；前端 `mode` 为 login/register（本地状态，不持久化、不作为身份角色）。原型 minlength=6，正式密码规则 Q02。展示成功/失败反馈、当前会话和首次资料引导，不返回其他账号邮箱列表。

| 操作/触发 | 提交 | 成功返回 | 失败 | 同步更新 |
|---|---|---|---|---|
| 提交注册，A01 | email、password；不接受 profile 的其他用户默认值 | 本人 account.id/email、Session、onboardingRequired、空白/本人档案 | EMAIL_EXISTS、VALIDATION_ERROR；原型重复邮箱提示登录 | 会话、全局导航、P03 编辑态；不创建队伍 |
| 提交登录，A02 | email、password | Session、本人摘要、onboardingRequired | INVALID_CREDENTIALS；不泄露密码内容 | 会话与本人的队伍/消息/档案缓存重新加载 |
| 退出，A03 | 当前会话，不传其他 userId | 退出成功 | 会话已失效可视为已退出；网络异常按会话策略处理 | 清理本人敏感缓存和未读，回登录，不删除服务器历史数据 |
| 首次进入档案，A04 | 当前会话 | 本人 Profile 和完善状态 | SESSION_EXPIRED | P03 |
| 切换测试账号（仅 Mock） | 测试账号 ID，本地 `api.switchUser` | 切换 currentUserId | 账号不存在 | 重置创建步骤、管理选中项、消息 Tab 和编辑态；分别加载账号已读记录 |

**加载/空/权限：** 提交中禁用重复提交；保留邮箱输入并给出字段/表单错误。未登录不显示本人业务数据。没有档案属于注册后的正常初始化，不能借用林予安的学校、技能或意向填充。认证过期的返回路径是否保留见 Q02。

### P03 个人能力档案

**功能与权限：** 仅本人查看、编辑、保存基础信息、能力、经历、参赛意向。后续明确删除头像 URL 输入；保留已有头像的显示兼容，不新增头像上传接口。

**输入字段组：** 第 3.3–3.5 节全部用户可编辑字段，排除`userId`、avatar和旧兼容字段online。当前 name、school、hours 为 HTML 必填，其余是否形成“完善档案”的最低要求需 Q03 确认。空文本默认空字符串；skills 默认空数组；新用户意向不应默认套用种子值。读头像来自已有资料。

**展示字段：** ProfileView全字段（含技能类别、完整熟练度、标准协作偏好）；学校/专业/年级、简介、技能与熟练度、工具、经历、奖项、作品集、比赛兴趣/类别、意向角色、小时数、目标和跨校、标准协作和邀请偏好。不可将空经历显示成已获奖；“未填写”区别于空列表加载失败。

| 操作/触发 | 提交 | 成功返回 | 失败 | 同步更新 |
|---|---|---|---|---|
| 进入/取消编辑后重读，A04 | 当前会话 | 完整本人 Profile | 401/PROFILE_NOT_FOUND；未建立档案返回初始化结构 | 本页查看态 |
| 编辑 | 无写入；复制现有 Profile 到本地草稿 | 本地编辑表单 | 访客引导登录 | 不改其他页数据 |
| 保存，A04 | name/school/major/grade/bio、skills、tools/experience/awards/portfolio、interests/category/role/hours/goal/cross/collaborationModes/invitations；后端一致性校验 | 后端校验后的完整 Profile、是否仍需完善 | 字段错误、保存冲突；保留输入，不能把失败提交当保存成功 | 本人档案、成员公开能力、P08 本人被查看数据；P04/P07 旧匹配与诊断失效 |
| 取消编辑 | 不提交 | 放弃未保存草稿，回查看态 | 无网络依赖 | 不修改已保存档案 |
| 打开作品集 | 已保存 URL，无业务写入 | 合法链接可打开 | 无/非法协议则不生成可点击链接 | 无 |

**转换与约束：** `skillText` 是 UI 临时字段，每行拆成 `{name,level}`，不把原文提交为数据库 skills。数字从输入字符串转换成 number；跨校/邀请选项转boolean，协作选项按CollaborationMode[]提交；旧原型复选框online需适配，不双写。只提交允许字段，不能通过对象展开修改账号 email、密码、userId 或隐藏字段。头像未编辑应由 PATCH/明确保留策略避免被置空。

**状态：** 首次加载、保存中、初始化空档案、无经历/作品、服务不可用、字段校验、401、409 均需独立处理。原型保存为同步本地写入，未实现真实字段级错误和版本冲突。访客不能保存。某些档案不完整是否禁止匹配/发送请求是未确认业务，不能擅自阻断（G03）。

### P04 队伍广场

**功能与权限：** 同页切换“全部队伍”“AI 为我推荐”，共用 TeamCard 和 P05。普通模式搜索筛选；AI 模式使用本人档案和补充需求，不重复展示或沿用普通筛选条件。个人推荐需登录。

| 页内输入/状态 | 类型、是否必填、默认 | 来源与用途 |
|---|---|---|
| `q` | string，可选，`""` | 用户输入；搜索比赛名、队伍名、项目简介 |
| `category` | CompetitionCategory，可选，空=全部 | 普通模式比赛类别 |
| `role` | Role，可选，空=全部 | 普通模式当前有剩余名额的招募角色 |
| `skill` | string，可选，空=全部 | 普通模式技能要求；复用 Skill 名称 |
| `goal` | Goal，可选，空=全部 | 普通模式参赛目标 |
| `need` | string，可选，`""` | AI 模式自然语言补充；不修改 Profile；建议长度 ≤1000，待确认 |
| `mode` | all / ai，默认 all | 前端 Tab；非用户身份 |
| `cursor/limit` | 技术可选字段，见 3.10 | 列表/匹配分页建议 |

**展示：** 普通模式是共享 TeamCard 的基本数据、招募状态和结果数。AI 模式另有 score、四维 dimensions、推荐岗位、岗位技能要求、符合的技能、推荐 reason、潜在 risk、need 回显和 parsedNeed.labels。模拟结果必须明确标识；未识别需求和无符合队伍不能伪造为精准推荐。

| 操作/触发 | 提交 | 成功返回 | 失败/空 | 同步更新 |
|---|---|---|---|---|
| 进入全部/搜索筛选，A05 | q/category/role/skill/goal、cursor/limit | 招募 items、实体摘要、total/nextCursor | 结果为 0 正常；非法枚举422；网络错误重试 | 当前普通列表 |
| 清空筛选 | 先将上述条件清空，再 A05 | 默认招募列表 | 保留错误反馈 | 不清空 AI need |
| 切到 AI / 重新匹配，A10 | need；服务器读取本人最新 Profile，不信任客户端指定他人档案 | parsedNeed、`[{teamId,match}]`、相应队伍摘要、total | 未登录401；档案不足须有明确不足原因；未识别/无结果是可解释的正常结果 | AI 列表及解释；不覆盖个人偏好、不发请求 |
| 切回全部 | 原普通筛选状态，必要时重新 A05 | 普通列表 | — | 保留普通条件，不把 AI 约束写入筛选器 |
| 查看队伍 | teamId | P05 | 队伍不可见/删除则404/403 | 无写入 |

**当前模拟规则（仅现状，不是V1.0正式方案）：** 空 need 时按档案评分；非空 need 通过关键词识别类别、完整比赛名、岗位、技能、数字小时数、目标和线上要求；先约束筛选再评分。时间和目标等覆盖本次匹配偏好。字段外的复杂语义不能保证识别，系统展示已识别条件。技能维度按交集覆盖率，时间维度按小时比例封顶100，类别按95/55、目标按100/60，综合四维算术平均；这些常数不得直接成为后端产品规则。

**状态：** 初载/筛选/匹配加载分别标识；重新匹配应禁用当前提交并防止旧响应覆盖新 need。无结果保留可编辑输入。解析失败、模型失败、数据获取失败需区分；有数据但可解释风险不能当异常。跨校条件与标准协作方式的实际匹配范围见 G05/Q08。普通和 AI 对“可招募”必须使用同一服务端条件。

### P05 队伍详情

**功能与权限：** 展示比赛、项目、队长/成员/角色/能力、目标与当前人数、岗位技能/名额、时间、目标、协作、招募截止；登录用户选择具体岗位并申请。队长/已在队成员不能再次申请本队。

**输入：** 路由 `teamId`（Id，读取必填）；申请 `positionId`（Id，必填、初始未选择/服务端可用列表首项待确认）、`message`（string，当前必填，默认空，≤1000）。type 固定 application；teamId 固定当前队伍，操作者由会话取，不使用隐藏 targetId 作为申请者。

**展示字段：** Competition名称/类别及六项可选信息（缺失不占假值）；Team含跨校条件与标准协作方式；Member.userId/role/joinedAt及公开Profile；Position总/已招募/剩余人数与状态。比赛名应实际展示，不只在数据中存在（G01）。当前人数建议后端计算，以避免前端收到截断成员数组后数错。

| 操作/触发 | 提交 | 成功返回 | 失败 | 同步更新 |
|---|---|---|---|---|
| 进入，A06 | teamId | team、competition、公开 members、positions、建议本人可操作权限/拒绝原因 | 404/403/失效队伍；不展示不属于本队的岗位 | 本页 |
| 打开申请弹层 | 本地 teamId；建议以 A06 最新数据校验 | 当前status=招募中且remainingCount>0的岗位 | 未登录→登录；招募不可用/已入队给原因 | 不创建 Request、不扣名额 |
| 提交申请，A14 | `{type:"application",teamId,positionId,message,idempotencyKey}` | 当前待处理 Request、本人未读计数、可操作状态 | 重复请求409、无名额/截止/暂停、本人已入队、401、422 | P09 发出的申请；队长收到申请/未读；P05 本人申请状态；成员及名额不变 |
| 关闭/取消发送弹层 | 无提交 | 关闭；草稿保留策略前端决定 | 无 | 数据不变 |
| 查看成员档案 | userId | P08 的公开 Profile | 根据公开范围403/404 | 无 |

**加载/空/异常：** 岗位全部无名额仍应显示队伍信息和“暂无可申请岗位”，不生成假岗位；队伍暂停/结束可读范围待确认。提交中锁定当前请求；失败保留留言。权限不能仅靠按钮禁用，后端必须阻止绕过。申请获批后同步本人加入列表、队长管理、详情成员、相关卡片人数/岗位与匹配结果，具体由 P09 接受事务触发。

### P06 发起组队（五步）

**功能与权限：** 登录用户按步骤输入，AI 解析直接嵌入，用户编辑并确认后才发布。无独立分析页；没有已确认的服务器草稿箱、自动保存或邀请已有成员的新页面。

| 步骤 | 输入与必填 | 展示及数据来源 |
|---|---|---|
| 1 比赛项目 | draft.competitionName/category、可选competitionDetails + Team可写字段（含跨校/协作，除id/captainId/status）；详见3.6/3.7 | 用户输入；当前目标4、小时10、科技创新/冲击国奖/线上协作及固定截止日仅原型默认 |
| 2 现有成员 | draft.members[] 的 userId/role；至少本人队长 | 已确认既有成员及其公开 Profile.skills；不是全站账户列表 |
| 3 招募需求 | draft.need，分析时必填、空默认 | 用户自然语言；显示模拟标识 |
| 4 AI 解析 | 用户无需再输入；可返回上一步 | analysis.need/existing/gaps/positions/reason/confirmed；来自后端汇总/AI，不增加实际岗位或成员 |
| 5 确认发布 | 最终positions[].role/skills/totalCount/recruitmentEnabled；允许编辑 AI 结果 | 复核项目、需求、岗位、人数；最终以用户编辑后的字段发布 |

| 操作/触发 | 提交 | 成功返回 | 失败 | 同步更新 |
|---|---|---|---|---|
| 前后步骤切换 | 当前原型本地草稿，无后端写入 | 保存当前步合法输入到草稿；返回不丢值 | 字段未通过不能继续；已有成员已满时说明是否还能发布由 Q05 决定 | 只改创建草稿 |
| 获取已有成员资料，A07（受限读取） | 明确 member userIds，限定本人/合法既有成员范围 | 公开 name、role、skills(level) | 无权或不存在；不能返回密码/账号全表 | 分析输入、第二步展示 |
| 启动需求解析，A08 | competitionName/category、可选competitionDetails、项目和跨校/协作条件、members、need；后端读取最新成员能力 | RecruitmentAnalysis，demo、已有能力、缺口、岗位/技能/人数、reason | 422/成员资料不足/AI_ERROR；重试不发布；保留草稿 | 第四步展示；若项目/成员改变，旧分析标为需重新确认 |
| 编辑分析结果 | 无写入；临时岗位技能文本→skills[] | 本地最终 positions | totalCount为负、低于已招募数或开启岗位剩余名额合计超容量则阻止发布 | 不写实际队伍 |
| 正式发布，A09 | competitionName/category、competitionDetails可选字段、Team可写字段、成员、need、analysisConfirmed、用户最终positions；建议 idempotencyKey | 新 Team、Competition、Members、Positions 及详情 ID；招募中 | 401、字段错误、容量冲突、成员确认不足、重复提交冲突 | P01、P04、P07 创建列表及管理视图；成功后跳P07并选中新队 |

**约束：** 新岗位前端临时 ID 不作为数据库 ID。已有成员与建议招募数合计不得超目标人数。AI 建议不能覆盖用户手动修改后悄悄发布。名字相同比赛的复用/新建由后端明确策略，不能每次无条件新增重复比赛。

**加载/空/异常/权限：** 分析中禁用分析/发布，结果无建议时需解释资料不足或已具备能力，不能直接认定发布成功。发布失败保留第五步编辑值；重复发布应返回同一已发布结果或明确冲突，不产生第二队。访客进入引导登录，账号切换应清除前一人的创建上下文。原型添加现有成员直接选全体测试账号并发布入队，既有成员的合法确认依据尚待解决（G02/Q13）。

### P07 我的队伍

**功能与权限：** 同页“我创建的队伍”“我加入的队伍”及选中队伍内部视图。只有当前队伍队长拥有编辑、岗位、状态、审核、诊断、推荐权限；普通成员只读队伍、成员和本人角色。审核入口跳 P09，不新增审核页。

**输入与展示：** 队长还需维护team.crossSchoolAllowed、schoolRestrictions、标准collaboration及可选collaborationNote；查看成员joinedAt与岗位总/已招募/剩余人数/状态。列表 `scope`=created/joined（string，建议必填、默认 created）、选中 teamId（Id，本地初始 null）；展示共享 Team/Member/Position/Competition 数据。队长可写 Team.name/intro/idea/target/goal/hours/collaboration/deadline/status 与Position.role/skills/totalCount/recruitmentEnabled（只读字段不提交）。普通成员展示本人 `Member.role`，不以 profile.role 代替。

| 模块/操作 | 提交 | 成功返回 | 失败/空 | 同步更新 |
|---|---|---|---|---|
| 创建/加入列表，A11 | scope、cursor/limit | 属于当前用户的 Team摘要及本人角色 | 空列表分别提示尚未创建/加入；401 | 当前列表；账号切换重载 |
| 选择队伍，A06/A11 | teamId，服务器验证成员身份 | 本队详细数据和建议管理权限 | 非成员403、队伍404 | 同页进入管理/只读视图 |
| 编辑并保存，A12 | teamId、允许的 Team字段、后端一致性校验；不提交 captainId/members 或任意补丁 | 最新 Team/Positions | 403、422、容量/版本冲突409 | P05、P01/P04卡片、P09相关最新信息、当前管理视图；匹配/诊断失效 |
| 增加/编辑岗位，A12 | role/skills/totalCount/recruitmentEnabled；新增无持久ID，更新带id（即positionId） | 权威岗位列表和人数约束 | totalCount<recruitedCount、开启岗位剩余名额合计超容量、岗位不属于本队、旧版本 | 管理、详情、卡片、申请/邀请可选岗位和推荐 |
| 管理招募状态，A12 | teamId、status、后端一致性校验 | 最新 Team | 非队长/非法枚举/冲突 | 广场/首页有效队伍、详情、发送资格；不自动处理其他请求 |
| 审核入口 | 无写入；前往 P09 收到申请 | 仅本人作为接收者的记录 | 无记录正常空 | 后续按单条确认处理 |
| 能力诊断，A15 | teamId，读取最新队伍能力 | TeamDiagnosis(existing,gaps,reason,demo) | 无权、成员能力不足、AI_ERROR | 只展示诊断，不改岗位或成员 |
| 人才推荐/重新匹配，A16 | teamId，必要时 positionId；读取最新队伍及候选公开档案 | 候选摘要 + MatchResult，建议total/nextCursor | 没有空缺、无人接收邀请、无候选是空结果；AI_ERROR/403 | 当前推荐区，不发邀请 |
| 查看人才/发送邀请 | userId→P08，随后选择队伍岗位→A14 | 人才公开档案/待处理邀请 | 无权、对方关闭邀请、岗位已满 | 仅发送记录/未读，未接受前成员不变 |

**推荐卡数据：** 基础信息、技能及熟练度、推荐岗位、综合及四维匹配、能补充的能力、理由、风险；“能补充”必须与候选技能事实一致。能力诊断与人才匹配可分别成功/失败，不应用一个全页错误挡住已有队伍管理信息。

**现状与缺口：** 信息编辑没有比赛名称/类别入口，修改边界需确认；“添加岗位”会立即写入一个 count=0 的前端默认岗位并重新渲染，可能丢弃未保存的队伍编辑值，不能直接作为真实后端保存行为。普通成员在当前页仅看成员/本人角色及详情链接；完整队伍信息通过 P05 看，页内只读范围需验收。诊断仅拼技能，推荐理由与跨校偏好也不完整，见第12节。

**状态：** 无已创建/加入队伍、无选中项、非队长、无空缺、无候选、查询中、保存中、部分AI模块失败、版本冲突、会话失效均分别处理。保存和 AI 任务不能将原本不可见的管理权限开放给普通成员。

### P08 人才详情

**功能与权限：** 查看完整公开能力档案；队长从自己的可招募队伍和岗位中选择，填写留言后邀请。不得展示登录邮箱等私人账号信息。公开档案是否允许访客、普通成员查看见 Q12；“收到邀请”的开关与“公开档案”的可见范围不是同一概念。

**输入：** 路由 userId（Id，必填）；邀请 targetId=userId（上下文固定）、teamId/positionId（用户选择，发送必填）、message（当前必填，默认空，≤1000）、type 固定 invitation。可选队伍必须满足本人为队长、招募可用、岗位有剩余名额。

**展示：** 同 P03 的 ProfileView（公开投影），包括工具、经历、奖项、作品集、意向、小时数及偏好；当前头像显示兼容但无编辑。弹层需关联 Team.name、Position.role/remainingCount/status/skills、对象姓名，避免默认选到其他队伍。

| 操作/触发 | 提交 | 成功返回 | 失败 | 同步更新 |
|---|---|---|---|---|
| 进入，A07 | userId，当前会话（按最终公开规则） | 仅公开 Profile | 404/403；不得返回再靠前端剔除邮箱 | 人才详情 |
| 打开邀请弹层，A11/A06 | 本人队长队伍查询，选中teamId | 可邀请 Team/Position摘要 | 无队伍、无空缺、本人不是队长、对方拒收邀请 | 不创建 Request |
| 切换队伍 | 选中teamId | 此队最新岗位 | 旧 positionId 必须失效；异步失败不能沿用前一队岗位 | 当前弹层 |
| 提交邀请，A14 | `{type:"invitation",teamId,positionId,targetId,message,idempotencyKey}` | 待处理 Request、unreadCounts | 401/403、重复请求、已入队、关闭邀请、岗位满/暂停/截止、422 | P09 发出的邀请；对方收到邀请/未读。双方确认前不变成员名额 |
| 取消 | 无写入 | 关闭弹层 | — | 无 |

**状态：** 加载人才资料与可邀请队伍可以独立处理；空能力字段显示未填写，不能抄其他用户资料。资料未公开不是“人才不存在”的唯一情况，403/404策略需统一。无法发送的原因应在服务器回包中明确，当前页面对非队长仍显示按钮、最后发送时才阻止，需要权限态补齐（G06）。

### P09 消息中心

**功能与权限：** 四类统一记录、未读角标、相关队伍/公开档案、逐条确认接受/拒绝/撤回。查看一个分类将该分类当前已展示/已获取的记录标为已读；这不等于业务已处理。当前原型一次取得整类，所以进入即标整类已读；分页后如何定义见 Q14。

| 分类 code | 列表查询条件 | 允许动作 |
|---|---|---|
| applications | type=application 且 toId=当前人 | 当前待处理：通过/拒绝 |
| invitations | type=invitation 且 toId=当前人 | 当前待处理：接受/拒绝 |
| sentapps | type=application 且 fromId=当前人 | 当前待处理：撤回 |
| sentinvites | type=invitation 且 fromId=当前人 | 当前待处理：撤回 |

**输入与展示字段：** 分类 category（前端默认 applications）、查询 cursor/limit（建议）；requestId（处理必填）、目标 status（处理必填，受权限和字典约束）；建议expectedEventVersion/可选idempotencyKey。列表展示 Request.type/message/status/createdAt/processedAt/eventVersion/isRead、Team.id/name、Position.id/role/remainingCount/status、对方公开name/userId及 UnreadCounts。确认弹层展示选中的唯一 requestId 所对应队伍、岗位及 personId 的公开姓名，不允许整类提交。

| 操作/触发 | 提交 | 成功返回 | 失败/边界 | 同步更新 |
|---|---|---|---|---|
| 进入/切换分类，A17 | category、cursor/limit；身份取会话 | 本人该类记录、关联摘要、total/nextCursor | 401、关联对象缺失、空类；不得读取第三方私有记录 | 当前列表 |
| 加载分类/底部未读，A18 | 当前会话 | 四项 unreadCounts 和 total | 失败保留可重试状态，不用待处理数替代 | 四个分类、底部同一来源 |
| 标记已读，A19 | category + records[{requestId,seenVersion}]；精确范围待确认 | 更新后的已读版本及 unreadCounts | 失败不假定服务器已读；幂等重试；不能误清刚到的新版本 | 当前分类及底部；0 隐藏、刷新保留 |
| 点处理按钮 | 仅打开 RequestConfirmDialog，不写入 | 当前队伍/岗位/人和动作说明 | 非待处理/无权时阻止；数据已变应刷新 | 无业务变更 |
| 确认通过/接受，A20 | 路径requestId、`status:"已接受"`、建议expectedEventVersion/可选idempotencyKey | 当前 Request、唯一受影响 Team/Position/Member、unreadCounts | 已满/已入队/不招募：当前失效且无新增成员；权限/版本/重复冲突 | P09双方记录及未读；P07双方创建/加入列表及成员；P05；P01/P04卡片；P07诊断/推荐和P04匹配失效 |
| 确认拒绝，A20 | 唯一requestId、status=已拒绝、建议expectedEventVersion/可选key | 仅当前记录新状态、unreadCounts | 非接收方/非待处理返回403/409 | 双方此条消息；不改任何队伍成员、名额或其他请求 |
| 确认撤回，A20 | 唯一requestId、status=已撤回、建议expectedEventVersion/可选key | 仅当前记录新状态、unreadCounts | 非发送方/已处理403/409 | 双方此条消息；不代替撤回同类其他记录 |
| 取消确认/关闭弹层 | 不提交 | 回当前列表 | — | 业务数据不变 |
| 查看相关队伍/档案 | teamId / 对方userId | P05/P08 | 关联不可见时明确提示 | 无写入 |

**未读语义：** 新发送者自己的记录已读，接收者未读；对方处理结果使发送者看到新版本未读。操作人自己不制造未读。各账号已读独立；旧本地记录无 readState 默认未读；`total` 精确等于四类未读和，不等于当前屏幕卡片数或待处理数。已读仍待处理时可继续操作。

**状态与一致性：** 初载、切换加载、无记录、未读0、处理中、取消、权限403、重复操作409、当前失效、缺关联对象及网络失败必须分别处理。按 createdAt 倒序，建议同时间以 id 作稳定分页次序。AI 标识不在此模块；按用户要求消息及队名不显示“示例”。演示记录属于 Mock 初始化，不得在生产 GET 消息接口中自动创建队伍/成员/消息。

## 7. 跨页面同步与缓存失效清单

| 触发 | 必须重新读取/返回权威新值 | 明确不发生的副作用 |
|---|---|---|
| 登录/退出/切账号 | 本人档案、创建/加入列表、消息/未读、权限；清理上个账号的敏感缓存 | 不清空别人的数据，不固定用户角色 |
| 保存档案 | P03/P08公开投影、团队成员能力；旧双向匹配/诊断失效 | 不改已担任角色，不自动申请或邀请 |
| 发布队伍 | Team、Competition、成员及岗位；首页/广场/我的队伍 | 不把 AI 建议发布成多个独立队伍 |
| 编辑队伍/岗位/状态 | 队伍详情、卡片、管理视图、发送弹层；推荐/诊断过期 | 不自动拒绝/撤回其他请求，不自动增加成员 |
| 发送申请/邀请 | 当前 Request、双方消息列表/未读 | 不占名额、不入队 |
| 接受当前请求 | 当前 Request + 单一 Team/Member/Position；双方未读；相关详情、列表与匹配 | 不接受另一队，不批量处理其他请求 |
| 拒绝/撤回 | 当前 Request、双方对应未读 | 其他请求状态、所有队伍成员/名额不变 |
| 当前接受校验失败 | 当前 Request最新状态/原因、最新队伍/岗位 | 不超员、不改其他请求 |
| 读分类 | 该账号相应 readState 与 UnreadCounts | 不改变 RequestStatus、成员或队伍 |

【建议】更新响应直接返回权威对象，前端按 ID 合并；必要时再查询受影响列表。不得先在多个页面各自做 成员数加一、剩余名额减一 后再盲目合并导致二次累计。缓存实现不强制某一框架；并发、重复防护及原子一致性由后端保障，不限定技术方案。

## 8. 全局加载、空数据、异常和权限契约

| 状态 | 前端行为 | 后端应提供 |
|---|---|---|
| 初次读取中 | 骨架/加载，不将未完成查询当空数组 | 可终结的请求；分页/任务状态方案待确认 |
| 写入中 | 禁用当前提交，不禁用无关页面；保留输入 | 同一幂等键可重试，不重复入队 |
| AI处理中 | 只锁定当前分析/推荐；显示具体操作 | 返回真实成功/失败，具体执行方式由后端确定，不强制新增任务轮询接口 |
| 正常空列表 | 场景化空状态，保留可调整条件 | `items:[]`、准确 total、nextCursor=null |
| 档案不足/需求未识别 | 说明缺哪些数据/识别了什么，不编造匹配 | 可解释原因；是正常结果还是422由 Q08 确认 |
| 401 | 引导登录，保护未提交表单的策略另定 | 会话错误码，不泄露私人数据 |
| 403 | 只读/无权提示，禁止写入重试绕过 | 资源和操作权限判定 |
| 404 | 不存在或按隐私策略不可见的提示 | 一致的资源存在性策略 |
| 409 | 获取最新记录/名额，提示重新确认 | 业务 code、最新request/team及必要的eventVersion |
| 422 | 字段旁提示并保留表单 | fieldErrors 使用本文件统一字段路径 |
| 网络/5xx/模型失败 | 保留已展示数据，允许重试；不追加重复成员 | 安全文案、可定位错误码；不能把堆栈当 message |
| 读取成功但本条已失效 | 展示已失效及原因，禁用原处理 | 最新 Request 与无成员变更的结果 |

【现状】原型大多直接读取内存，AI等待用 setTimeout 模拟；真实请求取消、旧响应竞争、网络重试、分页、字段错误、服务器版本冲突均尚未完整实现。本文件列出的状态是 P0 对接所需，不表示原型已实际覆盖所有网络情形。

## 9. API 接口需求清单（建议协议，尚待确认）

建议基础路径`/api/v1`。编号只用于本文引用，当前原型没有真实HTTP实现。岗位保存统一通过A12，不再并列维护另一套A13接口；编号保留空位以免既有引用混淆。

| 编号 | 建议方法与路径 | 请求数据 | 成功data必须覆盖的内容 | 核心失败 |
|---|---|---|---|---|
| A00 | GET /me | 当前会话 | 本人账号摘要、登录状态/有效期、onboardingRequired | 401，不返回密码 |
| A01 | POST /auth/register | email,password | 本人摘要、登录状态、onboardingRequired | 邮箱重复、字段错误 |
| A02 | POST /auth/login | email,password | 同A01 | 凭据错误、字段错误 |
| A03 | POST /auth/logout | 当前会话 | loggedOut | 会话已失效按统一退出规则处理 |
| A04 | GET /me/profile；PATCH /me/profile | 保存Profile允许字段，含skills.category/level与collaborationModes | 本人完整Profile、是否仍需完善 | 401/422，不复制他人资料 |
| A05 | GET /teams | q,category,role,skill,goal；可选分页 | 卡片投影、完整字典标签、岗位派生名额/状态、total | 无结果正常，非法条件422 |
| A06 | GET /teams/:teamId | teamId | Competition含六项可选信息；Team含跨校/协作；Member含joinedAt/isCaptain/status；Position含总/已招募/剩余/状态 | 403/404 |
| A07 | GET /users/:userId/profile | userId | 公开Profile含能力类别、熟练度和标准协作偏好；不含登录邮箱 | 403/404 |
| A08 | POST /teams/analyze | 比赛/项目、可选competitionDetails、跨校/协作条件、既有成员、need | analysis含need/existing/gaps/reason/confirmed/demo、岗位建议recommendedCount | 401/422/AI_ERROR |
| A09 | POST /teams | 最终Draft；positions只写role/skills/totalCount/recruitmentEnabled；analysisConfirmed；可选重复提交key | Team、Competition、Member.joinedAt及Position派生字段 | 权限/字段/资格/容量/重复错误 |
| A10 | POST /matches/teams | need；本人档案由会话读取 | parsedNeed；items中的teamId、match.positionId/score/dimensions/reason/complementaryAbilities/risk及demo；相关摘要 | 401，资料不足/未识别/无结果可解释返回，模型失败不阻断普通模式 |
| A11 | GET /me/teams | scope=created/joined；可选分页 | 本人队伍、本人角色及加入时间、岗位与权限摘要 | 401/422 |
| A12 | PATCH /teams/:teamId | Team可写字段，含跨校/标准协作；岗位用id/role/skills/totalCount/recruitmentEnabled | 最新Team、Member及Position派生字段；不接受只读人数回写 | 403/422/容量冲突；不得修改别人的请求 |
| A14 | POST /requests | type,teamId,positionId,message；邀请另有targetId；可选幂等key | 当前Request，**createdAt/processedAt/eventVersion/isRead**，unreadCounts | 重复岗位请求、已入队、不可招募、权限、字段错误 |
| A15 | POST /teams/:teamId/diagnosis | teamId，读取最新能力 | existing/gaps/reason/demo | 非队长、资料不足、AI_ERROR |
| A16 | POST /teams/:teamId/matches/talents | 可选positionId与分页；读取真实队伍和候选 | items中的userId及公开Profile；match含**positionId、能力互补、评分、理由、风险** | 403，无岗位/候选空结果，AI_ERROR |
| A17 | GET /me/requests | category；可选分页 | 每条Request含**processedAt、eventVersion、当前人的isRead**；关联团队/岗位/公开用户、total | 401/422，只能查询本人参与记录 |
| A18 | GET /me/requests/unread-counts | 当前会话 | 四类未读及total；**不提供猜测消息版本的替代值** | 401/服务失败 |
| A19 | POST /me/requests/read | category + records[{requestId,seenVersion}]，seenVersion取A17.eventVersion | 每条实际保存seenVersion与最新unreadCounts | 无权、版本越界、非法参数；不误清新版本 |
| A20 | POST /requests/:requestId/respond | status；建议expectedEventVersion取A17；可选幂等key | 当前Request含**processedAt、递增eventVersion、isRead**；outcome；接受时对应Member.joinedAt和岗位派生字段；unreadCounts | 非法操作者、重复操作、过期确认、名额满；只处理当前请求 |

比赛可选字段在P05展示、P06已有表单内按需补充，不增加比赛页面。字典作为公共配置统一交付即可，不规定新增管理接口。当前没有新增后台任务、通知渠道、成员退出/移除接口。

### 9.1 会话、权限与校验要求

- 认证实现由后端确定，须提供可靠登录态、本人身份与失效处理；不在本稿限定token字段。
- 保存档案绑定会话本人；发布队长、申请人、发送方、接收方由后端推导。不能相信前端隐藏字段和按钮是否显示。
- A12只接受白名单字段；服务端重复校验字符串、URL协议、数值有限且合法、枚举、日期、ID归属、成员资格与容量，不以 HTML 校验为边界。
- 邀请校验对方愿意接收；申请不要求用户固定为“申请者身份”。人才公开接口与账号接口分开投影。
- 接受时后端必须保证成员关系与派生名额一致、并发不超员；本稿不指定数据库、锁或其他实现方案。
- 请求重试的幂等策略、冲突反馈形式、鉴权响应细节属于建议技术协议，不是当前 Mock 已实现能力。

### 9.2 成功、失败及正常空结果包装

【建议】成功为 200，创建为 201，统一 `code="OK"`；失败用 HTTP 状态 + 业务 code。JSON 包装示例见第10节。若团队采用其他包装，可在服务层映射，页面不得依赖相互矛盾的几套成功字段。

| HTTP建议 | code建议 | 语义 | 写入副作用 |
|---|---|---|---|
| 401 | UNAUTHENTICATED / SESSION_EXPIRED | 未登录/会话失效 | 无 |
| 403 | FORBIDDEN / INVITATIONS_DISABLED | 资源或操作不允许 | 无 |
| 404 | NOT_FOUND | 不存在/按约定不可见 | 无 |
| 409 | DUPLICATE_REQUEST | 同范围待处理请求重复 | 不新建 |
| 409 | ALREADY_MEMBER | 已经入队 | 不重复加入 |
| 409 | REQUEST_ALREADY_HANDLED | 目标非待处理 | 返回最新状态，不重复处理 |
| 409 | POSITION_FULL / RECRUITMENT_CLOSED | 不能发送或接受 | 发送失败无请求；接受时可将**当前**请求置为已失效并返回，成员不变 |
| 409 | REQUEST_CHANGED | 当前请求eventVersion已变化 | 返回最新记录重新确认，不按过期内容执行 |
| 422 | VALIDATION_ERROR | 字段/数值/枚举/关联错误 | 无部分保存 |
| 422或正常结果 | PROFILE_INCOMPLETE / NEED_UNRECOGNIZED | 需补资料/补需求 | 处理形式待确认，不伪造推荐 |
| 502/503 | AI_ERROR / SERVICE_UNAVAILABLE | 模型或服务不可用 | 不自动发布/入队 |

**接受失败需特别约定：** 当前原型遇到名额不可用会把这条请求置失效并返回提示字符串。建议 HTTP 409 仍携带该条最新 Request 和 `outcome:"not_joined"`，前端即使走失败分支也更新当前状态；不得回滚提示后又在界面显示已加入。另一种 200 + 业务 outcome 方案也可评审，但必须统一，不可只看 HTTP 200 判断加入成功。

### 9.3 消息事件版本与已读接口的唯一契约（建议协议，业务语义已确认）

1. **A17 `GET /me/requests`必须在每条items记录返回eventVersion、processedAt及当前人的isRead。** A14发送成功返回eventVersion=1；A20处理成功/当前失效返回递增后的eventVersion和processedAt。A18只返回计数，不用于猜版本。
2. eventVersion由后端为同一request.id维护的正整数，初始1；状态/可见内容变化才递增，读取或切换分类不递增。具体序列实现待确认，不使用原型JSON指纹作为正式协议。
3. A19请求使用`{category,records:[{requestId,seenVersion}]}`，seenVersion原样复制A17该条的eventVersion，类型同为integer。A19回传实际保存的seenVersion和最新unreadCounts。
4. 按用户保存最大的已读版本；只有已存seenVersion等于当前eventVersion时才是已读。读取v1后到达v2，再提交seenVersion=1，不能清除v2提醒；seenVersion不能超过该记录当前版本，也不能标记无权查看的记录。
5. A20建议提交expectedEventVersion（来自A17）以确认当前看的那一版；过期时返回最新记录要求重新确认，不接受另一条请求。操作人可读到处理结果，对方收到新版本未读。
6. 底部计数始终等于四类未读之和，0不显示；已读与待处理完全独立。分页时建议仅提交已获取条目及其版本，而非无条件把整类未来消息标为已读；具体阅读粒度开发前确认。

## 10. 请求与响应 JSON 示例（仅建议格式）

以下为联调说明用合成示例，不是抓取到的真实后端返回，也不代表字段必填和API已确认。比赛日期、资格和官网均为示意，不是实际赛事公告。岗位示例统一使用totalCount/recruitedCount/remainingCount和派生status；旧Mock的count不再混入建议协议。ID跨示例保持含义一致；各组示例表示不同请求时点，不要求整份示例同时是一个数据库快照。正文未列出的 read-only 字段不可由客户端随意写入。

### J01 注册 / 会话（A01）

请求：

```json
{
  "email": "student@example.com",
  "password": "example-password-123"
}
```

成功响应（201，建议）：

```json
{
  "code": "OK",
  "message": "注册成功",
  "data": {
    "account": {
      "id": "u1",
      "email": "student@example.com"
    },
    "session": {
      "userId": "u1",
      "expiresAt": "2026-11-28T00:00:00Z"
    },
    "onboardingRequired": true
  }
}
```

该例省略 token，表示会话可由 Cookie 下发；并不同时确认 Cookie 和 token。后端绝不在成功响应中回传 password。新档案应为空白本人数据。

### J02 保存能力档案（A04）

请求（PATCH示意，avatar不在当前可编辑字段中，未提交不等于清空）：

```json
{
  "name": "林予安",
  "school": "浙江大学",
  "major": "计算机科学与技术",
  "grade": "大三",
  "bio": "希望参与竞赛项目的UI/UX设计师。",
  "skills": [
    {
      "name": "Figma",
      "level": "熟练",
      "category": "视觉设计"
    },
    {
      "name": "用户研究",
      "level": "入门",
      "category": "商业分析"
    }
  ],
  "tools": "Figma",
  "experience": "参加过校内创新项目",
  "awards": "",
  "portfolio": "https://example.com/portfolio",
  "interests": "大学生创新大赛",
  "category": "科技创新",
  "role": "UI/UX设计师",
  "hours": 12,
  "goal": "冲击奖项",
  "cross": true,
  "invitations": true,
  "collaborationModes": [
    "线上协作",
    "混合协作"
  ]
}
```

成功响应（200）：

```json
{
  "code": "OK",
  "message": "档案已保存",
  "data": {
    "profile": {
      "userId": "u1",
      "name": "林予安",
      "avatar": null,
      "school": "浙江大学",
      "major": "计算机科学与技术",
      "grade": "大三",
      "bio": "希望参与竞赛项目的UI/UX设计师。",
      "skills": [
        {
          "name": "Figma",
          "level": "熟练",
          "category": "视觉设计"
        },
        {
          "name": "用户研究",
          "level": "入门",
          "category": "商业分析"
        }
      ],
      "tools": "Figma",
      "experience": "参加过校内创新项目",
      "awards": "",
      "portfolio": "https://example.com/portfolio",
      "interests": "大学生创新大赛",
      "category": "科技创新",
      "role": "UI/UX设计师",
      "hours": 12,
      "goal": "冲击奖项",
      "cross": true,
      "invitations": true,
      "collaborationModes": [
        "线上协作",
        "混合协作"
      ]
    },
    "onboardingRequired": false
  }
}
```

公开档案接口仅返回profile公开字段投影，不返回account、session等私有认证信息。

### J03 需求解析（A08）

请求：

```json
{
  "competitionName": "中国国际大学生创新大赛",
  "category": "科技创新",
  "name": "校园服务项目",
  "intro": "整理校园活动信息",
  "idea": "通过网页工具安排校园活动与团队协作",
  "target": 4,
  "goal": "体验学习",
  "hours": 10,
  "collaboration": "线上协作",
  "deadline": "2027-06-30",
  "members": [
    {
      "userId": "u1",
      "role": "UI/UX设计师"
    }
  ],
  "need": "已有UI/UX设计师成员，需要前端开发和AI开发。",
  "collaborationNote": null,
  "crossSchoolAllowed": true,
  "schoolRestrictions": [],
  "competitionDetails": {
    "intro": "面向大学生的竞赛项目（文档示意资料）",
    "registrationDeadline": "2027-07-01T23:59:59+08:00",
    "submissionDeadline": "2027-07-31T23:59:59+08:00",
    "eligibility": "在校大学生；具体资格以赛事实际资料为准",
    "memberLimits": {
      "min": 2,
      "max": 5
    },
    "website": "https://example.com/competition"
  }
}
```

成功响应：

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "analysis": {
      "demo": true,
      "existing": [
        "Figma",
        "用户研究"
      ],
      "gaps": [
        "前端实现能力",
        "数据处理能力"
      ],
      "positions": [
        {
          "role": "前端开发",
          "skills": [
            "JavaScript"
          ],
          "recommendedCount": 2
        },
        {
          "role": "AI开发",
          "skills": [
            "Python"
          ],
          "recommendedCount": 1
        }
      ],
      "reason": "已有成员负责UI/UX设计师，建议补充页面实现和数据处理能力。",
      "need": "已有UI/UX设计师成员，需要前端开发和AI开发。",
      "confirmed": false
    }
  }
}
```

用户可将建议人数/技能改为其他合法值；发布以最终值为准，不能把该解析响应当已发布队伍。

### J04 发布队伍（A09）

请求：

```json
{
  "competitionName": "中国国际大学生创新大赛",
  "category": "科技创新",
  "name": "校园服务项目",
  "intro": "整理校园活动信息",
  "idea": "通过网页工具安排校园活动与团队协作",
  "target": 4,
  "goal": "体验学习",
  "hours": 10,
  "collaboration": "线上协作",
  "deadline": "2027-06-30",
  "members": [
    {
      "userId": "u1",
      "role": "UI/UX设计师"
    }
  ],
  "need": "需要前端开发和AI开发。",
  "positions": [
    {
      "role": "前端开发",
      "skills": [
        "JavaScript"
      ],
      "totalCount": 2,
      "recruitmentEnabled": true
    },
    {
      "role": "AI开发",
      "skills": [
        "Python"
      ],
      "totalCount": 1,
      "recruitmentEnabled": true
    }
  ],
  "idempotencyKey": "publish-intent-100",
  "collaborationNote": null,
  "crossSchoolAllowed": true,
  "schoolRestrictions": [],
  "competitionDetails": {
    "intro": "面向大学生的竞赛项目（文档示意资料）",
    "registrationDeadline": "2027-07-01T23:59:59+08:00",
    "submissionDeadline": "2027-07-31T23:59:59+08:00",
    "eligibility": "在校大学生；具体资格以赛事实际资料为准",
    "memberLimits": {
      "min": 2,
      "max": 5
    },
    "website": "https://example.com/competition"
  },
  "analysisConfirmed": true
}
```

成功响应（201）：

```json
{
  "code": "OK",
  "message": "队伍已发布",
  "data": {
    "competition": {
      "id": "c1",
      "name": "中国国际大学生创新大赛",
      "category": "科技创新",
      "intro": "面向大学生的竞赛项目（文档示意资料）",
      "registrationDeadline": "2027-07-01T23:59:59+08:00",
      "submissionDeadline": "2027-07-31T23:59:59+08:00",
      "eligibility": "在校大学生；具体资格以赛事实际资料为准",
      "memberLimits": {
        "min": 2,
        "max": 5
      },
      "website": "https://example.com/competition"
    },
    "team": {
      "id": "t100",
      "competitionId": "c1",
      "captainId": "u1",
      "name": "校园服务项目",
      "intro": "整理校园活动信息",
      "idea": "通过网页工具安排校园活动与团队协作",
      "target": 4,
      "goal": "体验学习",
      "hours": 10,
      "collaboration": "线上协作",
      "deadline": "2027-06-30",
      "status": "招募中",
      "members": [
        {
          "userId": "u1",
          "role": "UI/UX设计师",
          "positionId": null,
          "joinedAt": "2026-11-20T02:00:00Z",
          "isCaptain": true,
          "status": "在队"
        }
      ],
      "positions": [
        {
          "id": "p100",
          "role": "前端开发",
          "skills": [
            "JavaScript"
          ],
          "totalCount": 2,
          "recruitmentEnabled": true,
          "recruitedCount": 0,
          "remainingCount": 2,
          "status": "招募中"
        },
        {
          "id": "p101",
          "role": "AI开发",
          "skills": [
            "Python"
          ],
          "totalCount": 1,
          "recruitmentEnabled": true,
          "recruitedCount": 0,
          "remainingCount": 1,
          "status": "招募中"
        }
      ],
      "collaborationNote": null,
      "crossSchoolAllowed": true,
      "schoolRestrictions": [],
      "currentCount": 1
    }
  }
}
```

### J05 读取详情（A06）及普通列表（A05）

`GET /teams/t1` 建议成功 data：

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "competition": {
      "id": "c1",
      "name": "中国国际大学生创新大赛",
      "category": "科技创新",
      "intro": "面向大学生的竞赛项目（文档示意资料）",
      "registrationDeadline": "2027-07-01T23:59:59+08:00",
      "submissionDeadline": "2027-07-31T23:59:59+08:00",
      "eligibility": "在校大学生；具体资格以赛事实际资料为准",
      "memberLimits": {
        "min": 2,
        "max": 5
      },
      "website": "https://example.com/competition"
    },
    "team": {
      "id": "t1",
      "competitionId": "c1",
      "captainId": "u2",
      "name": "青禾 · 校园碳足迹",
      "intro": "开发校园碳足迹记录工具。",
      "idea": "记录和展示校园低碳行动",
      "target": 4,
      "goal": "冲击奖项",
      "hours": 10,
      "collaboration": "线上协作",
      "deadline": "2027-06-30",
      "status": "招募中",
      "members": [
        {
          "userId": "u2",
          "role": "AI开发",
          "positionId": null,
          "joinedAt": "2026-11-20T02:00:00Z",
          "isCaptain": true,
          "status": "在队"
        }
      ],
      "positions": [
        {
          "id": "p1",
          "role": "UI/UX设计师",
          "skills": [
            "Figma",
            "用户研究"
          ],
          "totalCount": 1,
          "recruitmentEnabled": true,
          "recruitedCount": 0,
          "remainingCount": 1,
          "status": "招募中"
        },
        {
          "id": "p2",
          "role": "前端开发",
          "skills": [
            "JavaScript"
          ],
          "totalCount": 2,
          "recruitmentEnabled": true,
          "recruitedCount": 0,
          "remainingCount": 2,
          "status": "招募中"
        }
      ],
      "collaborationNote": "每周一次讨论",
      "crossSchoolAllowed": true,
      "schoolRestrictions": [],
      "currentCount": 1
    },
    "users": [
      {
        "userId": "u2",
        "name": "陈亦航",
        "avatar": null,
        "school": "同济大学",
        "skills": [
          {
            "name": "Python",
            "level": "熟练",
            "category": "技术开发"
          }
        ]
      }
    ],
    "permissions": {
      "canManage": false,
      "canApply": true
    }
  }
}
```

`permissions` 是建议返回的操作元数据，不是新的账号角色；实际提交仍需鉴权。普通列表请求参数的 JSON 表示（实际可编码为 query）：

```json
{
  "q": "校园",
  "category": "科技创新",
  "role": "UI/UX设计师",
  "skill": "Figma",
  "goal": "冲击奖项",
  "limit": 20,
  "cursor": null
}
```

列表空结果示例：

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "items": [],
    "total": 0,
    "nextCursor": null
  }
}
```

非空列表 items 建议带 `{team,competition}` 的卡片投影（字段仍引用唯一 Team/Competition/Member/Position 定义），不要求暴露全部能力档案。

### J06 AI 队伍推荐（A10）

请求：

```json
{
  "need": "商业 UI/UX设计师 每周8小时",
  "limit": 20,
  "cursor": null
}
```

成功响应（摘取推荐所需完整字段组；相关队伍可按 A06/卡片投影聚合）：

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "parsedNeed": {
      "text": "商业 UI/UX设计师 每周8小时",
      "recognized": true,
      "labels": [
        "商业案例",
        "UI/UX设计师",
        "每周 8 小时"
      ],
      "categories": {
        "positive": [
          "商业案例"
        ],
        "negative": []
      },
      "roles": {
        "positive": [
          "UI/UX设计师"
        ],
        "negative": []
      },
      "skills": {
        "positive": [],
        "negative": []
      },
      "goals": {
        "positive": [],
        "negative": []
      },
      "named": {
        "positive": [],
        "negative": []
      },
      "hours": 8,
      "collaborationModes": [],
      "cross": null
    },
    "items": [
      {
        "teamId": "t2",
        "match": {
          "demo": true,
          "score": 93,
          "dimensions": {
            "技能匹配度": 100,
            "时间适配度": 100,
            "兴趣匹配度": 95,
            "目标一致性": 60
          },
          "positionId": "p4",
          "role": "UI/UX设计师",
          "reason": "本次选择商业类比赛，该岗位要求 Figma，与档案技能相符。",
          "risk": "队伍目标为完成项目，与你档案中的冲击奖项不同。",
          "complementaryAbilities": [
            "界面与交互设计能力"
          ]
        },
        "matchedSkills": [
          "Figma"
        ]
      }
    ],
    "total": 1,
    "nextCursor": null
  }
}
```

示例93分按V1.0建议权重计算：100×50%+100×20%+95×15%+60×15%=93.25，示例展示四舍五入为93；权重与舍入规则仍待确认。明确输入商业后，不返回科技类队伍凑数量。未识别或零结果仍返回明确 parsedNeed / 空 items，不隐式清空用户条件。

### J07 团队诊断与人才推荐（A15 / A16）

诊断请求体（路径为 `/teams/t100/diagnosis`）：

```json
{}
```

诊断成功响应：

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "diagnosis": {
      "demo": true,
      "existing": [
        "UI/UX设计师",
        "用户研究"
      ],
      "gaps": [
        "前端实现",
        "数据处理"
      ],
      "reason": "现有成员负责设计，项目仍需实现页面和数据处理。"
    }
  }
}
```

人才推荐请求及成功响应：

```json
{
  "positionId": "p100",
  "limit": 20,
  "cursor": null
}
```

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "items": [
      {
        "userId": "u3",
        "profile": {
          "userId": "u3",
          "name": "周可欣",
          "school": "复旦大学",
          "grade": "大三",
          "skills": [
            {
              "name": "JavaScript",
              "level": "熟练",
              "category": "技术开发"
            },
            {
              "name": "Figma",
              "level": "熟练",
              "category": "视觉设计"
            }
          ]
        },
        "match": {
          "demo": true,
          "score": 93,
          "dimensions": {
            "技能匹配度": 100,
            "时间适配度": 100,
            "兴趣匹配度": 95,
            "目标一致性": 60
          },
          "positionId": "p100",
          "role": "前端开发",
          "reason": "候选人的 JavaScript 能力可补充页面实现工作。",
          "risk": "队伍目标为体验学习，与候选人档案中的冲击奖项不同。",
          "complementaryAbilities": [
            "前端页面实现能力"
          ]
        },
        "matchedSkills": [
          "JavaScript"
        ]
      }
    ],
    "total": 1,
    "nextCursor": null
  }
}
```

列表中的 profile 是公开摘要，不是完整档案；完整 P08 按 A07 获取第3节字段。实际需给出“为何适合”“补充何种能力”，不能只给岗位描述。

### J08 发送申请与邀请（A14）

申请请求：

```json
{
  "type": "application",
  "teamId": "t1",
  "positionId": "p1",
  "message": "我会使用 Figma，每周可投入 12 小时，希望负责UI/UX设计师。",
  "idempotencyKey": "apply-intent-100"
}
```

申请成功响应（201）：

```json
{
  "code": "OK",
  "message": "申请已提交",
  "data": {
    "request": {
      "id": "r100",
      "type": "application",
      "teamId": "t1",
      "positionId": "p1",
      "personId": "u1",
      "fromId": "u1",
      "toId": "u2",
      "message": "我会使用 Figma，每周可投入 12 小时，希望负责UI/UX设计师。",
      "status": "待处理",
      "createdAt": "2026-11-27T06:00:00Z",
      "processedAt": null,
      "eventVersion": 1,
      "isRead": true
    },
    "unreadCounts": {
      "applications": 0,
      "invitations": 0,
      "sentapps": 0,
      "sentinvites": 0,
      "total": 0
    }
  }
}
```

这里的计数是发送者本人且假定没有其他未读；接收者需得到新增未读，不要求通过推送实现，可在读取时更新。

邀请请求（由 t100 队长 u1 发出）：

```json
{
  "type": "invitation",
  "teamId": "t100",
  "positionId": "p100",
  "targetId": "u3",
  "message": "想邀请你负责前端开发，每周一起讨论一次。",
  "idempotencyKey": "invite-intent-100"
}
```

邀请成功响应：

```json
{
  "code": "OK",
  "message": "邀请已发送",
  "data": {
    "request": {
      "id": "r101",
      "type": "invitation",
      "teamId": "t100",
      "positionId": "p100",
      "personId": "u3",
      "fromId": "u1",
      "toId": "u3",
      "message": "想邀请你负责前端开发，每周一起讨论一次。",
      "status": "待处理",
      "createdAt": "2026-11-27T06:05:00Z",
      "processedAt": null,
      "eventVersion": 1,
      "isRead": true
    },
    "unreadCounts": {
      "applications": 0,
      "invitations": 0,
      "sentapps": 0,
      "sentinvites": 0,
      "total": 0
    }
  }
}
```

两种请求均未增加成员；后端根据会话计算 fromId/toId/personId，而非采用客户端传值。

### J09 消息列表与未读（A17 / A18 / A19）

查询参数 JSON 表示：

```json
{
  "category": "applications",
  "limit": 20,
  "cursor": null
}
```

列表成功响应示意（Request沿用 J08 定义）：

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "items": [
      {
        "id": "r100",
        "type": "application",
        "teamId": "t1",
        "positionId": "p1",
        "personId": "u1",
        "fromId": "u1",
        "toId": "u2",
        "message": "我会使用 Figma，每周可投入 12 小时，希望负责UI/UX设计师。",
        "status": "待处理",
        "createdAt": "2026-11-27T06:00:00Z",
        "processedAt": null,
        "eventVersion": 1,
        "isRead": false
      }
    ],
    "teams": [
      {
        "id": "t1",
        "name": "青禾 · 校园碳足迹"
      }
    ],
    "positions": [
      {
        "id": "p1",
        "role": "UI/UX设计师",
        "teamId": "t1"
      }
    ],
    "users": [
      {
        "userId": "u1",
        "name": "林予安"
      }
    ],
    "total": 1,
    "nextCursor": null,
    "unreadCounts": {
      "applications": 1,
      "invitations": 0,
      "sentapps": 1,
      "sentinvites": 0,
      "total": 2
    }
  }
}
```

标记当前已取得版本为已读的请求（建议使用明确 ID，防止未加载的新消息被一并读掉）：

```json
{
  "category": "applications",
  "records": [
    {
      "requestId": "r100",
      "seenVersion": 1
    }
  ]
}
```

成功响应：

```json
{
  "code": "OK",
  "message": "",
  "data": {
    "read": [
      {
        "requestId": "r100",
        "seenVersion": 1
      }
    ],
    "unreadCounts": {
      "applications": 0,
      "invitations": 0,
      "sentapps": 1,
      "sentinvites": 0,
      "total": 1
    }
  }
}
```

`records` 是本稿A19中消息ID与版本的建议数组表达，item中的requestId指业务请求ID；最终字段名及分页语义见 Q14，示例seenVersion=1来自同一列表记录的eventVersion=1，不由前端自创版本。读取后 r100 仍是待处理；之后业务状态变化应产生新的消息版本。

### J10 接受、拒绝、撤回（A20）

接收方 u2 确认接受 r100 的请求体：

```json
{
  "status": "已接受",
  "idempotencyKey": "accept-r100-once",
  "expectedEventVersion": 1
}
```

成功响应：

```json
{
  "code": "OK",
  "message": "申请已通过",
  "data": {
    "outcome": "joined",
    "request": {
      "id": "r100",
      "type": "application",
      "teamId": "t1",
      "positionId": "p1",
      "personId": "u1",
      "fromId": "u1",
      "toId": "u2",
      "message": "我会使用 Figma，每周可投入 12 小时，希望负责UI/UX设计师。",
      "status": "已接受",
      "createdAt": "2026-11-27T06:00:00Z",
      "processedAt": "2026-11-27T06:15:00Z",
      "eventVersion": 2,
      "isRead": true
    },
    "team": {
      "id": "t1",
      "target": 4,
      "members": [
        {
          "userId": "u2",
          "role": "AI开发",
          "positionId": null,
          "joinedAt": "2026-11-20T02:00:00Z",
          "isCaptain": true,
          "status": "在队"
        },
        {
          "userId": "u1",
          "role": "UI/UX设计师",
          "positionId": "p1",
          "joinedAt": "2026-11-27T06:15:00Z",
          "isCaptain": false,
          "status": "在队"
        }
      ],
      "positions": [
        {
          "id": "p1",
          "role": "UI/UX设计师",
          "skills": [
            "Figma",
            "用户研究"
          ],
          "totalCount": 1,
          "recruitmentEnabled": true,
          "recruitedCount": 1,
          "remainingCount": 0,
          "status": "已招满"
        },
        {
          "id": "p2",
          "role": "前端开发",
          "skills": [
            "JavaScript"
          ],
          "totalCount": 2,
          "recruitmentEnabled": true,
          "recruitedCount": 0,
          "remainingCount": 2,
          "status": "招募中"
        }
      ],
      "currentCount": 2
    },
    "unreadCounts": {
      "applications": 0,
      "invitations": 0,
      "sentapps": 1,
      "sentinvites": 0,
      "total": 1
    }
  }
}
```

该响应中的 team 是受影响字段投影；前端按 id 合并，不以投影替换整个 Team 导致 name 等丢失。后端也可统一返回完整 Team，需联调选定一种策略。

拒绝/撤回独立请求体示例（仅对对应权限且仍待处理的记录）：

```json
{
  "status": "已拒绝",
  "idempotencyKey": "reject-current-request",
  "expectedEventVersion": 1
}
```

```json
{
  "status": "已撤回",
  "idempotencyKey": "withdraw-current-request",
  "expectedEventVersion": 1
}
```

拒绝/撤回成功仅返回当前最新 Request、unreadCounts 与 `outcome:"request_updated"`；不返回“成员增加”结果、不改变其他请求。确认弹层取消时，以上 HTTP 请求根本不发出。

### J11 字段校验与接受失败

字段校验失败（422）：

```json
{
  "code": "VALIDATION_ERROR",
  "message": "请检查队伍信息",
  "data": null,
  "fieldErrors": {
    "target": "目标人数不能少于现有成员人数",
    "positions.0.totalCount": "岗位名额合计超过剩余容量"
  }
}
```

接受时名额已满（409，示意当前请求更新为失效，其他请求和成员不变）：

```json
{
  "code": "POSITION_FULL",
  "message": "该岗位已满，未加入队伍",
  "data": {
    "outcome": "not_joined",
    "request": {
      "id": "r102",
      "type": "application",
      "teamId": "t1",
      "positionId": "p1",
      "personId": "u3",
      "fromId": "u3",
      "toId": "u2",
      "message": "希望负责UI/UX设计师",
      "status": "已失效",
      "createdAt": "2026-11-27T06:10:00Z",
      "processedAt": "2026-11-27T06:20:00Z",
      "eventVersion": 2,
      "isRead": true
    },
    "position": {
      "id": "p1",
      "role": "UI/UX设计师",
      "skills": [
        "Figma",
        "用户研究"
      ],
      "totalCount": 1,
      "recruitmentEnabled": true,
      "recruitedCount": 1,
      "remainingCount": 0,
      "status": "已招满",
      "teamId": "t1"
    }
  }
}
```

未登录/无权错误建议遵循同一包装；请求已处理返回其最新状态。原型返回的是提示字符串，真实接入必须用业务 code/outcome 区分结果，而非靠中文提示文本判断。

### J12 岗位关闭与人数派生（A12）

【建议示例】接续J10同一队伍已接受一人后的状态。只提交计划总数和开启标志，不提交已招募、剩余或派生status：

```json
{
  "positions": [
    {
      "id": "p1",
      "role": "UI/UX设计师",
      "skills": [
        "Figma",
        "用户研究"
      ],
      "totalCount": 1,
      "recruitmentEnabled": true
    },
    {
      "id": "p2",
      "role": "前端开发",
      "skills": [
        "JavaScript"
      ],
      "totalCount": 2,
      "recruitmentEnabled": false
    }
  ]
}
```

成功响应为Team的受影响字段投影。前端岗位p2虽然还有2个计划余量，但关闭后不可申请；不能把它清成0，也不影响p1成员：

```json
{
  "code": "OK",
  "message": "岗位已保存",
  "data": {
    "team": {
      "id": "t1",
      "target": 4,
      "members": [
        {
          "userId": "u2",
          "role": "AI开发",
          "positionId": null,
          "joinedAt": "2026-11-20T02:00:00Z",
          "isCaptain": true,
          "status": "在队"
        },
        {
          "userId": "u1",
          "role": "UI/UX设计师",
          "positionId": "p1",
          "joinedAt": "2026-11-27T06:15:00Z",
          "isCaptain": false,
          "status": "在队"
        }
      ],
      "positions": [
        {
          "id": "p1",
          "role": "UI/UX设计师",
          "skills": [
            "Figma",
            "用户研究"
          ],
          "totalCount": 1,
          "recruitmentEnabled": true,
          "recruitedCount": 1,
          "remainingCount": 0,
          "status": "已招满"
        },
        {
          "id": "p2",
          "role": "前端开发",
          "skills": [
            "JavaScript"
          ],
          "totalCount": 2,
          "recruitmentEnabled": false,
          "recruitedCount": 0,
          "remainingCount": 2,
          "status": "已关闭"
        }
      ],
      "currentCount": 2
    }
  }
}
```

## 11. 两条闭环的数据交接检查

### 11.1 方向 A：创建并邀请

| 顺序 | 页面/操作 | 核心数据结果 | 必须确认 |
|---|---|---|---|
| 1 | P02→P03 建档 | 当前 Profile | 本人填写，不能复制他人能力 |
| 2 | P06 填项目/已有成员 | Draft，无已发布 Team | 既有成员是否合法；当前用户为队长 |
| 3 | P06 AI 分析→编辑 | Analysis→最终 Positions | AI 不自动发布，用户结果可编辑 |
| 4 | P06 发布→P07 | Team/Competition/Members/Positions | 广场立即可读取同一 ID 的队伍 |
| 5 | P07诊断/人才推荐→P08 | Match、候选公开档案 | 不泄露邮箱；不自动发送 |
| 6 | P08选择队伍岗位发邀请 | invitation 待处理 | 对方未接受前人数/名额不变 |
| 7 | 切受邀账号→P09确认 | 当前 invitation已接受 | 当前队伍增加当前候选，岗位总计划不变、剩余名额重算；其他记录不批量变更 |
| 8 | 查看相关页 | P05/P07/卡片/未读一致 | 持久化、幂等、权限、拒绝/取消均不入队 |

### 11.2 方向 B：浏览并申请

| 顺序 | 页面/操作 | 核心数据结果 | 必须确认 |
|---|---|---|---|
| 1 | P03建档 | Profile | 能力和意向为匹配来源 |
| 2 | P04普通浏览或AI | Team卡片/Match | 补充商业需求不能默认返回科技队伍 |
| 3 | P05选岗位申请 | application待处理 | teamId/positionId关联正确；留言保留 |
| 4 | 切队长→P09审核确认 | 当前application已接受/已拒绝 | 仅接收队长能审；拒绝不入任何队 |
| 5 | P07/P05查看 | 本人加入列表、成员和剩余名额 | 接受事务一致；其他队伍申请仍独立处理 |

现有自动化测试覆盖以上原型主路径，不证明正式后端网络、并发、隐私控制或全部 P0 细节已完成。本文审查仅读取代码和既有验证记录，没有为本次文档任务重新执行验收或修改原型。

## 12. 对照原型的遗漏、冲突与待补齐项

以下是代码核对结果，不是已经实施的修复任务，也不授权扩展页面。既有验收记录主要验证可操作主路径，不能据此把下列缺口写成已完成。问题应在前后端联调前逐项确定处理口径。

| 编号 | 已确认需求 / 证据 | 当前原型事实 | 数据需求/协作结论 |
|---|---|---|---|
| G01a | 有效招募队伍预览；`pages.home/plaza` | 首页只看招募状态，广场还看截止日期，AI另要求有空缺；可能首页显示截止/无名额队伍 | A05/A06返回统一招募可用判断；首页、普通和AI只因展示目的区分，不各自定义相反的状态 |
| G01b | P05展示比赛基本信息；`pages.detail`、`title(small,big,desc)` | detail把比赛名传给small，但title未渲染small；页面实际看不到比赛名称，只看到类别 | 详情DTO必须有Competition.name；前端后续应补展示，本轮不改页面 |
| G02a | P06填写现有成员/能力，且组队需确认；`pages.create`、`api.publish` | 从整个Mock用户列表勾选成员，发布直接把这些账号加入；没有证明这些是已确认既有成员 | 不能把测试账户全表当生产数据源；明确合法既有成员来源及确认依据Q13，不能用此绕开逐条申请/邀请 |
| G02b | 统一关联Competition；`api.publish` | 每次发布无条件创建一个新Competition，同名类别也重复 | Q07确认比赛的引用/复用规则；不引入独立比赛管理产品 |
| G03 | 档案真实来源且首次引导；`api.auth/profile-form` | 新注册克隆种子资料；除少数字段外不校验完整性，布尔项预置true；单选/自由文本与原始描述粒度未确认 | 正式新用户不能继承他人资料；必填/默认/多选和完整性门槛Q03、Q04须定稿 |
| G04 | 双向推荐需岗位、补充能力、推荐理由、风险；`api.match`、`MatchReason` | 服务生成reason字符串，但组件未渲染；组件只展示岗位要求/技能交集/risk。推荐结果没有positionId，组件用role重新找岗位，有同名岗位时可能找错 | 返回明确positionId与事实支持的reason/补充能力；不把“岗位需要某技能”当成“候选人拥有该技能” |
| G05 | 档案偏好是双向匹配数据来源；`services/matching.js`、`api.match` | profile.cross没参与，profile.online未直接参与，技能熟练度仅显示不影响当前评分；兴趣主要比较一个类别 | V1.0明确个人意向为输入；本稿补齐跨校/标准协作条件和后端加权评分，具体权重/未知条件Q08/Q20确认 |
| G06 | 非队长无管理权；公开档案不展示私人账号；`pages.talent`、`api.read` | P08匿名可看，所有人可见邀请按钮，发送时才校验；前端持有完整用户账户数据 | 公开范围Q12、读取DTO及按钮权限需后端真实鉴权；Mock本地全表不可直接输出到真实客户端 |
| G07a | 队伍信息/岗位管理；`pages.mine`、`app.addposition` | 管理表单不含比赛名/类别；新增岗位先立刻写入默认岗位并重渲染，可能丢掉当前其他未保存输入 | 确认可编辑字段范围及岗位提交策略；仅最终保存合法数据，A12统一队伍/岗位保存，不叠加重复管理接口 |
| G07b | 普通成员可看队伍信息/本人角色；`pages.mine` | 当前管理区域普通成员主要看名单、角色及队伍详情链接，完整信息在P05 | 验收是否要求P07就地只读展示；共享详情DTO已在本文件定义，不新增成员管理页 |
| G08 | 表单合法性、截止与名额；`app`、`api.publish/updateTeam/send/respond` | 多数校验在HTML；服务对枚举、非有限数值、日期等不完整；截止日期用UTC日期字符串比较，未定义上海时区截止时点 | 统一服务端验证与Q11时间口径；接受校验要原子执行，不能用浏览器校验作为保护 |
| G09 | 统一服务层并可替换后端；`api.js`、`pages`、`components` | API_BASE未用于fetch，页面同步调用api.read/user/match，组件也自行查询；不是把方法改成Promise就能无改动接入 | 需在既有页面内部补异步查询/提交与loading/error适配，保留页面架构；本文件API是需求而非已有实现 |
| G10 | Mock演示，不自动改变真实业务；`ensureMessageExamples`、`api.read` | 打开消息页会一次性插入演示用户、队伍和历史记录；旧生成队名有精准迁移；部分已接受是演示历史 | 这仅是原型初始化，不是生产GET接口副作用，不应给真实用户静默创建队伍/已接受记录；既有演示历史不重置 |
| G11 | 统一字段/字典与可解释筛选；`data/mock.js`、`pages`、`matching.js` | 年级、招募状态、别称和部分角色枚举分散；普通skill过滤会包含count=0岗位，role和skill可分别命中两个不同岗位 | 必须采用V1.0完整初始字典并统一别称；Q15确认同岗位组合过滤，Mock值不能限制正式数据 |
| G12 | 团队能力诊断与AI解析；`pages.mine`、`api.analyze` | 诊断仅拼成员技能/剩余岗位；analysis.gaps是角色列表，reason回显need；没有完整的能力缺口解释 | Analysis/Diagnosis的字段已在3.7统一；后端/AI需给真正可展示的缺口和原因，当前属于简化实现 |
| G13 | 步骤编辑和错误恢复；`app.prev/create-form` | 下一步会收集表单，上一步直接改step；当前步未提交修改可能丢失，刷新也无服务端草稿 | 前后步本地草稿保留需补齐；不据此增加服务器草稿箱，是否跨刷新保存未发布草稿Q16 |
| G14 | 异常/加载/权限态；`LoadingState/ErrorState`、各事件处理 | 有组件和局部Toast，但真实查询失败、重试、404/403差异、异步竞争未完整覆盖；raw error.message可能直接展示 | 第8节为对接所需状态；统一可识别错误，不把当前同步成功等同网络验收 |
| G15 | 逐条确认、未读独立；`api.respond`、`message-read.js` | 最新实现已按单ID处理，已读按status/message/positionId序列化；接受后不会批量处理其他请求 | 这是已确认最新规则；生产需真实消息事件版本和并发保证，不重新采用批量撤回或用待处理数作未读 |
| G16 | 可替换统一数据源；`types.d.ts`、`api.publish` | Draft附加category/competitionName/need/analysis会随对象展开残留Team；类型未全部表达这些附加项，私有账号与公开档案在同一对象中 | 正式DTO按白名单序列化；竞赛、队伍、分析分层，不把Mock对象展开当数据库协议 |
| G17 | V1.0比赛/成员/请求数据范围 | 原型没有完整比赛可选资料、joinedAt、processedAt和后端eventVersion | 本稿已补字段及接口；本轮不改代码，正式联调仍需实现 |
| G18 | V1.0岗位总量/剩余/状态与本次名额一致性要求 | 原型仅持有count剩余名额，缺少成员positionId，不能准确还原已招募数 | 使用3.6.1建议口径，迁移与容量规则开发前确认 |
| G19 | V1.0协作/跨校偏好与双向匹配 | 队伍无明确跨校条件，协作是自由文本，个人online只有布尔 | 使用标准协作字典与明确学校条件，按3.6.2双向校验 |

**审查结论：** 九页路由、竖屏交互和两条主闭环已经存在；但仍有 P0 数据展示/诊断/权限/输入来源及真实接口适配缺口。本文不将“原型可演示”表述为“全部P0数据需求已经定稿或后端已经实现”。先处理明确遗漏，再对未定业务作共同确认，不借此新增P1/P2。

## 13. 待前后端共同确认的问题（两类）

### 13.1 开发前必须确认

这些决定影响身份、字段含义、写入规则或匹配有效性，应在前后端按同一数据模型开发前共同确认。**V1.0已经给出的业务范围和完整初始字典不再作为“缺失来源”问题重开；待确认的是最终协议和未细化的业务口径。**

| 编号 | 必须确认的内容 | 在确认前不可擅自作出的决定 |
|---|---|---|
| Q02 | 邮箱认证与保持登录/失效语义、本人身份来源及权限 | 不新增其他登录产品流程；不信任客户端fromId/captainId |
| Q03 | 档案最低必填、多选/单选、未知偏好、collaborationModes对旧online的迁移 | 不复制种子资料，不将未填当同意跨校/线上/邀请 |
| Q04 | V1.0全部初始字典的正式编码、技能/角色自定义表达、旧Mock值映射 | 不把Mock少量选项当正式范围，也不按相似文字自动迁移 |
| Q05 | 队伍人数/时间范围、满编或零招募的发布规则、草稿/招募完成状态转换 | 字典含草稿不等于新建草稿箱；不自动批量处理请求 |
| Q06 | 同名岗位、成员positionId关联、岗位编辑后历史请求名称跟随或快照 | 不以role文本推断岗位或变更已入队角色 |
| Q07 | 比赛资料来源、可选日期精度/资格真实性、人数限制对target的约束 | 六项字段已明确为可选，不能变为强制采集；不凭未知资格声称已符合 |
| Q08 | V1.0建议权重50/20/15/15是否采用，维度计算/舍入、互补事实、必要条件与未知资料处理 | 后端算分、AI理解与解释；不让AI随意给分，不用原型平均分冒充正式算法 |
| Q10 | 同人同岗位待处理防重复的跨申请/邀请方向口径，以及终态后重发规则 | 不恢复原型“同人同队任意岗位都拦截”的过宽规则；不能批量接受/撤回 |
| Q11 | 招募/报名/作品提交三种截止的时区、当天截止时点及相互约束 | 不混用日期、时间和UTC字符串；不擅自把三个截止时间合并 |
| Q12 | 访客与用户的公开档案/队伍访问范围、邀请意愿与公开范围分离 | 不返回第三方登录邮箱/密码 |
| Q13 | “现有成员”的合法来源和确认依据、旧成员joinedAt未知时如何表达 | 不通过任意勾选全站用户直接入队，不伪造加入时间 |
| Q14 | A17.eventVersion→A19.seenVersion→A20.expectedEventVersion的类型/语义及阅读粒度 | 不再用event-1无来源字符串或待处理数当未读；不清除更高消息版本 |
| Q15 | 组合筛选AND/OR、岗位与技能是否同一有效岗位、普通/AI可招募条件 | 不出现展示可招募但所有岗位无效且无解释的结果 |
| Q17 | 本稿字段名、核心成功/失败包装、A12统一保存及单条确认输入 | 技术表达均为建议，不视为后端已实现或已签署协议 |
| Q19 | totalCount+成员关联的唯一来源、派生三字段、关闭/重开容量及旧count迁移 | 不独立存/改总数、已招募、剩余、状态四份；不猜旧成员岗位 |
| Q20 | 以谁的school界定本校、schoolRestrictions、混合团队与协作偏好的双向规则 | 不默认跨校允许，不把混合/线上/线下自由文本作为可靠枚举 |

### 13.2 开发过程中可确认

这些事项不应阻碍核心对象/权限/状态机按共同模型开发，但应在对应联调或验收前完成，不得借机增范围。

| 编号 | 可在开发过程中确认的内容 | 边界 |
|---|---|---|
| Q01 | 已提供V1.0正文的仓库归档位置、修订记录与后续批注对应版本 | 来源已经取得，不再阻塞字典恢复；本轮不另存PRD文件 |
| Q09 | 字符长度、留言提示、文本空态、官网URL显示等具体校验细节 | 不新增其他业务字段；最终校验前后端一致 |
| Q16 | 现有五步表单前后步草稿保留及是否要求未发布内容刷新保留 | 不新增独立草稿箱/页面 |
| Q18 | 测试环境如何初始化演示记录与展示效果 | 正式读取不静默创建团队、成员或已接受记录 |
| Q21 | 可选分页大小、空数据文案、数字展示与重试提示 | 精确总数/未读口径及消息版本不是此类可随意后定的事项 |

后端可自行选择数据库、会话载体、并发与重复防护实现；本稿只要求权限正确、同岗位待处理不重复、接受事务一致及关键异常可解释，不要求特定锁、队列、缓存或全对象版本技术。

## 14. 联调前核对清单与本次交付边界

- [ ] 按第13.1节确认开发前的业务/字段口径；第13.2节事项在对应联调前补齐。
- [ ] 前后端逐项确认第3节必填/默认/类型与公开投影，不把“建议”直接视为签署协议。
- [ ] 确认第9节接口清单（A13已并入A12），核对A17返回eventVersion、A19提交seenVersion及A20返回新版本。
- [ ] 岗位总/已招募/剩余/状态一致；成员joinedAt、请求processedAt和比赛六项可选信息均有统一定义。
- [ ] 所有选项采用V1.0完整初始字典，技能/角色自定义不会被Mock枚举误拦截。
- [ ] 修复或明确接受第12节的P0遗漏/冲突，尤其比赛名展示、已有成员来源、诊断/推荐理由和真实异步适配。
- [ ] 用同一数据集验证申请/邀请前后成员人数、岗位名额、当前状态和未读计数，不依靠不同页面硬编码。
- [ ] 验证拒绝/撤回/取消只影响选中记录；接受只入选中队伍；并发重试不超员、不重复成员。
- [ ] 保留模拟AI标识；展示补充需求已识别条件，未识别/无结果不填充无关队伍。
- [ ] 正式账号初始化、鉴权与公共档案接口不复用Mock的全账户数据和默认个人资料。

本次仅更新`docs/FRONTEND.md`。根目录旧 `FRONTEND.md`、`API.md` 作为历史交接材料保留，不在本轮覆盖；页面、样式、类型、Mock数据、API服务和线上部署均不修改。本文件是完整的数据需求评审稿，尚未共同确认的字段、限制和接口均不构成已确认后端协议。
