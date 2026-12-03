import test from "node:test";
import assert from "node:assert/strict";
import { warmupPlan, warmPatterns } from "../site/warmup.js";

test("chromatic routes include the endpoints and do not duplicate the turn", () => {
  const plan = (from,turn,to,route) => warmupPlan(from,turn,to,route,warmPatterns[1],120,1);
  assert.deepEqual(plan(48,50,45,"one").roots,[48,49,50]);
  assert.deepEqual(plan(50,48,53,"one").roots,[50,49,48]);
  assert.deepEqual(plan(50,48,53,"back").roots,[50,49,48,49,50]);
  assert.deepEqual(plan(48,50,46,"past").roots,[48,49,50,49,48,47,46]);
  assert.deepEqual(plan(50,48,51,"past").roots,[50,49,48,49,50,51]);
  assert.deepEqual(plan(48,48,45,"back").roots,[48]);
  assert.match(plan(48,50,49,"past").error,/opposite|other/);
});
test("either hold length works for every pattern, with a full beat to breathe between keys", () => {
  for (const preset of warmPatterns) for (const hold of [1,2]) {
    const plan = warmupPlan(48,47,0,"one",preset,80,hold);
    const length = preset[1].length;
    const on = hold === 2 ? length*2-1 : length;
    assert.equal(plan.beatsPerNote, hold);
    assert.deepEqual(plan.chords,[{on,root:48},{on:on+1,root:47}]);
    assert.deepEqual(plan.passStarts,[0,on+3]);
    assert.equal(plan.low,47);
    assert.equal(plan.high,48+Math.max(...preset[1]));
    assert.equal(plan.duration,(on+3+length*plan.beatsPerNote)*.75);
  }
});
test("cue pairs follow the key actually left and entered, including at the turn", () => {
  const plan=warmupPlan(48,49,47,"past",warmPatterns[1],120,2);
  assert.deepEqual(plan.chords.map(c=>[c.on,c.root]),[[5,48],[6,49],[13,49],[14,48],[21,48],[22,47]]);
  assert.deepEqual(plan.passStarts,[0,8,16,24]);
  assert.deepEqual(warmupPlan(48,48,48,"one",warmPatterns[1],120,2).chords,[]);
});
