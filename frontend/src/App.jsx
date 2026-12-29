import Activity from "./components/Activity";
import FuelView from "./components/FuelView";
import { comparison } from "./components/analysis";
import "./v21.css";
import {Fuel,House,Car,Map as MapIcon,History as Clock} from "lucide-react";
import {Hero,History,Month} from "./Overview";
import {getOverview} from "./api";
import { useEffect, useMemo, useState, useCallback } from "react";
import { getVehicles, getTrips, getStats, deleteAllTrips } from "./api.js";
import ImportPanel from "./components/ImportPanel.jsx";
import PeriodSelector from "./components/PeriodSelector.jsx";
import QuickRangeSelector from "./components/QuickRangeSelector.jsx";
import StatsDashboard from "./components/StatsDashboard.jsx";
import TripList from "./components/TripList.jsx";
import TripMap from "./components/TripMap.jsx";
import HeatMap from "./components/HeatMap.jsx";
import RecurringRoutes from "./components/RecurringRoutes.jsx";
import RecordsPanel from "./components/RecordsPanel.jsx";

export default function App() {
  const [page,setPage]=useState(new URLSearchParams(location.search).has("share") ? 3 : 0);
  const [month,setMonth]=useState(()=>new Date());
  const [activity,setActivity]=useState(false);
  const [offset,setOffset]=useState(1);
  const [reference,setReference]=useState([]);
  const compare=comparison(month,offset);
  const [info,setInfo]=useState({imports:[]});
  const [error,setError]=useState("");
  const go = n=>{setPage(n);window.scrollTo(0,0)};
  const [vehicles, setVehicles] = useState([]);
  const [vin, setVin] = useState("");
  const [period, setPeriod] = useState("month");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [quickRange, setQuickRange] = useState(null);
  const [search, setSearch] = useState("");

  const [trips, setTrips] = useState([]);
  const [buckets, setBuckets] = useState([]);
  const [tripsLoading, setTripsLoading] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [mapView, setMapView] = useState("trip"); // "trip" | "heat"
  const [refreshKey, setRefreshKey] = useState(0);

  const filters = useMemo(
    () => ({ vin: vin || undefined, date_from: dateFrom || undefined, date_to: dateTo || undefined }),
    [vin, dateFrom, dateTo]
  );

  useEffect(()=>{
    let active=true;
    setError("");
    Promise.all([getVehicles(),getOverview(vin)]).then(([v,i])=>{
      if(active){setVehicles(v);setInfo(i)}
    }).catch(()=>active&&setError("Serveur indisponible. Vérifiez la connexion au Raspberry."));
    return ()=>{active=false};
  },[vin,refreshKey]);
  useEffect(()=>{
    if(page!==2)return;
    let active=true;
    setTripsLoading(true);
    getTrips({...filters,q:search||undefined}).then(r=>active&&setTrips(r))
      .catch(()=>active&&setError("Lecture des trajets impossible."))
      .finally(()=>active&&setTripsLoading(false));
    return ()=>{active=false};
  },[page,filters,search,refreshKey]);
  useEffect(()=>{
    if(page>1 || (page===1 && activity))return;
    let active=true;
    setStatsLoading(true);
    setBuckets([]);
    const year=month.getFullYear(),m=month.getMonth();
    const params=page===0 ? {vin,period:"day",date_from:new Date(Date.UTC(year,m,1)).toISOString(),date_to:new Date(Date.UTC(year,m+1,1)-1).toISOString()} : {...filters,period};
    getStats(params).then(r=>active&&setBuckets(r))
      .catch(()=>active&&setError("Lecture des statistiques impossible."))
      .finally(()=>active&&setStatsLoading(false));
    return ()=>{active=false};
  },[month,filters,page,period,refreshKey,vin,activity]);

  useEffect(()=>{
    if(page!==0)return;
    let active=true;
    setReference([]);
    getStats({vin,period:"day",...comparison(month,offset).params})
      .then(rows=>{if(active)setReference(rows)})
      .catch(()=>{if(active)setError("Comparaison indisponible.")});
    return ()=>{active=false};
  },[page,month,offset,refreshKey,vin]);

  useEffect(() => {
    setSelectedTrip(null);
  }, [vin, dateFrom, dateTo]);

  async function handleReset() {
    if (!confirm("Supprimer toutes les données importées ?")) return;
    await deleteAllTrips();
    setVin("");
    setSelectedTrip(null);
    setRefreshKey((k) => k + 1);
  }

  function selectTripAndShowMap(trip) {
    setSelectedTrip(trip);
    setMapView("trip");
    go(2);
    if(window.innerWidth<1024) setTimeout(()=>document.getElementById("map")?.scrollIntoView(),150);
  }

  function applyQuickRange(range) {
    const to = new Date();
    const from = new Date(to.getTime() - range.hours * 3600 * 1000);
    setDateFrom(from.toISOString());
    setDateTo("");
    setQuickRange(range.key);
    setPeriod(range.period);
  }

  function clearQuickRange() {
    setDateFrom("");
    setDateTo("");
    setQuickRange(null);
  }

  const openImports=()=>go(3);
  return (
    <main className="shell">
      <header className="top">
        <button className="brand" onClick={()=>go(0)}><img src="/trips-192.png" alt=""/>Peugeot Trips <small>V2.1</small></button>
        <nav>{[[House,"Accueil",0],[Car,"Trajets",1],[Fuel,"Carburant",4],[MapIcon,"Carte",2],[Clock,"Imports",3]].map(([Icon,name,i])=>
          <button key={i} aria-current={page===i?"page":undefined} onClick={()=>go(i)}><Icon size={20}/>{name}</button>)}</nav>
        <div className="importer"><ImportPanel onImported={() => setRefreshKey(k=>k+1)} /></div>
      </header>
      {error && <p role="alert">{error}</p>}
      {vehicles.length>1 && page!==3 && <div>        <select
          value={vin}
          onChange={(e) => setVin(e.target.value)}
          className="rounded-md border border-graphite-600 bg-graphite-800 px-3 py-1.5 text-sm text-mist-100 focus:border-cobalt-500 focus:outline-none"
        >
          <option value="">Tous les véhicules</option>
          {vehicles.map((v) => (
            <option key={v.id} value={v.vin}>
              {v.label || v.vin}
            </option>
          ))}
        </select></div>}
      {page===0 && <>
        <Hero {...info} multi={vehicles.length>1} go={openImports}/>
        <StatsDashboard buckets={buckets} loading={statsLoading} home month={month}
          reference={reference} compare={compare}
          title={<div className="comparison"><Month month={month} setMonth={setMonth}/>
            <select aria-label="Comparer avec" value={offset} onChange={e=>setOffset(+e.target.value)}>
              {[1,12].map(n=><option key={n} value={n}>vs {comparison(month,n).label}</option>)}
            </select></div>}
          history={<History rows={info.imports} go={openImports}/>}/>
      </>}
      {page===3 && <>
        <History rows={info.imports}/>
        <p>Les 100 derniers imports de tous les véhicules sont conservés à l’écran. Les trajets déjà présents peuvent être complétés sans créer de doublons.</p>
        <details><summary>Gestion des données</summary>
          <button onClick={handleReset} className="text-red-400 py-4">Effacer les trajets, les imports et les réglages carburant de tous les véhicules</button>
        </details>
      </>}
      {page===4 && (vin || vehicles.length===1 ?
        <FuelView key={(vin||vehicles[0].vin)+":"+refreshKey} vin={vin||vehicles[0].vin}/>
        : <p>{vehicles.length?"Sélectionnez un véhicule pour suivre son réservoir.":"Importez un fichier MyPeugeot pour afficher le carburant."}</p>)}
      {page===1 && <div className="vrow"><h2>Trajets</h2><div className="segments">
        <button aria-pressed={!activity} onClick={()=>setActivity(false)}>Statistiques</button>
        <button aria-pressed={activity} onClick={()=>setActivity(true)}>Activité</button>
      </div></div>}
      {page===1 && activity && <Activity vin={vin} refresh={refreshKey} onTrip={selectTripAndShowMap}/>}
      {((page===1 && !activity) || page===2) && <>
      <div className="flex flex-wrap items-center gap-3">
        <QuickRangeSelector active={quickRange} onSelect={applyQuickRange} onClear={clearQuickRange} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {page===1 && <PeriodSelector value={period} onChange={setPeriod} />}



        <input
          type="date"
          value={dateFrom ? dateFrom.slice(0, 10) : ""}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setQuickRange(null);
          }}
          className="rounded-md border border-graphite-600 bg-graphite-800 px-3 py-1.5 text-sm text-mist-100 focus:border-cobalt-500 focus:outline-none [color-scheme:dark]"
        />
        <span className="text-mist-500">→</span>
        <input
          type="date"
          value={dateTo ? dateTo.slice(0, 10) : ""}
          onChange={(e) => {
            setDateTo(e.target.value);
            setQuickRange(null);
          }}
          className="rounded-md border border-graphite-600 bg-graphite-800 px-3 py-1.5 text-sm text-mist-100 focus:border-cobalt-500 focus:outline-none [color-scheme:dark]"
        />

        {(dateFrom || dateTo || vin) && (
          <button
            onClick={() => {
              setDateFrom("");
              setDateTo("");
              setQuickRange(null);
              setVin("");
            }}
            className="text-sm text-mist-500 hover:text-mist-100"
          >
            Réinitialiser les filtres
          </button>
        )}

      </div>
      </>}
      {page===1 && !activity && <>
      <StatsDashboard key={period} buckets={buckets} loading={statsLoading} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <RecurringRoutes key={refreshKey} filters={filters} />
        <RecordsPanel key={refreshKey} filters={filters} onSelectTrip={selectTripAndShowMap} />
      </div>

      </>}
      {page===2 && <>
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="h-[540px] lg:col-span-2">
          <TripList
            trips={trips}
            loading={tripsLoading}
            search={search}
            onSearch={setSearch}
            selectedId={selectedTrip?.id}
            onSelect={selectTripAndShowMap}
            pinnedTrip={selectedTrip}
          />
        </div>
        <div id="map" className="h-[540px] lg:col-span-3">
          <div className="mb-2 flex justify-end">
            <div className="inline-flex rounded-md border border-graphite-600 bg-graphite-800 p-0.5">
              <button
                onClick={() => setMapView("trip")}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                  mapView === "trip" ? "bg-cobalt-500 text-white" : "text-mist-300 hover:text-mist-100"
                }`}
              >
                Trajet sélectionné
              </button>
              <button
                onClick={() => setMapView("heat")}
                className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                  mapView === "heat" ? "bg-cobalt-500 text-white" : "text-mist-300 hover:text-mist-100"
                }`}
              >
                Carte de chaleur
              </button>
            </div>
          </div>
          <div className="h-[500px]">
            {mapView === "trip" ? <TripMap trip={selectedTrip} /> : <HeatMap key={refreshKey} filters={filters} />}
          </div>
        </div>
      </div>

      <footer className="pb-4 text-center text-xs text-mist-500">
        Fond de carte © contributeurs OpenStreetMap · Itinéraires estimés via OSRM
      </footer></>}
    </main>
  );
}
