import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
import { getTournamentRegistrationState } from "@/lib/tournaments/registration-service";
export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:{id:string}}){
 const user=await getCurrentUser();if(!user)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401});
 let body: unknown;try{body=await request.json()}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400})}
 const data=typeof body==="object"&&body!==null&&!Array.isArray(body)?body as Record<string,unknown>:{};
 const name=typeof data.teamName==="string"?data.teamName.trim():"";if(!name||name.length>48)return NextResponse.json({error:"INVALID_TEAM_NAME"},{status:400});
 try{
  const entry=await prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${params.id} FOR UPDATE`;
   const t=await tx.tournament.findUnique({where:{id:params.id}});
   if(!t||t.format!=="TEAM"||!t.teamSize)throw new Error("INVALID_TOURNAMENT");
   const membership=await tx.communityMember.findUnique({where:{userId_communityId:{userId:user.id,communityId:t.communityId}}});
   if(!membership||membership.status!=="ACTIVE")throw new Error("ACTIVE_COMMUNITY_MEMBERSHIP_REQUIRED");
   const profile=await tx.playerGameProfile.findUnique({where:{userId_communityId:{userId:user.id,communityId:t.communityId}},select:{id:true,isVerified:true}});
   if(!profile||!profile.isVerified)throw new Error("VERIFIED_GAME_PROFILE_REQUIRED");
   const priorRegistrations=await tx.tournamentEntryMember.findMany({
    where:{userId:user.id,status:"ACCEPTED"},
    select:{entry:{select:{status:true,tournament:{select:{id:true,titleEn:true,startsAt:true,endsAt:true,community:{select:{name:true}}}}}}},
   });
   const scheduleConflicts=priorRegistrations
    .filter(item=>item.entry.status==="REGISTERED"&&item.entry.tournament.id!==t.id)
    .map(item=>item.entry.tournament)
    .filter(other=>t.endsAt?other.startsAt<t.endsAt&&(!other.endsAt||other.endsAt>t.startsAt):other.startsAt.getTime()===t.startsAt.getTime())
    .map(other=>({tournamentId:other.id,title:other.titleEn,communityName:other.community.name,startsAt:other.startsAt.toISOString()}));
   const existing=await tx.tournamentEntryMember.findFirst({where:{tournamentId:t.id,userId:user.id},include:{entry:true}});
   if(existing&&existing.entry.status!=="WITHDRAWN")throw new Error("ALREADY_IN_TEAM");
   const used=await tx.tournamentEntry.count({where:{tournamentId:t.id,status:{in:["PENDING_ROSTER","REGISTERED"]}}});
   const activeReservations=await tx.championReservation.count({where:{targetTournamentId:t.id,status:{in:["RESERVED","CONFIRMED"]},expiresAt:{gt:new Date()}}});
   const state=getTournamentRegistrationState({status:t.status,publishedAt:t.publishedAt,registrationOpensAt:t.registrationOpensAt,registrationClosesAt:t.registrationClosesAt,startsAt:t.startsAt,capacity:t.capacity,registeredEntries:used+activeReservations});
   if(state!=="OPEN")throw new Error(state);
   if(existing){await tx.tournamentEntryMember.delete({where:{id:existing.id}});}
   const created=await tx.tournamentEntry.create({data:{tournamentId:t.id,teamName:name,status:"PENDING_ROSTER"}});
   await tx.tournamentEntryMember.create({data:{entryId:created.id,tournamentId:t.id,userId:user.id,role:"CAPTAIN",status:"ACCEPTED",respondedAt:new Date()}});
   const entry=await tx.tournamentEntry.findUniqueOrThrow({where:{id:created.id},include:{members:true}});
   return {entry,scheduleConflicts};
  },{isolationLevel:"Serializable"});
  return NextResponse.json(entry,{status:201,headers:{"Cache-Control":"no-store"}});
 }catch(e){const code=e instanceof Error?e.message:"TEAM_CREATE_FAILED";return NextResponse.json({error:code},{status:code==="INVALID_TOURNAMENT"?404:409});}
}
export async function GET(_:Request,{params}:{params:{id:string}}){
 const user=await getCurrentUser();if(!user)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401});
 const entry=await prisma.tournamentEntry.findFirst({where:{tournamentId:params.id,members:{some:{userId:user.id,status:"ACCEPTED"}}},include:{members:{include:{user:{select:{id:true,displayName:true}}}}}});
 return NextResponse.json({entry},{headers:{"Cache-Control":"no-store"}});
}
