const {test}=require('node:test');const assert=require('node:assert/strict');const t=require('../tournament');
test('32 seeds, scores, winner advance and corrections clear dependent matches only',()=>{
 let state=t.setSeeds(t.empty(),Array.from({length:32},(_,i)=>`Player ${i+1}`));
 state=t.setResult(state,0,0,11,7,'Player 1');state=t.setResult(state,0,1,11,4,'Player 3');
 state=t.setResult(state,1,0,11,9,'Player 1');state=t.setResult(state,0,2,11,5,'Player 5');
 const previous=state;state=t.setResult(state,0,0,3,11,'Player 2');
 assert.deepEqual(t.players(state,1,0),['Player 2','Player 3']);assert.equal(state.games[16].winner,'');assert.equal(state.games[2].winner,'Player 5');assert.equal(previous.games[16].winner,'Player 1');
});
test('validates participants and scores, and preserves results for unchanged winner',()=>{
 let s=t.setSeeds(t.empty(),['A','B',...Array(30).fill('')]);
 assert.throws(()=>t.setSeeds(s,['A','a',...Array(30).fill('')]),/once/);
 assert.throws(()=>t.setResult(s,0,0,11,11,'A'),/different scores/);
 assert.throws(()=>t.setResult(s,0,0,11,5,'B'),/higher score/);
 assert.throws(()=>t.setResult(s,1,0,11,5,'A'),/Both players/);
 s=t.setResult(s,0,0,11,5,'A'); assert.equal(t.setResult(s,0,0,12,5,'A').games[0].scoreA,12);
 s=t.setSeeds(s,['C','B',...Array(30).fill('')]);assert.equal(s.games[0].winner,'');
});
