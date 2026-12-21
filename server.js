const http=require('http'),fs=require('fs'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const server=http.createServer((q,r)=>{if(q.url!=='/'){r.writeHead(404);return r.end()}r.setHeader('Content-Type','text/html; charset=utf-8');r.end(fs.readFileSync(__dirname+'/index.html'))});
const wss=new WebSocketServer({server,path:'/ws',maxPayload:1024}),rooms=new Map();
let waiting=null;
const send=(w,m)=>{if(w?.readyState===1)w.send(JSON.stringify(m))};
const token=()=>crypto.randomBytes(24).toString('hex');
const online=r=>r.players.length===2&&r.players.every(p=>p.ws?.readyState===1);
function attach(w,r,p){p.ws=w;w.room=r;w.player=p;send(w,{type:'room',code:r.code,side:p.side,token:p.token})}
function sync(r){for(const p of r.players)send(p.ws,{type:'sync',history:r.history,ready:online(r)})}
wss.on('connection',w=>{w.on('error',()=>{});w.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m||typeof m!=='object')return;
if(!w.room&&m.type==='match'){
if(waiting===w)return;
if(waiting&&waiting.readyState===1&&!waiting.room){
const other=waiting;waiting=null;let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));
const r={code,players:[{side:'w',token:token()},{side:'b',token:token()}],history:[],t:Date.now()};rooms.set(code,r);
attach(other,r,r.players[0]);attach(w,r,r.players[1]);sync(r);
}else{waiting=w;send(w,{type:'waiting'})}
}
else if(!w.room&&m.type==='create'){let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));const r={code,players:[],history:[],t:Date.now()};rooms.set(code,r);const p={side:'w',token:token()};r.players.push(p);attach(w,r,p)}
else if(!w.room&&m.type==='join'){const r=rooms.get(m.code);if(!r||r.players.length!==1)return send(w,{type:'error',message:'Комната не найдена или занята.'});const p={side:'b',token:token()};r.players.push(p);attach(w,r,p);sync(r)}
else if(!w.room&&m.type==='resume'){const r=rooms.get(m.code),p=r?.players.find(p=>p.token===m.token);if(!p)return send(w,{type:'error',message:'Комната больше недоступна.'});if(p.ws)p.ws.close();attach(w,r,p);sync(r)}
else if(w.room&&w.player.ws===w){const r=w.room;r.t=Date.now();if(m.type==='leave'){rooms.delete(r.code);for(const p of r.players)if(p.ws!==w)send(p.ws,{type:'error',message:'Соперник вышел из комнаты.'});w.close()}
else if(m.type==='move'&&online(r)&&Number.isInteger(m.from)&&Number.isInteger(m.to)&&m.from>=0&&m.from<64&&m.to>=0&&m.to<64&&r.history.length<10000){const x={type:'move',from:m.from,to:m.to};r.history.push(x);send(r.players.find(p=>p!==w.player).ws,x)}}});
w.on('close',()=>{if(waiting===w)waiting=null;const r=w.room;if(r&&w.player.ws===w){w.player.ws=null;r.t=Date.now();for(const p of r.players)send(p.ws,{type:'left'})}})});
setInterval(()=>{for(const [c,r] of rooms)if(!online(r)&&Date.now()-r.t>15*60*1000){rooms.delete(c);for(const p of r.players)send(p.ws,{type:'error',message:'Время ожидания истекло.'})}},30000).unref();
server.listen(process.env.PORT||3000,'0.0.0.0');
