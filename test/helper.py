import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
mock=open('/home/claude/test/mock-supabase.js').read();errs=[]
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
def db(pg): return json.loads(pg.evaluate("localStorage.getItem('mockdb')"))
with sync_playwright() as p:
  b=p.chromium.launch();ctx=b.new_context(viewport={'width':1024,'height':768},locale='sv-SE')
  ctx.add_init_script('window.__LAGISTIK_TEST=true;window.__mockV3=true;window.__mockV4=true;window.__LAGISTIK_POLL=1500;')
  ctx.route('**/supabase-js@2.45.4/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=mock));ctx.route('**/smhi.se/**',lambda r:r.abort())
  A=ctx.new_page();A.on('pageerror',lambda e:errs.append('A '+str(e)));A.goto(URL);A.wait_for_timeout(300);A.click('.gbtn');A.wait_for_timeout(800)
  A.click('form[data-form=onb] button[type=submit]');A.wait_for_timeout(1500)
  fm=[m for m in db(A)['members'] if m.get('is_helper')][0]
  # bjud in Farmor som hjälpare
  A.goto(URL+'#installningar');A.wait_for_timeout(300);A.click('[data-act=stab][data-v=konto]');A.wait_for_timeout(300)
  ok(A.locator('text=Hjälpare · inte inbjuden').count()==1,'Konto: Farmor visas som hjälpare')
  A.fill('#hinv-'+fm['id'],'farmor@x.se');A.click('form[data-form=hinv] button');A.wait_for_timeout(800)
  ok(any(l['invite_email']=='farmor@x.se' for l in db(A).get('helper_links',[])),'Inbjudan som hjälpare sparad')
  ok(A.locator('text=inbjuden: farmor@x.se').count()==1,'Konto visar att Farmor är inbjuden')
  # info om platsen och kommentar för dagen, Farmor hämtar i morgon
  A.click('[data-act=stab][data-v=lh]');A.wait_for_timeout(300)
  A.locator('[data-ch=pnote]').first.fill('Portkod 1234');A.locator('[data-ch=pnote]').first.press('Tab');A.wait_for_timeout(300)
  A.goto(URL+'#hem');A.wait_for_timeout(400);pass
  A.wait_for_timeout(300)
  btn=A.locator('[data-act=job]').first;key=btn.get_attribute('data-key');date=btn.get_attribute('data-date');btn.click();A.wait_for_timeout(300)
  A.select_option('#j-h',fm['id']);A.fill('#j-note','Ta med vantar');A.click('#modal button[type=submit]');A.wait_for_timeout(4500)
  ht=db(A).get('helper_tasks',[])
  ok(len(ht)>=1 and all(t['member_id']==fm['id'] for t in ht),'Hjälparuppdrag publiceras bara för Farmor ('+str(len(ht))+' st)')
  t0=[t for t in ht if t['day']==date and t['kind']=='h']
  ok(t0 and 'Portkod 1234' in t0[0]['note'] and 'Ta med vantar' in t0[0]['note'],'Uppdraget har portkod och kommentar')
  if t0: print('    ',{k:t0[0][k] for k in ('day','time','kind','kids','place','family','note')})
  ok(A.locator('.jnote',has_text='Ta med vantar').count()>=1,'Kommentaren syns i Lämna och hämta')
  # Farmor loggar in
  F=ctx.new_page();F.on('pageerror',lambda e:errs.append('F '+str(e)));F.add_init_script("window.__mockLoginAs='farmor';")
  F.goto(URL);F.wait_for_timeout(300);F.click('.gbtn');F.wait_for_timeout(1800)
  g=F.locator('#gate').inner_text()
  ok('Hej Birgitta!' in g,'Farmor kommer till hjälparvyn')
  ok('Hämta' in g and 'Portkod 1234' in g and 'Ta med vantar' in g,'Farmor ser sin hämtning med portkod och kommentar')
  ok('Löpning' not in g and 'Fredagsmys' not in g and 'Mjölk' not in g,'Farmor ser inget annat från familjen')
  ok(F.locator('.onb').count()==0,'Farmor behöver inte skapa egen familj')
  F.screenshot(path='shots8/hjalpare-1024.png',full_page=True)
  F.set_viewport_size({'width':390,'height':844});F.wait_for_timeout(300);F.screenshot(path='shots8/hjalpare-390.png',full_page=True)
  A.reload();A.wait_for_timeout(1800);A.goto(URL+'#installningar');A.wait_for_timeout(300);A.click('[data-act=stab][data-v=konto]');A.wait_for_timeout(300)
  ok(A.locator('text=Hjälpare · inloggad').count()==1,'Familjen ser att Farmor har loggat in')
  # Ändring: Farmor tas bort från hämtningen -> avisering
  A.evaluate("window.__pushes=[]");A.goto(URL+'#hem');A.wait_for_timeout(400)
  A.wait_for_timeout(300);A.locator('[data-act=job]').first.click();A.wait_for_timeout(300)
  jo=[m for m in db(A)['members'] if m['name']=='Johanna'][0]
  A.select_option('#j-h',jo['id']);A.click('#modal button[type=submit]');A.wait_for_timeout(1500)
  nt=[x for x in A.evaluate("window.__pushes||[]") if x.get('action')=='notify']
  ok(nt and fm['id'] in nt[0]['to'],'Farmor får avisering när hon tas bort från hämtningen')
  if nt: print('    ',json.dumps(nt[0]['msgs'],ensure_ascii=False)[:220])
  print('JS-fel:',errs);b.close()
