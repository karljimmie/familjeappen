from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
with sync_playwright() as p:
  b=p.chromium.launch()
  for w,h in [(390,664),(375,560),(430,800)]:
    pg=b.new_page(viewport={'width':w,'height':h});pg.add_init_script("window.__LAGISTIK_TEST=true;")
    pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
    bad=[]
    for v in ['hem','kalender','inkop','mat','familj','installningar']:
      pg.goto(URL+'#'+v);pg.wait_for_timeout(300)
      r=pg.evaluate("""(()=>{const v=document.querySelector('main');v.scrollTop=1e6;const rail=document.querySelector('.rail').getBoundingClientRect().top;
        let last=0;document.querySelectorAll('#view *').forEach(e=>{const r=e.getBoundingClientRect();if(r.height&&getComputedStyle(e).position!=='fixed')last=Math.max(last,r.bottom);});return [Math.round(last),Math.round(rail)];})()""")
      if r[0]>r[1]: bad.append(v+' '+str(r))
    ok(not bad,f'{w}x{h}: allt innehåll går att scrolla fram ovanför menyn '+str(bad))
    pg.close()
  b.close()
