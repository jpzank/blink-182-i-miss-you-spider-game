import test from 'node:test';import assert from 'node:assert/strict';import {statSync} from 'node:fs';
import {track,arrived,portion,onProgress} from '../dist/progress.js';
test('loading only ever moves forward and ends at one',()=>{
 const seen=[];onProgress(v=>seen.push(v));const m=track('musicians');
 m({loaded:5e6,lengthComputable:false,total:0});m({loaded:2e6,lengthComputable:false,total:0});m({loaded:9e7,lengthComputable:false,total:0});
 track('women')({loaded:1e6,lengthComputable:true,total:6e6});arrived('women');arrived('sphynx');
 assert.equal(portion(),1);assert.ok(seen.every((v,i)=>v<=1&&(!i||v>=seen[i-1])));
});
test('the weights still match the files',()=>{
 const size=f=>statSync(new URL(`../dist/models/${f}.glb`,import.meta.url)).size;
 for(const [f,mb] of [['musicians-v6',10.1],['reclining-women-v6',5.9],['sphynx-v7',2.4]])assert.ok(Math.abs(size(f)/1e6-mb)<mb*.15,`${f}: ${size(f)}`);
});
