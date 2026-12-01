import assert from 'node:assert/strict';
const base=process.env.API_URL;if(!base)throw Error('Set API_URL');
async function call(path,token,data){const r=await fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:data?JSON.stringify(data):undefined});return {status:r.status,body:await r.json()};}
const guests=await Promise.all([0,1,2,3].map(()=>call('/session','',{})));for(const g of guests)assert.equal(g.status,200);const [x,o,w,stranger]=guests.map(g=>g.body.token);
const created=await call('/rooms',x,{name:'API X'});assert.equal(created.status,201);const code=created.body.state.code,p='/rooms/'+code;
assert.equal((await call(p,'')).status,401);assert.equal((await call(p,stranger)).status,403);
assert.equal((await call(p+'/join',o,{name:'API O',mode:'play'})).body.role,'O');assert.equal((await call(p+'/join',w,{name:'API Watch',mode:'play'})).body.role,'spectator');
assert.equal((await call(p+'/move',w,{index:0,round:1})).status,403);assert.equal((await call(p+'/move',o,{index:0,round:1})).status,409);assert.equal((await call(p+'/move',x,{index:9,round:1})).status,400);
const duplicates=await Promise.all([0,0].map(index=>call(p+'/move',x,{index,round:1})));assert.deepEqual(duplicates.map(r=>r.status).sort(),[200,409]);
let current=(await call(p,w)).body.state;assert.equal(current.board.filter(Boolean).length,1);assert.equal((await call(p+'/move',o,{index:0,round:1})).status,409);
for(const [t,index] of [[o,3],[x,1],[o,4],[x,2]])assert.equal((await call(p+'/move',t,{index,round:1})).status,200);
current=(await call(p,w)).body.state;assert.equal(current.winner,'X');assert.equal(current.score.X,1);
assert.equal((await call(p+'/rematch',w,{round:1})).status,403);await call(p+'/rematch',x,{round:1});current=(await call(p+'/rematch',o,{round:1})).body.state;assert.equal(current.turn,'O');assert.equal(current.round,2);assert.equal((await call(p+'/move',o,{index:8,round:1})).status,409);
assert.equal((await call(p+'/join',x,{name:'API X',mode:'watch'})).body.role,'X');assert.equal((await call(p+'/live',w,{})).status,200);assert.equal((await call(p+'/live',stranger,{})).status,403);
const badOrigin=await fetch(base+'/health',{headers:{Origin:'https://example.com'}});assert.equal(badOrigin.status,403);
console.log('PASS: authentication, membership, spectators, invalid moves, concurrent duplicate guard, win, rematch, old round guard, seat recovery, realtime authorization and CORS. Room:',code);
