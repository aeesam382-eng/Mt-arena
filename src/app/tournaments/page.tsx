import {getCurrentUser} from "@/lib/auth-session";
import {getRequestLanguage} from "@/lib/request-language";
import {prisma} from "@/lib/prisma";
import TournamentHub from "@/components/tournaments/tournament-hub";
export const dynamic="force-dynamic";
export default async function TournamentsPage(){
 const [language,user,tournaments]=await Promise.all([getRequestLanguage(),getCurrentUser(),prisma.tournament.findMany({
 where:{status:{in:["PUBLISHED","REGISTRATION_OPEN"]},community:{isEnabled:true,game:{isEnabled:true}}},
 orderBy:[{startsAt:"asc"},{createdAt:"desc"}],
 include:{community:{select:{slug:true,name:true}},_count:{select:{entries:{where:{status:{in:["PENDING_ROSTER","REGISTERED"]}}}}}}
 })]);
 const now=Date.now();
 const visible=tournaments.filter(t=>t.status==="REGISTRATION_OPEN"||(t.publishedAt&&t.registrationOpensAt&&now<t.registrationOpensAt.getTime()));
 return <main style={{minHeight:"100vh",background:"#0a0a0c"}}><TournamentHub initialTournaments={visible.map(t=>({...t,startsAt:t.startsAt.toISOString()}))} language={language} isLoggedIn={Boolean(user)}/></main>;
}
