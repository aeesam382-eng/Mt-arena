"use client";
import {useState} from "react";
import {useLanguage} from "@/components/i18n/language-provider";
import type {Language} from "@/lib/i18n";
const messages:Record<Language,{logout:string;busy:string;error:string}> = {
 en:{logout:"LOG OUT",busy:"SIGNING OUT...",error:"Could not log out."},
 ar:{logout:"تسجيل الخروج",busy:"جارٍ تسجيل الخروج...",error:"تعذر تسجيل الخروج."},
 hi:{logout:"लॉग आउट",busy:"लॉग आउट हो रहा है...",error:"लॉग आउट नहीं हो सका।"},
 pt:{logout:"SAIR",busy:"A SAIR...",error:"Não foi possível terminar a sessão."},
 de:{logout:"ABMELDEN",busy:"ABMELDUNG...",error:"Abmelden nicht möglich."}
};
export default function LogoutButton() {
 const {language}=useLanguage();const t=messages[language];
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function logout(){setBusy(true);setError("");try{const response=await fetch("/api/auth/logout",{method:"POST"});const result=await response.json();if(!response.ok||result.status!=="SIGNED_OUT")throw new Error(result.error||t.error);window.location.assign("/");}catch(caught){setError(caught instanceof Error?caught.message:t.error);setBusy(false);}}
 return <span className="logout-wrap"><button className="logout-button" type="button" onClick={logout} disabled={busy}>{busy?t.busy:t.logout}</button>{error&&<span className="logout-error" role="alert">{error}</span>}</span>;
}
