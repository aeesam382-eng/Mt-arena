import { prisma } from "@/lib/prisma";
const ACTIVE_USER={status:"ACTIVE" as const,emailVerifiedAt:{not:null}};
const utcStart=(d:Date)=>new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));
const unique=(ids:string[])=>new Set(ids).size;
export type CommunityMetric={members:number;activeToday:number;activeWeek:number};
export type LobbyMetrics={totalMembers:number;onlineNow:number;activeToday:number;activeWeek:number;communities:Record<string,CommunityMetric>};
async function activityCounts(userIds:string[],today:Date,week:Date,now:Date){
 if(!userIds.length)return {activeToday:0,activeWeek:0};
 const sessions=await prisma.session.findMany({where:{userId:{in:userIds},lastSeenAt:{gte:week,lte:now}},select:{userId:true,lastSeenAt:true}});
 return {activeToday:unique(sessions.filter(s=>s.lastSeenAt!>=today).map(s=>s.userId)),activeWeek:unique(sessions.map(s=>s.userId))};
}
export async function getLobbyMetrics():Promise<LobbyMetrics>{
 const now=new Date(),today=utcStart(now),week=new Date(now.getTime()-7*86400000);
 const [platformMembers,online,todaySessions,weekSessions,communities]=await Promise.all([
 prisma.communityMember.findMany({where:{status:"ACTIVE",user:ACTIVE_USER},select:{userId:true},distinct:["userId"]}),
 prisma.session.findMany({where:{revokedAt:null,expiresAt:{gt:now},lastSeenAt:{gte:new Date(now.getTime()-150000),lte:now},user:{...ACTIVE_USER,hidePresence:false}},select:{userId:true}}),
 prisma.session.findMany({where:{lastSeenAt:{gte:today,lte:now},user:ACTIVE_USER},select:{userId:true}}),
 prisma.session.findMany({where:{lastSeenAt:{gte:week,lte:now},user:ACTIVE_USER},select:{userId:true}}),
 prisma.community.findMany({where:{isEnabled:true,game:{isEnabled:true}},select:{id:true,slug:true,members:{where:{status:"ACTIVE",user:ACTIVE_USER},select:{userId:true}}}})
 ]);
 const result:Record<string,CommunityMetric>={};
 for(const c of communities){const ids=c.members.map(m=>m.userId);const activity=await activityCounts(ids,today,week,now);result[c.slug]={members:unique(ids),...activity};}
 return {totalMembers:platformMembers.length,onlineNow:unique(online.map(s=>s.userId)),activeToday:unique(todaySessions.map(s=>s.userId)),activeWeek:unique(weekSessions.map(s=>s.userId)),communities:result};
}
export async function getCommunityMetrics(communityId:string):Promise<CommunityMetric>{
 const now=new Date(),today=utcStart(now),week=new Date(now.getTime()-7*86400000);
 const members=await prisma.communityMember.findMany({where:{communityId,status:"ACTIVE",user:ACTIVE_USER},select:{userId:true}});
 const ids=members.map(m=>m.userId),activity=await activityCounts(ids,today,week,now);
 return {members:unique(ids),...activity};
}
