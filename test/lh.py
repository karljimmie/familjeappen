from playwright.sync_api import sync_playwright
import sys
URL='file:///home/claude/familjeappen/index.html'
mock=open('/home/claude/test/mock-supabase.js').read()
with sync_playwright() as p:
  b=(p.webkit if len(sys.argv)>1 else p.chromium).launch()
  for w in [360,390,430]:
    ctx=b.new_context(viewport={'width':w,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,locale='sv-SE')
    ctx.add_init_script('window.__LAGISTIK_TEST=true;window.__mockV3=true;')
    ctx.route('**/supabase-js@2.45.4/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=mock));ctx.route('**/smhi.se/**',lambda r:r.abort())
    A=ctx.new_page();A.goto(URL);A.wait_for_timeout(300);A.click('.gbtn');A.wait_for_timeout(800);A.click('form[data-form=onb] button[type=submit]');A.wait_for_timeout(1500)
    A.goto(URL+'#installningar');A.wait_for_timeout(300);A.locator('[data-act=stab][data-v=lh]').dispatch_event('click');A.wait_for_timeout(400)
    over=A.evaluate("""(()=>{const c=document.querySelector('.spane .card').getBoundingClientRect();const o=[];document.querySelectorAll('.spane .card *').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.right>c.right-1)o.push(e.tagName+'.'+e.className+' '+Math.round(r.right)+'>'+Math.round(c.right));});return o.slice(0,8);})()""")
    print(w,over)
    A.screenshot(path=f'shots8/lh-{w}.png',full_page=True);ctx.close()
  b.close()
