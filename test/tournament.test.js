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
 assert.throws(()=>t.setResult(s,0,0,11,11,'A'),/Play to 11/);
 assert.throws(()=>t.setResult(s,0,0,11,5,'B'),/higher score/);
 assert.throws(()=>t.setResult(s,1,0,11,5,'A'),/Both players/);
 s=t.setResult(s,0,0,11,5,'A'); assert.equal(t.setResult(s,0,0,11,4,'A').games[0].scoreB,4);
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
 assert.deepEqual([a.singles,a.doubles,a.total],[5,35,70]);
 assert.deepEqual([b.singles,b.doubles,b.total],[30,30,111]);
 assert.equal(rows.find(x=>x.name==='D1').doubles,35);
 assert.equal(a.doublesBonus,30);assert.equal(b.singlesBonus,31);assert.equal(b.doublesBonus,20);
 assert.equal(rows.find(x=>x.name==='D1').doublesBonus,30);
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
test('score rules enforce 11 or 21 and deuce; clearing results removes downstream points',()=>{
 let s=t.empty();s=t.setSeeds(s,['A','B','C','D',...Array(28).fill('')]);
 for(const [a,b] of [[10,8],[11,10],[12,5],[21,9]])assert.throws(()=>t.setResult(s,0,0,a,b,'A'),/Play to 11/);
 s=t.setResult(s,0,0,11,7,'A');s=t.setResult(s,0,1,12,10,'C');s=t.setResult(s,1,0,11,3,'A');
 let a=t.leaderboard(s).find(x=>x.name==='A');assert.deepEqual([a.singles,a.singlesBonus],[15,12]);
 const changed=t.setResult(s,0,0,11,9,'A');assert.equal(changed.games[16].winner,'A');assert.equal(t.leaderboard(changed).find(x=>x.name==='A').singlesBonus,10);
 const cleared=t.clearResult(s,0,0);assert.equal(cleared.games[0].winner,'');assert.equal(cleared.games[16].winner,'');assert.deepEqual([t.leaderboard(cleared).find(x=>x.name==='A').singles,t.leaderboard(cleared).find(x=>x.name==='A').singlesBonus],[5,0]);
 const doubles=t.setTeam(t.empty(),0,'A','B');assert.equal(t.clearResult(doubles,0,0,true).doubles.teams[0].first,'A');
});
test('singles and doubles final scores are to 21 and produce no margin bonus',()=>{
 let s=t.upgrade(t.empty());
 // Provide valid finalists from previous rounds, without affecting unrelated results.
 s.seeds[0]='A';s.seeds[1]='B';s.games[28]={winner:'A',scoreA:11,scoreB:9};s.games[29]={winner:'B',scoreA:11,scoreB:9};
 assert.throws(()=>t.setResult(s,4,0,11,9,'A'),/Play to 21/);
 s=t.setResult(s,4,0,21,3,'A');assert.equal(t.leaderboard(s).find(x=>x.name==='A').singles,50);assert.equal(t.leaderboard(s).find(x=>x.name==='A').singlesBonus,2);
 s=t.setTeam(s,0,'D','E');s=t.setTeam(s,1,'F','G');s.doubles.games[12]={winner:'0',scoreA:11,scoreB:9};s.doubles.games[13]={winner:'1',scoreA:11,scoreB:9};
 assert.throws(()=>t.setDoubleResult(s,3,0,11,9,'0'),/Play to 21/);
 s=t.setDoubleResult(s,3,0,22,20,'0');for(const name of ['D','E']){const row=t.leaderboard(s).find(x=>x.name===name);assert.equal(row.doubles,50);assert.equal(row.doublesBonus,2);}
});
test('removing an entrant or team clears downstream results and recalculates points',()=>{
 let s=t.setSeeds(t.empty(),['A','B',...Array(30).fill('')]);s=t.setResult(s,0,0,11,7,'A');
 s=t.setSeeds(s,['','B',...Array(30).fill('')]);assert.equal(s.games[0].winner,'');assert.ok(!t.leaderboard(s).some(x=>x.name==='A'));
 s=t.setTeam(s,0,'C','D');s=t.setTeam(s,1,'E','F');s=t.setDoubleResult(s,0,0,11,7,'0');s=t.setTeam(s,0,'','');assert.equal(s.doubles.games[0].winner,'');assert.ok(!t.leaderboard(s).some(x=>x.name==='C'));
});
test('confirmed singles byes advance without bonuses but wait for played matches and do not crown a champion',()=>{
 let s=t.setSeeds(t.empty(),['A','','B','C',...Array(12).fill(''),'D',...Array(15).fill('')]);
 const original=structuredClone(s);s=t.applyByes(s);
 assert.deepEqual(original.games,t.setSeeds(t.empty(),original.seeds).games);
 assert.equal(s.games[0].winner,'A');assert.equal(s.games[0].bye,true);
 assert.equal(s.games[1].winner,'');assert.equal(s.games[1].bye,undefined);
 assert.equal(s.games[16].winner,'');assert.equal(s.games[30].winner,'');
 assert.equal(t.leaderboard(s).find(p=>p.name==='A').singlesBonus,0);
 s=t.setResult(s,0,1,11,7,'B');assert.deepEqual(t.players(s,1,0),['A','B']);
 s=t.setResult(s,1,0,11,8,'A');assert.equal(t.leaderboard(s).find(p=>p.name==='A').singlesBonus,3);
 s=t.setResult(s,0,1,3,11,'C');assert.deepEqual(t.players(s,1,0),['A','C']);assert.equal(s.games[16].winner,'');
 assert.equal(t.leaderboard(s).find(p=>p.name==='A').singlesBonus,0);
 let seeds=s.seeds.slice();seeds[1]='E';s=t.setSeeds(s,seeds);assert.equal(s.games[0].winner,'');assert.equal(s.games[0].bye,undefined);assert.equal(s.games[16].winner,'');
});
test('doubles byes advance actual teams, not unresolved matches or a final, with no score bonuses',()=>{
 let s=t.setTeam(t.empty(),0,'A','B');s=t.setTeam(s,2,'C','D');s=t.setTeam(s,3,'E','F');s=t.setTeam(s,8,'G','H');
 s=t.applyByes(s,true);assert.equal(s.doubles.games[0].winner,'0');assert.equal(s.doubles.games[0].bye,true);assert.equal(s.doubles.games[8].winner,'');assert.equal(s.doubles.games[14].winner,'');
 s=t.setDoubleResult(s,0,1,11,7,'2');assert.deepEqual(t.doublePlayers(s,1,0),['0','2']);
 assert.equal(t.leaderboard(s).find(p=>p.name==='A').doublesBonus,0);
 s=t.setDoubleResult(s,1,0,11,5,'0');assert.equal(t.leaderboard(s).find(p=>p.name==='B').doublesBonus,6);
 s=t.setTeam(s,1,'I','J');assert.equal(s.doubles.games[0].winner,'');assert.equal(s.doubles.games[8].winner,'');assert.equal(t.leaderboard(s).find(p=>p.name==='A').doublesBonus,0);
});
test('breakdown reports each win bonus and bye, matches placement bonus totals, ignores final margin',()=>{
 let s=t.setSeeds(t.empty(),['Alice','','B','C',...Array(28).fill('')]);s=t.applyByes(s);s=t.setResult(s,0,1,11,7,'B');s=t.setResult(s,1,0,11,3,'Alice');
 const lines=t.matchBreakdown(s,'ALICE');assert.ok(lines.some(l=>l.bye&&l.points===0));assert.ok(lines.some(l=>l.round==='Round of 16'&&l.points===8&&l.score==='11–3'));
 assert.equal(lines.reduce((n,l)=>n+l.points,0),t.leaderboard(s).find(p=>p.name==='Alice').singlesBonus);
 s=t.empty();s.seeds[0]='Alice';s.seeds[1]='B';s.games[28]={winner:'Alice',scoreA:11,scoreB:9};s.games[29]={winner:'B',scoreA:11,scoreB:9};s=t.setResult(s,4,0,21,5,'Alice');assert.equal(t.matchBreakdown(s,'Alice').find(l=>l.round==='Final').points,0);
});
