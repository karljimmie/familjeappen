from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch();ctx=b.new_context(viewport={'width':390,'height':664},is_mobile=True,has_touch=True)
  pg=ctx.new_page();pg.add_init_script("window.__LAGISTIK_TEST=true;");pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
  pg.goto(URL+'#kalender');pg.wait_for_timeout(400)
  pg.evaluate("document.querySelector('main').scrollTop=0")
  pg.click('[data-act=add]');pg.wait_for_timeout(300)
  ok(pg.evaluate("document.body.classList.contains('mopen')"),'Bakgrunden låses när rutan öppnas')
  ok(pg.evaluate("getComputedStyle(document.querySelector('main')).overflowY")=='hidden','Sidan bakom kan inte scrollas')
  # svep på bakgrunden (utanför rutan)
  r=pg.evaluate("""(()=>{const m=document.getElementById('modal');const t=new Touch({identifier:1,target:m,clientX:5,clientY:600});
    m.dispatchEvent(new TouchEvent('touchstart',{touches:[t],bubbles:true}));const t2=new Touch({identifier:1,target:m,clientX:5,clientY:300});
    const ev=new TouchEvent('touchmove',{touches:[t2],bubbles:true,cancelable:true});m.dispatchEvent(ev);return ev.defaultPrevented;})()""")
  ok(r,'Svep utanför rutan stoppas')
  sh=pg.evaluate("(()=>{const s=document.getElementById('sheet');return [s.scrollHeight,s.clientHeight];})()")
  r=pg.evaluate("""(()=>{const s=document.getElementById('sheet');s.scrollTop=0;const el=s.querySelector('input')||s;const t=new Touch({identifier:2,target:el,clientX:100,clientY:500});
    s.dispatchEvent(new TouchEvent('touchstart',{touches:[t],bubbles:true}));const t2=new Touch({identifier:2,target:el,clientX:100,clientY:300});
    const ev=new TouchEvent('touchmove',{touches:[t2],bubbles:true,cancelable:true});el.dispatchEvent(ev);return ev.defaultPrevented;})()""")
  ok((not r) if sh[0]>sh[1] else r,'Rutan själv går att scrolla ('+str(sh)+')')
  pg.click('[data-act=mclose]');pg.wait_for_timeout(300)
  ok(not pg.evaluate("document.body.classList.contains('mopen')"),'Sidan går att scrolla igen när rutan stängs')
  print('JS-fel:',errs);b.close()
