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
  return {empty,players,setSeeds,setResult,counts,offsets};
});
