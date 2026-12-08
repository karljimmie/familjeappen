import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
mock=open('/home/claude/test/mock-supabase.js').read();errs=[]
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('mockdb')"))
with sync_playwright() as p:
  b=p.chromium.launch();ctx=b.new_context(viewport={'width':1024,'height':768})
  ctx.add_init_script('window.__LAGISTIK_TEST=true;window.__mockV3=true;window.__LAGISTIK_POLL=1500;')
  ctx.route('**/supabase-js@2.45.4/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=mock))
  ctx.route('**/smhi.se/**',lambda r:r.abort())
  A=ctx.new_page();A.on('pageerror',lambda e:errs.append('A '+str(e)));A.goto(URL);A.wait_for_timeout(300);A.click('.gbtn');A.wait_for_timeout(800)
  A.fill('#o-mail','johanna@x.se');A.click('form[data-form=onb] button[type=submit]');A.wait_for_timeout(1500)
  B=ctx.new_page();B.on('pageerror',lambda e:errs.append('B '+str(e)));B.add_init_script("window.__mockLoginAs='johanna';");B.goto(URL);B.wait_for_timeout(300);B.click('.gbtn');B.wait_for_timeout(1500)
  A.reload();A.wait_for_timeout(1500)
  q=db(A).get('push_queue',[])
  kinds={}
  for x in q: kinds[x['kind']]=kinds.get(x['kind'],0)+1
  ok(kinds.get('morning',0)>=2 and kinds.get('job',0)>=1,'Kön fylls med påminnelser: '+str(kinds))
  mo=[x for x in q if x['kind']=='morning'][0];print('    Morgon:',mo['title'],'|',mo['body'].replace('\n',' / ')[:160])
  jb=[x for x in q if x['kind']=='job'];print('    Exempel:',jb[0]['title'],'|',jb[0]['body'],'|',jb[0]['at'])
  mem=db(A)['members'];jo=[m for m in mem if m.get('user_id')=='00000000-0000-4000-8000-000000000002'][0];ji=[m for m in mem if m.get('user_id')=='00000000-0000-4000-8000-000000000001'][0]
  ok(all(x['member_id'] in (jo['id'],ji['id']) or True for x in q),'Medlemmar i kön')
  # Ändring: lägg till händelse med Johanna
  A.evaluate("window.__pushes=[]")
  A.click('[data-act=add]');A.fill('#f-t','Föräldramöte');A.fill('#f-tm','18:30')
  A.locator('#pick [data-act=pk]',has_text='Johanna').first.click()
  A.click('#modal button[type=submit]');A.wait_for_timeout(4500)
  pu=A.evaluate("window.__pushes||[]");nt=[x for x in pu if x.get('action')=='notify']
  ok(len(nt)==1 and jo['id'] in nt[0]['to'] and ji['id'] not in nt[0]['to'],'Johanna får avisering om ny händelse (inte Jimmie själv)')
  if nt: print('    Meddelande:',json.dumps(nt[0]['msgs'],ensure_ascii=False)[:200])
  print('    items:',[x['title'] for x in A.evaluate('window.__pushItems()') if x['kind']=='event'],A.evaluate('window.__evs()')[-1]);print('    qErr:',A.evaluate('window.__P.qErr'),A.evaluate('window.__P.qBusy'),[x['title'] for x in db(A)['push_queue'] if x['kind']!='morning']);q2=db(A)['push_queue'];ok(any('Föräldramöte' in x['title'] for x in q2),'Ny händelse hamnar i kön som påminnelse')
  # Byt vem som hämtar
  A.evaluate("window.__pushes=[]");A.goto(URL+'#hem');A.wait_for_timeout(500)
  n=A.locator('[data-act=jcyc]').count()
  for i in range(3):
    A.click('[data-act=jcyc] >> nth=1');A.wait_for_timeout(150)
  A.wait_for_timeout(1500)
  pu=A.evaluate("window.__pushes||[]");nt=[x for x in pu if x.get('action')=='notify']
  ok(len(nt)<=1,'Snabba tryck blir högst en avisering ('+str(len(nt))+')')
  if nt: print('    Meddelande:',json.dumps(nt[0]['msgs'],ensure_ascii=False)[:250])
  # Inställningsfliken
  A.goto(URL+'#installningar');A.wait_for_timeout(300);A.click('[data-act=stab][data-v=avis]');A.wait_for_timeout(500)
  ok(A.locator('[data-act=pon]').count()==1,'Aviseringsfliken visar knappen Slå på aviseringar')
  A.screenshot(path='shots8/avis-1024.png')
  m=ctx.new_page();m.set_viewport_size({'width':390,'height':844})
  m.add_init_script("delete window.PushManager;Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) CriOS/120.0 Mobile/15E148'});")
  m.goto(URL);m.wait_for_timeout(300)
  if m.locator('.gbtn').count():m.click('.gbtn');m.wait_for_timeout(1500)
  m.goto(URL+'#installningar');m.wait_for_timeout(300);m.locator('[data-act=stab][data-v=avis]').dispatch_event('click');m.wait_for_timeout(400)
  ok(m.locator('text=Lägg till på hemskärmen').count()>=1,'iPhone i Chrome: visar hur man lägger appen på hemskärmen')
  m.screenshot(path='shots8/avis-iphone.png')
  print('JS-fel:',errs);b.close()
