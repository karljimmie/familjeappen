import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
mock=open('/home/claude/test/mock-supabase.js').read();errs=[]
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
with sync_playwright() as p:
  b=p.chromium.launch();ctx=b.new_context(viewport={'width':1024,'height':768})
  ctx.add_init_script('window.__LAGISTIK_TEST=true;window.__mockNoRealtime=true;window.__LAGISTIK_POLL=1000;')
  ctx.route('**/supabase-js@2.45.4/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=mock))
  A=ctx.new_page();A.on('pageerror',lambda e:errs.append('A '+str(e)));A.goto(URL);A.wait_for_timeout(300);A.click('#cloudBtn');A.wait_for_timeout(800)
  A.fill('#o-mail','johanna@x.se');A.click('form[data-form=onb] button[type=submit]');A.wait_for_timeout(1200)
  B=ctx.new_page();B.on('pageerror',lambda e:errs.append('B '+str(e)));B.add_init_script("window.__mockLoginAs='johanna';");B.goto(URL);B.wait_for_timeout(300);B.click('#cloudBtn');B.wait_for_timeout(1200)
  B.goto(URL+'#inkop');B.wait_for_timeout(500)
  A.goto(URL+'#inkop');A.wait_for_timeout(300);A.fill('#sadd','Bröd');A.press('#sadd','Enter');A.wait_for_timeout(500)
  B.wait_for_timeout(1800);ok(B.locator('.item',has_text='Bröd').count()==1,'Utan live-linje: Bröd dyker upp hos Johanna inom 2 s via hämtning')
  B.click('.item:has-text("Bröd")');B.wait_for_timeout(600);A.bring_to_front();A.wait_for_timeout(2200);ok(A.locator('.item.done',has_text='Bröd').count()==1,'Utan live-linje: avbockning syns hos Jimmie')
  A.goto(URL+'#mat');A.wait_for_timeout(300);i=A.locator('input[data-ch=meal]').first;i.click();i.fill('Pizza')
  B.goto(URL+'#mat');B.wait_for_timeout(300);bi=B.locator('input[data-ch=meal]').nth(1);bi.fill('Soppa');bi.press('Tab');A.wait_for_timeout(2500)
  ok(A.locator('input[data-ch=meal]').first.input_value()=='Pizza','Det man skriver försvinner inte när appen hämtar')
  i.press('Tab');A.wait_for_timeout(2500)
  db=json.loads(A.evaluate("localStorage.getItem('mockdb')"));dishes=sorted(m['dish'] for m in db.get('meals',[]));ok(dishes==['Pizza','Soppa'],'Båda maträtterna sparade '+str(dishes))
  A.goto(URL+'#installningar');A.wait_for_timeout(200);A.click('[data-act=stab][data-v=konto]');A.wait_for_timeout(200)
  t=A.locator('.diag').inner_text();ok('Live-uppdatering: fel' in t or 'Live-uppdatering:' in t,'Konto visar status: '+t.replace(chr(10),' | ')[:160])
  print('JS-fel:',errs);b.close()
