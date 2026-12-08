import json,datetime,math
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
now=datetime.datetime.now(datetime.timezone.utc).replace(minute=0,second=0,microsecond=0)
ts=[]
for h in range(-1,240):
  t=now+datetime.timedelta(hours=h)
  temp=round(2+3*math.sin(h/24*2*math.pi)-h/40,1)
  sym=[1,3,6,18,25,19,2,15][ (h//6)%8 ]
  pr=0.6 if sym in (18,19,25,15) else 0
  ts.append({'time':t.strftime('%Y-%m-%dT%H:%M:%SZ'),'data':{'air_temperature':temp,'wind_speed':5,'symbol_code':sym,'precipitation_amount_mean':pr,'probability_of_frozen_precipitation':0.9 if sym in (25,15) else 0.1}})
body=json.dumps({'timeSeries':ts})
errs=[];hits=[]
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
with sync_playwright() as p:
  b=p.chromium.launch()
  for w,hgt in [(1024,768),(390,844),(1440,900)]:
    ctx=b.new_context(viewport={'width':w,'height':hgt})
    ctx.add_init_script("window.__LAGISTIK_TEST=true;window.__LAGISTIK_WX='https://opendata-download-metfcst.smhi.se/mock.json';")
    ctx.route('**/supabase-js@2.45.4/**',lambda r:r.abort())
    ctx.route('**/opendata-download-metfcst.smhi.se/**',lambda r:(hits.append(r.request.url),r.fulfill(status=200,content_type='application/json',body=body)))
    pg=ctx.new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL+'#hem');pg.wait_for_timeout(900)
    if pg.locator('[data-act=demo]').count():pg.click('[data-act=demo]');pg.wait_for_timeout(500)
    pg.goto(URL+'#hem');pg.wait_for_timeout(700)
    if w==1024:
      ok(pg.locator('.card.wxc').count()==1,'Väderrutan visas i hemvyn');ok(pg.locator('.card h2',has_text='Inköpslistan').count()==0,'Inköpslistan inte på hemvyn')
      ok(pg.locator('.wxnow b').count()==1,'Just nu-temperatur: '+(pg.locator('.wxnow b').inner_text() if pg.locator('.wxnow b').count() else '-'))
      ok(pg.locator('.wxh>div').count()==6,'6 timmar framåt')
      ok(pg.locator('.card.wxc .fc>div').count()==5,'5 dagar')
      ok(pg.locator('.wxtip').count()==1,'Klädtips: '+(pg.locator('.wxtip').inner_text().replace('\n',' ') if pg.locator('.wxtip').count() else '-'))
      ok(pg.locator('.wxd').count()>=1,'Väder per dag i veckan: '+str(pg.locator('.wxd').count()))
    pg.screenshot(path=f'shots8/hem-{w}.png',full_page=True)
    pg.goto(URL+'#kalender');pg.wait_for_timeout(400);pg.screenshot(path=f'shots8/kal-{w}.png')
    pg.goto(URL+'#installningar');pg.wait_for_timeout(300)
    if pg.locator('[data-act=stab][data-v=hemvy]').count():
      pg.click('[data-act=stab][data-v=hemvy]');pg.wait_for_timeout(300)
      if w==1024:
        n=len(hits);pg.select_option('#wx-p','Borås');pg.wait_for_timeout(600)
        ok(len(hits)>n and 'Borås' in pg.evaluate("JSON.parse(localStorage.getItem('familjeappen-v1')).wx.name"),'Byte av ort hämtar nytt väder')
      pg.screenshot(path=f'shots8/set-{w}.png',full_page=True)
    ctx.close()
  print('Anrop till SMHI:',len(hits),' JS-fel:',errs);b.close()
with sync_playwright() as p:
  b=p.chromium.launch()
  for w,hgt in [(1024,768),(390,844)]:
    ctx=b.new_context(viewport={'width':w,'height':hgt},device_scale_factor=2)
    ctx.add_init_script("window.__LAGISTIK_TEST=true;window.__LAGISTIK_WX='https://opendata-download-metfcst.smhi.se/mock.json';")
    ctx.route('**/supabase-js@2.45.4/**',lambda r:r.abort())
    ctx.route('**/opendata-download-metfcst.smhi.se/**',lambda r:r.fulfill(status=200,content_type='application/json',body=body))
    pg=ctx.new_page();pg.goto(URL+'#hem');pg.wait_for_timeout(900)
    pg.locator('.card.wxc').scroll_into_view_if_needed();pg.wait_for_timeout(200)
    pg.locator('.card.wxc').screenshot(path=f'shots8/kort-{w}.png')
    pg.locator('.top').screenshot(path=f'shots8/top-{w}.png')
    ctx.close()
  b.close()
