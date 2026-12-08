import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for w,h in [(1024,768),(390,844)]:
    pg=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2);pg.add_init_script("window.__LAGISTIK_TEST=true;")
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
    pg.goto(URL+'#mat');pg.wait_for_timeout(600)
    n0=pg.locator('[data-act=mclr]').count()
    if w==1024:
      ok(n0>0,'Kryss visas för dagar med mat: '+str(n0))
      pg.screenshot(path='shots8/mat-1024.png')
      pg.locator('[data-act=mclr]').first.click();pg.wait_for_timeout(300)
      ok(pg.locator('[data-act=mclr]').count()==n0-1,'Ett kryss rensar en dag')
      ok(pg.evaluate("document.activeElement.tagName")!='INPUT','Tangentbordet öppnas inte')
      pg.click('#toast button');pg.wait_for_timeout(300);ok(pg.locator('[data-act=mclr]').count()==n0,'Ångra tar tillbaka maträtten')
      pg.click('[data-act=mclrw]');pg.wait_for_timeout(300);ok(pg.locator('[data-act=mclr]').count()==0,'Töm veckan rensar alla dagar')
      pg.click('#toast button');pg.wait_for_timeout(300);ok(pg.locator('[data-act=mclr]').count()==n0,'Ångra tar tillbaka veckan')
      pg.fill('#'+pg.locator('[data-ch=meal]').last.get_attribute('id'),'Tacos');pg.locator('[data-ch=meal]').last.dispatch_event('change');pg.wait_for_timeout(300)
      ok(pg.locator('[data-act=mclr]').count()==n0+1 or n0==7,'Kryss dyker upp när man skrivit in mat')
    else: pg.screenshot(path='shots8/mat-390.png')
    pg.close()
  print('JS-fel:',errs);b.close()
