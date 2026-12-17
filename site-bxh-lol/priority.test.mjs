import test from "node:test";
import assert from "node:assert/strict";
import { priorityPosition, priorityScore } from "./priority.mjs";

test("Dùng BXH đầu buổi kể cả người nghỉ, không xét hạng dự kiến hay tự phá hòa", () => {
  const opening = new Map([9,10,11,12].map(rank => [rank, {id: rank, rank}]));
  assert.deepEqual([9,10,11,12,13].map(id => priorityPosition(opening, id)), [0,3,2,1,0]);
  opening.get(10).rank = 9;
  assert.equal(priorityPosition(opening,9), null);
  assert.equal(priorityPosition(opening,10), null);
  assert.equal(priorityPosition(opening,11), 2);
});

test("Từng mức ưu tiên, theo thứ tự từ thứ ba từ cuối đến cuối bảng", () => {
  const scores = (grade, result, matchup) => [3,2,1].map(pos =>
    priorityScore(pos, 15-pos, grade, {result, matchup, multiplier:1.05}));
  assert.deepEqual(scores("S+", 0.25, 0.4), [3.02,3.41,3.94]);
  assert.deepEqual(scores("S", 0.25, 0.4), [2.72,3.07,3.54]);
  assert.deepEqual(scores("A+", 0.25, 0), [1.67,1.90,2.13]);
  assert.deepEqual(scores("A", 0.25, 0), [1.21,1.32,1.43]);
  assert.deepEqual(scores("B",-0.25,0), [-0.15,-0.10,0]);
  assert.deepEqual(scores("C",-0.25,0), [-0.85,-0.75,-0.60]);
  assert.deepEqual(scores("D",-0.25,0.25), [-1.43,-1.28,-1.13]);
});

test("Trùng hạng 8–10 chọn cách tốt hơn, không nhân chồng", () => {
  const parts = {result:0.25, matchup:0, multiplier:1.05};
  assert.equal(priorityScore(3,10,"A",parts),1.42);
  assert.equal(priorityScore(1,10,"S",parts),2.91);
  assert.equal(priorityScore(3,10,"S+",{...parts,matchup:0.4}),3.02);
  assert.equal(priorityScore(1,12,"B",{...parts,multiplier:0.8}),0.45);
  assert.equal(priorityScore(1,12,"C",{...parts,matchup:0.6}),0.11);
  assert.equal(priorityScore(2,11,"A",{...parts,result:-0.25,matchup:-0.6}),-0.05);
});
