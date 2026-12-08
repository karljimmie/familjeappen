(function(){
window.supabase={createClient:function(){
 var DBK='mockdb';function db(){return JSON.parse(localStorage.getItem(DBK)||'{}');}function wdb(d){localStorage.setItem(DBK,JSON.stringify(d));}
 var users={jimmie:{id:'00000000-0000-4000-8000-000000000001',email:'jimmie@x.se',user_metadata:{full_name:'Jimmie Johansson'}},johanna:{id:'00000000-0000-4000-8000-000000000002',email:'johanna@x.se',user_metadata:{full_name:'Johanna S'}},farmor:{id:'00000000-0000-4000-8000-000000000003',email:'farmor@x.se',user_metadata:{full_name:'Birgitta Johansson'}}};
 function sess(){var u=sessionStorage.getItem('mockuser');return u?{user:users[u]}:null;}
 var bc=new BroadcastChannel('mockrt');var L=[];
 bc.onmessage=function(e){var ev=e.data;L.forEach(function(l){if(l.table!==ev.table||l.event!==ev.type)return;if(l.filter){var p=l.filter.split('=eq.');var rec=ev.new||ev.old;if(String(rec[p[0]])!==p[1])return;}l.cb({new:ev.new,old:ev.old});});};
 function notify(ev){bc.postMessage(JSON.parse(JSON.stringify(ev)));}
 function Q(t){this.t=t;this.f=[];this.op='select';}
 Q.prototype.select=function(){return this;};Q.prototype.eq=function(c,v){this.f.push([c,v]);return this;};Q.prototype.is=function(c,v){this.f.push([c,v]);return this;};
 Q.prototype.order=function(c,o){this.ord=[c,(o&&o.ascending===false)?-1:1];return this;};Q.prototype.limit=function(n){this.lim=n;return this;};Q.prototype.single=function(){this.one=true;return this;};
 Q.prototype.upsert=function(rows,opt){this.op='upsert';this.rows=Array.isArray(rows)?rows:[rows];this.conf=((opt&&opt.onConflict)||'id').split(',');return this;};
 Q.prototype.update=function(o){this.op='update';this.patch=o;return this;};Q.prototype.delete=function(){this.op='delete';return this;};
 Q.prototype.gte=function(c,v){this.f.push([c,v,'gte']);return this;};Q.prototype.in=function(c,v){this.f.push([c,v,'in']);return this;};
 Q.prototype.match=function(r){return this.f.every(function(x){if(x[2]==='gte')return String(r[x[0]])>=String(x[1]);if(x[2]==='in')return x[1].map(String).indexOf(String(r[x[0]]))>-1;return x[1]===null?r[x[0]]==null:String(r[x[0]])===String(x[1]);});};
 Q.prototype.then=function(res){var self=this;setTimeout(function(){try{res(self.run());}catch(e){res({data:null,error:{message:String(e)}});}},5);};
 Q.prototype.run=function(){var self=this;var d=db();var T=d[this.t]=d[this.t]||[];
  if(this.op==='select'){var out=T.filter(function(r){return self.match(r);});if(this.ord){var c=this.ord[0],s=this.ord[1];out.sort(function(a,b){return a[c]>b[c]?s:a[c]<b[c]?-s:0;});}if(this.lim)out=out.slice(0,this.lim);
    if(this.one){if(out.length!==1)return {data:null,error:{message:'single '+out.length}};return {data:out[0],error:null};}return {data:JSON.parse(JSON.stringify(out)),error:null};}
  if(this.op==='upsert'){this.rows.forEach(function(row){var i=T.findIndex(function(r){return self.conf.every(function(c){return String(r[c])===String(row[c]);});});
    if(i>-1){Object.assign(T[i],row);notify({table:self.t,type:'UPDATE',new:T[i]});}else{var nr=Object.assign({created_at:new Date().toISOString(),user_id:null,invite_email:null},row);T.push(nr);notify({table:self.t,type:'INSERT',new:nr});}});wdb(d);window.__writes=(window.__writes||0)+1;return {data:null,error:null};}
  if(this.op==='update'){T.filter(function(r){return self.match(r);}).forEach(function(r){Object.assign(r,self.patch);notify({table:self.t,type:'UPDATE',new:r});});wdb(d);return {data:null,error:null};}
  if(this.op==='delete'){var keep=[];T.forEach(function(r){if(self.match(r))notify({table:self.t,type:'DELETE',old:r});else keep.push(r);});d[this.t]=keep;wdb(d);return {data:null,error:null};}};
 return {from:function(t){return new Q(t);},
  rpc:function(name,a){return new Promise(function(res){setTimeout(function(){var d=db();var s=sess();d.members=d.members||[];d.households=d.households||[];
   if(name==='claim_invites'){var n=0;d.members.forEach(function(m){if(!m.user_id&&m.invite_email&&m.invite_email.toLowerCase()===s.user.email.toLowerCase()){m.user_id=s.user.id;m.invite_email=null;n++;}});wdb(d);res({data:n,error:null});}
   else if(name==='create_household'){var hid=crypto.randomUUID();d.households.push({id:hid,name:a.hname,settings:{}});d.members.push({id:crypto.randomUUID(),household_id:hid,user_id:s.user.id,invite_email:null,name:a.my_name,color:a.my_color,avatar:'init',icon:'star',role:'edit',is_kid:false,is_helper:false,sort:0});wdb(d);res({data:hid,error:null});}
   else if(name==='google_status'&&window.__mockV3){var gl=(d.google_link||[])[0];res({data:gl?[{connected:true,calendar_id:gl.calendar_id,calendar_name:gl.calendar_name,last_sync:gl.last_sync,last_error:null,connected_by:'Jimmie'}]:[],error:null});}
   else if(name==='claim_helper_invites'&&window.__mockV4){var n2=0;(d.helper_links=d.helper_links||[]).forEach(function(l){if(!l.user_id&&l.invite_email&&l.invite_email.toLowerCase()===s.user.email.toLowerCase()){l.user_id=s.user.id;l.invite_email=null;n2++;}});wdb(d);res({data:n2,error:null});}
   else if(name==='my_helping'&&window.__mockV4){var out=(d.helper_links||[]).filter(function(l){return l.user_id===s.user.id;}).map(function(l){var h=(d.households||[]).filter(function(x){return x.id===l.household_id;})[0]||{};var m=(d.members||[]).filter(function(x){return x.id===l.member_id;})[0]||{};return {household_id:l.household_id,member_id:l.member_id,family:h.name,helper_name:m.name};});res({data:out,error:null});}
   else res({data:null,error:{message:'okänd rpc'}});},5);});},
  functions:{invoke:function(fn,o){return new Promise(function(res){setTimeout(function(){var d=db();var b=o.body;window.__invokes=(window.__invokes||[]).concat([b.action]);
   var hid=(d.households[0]||{}).id;
   if(fn==='push'){window.__pushes=(window.__pushes||[]).concat([b]);if(b.action==='key')return res({data:{key:'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8'},error:null});return res({data:{ok:true,sent:1},error:null});}
   if(b.action==='calendars')return res({data:{calendars:[{id:'fam',name:'Familjen'},{id:'me',name:'Jimmie',primary:true}]},error:null});
   if(b.action==='select'){d.google_link=[{calendar_id:b.calendar_id,calendar_name:b.calendar_name,last_sync:new Date().toISOString()}];}
   if(b.action==='sync'||b.action==='select'){(d.events||[]).slice().forEach(function(e){if(e.sync_state==='push'){if(e.deleted){d.events=d.events.filter(function(x){return x.id!==e.id;});notify({table:'events',type:'DELETE',old:{id:e.id,household_id:e.household_id}});}else{e.sync_state=null;e.external_id=e.external_id||('g-'+e.id.slice(0,6));notify({table:'events',type:'UPDATE',new:e});}}});
     if(b.action==='select'){var ge={id:crypto.randomUUID(),household_id:hid,title:'Tandläkare (från Google)',date:new Date().toISOString().slice(0,10),time:'09:00',rep:'n',who:[],source:'google',external_id:'g-ext1',deleted:false,sync_state:null,all_day:false};d.events=(d.events||[]).concat([ge]);notify({table:'events',type:'INSERT',new:ge});}
     wdb(d);return res({data:{ok:true,stats:{added:1}},error:null});}
   res({data:{ok:true},error:null});},5);});}},
  auth:{getSession:function(){return Promise.resolve({data:{session:sess()}});},
   signInWithOAuth:function(){sessionStorage.setItem('mockuser',window.__mockLoginAs||'jimmie');setTimeout(function(){location.reload();},10);return Promise.resolve({error:null});},
   signOut:function(){sessionStorage.removeItem('mockuser');return Promise.resolve({});},onAuthStateChange:function(){}},
  channel:function(){var ch={on:function(type,f,cb){if(!window.__mockNoRealtime)L.push({table:f.table,event:f.event,filter:f.filter,cb:cb});return ch;},subscribe:function(cb){setTimeout(function(){cb&&cb(window.__mockNoRealtime?'CHANNEL_ERROR':'SUBSCRIBED');},20);return ch;}};return ch;},
  removeChannel:function(){}};
}};})();
