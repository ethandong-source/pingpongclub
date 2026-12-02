'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ratings=require('../ratings'),actions=require('../club-actions'),submissions=require('../match-submissions');
const {migrateDatabase}=require('../lib/club-schema'),{summarize}=require('../player-stats');
const activity=require('../player-activity'),tracker=require('../rating-tracker');
const pool=()=>({elo:1000,rd:350,wins:0,losses:0,lastRatedAt:null});
const fixture=()=>({version:2,revision:1,ratingSystem:{...ratings.DEFAULTS,name:ratings.SCORE_SYSTEM,version:3},players:['A','B','C','D'].map(name=>({name,...pool(),doubles:pool(),archived:false})),matches:[]});
const singles={winnerName:'A',loserName:'B',winnerScore:11,loserScore:7};
const doubles={type:'doubles',winnerNames:['A','C'],loserNames:['B','D'],winnerScore:11,loserScore:9};
const admin={username:'Club editor'};

test('public submissions cannot change ratings, records, charts, activity or official counts',()=>{
 const db=fixture(),players=structuredClone(db.players);
 submissions.submit(db,{...singles,elo:9999,status:'confirmed'},'one');
 submissions.submit(db,doubles,'two');
 assert.deepEqual(db.players,players);
 const state=submissions.publicState(db);
 assert.equal(state.matches.length,0);assert.equal(state.pendingMatches.length,2);
 assert.equal(tracker.summarize(db.players,db.matches).months.length,0);
 assert.equal(activity.lastMatches(db.matches).size,0);
 assert.equal(summarize(db.players[0],db.matches).history.length,0);
 assert.ok(db.matches.every(m=>!m.before && !m.ratingSystem && m.status==='pending'));
 assert.deepEqual(submissions.storageState(state),db);
 assert.deepEqual({...migrateDatabase(db),revision:1},db);
 assert.throws(()=>ratings.replay(db),/pending games/);
});

test('only review applies ratings, once, with independent singles and doubles pools and exact undo',()=>{
 for(const body of [singles,doubles]){
  const db=fixture();const p=submissions.submit(db,body,'one');
  const baseline=structuredClone(db.players);
  assert.throws(()=>submissions.approve(db,p.id,null),/Unlock/);
  assert.throws(()=>submissions.reject(db,p.id,null),/Unlock/);
  const result=submissions.approve(db,p.id,admin);
  assert.equal(db.matches.length,1);assert.equal(result.match.status,'confirmed');
  assert.equal(result.match.submissionId,p.id);assert.equal(result.match.submittedAt,p.submittedAt);
  assert.ok(result.match.date>=p.submittedAt);
  assert.ok(body.type==='doubles'?db.players[0].doubles.elo>1000:db.players[0].elo>1000);
  assert.equal(body.type==='doubles'?db.players[0].elo:db.players[0].doubles.elo,1000);
  assert.throws(()=>submissions.approve(db,p.id,admin),/already been reviewed/);
  assert.deepEqual({...migrateDatabase(db),revision:1},db);
  // Arriving pending reports must not block undo of the latest official game.
  submissions.submit(db,body,'two');
  actions.undoMatch(db);assert.deepEqual(db.players,baseline);
  assert.equal(db.matches.length,1);assert.equal(db.matches[0].status,'pending');
 }
});

test('rejection and invalid submissions leave player ratings and confirmed history intact',()=>{
 const db=fixture();actions.addMatch(db,singles,admin);
 const official=structuredClone(db);
 const pending=submissions.submit(db,doubles,'pending');
 submissions.reject(db,pending.id,admin);assert.deepEqual(db,official);
 for(const body of [{...singles,loserName:'A'},{...singles,winnerName:'Unknown'},{...singles,winnerScore:7},{...singles,loserScore:-1},{...doubles,loserNames:['B','A']}]){
  assert.throws(()=>submissions.submit(db,body,'bad'));
  assert.deepEqual(db,official);
 }
 submissions.submit(db,singles,'one');
 assert.throws(()=>submissions.submit(db,singles,'one'),/already been submitted/);
 db.players[0].archived=true;
 const before=structuredClone(db);
 assert.throws(()=>submissions.approve(db,'one',admin),/available players/);
 assert.deepEqual(db,before);
 submissions.reject(db,'one',admin);
});

function cloudHarness(){
 let data=fixture(),uuid=0;
 const source=fs.readFileSync(require.resolve('../static-club.mjs'),'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'');
 const context={firebaseConfig:{},databaseId:'(default)',editorCode:'test-only',localEmulator:false,
  initializeApp:()=>({}),getFirestore:()=>({}),doc:()=>({}),sessionStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  crypto:{randomUUID:()=>`submission-${++uuid}`},ClubActions:actions,MatchSubmissions:submissions,
  runTransaction:async(_db,callback)=>{let staged;const result=await callback({get:async()=>({exists:()=>true,data:()=>structuredClone(data)}),set:(_ref,value)=>{staged=structuredClone(value);}});if(staged)data=staged;return result;}};
 vm.runInNewContext(source+'\nglobalThis.api={change,unlock,lock};',context);
 return {api:context.api,raw:()=>structuredClone(data)};
}
test('static connector allows public submission, requires editor for review, and rejects stale and repeated confirmations',async()=>{
 const {api,raw}=cloudHarness();
 let view=await api.change('submitMatch',singles,1);
 assert.equal(view.matches.length,0);assert.equal(view.pendingMatches.length,1);assert.equal(raw().players[0].elo,1000);
 const id=view.pendingMatches[0].id;
 for(const op of ['approveSubmission','rejectSubmission','addPlayer','undoMatch','addMatch'])await assert.rejects(api.change(op,{id},2),/Unlock/);
 api.unlock('test-only');
 await assert.rejects(api.change('approveSubmission',{id},1),/data changed/);
 view=await api.change('approveSubmission',{id},2);
 assert.equal(view.matches.length,1);assert.equal(view.pendingMatches.length,0);assert.ok(raw().players[0].elo>1000);
 await assert.rejects(api.change('approveSubmission',{id},3),/already been reviewed/);
 assert.equal(raw().matches.length,1);
 // Even an unlocked editor cannot use the former immediate-save operation.
 await assert.rejects(api.change('addMatch',singles,3),/Unknown club operation/);
 api.lock();
 view=await api.change('submitMatch',doubles,3);assert.equal(view.pendingMatches.length,1);
});
