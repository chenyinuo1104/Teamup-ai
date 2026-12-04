# teamup｜后端 API 需求确认清单

基础路径 `/api/v1`，JSON。以 src/services/api.js 为可替换适配层，页面不读取 Mock 文件。真实实现建议保持当前服务方法签名，可在适配层转为异步调用并统一加载处理。

| 方法与路径 | 请求 | 返回 |
|---|---|---|
| POST /auth/register | email,password | session,user,onboardingRequired |
| POST /auth/login | email,password | session,user |
| POST /auth/logout | 会话 | success |
| GET /me | 会话 | 当前用户（不返回密码） |
| GET /me/profile | 会话 | Profile |
| PUT /me/profile | 完整 Profile | Profile,version |
| GET /teams | q,category,role,skill,goal,cursor | items,nextCursor |
| GET /teams/:id | id | Team,Competition,公开成员档案 |
| POST /teams/analyze | 比赛项目、已有成员、自然语言 | Analysis（已有能力、缺口、建议岗位技能人数） |
| POST /teams | 创建草稿及确认岗位 | Team,Competition |
| PATCH /teams/:id | 信息、岗位、招募状态、version | 更新 Team,version |
| GET /me/teams | created / joined | Team[] |
| POST /matches/teams | profileId,supplement,filters | [{teamId,Match}] |
| POST /teams/:id/diagnosis | teamId | existing,gaps,recommendations |
| POST /teams/:id/matches/talents | teamId | [{userId,公开Profile,Match}] |
| GET /users/:id/profile | userId | 公开 Profile，不含邮箱和密码 |
| POST /requests | type,teamId,positionId,targetId,message,idempotencyKey | Request |
| GET /me/requests | received/sent,type,status,cursor | items,nextCursor |
| POST /requests/:id/respond | status,version,idempotencyKey | Request,Team,updatedPosition |

统一错误对象 `{code,message,fieldErrors?}`；401 未登录、403 无权、404 不存在、409 重复/并发/满额、422 参数错误。以服务端当前会话确定操作者，不信任客户端 fromId/captainId。真实账号切换不作为生产接口。

待后端负责人确认：会话方案、字段长度与技能字典、竞赛录入方式、头像上传方案、档案公开范围、招募截止时区（建议 Asia/Shanghai）、推荐算法与解释字段、请求幂等与事务、分页结构、版本并发协议。当前不调用真实 API 或模型。

## 未读同步需求补充

消息列表需区分业务状态与阅读状态。真实后端应按当前用户保存每条消息事件版本的已读状态，提供四分类未读计数和合计，以及按分类/消息 ID 标记已读的操作；请求接受、拒绝、撤回、失效时向相关另一方产生新事件。可新增 `POST /me/requests/read`（category 或 requestIds + seenVersion），返回分类未读计数，避免用请求状态代替未读状态。现有请求数据字段与业务操作保持兼容；当前原型仅使用本地服务实现。

## 请求操作独立性

响应请求必须按唯一 requestId 操作。拒绝/撤回不得改变其他请求、成员或岗位名额。接受仅更新当前请求与其对应的队伍/岗位；不得自动接受、拒绝、撤回或批量处理其他记录。其他请求单独确认时再次校验剩余名额，避免超员。客户端确认弹层应显示队伍、岗位和相关成员，取消不调用状态变更接口。
