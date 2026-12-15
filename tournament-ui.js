(function(){
  'use strict';
  let state=null, cloud=null, editing=false, saving=false, error='', mode='singles';
  const el=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const roundNames=['Round of 32','Round of 16','Quarterfinals','Semifinals','Championship'];
  function render(){
    el('tournamentStatus').textContent=error || (!state?'Connecting to tournament…':editing?'Editor unlocked · changes are shared with everyone.':'View only · unlock the editor on the Matches page to make changes.');
    document.querySelectorAll('[data-tournament-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tournamentMode===mode)));
    el('tournamentByes').hidden=!editing || !state;
    el('tournamentByes').disabled=saving;
    if(!state){el('bracket').innerHTML='';return;}
    const doubles=mode==='doubles', counts=doubles?Tournament.doubleCounts:Tournament.counts, offsets=doubles?Tournament.doubleOffsets:Tournament.offsets;
    const games=doubles?state.doubles.games:state.games;
    const name=id=>doubles ? (id===''?'':Tournament.teamName(state.doubles.teams[Number(id)])) : id;
    const champion=name(games[games.length-1].winner);
    el('tournamentChampion').textContent=champion?`🏆 ${doubles?'Doubles':'Singles'} champion: ${champion}`:'🏆 The champion awaits';
    el('bracket').innerHTML=counts.map((count,round)=>{const roundName=roundNames[round+(doubles?1:0)];return `<section class="bracket-round"><h3>${roundName}</h3><div class="bracket-games">${Array.from({length:count},(_,i)=>{
      const pair=doubles?Tournament.doublePlayers(state,round,i):Tournament.players(state,round,i), game=games[offsets[round]+i], ready=pair.every(Boolean), disabled=!editing||!ready||saving;
      const row=(id,score,side)=>{const display=name(id), slot=i*2+(side==='B'?1:0);const label=round===0&&editing?`<button type="button" class="seed-button" data-seed="${slot}" aria-label="Edit ${doubles?'team':'player'} ${slot+1}">${esc(display||'+ Add '+(doubles?'team':'player'))} <span aria-hidden="true">✎</span></button>`:`<span title="${esc(display||'To be decided')}">${esc(display||'To be decided')}</span>`;
        return `<div class="bracket-player ${display && game.winner===id?'winner':''}">${label}${round===0&&editing&&display?`<button type="button" class="seed-remove" data-remove-seed="${slot}" aria-label="Remove ${esc(display)}">×</button>`:""}<input aria-label="${esc(roundName)} match ${i+1}, ${side} score" name="score${side}" type="number" min="0" max="99" step="1" value="${score??''}" ${disabled?'disabled':''}></div>`;};
      return `<form class="bracket-game" data-round="${round}" data-index="${i}"><div class="game-label">MATCH ${i+1}${game.bye ? " · BYE" : ""}</div>${row(pair[0],game.scoreA,'A')}${row(pair[1],game.scoreB,'B')}${editing?`<label class="advance-label">Advance <select name="winner" aria-label="Choose who advances" ${disabled?'disabled':''}><option value="">Choose winner</option>${pair.map(id=>id?`<option value="${esc(id)}" ${game.winner===id?'selected':''}>${esc(name(id))}</option>`:'').join('')}</select></label><button class="bracket-save" ${disabled?'disabled':''}>${game.winner?"Update result":"Save result"}</button>${game.winner && !game.bye?` <button type="button" class="clear-game" data-clear="${round}:${i}">Clear result</button>`:""}`:''}</form>`;
    }).join('')}</div></section>`;}).join('');
    const rows=Tournament.leaderboard(state);let last=null,rank=0;
    el('tournamentLeaderboard').innerHTML=rows.map((row,i)=>{if(row.total!==last)rank=i+1;last=row.total;const lines=Tournament.matchBreakdown(state,row.name);const details=lines.map(item=>`<li>${esc(item.event)} · ${esc(item.round)} · match ${item.match}: ${esc(item.score)} → +${item.points}${item.bye?' (bye)':item.round==='Final'?' (final)':''}</li>`).join('') || '<li>No recorded wins yet.</li>';return `<tr><td>${rank}</td><td><details class="tournament-breakdown"><summary>${esc(row.name)}</summary><p>Singles: ${row.singles} placement + ${row.singlesBonus} bonus<br>Doubles: ${row.doubles} placement + ${row.doublesBonus} bonus<br>Total: ${row.total}</p><ul>${details}</ul></details></td><td>${row.singles} + ${row.singlesBonus}</td><td>${row.doubles} + ${row.doublesBonus}</td><td>${row.total}</td></tr>`;}).join('')||'<tr><td colspan="5">Players will appear here when added to a bracket.</td></tr>';
  }
  async function save(next){
    saving=true;error='';render();
    try { await cloud.saveTournament(next,state.revision); }
    catch(e){error=e.message||'Could not save the tournament.';}
    finally{saving=false;render();}
  }
  el('tournamentByes').onclick=()=>{
    if(!state||!editing||saving)return;
    const doubles=mode==='doubles';
    const entries=doubles?state.doubles.teams.filter(team=>Tournament.teamName(team)).length:state.seeds.filter(Boolean).length;
    if(entries<2){error='Enter at least two players or teams before applying byes.';render();return;}
    if(!confirm(`Apply byes to empty ${doubles?'doubles':'singles'} starting slots? Do this only after registration is complete. Byes advance players without a score or bonus and can change placement points.`))return;
    save(Tournament.applyByes(state,doubles));
  };
  document.querySelectorAll('[data-tournament-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.tournamentMode;error='';render();});
  el('bracket').onclick=e=>{
    const clear=e.target.closest('[data-clear]');
    if(clear && editing && !saving){const [round,index]=clear.dataset.clear.split(':').map(Number);if(confirm('Clear this result? Any affected later-round results will also be cleared.'))save(Tournament.clearResult(state,round,index,mode==='doubles'));return;}
    const remove=e.target.closest('[data-remove-seed]');
    if(remove && editing && !saving){const slot=Number(remove.dataset.removeSeed);if(!confirm('Remove this entry? Its match and any affected later-round results will be cleared.'))return;try{let next;if(mode==='doubles')next=Tournament.setTeam(state,slot,'','');else {const seeds=state.seeds.slice();seeds[slot]='';next=Tournament.setSeeds(state,seeds);}save(next);}catch(err){error=err.message;render();}return;}
    const button=e.target.closest('[data-seed]');if(!button||!editing||saving)return;const slot=Number(button.dataset.seed);try{
    let next;
    if(mode==='singles'){
      const input=prompt(`Player ${slot+1} name (leave blank to clear):`,state.seeds[slot]);if(input===null)return;
      const seeds=state.seeds.slice();seeds[slot]=input;next=Tournament.setSeeds(state,seeds);
      if(JSON.stringify(next.games)!==JSON.stringify(state.games)&&!confirm('Changing this player clears affected match results and later rounds. Continue?'))return;
    }else{
      const team=state.doubles.teams[slot],first=prompt(`Team ${slot+1}: first player (leave both blank to clear):`,team.first);if(first===null)return;
      const second=prompt(`Team ${slot+1}: second player:`,team.second);if(second===null)return;
      next=Tournament.setTeam(state,slot,first,second);
      if(JSON.stringify(next.doubles.games)!==JSON.stringify(state.doubles.games)&&!confirm('Changing this team clears affected match results and later rounds. Continue?'))return;
    }
    save(next);
  }catch(err){error=err.message;render();}};
  el('bracket').onsubmit=e=>{e.preventDefault();const form=e.target;try{
    const round=Number(form.dataset.round), index=Number(form.dataset.index), data=new FormData(form);
    if(data.get('scoreA')===''||data.get('scoreB')==='')throw Error('Enter both scores.');
    const doubles=mode==='doubles', games=doubles?state.doubles.games:state.games, offsets=doubles?Tournament.doubleOffsets:Tournament.offsets;
    const next=(doubles?Tournament.setDoubleResult:Tournament.setResult)(state,round,index,Number(data.get('scoreA')),Number(data.get('scoreB')),data.get('winner'));
    const old=games[offsets[round]+index];
    if(old.winner && old.winner!==data.get('winner') && !confirm('Changing the winner clears affected later-round results. Continue?'))return;
    save(next);
  }catch(err){error=err.message;render();}};
  window.TournamentUI={connect(api){cloud=api;api.subscribeTournament(data=>{state=data;error='';render();},e=>{error=e.code==='permission-denied'?'Tournament storage is not enabled yet. Ask the site admin to deploy the tournament Firestore rules.':`Could not load tournament: ${e.message}`;render();});},setEditor(value){if(editing!==value){editing=value;render();}}};
  render();
})();
