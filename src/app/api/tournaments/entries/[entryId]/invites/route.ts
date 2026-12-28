import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:{entryId:string}}){
 const user=await getCurrentUser();if(!user)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401});
 let body: unknown;try{body=await request.json()}catch{return NextResponse.json({error:"INVALID_JSON"},{status:400})}
 const data=typeof body==="object"&&body!==null&&!Array.isArray(body)?body as Record<string,unknown>:{};
 const email=typeof data.email==="string"?data.email.trim().toLowerCase():"";
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return NextResponse.json({error:"INVALID_EMAIL"},{status:400});
 try{
  const invite=await prisma.$transaction(async tx=>{
   const initial=await tx.tournamentEntry.findUnique({where:{id:params.entryId},select:{tournamentId:true}});
   if(!initial)throw new Error("ENTRY_NOT_FOUND");
   await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${initial.tournamentId} FOR UPDATE`;
   const entry=await tx.tournamentEntry.findUnique({where:{id:params.entryId},include:{tournament:true,members:true}});
   if(!entry)throw new Error("ENTRY_NOT_FOUND");
   if(!entry.members.some(m=>m.userId===user.id&&m.role==="CAPTAIN"&&m.status==="ACCEPTED"))throw new Error("CAPTAIN_ONLY");
   if(entry.status!=="PENDING_ROSTER")throw new Error("ENTRY_NOT_OPEN");
   const target=await tx.user.findUnique({where:{email},select:{id:true,status:true}});
   if(!target||target.status!=="ACTIVE")throw new Error("MEMBER_NOT_FOUND");
   if(target.id===user.id)throw new Error("CANNOT_INVITE_SELF");
   const pending=entry.members.filter(m=>m.status==="INVITED").length;
   const accepted=entry.members.filter(m=>m.status==="ACCEPTED").length;
   if(accepted+pending>= (entry.tournament.teamSize??0))throw new Error("TEAM_FULL");
   const sameTournament=await tx.tournamentEntryMember.findFirst({where:{tournamentId:entry.tournamentId,userId:target.id,entryId:{not:entry.id},status:{in:["INVITED","ACCEPTED"]}}});
   if(sameTournament)throw new Error("ALREADY_IN_ANOTHER_ENTRY");
   const prior=await tx.tournamentEntryMember.findUnique({where:{tournamentId_userId:{tournamentId:entry.tournamentId,userId:target.id}}});
   if(prior&&prior.entryId===entry.id&&prior.status==="INVITED")throw new Error("INVITE_PENDING");
   if(prior) return tx.tournamentEntryMember.update({where:{id:prior.id},data:{entryId:entry.id,role:"MEMBER",status:"INVITED",respondedAt:null}});
   return tx.tournamentEntryMember.create({data:{entryId:entry.id,tournamentId:entry.tournamentId,userId:target.id,role:"MEMBER",status:"INVITED"}});
  },{isolationLevel:"Serializable"});
  return NextResponse.json({invite:{id:invite.id,status:invite.status,createdAt:invite.createdAt}},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch(e){const code=e instanceof Error?e.message:"INVITE_FAILED";return NextResponse.json({error:code},{status:code==="ENTRY_NOT_FOUND"||code==="MEMBER_NOT_FOUND"?404:code==="CAPTAIN_ONLY"?403:409});}
}
