import datetime
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for day,name in [(12,'lördag'),(8,'tisdag')]:
    for w,h in [(390,844),(1024,768)]:
      ctx=b.new_context(viewport={'width':w,'height':h},timezone_id='Europe/Stockholm',locale='sv-SE');pg=ctx.new_page()
      pg.clock.install(time=datetime.datetime(2026,12,day,10,0,tzinfo=datetime.timezone(datetime.timedelta(hours=1))))
      pg.add_init_script("window.__LAGISTIK_TEST=true;");pg.on('pageerror',lambda e:errs.append(str(e)))
      pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
      pg.goto(URL+'#hem');pg.wait_for_timeout(400);pg.click('.nav[data-v=kalender]');pg.wait_for_timeout(1600)
      r=pg.evaluate("(()=>{const t=document.querySelector('.wk .col.today');const m=document.querySelector('main');const v=document.getElementById('view');const top=t.getBoundingClientRect().top;return [Math.round(top),m.scrollTop+v.scrollTop,window.innerHeight];})()")
      ok(0<=r[0]<r[2]*0.4,f'{name} {w}px: dagens dag syns överst (top {r[0]}, scroll {r[1]})')
      if w==390 and day==12: pg.screenshot(path='shots8/idag-lordag.png')
      ctx.close()
  print('JS-fel:',errs);b.close()
