"use client";
import {useEffect,useState} from "react";
export default function InstallPwa(){
 const [prompt,setPrompt]=useState<any>(null),[done,setDone]=useState(false);
 useEffect(()=>{const onPrompt=(e:Event)=>{e.preventDefault();setPrompt(e)};const onDone=()=>setDone(true);window.addEventListener("beforeinstallprompt",onPrompt);window.addEventListener("appinstalled",onDone);return()=>{window.removeEventListener("beforeinstallprompt",onPrompt);window.removeEventListener("appinstalled",onDone)}},[]);
 async function install(){if(!prompt)return;await prompt.prompt();await prompt.userChoice;setPrompt(null)}
 return <button className="pwa-button" onClick={install} disabled={!prompt||done}>{done?"تم تثبيت نسخة الويب":prompt?"＋ تثبيت نسخة الويب":"تثبيت الويب · غير متاح حالياً"}</button>
}