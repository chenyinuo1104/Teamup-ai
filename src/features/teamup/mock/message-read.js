export const messageCategories=['applications','invitations','sentapps','sentinvites'];
export function inMessageCategory(request,userId,category){const incoming=!category.startsWith('sent');const type=category==='applications'||category==='sentapps'?'application':'invitation';return request.type===type&&(incoming?request.toId:request.fromId)===userId;}
// Track the last viewed version of each record per account, independently of its business status.
export const messageRevision=request=>JSON.stringify([request.eventVersion||1,request.status,request.message,request.positionId]);
export function markRequestRead(db,userId,request){db.messageReads??={};db.messageReads[userId]??={};db.messageReads[userId][request.id]=messageRevision(request);}
export function unreadMessageCounts(db,userId){return Object.fromEntries(messageCategories.map(category=>[category,userId?db.requests.filter(r=>inMessageCategory(r,userId,category)&&db.messageReads?.[userId]?.[r.id]!==messageRevision(r)).length:0]));}
