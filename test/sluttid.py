import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page(viewport={'width':390,'height':844},locale='sv-SE',device_scale_factor=2)
  pg.add_init_script("window.__LAGISTIK_TEST=true;");pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
  pg.goto(URL+'#hem');pg.wait_for_timeout(400);pg.click('[data-act=add]');pg.wait_for_timeout(300)
  pg.fill('#f-t','Simskola');pg.fill('#f-tm','17:30');pg.wait_for_timeout(100)
  ok(pg.input_value('#f-et')=='18:30','Sluttid föreslås en timme efter start ('+pg.input_value('#f-et')+')')
  pg.screenshot(path='shots8/sluttid-form.png')
  pg.fill('#f-et','17:00');pg.click('#modal button[type=submit]');pg.wait_for_timeout(300)
  ok(pg.locator('#modal.on').count()==1,'Sluttid före start stoppas')
  pg.fill('#f-et','18:15');pg.click('#modal button[type=submit]');pg.wait_for_timeout(400)
  st=json.loads(pg.evaluate("localStorage.getItem('familjeappen-v1')"));e=[x for x in st['events'] if x['title']=='Simskola'][0]
  ok(e['time']=='17:30' and e['et']=='18:15','Från och till sparas ('+e['time']+'–'+e['et']+')')
  ok(pg.locator('.row',has_text='Simskola').locator('.te',has_text='–18:15').count()==1,'Idag visar 17:30–18:15')
  pg.locator('.row',has_text='Simskola').click();pg.wait_for_timeout(300);ok(pg.input_value('#f-et')=='18:15','Sluttiden finns kvar när man öppnar händelsen igen')
  pg.fill('#f-tm','');pg.dispatch_event('#f-tm','input');pg.click('#modal button[type=submit]');pg.wait_for_timeout(300)
  st=json.loads(pg.evaluate("localStorage.getItem('familjeappen-v1')"));e=[x for x in st['events'] if x['title']=='Simskola'][0]
  ok(e['time']=='' and e['et']=='','Utan tider blir det heldag')
  print('JS-fel:',errs);b.close()
