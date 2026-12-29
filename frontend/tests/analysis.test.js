import test from "node:test";
import assert from "node:assert/strict";
import {comparison,metrics,change,yearGrid} from "../src/components/analysis.js";

test("Comparaison à durée égale y compris en année bissextile",()=>{
  const now=new Date(2024,2,31);
  const c=comparison(now,1,now);
  assert.equal(c.cutoff,"2024-03-29");
  assert.match(c.params.date_to,/2024-02-29/);
  const d=comparison(new Date(2024,0,1),1,now);
  assert.equal(d.cutoff,null);
  assert.match(d.params.date_from,/2023-12-01/);
  assert.match(comparison(now,12,now).params.date_to,/2023-03-31/);
});
test("Consommation pondérée et variations sans division par zéro",()=>{
  const row={distance_km:10,duration_min:5,trip_count:1,cost:1,avg_consumption_l_100km:5};
  assert.deepEqual(metrics([row,{...row,distance_km:30,avg_consumption_l_100km:7}]),[2,40,10,6.5,2,.05]);
  assert.equal(change(0,20),-100);
  assert.equal(change(10,0),null);
});
test("Grille annuelle du lundi au dimanche",()=>{
  const days=yearGrid(2012);
  assert.equal(days.length,366);
  assert.equal(days[0].weekday,6);
  assert.equal(days.at(-1).week,53);
  assert.equal(days[59].key,"2012-02-29");
});
