import { NextRequest,NextResponse } from "next/server";
import { adminApiAuthorization } from "@/lib/admin-authorization";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest){
 const denied=await adminApiAuthorization();if(denied)return denied;
 let body: Record<string, unknown>;
 try {
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16000) return NextResponse.json({ error: "REQUEST_TOO_LARGE" }, { status: 413 });
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  body = parsed as Record<string, unknown>;
 } catch {
  return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
 }
 const communityId=typeof body.communityId==="string"?body.communityId:"";
 const titleEn=typeof body.titleEn==="string"?body.titleEn.trim():"";
 const titleAr=typeof body.titleAr==="string"?body.titleAr.trim():"";
 const descriptionEn=typeof body.descriptionEn==="string"?body.descriptionEn.trim():"";
 const descriptionAr=typeof body.descriptionAr==="string"?body.descriptionAr.trim():"";
 const format=body.format==="TEAM"?"TEAM":body.format==="SOLO"?"SOLO":null;
 const capacity=Number(body.capacity),teamSize=body.teamSize===""||body.teamSize==null?null:Number(body.teamSize);
 const opens=body.registrationOpensAt?new Date(String(body.registrationOpensAt)):null;
 const closes=new Date(String(body.registrationClosesAt)),starts=new Date(String(body.startsAt));
 const publish=body.publish===true;
 if(!communityId||!titleEn||!titleAr||!descriptionEn||!descriptionAr||!format||!Number.isInteger(capacity)||capacity<1||(format==="TEAM"&&(teamSize===null||!Number.isInteger(teamSize)||teamSize<2))||(format==="SOLO"&&teamSize!==null)||!Number.isFinite(closes.getTime())||!Number.isFinite(starts.getTime())||(opens&&!Number.isFinite(opens.getTime()))||(opens&&opens>=closes)||closes>=starts)return NextResponse.json({error:"INVALID_TOURNAMENT"},{status:400});
 const community=await prisma.community.findUnique({where:{id:communityId},select:{id:true,isEnabled:true,game:{select:{isEnabled:true}}}});
 if(!community)return NextResponse.json({error:"COMMUNITY_UNAVAILABLE"},{status:404});
 if(publish&&(!community.isEnabled||!community.game.isEnabled))return NextResponse.json({error:"COMMUNITY_NOT_ACTIVE_FOR_PUBLICATION"},{status:409});
 const actor=await getCurrentUser();if(!actor)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401});
 const tournament=await prisma.tournament.create({data:{communityId:community.id,createdById:actor.id,titleEn,titleAr,descriptionEn,descriptionAr,format,capacity,teamSize,registrationOpensAt:opens,registrationClosesAt:closes,startsAt:starts,status:publish?"REGISTRATION_OPEN":"DRAFT",publishedAt:publish?new Date():null}});
 return NextResponse.json({tournament},{status:201,headers:{"Cache-Control":"no-store"}});
}
