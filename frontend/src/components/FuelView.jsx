import {useState,useEffect} from "react";
import {AreaChart,Area,XAxis,YAxis,Tooltip,ResponsiveContainer,CartesianGrid} from "recharts";
import {Settings} from "lucide-react";
import {fuelRequest} from "../api";
import {dateLabel,fmt,iso} from "./analysis";

function LevelDot({cx,cy,payload}){
  return <circle cx={cx} cy={cy} r={payload.fill?5:1.6} fill={payload.fill?"#6ce9c3":"#ffbd42"}/>;
}

export default function FuelView({vin}){
  const [month,setMonth]=useState(iso(new Date()).slice(0,7));
  const [data,setData]=useState(null);
  const [edit,setEdit]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [revision,reload]=useState(0);
  useEffect(()=>{
    let live=true;
    setData(null);
    setError("");
    fuelRequest(vin,"",month).then(result=>{if(live)setData(result)})
      .catch(()=>{if(live)setError("Lecture de la jauge impossible.")});
    return ()=>{live=false};
  },[vin,month,revision]);
  async function save(path,body){
    setSaving(true);
    try{
      await fuelRequest(vin,path,body);
      setEdit(false);
      reload(n=>n+1);
    }catch{setError("Modification non enregistrée. Vérifiez la valeur et la connexion.")}
    finally{setSaving(false)}
  }
  const points=data?.points.map(p=>({...p,time:Date.parse(p.date)}))||[];
  const valid=data?.fills.filter(f=>!f.ignored)||[];
  function total(field,digits,unit){
    if(!data?.capacity || !valid.length || valid.some(f=>f[field]==null))return "—";
    return fmt(valid.reduce((s,f)=>s+f[field],0),digits)+" "+unit;
  }
  const from=Date.parse(month+"-01T00:00:00Z");
  const to=new Date(from);
  to.setUTCMonth(to.getUTCMonth()+1);
  return <>
    <div className="vrow"><h2>Carburant</h2>
      <div className="vcontrols"><input type="month" aria-label="Mois du carburant" value={month}
        min="1970-01" max="9999-12" onChange={e=>{if(e.target.value && e.target.validity.valid)setMonth(e.target.value)}}/>
        <button className="vbutton" onClick={()=>setEdit(!edit)} disabled={saving}>
          <Settings size={16}/>Réservoir · {data?.capacity?fmt(data.capacity,1)+" L":"Configurer"}
        </button>
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    {edit && <form className="box vcontrols" onSubmit={e=>{
      e.preventDefault();save("/tank",{capacity:+e.target.elements.liters.value});
    }}>
      <label>Capacité du réservoir (L) <input name="liters" defaultValue={data?.capacity}
        type="number" step="0.1" min="0.1" max="500" required/></label>
      <button className="vbutton" disabled={saving}>Enregistrer</button>
    </form>}
    {!data ? !error && <p>Chargement…</p> : <>
      <div className="tiles">
        <div>Pleins probables<b>{valid.length}</b></div>
        <div>Volume estimé<b>{total("liters",1,"L")}</b></div>
        <div>Dépense estimée<b>{total("cost",2,"€")}</b></div>
        <div>Dernière jauge du mois<b>{points.length?fmt(points.at(-1).level,1)+" %":"—"}</b></div>
      </div>
      <section className="box">
        <h2>Niveau de carburant</h2>
        {!points.length?<p>Aucun relevé ce mois-ci. Choisissez un autre mois ou réimportez un export contenant la jauge.</p>:
        <ResponsiveContainer width="100%" height={215}>
          <AreaChart data={points} margin={{top:15,left:0,right:16}}>
            <defs><linearGradient id="tankShade" x2="0" y2="1">
              <stop stopColor="#ffba38" stopOpacity=".28"/><stop offset="1" stopColor="#ffba38" stopOpacity=".01"/>
            </linearGradient></defs>
            <CartesianGrid vertical={false} stroke="#32425b" strokeDasharray="4 5"/>
            <XAxis type="number" domain={[from,+to-1]} dataKey="time" stroke="#a9bdd7" fontSize={12}
              ticks={[1,5,10,15,20,25,28].map(d=>from+(d-1)*86400000)}
              tickFormatter={ms=>new Date(ms).getUTCDate()}/>
            <YAxis domain={[0,100]} ticks={[0,25,50,75,100]} width={46} unit="%" stroke="#a9bdd7" fontSize={12}/>
            <Tooltip contentStyle={{background:"#101d30",borderColor:"#344962"}}
              labelFormatter={ms=>new Date(Number(ms)).toLocaleString("fr-FR",{timeZone:"UTC"})+" UTC"}
              formatter={v=>[fmt(v,1)+" %","Jauge"]}/>
            <Area type="linear" dataKey="level" stroke="#ffbf48" strokeWidth={2} fill="url(#tankShade)"
              isAnimationActive={false} dot={<LevelDot/>}/>
          </AreaChart>
        </ResponsiveContainer>}
        <div className="vlegend"><i style={{background:"#ffbf48"}}/>Jauge relevée <i style={{background:"#66e6bd"}}/>Plein probable</div>
      </section>
      <section className="box">
        <h2>Pleins détectés</h2>
        {!data.capacity && <p>Configurez le réservoir pour estimer les volumes et les montants.</p>}
        {!data.fills.length && <p>Aucune hausse significative ce mois-ci.</p>}
        {data.fills.map(f=><div key={f.id} className="fill-row">
          <div>{dateLabel(f.date)}<small>{f.ignored?"Exclu":"Plein probable"}</small></div>
          <div>{fmt(f.before,1)} % → {fmt(f.after,1)} %<small>Jauge</small></div>
          <div>{fmt(f.liters,1)} L<small>Volume estimé</small></div>
          <div>{fmt(f.cost,2)} €<small>Coût estimé</small></div>
          <div>{fmt(f.distance,1)} km<small>Depuis le précédent</small></div>
          <button className="vbutton" disabled={saving} onClick={()=>save("/fills/"+f.id,{ignored:!f.ignored})}>
            {f.ignored?"Restaurer":"Exclure"}
          </button>
        </div>)}
      </section>
      <p>Une hausse d’au moins {data.threshold} points entre deux jauges connues signale un plein possible.
        Le volume correspond à la hausse nette. Le coût utilise le prix au litre du trajet.
        Un prix manquant empêche le calcul du total. Les exclusions sont réversibles.</p>
    </>}
  </>;
}
