import './style.css';
import {createRealtimeClient} from '@neon/realtime/client';
import type {RoomState,Role} from '../server/engine';
const API=import.meta.env.VITE_API_URL;
const root=document.querySelector<HTMLDivElement>('#app')!;
const key='xo-guest-v1', lastRoomKey='xo-rejoin-room';
let token=localStorage.getItem(key)||'',name=localStorage.getItem('xo-name')||'';
let state:RoomState|null=null,role:Role='spectator',pending=false,connection='Connecting',message='',copied=false;
let newCell=-1;
let client:ReturnType<typeof createRealtimeClient>|undefined,sub:any,renewTimer:any,fallbackTimer:any,epoch=0;
const esc=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const mark=(v:string)=>`<span class="mark ${v.toLowerCase()}" aria-hidden="true">${v==='X'?'×':'○'}</span>`;
const logo=`<a class="logo" href="#" aria-label="X O home"><span>×</span><span>○</span><i>YOUR MOVE.</i></a>`;
function shell(content:string){root.innerHTML=`<main><header>${logo}<span class="header-note">A game between friends.</span></header>${content}<footer>Three in a row. One friendly rivalry.</footer></main>`;root.querySelector('.logo')?.addEventListener('click',e=>{e.preventDefault();leave();});}
async function request(path:string,data?:object,session=true){
 const response=await fetch(API+path,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json'}:{}),...(session&&token?{Authorization:`Bearer ${token}`}:{})},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(20000),credentials:'omit'});
 const result=await response.json();if(!response.ok){const error:any=new Error(result.error||'Could not connect. Please try again.');error.status=response.status;throw error;}return result;
}
async function session(){if(token)return;const result=await request('/session',{},false);token=result.token;localStorage.setItem(key,token);}
function codeFromLink(){return location.hash.slice(1).split('/')[0].toUpperCase();}
function landing(code=codeFromLink()){
 const recent=localStorage.getItem(lastRoomKey);
 shell(`<section class="intro"><div class="eyebrow"><span class="tiny-dot"></span> GOOD COMPANY. GREAT RIVALRY.</div><h1>Small board.<br><em>Big bragging rights.</em></h1><p>Challenge a friend to X O. Send a link,<br class="desktop"> make your move, demand a rematch.</p></section><section class="lobby"><div class="lobby-art" aria-hidden="true"><div>×</div><div>○</div><div>×</div><div>○</div><div>×</div><div>○</div><div>○</div><div>×</div><div>×</div></div><form id="lobby-form"><div class="section-label">LET’S PLAY</div><label for="name">Your name</label><input id="name" name="name" maxlength="24" placeholder="What should we call you?" autocomplete="nickname" value="${esc(name)}" required><button class="primary" id="create" type="button">Create a room <span>↗</span></button><div class="divider"><span>or join the fun</span></div><label for="code">Room code</label><div class="join-row"><input id="code" name="code" maxlength="6" placeholder="ABC234" autocapitalize="characters" spellcheck="false" autocomplete="off" value="${esc(code)}"><button class="secondary" type="submit">Join room</button></div><button type="button" class="text-button" id="watch">Just here to watch? <u>Join as a spectator</u></button>${!code&&recent&&token?`<button class="text-button" type="button" id="rejoin">Rejoin last room</button>`:''}<p class="form-error" role="alert">${esc(message)}</p><p class="privacy-note">2 players · Spectators welcome · No sign-up</p></form></section>`);
 const form=root.querySelector<HTMLFormElement>('form')!;
 const start=async(mode:string)=>{if(pending||!form.reportValidity())return;const enteredName=(root.querySelector<HTMLInputElement>('#name')!.value).trim();const code=root.querySelector<HTMLInputElement>('#code')!.value.trim().toUpperCase();
 if(mode!=='create'&&!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code)){root.querySelector('.form-error')!.textContent='Enter the six-character room code.';return;}
 pending=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);root.querySelector('.form-error')!.textContent='Opening your room…';
 try{await session();name=enteredName;localStorage.setItem('xo-name',name);const data=await request(mode==='create'?'/rooms':`/rooms/${code}/join`,mode==='create'?{name}:{name,mode});state=data.state;role=data.role;localStorage.setItem(lastRoomKey,state!.code);message='';history.replaceState(null,'',`#${state!.code}`);connection='Connecting';pending=false;game();connect();}
 catch(e:any){if(e.status===401){token='';localStorage.removeItem(key);}root.querySelector('.form-error')!.textContent=e.message||'Connection failed. Please try again.';}
 finally{pending=false;form.querySelectorAll('button').forEach(b=>b.disabled=false);}
 };
 form.addEventListener('submit',e=>{e.preventDefault();start('play');});root.querySelector('#create')!.addEventListener('click',()=>start('create'));root.querySelector('#watch')!.addEventListener('click',()=>start('watch'));
 root.querySelector('#rejoin')?.addEventListener('click',()=>{history.replaceState(null,'','#'+recent);landing(recent!);restore();});
}
function statusText(){if(!state)return '';if(state.status==='ended')return 'The host ended this room.';if(state.status==='waiting')return 'Waiting for your challenger…';if(state.status==='won')return `${state.players[state.winner!]!.name} wins!`;if(state.status==='draw')return 'A very diplomatic draw.';return state.turn===role?'Your move. Make it count.':`${state.players[state.turn]!.name}’s move.`;}
function game(){if(!state)return;const s=state;const ended=s.status==='ended';const finished=s.status==='won'||s.status==='draw';const playable=connection==='Live'||connection==='Syncing';
 shell(`<section class="game-top"><div><div class="eyebrow">THE FRIENDLY RIVALRY</div><h1>Let’s make<br><em>our marks.</em></h1></div><div class="room-box"><span>ROOM CODE</span><strong>${s.code}</strong>${ended?'':`<button class="text-button" id="copy">${copied?'✓ Link copied':'Copy invite ↗'}</button>`}</div></section><section class="arena"><div class="match-info"><span class="round">ROUND ${s.round.toString().padStart(2,'0')}</span><span class="connection ${connection==='Live'?'live':''}" role="status">● ${esc(connection)}</span></div><div class="players">${(['X','O'] as const).map(m=>`<div class="player ${s.turn===m&&s.status==='playing'?'active':''}">${mark(m)}<div><strong>${esc(s.players[m]?.name||'Open seat')}</strong><small><span class="presence ${s.presence?.[m]||''}">${s.players[m]?(s.presence?.[m]==='left'?'Left the room':s.presence?.[m]==='offline'?'Offline':role===m?'That’s you · Here':`Playing ${m} · Here`):'Invite a friend'}</span></small></div></div>`).join('')}</div><h2 class="turn-text" aria-live="polite">${esc(statusText())}</h2><div class="board ${finished?'finished':''}" role="group" aria-label="Tic-tac-toe board">${s.board.map((m,i)=>`<button class="cell ${i===newCell?'placed':''} ${m?m.toLowerCase():''} ${s.winningLine.includes(i)?'winning':''}" data-cell="${i}" aria-label="Row ${Math.floor(i/3)+1}, column ${i%3+1}: ${m||'empty'}" ${pending||!playable||s.status!=='playing'||s.turn!==role||m?'disabled':''}>${m?mark(m):''}</button>`).join('')}</div><p class="game-message" role="status">${esc(message|| (ended?'This room is closed. Start a new one to play again.':role==='spectator'?'You’re watching. Enjoy the rivalry.':s.status==='waiting'?'Copy the invite above and send it to a friend.':finished?'A rematch is always a good idea.':'Get three in a row. Horizontally, vertically, diagonally.'))}</p>${finished&&role!=='spectator'?`<button class="primary rematch" id="rematch" ${pending||s.rematch[role]?'disabled':''}>${s.rematch[role]?'Waiting for your opponent…':s.rematch[role==='X'?'O':'X']?'Accept rematch ↗':'One more round ↗'}</button>`:''}<div class="score"><div><span class="score-x">X WINS</span><strong>${s.score.X}</strong></div><div><span>DRAWS</span><strong>${s.score.draw}</strong></div><div><span class="score-o">O WINS</span><strong>${s.score.O}</strong></div></div><div class="room-bottom"><span>${ended?'Room closed':s.spectators+' spectator'+(s.spectators===1?'':'s')+' here'}</span><div class="room-actions"><button class="text-button" id="leave" ${pending?'disabled':''}>${ended?'Back to X O':'Leave room'}</button>${role==='X'&&!ended?`<button class="text-button end" id="end" ${pending?'disabled':''}>End game for everyone</button>`:''}</div></div></section>`);
 newCell=-1;
 root.querySelectorAll<HTMLButtonElement>('[data-cell]').forEach(b=>b.addEventListener('click',()=>mutate('move',{index:Number(b.dataset.cell),round:s.round})));
 root.querySelector('#rematch')?.addEventListener('click',()=>mutate('rematch',{round:s.round}));root.querySelector('#leave')!.addEventListener('click',leave);
 root.querySelector('#end')?.addEventListener('click',()=>{if(confirm('End this game for everyone? Nobody will be able to rejoin.'))void mutate('end',{});});
 root.querySelector('#copy')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.href);copied=true;game();setTimeout(()=>{copied=false;if(state)game();},2500);}catch{message=`Invite link: ${location.href}`;game();}});
}
function apply(next:RoomState){if(!state||next.code!==state.code||next.revision<state.revision)return;newCell=next.board.findIndex((v,i)=>v!==null&&state!.board[i]===null);state=next;if(next.status==='ended'){stop();if(localStorage.getItem(lastRoomKey)===next.code)localStorage.removeItem(lastRoomKey);connection='Ended';message='';}game();}
async function mutate(action:string,data:object){if(pending||!state)return;pending=true;message='';game();try{const result=await request(`/rooms/${state.code}/${action}`,data);apply(result.state);}catch(e:any){message=e.message||'Connection interrupted. Refreshing the board…';try{await refresh();}catch{}}finally{pending=false;game();}}
async function refresh(){if(!state||state.status==='ended')return;const current=state.code;const result=await request(`/rooms/${current}/presence`,{});if(state?.code!==current)return;role=result.role;apply(result.state);}
function stop(){epoch++;clearInterval(renewTimer);clearInterval(fallbackTimer);sub?.unsubscribe();client?.close();sub=undefined;client=undefined;}
async function connect(){stop();const generation=epoch;if(!state||state.status==='ended')return;const code=state.code;
 const renew=async()=>{const data=await request(`/rooms/${code}/live`,{});if(generation!==epoch)return;if(sub){sub.renew(data.query);return;}client=createRealtimeClient({url:data.url});sub=client.subscribe(data.query);sub.onChange((snapshot:any)=>{if(generation!==epoch)return;connection=snapshot.status==='live'?'Live':snapshot.status==='error'?'Syncing':'Reconnecting';if(snapshot.data?.length){let next=snapshot.data[0].state;if(typeof next==='string')next=JSON.parse(next);apply(next);}else game();if(snapshot.status==='stale')renew().catch(()=>{});});};
 try{await renew();}catch{if(generation===epoch){connection='Syncing';game();}}
 if(generation!==epoch)return;
 renewTimer=setInterval(()=>renew().catch(()=>{connection='Syncing';game();}),4*60*1000);
 // Authoritative refresh also covers foregrounding, expired sockets and network outages.
 fallbackTimer=setInterval(async()=>{if(generation!==epoch||document.hidden)return;try{await refresh();if(generation!==epoch)return;if(connection!=='Live'){connection='Syncing';game();if(!sub)await renew();}}catch{connection='Offline';game();}},4000);
}
async function leave(){
 if(pending)return;
 if(state&&state.status!=='ended'){
  const code=state.code;pending=true;game();
  try{await request(`/rooms/${code}/leave`,{});}
  catch(e:any){if(e.status!==410){pending=false;message=e.message||'Could not leave the room. Try again.';game();return;}}
 }
 stop();state=null;pending=false;message='';history.replaceState(null,'',location.pathname);landing('');
}
window.addEventListener('online',()=>{if(state){refresh().catch(()=>{});connect();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state){refresh().catch(()=>{});connect();}});
window.addEventListener('hashchange',()=>{stop();state=null;message='';landing();restore();});
window.addEventListener('beforeunload',stop);
async function restore(){const code=codeFromLink();if(!token||!code)return;try{const data=await request(`/rooms/${code}`);if(codeFromLink()!==code)return;const restored=data.state.status==='ended'?data:await request(`/rooms/${code}/rejoin`,{});if(codeFromLink()!==code)return;state=restored.state;role=restored.role;connection=state!.status==='ended'?'Ended':'Connecting';if(state!.status==='ended')localStorage.removeItem(lastRoomKey);else localStorage.setItem(lastRoomKey,code);game();connect();}catch(e:any){if(e.status===401){token='';localStorage.removeItem(key);}if([404,410].includes(e.status)&&localStorage.getItem(lastRoomKey)===code)localStorage.removeItem(lastRoomKey);if(e.status!==403){message=e.message;landing(code);}}}
landing();restore();
