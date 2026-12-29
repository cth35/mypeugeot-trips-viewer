import {test} from "node:test";
import assert from "node:assert/strict";
import {calendarDays, series, axis} from "../src/components/calendar.js";

test("Le calendrier distingue les jours sans trajet, les trajets nuls et le futur", () => {
  const now = new Date(2024,1,20);
  const input = [{period:"2024-02-02",distance_km:0},{period:"2024-02-18",distance_km:16}];
  const rows = calendarDays(now,input,now);
  assert.equal(rows.length,29);
  assert.equal(rows[0].distance,0);
  assert.equal(rows[0].empty,true);
  assert.equal(rows[1].empty,false);
  assert.equal(rows[17].distance,16);
  assert.equal(rows[19].distance,0);
  assert.equal(rows[20].distance,null);
  assert.equal(rows[28].future,true);
  assert.equal(input.length,2);
  assert.deepEqual([0,1,3].map(m=>calendarDays(new Date(2025,m,1),[]).length),[31,28,30]);
});

test("Semaines ISO et dates françaises indépendantes du fuseau du navigateur", () => {
  const [week, month, day] = series(["2020-W53","2024-08","2024-03-31"].map(period=>({period})));
  assert.match(week.title,/28 déc.*3 janvier 2021/);
  assert.equal(month.title,"Août 2024");
  assert.equal(day.title,"31 mars 2024");
});

test("Zoom et graduations sans suppression des points", () => {
  const rows = series(Array.from({length:101},(_,i)=>({
    period:new Date(Date.UTC(2018,7+i,1)).toISOString().slice(0,7)
  })));
  const scale = axis(rows);
  assert.equal(scale.ticks.length,9);
  assert.equal(scale.years.length,8);
  assert.equal(scale.format("2018-08"),"2018");
  assert.equal(axis(rows.slice(0,28)).format("2019-07"),"juil. 2019");
  assert.equal(rows.length,101);
});
