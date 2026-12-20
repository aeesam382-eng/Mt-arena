"use client";
import {useEffect,useState} from "react";
type InstallPromptEvent = Event & {
 prompt: () => Promise<void>;
 userChoice: Promise<{outcome:"accepted"|"dismissed";platform:string}>;
};
export default function InstallPwa({lang="en"}:{lang?:"en"|"ar"}){
 const [prompt,setPrompt]=useState<InstallPromptEvent|null>(null),[done,setDone]=useState(false),ar=lang==="ar";
 useEffect(()=>{const onPrompt=(event:Event)=>{event.preventDefault();setPrompt(event as InstallPromptEvent)};const onDone=()=>setDone(true);window.addEventListener("beforeinstallprompt",onPrompt);window.addEventListener("appinstalled",onDone);return()=>{window.removeEventListener("beforeinstallprompt",onPrompt);window.removeEventListener("appinstalled",onDone)}},[]);
 async function install(){if(!prompt)return;await prompt.prompt();await prompt.userChoice;setPrompt(null)}
 return <button className="pwa-button" onClick={install} disabled={!prompt||done}>{done?(ar?"تم تثبيت نسخة الويب":"WEB APP INSTALLED"):prompt?(ar?"＋ تثبيت نسخة الويب":"＋ INSTALL WEB APP"):(ar?"تثبيت الويب · غير متاح حالياً":"WEB INSTALL · NOT AVAILABLE")}</button>
}