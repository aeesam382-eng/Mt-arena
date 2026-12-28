import {NextResponse} from "next/server";
import {getCurrentUser} from "@/lib/auth-session";
import {prisma} from "@/lib/prisma";
export const dynamic="force-dynamic";
export async function GET(){
 const user=await getCurrentUser();if(!user)return NextResponse.json({error:"UNAUTHENTICATED"},{status:401});
 const invitations=await prisma.tournamentEntryMember.findMany({where:{userId:user.id,status:"INVITED"},include:{entry:{include:{tournament:{select:{id:true,titleEn:true,titleAr:true,format:true,teamSize:true,community:{select:{name:true,slug:true}}}},members:{where:{role:"CAPTAIN",status:"ACCEPTED"},include:{user:{select:{displayName:true}}}}}}},orderBy:{createdAt:"desc"}});
 return NextResponse.json({invitations},{headers:{"Cache-Control":"no-store"}});
}
