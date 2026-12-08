from playwright.sync_api import sync_playwright
import json
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page(viewport={'width':390,'height':844},locale='sv-SE')
  pg.add_init_script("window.__LAGISTIK_TEST=true;");pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
  pg.goto(URL+'#installningar');pg.wait_for_timeout(500);pg.locator('[data-act=stab][data-v=lh]').dispatch_event('click');pg.wait_for_timeout(300)
  sel='input[data-ch=pday][data-f=ht]'
  pg.evaluate(f"(()=>{{const i=document.querySelector('{sel}');i.focus();window.__node=i;i.value='17:00';i.dispatchEvent(new Event('input',{{bubbles:true}}));i.dispatchEvent(new Event('change',{{bubbles:true}}));}})()")
  pg.wait_for_timeout(300)
  ok(pg.evaluate(f"document.querySelector('{sel}')===window.__node && document.activeElement===window.__node"),'Väljaren ligger kvar öppen när timmen ändras')
  pg.evaluate(f"(()=>{{const i=document.activeElement;i.value='17:30';i.dispatchEvent(new Event('change',{{bubbles:true}}));}})()");pg.wait_for_timeout(300)
  ok(pg.evaluate("document.activeElement===window.__node"),'Väljaren ligger kvar öppen när minuterna ändras')
  pg.evaluate("document.activeElement.blur()");pg.wait_for_timeout(400)
  ok(pg.evaluate(f"document.querySelector('{sel}')!==window.__node"),'Skärmen uppdateras när man trycker Klar')
  st=json.loads(pg.evaluate("localStorage.getItem('familjeappen-v1')"))
  ok('17:30' in json.dumps(st['places'][0]['days']),'Tiden 17:30 är sparad')
  print('JS-fel:',errs);b.close()
