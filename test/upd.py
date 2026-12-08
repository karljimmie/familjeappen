from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch();pg=b.new_page(viewport={'width':1024,'height':768})
  pg.add_init_script("window.__LAGISTIK_TEST=true;window.__LAGISTIK_UPD='https://karljimmie.github.io/lagistik/';");pg.on('pageerror',lambda e:errs.append(str(e)))
  mock=open('/home/claude/test/mock-supabase.js').read();pg.route('**/supabase-js@2.45.4/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=mock));pg.route('**/smhi.se/**',lambda r:r.abort())
  import re
  cur=re.search(r"const APPV='([^']+)'",open('/home/claude/familjeappen/index.html').read()).group(1);ver={'v':cur}
  pg.route('**/karljimmie.github.io/lagistik/**',lambda r:r.fulfill(status=200,content_type='text/html',headers={'Access-Control-Allow-Origin':'*'},body="<script>const APPV='"+ver['v']+"';</script>"))
  pg.goto(URL);pg.wait_for_timeout(500)
  
  pg.evaluate('window.__updCheck()');pg.wait_for_timeout(400);ok(pg.locator('#upd.on').count()==0,'Ingen ruta när versionen är samma')
  ver['v']='99.0';pg.evaluate('window.__updCheck()');pg.wait_for_timeout(400);ok(pg.locator('#upd.on').count()==1,'Ruta "ny version" visas när en ny version finns')
  pg.screenshot(path='shots8/upd.png')
  pg.evaluate("window.__reloaded=1");pg.click('[data-act=upd]');pg.wait_for_timeout(800);ok(pg.evaluate("window.__reloaded")is None,'Uppdatera laddar om appen')
  print('JS-fel:',errs);b.close()
