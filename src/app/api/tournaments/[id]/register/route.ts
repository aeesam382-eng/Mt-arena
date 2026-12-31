import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { canRegisterForTournament, getTournamentRegistrationState } from "@/lib/tournaments/registration-service";
export const dynamic = "force-dynamic";
export async function POST(_: Request,{params}:{params:{id:string}}){
 const user=await getCurrentUser(); if(!user)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401});
 try{
  const result=await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${params.id} FOR UPDATE`;
   const t=await tx.tournament.findUnique({where:{id:params.id},include:{community:true}});
   if(!t)return {error:"NOT_FOUND",status:404};
   if(t.format!=="SOLO")return {error:"TEAM_TOURNAMENT_REQUIRES_TEAM",status:409};
   const member=await tx.communityMember.findUnique({where:{userId_communityId:{userId:user.id,communityId:t.communityId}}});
   if(!member||member.status!=="ACTIVE")return {error:"ACTIVE_COMMUNITY_MEMBERSHIP_REQUIRED",status:403};
   const profile=await tx.playerGameProfile.findUnique({where:{userId_communityId:{userId:user.id,communityId:t.communityId}},select:{id:true,isVerified:true}});
   if(!profile||!profile.isVerified)return {error:"VERIFIED_GAME_PROFILE_REQUIRED",status:403};
   const priorRegistrations=await tx.tournamentEntryMember.findMany({
    where:{userId:user.id,status:"ACCEPTED"},
    select:{entry:{select:{status:true,tournament:{select:{id:true,titleEn:true,startsAt:true,endsAt:true,community:{select:{name:true}}}}}}},
   });
   const scheduleConflicts=priorRegistrations
    .filter(item=>item.entry.status==="REGISTERED"&&item.entry.tournament.id!==t.id)
    .map(item=>item.entry.tournament)
    .filter(other=>t.endsAt?other.startsAt<t.endsAt&&(!other.endsAt||other.endsAt>t.startsAt):other.startsAt.getTime()===t.startsAt.getTime())
    .map(other=>({tournamentId:other.id,title:other.titleEn,communityName:other.community.name,startsAt:other.startsAt.toISOString()}));
   const prior=await tx.tournamentEntryMember.findUnique({where:{tournamentId_userId:{tournamentId:t.id,userId:user.id}},include:{entry:true}});
   const count=await tx.tournamentEntry.count({where:{tournamentId:t.id,status:{in:["PENDING_ROSTER","REGISTERED"]}}});
   const now = new Date();
   const activeReservations = await tx.championReservation.count({where:{targetTournamentId:t.id,status:{in:["RESERVED","CONFIRMED"]},expiresAt:{gt:now}}});
   const input={status:t.status,publishedAt:t.publishedAt,registrationOpensAt:t.registrationOpensAt,registrationClosesAt:t.registrationClosesAt,startsAt:t.startsAt,capacity:t.capacity,registeredEntries:count+activeReservations};
   if(!canRegisterForTournament({tournament:input,existingEntryStatus:prior?.entry.status==="WITHDRAWN"?"WITHDRAWN":prior?.entry.status==="REGISTERED"?"REGISTERED":prior?.entry.status==="PENDING_ROSTER"?"PENDING_ROSTER":null}))return {error:getTournamentRegistrationState(input),status:409};
   if(prior?.entry.status==="WITHDRAWN"){
    const entry=await tx.tournamentEntry.update({where:{id:prior.entryId},data:{status:"REGISTERED"}});
    await tx.tournamentEntryMember.update({where:{id:prior.id},data:{status:"ACCEPTED",role:"CAPTAIN",respondedAt:new Date()}});
    return {entry,scheduleConflicts};
   }
   const entry=await tx.tournamentEntry.create({data:{tournamentId:t.id,status:"REGISTERED"}});
   await tx.tournamentEntryMember.create({data:{entryId:entry.id,tournamentId:t.id,userId:user.id,role:"CAPTAIN",status:"ACCEPTED",respondedAt:new Date()}});
   return {entry,scheduleConflicts};
  },{isolationLevel:"Serializable"});
  if("error" in result)return NextResponse.json({error:result.error},{status:result.status});
  return NextResponse.json({entry:result.entry,scheduleConflicts:result.scheduleConflicts},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"REGISTRATION_CONFLICT"},{status:409});}
}
export async function DELETE(_:Request,{params}:{params:{id:string}}){
 const user=await getCurrentUser();if(!user)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401});
 const result=await prisma.$transaction(async tx=>{
  await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${params.id} FOR UPDATE`;
  const membership=await tx.tournamentEntryMember.findFirst({where:{tournamentId:params.id,userId:user.id,role:"CAPTAIN"},include:{entry:true}});
  if(!membership||membership.entry.status==="WITHDRAWN")return false;
  await tx.tournamentEntry.update({where:{id:membership.entryId},data:{status:"WITHDRAWN"}});
  return true;
 });
 return NextResponse.json({withdrawn:result},{headers:{"Cache-Control":"no-store"}});
}
