import { TrendingUp, TrendingDown } from "lucide-react";
import {metrics, change} from "./analysis";
import { scaleBand } from "d3-scale";
import { useState } from "react";
import { calendarDays, series, axis } from "./calendar";
import {
  ResponsiveContainer,
  ComposedChart,
  ReferenceLine,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

function fmt(n, digits = 1) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toLocaleString("fr-FR", { maximumFractionDigits: digits });
}

function formatDuration(minutes) {
  if (!minutes || minutes < 0) minutes = 0;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return `${h} h ${m.toString().padStart(2, "0")}`;
}

function Kpi({ label, value, unit, accent }) {
  return (
    <div className="relative overflow-hidden rounded-md border border-graphite-600 bg-graphite-800 p-4">
      <div className={`absolute left-0 top-0 h-0.5 w-full ${accent}`} />
      <div className="text-xs uppercase tracking-wide text-mist-500">{label}</div>
      <div className="num mt-2 flex items-baseline gap-1.5">
        <span className="text-3xl font-semibold text-mist-100">{value}</span>
        {unit && <span className="text-sm text-mist-500">{unit}</span>}
      </div>
    </div>
  );
}

export default function StatsDashboard({ buckets, loading, home, month, title, history, reference, compare }) {
  const [tripCount,distance,duration,avgConsumption,cost,avgCostPerKm]=metrics(buckets);
  const totals={tripCount,distance,duration,cost};
  const current=home ? metrics(buckets.filter(b=>!compare.cutoff || b.period<=compare.cutoff)) : [];
  const previous=metrics(reference||[]);
  const chartData = home ? calendarDays(month,buckets) : series(buckets);

  if(home) return <>
    <section className="box bilan">{title}
      <div className="kpis">{[
        ["Trajets",totals.tripCount,""],["Distance",fmt(totals.distance),"km"],
        ["Durée",formatDuration(Math.round(totals.duration)),""],
        ["Consommation",fmt(avgConsumption,2),"L/100 km"],["Carburant",fmt(totals.cost,2),"€"],["Coût/km",avgCostPerKm==null?"—":avgCostPerKm.toLocaleString("fr-FR",{minimumFractionDigits:2,maximumFractionDigits:3}),"€"]
      ].map(([label,n,u],i)=><div key={label}><span>{label}</span><strong>{loading?"…":n} <em>{u}</em></strong>
        <Trend index={i} value={current[i]} base={previous[i]} label={compare.label}
          available={!loading && buckets.length>0 && reference.length>0}/>
      </div>)}</div>
    </section>
    <div className="bottom"><section className="box chart"><h2>Distance par jour</h2>
      {loading ? <p>Chargement…</p> :
      <ResponsiveContainer width="100%" height={198}><ComposedChart data={chartData} margin={{top:15,right:10}}>
        <CartesianGrid vertical={false} stroke="#31405a" strokeDasharray="4 5"/>
        <XAxis dataKey="label" stroke="#96a9c5" fontSize={12} tickLine={false}/>
        <YAxis unit=" km" width={60} stroke="#96a9c5" fontSize={11} axisLine={false} tickLine={false}/>
        <Tooltip cursor={{fill:"#19304c"}} contentStyle={{background:"#122138",border:"1px solid #354969"}} content={({active,label})=>{
          const row = chartData.find(r=>r.label===label);
          if (!active || !row || row.future) return null;
          return <div className="rounded border border-graphite-600 bg-graphite-800 p-3 text-sm">
            <b>{row.title}</b><div>{row.empty ? "Aucun trajet · 0 km" : "Distance · "+fmt(row.distance)+" km"}</div>
          </div>;
        }}/>
        <Bar dataKey="distance" fill="#337fff" maxBarSize={38} radius={[4,4,0,0]}/>
      </ComposedChart></ResponsiveContainer>}
    </section>{history}</div>
  </>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Nombre de trajets" value={fmt(totals.tripCount, 0)} accent="bg-mist-300" />
        <Kpi label="Coût carburant" value={fmt(totals.cost, 2)} unit="€" accent="bg-amber-500" />
        <Kpi
          label="Coût / km"
          value={fmt(avgCostPerKm, 3)}
          unit="€/km"
          accent="bg-amber-500"
        />
        <Kpi
          label="Conso. moyenne"
          value={fmt(avgConsumption, 2)}
          unit="L/100km"
          accent="bg-amber-400"
        />
        <Kpi label="Distance" value={fmt(totals.distance)} unit="km" accent="bg-cobalt-500" />
        <Kpi label="Durée cumulée" value={formatDuration(totals.duration)} accent="bg-cobalt-400" />
      </div>

      {loading ? <p>Chargement…</p> : !chartData.length ? <p>Aucune donnée pour cette période.</p> :
        <HistoryCharts rows={chartData} />}
    </div>
  );
}

function HistoryCharts({rows}) {
  const [zoom,setZoom] = useState(null);
  const [drag,setDrag] = useState(null);
  const visible = zoom ? rows.slice(zoom[0],zoom[1]+1) : rows;
  const scale = axis(visible);
  function reset() {
    setDrag(null);
    setZoom(null);
  }
  function finish(end) {
    setDrag(null);
    if (!drag || drag.start === end) return;
    const offset = zoom?.[0] ?? 0;
    setZoom([offset+Math.min(drag.start,end), offset+Math.max(drag.start,end)]);
  }
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-mist-300">
      <span>{zoom ? visible[0].title+" – "+visible.at(-1).title : "Glissez horizontalement pour zoomer sur les deux graphiques."}</span>
      <button className="rounded border border-graphite-600 px-3 py-2 disabled:opacity-50"
        disabled={!zoom} onClick={reset}>Vue complète</button>
    </div>
    {["distance","price"].map(kind=>
      <PeriodChart key={kind} kind={kind} rows={visible} scale={scale}
        drag={drag} setDrag={setDrag} reset={reset} finish={finish}/>)}
  </>;
}

// Both plots use the same band scale and gutters, including on narrow screens.
const gutter = 50;
function PeriodChart({kind,rows,scale,drag,setDrag,finish,reset}) {
  // Recharts 2 applies a fixed 2 px tick offset to the string "band".
  // A separate D3 scale per plot centers both ticks and hover targets.
  const [xScale] = useState(() => scaleBand());
  const price = kind === "price";
  const height = price ? 220 : 280;
  function index(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX-rect.left-gutter)/(rect.width-2*gutter);
    return Math.max(0,Math.min(rows.length-1,Math.floor(x*rows.length)));
  }
  function begin(e) {
    if (!e.isPrimary || e.button !== 0 || rows.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientX < rect.left+gutter || e.clientX > rect.right-gutter) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({kind,start:index(e),end:index(e)});
  }
  const selecting = drag && drag.start !== drag.end;
  return <section className="rounded-md border border-graphite-600 bg-graphite-800 p-4">
    <h3 className="mb-3 text-xs uppercase tracking-wide text-mist-500">
      {price ? "Prix moyen du carburant" : "Distance & coût par période"}
    </h3>
    {price && !rows.some(r=>r.price!=null) ? <p>Pas de prix carburant disponible sur cette période.</p> :
      <div className="relative select-none" style={{touchAction:"pan-y pinch-zoom",cursor:"crosshair"}}
        onPointerDown={begin}
        onPointerMove={e=>{if (e.isPrimary && drag?.kind===kind) setDrag({...drag,end:index(e)})}}
        onPointerUp={e=>{if(e.isPrimary && drag?.kind===kind) finish(index(e))}}
        onPointerCancel={()=>setDrag(null)} onDoubleClick={reset}>
        <ResponsiveContainer width="100%" height={height}>
          <ComposedChart data={rows} margin={{top:5,right:price?gutter:0,left:0,bottom:0}}>
            <CartesianGrid stroke="#293549" vertical={false}/>
            <XAxis dataKey="key" scale={xScale} stroke="#aabbd4" fontSize={12}
              tickLine={false} ticks={scale.ticks} tickFormatter={scale.format}
              minTickGap={14} interval="preserveStartEnd"/>
            <YAxis width={gutter} tickFormatter={n=>fmt(n,3)} stroke={price?"#F7B84B":"#5B8CFF"}
              domain={price?["auto","auto"]:[0,"auto"]} fontSize={12} tickLine={false} axisLine={false}/>
            {!price && <YAxis width={gutter} yAxisId="right" orientation="right"
              stroke="#F7B84B" fontSize={12} tickLine={false} axisLine={false}/>}
            {scale.years.map(key=><ReferenceLine key={key} x={key} position="start"
              stroke="#506079" strokeDasharray="4 5"/>)}
            {!selecting && <Tooltip contentStyle={{background:"#122138",border:"1px solid #354969",borderRadius:6,fontSize:13}}
              cursor={{fill:"#19304c"}} labelFormatter={(_,payload)=>payload[0]?.payload.title}
              formatter={(value,name)=>[price ? fmt(value,3)+" €/L" : name==="Distance" ?
                fmt(value)+" km" : value.toLocaleString("fr-FR",{style:"currency",currency:"EUR"}),name]}/>}
            {!price && <Bar dataKey="distance" name="Distance" fill="#3E7BFA"
              isAnimationActive={false} radius={[3,3,0,0]} maxBarSize={36}/>}
            <Line yAxisId={price?0:"right"} dataKey={price?"price":"cost"} name={price?"Prix moyen":"Coût"}
              isAnimationActive={false} stroke="#F5A623" strokeWidth={2}
              dot={price || rows.length===1 ? {r:rows.length>180?1:3,fill:"#F5A623",strokeWidth:0}:false}
              connectNulls/>
          </ComposedChart>
        </ResponsiveContainer>
        {selecting && <div className="pointer-events-none absolute" style={{inset:`5px ${gutter}px 30px`}}>
          <div className="absolute h-full border-x border-cobalt-400 bg-cobalt-500/25" style={{
            left:100*Math.min(drag.start,drag.end)/rows.length+"%",
            width:100*(Math.abs(drag.end-drag.start)+1)/rows.length+"%"
          }}/>
        </div>}
      </div>}
  </section>;
}

function Trend({index,value,base,label,available}) {
  const delta=available?change(value,base):null;
  if(delta==null)return <div className="trend" title="Référence absente ou nulle">—</div>;
  const rounded=Math.round(delta*10)/10;
  const Icon=rounded>0?TrendingUp:TrendingDown;
  const unit=["trajets","km","min","L/100 km","€","€/km"][index];
  return <div className={"trend "+(index<3 || !rounded?"neutral":rounded<0?"gain":"rise")}
    title={label+" · "+fmt(base,3)+" "+unit}>
    {rounded!==0 && <Icon size={15}/>}{rounded>0?"+":""}{fmt(rounded)} %
  </div>;
}
