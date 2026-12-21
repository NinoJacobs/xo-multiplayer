import {Hono} from 'hono';
import {cors} from 'hono/cors';
import {bodyLimit} from 'hono/body-limit';
import {randomInt,randomUUID} from 'node:crypto';
import {attachDatabasePool} from '@neon/functions';
import {createRealtime,rawSql} from '@neon/realtime/server';
import {authFor,pool,origins} from './auth.js';
import {GameError,initialState,play,voteRematch,type RoomState,type Role,type Presence} from './engine.js';
attachDatabasePool(pool);
const live=createRealtime({secret:process.env.LIVE_SECRET||process.env.NEON_REALTIME_SECRET!,db:'neondb'});
const app=new Hono<{Variables:{uid:string}}>();
app.use('*',async(c,next)=>{const origin=c.req.header('Origin');if(origin&&!origins.includes(origin))return c.json({error:'Origin is not allowed.'},403);c.header('Cache-Control','no-store');await next();});
app.use('*',cors({origin:origins,allowHeaders:['Content-Type','Authorization'],allowMethods:['GET','POST','OPTIONS'],maxAge:3600}));
app.use('*',bodyLimit({maxSize:4096,onError:c=>c.json({error:'Request too large.'},413)}));
app.onError((e,c)=>{if(e instanceof GameError)return c.json({error:e.message},e.status as any);console.error('API failure:',e.name,e.message.replace(/postgres[^\s]*/g,'[redacted]'));return c.json({error:'The game server is temporarily unavailable. Please try again.'},503);});
app.get('/health',c=>c.json({ok:true,game:'XO'}));
async function limit(principal:string,bucket:string,max:number){const r=await pool.query(`INSERT INTO xo_limits(principal,bucket,count,expires_at) VALUES($1,$2,1,now()+interval '2 hours') ON CONFLICT(principal,bucket) DO UPDATE SET count=xo_limits.count+1 RETURNING count`,[principal,bucket]);if(r.rows[0].count>max)throw new GameError(429,'Too many requests. Please wait a minute and try again.');}
app.post('/session',async c=>{
 await limit('signup',String(Math.floor(Date.now()/3600000)),500);
 const response=await authFor(new URL(c.req.url).origin).api.signInAnonymous({asResponse:true,headers:new Headers({'Content-Type':'application/json'})});
 if(!response.ok)throw new GameError(503,'Could not start your guest session. Please try again.');
 const body=await response.json();const token=response.headers.get('set-auth-token')||body.token;
 if(!token)throw new Error('Session token missing');
 return c.json({token,userId:body.user.id});
});
app.use('/rooms*',async(c,next)=>{
 const session=await authFor(new URL(c.req.url).origin).api.getSession({headers:c.req.raw.headers});
 if(!session)throw new GameError(401,'Your guest session expired. Reopen the game to start again.');
 c.set('uid',session.user.id);await limit(session.user.id,String(Math.floor(Date.now()/60000)),180);await next();
});
function nameOf(value:unknown){if(typeof value!=='string'||!value.trim()||value.trim().length>24)throw new GameError(400,'Enter a name with 1 to 24 characters.');return value.trim();}
function codeOf(value:string){if(!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(value))throw new GameError(400,'Enter the six-character room code.');return value;}
async function body(c:any){try{return await c.req.json();}catch{throw new GameError(400,'Send a valid JSON request.');}}
app.post('/rooms',async c=>{
 const name=nameOf((await body(c)).name),uid=c.get('uid');
 const db=await pool.connect();try{await db.query('BEGIN');
 // Serialize creation for the same verified identity, including simultaneous requests.
 await db.query('SELECT pg_advisory_xact_lock(hashtext($1))',[uid]);
 await db.query('DELETE FROM xo_rooms WHERE expires_at<now()');await db.query('DELETE FROM xo_limits WHERE expires_at<now()');
 const active=await db.query('SELECT count(*) FROM xo_rooms WHERE creator_id=$1 AND state->>\'status\'<>\'ended\'',[uid]);if(Number(active.rows[0].count)>=5)throw new GameError(429,'You have five active rooms. Reuse one, or try again tomorrow.');
 const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let code='';for(let i=0;i<6;i++)code+=alphabet[randomInt(alphabet.length)];
 const id=randomUUID(),state=initialState(code,name);
 await db.query('INSERT INTO xo_rooms(id,code,creator_id,x_id,state,expires_at) VALUES($1,$2,$3,$3,$4,$5)',[id,code,uid,state,state.expiresAt]);
 await db.query("INSERT INTO xo_members(room_id,user_id,role,display_name) VALUES($1,$2,'X',$3)",[id,uid,name]);await db.query('COMMIT');return c.json({state,role:'X'},201);
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
});
async function roomAction(c:any,action:string){
 const code=codeOf(c.req.param('code')),uid=c.get('uid'),input=action==='get'?{}:await body(c),db=await pool.connect();
 try{await db.query('BEGIN');const result=await db.query('SELECT * FROM xo_rooms WHERE code=$1 AND expires_at>now() FOR UPDATE',[code]);
 if(!result.rows.length)throw new GameError(404,'Room not found or expired. Check the code or create a new room.');
 const room=result.rows[0];let state:RoomState=room.state;
 const before=JSON.stringify(state);
 const membership=await db.query('SELECT role FROM xo_members WHERE room_id=$1 AND user_id=$2',[room.id,uid]);let role:Role|undefined=membership.rows[0]?.role;
 if(state.status==='ended'&&action!=='get'&&action!=='live'&&action!=='presence')throw new GameError(410,'The host ended this room.');
 if(action==='join'){
 const name=nameOf(input.name);if(!['play','watch'].includes(input.mode))throw new GameError(400,'Choose to play or watch.');
 if(!role||(role==='spectator'&&!room.o_id&&input.mode==='play')){
 const count=await db.query('SELECT count(*) FROM xo_members WHERE room_id=$1',[room.id]);if(!role&&Number(count.rows[0].count)>=50)throw new GameError(409,'This room is full.');
 if(!room.o_id&&input.mode==='play'){role='O';state.players.O={name};state.status='playing';await db.query('UPDATE xo_rooms SET o_id=$1 WHERE id=$2',[uid,room.id]);}
 else{role='spectator';}
 await db.query('INSERT INTO xo_members(room_id,user_id,role,display_name) VALUES($1,$2,$3,$4) ON CONFLICT(room_id,user_id) DO UPDATE SET role=EXCLUDED.role,display_name=EXCLUDED.display_name',[room.id,uid,role,name]);state.revision++;
 }
 }else if(!role)throw new GameError(403,'Join this room before viewing or playing.');
 if(state.status==='ended'&&!role)throw new GameError(410,'The host ended this room.');
 if(state.status!=='ended'){
  if(action==='end'){
   if(uid!==room.creator_id)throw new GameError(403,'Only the host can end this room.');
   state.status='ended';state.revision++;
  }else{
   if(action==='leave')await db.query('UPDATE xo_members SET explicitly_left=true WHERE room_id=$1 AND user_id=$2',[room.id,uid]);
   if(action==='join'||action==='rejoin')await db.query('UPDATE xo_members SET explicitly_left=false,last_seen=now() WHERE room_id=$1 AND user_id=$2',[room.id,uid]);
   if(['presence','move','rematch'].includes(action)){
    const touch=await db.query("UPDATE xo_members SET last_seen=now() WHERE room_id=$1 AND user_id=$2 AND NOT explicitly_left AND (last_seen<now()-interval '8 seconds' OR last_seen IS NULL) RETURNING role",[room.id,uid]);
    if(!touch.rowCount&&['move','rematch'].includes(action)){
     const check=await db.query('SELECT explicitly_left FROM xo_members WHERE room_id=$1 AND user_id=$2',[room.id,uid]);
     if(check.rows[0]?.explicitly_left)throw new GameError(409,'Rejoin the room before playing.');
    }
   }
   const members=await db.query("SELECT role, CASE WHEN explicitly_left THEN 'left' WHEN last_seen>now()-interval '30 seconds' THEN 'here' ELSE 'offline' END AS presence FROM xo_members WHERE room_id=$1",[room.id]);
   const presence:Partial<Record<'X'|'O',Presence>>={};let spectators=0;
   for(const member of members.rows){
    if(member.role==='X'||member.role==='O')presence[member.role as 'X'|'O']=member.presence;
    else if(member.presence==='here')spectators++;
   }
   if(presence.X!==state.presence?.X||presence.O!==state.presence?.O||spectators!==state.spectators){state.presence=presence;state.spectators=spectators;state.revision++;}
  }
 }
 if(action==='move')state=play(state,role!,input.index,input.round);
 if(action==='rematch')state=voteRematch(state,role!,input.round);
 if(before!==JSON.stringify(state))await db.query('UPDATE xo_rooms SET state=$1 WHERE id=$2',[state,room.id]);
 let query;if(action==='live')query=await live.seal({query:rawSql('SELECT r.id, r.state FROM xo_rooms r JOIN xo_members m ON m.room_id=r.id WHERE m.user_id=$1 AND r.code=$2',[uid,code])});
 const tx=await db.query('SELECT pg_current_xact_id()::text AS txid');await db.query('COMMIT');
 return c.json(action==='live'?{query,url:process.env.LIVE_URL||process.env.NEON_REALTIME_URL}:{state,role,txid:tx.rows[0].txid});
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
app.get('/rooms/:code',c=>roomAction(c,'get'));
for(const action of ['join','move','rematch','live','leave','end','rejoin','presence'])app.post(`/rooms/:code/${action}`,c=>roomAction(c,action));
app.notFound(c=>c.json({error:'Route not found.'},404));
export default app;
