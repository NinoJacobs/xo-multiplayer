import assert from 'node:assert/strict';
const base=process.env.API_URL;if(!base)throw Error('Set API_URL');
async function call(path,token,data){
 const r=await fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined});
 return {status:r.status,body:await r.json()};
}
const sessions=await Promise.all([0,1,2].map(()=>call('/session','',{})));
for(const s of sessions)assert.equal(s.status,200);
const [host,guest,stranger]=sessions.map(s=>s.body.token);
const created=await call('/rooms',host,{name:'Room Host'});assert.equal(created.status,201);
const p='/rooms/'+created.body.state.code;
const joined=await call(p+'/join',guest,{name:'Room Guest',mode:'play'});
assert.equal(joined.body.role,'O');assert.equal(joined.body.state.presence.O,'here');
assert.equal((await call(p+'/end',guest,{})).status,403);
assert.equal((await call(p+'/move',host,{index:4,round:1})).status,200);
assert.equal((await call(p+'/leave',guest,{})).body.state.presence.O,'left');
assert.equal((await call(p+'/presence',guest,{})).body.state.presence.O,'left','in-flight heartbeat must not rejoin');
assert.equal((await call(p+'/move',guest,{index:0,round:1})).status,409);
assert.equal((await call(p+'/join',stranger,{name:'Other Browser',mode:'play'})).body.role,'spectator','left player keeps their seat');
const back=await call(p+'/rejoin',guest,{});
assert.equal(back.body.role,'O');assert.equal(back.body.state.presence.O,'here');assert.equal(back.body.state.board[4],'X');
if(process.env.CHECK_OFFLINE==='1'){
 await new Promise(r=>setTimeout(r,32000));
 assert.equal((await call(p+'/presence',host,{})).body.state.presence.O,'offline');
 assert.equal((await call(p+'/presence',guest,{})).body.state.presence.O,'here');
}
assert.equal((await call(p+'/end',host,{})).body.state.status,'ended');
assert.equal((await call(p+'/presence',guest,{})).body.state.status,'ended');
assert.equal((await call(p+'/live',guest,{})).status,200);
assert.equal((await call(p+'/join',stranger,{name:'Other Browser',mode:'play'})).status,410);
assert.equal((await call(p+'/move',guest,{index:0,round:1})).status,410);
assert.equal((await call(p+'/rejoin',guest,{})).status,410);
console.log('PASS: left, reserved seat, persistent departure, rejoin, host-only ending, and closed-room guards'+(process.env.CHECK_OFFLINE==='1'?', heartbeat expiry and recovery.':'.'));
