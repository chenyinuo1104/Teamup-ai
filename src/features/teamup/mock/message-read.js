export const messageCategories=['applications','invitations','sentapps','sentinvites'];
export function inMessageCategory(request,userId,category){const incoming=!category.startsWith('sent');const type=category==='applications'||category==='sentapps'?'application':'invitation';return request.type===type&&(incoming?request.toId:request.fromId)===userId;}
// Mark a request as read for the given user (sets fromIsRead or toIsRead to true).
export function markRequestRead(db,userId,request){const r=db.requests.find(x=>x.id===request.id);if(!r)return;if(r.fromId===userId)r.fromIsRead=true;else if(r.toId===userId)r.toIsRead=true;}
// Flip the other side's read flag to false when status changes (new event for the other party).
export function markOtherUnread(db,userId,request){const r=db.requests.find(x=>x.id===request.id);if(!r)return;if(r.fromId===userId)r.toIsRead=false;else if(r.toId===userId)r.fromIsRead=false;}
// Count unread requests per category for the given user.
export function unreadMessageCounts(db,userId){return Object.fromEntries(messageCategories.map(category=>[category,userId?db.requests.filter(r=>{if(!inMessageCategory(r,userId,category))return false;const incoming=r.toId===userId;return incoming?!r.toIsRead:!r.fromIsRead;}).length:0]));}
