const pad = n => String(n).padStart(2, "0");
const localDay = d => [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join("-");
const format = options => new Intl.DateTimeFormat("fr-FR", {timeZone:"UTC", ...options});
const day = format({day:"numeric", month:"short"});
const full = format({day:"numeric", month:"long", year:"numeric"});
const month = format({month:"long", year:"numeric"});
const short = format({month:"short"});
const upper = s => s[0].toUpperCase()+s.slice(1);

export function calendarDays(selected, buckets, now = new Date()) {
  const y = selected.getFullYear(), m = selected.getMonth();
  const byDate = new Map(buckets.map(b => [b.period, b]));
  const today = localDay(now);
  return Array.from({length:new Date(y,m+1,0).getDate()}, (_,i) => {
    const key = localDay(new Date(y,m,i+1));
    const b = byDate.get(key);
    const future = !b && key > today;
    return {key, label:pad(i+1), title:full.format(new Date(key)),
      distance:b ? b.distance_km : future ? null : 0, empty:!b, future};
  });
}

function periodInfo(key) {
  const year = key.slice(0,4);
  if (key.length === 4) return {year,title:key,short:key};
  if (key.includes("-W")) {
    const week = Number(key.slice(-2));
    const monday = new Date(Date.UTC(+year,0,4));
    monday.setUTCDate(4 - (monday.getUTCDay()+6)%7 + (week-1)*7);
    const sunday = new Date(+monday+6*86400000);
    return {year,title:`Semaine ${week} · ${day.format(monday)} – ${full.format(sunday)}`,short:"S"+week};
  }
  const date = new Date(key);
  if (key.length === 7) return {year,title:upper(month.format(date)),short:short.format(date)};
  return {year,title:full.format(date),short:day.format(date)};
}

export function series(buckets) {
  return buckets.map(b => ({key:b.period,...periodInfo(b.period),
    distance:b.distance_km, cost:b.cost, price:b.avg_fuel_price}));
}

export function axis(rows) {
  const ticks = [], years = [];
  if (!rows.length) return {ticks,years};
  const first = rows[0], last = rows.at(-1);
  const span = +last.year - +first.year;
  const monthly = first.key.length === 7;
  const weekly = first.key.includes("-W");
  const daily = first.key.length === 10;
  const months = span*12 + Number(last.key.slice(5,7)) - Number(first.key.slice(5,7));
  const yearly = first.key.length === 4 || (monthly ? months >= 48 : span >= 4);
  rows.forEach((row,i) => {
    const change = i === 0 || row.year !== rows[i-1].year;
    if (i && change) years.push(row.key);
    const d = Number(row.key.slice(-2));
    let show = true;
    if (yearly) show = change;
    else if (weekly && rows.length > 26) show = (d-1)%13 === 0;
    else if (months >= 12 && (monthly || daily))
      show = /-0[17](-01)?$/.test(row.key);
    else if (daily && months >= 3) show = d === 1;
    else if (daily && rows.length > 35) show = d === 1 || d === 15;
    else if (daily && rows.length > 10) show = d === 1 || d%5 === 0;
    if (change || show) ticks.push(row.key);
  });
  const labels = new Map(rows.map(r => [r.key,yearly ? r.year : r.short+(span ? " "+r.year : "")]));
  return {ticks,years,format:key=>labels.get(key)};
}
