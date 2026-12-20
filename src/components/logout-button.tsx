"use client";
import {useState} from "react";
export default function LogoutButton({lang="en"}:{lang?:"en"|"ar"}) {
 const [busy,setBusy]=useState(false),[error,setError]=useState("");const ar=lang==="ar";
 async function logout(){setBusy(true);setError("");try{const response=await fetch("/api/auth/logout",{method:"POST"});const result=await response.json();if(!response.ok||result.status!=="SIGNED_OUT")throw new Error(result.error||(ar?"تعذر تسجيل الخروج.":"Could not log out."));window.location.assign("/")}catch(caught){setError(caught instanceof Error?caught.message:(ar?"تعذر تسجيل الخروج.":"Could not log out."));setBusy(false)}}
 return <span className="logout-wrap"><button className="logout-button" type="button" onClick={logout} disabled={busy}>{busy?(ar?"جارٍ تسجيل الخروج...":"SIGNING OUT..."):(ar?"تسجيل الخروج":"LOG OUT")}</button>{error&&<span className="logout-error" role="alert">{error}</span>}</span>
}