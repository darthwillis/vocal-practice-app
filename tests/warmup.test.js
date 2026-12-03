import test from "node:test";
import assert from "node:assert/strict";
import { warmupPlan, warmPatterns } from "../site/warmup.js";

test("chromatic routes include the endpoints and do not duplicate the turn", () => {
  const plan = (from,turn,to,route) => warmupPlan(from,turn,to,route,[0,7,0],120);
  assert.deepEqual(plan(48,50,45,"one").roots,[48,49,50]);
  assert.deepEqual(plan(50,48,53,"one").roots,[50,49,48]);
  assert.deepEqual(plan(50,48,53,"back").roots,[50,49,48,49,50]);
  assert.deepEqual(plan(48,50,46,"past").roots,[48,49,50,49,48,47,46]);
  assert.deepEqual(plan(50,48,51,"past").roots,[50,49,48,49,50,51]);
  assert.deepEqual(plan(48,48,45,"back").roots,[48]);
  assert.match(plan(48,50,49,"past").error,/opposite|other/);
});
test("the complete pattern transposes, with a breath only between keys and an accurate sung range", () => {
  for (const [,pattern] of warmPatterns) {
    const plan = warmupPlan(48,47,0,"one",pattern,80);
    assert.deepEqual(plan.notes,[...pattern,null,...pattern.map(n=>n-1)]);
    assert.equal(plan.low,47);
    assert.equal(plan.high,48+Math.max(...pattern));
    assert.equal(plan.duration,(2*pattern.length+1)*.75);
  }
});
