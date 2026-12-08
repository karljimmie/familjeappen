from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for w,h,sc in [(390,700,'main'),(1024,768,'#view')]:
    pg=b.new_page(viewport={'width':w,'height':h});pg.add_init_script("window.__LAGISTIK_TEST=true;");pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
    pg.goto(URL+'#kalender');pg.wait_for_timeout(400)
    top=lambda:pg.evaluate(f"Math.max(document.querySelector('main').scrollTop,document.querySelector('#view').scrollTop)")
    pg.evaluate(f"document.querySelector('{sc}').scrollTop=800");pg.wait_for_timeout(100);s0=top()
    pg.click('.nav[data-v=kalender]');pg.wait_for_timeout(900)
    ok((s0>0 or w>700) and top()==0,f'{w}px: tryck på aktiv vy scrollar till toppen ({s0}→{top()})')
    pg.evaluate(f"document.querySelector('{sc}').scrollTop=800");pg.click('.nav[data-v=familj]');pg.wait_for_timeout(500)
    ok(top()==0,f'{w}px: byte av vy landar högst upp')
    pg.evaluate(f"document.querySelector('{sc}').scrollTop=600");pg.click('.nav[data-v=kalender]');pg.wait_for_timeout(1600)
    ok(0<=pg.evaluate("document.querySelector('.wk .col.today').getBoundingClientRect().top")<h*0.5,f'{w}px: tillbaka till kalendern visar dagens dag')
    pg.close()
  print('JS-fel:',errs);b.close()
