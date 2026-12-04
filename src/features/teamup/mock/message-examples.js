// Added once when the message center is first opened. Existing records are preserved.
export function addMessageExamples(db){
 if(db.requests.some(r=>r.id.startsWith('demo-message-'))||!['u1','u2','u3'].every(id=>db.users.some(u=>u.id===id))||!['t1','t2'].every(id=>db.teams.some(t=>t.id===id)))return false;
 const captain=db.users.find(u=>u.id==='u1');
 if(!db.users.some(u=>u.id==='demo-message-user'))db.users.push({id:'demo-message-user',email:'demo-member@example.com',password:'123456',profile:{...structuredClone(captain.profile),name:'许知遥',school:'南京大学',major:'工商管理',bio:'参加过校内商业策划比赛，想继续尝试跨专业合作。',role:'商业策划',skills:[{name:'商业分析',level:'熟练'}],tools:'Excel、PowerPoint',hours:8,collaborationModes:['线上协作']}});
 const teamId='demo-message-team';
 if(!db.teams.some(t=>t.id===teamId))db.teams.push({id:teamId,competition:{name:'中国国际大学生创新大赛',category:'科技创新'},name:'知行 · 校园服务',intro:'面向校园活动的信息整理与协作工具。',idea:'整合校园活动信息，帮助同学安排参赛与协作时间。',captainId:'u1',target:5,goal:'积累经验',hours:8,collaboration:'线上协作',deadline:'2027-06-30',status:'招募中',members:[{userId:'u1',role:'产品设计'},{userId:'demo-message-user',role:'商业策划'}],positions:[{id:'demo-position-algorithm',role:'算法开发',skills:['Python'],totalCount:1,count:1},{id:'demo-position-frontend',role:'前端开发',skills:['JavaScript'],totalCount:2,count:2},{id:'demo-position-business',role:'商业策划',skills:['商业分析'],totalCount:1,count:0}]});
 const rows=[
 ['1','application',teamId,'demo-position-algorithm','u2','u2','u1','我会使用 Python，做过数据处理项目，每周可以投入 10 小时，想申请算法开发岗位。','待处理', '2026-11-27T01:20:00Z', true, false],
 ['2','application',teamId,'demo-position-frontend','u3','u3','u1','做过校园网站，希望参与前端开发。','已拒绝','2026-11-26T08:10:00Z', false, true],
 ['3','invitation','t1','p1','u1','u2','u1','想邀请你负责产品设计和用户访谈，每周线上讨论一次，方便一起参加吗？','待处理','2026-11-27T01:35:00Z', true, false],
 ['4','invitation','t2','p4','u1','u3','u1','我们需要一位熟悉 Figma 的同学参与文创产品设计，想邀请你加入。','已拒绝','2026-11-25T06:30:00Z', false, true],
 ['5','application','t2','p4','u1','u1','u3','我擅长 Figma 和用户研究，对非遗文创方向感兴趣，每周可投入 12 小时。','待处理','2026-11-27T01:10:00Z', true, false],
 ['6','application','t1','p1','u1','u1','u2','希望参与产品设计，时间安排需要再确认一下。','已撤回','2026-11-24T09:00:00Z', true, false],
 ['7','invitation',teamId,'demo-position-frontend','u3','u1','u3','看过你的前端项目，想邀请你一起开发校园服务工具，每周投入 8 小时。','待处理','2026-11-27T01:45:00Z', true, false],
 ['8','invitation',teamId,'demo-position-business','demo-message-user','u1','demo-message-user','想邀请你负责需求调研和商业策划。','已接受','2026-11-23T02:00:00Z', false, true],
 ['9','invitation',teamId,'demo-position-frontend','u2','u1','u2','想邀请你参与前端开发，方便的话可以看一下项目介绍。','已失效','2026-11-22T07:00:00Z', true, false]
 ];
 for(const [id,type,teamId,positionId,personId,fromId,toId,message,status,createdAt,fromIsRead,toIsRead] of rows){
  const team=db.teams.find(t=>t.id===teamId),position=team.positions.find(p=>p.id===positionId);
  if(!position)continue;
  // If the visitor has already filled or closed an existing team, examples reflect that state.
  const unavailable=team.status!=='招募中'||position.count<1||team.members.length>=team.target||team.members.some(m=>m.userId===personId)||db.requests.some(r=>r.teamId===teamId&&r.personId===personId&&r.status==='待处理');
  db.requests.push({id:'demo-message-'+id,type,teamId,positionId,personId,fromId,toId,message,status:status==='待处理'&&unavailable?'已失效':status,createdAt,fromIsRead,toIsRead});
 }
 return true;
}
