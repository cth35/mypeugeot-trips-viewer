export const fmt = (n,d=0) => n == null ? "—" : n.toLocaleString("fr-FR",{maximumFractionDigits:d});
export const iso = date => date.toISOString().slice(0,10);
export const dateLabel = value => new Date(value).toLocaleDateString("fr-FR",{timeZone:"UTC",day:"numeric",month:"long",year:"numeric"});
export const bounds = (from,to) => ({
  date_from:from+"T00:00:00.000Z",date_to:to+"T23:59:59.999999Z"
});

export function comparison(month,offset,now=new Date()) {
  const y=month.getFullYear(),m=month.getMonth();
  const day=(delta,d)=>new Date(Date.UTC(y,m-delta,d));
  const current=y===now.getFullYear() && m===now.getMonth();
  const last=day(offset-1,0).getUTCDate();
  const count=current ? Math.min(last,now.getDate()) : last;
  const start=day(offset,1);
  const label=start.toLocaleDateString("fr-FR",{month:"short",year:"numeric",timeZone:"UTC"});
  return {params:bounds(iso(start),iso(day(offset,count))),
    cutoff:current?iso(day(0,count)):null, label:(current?"1–"+count+" ":"")+label};
}

export function metrics(rows) {
  let km=0, minutes=0, cost=0, trips=0, fuel=0;
  for(const r of rows){
    km+=r.distance_km; minutes+=r.duration_min; cost+=r.cost; trips+=r.trip_count;
    fuel+=(r.avg_consumption_l_100km||0)*r.distance_km;
  }
  return [trips,km,minutes,km?fuel/km:null,cost,km?cost/km:null];
}

export function change(n,base){
  return n==null || !base ? null : (n-base)*100/base;
}

export function yearGrid(year) {
  const first=Date.UTC(year,0,1);
  const shift=(new Date(first).getUTCDay()+6)%7;
  const days=(Date.UTC(year+1,0,1)-first)/86400000;
  return Array.from({length:days},(_,n)=>({
    key:iso(new Date(first+n*86400000)),week:Math.floor((shift+n)/7),weekday:(shift+n)%7
  }));
}
