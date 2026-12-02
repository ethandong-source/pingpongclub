(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory(require('./club-actions'));
  else root.MatchSubmissions=factory(root.ClubActions);
})(globalThis,function(actions){
  'use strict';
  const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
  function body(db,input){
    const type=input.type||'singles',size=type==='doubles'?2:1;
    if(!['singles','doubles'].includes(type))fail(400,'Choose singles or doubles.');
    const names=type==='doubles'?[input.winnerNames,input.loserNames]:[[input.winnerName],[input.loserName]];
    if(!names.every(t=>Array.isArray(t)&&t.length===size&&t.every(n=>typeof n==='string'&&n.trim())))fail(400,'Choose every player.');
    if(new Set(names.flat().map(n=>n.toLowerCase())).size!==size*2)fail(400,'Choose different players for every position.');
    if(db && names.flat().some(n=>!db.players.some(p=>p.name===n&&!p.archived)))fail(400,'Choose available players for every position.');
    const {winnerScore:w,loserScore:l}=input;
    if(!Number.isInteger(w)||!Number.isInteger(l)||l<0||w>99||w<=l)fail(400,"Scores must be integers from 0–99, with the winner's score higher.");
    return {type,...(type==='doubles'?{winnerNames:[...names[0]],loserNames:[...names[1]]}:{winnerName:names[0][0],loserName:names[1][0]}),winnerScore:w,loserScore:l};
  }
  function validatePending(m){
    const clean=body(null,m);
    if(m.status!=='pending'||typeof m.id!=='string'||!m.id||m.id.length>100||!Number.isFinite(Date.parse(m.submittedAt)))fail(400,'Invalid pending match.');
    return {...clean,status:'pending',id:m.id,submittedAt:m.submittedAt,date:m.submittedAt,score:`${clean.winnerScore}-${clean.loserScore}`};
  }
  function submit(db,input,id,date=new Date().toISOString()){
    const clean=body(db,input);
    if(db.matches.some(m=>m.id===id))fail(409,'This result has already been submitted.');
    if(db.matches.filter(m=>m.status==='pending').length>=100)fail(409,'The review queue is full. Ask an admin to review pending games.');
    const pending=validatePending({...clean,status:'pending',id,submittedAt:date});
    db.matches.push(pending);return pending;
  }
  function requireAdmin(admin){if(!admin?.username)fail(403,'Unlock the admin editor to review games.');}
  function approve(db,id,admin){
    requireAdmin(admin);
    const index=db.matches.findIndex(m=>m.status==='pending'&&m.id===id);
    if(index<0)fail(409,'This result has already been reviewed or removed.');
    const pending=db.matches[index];
    const result=actions.addMatch(db,body(db,pending),admin);
    Object.assign(result.match,{status:'confirmed',submissionId:pending.id,submittedAt:pending.submittedAt,confirmedAt:result.match.date});
    db.matches.splice(index,1);
    return result;
  }
  function reject(db,id,admin){
    requireAdmin(admin);
    const index=db.matches.findIndex(m=>m.status==='pending'&&m.id===id);
    if(index<0)fail(409,'This result has already been reviewed or removed.');
    db.matches.splice(index,1);return {success:true};
  }
  function publicState(data){return {...data,matches:data.matches.filter(m=>m.status!=='pending'),pendingMatches:data.matches.filter(m=>m.status==='pending')};}
  function storageState(view){const {pendingMatches=[],...data}=view;return {...data,matches:[...data.matches,...pendingMatches]};}
  return {body,validatePending,submit,approve,reject,publicState,storageState};
});
