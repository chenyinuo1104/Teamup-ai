import {api} from '../services/api.js';
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const SkillTag=s=>`<span class="tag">${esc(typeof s==='object'?s.name+' · '+s.level:s)}</span>`;
export const RoleTag=s=>`<span class="tag role">${esc(s)}</span>`;
export const StatusTag=s=>`<span class="status">${esc(s)}</span>`;
export const EmptyState=(s='暂无相关内容')=>`<div class="empty"><h3>${esc(s)}</h3></div>`;
export const LoadingState=(message='正在解析招募需求…')=>`<div class="empty" role="status">${esc(message)}</div>`;
export const ErrorState=s=>`<div class="empty">${esc(s)} <button data-action="retry">重试</button></div>`;
export const MatchScore=m=>`<div class="match"><strong>${m.score}<small>% 综合匹配度</small></strong><div class="dimensions">${Object.entries(m.dimensions).map(([k,v])=>`<label>${k}<b>${v}%</b><progress max="100" value="${v}"></progress></label>`).join('')}</div></div>`;
export const MatchReason=(m,team,user,need='')=>{
 const positions=(team?.positions||[]).filter(p=>p.count>0&&p.role===m.role);
 const userSkills=user?.profile.skills.map(s=>s.name)||[];
 const overlap=p=>p.skills.filter(s=>userSkills.includes(s));
 const position=positions.sort((a,b)=>overlap(b).length/Math.max(1,b.skills.length)-overlap(a).length/Math.max(1,a.skills.length))[0];
 const row=(label,value)=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
 return `<div class="ai-reason"><span class="eyebrow">AI 匹配 · 模拟结果</span><dl class="match-facts">${row('推荐岗位',m.role)}${row('岗位要求',position?.skills.join('、')||'暂无空缺岗位')}${row('符合的技能',position?(overlap(position).join('、')||'尚无匹配技能'):'暂无')}${need?row('补充需求',need):''}${row('需确认',m.risk)}</dl></div>`;
};
export const TeamCard=(t,m,need='')=>{
 const db=api.read(),c=db.competitions.find(c=>c.id===t.competitionId);
 const memberRoles=[...new Set(t.members.map(member=>member.role))];

 const positions=t.positions.filter(p=>p.count>0);
 return `<article class="card team-card"><div class="row">${RoleTag(c.category)}${StatusTag(t.status)}</div><p class="muted competition">${esc(c.name)}</p><h3><a href="#/teams/${t.id}">${esc(t.name)}</a></h3><p class="description">${esc(t.intro)}</p><section class="team-existing"><h4>已有角色</h4><div class="tags">${memberRoles.map(RoleTag).join('')||'<span class="muted">暂无成员</span>'}</div></section><section class="team-recruiting"><h4>正在招募</h4>${positions.length?positions.map(p=>`<div class="recruit-row"><div class="row">${RoleTag(p.role)}<span class="vacancy">剩余 ${p.count} 人</span></div><div class="recruit-skills"><span>技能要求</span><div class="tags">${p.skills.map(SkillTag).join('')||'<span class="muted">未填写</span>'}</div></div></div>`).join(''):'<p class="muted">暂无空缺岗位</p>'}</section>${m?MatchScore(m)+MatchReason(m,t,api.user(),need):''}<footer><span>${t.members.length} / ${t.target} 人 <i>·</i> ${esc(t.goal)}</span><a class="text-link" href="#/teams/${t.id}">查看队伍</a></footer></article>`;
};
export const TalentCard=(u,t)=>{const m=api.match(t,u);return `<article class="card"><div class="person"><span class="avatar">${esc(u.profile.name[0])}</span><div><h3>${esc(u.profile.name)}</h3><p class="muted">${esc(u.profile.school)} · ${esc(u.profile.grade)}</p></div></div><div class="tags">${u.profile.skills.map(SkillTag).join('')}</div>${MatchScore(m)}${MatchReason(m,t,u)}<a class="button secondary" href="#/talent/${u.id}">查看档案</a></article>`;};
export const ProfileView=p=>`<div class="profile-head"><span class="avatar big">${p.avatar?`<img alt="头像" src="${esc(p.avatar)}">`:esc(p.name[0])}</span><div><h2>${esc(p.name)}</h2><p>${esc(p.school)} · ${esc(p.major)} · ${esc(p.grade)}</p><p class="muted">${esc(p.bio)}</p></div></div><div class="detail-grid"><section><h3>能力与工具</h3><div class="tags">${p.skills.map(SkillTag).join('')}</div><p>擅长工具：${esc(p.tools)}</p><h3>参赛经历</h3><p>${esc(p.experience)||'未填写'}</p><h3>获奖经历</h3><p>${esc(p.awards)||'未填写'}</p><h3>作品集</h3>${/^https?:\/\//.test(p.portfolio)?`<a class="text-link" href="${esc(p.portfolio)}" target="_blank" rel="noopener">查看作品集</a>`:'未填写'}</section><section><h3>参赛意向</h3><p>感兴趣的比赛：${esc(p.interests)}</p><p>比赛类别：${esc(p.category)}</p><p>意向角色：${esc(p.role)}</p><p>每周可投入 ${esc(p.hours)} 小时</p><p>参赛目标：${esc(p.goal)}</p><p>跨校组队：${p.cross?'接受':'不接受'} · 线上协作：${p.online?'接受':'不接受'}</p><p>接收邀请：${p.invitations?'愿意':'暂不接收'}</p></section></div>`;
export const PositionCard=p=>`<div class="position"><div><h3>${esc(p.role)}</h3><div class="tags">${p.skills.map(SkillTag).join('')}</div></div><strong>剩余 ${p.count} 人</strong></div>`;
export const RequestDialog=(type,teams,userId)=>`<form id="request-form"><div class="row"><h2>${type==='application'?'申请加入队伍':'邀请组队'}</h2><button type="button" data-action="close" class="icon" aria-label="关闭">×</button></div><input type="hidden" name="type" value="${type}"><input type="hidden" name="targetId" value="${esc(userId)}"><label>队伍<select name="teamId" id="request-team">${teams.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')}</select></label><label>招募岗位<select name="positionId" id="request-position"></select></label><label>${type==='application'?'申请':'邀请'}留言<textarea name="message" required placeholder="${type==='application'?'例如：我会使用 Figma，每周可投入 10 小时。':'例如：想邀请你负责产品设计，每周讨论一次。'}" maxlength="1000"></textarea></label><p class="muted">${type==='application'?'申请通过后加入队伍。':'对方接受邀请后加入队伍。'}确认时岗位仍需有剩余名额。</p><button class="primary">${type==='application'?'提交申请':'发送邀请'}</button></form>`;

export const RequestConfirmDialog=(request,team,person,status)=>{
 const application=request.type==='application';
 const action=status==='已撤回'?'撤回':status==='已拒绝'?'拒绝':application?'通过':'接受';
 const object=application?'申请':'邀请';
 const position=team.positions.find(p=>p.id===request.positionId);
 return `<div class="row"><h2>${action}这条${object}？</h2><button class="icon" type="button" data-action="close" aria-label="关闭">×</button></div><dl class="match-facts"><div><dt>队伍</dt><dd>${esc(team.name)}</dd></div><div><dt>岗位</dt><dd>${esc(position?.role||'岗位已调整')}</dd></div><div><dt>相关成员</dt><dd>${esc(person.profile.name)}</dd></div></dl><p class="muted confirm-consequence">${status==='已接受'?(application?'通过后，该申请人将加入这支队伍。':'接受后，你将加入这支队伍。'):'仅处理这条'+object+'。'}其他申请和邀请不会一并处理。</p><div class="actions"><button class="secondary" data-action="close">取消</button><button class="primary" data-action="confirm-respond" data-id="${esc(request.id)}" data-value="${esc(status)}">确认${action}</button></div>`;
};
