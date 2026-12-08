import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
mock=open('/home/claude/test/mock-supabase.js').read();errs=[]
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('mockdb')"))
with sync_playwright() as p:
  b=p.chromium.launch();ctx=b.new_context(viewport={'width':1024,'height':768})
  ctx.add_init_script('window.__LAGISTIK_TEST=true;window.__mockV3=true;window.__LAGISTIK_POLL=1500;')
  ctx.route('**/supabase-js@2.45.4/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=mock))
  A=ctx.new_page();A.on('pageerror',lambda e:errs.append('A '+str(e)));A.goto(URL);A.wait_for_timeout(300);A.click('.gbtn');A.wait_for_timeout(800)
  A.fill('#o-mail','johanna@x.se');A.click('form[data-form=onb] button[type=submit]');A.wait_for_timeout(1200)
  A.click('[data-act=add]');A.fill('#f-t','Före kopplingen');A.click('#modal button[type=submit]');A.wait_for_timeout(800)
  e=[x for x in db(A)['events'] if x['title']=='Före kopplingen'][0];ok(e['source'] is None and e.get('deleted') is False,'Före koppling: händelse sparas som vanligt (bara i appen)')
  A.goto(URL+'#installningar');A.wait_for_timeout(300);A.click('[data-act=stab][data-v=kal]');A.wait_for_timeout(300)
  ok(A.locator('text=Visa mina kalendrar').count()==0 and A.locator('text=Google Kalender').count()>=1,'Kalendrar-fliken visar Google-kortet')
  print('    kortet säger:',A.locator('.card').first.inner_text().replace(chr(10),' | ')[:140])
  # simulera att Google redan är kopplat (connect sker via Google-inloggning som inte kan testas här)
  A.evaluate("(()=>{const d=JSON.parse(localStorage.getItem('mockdb'));d.google_link=[{calendar_id:null,calendar_name:null}];localStorage.setItem('mockdb',JSON.stringify(d));})()")
  A.reload();A.wait_for_timeout(1200);A.click('[data-act=stab][data-v=kal]');A.wait_for_timeout(300)
  A.click('[data-act=glist]');A.wait_for_timeout(400);ok(A.locator('[data-act=gpick]').count()==2,'Visar mina kalendrar att välja bland')
  A.click('[data-act=gpick][data-id=fam]');A.wait_for_timeout(2500)
  ok(A.locator('.gst',has_text='Familjen').count()==1,'Familjekalendern visas som kopplad')
  A.goto(URL+'#hem');A.wait_for_timeout(600);ok(A.locator('text=Tandläkare (från Google)').count()>=1,'Händelse från Google syns på hemvyn')
  A.click('[data-act=add]');A.fill('#f-t','Simskola');A.click('#modal button[type=submit]');A.wait_for_timeout(2500)
  e=[x for x in db(A)['events'] if x['title']=='Simskola'][0];ok(e['source']=='google' and e['external_id'] and e['sync_state'] is None,'Ny händelse efter koppling skickas till Google '+str((e['source'],e['external_id'],e['sync_state'])))
  ok('sync' in A.evaluate('window.__invokes||[]'),'Appen bad servern synka direkt')
  A.locator('.row',has_text='Simskola').first.click();A.wait_for_timeout(300);A.click('[data-act=evdel]');A.wait_for_timeout(2500)
  ok(not [x for x in db(A)['events'] if x['title']=='Simskola'],'Borttagen händelse tas bort via Google-synken')
  ok(A.locator('text=Simskola').count()==0,'Simskola borta från skärmen')
  B=ctx.new_page();B.on('pageerror',lambda e:errs.append('B '+str(e)));B.add_init_script("window.__mockLoginAs='johanna';");B.goto(URL);B.wait_for_timeout(300);B.click('.gbtn');B.wait_for_timeout(1500)
  B.goto(URL+'#hem');B.wait_for_timeout(600);ok(B.locator('text=Tandläkare (från Google)').count()>=1,'Johanna ser Google-händelsen')
  B.goto(URL+'#installningar');B.wait_for_timeout(300);B.click('[data-act=stab][data-v=kal]');B.wait_for_timeout(300);ok(B.locator('.gst',has_text='via Jimmie').count()==1,'Johanna ser att kalendern är kopplad via Jimmie')
  for pg in (A,B):
    for v in ['hem','kalender','inkop','mat','familj','installningar']:
      pg.goto(URL+'#'+v);pg.wait_for_timeout(120)
      if pg.locator('#errbox').is_visible(): print('FEL i vy',v)
  print('JS-fel:',errs);b.close()
