globalThis.__LAGISTIK_TEST=true;process.env.CRON_KEY='hemlig';
import fs from 'fs';
fs.writeFileSync(new URL('./fn.mjs',import.meta.url),fs.readFileSync(new URL('../../supabase/functions/push/index.ts',import.meta.url),'utf8').replace(/^import \{ createClient \}.*$/m,'const createClient=null;'));
const F=await import('./fn.mjs');
let ok=0,bad=0;const T=(c,m)=>{if(c){ok++;console.log('OK  '+m);}else{bad++;console.log('FEL '+m);}};
// 1. RFC 8291 testvektor
const body=await F.encrypt(Buffer.from(F.unb64u('V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24')),'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4','BTBZMqHH6r4Tts7J_aSIgg',
 {priv:'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',pub:'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',salt:'DGv6ra1nlYgDCS1FRnbzlw'});
T(F.b64u(body)==='DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN','Kryptering stämmer exakt med standardens testexempel (RFC 8291)');
// 2. VAPID + kryptering med slumpade nycklar -> kontrolleras i Python
const v=await F.newVapid();const ua=JSON.parse(fs.readFileSync('/tmp/ua.json','utf8'));
const auth=await F.vapidAuth('https://web.push.apple.com/abc123',v);
const enc=await F.encrypt('{"title":"Hej Jimmie","body":"Du hämtar Vilma 16:15"}',ua.pub,ua.auth);
fs.writeFileSync('/tmp/out.json',JSON.stringify({auth,pub:v.public_key,body:F.b64u(enc)}));
// 3. Tid
T(F.local(Date.parse('2026-12-08T05:50:00Z')).hm==='06:50'&&F.local(Date.parse('2026-07-01T22:30:00Z')).day==='2026-07-02','Svensk tid (vinter och sommar) räknas rätt');
// 4. Vilka ska skickas
const now=Date.parse('2026-12-08T06:00:00Z');// 07:00 svensk tid
const sub={member_id:'J',prefs:{lead:30,mt:'06:45'}};
const items=[{key:'a',member_id:'J',kind:'job',day:'2026-12-08',at:'2026-12-08T06:20:00Z'},{key:'b',member_id:'J',kind:'job',day:'2026-12-08',at:'2026-12-08T07:00:00Z'},
 {key:'c',member_id:'K',kind:'job',day:'2026-12-08',at:'2026-12-08T06:20:00Z'},{key:'d',member_id:'J',kind:'morning',day:'2026-12-08'},{key:'e',member_id:'J',kind:'morning',day:'2026-12-09'},
 {key:'f',member_id:'J',kind:'event',day:'2026-12-08',at:'2026-12-08T05:50:00Z'}];
let d=F.dueFor(sub,items,new Set(),now).map(x=>x.key).join(',');T(d==='a,d','Rätt påminnelser skickas kl 07:00 ('+d+')');
d=F.dueFor(sub,items,new Set(['a','d']),now).map(x=>x.key).join(',');T(d==='','Inget skickas två gånger');
d=F.dueFor({member_id:'J',prefs:{job:false,morning:false}},items,new Set(),now).length;T(d===0,'Avstängda typer skickas inte');
d=F.dueFor({member_id:'J',prefs:{lead:60}},items,new Set(),now).map(x=>x.key).join(',');T(d==='a,b,d','Egen tid innan (60 min) fungerar ('+d+')');
// 5. Funktionen med låtsasdatabas
const D={helper_links:[],members:[{id:'J',household_id:'H',user_id:'uJ',role:'edit',name:'Jimmie'},{id:'K',household_id:'H',user_id:'uK',role:'edit',name:'Johanna'},{id:'X',household_id:'H2',user_id:'uX',role:'edit'}],push_subs:[],push_queue:[],push_sent:[],push_vapid:[]};let n=0;
class Q{constructor(t){this.t=t;this.f=[];this.op='select';}
 select(){return this} in(c,v){this.f.push(r=>v.map(String).includes(String(r[c])));return this} not(c,op,v){this.f.push(r=>(r[c]??null)!==null);return this} eq(c,v){this.f.push(r=>String(r[c])===String(v));return this} gte(c,v){this.f.push(r=>String(r[c])>=String(v));return this} lt(c,v){this.f.push(r=>String(r[c])<String(v));return this} limit(n){this.lim=n;return this}
 upsert(rows,o){this.op='upsert';this.rows=[].concat(rows);this.conf=o.onConflict.split(',');return this} insert(r){this.op='insert';this.rows=[].concat(r);return this}
 update(p){this.op='update';this.p=p;return this} delete(){this.op='delete';return this} then(res){res(this.run())}
 run(){const T=D[this.t];const m=r=>this.f.every(fn=>fn(r));
  if(this.op==='select'){let o=T.filter(m);if(this.lim)o=o.slice(0,this.lim);return {data:JSON.parse(JSON.stringify(o)),error:null}}
  if(this.op==='update'){T.filter(m).forEach(r=>Object.assign(r,this.p));return {data:null,error:null}}
  if(this.op==='delete'){D[this.t]=T.filter(r=>!m(r));return {data:null,error:null}}
  if(this.op==='insert'){T.push(...this.rows.map(r=>({...r,sent_at:r.sent_at||new Date().toISOString()})));return {data:null,error:null}}
  this.rows.forEach(row=>{const i=T.findIndex(r=>this.conf.every(c=>String(r[c])===String(row[c])));if(i>-1)Object.assign(T[i],row);else T.push({id:'s'+(++n),...row});});return {data:null,error:null}}}
const db={from:t=>new Q(t),auth:{getUser:async tok=>({data:{user:{tokJ:{id:'uJ'},tokK:{id:'uK'},tokF:{id:'uF'},tokN:{id:'uN'}}[tok]||null}})}};
const pushes=[];const fetchM=async(url,o)=>{pushes.push({url,o});return {status:url.includes('gone')?410:201};};
const call=async(tok,b,extra={})=>{const r=await F.handle(new Request('http://x',{method:'POST',headers:{authorization:'Bearer '+tok,...(extra.h||{})},body:JSON.stringify(b)}),{db,fetch:fetchM,now:extra.now});return {s:r.status,j:await r.json()};};
let r=await call('nej',{action:'key'});T(r.s===401,'Utan inloggning nekas');
r=await call('tokJ',{action:'key'});T(r.j.key&&F.unb64u(r.j.key).length===65&&D.push_vapid.length===1,'Nyckel skapas automatiskt första gången');
const k1=r.j.key;r=await call('tokK',{action:'key'});T(r.j.key===k1,'Samma nyckel används sedan');
r=await call('tokJ',{action:'subscribe',sub:{endpoint:'https://web.push.apple.com/J1',keys:{p256dh:ua.pub,auth:ua.auth}}});T(r.j.ok&&D.push_subs[0].member_id==='J','Jimmies telefon registreras');
r=await call('tokK',{action:'subscribe',sub:{endpoint:'https://web.push.apple.com/K1',keys:{p256dh:ua.pub,auth:ua.auth}},prefs:{lead:15}});T(D.push_subs.length===2&&D.push_subs[1].prefs.lead===15,'Johannas telefon registreras med egen tid');
r=await call('tokJ',{action:'test'});T(r.j.ok&&pushes.length===1&&pushes[0].url.endsWith('/J1')&&pushes[0].o.headers['Content-Encoding']==='aes128gcm'&&pushes[0].o.headers.Authorization.startsWith('vapid t='),'Testavisering skickas krypterad till rätt telefon');
r=await call('tokJ',{action:'notify',to:['K','J','X'],title:'Jimmie ändrade',body:'Du hämtar Vilma idag 16:15'});T(r.j.sent===1&&pushes.at(-1).url.endsWith('/K1'),'Ändring skickas bara till Johanna (inte till Jimmie själv eller annan familj)');
await call('tokK',{action:'prefs',endpoint:'https://web.push.apple.com/K1',prefs:{change:false}});r=await call('tokJ',{action:'notify',to:['K'],title:'x',body:'y'});T(r.j.sent===0,'Avstängda ändringsaviseringar respekteras');
r=await call('tokJ',{action:'prefs',endpoint:'https://web.push.apple.com/K1',prefs:{change:true}});T(D.push_subs[1].prefs.change===false,'Man kan inte ändra någon annans inställningar');
D.push_queue.push({household_id:'H',key:'l|fsk|2026-12-08|J|07:45',member_id:'J',kind:'job',day:'2026-12-08',at:'2026-12-08T06:45:00Z',title:'Du lämnar Vilma kl 07:45',body:'Förskolan'},
 {household_id:'H',key:'m|2026-12-08|K',member_id:'K',kind:'morning',day:'2026-12-08',title:'God morgon',body:'...'},{household_id:'H',key:'gammal',member_id:'J',kind:'job',day:'2026-12-01',at:'2026-12-01T06:00:00Z',title:'x',body:''});
const p0=pushes.length;
r=await F.handle(new Request('http://x',{method:'POST',headers:{'x-cron-key':'fel'},body:'{"action":"cron"}'}),{db,fetch:fetchM});T(r.status===401,'Schemat kräver rätt nyckel');
const cron=async t=>(await (await F.handle(new Request('http://x',{method:'POST',headers:{'x-cron-key':'hemlig'},body:'{"action":"cron"}'}),{db,fetch:fetchM,now:t})).json());
r=await cron(Date.parse('2026-12-08T05:44:00Z'));T(r.sent===0,'06:44: inget skickas ännu');
r=await cron(Date.parse('2026-12-08T06:16:00Z'));T(r.sent===2,'07:16: påminnelse till Jimmie och morgonsammanfattning till Johanna ('+r.sent+')');
r=await cron(Date.parse('2026-12-08T06:17:00Z'));T(r.sent===0&&pushes.length===p0+2,'07:17: inget dubbelt');
T(!D.push_queue.find(x=>x.key==='gammal'),'Gamla köposter städas bort');
D.push_subs[0].endpoint='https://web.push.apple.com/gone';D.push_queue.push({household_id:'H',key:'ny',member_id:'J',kind:'job',day:'2026-12-08',at:'2026-12-08T06:40:00Z',title:'x',body:''});
await cron(Date.parse('2026-12-08T06:20:00Z'));T(D.push_subs.length===1,'Telefon som tagit bort appen rensas automatiskt');

// 6. Hjälpare (Farmor) i två familjer
D.members.push({id:'F',household_id:'H',user_id:null,role:'view',name:'Farmor'},{id:'F2',household_id:'H2',user_id:null,role:'view',name:'Mamma'});
D.helper_links.push({household_id:'H',member_id:'F',user_id:'uF'},{household_id:'H2',member_id:'F2',user_id:'uF'});
r=await call('tokN',{action:'key'});T(r.s===403,'Någon utan familj och utan hjälparuppdrag nekas');
r=await call('tokF',{action:'subscribe',sub:{endpoint:'https://web.push.apple.com/F1',keys:{p256dh:ua.pub,auth:ua.auth}}});T(r.j.ok&&D.push_subs.find(x=>x.endpoint.endsWith('/F1')).household_id===null,'Farmor kan slå på aviseringar utan egen familj');
r=await call('tokF',{action:'notify',to:['J'],title:'x',body:'y'});T(r.s===403,'Farmor kan inte skicka ändringsaviseringar');
D.push_queue.push({household_id:'H',key:'h|fsk|2026-12-08|F|16:15',member_id:'F',kind:'job',day:'2026-12-08',at:'2026-12-08T15:15:00Z',title:'Du hämtar Vilma och Valter kl 16:15',body:'Förskolan · Familjen Johansson'},
 {household_id:'H2',key:'h|dag|2026-12-08|F2|16:30',member_id:'F2',kind:'job',day:'2026-12-08',at:'2026-12-08T15:30:00Z',title:'Du hämtar Kalle kl 16:30',body:'Dagis · Brorsans familj'},
 {household_id:'H',key:'h|fsk|2026-12-08|K|17:00',member_id:'K',kind:'job',day:'2026-12-08',at:'2026-12-08T15:20:00Z',title:'Johannas',body:''});
let pf=pushes.length;r=await cron(Date.parse('2026-12-08T15:05:00Z'));
const fp=pushes.slice(pf).filter(x=>x.url.endsWith('/F1')).length;T(fp===2,'Farmor får påminnelser från båda familjerna ('+fp+')');
pf=pushes.length;await cron(Date.parse('2026-12-08T15:06:00Z'));T(pushes.slice(pf).filter(x=>x.url.endsWith('/F1')).length===0,'Farmor får inget dubbelt');
pf=pushes.length;r=await call('tokJ',{action:'notify',to:['F'],msgs:{F:{title:'Jimmie (Familjen Johansson) ändrade',body:'Du hämtar Vilma idag kl 16:15'}}});
T(r.j.sent===1&&pushes.at(-1).url.endsWith('/F1'),'Farmor får ändringsavisering när hon sätts på en hämtning');
pf=pushes.length;r=await call('tokK',{action:'notify',to:['F2'],title:'x',body:'y'});T(r.j.sent===0,'En familj kan inte skicka till en annan familjs hjälpare');
console.log(`\n${ok} OK, ${bad} FEL`);
