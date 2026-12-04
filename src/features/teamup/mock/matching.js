// Deterministic demo intent matching. No model or external API is used.
const categoryTerms={科技创新:['科技创新','科技','科创','创新'],商业创业:['商业创业','商业','商科','创业','电子商务','电商'],设计创意:['设计创意','设计类','创意类','设计比赛','设计大赛'],数据科学:['数据科学','数据类','数据比赛','数据大赛','数据分析大赛']};
const roleTerms={前端开发:['前端开发','前端'],算法开发:['算法开发','算法'],产品设计:['产品设计','UI设计','UI 设计','设计师'],商业策划:['商业策划','商业计划','策划']};
const goalTerms={冲击国奖:['冲击国奖','国奖','冲奖'],积累经验:['积累经验','练手'],作品落地:['作品落地','项目落地']};
const skillTerms={JavaScript:['javascript','js'],Python:['python'],Figma:['figma'],数据分析:['数据分析'],商业分析:['商业分析'],用户研究:['用户研究']};
function extract(text,dictionary){const positive=[],negative=[];for(const [value,aliases] of Object.entries(dictionary)){let pos=false,neg=false;for(const alias of aliases){let start=0;for(;;){const i=text.toLowerCase().indexOf(alias.toLowerCase(),start);if(i<0)break;const prefix=text.slice(Math.max(0,i-12),i);if(/(?:不想|不要|排除|不考虑|不接受|不|非)(?:参加|选择|考虑|做)?\s*$/.test(prefix))neg=true;else pos=true;start=i+alias.length;}}if(pos)positive.push(value);if(neg)negative.push(value);}return {positive,negative};}
export function parseNeed(need='',competitions=[]){const text=need.trim();const roles=extract(text,roleTerms),skills=extract(text,skillTerms),goals=extract(text,goalTerms);let categoryText=text;
// Role and skill names should not accidentally become competition categories.
for(const aliases of [...Object.values(roleTerms),...Object.values(skillTerms)])for(const alias of aliases)categoryText=categoryText.replaceAll(new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'),' ');
if(categoryText.includes('创业'))categoryText=categoryText.replaceAll('创新创业','创业');
const categories=extract(categoryText,categoryTerms);
const named=extract(text,Object.fromEntries(competitions.map(c=>[c.id,[c.name]])));
const time=text.match(/(?:每周|一周|周)(?:可|能|最多|投入|有|以|用|时间|不超过|大约|约|\s)*([0-9]+(?:\.[0-9]+)?)\s*(?:个)?(?:小时|h)/i);
const hours=time?Number(time[1]):null;
const collaborationModes=[];
if(/(?:只|希望|想|需要|偏好)?线上(?:协作|合作|组队)?/.test(text)&&!/(?:不|不要|不接受)线上/.test(text))collaborationModes.push('线上协作');
if(/线下(?:协作|合作|组队|见面)?/.test(text)&&!/(?:不|不要|不接受)线下/.test(text))collaborationModes.push('线下协作');
if(/混合(?:协作|模式)?/.test(text))collaborationModes.push('混合协作');
const labels=[...categories.positive,...categories.negative.map(c=>'排除'+c),...roles.positive,...roles.negative.map(r=>'排除'+r),...skills.positive,...goals.positive,...named.positive.map(id=>competitions.find(c=>c.id===id).name),...(hours!==null?[`每周 ${hours} 小时`]:[]),...collaborationModes];
return {text,categories,roles,skills,goals,named,hours,collaborationModes,labels:[...new Set(labels)],recognized:labels.length>0||skills.negative.length>0||goals.negative.length>0||named.negative.length>0};}
export function eligiblePositions(team,intent){return team.positions.filter(p=>p.count>0&&(!intent.roles.positive.length||intent.roles.positive.includes(p.role))&&!intent.roles.negative.includes(p.role)&&(!intent.skills.positive.length||intent.skills.positive.some(s=>p.skills.includes(s)))&&!p.skills.some(s=>intent.skills.negative.includes(s)));}
export function matchesIntent(team,competition,intent){if(!intent.text)return team.positions.some(p=>p.count>0);if(!intent.recognized)return false;return (!intent.categories.positive.length||intent.categories.positive.includes(competition.category))&&!intent.categories.negative.includes(competition.category)&&(!intent.named.positive.length||intent.named.positive.includes(competition.id))&&!intent.named.negative.includes(competition.id)&&(!intent.goals.positive.length||intent.goals.positive.includes(team.goal))&&!intent.goals.negative.includes(team.goal)&&(intent.hours===null||team.hours<=intent.hours)&&(!intent.collaborationModes.length||intent.collaborationModes.some(m=>team.collaboration.includes(m.replace('协作',''))))&&eligiblePositions(team,intent).length>0;}
