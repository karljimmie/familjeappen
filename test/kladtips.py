import json,datetime
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
mock=open('/home/claude/test/mock-supabase.js').read();errs=[]
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
# väder: 3 grader, regn mellan 15 och 17 svensk tid idag (UTC 14-16)
now=datetime.datetime.now(datetime.timezone.utc).replace(minute=0,second=0,microsecond=0)
day0=now.replace(hour=0)
ts=[]
for h in range(0,24*5):
  t=day0+datetime.timedelta(hours=h);hl=(h+1)%24
  rain= t.date()==day0.date() and 15<=hl<=17
  ts.append({'time':t.strftime('%Y-%m-%dT%H:%M:%SZ'),'data':{'air_temperature':3.0,'wind_speed':4,'symbol_code':19 if rain else 6,'precipitation_amount_mean':0.8 if rain else 0,'probability_of_frozen_precipitation':0.0}})
body=json.dumps({'timeSeries':ts})
with sync_playwright() as p:
  b=p.chromium.launch();ctx=b.new_context(viewport={'width':1024,'height':768},locale='sv-SE',timezone_id='Europe/Stockholm')
  ctx.add_init_script("window.__LAGISTIK_TEST=true;window.__mockV3=true;window.__LAGISTIK_WX='https://opendata-download-metfcst.smhi.se/mock.json';")
  ctx.route('**/supabase-js@2.45.4/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=mock))
  ctx.route('**/opendata-download-metfcst.smhi.se/**',lambda r:r.fulfill(status=200,content_type='application/json',body=body))
  A=ctx.new_page();A.on('pageerror',lambda e:errs.append(str(e)));A.goto(URL);A.wait_for_timeout(300);A.click('.gbtn');A.wait_for_timeout(800)
  A.click('form[data-form=onb] button[type=submit]');A.wait_for_timeout(2000)
  items=A.evaluate('window.__pushItems()')
  me=[m for m in json.loads(A.evaluate("localStorage.getItem('mockdb')"))['members'] if m.get('user_id')=='00000000-0000-4000-8000-000000000001'][0]
  hj=[x for x in items if x['kind']=='job' and x['day']==str(datetime.date.today()) and '16:15' in x['title']]
  ok(hj and 'Regn väntas' in hj[0]['body'] and 'regnkläder' in hj[0]['body'],'Påminnelsen om hämtning 16:15 varnar för regn')
  if hj: print('    ',hj[0]['title'],'|',hj[0]['body'].replace('\n',' / '))
  mo=[x for x in items if x['kind']=='morning' and x['day']==str(datetime.date.today())]
  mtx=' / '.join(x['body'].replace('\n',' / ') for x in mo)
  ok('Regn från kl 15' in mtx,'Morgonsammanfattningen säger när regnet kommer')
  ok('tänk på det vid hämtningen 16:15' in mtx,'…och vad det påverkar (hämtningen 16:15)')
  print('    ',[x['body'].replace('\n',' / ') for x in mo][:2])
  # regler
  A.goto(URL+'#installningar');A.wait_for_timeout(300);A.click('[data-act=stab][data-v=hemvy]');A.wait_for_timeout(300)
  ok(A.locator('.wr').count()==6,'Sex förslag från start')
  A.click('[data-act=wradd]');A.wait_for_timeout(300)
  last=A.locator('.wr').last
  last.locator('select').select_option('cold');A.wait_for_timeout(200)
  last=A.locator('.wr').last;last.locator('input[type=number]').fill('5');last.locator('input[type=number]').press('Tab');A.wait_for_timeout(200)
  last=A.locator('.wr').last;last.locator('input[type=text]').fill('Termobyxor');last.locator('input[type=text]').press('Tab');A.wait_for_timeout(300)
  A.screenshot(path='shots8/kladtips-1024.png',full_page=True)
  A.goto(URL+'#hem');A.wait_for_timeout(400)
  tip=A.locator('.wxtip').inner_text() if A.locator('.wxtip').count() else ''
  ok('Termobyxor' in tip,'Egen regel syns i klädtipsen: '+tip.replace('\n',' '))
  st=json.loads(A.evaluate("localStorage.getItem('mockdb')"))['households'][0]['settings']
  ok(any(r.get('t')=='Termobyxor' for r in (st.get('wxr') or [])),'Reglerna sparas för hela familjen')
  A.goto(URL+'#installningar');A.wait_for_timeout(300);A.click('[data-act=stab][data-v=hemvy]');A.wait_for_timeout(300)
  A.locator('.wr').filter(has=A.locator('input[value="Blåsigt"]')).locator('[data-act=wrdel]').click();A.wait_for_timeout(200)
  ok(A.locator('input[value="Blåsigt"]').count()==0,'En regel kan tas bort')
  A.click('[data-act=wrreset]');A.wait_for_timeout(200);ok(A.locator('.wr').count()==6,'Återställ ger tillbaka förslagen')
  A.set_viewport_size({'width':390,'height':844});A.wait_for_timeout(300);A.screenshot(path='shots8/kladtips-390.png',full_page=True)
  print('JS-fel:',errs);b.close()
