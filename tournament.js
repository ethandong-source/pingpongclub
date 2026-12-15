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
  function setResult(state,round,index,scoreA,scoreB,winner){
    if(!Number.isInteger(round)||round<0||round>4||!Number.isInteger(index)||index<0||index>=counts[round])throw Error('Invalid match.');
    const pair=players(state,round,index);
    if(!pair[0]||!pair[1])throw Error('Both players must be known before saving a result.');
    if(!Number.isInteger(scoreA)||!Number.isInteger(scoreB)||scoreA<0||scoreB<0||scoreA>99||scoreB>99||scoreA===scoreB)throw Error('Enter two different scores from 0 to 99.');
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
    if(!Number.isInteger(scoreA)||!Number.isInteger(scoreB)||scoreA<0||scoreB<0||scoreA>99||scoreB>99||scoreA===scoreB)throw Error('Enter two different scores from 0 to 99.');
    if(!pair.includes(winner)||winner!==(scoreA>scoreB?pair[0]:pair[1]))throw Error('The advancing team must have the higher score.');
    const next=upgrade(state), old=next.doubles.games[doubleOffsets[round]+index];
    if(old.winner!==winner&&round<3)resetDouble(next.doubles,round+1,Math.floor(index/2));
    next.doubles.games[doubleOffsets[round]+index]={winner,scoreA,scoreB};return next;
  }
  // Highest round reached is awarded once per event, not added for every win.
  const singlesPoints=[0,5,10,20,35,60], doublesPoints=[0,5,10,20,35];
  function leaderboard(state){
    const d=upgrade(state).doubles, rows=new Map();
    function add(name,event,points){if(!name)return;const key=name.trim().toLowerCase(), row=rows.get(key)||{name,singles:0,doubles:0};row[event]=Math.max(row[event],points);rows.set(key,row);}
    state.seeds.forEach(name=>add(name,'singles',0));
    d.teams.forEach(team=>{add(team.first,'doubles',0);add(team.second,'doubles',0);});
    counts.forEach((count,r)=>{for(let i=0;i<count;i++){const winner=state.games[offsets[r]+i].winner;if(winner)add(winner,'singles',singlesPoints[r+1]);}});
    doubleCounts.forEach((count,r)=>{for(let i=0;i<count;i++){const winner=d.games[doubleOffsets[r]+i].winner;if(winner!=='' && d.teams[Number(winner)]){const team=d.teams[Number(winner)];add(team.first,'doubles',doublesPoints[r+1]);add(team.second,'doubles',doublesPoints[r+1]);}}});
    return [...rows.values()].map(row=>({...row,total:row.singles+row.doubles})).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
  }
  return {empty,players,setSeeds,setResult,counts,offsets,upgrade,teamName,doublePlayers,setTeam,setDoubleResult,doubleCounts,doubleOffsets,leaderboard,singlesPoints,doublesPoints};
});
