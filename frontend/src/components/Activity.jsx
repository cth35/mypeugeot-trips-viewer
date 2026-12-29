import {useEffect,useState} from "react";
import {getStats,getTrips} from "../api";
import {fmt,iso,dateLabel,yearGrid,metrics,bounds} from "./analysis";

const options=[
  ["distance_km","Distance","km",30],["trip_count","Trajets","trajets",2],
  ["duration_min","Durée","min",40],["cost","Coût","€",3]
];
const weekdays=["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"];
const months=Array.from({length:12},(_,i)=>new Date(2020,i,1).toLocaleString("fr-FR",{month:"long"}));

export default function Activity({vin,refresh,onTrip}){
  const today=iso(new Date());
  const [year,setYear]=useState(+today.slice(0,4));
  const [selected,select]=useState(today);
  const [metric,setMetric]=useState(0);
  const [rows,setRows]=useState([]);
  const [trips,setTrips]=useState([]);
  const [error,setError]=useState(false);
  const [field,label,unit,step]=options[metric];
  const grid=yearGrid(year);
  const month=Number(selected.slice(5,7))-1;
  useEffect(()=>{
    let live=true;
    setError(false);
    setRows(null);
    getStats({vin,period:"day",...bounds(year+"-01-01",year+"-12-31")})
      .then(data=>{
        if(!live)return;
        setRows(data);
        select(data.at(-1)?.period || (year===+today.slice(0,4)?today:year+"-01-01"));
      }).catch(()=>{if(live)setError(true)});
    return ()=>{live=false};
  },[year,vin,refresh,today]);
  const byDay=new Map(rows?.map(b=>[b.period,b]));
  const chosen=byDay.get(selected);
  useEffect(()=>{
    if(!chosen){setTrips([]);return}
    let live=true;
    setTrips(null);
    getTrips({vin,...bounds(selected,selected),limit:chosen.trip_count})
      .then(data=>{if(live)setTrips(data)}).catch(()=>{if(live)setTrips(false)});
    return ()=>{live=false};
  },[selected,chosen,vin,refresh]);

  const [count,km,, ,cost]=metrics(rows||[]);
  function cell({key,weekday,week},compact){
    const value=byDay.get(key)?.[field]||0;
    const hint=dateLabel(key)+" · "+fmt(value,2)+" "+unit;
    const level=Math.min(4,Math.ceil(value/step));
    return <button key={key} type="button" title={hint} aria-label={hint} aria-pressed={key===selected}
      disabled={key>today && !value} onClick={()=>select(key)} className={"heat-cell heat"+level}
      style={compact?{gridColumn:weekday+1}:{gridColumn:week+2,gridRow:weekday+2}}>
      {compact && Number(key.slice(8))}
    </button>;
  }
  return <>
    <div className="tiles">
      <div>Distance annuelle<b>{fmt(km)} km</b></div>
      <div>Jours de conduite<b>{rows?.length||0} jours</b></div>
      <div>Trajets<b>{fmt(count)}</b></div>
      <div>Coût du carburant<b>{fmt(cost,2)} €</b></div>
    </div>
    <section className="box">
      <div className="vrow"><h2>Calendrier d’activité</h2>
        <div className="vcontrols">
          <select aria-label="Indicateur" value={metric} onChange={e=>setMetric(+e.target.value)}>
            {options.map(([,name,u],i)=><option value={i} key={name}>{name} ({u})</option>)}
          </select>
          <select aria-label="Année" value={year} onChange={e=>setYear(+e.target.value)}>
            {Array.from({length:+today.slice(0,4)-1969},(_,i)=><option key={i}>{+today.slice(0,4)-i}</option>)}
          </select>
        </div>
      </div>
      {error?<p role="alert">Lecture du calendrier impossible.</p>:!rows?<p>Chargement…</p>:<>
        <div className="heat-year" style={{gridTemplateColumns:"30px repeat("+(grid.at(-1).week+1)+",1fr)"}}>
          {grid.filter(d=>d.key.endsWith("-01")).map(({week,key},i)=>
            <small key={key} style={{gridRow:1,gridColumn:(week+2)+" / span 3"}}>{months[i].slice(0,3)}</small>)}
          {weekdays.map((d,i)=><small key={d} style={{gridColumn:1,gridRow:i+2}}>{i%2?"":d}</small>)}
          {grid.map(d=>cell(d,false))}
        </div>
        <div className="heat-mobile">
          <select aria-label="Mois d’activité" value={month}
            onChange={e=>select(year+"-"+String(+e.target.value+1).padStart(2,"0")+"-01")}>
            {months.map((m,i)=><option key={m} value={i}>{m}</option>)}
          </select>
          <div className="heat-month">
            {weekdays.map(d=><small key={d}>{d}</small>)}
            {grid.filter(d=>Number(d.key.slice(5,7))===month+1).map(d=>cell(d,true))}
          </div>
        </div>
        <div className="vlegend">{label} · 0 {[0,1,2,3,4].map(n=><i key={n} className={"heat"+n}/>)} &gt; {3*step} {unit}</div>
      </>}
    </section>
    {rows && !error && <section className="box">
      <div className="vrow"><h2>{dateLabel(selected)}</h2>
        {chosen && <small>{fmt(chosen.distance_km,1)} km · {fmt(chosen.duration_min)} min · {fmt(chosen.cost,2)} €</small>}
      </div>
      {trips===false?<p role="alert">Lecture des trajets impossible.</p>:!trips?<p>Chargement…</p>:
        !trips.length?<p>Aucun trajet ce jour.</p>:trips.map(t=>
          <button key={t.id} className="vrow day-trip" onClick={()=>onTrip(t)}>
            <span>{t.start_date.slice(11,16)} UTC · {t.start_city||"Départ"} → {t.end_city||"Arrivée"}</span>
            <span>{fmt(t.distance_km,1)} km · Voir sur la carte ›</span>
          </button>)}
    </section>}
  </>;
}
