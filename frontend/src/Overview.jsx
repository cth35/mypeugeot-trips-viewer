import {Gauge, Fuel, Wrench, Route, Check, X, ChevronRight, ChevronLeft} from "lucide-react";
const date = value => new Date(value).toLocaleString("fr-FR",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
const value = (n,u) => n == null || n < 0 ? "—" : Math.round(n).toLocaleString("fr-FR")+" "+u;
const model = import.meta.env.VITE_VEHICLE_NAME || "Mon véhicule";
const details = import.meta.env.VITE_VEHICLE_DETAILS || "";
const picture = import.meta.env.VITE_VEHICLE_IMAGE || "";
const image = /^vehicle-local[.](png|jpg|webp)$/i.test(picture) ? "/" + picture : "/vehicle.svg";

export function Hero({vehicle:v,imports,go,multi}){
  const last=imports[0];
  const metrics=[
    [Gauge,"Kilométrage",value(v?.mileage,"km")],
    [Route,"Autonomie",value(v?.fuelAutonomy,"km")],
    [Fuel,"Carburant",value(v?.fuelLevel,"%")],
    [Wrench,"Révision",v?.maintenancePassed?"Dépassée":value(v?.distanceToNextMaintenance,"km")]
  ];
  return <section className="hero box">
    <div className="heroTitle"><h1>{multi ? "Véhicule · "+(v?.vin?.slice(-6) || "—") : model}</h1>
    <p>{[!multi && details, v && "Dernier trajet le "+date(v.date)].filter(Boolean).join(" · ")}</p></div>
    {!multi && <img className="car" src={image} alt="" onError={e=>{if(image!=="/vehicle.svg" && e.currentTarget.getAttribute("src")===image) e.currentTarget.src="/vehicle.svg"}}/>}
    <div className="metrics">{metrics.map(([Icon,title,n],i)=><div key={title}>
      <span><Icon size={18}/>{title}</span><strong>{n}</strong>
      {i===2 && v?.fuelLevel!=null && <progress max="100" value={v.fuelLevel}/>}
      {i===3 && v?.daysUntilNextMaintenance!=null && <small>{v.daysUntilNextMaintenance} jours</small>}
    </div>)}</div>
    {v?.alertCount>0 && <p className="text-amber-400">{v.alertCount} alerte(s) au dernier trajet</p>}
    <button className="latest" onClick={go}>{last ? <><Badge error={last.failed}/>Dernier import · {date(last.date)} · {last.failed?"Échec":last.added===0?"Aucun nouveau trajet":"+"+last.added+(last.added===1?" trajet":" trajets")}</> : v?"Réimporter le .myp pour compléter les données":"Importer un premier fichier .myp"}<ChevronRight size={16}/></button>
  </section>
}
function Badge({error}){
  return <span className={error?"badge fail":"badge"}>{error?<X size={14}/>:<Check size={14}/>}</span>
}
export function History({rows,go}){
  return <section className="box history">
    <div className="row"><h2>Historique des imports</h2>{go&&<button onClick={go}>Tout voir ›</button>}</div>
    {!rows.length && <p>Aucun import enregistré depuis la v2.</p>}
    {rows.slice(0,go?3:100).map(r=><div className="entry" key={r.id}>
      <Badge error={r.failed}/><div>{date(r.date)}<small>{r.source}{!r.failed && " · "+r.skipped+" ignorés"+(r.enriched?" · "+r.enriched+(r.enriched===1?" complété":" complétés"):"")}</small></div>
      <b>{r.failed?"Échec":"+"+r.added+" trajet"+(r.added>1?"s":"")}</b>
    </div>)}
  </section>
}
export function Month({month,setMonth}){
  const shift=n=>setMonth(new Date(month.getFullYear(),month.getMonth()+n,1));
  return <div className="row month"><h2>Bilan du mois</h2><div>
    <button aria-label="Mois précédent" onClick={()=>shift(-1)}><ChevronLeft size={18}/></button>
    <label className="calendar">{month.toLocaleDateString("fr-FR",{month:"long",year:"numeric"})}<input aria-label="Mois" type="month" value={month.getFullYear()+"-"+String(month.getMonth()+1).padStart(2,"0")} onChange={e=>{if(e.target.value)setMonth(new Date(e.target.value+"-01T12:00:00"))}}/></label>
    <button aria-label="Mois suivant" onClick={()=>shift(1)}><ChevronRight size={18}/></button>
  </div></div>
}
