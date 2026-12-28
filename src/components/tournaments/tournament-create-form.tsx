"use client";
import {useState} from "react";
import type {Language} from "@/lib/i18n";
const labels:Record<Language,Record<string,string>>={
en:{create:"Create tournament",community:"Community",choose:"Choose community",titleEn:"Title (English)",titleAr:"Title (Arabic)",descriptionEn:"Description (English)",descriptionAr:"Description (Arabic)",format:"Format",solo:"SOLO — seats",team:"TEAM — teams",capacity:"Capacity",teamSize:"Team size",opens:"Registration opens",closes:"Registration closes",starts:"Starts at",publish:"Publish and open registration",save:"Create",saving:"Saving…",success:"Tournament created.",error:"Could not create tournament."},
ar:{create:"إنشاء بطولة",community:"المجتمع",choose:"اختر المجتمع",titleEn:"العنوان بالإنجليزية",titleAr:"العنوان بالعربية",descriptionEn:"الوصف بالإنجليزية",descriptionAr:"الوصف بالعربية",format:"النمط",solo:"فردي — مقاعد",team:"فرق — عدد الفرق",capacity:"السعة",teamSize:"حجم الفريق",opens:"فتح التسجيل",closes:"إغلاق التسجيل",starts:"موعد البدء",publish:"نشر وفتح التسجيل",save:"إنشاء",saving:"جارٍ الحفظ…",success:"تم إنشاء البطولة.",error:"تعذر إنشاء البطولة."},
hi:{create:"टूर्नामेंट बनाएँ",community:"समुदाय",choose:"समुदाय चुनें",titleEn:"शीर्षक (अंग्रेज़ी)",titleAr:"शीर्षक (अरबी)",descriptionEn:"विवरण (अंग्रेज़ी)",descriptionAr:"विवरण (अरबी)",format:"प्रारूप",solo:"SOLO — सीटें",team:"TEAM — टीमें",capacity:"क्षमता",teamSize:"टीम का आकार",opens:"पंजीकरण शुरू",closes:"पंजीकरण बंद",starts:"शुरू",publish:"प्रकाशित करें",save:"बनाएँ",saving:"सहेजा जा रहा है…",success:"टूर्नामेंट बनाया गया।",error:"टूर्नामेंट नहीं बना।"},
pt:{create:"Criar torneio",community:"Comunidade",choose:"Escolher comunidade",titleEn:"Título (inglês)",titleAr:"Título (árabe)",descriptionEn:"Descrição (inglês)",descriptionAr:"Descrição (árabe)",format:"Formato",solo:"SOLO — vagas",team:"TEAM — equipes",capacity:"Capacidade",teamSize:"Tamanho da equipe",opens:"Abertura",closes:"Encerramento",starts:"Início",publish:"Publicar e abrir inscrições",save:"Criar",saving:"Salvando…",success:"Torneio criado.",error:"Não foi possível criar."},
de:{create:"Turnier erstellen",community:"Community",choose:"Community wählen",titleEn:"Titel (Englisch)",titleAr:"Titel (Arabisch)",descriptionEn:"Beschreibung (Englisch)",descriptionAr:"Beschreibung (Arabisch)",format:"Format",solo:"SOLO — Plätze",team:"TEAM — Teams",capacity:"Kapazität",teamSize:"Teamgröße",opens:"Anmeldung beginnt",closes:"Anmeldung endet",starts:"Beginn",publish:"Veröffentlichen und Anmeldung öffnen",save:"Erstellen",saving:"Speichert…",success:"Turnier erstellt.",error:"Turnier konnte nicht erstellt werden."}
};
export default function TournamentCreateForm({communities,language}:{communities:{slug:string;name:string}[];language:Language}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const t=(key:string)=>labels[language][key]??key;
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setMessage("");
  const form=event.currentTarget,fd=new FormData(form),data=Object.fromEntries(fd.entries());
  data.publish=fd.get("publish")==="on"?"true":"false";
  try{const response=await fetch("/api/admin/tournaments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,publish:data.publish==="true"})});const result=await response.json();if(!response.ok)throw new Error(result.error||t("error"));setMessage(t("success"));form.reset();window.location.reload();}
  catch(e){setMessage(e instanceof Error?e.message:t("error"));}finally{setBusy(false);}
 }
 return <form onSubmit={submit} dir={language==="ar"?"rtl":"ltr"} lang={language} className="tournament-form">
 <h2>{t("create")}</h2><label>{t("community")}<select name="communitySlug" required defaultValue=""><option value="" disabled>{t("choose")}</option>{communities.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
 <div className="fields">{(["titleEn","titleAr","descriptionEn","descriptionAr"] as const).map(key=><label key={key}>{t(key)}{key.startsWith("description")?<textarea name={key} required maxLength={5000}/>:<input name={key} required maxLength={120}/>}</label>)}
 <label>{t("format")}<select name="format" defaultValue="SOLO"><option value="SOLO">{t("solo")}</option><option value="TEAM">{t("team")}</option></select></label>
 <label>{t("capacity")}<input name="capacity" type="number" min="1" required defaultValue="16"/></label><label>{t("teamSize")}<input name="teamSize" type="number" min="2" max="100" placeholder="4"/></label>
 <label>{t("opens")}<input name="registrationOpensAt" type="datetime-local"/></label><label>{t("closes")}<input name="registrationClosesAt" type="datetime-local" required/></label><label>{t("starts")}<input name="startsAt" type="datetime-local" required/></label></div>
 <label className="check"><input type="checkbox" name="publish"/>{t("publish")}</label><button disabled={busy}>{busy?t("saving"):t("save")}</button>{message&&<p role="status">{message}</p>}
 <style jsx>{`.tournament-form{display:grid;gap:12px;padding:18px;border:1px solid #ffffff22;border-radius:12px;background:var(--card);margin-bottom:20px}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}label{display:grid;gap:6px;color:#cbd2df;font-size:12px}input,select,textarea{width:100%;min-width:0;padding:10px;border:1px solid #ffffff33;border-radius:7px;background:#0a0a0c;color:white;font:inherit}textarea{min-height:80px}.check{display:flex;align-items:center;gap:8px}.check input{width:auto}button{padding:12px;border:0;border-radius:7px;background:var(--gold);color:#111;font-weight:800}button:disabled{opacity:.6}`}</style>
 </form>
}
