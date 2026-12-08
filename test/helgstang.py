import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page(viewport={'width':1024,'height':768},locale='sv-SE')
  pg.add_init_script("window.__LAGISTIK_TEST=true;");pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
  pg.goto(URL+'#kalender');pg.wait_for_timeout(400);pg.click('[data-act=wk][data-d="1"]');pg.click('[data-act=wk][data-d="1"]');pg.wait_for_timeout(300)
  cols=pg.evaluate("[...document.querySelectorAll('.wk .col')].map(c=>c.innerText.replace(/\\n/g,' '))")
  ok('Förskolan' in cols[2] and 'Stängt' not in cols[2],'Onsdag 23 dec: vanlig lämning')
  ok('Stängt' in cols[3],'Julafton: stängt')
  ok('Stängt' in cols[4],'Juldagen: stängt')
  ok('Förskolan' not in cols[5] and 'Förskolan' not in cols[6],'Lördag och söndag: ingen förskola')
  # öppna julafton och bocka ur
  pg.locator('.wk .col').nth(3).locator('[data-act=job]').first.click();pg.wait_for_timeout(300)
  ok(pg.is_checked('#j-off'),'Ändra-rutan visar att dagen är stängd')
  pg.uncheck('#j-off');pg.click('#modal button[type=submit]');pg.wait_for_timeout(300)
  cols=pg.evaluate("[...document.querySelectorAll('.wk .col')].map(c=>c.innerText.replace(/\\n/g,' '))")
  ok('Stängt' not in cols[3] and 'Förskolan' in cols[3],'Julafton kan öppnas igen med Ändra')
  pg.goto(URL+'#installningar');pg.wait_for_timeout(300);pg.click('[data-act=stab][data-v=lh]');pg.wait_for_timeout(300)
  days=pg.evaluate("[...document.querySelectorAll('.pdr .ck')].map(x=>x.innerText.trim())")
  ok(days==['Mån','Tis','Ons','Tor','Fre'],'Inställningar visar bara måndag–fredag '+str(days))
  pg.click('[data-act=stab][data-v=kal]');pg.wait_for_timeout(300);pg.uncheck('input[data-ch=holoff]');pg.wait_for_timeout(200)
  pg.goto(URL+'#kalender');pg.wait_for_timeout(300);pg.click('[data-act=wk][data-d="1"]');pg.click('[data-act=wk][data-d="1"]');pg.wait_for_timeout(300)
  cols=pg.evaluate("[...document.querySelectorAll('.wk .col')].map(c=>c.innerText.replace(/\\n/g,' '))")
  ok('Stängt' not in cols[4],'Går att stänga av funktionen')
  print('JS-fel:',errs);b.close()
