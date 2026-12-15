(function(root,factory){ if(typeof module==='object' && module.exports) module.exports=factory(); else root.Tournament=factory(); })(globalThis,function(){
  'use strict';
  const counts=[16,8,4,2,1], offsets=[0,16,24,28,30];
  function empty(){return {version:1,revision:0,seeds:Array(32).fill(''),games:Array.from({length:31},()=>({winner:'',scoreA:null,scoreB:null}))};}
  function clone(state){return JSON.parse(JSON.stringify(state));}
  function players(state,round,index){
    if(round===0)return [state.seeds[index*2],state.seeds[index*2+1]];
    return [state.games[offsets[round-1]+index*2].winner,state.games[offsets[round-1]+index*2+1].winner];
  }
  function resetFrom(state,round,index){
    for(let r=round;r<5;r++){state.games[offsets[r]+index]={winner:'',scoreA:null,scoreB:null};index=Math.floor(index/2);}
  }
  function setSeeds(state,seeds){
    if(!Array.isArray(seeds)||seeds.length!==32)throw Error('Enter exactly 32 slots.');
    const clean=seeds.map(n=>String(n).trim().replace(/\s+/g,' '));
    if(clean.some(n=>n.length>80))throw Error('Names must be 80 characters or less.');
    const used=clean.filter(Boolean).map(n=>n.toLocaleLowerCase());
    if(new Set(used).size!==used.length)throw Error('Each player can only appear once.');
    const next=clone(state);
    clean.forEach((n,i)=>{if(n!==next.seeds[i])resetFrom(next,0,Math.floor(i/2));});
    next.seeds=clean;return next;
  }
  function validateScore(a,b,final){
    const target=final?21:11, high=Math.max(a,b), low=Math.min(a,b);
    if(!Number.isInteger(a)||!Number.isInteger(b)||low<0||high>99||high<target||high-low<2||(high>target&&high-low!==2)) throw Error(`Play to ${target}, win by 2 (scores 0–99).`);
  }
  function setResult(state,round,index,scoreA,scoreB,winner){
    if(!Number.isInteger(round)||round<0||round>4||!Number.isInteger(index)||index<0||index>=counts[round])throw Error('Invalid match.');
    const pair=players(state,round,index);
    if(!pair[0]||!pair[1])throw Error('Both players must be known before saving a result.');
    validateScore(scoreA,scoreB,round===4);
    if(!pair.includes(winner)||winner!==(scoreA>scoreB?pair[0]:pair[1]))throw Error('The advancing player must have the higher score.');
    const next=clone(state), old=next.games[offsets[round]+index];
    if(old.winner!==winner && round<4)resetFrom(next,round+1,Math.floor(index/2));
    next.games[offsets[round]+index]={winner,scoreA,scoreB};return next;
  }
  const doubleCounts=[8,4,2,1], doubleOffsets=[0,8,12,14];
  const blankGame=()=>({winner:'',scoreA:null,scoreB:null});
  function upgrade(state){
    const next=clone(state);
    if(!next.doubles) next.doubles={teams:Array.from({length:16},()=>({first:'',second:''})),games:Array.from({length:15},blankGame)};
    return next;
  }
  function teamName(team){return team && team.first && team.second ? `${team.first} & ${team.second}` : '';}
  function doublePlayers(state,round,index){
    const d=upgrade(state).doubles;
    if(round===0)return [0,1].map(side=>teamName(d.teams[index*2+side]) ? String(index*2+side) : '');
    return [d.games[doubleOffsets[round-1]+index*2].winner,d.games[doubleOffsets[round-1]+index*2+1].winner];
  }
  function resetDouble(d,round,index){for(let r=round;r<4;r++){d.games[doubleOffsets[r]+index]=blankGame();index=Math.floor(index/2);}}
  function setTeam(state,index,first,second){
    if(!Number.isInteger(index)||index<0||index>=16)throw Error('Invalid team slot.');
    const clean=n=>String(n).trim().replace(/\s+/g,' ');
    first=clean(first); second=clean(second);
    if(first.length>80||second.length>80)throw Error('Names must be 80 characters or less.');
    if(Boolean(first)!==Boolean(second))throw Error('Enter both players, or leave both empty.');
    const next=upgrade(state), names=next.doubles.teams.flatMap((team,i)=>i===index?[]:[team.first,team.second]).filter(Boolean).map(n=>n.toLowerCase());
    if(first && (first.toLowerCase()===second.toLowerCase()||names.includes(first.toLowerCase())||names.includes(second.toLowerCase())))throw Error('A player can only join one doubles team.');
    const old=next.doubles.teams[index];
    if(old.first!==first||old.second!==second)resetDouble(next.doubles,0,Math.floor(index/2));
    next.doubles.teams[index]={first,second};return next;
  }
  function setDoubleResult(state,round,index,scoreA,scoreB,winner){
    if(!Number.isInteger(round)||round<0||round>=4||!Number.isInteger(index)||index<0||index>=doubleCounts[round])throw Error('Invalid match.');
    const pair=doublePlayers(state,round,index);
    if(!pair.every(Boolean))throw Error('Both teams must be known before saving a result.');
    validateScore(scoreA,scoreB,round===3);
    if(!pair.includes(winner)||winner!==(scoreA>scoreB?pair[0]:pair[1]))throw Error('The advancing team must have the higher score.');
    const next=upgrade(state), old=next.doubles.games[doubleOffsets[round]+index];
    if(old.winner!==winner&&round<3)resetDouble(next.doubles,round+1,Math.floor(index/2));
    next.doubles.games[doubleOffsets[round]+index]={winner,scoreA,scoreB};return next;
  }
  function clearResult(state,round,index,doubles=false){
    const cs=doubles?doubleCounts:counts;
    if(!Number.isInteger(round)||round<0||round>=cs.length||!Number.isInteger(index)||index<0||index>=cs[round])throw Error('Invalid match.');
    const next=upgrade(state);
    if(doubles)resetDouble(next.doubles,round,index);else resetFrom(next,round,index);
    return next;
  }
  // Bracket placement is based on the round reached, never cumulative.
  const singlesPoints=[5,10,15,30,35,50], doublesPoints=[10,15,30,35,50];
  function leaderboard(state){
    const d=upgrade(state).doubles, rows=new Map();
    function rowFor(name){if(!name)return null;const key=name.trim().toLowerCase(),row=rows.get(key)||{name,singles:0,doubles:0,singlesBonus:0,doublesBonus:0};rows.set(key,row);return row;}
    function placement(name,event,points){const row=rowFor(name);if(row)row[event]=Math.max(row[event],points);}
    function bonus(name,event,points){const row=rowFor(name);if(row)row[event+'Bonus']+=points;}
    state.seeds.forEach(name=>placement(name,'singles',singlesPoints[0]));
    d.teams.forEach(team=>{placement(team.first,'doubles',doublesPoints[0]);placement(team.second,'doubles',doublesPoints[0]);});
    counts.forEach((count,r)=>{for(let i=0;i<count;i++){
      const game=state.games[offsets[r]+i];if(!game.winner)continue;
      placement(game.winner,'singles',singlesPoints[r+1]);
      if(r<4 && Number.isFinite(game.scoreA) && Number.isFinite(game.scoreB))bonus(game.winner,'singles',Math.abs(game.scoreA-game.scoreB));
    }});
    doubleCounts.forEach((count,r)=>{for(let i=0;i<count;i++){
      const game=d.games[doubleOffsets[r]+i], team=game.winner!==''?d.teams[Number(game.winner)]:null;if(!team)continue;
      for(const name of [team.first,team.second]){placement(name,'doubles',doublesPoints[r+1]);if(r<3 && Number.isFinite(game.scoreA) && Number.isFinite(game.scoreB))bonus(name,'doubles',Math.abs(game.scoreA-game.scoreB));}
    }});
    return [...rows.values()].map(row=>({...row,total:row.singles+row.doubles+row.singlesBonus+row.doublesBonus})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
  }
  return {empty,players,setSeeds,setResult,counts,offsets,upgrade,teamName,doublePlayers,setTeam,setDoubleResult,doubleCounts,doubleOffsets,leaderboard,singlesPoints,doublesPoints,clearResult};
});
