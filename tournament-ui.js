(function(){
  'use strict';
  let state=null, cloud=null, editing=false, saving=false, error='', seedsDirty=false;
  const el=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const roundNames=['Round of 32','Sweet 16','Quarterfinals','Semifinals','Championship'];
  function render(){
    el('tournamentStatus').textContent=error || (!state?'Connecting to tournament…':editing?'Editor unlocked · changes are shared with everyone.':'View only · unlock the editor on the Matches page to make changes.');
    el('tournamentSetup').hidden=!editing || !state;
    if(!state){el('bracket').innerHTML='';return;}
    const champ=state.games[30].winner;
    el('tournamentChampion').textContent=champ?`🏆 Champion: ${champ}`:'🏆 The champion awaits';
    el('bracket').innerHTML=Tournament.counts.map((count,round)=>`<section class="bracket-round"><h3>${roundNames[round]}</h3><div class="bracket-games">${Array.from({length:count},(_,i)=>{
      const pair=Tournament.players(state,round,i), game=state.games[Tournament.offsets[round]+i], ready=pair.every(Boolean), disabled=!editing||!ready||saving;
      const row=(name,score,side)=>`<div class="bracket-player ${name && game.winner===name?'winner':''}"><span title="${esc(name||'To be decided')}">${esc(name||'To be decided')}</span><input aria-label="${esc(roundNames[round])} match ${i+1}, ${side} score" name="score${side}" type="number" min="0" max="99" step="1" value="${score??''}" ${disabled?'disabled':''}></div>`;
      return `<form class="bracket-game" data-round="${round}" data-index="${i}"><div class="game-label">MATCH ${i+1}</div>${row(pair[0],game.scoreA,'A')}${row(pair[1],game.scoreB,'B')}${editing?`<label class="advance-label">Advance <select name="winner" aria-label="Choose who advances" ${disabled?'disabled':''}><option value="">Choose winner</option>${pair.map(n=>n?`<option value="${esc(n)}" ${game.winner===n?'selected':''}>${esc(n)}</option>`:'').join('')}</select></label><button class="bracket-save" ${disabled?'disabled':''}>Save result</button>`:''}</form>`;
    }).join('')}</div></section>`).join('');
  }
  async function save(next){
    saving=true;error='';render();
    try { await cloud.saveTournament(next,state.revision); }
    catch(e){error=e.message||'Could not save the tournament.';}
    finally{saving=false;render();}
  }
  el('tournamentSeeds').oninput=()=>{seedsDirty=true;};
  el('tournamentSeedForm').onsubmit=e=>{e.preventDefault();try{
    const lines=el('tournamentSeeds').value.replace(/\r/g,'').split('\n');
    if(lines.length>32)throw Error('Use at most 32 lines.');while(lines.length<32)lines.push('');
    const next=Tournament.setSeeds(state,lines);
    if(JSON.stringify(next.games)!==JSON.stringify(state.games)&&!confirm('Changing these players will clear affected match results and later rounds. Continue?'))return;
    seedsDirty=false; save(next);
  }catch(e){error=e.message;render();}};
  el('bracket').onsubmit=e=>{e.preventDefault();const form=e.target;try{
    const round=Number(form.dataset.round), index=Number(form.dataset.index), data=new FormData(form);
    if(data.get('scoreA')===''||data.get('scoreB')==='')throw Error('Enter both scores.');
    const next=Tournament.setResult(state,round,index,Number(data.get('scoreA')),Number(data.get('scoreB')),data.get('winner'));
    const old=state.games[Tournament.offsets[round]+index];
    if(old.winner && old.winner!==data.get('winner') && !confirm('Changing the winner clears affected later-round results. Continue?'))return;
    save(next);
  }catch(err){error=err.message;render();}};
  window.TournamentUI={connect(api){cloud=api;api.subscribeTournament(data=>{state=data; if(!seedsDirty) el('tournamentSeeds').value=data.seeds.join('\n'); error='';render();},e=>{error=e.code==='permission-denied'?'Tournament storage is not enabled yet. Ask the site admin to deploy the tournament Firestore rules.':`Could not load tournament: ${e.message}`;render();});},setEditor(value){if(editing!==value){editing=value;render();}}};
  render();
})();
