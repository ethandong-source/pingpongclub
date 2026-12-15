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
test('doubles bracket advances teams, preserves singles and clears dependent games',()=>{
 let s=t.setSeeds(t.empty(),Array.from({length:32},(_,i)=>`S${i}`));
 s=t.setResult(s,0,0,11,1,'S0');
 for(let i=0;i<4;i++)s=t.setTeam(s,i,`P${2*i}`,`P${2*i+1}`);
 s=t.setDoubleResult(s,0,0,11,4,'0');s=t.setDoubleResult(s,0,1,11,5,'2');s=t.setDoubleResult(s,1,0,11,8,'0');
 assert.deepEqual(t.doublePlayers(s,1,0),['0','2']);
 assert.throws(()=>t.setTeam(s,4,'P0','X'),/one doubles team/);
 assert.throws(()=>t.setDoubleResult(s,0,0,11,2,'1'),/higher score/);
 const next=t.setDoubleResult(s,0,0,5,11,'1');
 assert.equal(next.doubles.games[8].winner,'');assert.equal(next.games[0].winner,'S0');assert.equal(s.doubles.games[8].winner,'0');
 const changed=t.setTeam(s,0,'New','Person');assert.equal(changed.doubles.games[0].winner,'');assert.equal(changed.doubles.games[8].winner,'');
});
test('combined standings award highest round only, equal doubles points, and correct example',()=>{
 let s=t.setSeeds(t.empty(),['A','B','C','D','E','F','G','H',...Array(24).fill('')]);
 for(let i=0;i<8;i++)s=t.setTeam(s,i,i===0?'A':i===4?'B':`D${2*i}`,`D${2*i+1}`);
 // A loses singles round one, while B reaches singles semifinal.
 s=t.setResult(s,0,0,0,11,'B');s=t.setResult(s,0,1,11,1,'C');
 s=t.setResult(s,1,0,11,1,'B');
 s=t.setResult(s,0,2,11,1,'E');s=t.setResult(s,0,3,11,1,'G');s=t.setResult(s,1,1,11,1,'E');
 s=t.setResult(s,2,0,11,1,'B');
 // A and B are on separate teams and each reaches doubles semis; A advances to final.
 for(let i=0;i<4;i++)s=t.setDoubleResult(s,0,i,11,1,String(i*2));
 s=t.setDoubleResult(s,1,0,11,1,'0');s=t.setDoubleResult(s,1,1,11,1,'4');s=t.setDoubleResult(s,2,0,11,1,'0');
 let rows=t.leaderboard(s),a=rows.find(x=>x.name==='A'),b=rows.find(x=>x.name==='B');
 assert.deepEqual([a.singles,a.doubles,a.total],[0,20,20]);
 assert.deepEqual([b.singles,b.doubles,b.total],[20,10,30]);
 assert.equal(rows.find(x=>x.name==='D1').doubles,20);
 assert.ok(rows.every((x,i)=>!i||rows[i-1].total>=x.total));
});
test('semifinals in both events earns more than doubles finalist with no singles win',()=>{
 // Points are based on highest round reached, not cumulative wins.
 assert.ok(t.singlesPoints[3]+t.doublesPoints[2]>t.doublesPoints[3]+t.singlesPoints[0]);
 assert.ok(t.singlesPoints[5]>t.singlesPoints[3]);
});
test('legacy tournament data is upgraded without changing singles or its revision',()=>{
 const old=t.empty();old.seeds[0]='Alice';old.games[0].winner='Alice';old.revision=4;
 const upgraded=t.upgrade(old);assert.deepEqual(upgraded.seeds,old.seeds);assert.deepEqual(upgraded.games,old.games);assert.equal(upgraded.revision,4);assert.equal(upgraded.doubles.teams.length,16);assert.equal(upgraded.doubles.games.length,15);assert.equal(old.doubles,undefined);
});
