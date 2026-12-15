import {initializeApp} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import {getFirestore, doc, onSnapshot, runTransaction, connectFirestoreEmulator} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";
import {firebaseConfig, databaseId, editorCode, localEmulator} from "./static-config.mjs";

const db = getFirestore(initializeApp(firebaseConfig), databaseId);
if (localEmulator && ["localhost","127.0.0.1","[::1]"].includes(location.hostname)) {
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
const ref = doc(db, "clubPublic", "carroll-pingpong");
const sessionKey = "carroll-pingpong-static-editor";
let unlocked = false;
try { unlocked = sessionStorage.getItem(sessionKey) === editorCode; } catch {}

export function editorOpen() { return unlocked; }
export function unlock(code) {
  if (code !== editorCode) throw new Error("Incorrect editor password.");
  unlocked = true;
  try { sessionStorage.setItem(sessionKey, editorCode); } catch {}
}
export function lock() {
  unlocked = false;
  try { sessionStorage.removeItem(sessionKey); } catch {}
}
function visible(data) { return {...data,matches:data.matches.filter(m=>m.status!=="pending"),pendingMatches:data.matches.filter(m=>m.status==="pending")}; }
function read(snapshot) {
  if (!snapshot.exists()) throw new Error("Club data hasn’t been imported into the static site yet.");
  const {version, players, matches, ratingSystem, revision} = snapshot.data();
  if (version !== 2 || !Array.isArray(players) || !Array.isArray(matches) ||
      !["glicko-1", "point-share-glicko-1", "active-score-glicko-1"].includes(ratingSystem?.name) || !Number.isSafeInteger(revision)) {
    throw new Error("The club data is invalid. Ask a club admin to check the backup.");
  }
  if (players.some(p=>p.doubles) && !players.every(p=>p.doubles &&
      Number.isFinite(p.doubles.elo) && Number.isFinite(p.doubles.rd) && p.doubles.rd > 0 && p.doubles.rd <= 350 &&
      Number.isInteger(p.doubles.wins) && p.doubles.wins >= 0 && Number.isInteger(p.doubles.losses) && p.doubles.losses >= 0)) {
    throw new Error("The doubles ratings are incomplete. Ask a club admin to check the backup.");
  }
  return {version, players, matches, ratingSystem, revision};
}
export function subscribe(onData,onError) {
  return onSnapshot(ref, snapshot => {
    let state;
    try { state = read(snapshot); } catch (error) { onError(error); return; }
    onData(visible(state));
  }, onError);
}
export async function change(operation, payload, revision) {
  if (operation !== "submitMatch" && !unlocked) throw new Error("Unlock the editor first.");
  const submissionId = operation === "submitMatch" ? crypto.randomUUID() : null;
  const {playerName,addPlayer,updatePlayer,deletePlayer,undoMatch} = globalThis.ClubActions;
  return runTransaction(db, async tx => {
    const data = read(await tx.get(ref));
    if (data.revision !== revision) throw new Error("The club data changed. Check the updated roster or results and try again.");
    switch (operation) {
      case "submitMatch": globalThis.MatchSubmissions.submit(data,payload,submissionId); break;
      case "approveSubmission": globalThis.MatchSubmissions.approve(data,payload.id,{username:"Club editor"}); break;
      case "rejectSubmission": globalThis.MatchSubmissions.reject(data,payload.id,{username:"Club editor"}); break;
      case "addPlayer": addPlayer(data,playerName(payload.name)); break;
      case "updatePlayer": updatePlayer(data,payload); break;
      case "deletePlayer": deletePlayer(data,playerName(payload.name)); break;
      case "undoMatch": undoMatch(data); break;
      default: throw new Error("Unknown club operation.");
    }
    data.revision++;
    tx.set(ref,data);
    return visible(data);
  });
}

// Separate shared bracket; this does not change club ratings or match history.
const tournamentRef = doc(db, "clubPublic", "carroll-tournament");
export function subscribeTournament(onData,onError) {
  return onSnapshot(tournamentRef, snapshot => {
    const data = snapshot.exists() ? snapshot.data() : globalThis.Tournament.empty();
    if (data.version !== 1 || !Number.isSafeInteger(data.revision) || !Array.isArray(data.seeds) || data.seeds.length !== 32 || !Array.isArray(data.games) || data.games.length !== 31) { onError(new Error("Invalid tournament data.")); return; }
    if (data.doubles && (!Array.isArray(data.doubles.teams) || data.doubles.teams.length !== 16 || !Array.isArray(data.doubles.games) || data.doubles.games.length !== 15)) { onError(new Error("Invalid doubles bracket data.")); return; }
    onData(globalThis.Tournament.upgrade(data));
  }, onError);
}
export async function saveTournament(next, revision) {
  if (!unlocked) throw new Error("Unlock the editor first.");
  return runTransaction(db, async tx => {
    const snapshot = await tx.get(tournamentRef);
    const current = snapshot.exists() ? snapshot.data().revision : 0;
    if (current !== revision) throw new Error("The bracket changed elsewhere. Review the latest version and try again.");
    tx.set(tournamentRef,{...next,revision:current+1});
  });
}
