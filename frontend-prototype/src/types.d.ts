export type Role = '前端开发' | '算法开发' | '产品设计' | '商业策划';
export type Category = '科技创新' | '商业创业' | '设计创意' | '数据科学';
export type Goal = '冲击国奖' | '积累经验' | '作品落地';
export type RequestStatus = '待处理' | '已接受' | '已拒绝' | '已撤回' | '已失效';
export interface Skill { name: string; level: '了解' | '熟练' | '精通' }
export interface Profile { name:string;avatar:string;school:string;major:string;grade:string;bio:string;skills:Skill[];tools:string;experience:string;awards:string;portfolio:string;interests:string;category:Category;role:Role;hours:number;goal:Goal;cross:boolean;online:boolean;invitations:boolean }
export interface User { id:string;email:string;password:string;profile:Profile }
export interface Competition { id:string;name:string;category:Category }
export interface Member { userId:string;role:Role }
export interface Position { id:string;role:Role;skills:string[];count:number }
export interface Team { id:string;competitionId:string;captainId:string;name:string;intro:string;idea:string;target:number;goal:Goal;hours:number;collaboration:string;deadline:string;status:'招募中'|'暂停招募'|'已结束';members:Member[];positions:Position[] }
export interface Analysis { demo:true;existing:string[];gaps:Role[];reason:string;positions:Position[] }
export interface Match { demo:true;score:number;dimensions:Record<'技能匹配度'|'时间适配度'|'兴趣匹配度'|'目标一致性',number>;role:Role|'暂无空缺';reason:string;risk:string }
export interface TeamRequest { id:string;type:'application'|'invitation';teamId:string;positionId:string;personId:string;fromId:string;toId:string;message:string;status:RequestStatus;createdAt:string }
export interface Database {version:number;currentUserId:string|null;users:User[];competitions:Competition[];teams:Team[];requests:TeamRequest[];messageReads?:Record<string,Record<string,string>>}
