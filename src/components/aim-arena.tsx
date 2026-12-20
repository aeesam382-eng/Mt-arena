"use client";
import {useEffect,useRef,useState} from "react";
export default function AimArena({lang="en"}:{lang?:"en"|"ar"}){
 const ar=lang==="ar";const [active,setActive]=useState(false),[time,setTime]=useState(30),[hits,setHits]=useState(0),[miss,setMiss]=useState(0),[pos,setPos]=useState({x:50,y:50});
 const timer=useRef<ReturnType<typeof setInterval>|null>(null);
 useEffect(()=>()=>{if(timer.current)clearInterval(timer.current)},[]);
 function start(){if(timer.current)clearInterval(timer.current);setTime(30);setHits(0);setMiss(0);setPos({x:15+Math.random()*70,y:15+Math.random()*70});setActive(true);timer.current=setInterval(()=>setTime(s=>{if(s<=1){if(timer.current)clearInterval(timer.current);timer.current=null;setActive(false);return 0}return s-1}),1000)}
 function hit(){if(!active)return;setHits(v=>v+1);setPos({x:12+Math.random()*76,y:12+Math.random()*76})}
 const accuracy=hits+miss?Math.round(hits/(hits+miss)*100):0;
 return <div className="aim-game"><div className="aim-score"><span>{ar?"الوقت":"TIME"} <b>{time}s</b></span><span>{ar?"النقاط":"SCORE"} <b>{hits*100}</b></span><span>{ar?"الدقة":"ACCURACY"} <b>{accuracy}%</b></span></div><div className="aim-field" onClick={()=>{if(active)setMiss(v=>v+1)}}>{active?<button className="aim-target" style={{left:pos.x+"%",top:pos.y+"%"}} onClick={e=>{e.stopPropagation();hit()}} aria-label={ar?"اضرب الهدف":"Hit target"}/>:<span>{time===0?(ar?"انتهى التحدي":"RUN COMPLETE"):(ar?"مستعد؟ اضغط ابدأ":"READY? PRESS START")}</span>}</div><button className="aim-start" onClick={start}>{active?(ar?"إعادة البدء":"RESTART"):time===0?(ar?"العب مجدداً":"PLAY AGAIN"):(ar?"ابدأ تحدي 30 ثانية":"START 30-SECOND RUN")}</button><small>{ar?"الإصابات":"Hits"} {hits} · {ar?"الإخفاقات":"Misses"} {miss} · {ar?"الخبرة المحفوظة: 0 · تجريبي":"XP saved: 0 · Demo"}</small></div>
}