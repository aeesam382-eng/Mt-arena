import {AdminShell} from "@/components/admin-shell";
import styles from "../admin.module.css";
import {getRequestLanguage} from "@/lib/request-language";
import {uiCopy} from "@/lib/ui-copy";
import {prisma} from "@/lib/prisma";
import TournamentCreateForm from "@/components/tournaments/tournament-create-form";
import type {Language} from "@/lib/i18n";
export const dynamic="force-dynamic";
const labels:Record<Language,{mode:string;capacity:string;empty:string;draft:string;published:string;open:string;closed:string;running:string;done:string;cancelled:string}>={
en:{mode:"Format",capacity:"Capacity / entries",empty:"No tournaments yet.",draft:"Draft",published:"Published",open:"Registration open",closed:"Registration closed",running:"In progress",done:"Completed",cancelled:"Cancelled"},
ar:{mode:"النمط",capacity:"السعة / المشاركون",empty:"لا توجد بطولات بعد.",draft:"مسودة",published:"منشورة",open:"التسجيل مفتوح",closed:"التسجيل مغلق",running:"جارية",done:"مكتملة",cancelled:"ملغاة"},
hi:{mode:"प्रारूप",capacity:"क्षमता / प्रविष्टियाँ",empty:"अभी कोई टूर्नामेंट नहीं।",draft:"मसौदा",published:"प्रकाशित",open:"पंजीकरण खुला",closed:"पंजीकरण बंद",running:"जारी",done:"पूर्ण",cancelled:"रद्द"},
pt:{mode:"Formato",capacity:"Capacidade / inscrições",empty:"Ainda não há torneios.",draft:"Rascunho",published:"Publicado",open:"Inscrições abertas",closed:"Inscrições encerradas",running:"Em andamento",done:"Concluído",cancelled:"Cancelado"},
de:{mode:"Format",capacity:"Kapazität / Einträge",empty:"Noch keine Turniere.",draft:"Entwurf",published:"Veröffentlicht",open:"Anmeldung offen",closed:"Anmeldung geschlossen",running:"Läuft",done:"Abgeschlossen",cancelled:"Abgesagt"}
};
export default async function TournamentAdminPage(){
 const language=await getRequestLanguage(),t=(key:Parameters<typeof uiCopy>[1])=>uiCopy(language,key),copy=labels[language];
 const [tournaments,communities]=await Promise.all([
 prisma.tournament.findMany({orderBy:{createdAt:"desc"},include:{community:{select:{name:true,slug:true}},_count:{select:{entries:{where:{status:{in:["PENDING_ROSTER","REGISTERED"]}}}}}}}),
 prisma.community.findMany({select:{id:true,slug:true,name:true,isEnabled:true,game:{select:{name:true,isEnabled:true}}},orderBy:{name:"asc"}})
 ]);
 const statusLabel=(status:string)=>({DRAFT:copy.draft,PUBLISHED:copy.published,REGISTRATION_OPEN:copy.open,REGISTRATION_CLOSED:copy.closed,IN_PROGRESS:copy.running,COMPLETED:copy.done,CANCELLED:copy.cancelled}[status]??status);
 return <AdminShell active="tournaments" eyebrow={t("tournamentEyebrow")} title={t("tournamentTitle")} description={t("tournamentDesc")}>
 <TournamentCreateForm communities={communities.map(community=>({id:community.id,slug:community.slug,name:community.name,isEnabled:community.isEnabled,gameName:community.game.name,gameEnabled:community.game.isEnabled}))} language={language}/>
 <section className={styles.toolbar}><div><strong>{t("tournamentList")}</strong><small>{tournaments.length} · {copy.mode}</small></div></section>
 <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{t("tournamentName")}</th><th>{t("tournamentCommunity")}</th><th>{copy.mode}</th><th>{t("tournamentStatus")}</th><th>{copy.capacity}</th><th>{t("tournamentDate")}</th></tr></thead><tbody>
 {tournaments.map(item=><tr key={item.id}><td><strong>{language==="ar"?(item.titleAr??item.titleEn):item.titleEn}</strong></td><td>{item.community.name}</td><td>{item.format}</td><td><span className={`${styles.state} ${item.status==="DRAFT"?styles.draft:item.status==="REGISTRATION_OPEN"?styles.scheduled:styles.pending}`}>{statusLabel(item.status)}</span></td><td>{item._count.entries} / {item.capacity}</td><td>{item.startsAt.toLocaleString(language)}</td></tr>)}
 {tournaments.length===0&&<tr><td colSpan={6}>{copy.empty}</td></tr>}
 </tbody></table></div>
 <section className={styles.twoCols}><article className={styles.panel}><p className={styles.eyebrow}>{t("tournamentChecklist")}</p><h2>{t("beforeRegistration")}</h2><ul>{["tournamentRule1","tournamentRule2","tournamentRule3","tournamentRule4"].map(key=><li key={key}>{t(key as Parameters<typeof uiCopy>[1])}</li>)}</ul></article><article className={styles.panel}><p className={styles.eyebrow}>{t("fairPlay")}</p><h2>{t("fairCompetition")}</h2><p>{t("fairText")}</p></article></section>
 </AdminShell>;
}
