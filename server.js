const http=require('http'),fs=require('fs'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const server=http.createServer((req,res)=>{if(req.url!=='/'){res.writeHead(404);return res.end()}res.setHeader('Content-Type','text/html; charset=utf-8');res.end(fs.readFileSync(__dirname+'/index.html'))});
const wss=new WebSocketServer({server,path:'/ws',maxPayload:1024}),rooms=new Map();
const send=(w,m)=>{if(w&&w.readyState===1)w.send(JSON.stringify(m))};
wss.on('connection',w=>{w.on('error',()=>{});w.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}if(!m||typeof m!=='object')return;
if(!w.room&&m.type==='create'){let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));rooms.set(code,[w]);w.room=code;send(w,{type:'room',code,side:'w'});}
else if(!w.room&&m.type==='join'){const r=rooms.get(m.code);if(!r||r.length!==1)return send(w,{type:'error',message:'Комната не найдена или занята.'});r.push(w);w.room=m.code;send(w,{type:'room',code:m.code,side:'b'});r.forEach(x=>send(x,{type:'ready'}));}
else if(w.room&&m.type==='move'&&Number.isInteger(m.from)&&Number.isInteger(m.to)&&m.from>=0&&m.from<64&&m.to>=0&&m.to<64){const r=rooms.get(w.room);if(r?.length===2)send(r.find(x=>x!==w),{type:'move',from:m.from,to:m.to});}
});w.on('close',()=>{const r=rooms.get(w.room);if(r){rooms.delete(w.room);r.filter(x=>x!==w).forEach(x=>send(x,{type:'left'}))}})});
server.listen(process.env.PORT||3000,'0.0.0.0');
