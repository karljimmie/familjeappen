globalThis.__LAGISTIK_TEST=true;
process.env.GOOGLE_CLIENT_ID='cid';process.env.GOOGLE_CLIENT_SECRET='sec';process.env.CRON_KEY='hemlig';
const {handle}=await import('./fn.mjs');
let ok=0,bad=0;const T=(c,m)=>{if(c){ok++;console.log('OK  '+m);}else{bad++;console.log('FEL '+m);}};
// ---- låtsasdatabas ----
const D={members:[],events:[],google_link:[]};let idn=0;const nid=()=>'00000000-0000-4000-8000-'+String(++idn).padStart(12,'0');
class Q{constructor(t){this.t=t;this.f=[];this.op='select';}
 select(){return this} eq(c,v){this.f.push(r=>String(r[c])===String(v));return this} is(c,v){this.f.push(r=>(r[c]??null)===v);return this}
 not(c,op,v){this.f.push(r=>(r[c]??null)!==null);return this} limit(n){this.lim=n;return this}
 upsert(rows,o){this.op='upsert';this.rows=Array.isArray(rows)?rows:[rows];this.conf=(o.onConflict).split(',');return this}
 update(p){this.op='update';this.p=p;return this} delete(){this.op='delete';return this} insert(r){this.op='upsert';this.rows=[r];this.conf=['id'];return this}
 then(res){res(this.run())}
 run(){const T=D[this.t];const m=r=>this.f.every(fn=>fn(r));
  if(this.op==='select'){let o=T.filter(m);if(this.lim)o=o.slice(0,this.lim);return {data:JSON.parse(JSON.stringify(o)),error:null}}
  if(this.op==='update'){T.filter(m).forEach(r=>Object.assign(r,this.p));return {data:null,error:null}}
  if(this.op==='delete'){D[this.t]=T.filter(r=>!m(r));return {data:null,error:null}}
  this.rows.forEach(row=>{const i=T.findIndex(r=>this.conf.every(c=>String(r[c])===String(row[c])));if(i>-1)Object.assign(T[i],row);else T.push(Object.assign({id:nid(),deleted:false,sync_state:null},row));});return {data:null,error:null}}}
const users={tokJ:{id:'uJ'},tokK:{id:'uK'}};
const db={from:t=>new Q(t),auth:{getUser:async tok=>({data:{user:users[tok]||null}})}};
const HID='hh-1';const VILMA=nid(),JOH=nid();
D.members.push({id:VILMA,household_id:HID,user_id:null,role:'view'},{id:JOH,household_id:HID,user_id:'uK',role:'edit'},{id:nid(),household_id:HID,user_id:'uJ',role:'edit'});
// ---- låtsas-Google ----
const G={events:{},calls:[]};let gid=0;const today=new Date();const d0=today.toISOString().slice(0,10);
const plus=n=>{const d=new Date(today.getTime()+n*864e5);return d.toISOString().slice(0,10)};
G.events['g1']={id:'g1',status:'confirmed',summary:'Tandläkare',start:{dateTime:plus(2)+'T09:00:00+01:00'},end:{dateTime:plus(2)+'T10:00:00+01:00'}};
G.events['g2']={id:'g2',status:'confirmed',summary:'Planeringsdag',start:{date:plus(5)},end:{date:plus(6)}};
G.events['g3_1']={id:'g3_1',recurringEventId:'g3',status:'confirmed',summary:'Barnrytmik',start:{dateTime:plus(1)+'T17:15:00+01:00'},end:{dateTime:plus(1)+'T18:00:00+01:00'},extendedProperties:{private:{lagistik:JSON.stringify({who:[VILMA,'skräp'],drop_by:JOH,pick_by:'-',pick_time:'18:00'})}}};
async function fetchMock(url,opt){opt=opt||{};G.calls.push((opt.method||'GET')+' '+url.replace('https://www.googleapis.com/calendar/v3',''));
 const R=(s,j)=>({ok:s<300,status:s,json:async()=>j});
 if(url.startsWith('https://oauth2.googleapis.com/token')){const p=new URLSearchParams(opt.body);return p.get('refresh_token')==='död'?R(400,{error:'invalid_grant'}):R(200,{access_token:'at'});}
 const u=new URL(url);const m=u.pathname.match(/\/calendars\/([^/]+)\/events(?:\/(.+))?$/);
 if(u.pathname.endsWith('/users/me/calendarList'))return R(200,{items:[{id:'fam@group',summary:'Familjen'},{id:'jimmie@gmail.com',summary:'Jimmie',primary:true}]});
 if(m){const id=m[2]&&decodeURIComponent(m[2]);const meth=opt.method||'GET';
  if(meth==='GET')return R(200,{items:Object.values(G.events)});
  if(meth==='POST'){const b=JSON.parse(opt.body);const nid2='n'+(++gid);if(b.recurrence){G.events[nid2+'_1']=Object.assign({},b,{id:nid2+'_1',recurringEventId:nid2,status:'confirmed'});delete G.events[nid2+'_1'].recurrence;return R(200,Object.assign({id:nid2},b));}G.events[nid2]=Object.assign({id:nid2,status:'confirmed'},b);return R(200,G.events[nid2]);}
  if(meth==='PATCH'){if(!G.events[id])return R(404,{error:{message:'nf'}});Object.assign(G.events[id],JSON.parse(opt.body));return R(200,G.events[id]);}
  if(meth==='DELETE'){if(!G.events[id])return R(410,{});delete G.events[id];return {ok:true,status:204,json:async()=>({})};}}
 return R(404,{});}
const call=async(body,tok='tokJ',hdr={})=>{const r=await handle(new Request('https://x/fn',{method:'POST',headers:Object.assign({authorization:'Bearer '+tok,'content-type':'application/json'},hdr),body:JSON.stringify(body)}),{db,fetch:fetchMock});return {s:r.status,j:await r.json()};};
// ---- tester ----
let r=await call({action:'sync'});T(r.s===400,'Sync utan koppling ger tydligt fel: '+r.j.error);
r=await call({action:'connect',refresh_token:'rt'});T(r.j.ok,'Koppla Google (sparar behörighet)');
r=await call({action:'calendars'});T(r.j.calendars.length===2,'Listar kalendrar: '+r.j.calendars.map(c=>c.name).join(', '));
r=await call({action:'select',calendar_id:'fam@group',calendar_name:'Familjen'});T(r.j.ok&&r.j.stats.added===3,'Väljer familjekalendern och hämtar 3 händelser '+JSON.stringify(r.j.stats));
const ev=x=>D.events.find(e=>e.external_id===x);
T(ev('g1')&&ev('g1').time==='09:00'&&ev('g1').date===plus(2),'Tandläkare kl 09:00 rätt dag (svensk tid)');
T(ev('g2')&&ev('g2').all_day&&ev('g2').time===null,'Planeringsdag är heldag');
T(ev('g3_1')&&ev('g3_1').who.length===1&&ev('g3_1').drop_by===JOH&&ev('g3_1').pick_by==='-'&&ev('g3_1').recurring_id==='g3','Barnrytmik: vem, skjuts och hämtning följer med, skräp-id filtreras bort');
r=await call({action:'sync'});T(r.j.stats.updated===0&&r.j.stats.added===0,'Ny synk utan ändringar skriver inget (ingen onödig trafik)');
D.events.push({id:nid(),household_id:HID,title:'Simskola',date:plus(3),time:'16:00',rep:'n',who:[VILMA],drop_by:JOH,pick_by:'',pick_time:null,source:'google',external_id:null,sync_state:'push',deleted:false});
r=await call({action:'sync'},'tokK');const sim=D.events.find(e=>e.title==='Simskola');
T(r.j.stats.pushed===1&&sim.external_id&&G.events[sim.external_id]&&G.events[sim.external_id].start.dateTime===plus(3)+'T16:00:00','Ny händelse från appen (Johanna) hamnar i Google med rätt tid');
T(JSON.parse(G.events[sim.external_id].extendedProperties.private.lagistik).drop_by===JOH,'Vem som skjutsar sparas i Google-händelsen');
sim.title='Simskola (flyttad)';sim.time='17:00';sim.sync_state='push';r=await call({action:'sync'});
T(G.events[sim.external_id].summary==='Simskola (flyttad)'&&G.events[sim.external_id].start.dateTime.endsWith('T17:00:00'),'Ändring i appen skickas till Google');
T(D.events.filter(e=>e.title.startsWith('Simskola')).length===1,'Ingen dubblett efter ändring');
const ext=sim.external_id;sim.deleted=true;sim.sync_state='push';r=await call({action:'sync'});
T(!G.events[ext]&&!D.events.find(e=>e.external_id===ext),'Borttagen i appen tas bort i Google och databasen');
delete G.events['g1'];G.events['g2'].summary='Planeringsdag – stängt';r=await call({action:'sync'});
T(!ev('g1')&&ev('g2').title==='Planeringsdag – stängt','Ändring och borttagning i Google syns i appen '+JSON.stringify(r.j.stats));
D.events.push({id:nid(),household_id:HID,title:'Fotboll',date:plus(4),time:'18:00',rep:'w',who:[],source:'google',external_id:null,sync_state:'push',deleted:false});
r=await call({action:'sync'});T(!D.events.find(e=>e.title==='Fotboll'&&!e.external_id)&&D.events.filter(e=>e.title==='Fotboll'&&e.recurring_id).length===1,'Återkommande händelse skapas i Google och tillfällena hämtas tillbaka');
D.events.push({id:nid(),household_id:HID,title:'Heldagsutflykt',date:plus(6),time:null,rep:'n',who:[],source:'google',external_id:null,sync_state:'push',deleted:false});
r=await call({action:'sync'});const hu=Object.values(G.events).find(e=>e.summary==='Heldagsutflykt');T(hu&&hu.start.date===plus(6)&&hu.end.date===plus(7),'Heldag från appen blir heldag i Google');
r=await call({action:'cron'},'x',{'x-cron-key':'fel'});T(r.s===401,'Schemat avvisas med fel nyckel');
r=await call({action:'cron'},'x',{'x-cron-key':'hemlig'});T(r.j.ok&&r.j.households===1,'Schemat var 5:e minut synkar familjen');
r=await call({action:'sync'},'okänd');T(r.s===401,'Okänd användare avvisas');
D.google_link[0].refresh_token='död';r=await call({action:'sync'});T(r.s===500&&/gått ut/.test(r.j.error)&&/gått ut/.test(D.google_link[0].last_error),'Utgången koppling ger tydligt svenskt fel');
console.log(`\n${ok} OK, ${bad} FEL`);
