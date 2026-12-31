"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import type {Language} from "@/lib/i18n";
type Tournament={id:string;titleEn:string;titleAr:string|null;descriptionEn:string;descriptionAr:string|null;format:"SOLO"|"TEAM";capacity:number;teamSize:number|null;startsAt:string;community:{slug:string;name:string};_count:{entries:number}};
type Invite={id:string;entry:{teamName:string|null;tournament:{titleEn:string;titleAr:string|null;community:{name:string;slug:string}};members:{user:{displayName:string}}[]}};
type Entry={id:string;teamName:string|null;members:{id:string;role:string;status:string;user:{displayName:string}}[]};
type UiLanguage="en"|"ar";
const copy:Record<UiLanguage,Record<string,string>>={
en:{title:"Tournaments",subtitle:"Live competitions across MT ARENA communities.",solo:"SOLO",team:"TEAM",capacity:"Capacity",entries:"Entries",starts:"Starts",register:"Register",withdraw:"Withdraw",teamName:"Team name",createTeam:"Create team & reserve slot",inviteEmail:"Invite member by email",sendInvite:"Send invite",invites:"Team invitations",accept:"Accept",decline:"Decline",empty:"No open tournaments right now.",success:"Done.",error:"Action could not be completed.",roster:"Team roster",pending:"Pending",scheduleConflict:"Schedule overlap — registration remains available",details:"View tournament details",totalTournaments:"Tournaments",soloTournaments:"Solo competitions",teamTournaments:"Team competitions",totalEntries:"Total registrations",full:"Full",teamSize:"Team size"},
ar:{title:"البطولات",subtitle:"منافسات عبر مجتمعات MT ARENA.",solo:"فردي",team:"فرق",capacity:"السعة",entries:"الفرق / التسجيلات",starts:"تبدأ",register:"سجّل",withdraw:"انسحب",teamName:"اسم الفريق",createTeam:"إنشاء فريق وحجز مكانه",inviteEmail:"دعوة عضو بالبريد",sendInvite:"إرسال الدعوة",invites:"دعوات الفرق",accept:"قبول",decline:"رفض",empty:"لا توجد بطولات مفتوحة حالياً.",success:"تمت العملية.",error:"تعذر تنفيذ العملية.",roster:"أعضاء الفريق",pending:"قيد الانتظار",scheduleConflict:"تعارض في موعد البطولة — التسجيل ما زال متاحاً",details:"تفاصيل البطولة",totalTournaments:"البطولات",soloTournaments:"بطولات فردية",teamTournaments:"بطولات الفرق",totalEntries:"إجمالي التسجيلات",full:"مكتملة المقاعد",teamSize:"حجم الفريق"},
};
export default function TournamentHub({initialTournaments,language,isLoggedIn}:{initialTournaments:Tournament[];language:Language;isLoggedIn:boolean}){
 const activeLanguage:UiLanguage=language==="ar"?"ar":"en";
 const t=(k:string)=>copy[activeLanguage][k]??k;
 const [tournaments,setTournaments]=useState(initialTournaments),[notice,setNotice]=useState(""),[invitations,setInvitations]=useState<Invite[]>([]),[entries,setEntries]=useState<Record<string,Entry>>({}),[teamNames,setTeamNames]=useState<Record<string,string>>({}),[emails,setEmails]=useState<Record<string,string>>({}),[busy,setBusy]=useState<string|null>(null);
 async function refresh(){
  if(!isLoggedIn)return;
  const [inv, ...teamResponses]=await Promise.all([fetch("/api/tournaments/invites",{cache:"no-store"}),...tournaments.filter(x=>x.format==="TEAM").map(x=>fetch("/api/tournaments/"+x.id+"/teams",{cache:"no-store"}))]);
  if(inv.ok){const d=await inv.json();setInvitations(d.invitations??[]);}
  const next:Record<string,Entry>={};
  for(let i=0;i<teamResponses.length;i++){const res=teamResponses[i];if(res.ok){const d=await res.json();if(d.entry)next[tournaments.filter(x=>x.format==="TEAM")[i].id]=d.entry;}}
  setEntries(next);
 }
 useEffect(()=>{void refresh();},[isLoggedIn,tournaments]);
 async function act(key:string,url:string,method:string,body?:unknown){
  setBusy(key);setNotice("");
  try{const res=await fetch(url,{method,headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined});const data=await res.json();if(!res.ok)throw new Error(data.error??t("error"));setNotice(data.scheduleConflicts?.length?`${t("scheduleConflict")}: ${data.scheduleConflicts.map((item:{communityName:string;title:string})=>`${item.communityName} / ${item.title}`).join(", ")}`:t("success"));if(url.endsWith("/teams")&&data.entry)setEntries(v=>({...v,[key]:data.entry}));await refresh();const fresh=await fetch("/api/tournaments",{cache:"no-store"});if(fresh.ok){const d=await fresh.json();setTournaments(d.tournaments??[]);}}
  catch(e){setNotice(e instanceof Error?e.message:t("error"));}finally{setBusy(null);}
 }
 const totalEntries=tournaments.reduce((sum,item)=>sum+item._count.entries,0);
 const soloCount=tournaments.filter(item=>item.format==="SOLO").length;
 const teamCount=tournaments.filter(item=>item.format==="TEAM").length;

 return <section className="tournament-shell" dir={activeLanguage==="ar"?"rtl":"ltr"} lang={activeLanguage}>
   <header className="tournament-panel">
     <div className="tournament-panel-header"><div>
       <p className="tournament-eyebrow">MT ARENA / COMPETITIVE</p>
       <h1 className="tournament-section-title">{t("title")}</h1>
       <p className="tournament-description">{t("subtitle")}</p>
     </div></div>
     <div className="tournament-panel-body"><div className="tournament-admin-grid">
       <div className="tournament-stat-card"><strong className="tournament-stat-value">{tournaments.length}</strong><span className="tournament-stat-label">{t("totalTournaments")}</span></div>
       <div className="tournament-stat-card"><strong className="tournament-stat-value">{soloCount}</strong><span className="tournament-stat-label">{t("soloTournaments")}</span></div>
       <div className="tournament-stat-card"><strong className="tournament-stat-value">{teamCount}</strong><span className="tournament-stat-label">{t("teamTournaments")}</span></div>
       <div className="tournament-stat-card"><strong className="tournament-stat-value">{totalEntries}</strong><span className="tournament-stat-label">{t("totalEntries")}</span></div>
     </div></div>
   </header>
   {notice&&<p role="status" className="tournament-review-state is-pending">{notice}</p>}
   {isLoggedIn&&invitations.length>0&&<section className="tournament-panel">
     <div className="tournament-panel-header"><h2 className="tournament-section-title">{t("invites")}</h2></div>
     <div className="tournament-panel-body">{invitations.map(inv=><article className="tournament-direction-row" key={inv.id}>
       <span>{activeLanguage==="ar"?(inv.entry.tournament.titleAr??inv.entry.tournament.titleEn):inv.entry.tournament.titleEn}{" · "}{inv.entry.tournament.community.name}</span>
       <button className="tournament-button tournament-button-primary" onClick={()=>void act(inv.id,"/api/tournaments/invites/"+inv.id,"POST",{accept:true})}>{t("accept")}</button>
       <button className="tournament-button tournament-button-secondary" onClick={()=>void act(inv.id,"/api/tournaments/invites/"+inv.id,"POST",{accept:false})}>{t("decline")}</button>
     </article>)}</div>
   </section>}
   <div className="tournament-grid">
     {tournaments.map(item=>{
       const isFull=item._count.entries>=item.capacity;
       const title=activeLanguage==="ar"?(item.titleAr??item.titleEn):item.titleEn;
       return <article className="tournament-card" key={item.id}>
         <div className="tournament-card-header"><div>
           <p className="tournament-eyebrow">{item.community.name}</p>
           <h2 className="tournament-section-title"><Link href={`/tournaments/${item.id}`} aria-label={`${t("details")}: ${title}`}>{title}</Link></h2>
         </div><div className="tournament-direction-row">
           <span className="tournament-badge">{item.format==="SOLO"?t("solo"):t("team")}</span>
           {isFull&&<span className="tournament-badge tournament-badge-full">{t("full")}</span>}
         </div></div>
         <div className="tournament-card-body">
           <p className="tournament-description">{activeLanguage==="ar"?(item.descriptionAr??item.descriptionEn):item.descriptionEn}</p>
           <div className="tournament-stat-card"><span className="tournament-stat-label">{t("capacity")}</span><strong className="tournament-stat-value">{item._count.entries} / {item.capacity}</strong><span className="tournament-stat-label">{t("entries")}</span></div>
           {item.teamSize&&<p className="tournament-muted">{t("teamSize")}: {item.teamSize}</p>}
           <div className="tournament-direction-row"><span className="tournament-muted">{t("starts")}</span><time dateTime={item.startsAt}>{new Date(item.startsAt).toLocaleString(activeLanguage)}</time></div>
           <Link className="tournament-button tournament-button-secondary" href={`/tournaments/${item.id}`}>{t("details")}</Link>
           {isLoggedIn&&item.format==="SOLO"&&<div className="tournament-direction-row">
             <button className="tournament-button tournament-button-primary" disabled={busy===item.id} onClick={()=>void act(item.id,"/api/tournaments/"+item.id+"/register","POST")}>{t("register")}</button>
             <button className="tournament-button tournament-button-secondary" disabled={busy===item.id} onClick={()=>void act(item.id,"/api/tournaments/"+item.id+"/register","DELETE")}>{t("withdraw")}</button>
           </div>}
           {isLoggedIn&&item.format==="TEAM"&&<div className="tournament-form">
             {!entries[item.id]?<>
               <input className="tournament-input" value={teamNames[item.id]??""} onChange={e=>setTeamNames(v=>({...v,[item.id]:e.target.value}))} placeholder={t("teamName")}/>
               <button className="tournament-button tournament-button-primary" disabled={busy===item.id} onClick={()=>void act(item.id,"/api/tournaments/"+item.id+"/teams","POST",{teamName:teamNames[item.id]??""})}>{t("createTeam")}</button>
             </>:<>
               <h3 className="tournament-section-title">{t("roster")}: {entries[item.id].teamName}</h3>
               {entries[item.id].members.map(m=><span key={m.id}>{m.user.displayName} · {m.status==="INVITED"?t("pending"):m.role}</span>)}
               <input className="tournament-input" value={emails[item.id]??""} onChange={e=>setEmails(v=>({...v,[item.id]:e.target.value}))} placeholder={t("inviteEmail")}/>
               <button className="tournament-button tournament-button-secondary" disabled={busy===item.id} onClick={()=>void act(item.id,"/api/tournaments/entries/"+entries[item.id].id+"/invites","POST",{email:emails[item.id]??""})}>{t("sendInvite")}</button>
             </>}
           </div>}
         </div>
       </article>;
     })}
   </div>
   {tournaments.length===0&&<p className="tournament-table-empty">{t("empty")}</p>}
 </section>;
}
