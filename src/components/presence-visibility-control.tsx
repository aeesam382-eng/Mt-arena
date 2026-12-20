"use client";
import { useState } from "react";
export default function PresenceVisibilityControl({initialHidden}:{initialHidden:boolean}) {
 const [hidden,setHidden]=useState(initialHidden); const [saving,setSaving]=useState(false); const [error,setError]=useState("");
 async function change(next:boolean){setSaving(true);setError("");try{const r=await fetch("/api/presence/visibility",{method:"PATCH",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({hidePresence:next})});if(!r.ok)throw new Error("تعذر حفظ إعداد الخصوصية.");const data=await r.json() as {hidePresence:boolean};setHidden(data.hidePresence);}catch(e){setError(e instanceof Error?e.message:"تعذر حفظ الإعداد.");}finally{setSaving(false);}}
 return <section aria-label="إعدادات خصوصية الحضور" style={{marginTop:22,padding:16,border:"1px solid #ffffff18",borderRadius:14}}>
 <h2 style={{margin:"0 0 8px",fontSize:16}}>خصوصية الظهور</h2><p style={{margin:"0 0 12px",color:"#9baac0",fontSize:12,lineHeight:1.8}}>عند التفعيل لن يظهر حسابك ضمن المتواجدين الآن. تبقى الإحصاءات التاريخية المجمعة مجهولة الهوية.</p>
 <label style={{display:"flex",alignItems:"center",gap:10,cursor:saving?"wait":"pointer"}}><input type="checkbox" checked={hidden} disabled={saving} onChange={e=>void change(e.target.checked)}/><strong style={{fontSize:13}}>{hidden?"إخفاء ظهوري مفعّل":"إظهار حضوري"}</strong></label>
 {error&&<p role="alert" style={{color:"#ff9b9b",fontSize:12}}>{error}</p>}</section>;
}