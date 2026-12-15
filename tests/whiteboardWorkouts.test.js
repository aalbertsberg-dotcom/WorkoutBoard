import test from 'node:test';
import assert from 'node:assert/strict';
import {WHITEBOARD_WORKOUTS,dailyWorkout,utcDay,filterWorkouts,pickRandomWorkout,randomWorkoutState,DAILY_RANDOM_LIMIT,standaloneLibraryWorkout} from '../src/whiteboardWorkouts.js';
const date=new Date('2026-12-14T12:00:00Z');
const store=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)}};
test('shared daily challenge changes only at UTC day boundary and is independent of account',()=>{
 assert.equal(dailyWorkout(new Date('2026-12-14T00:00:00Z')).id,dailyWorkout(new Date('2026-12-14T23:59:59Z')).id);
 assert.notEqual(dailyWorkout(date).id,dailyWorkout(new Date('2026-12-15T00:00:00Z')).id);
 assert.equal(utcDay(date),'2026-12-14');
});
test('random workout is independent of WOD, no repeats, five per device account per UTC day',()=>{
 const s=store(),ids=[];
 for(let i=0;i<DAILY_RANDOM_LIMIT;i++){
  const w=pickRandomWorkout(s,'a',date,()=>0);
  assert.ok(w);assert.notEqual(w.id,dailyWorkout(date).id);ids.push(w.id);
 }
 assert.equal(new Set(ids).size,5);
 assert.equal(randomWorkoutState(s,'a',date).remaining,0);
 assert.equal(pickRandomWorkout(s,'a',date),null);
 assert.equal(randomWorkoutState(s,'b',date).remaining,5);
 assert.equal(randomWorkoutState(s,'a',new Date('2026-12-15T00:00:00Z')).remaining,5);
});
test('failed local storage cannot grant a random selection',()=>{
 const s={getItem:()=>null,setItem:()=>{throw Error('storage unavailable')}};
 assert.throws(()=>pickRandomWorkout(s,'a',date),/storage unavailable/);
});
test('filtering preserves duration uncertainty and combines type, mode and equipment',()=>{
 assert.deepEqual(filterWorkouts(WHITEBOARD_WORKOUTS,{type:'AMRAP',mode:'Solo',equipment:'Bodyweight',duration:'20'}).map(x=>x.id),['wb-369']);
 assert.ok(filterWorkouts(WHITEBOARD_WORKOUTS,{duration:'15'}).every(x=>x.minutes!=null&&x.minutes<=15));
 assert.ok(filterWorkouts(WHITEBOARD_WORKOUTS,{duration:'unknown'}).every(x=>x.minutes==null));
 assert.equal(filterWorkouts(WHITEBOARD_WORKOUTS,{query:'he ain’t heavy'}).length,1);
});
test('catalog has source provenance, unique IDs, alternatives and no personal recorded loads',()=>{
 assert.equal(WHITEBOARD_WORKOUTS.length,9);
 assert.equal(new Set(WHITEBOARD_WORKOUTS.map(x=>x.id)).size,9);
 for(const w of WHITEBOARD_WORKOUTS){assert.match(w.source,/^IMG_\d+\.jpg$/);assert.ok(w.author);assert.ok(w.alternatives.length);assert.ok(w.steps.length)}
 assert.doesNotMatch(WHITEBOARD_WORKOUTS.find(x=>x.id==='wb-he-aint-heavy').steps.join(' '),/65 lb|280 lb|200 lb/);
});
test('starting library workout preserves instructions and scaling without inventing a completed result',()=>{
 const w=WHITEBOARD_WORKOUTS[0],out=standaloneLibraryWorkout({libraryWorkout:w,libraryScale:'Scaled'});
 assert.equal(out.library_workout_id,w.id);assert.deepEqual(out.library_workout_steps,w.steps);
 assert.equal(out.metcon.scale,'Scaled');assert.equal(out.metcon.rounds,'');assert.equal(out.metcon.reps,'');assert.equal(out.metcon.time,'');assert.equal(out.conditioning_prescribed,true);
 assert.equal(out.standalone,true);assert.equal(out.started_explicitly,true);
});
