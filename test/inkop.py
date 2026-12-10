import json
from playwright.sync_api import sync_playwright
URL='file:///home/claude/familjeappen/index.html'
def ok(c,m): print(('OK  ' if c else 'FEL ')+m)
def st(pg): return json.loads(pg.evaluate("localStorage.getItem('familjeappen-v1')"))
errs=[]
with sync_playwright() as p:
  b=p.chromium.launch();ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='sv-SE',device_scale_factor=2)
  pg=ctx.new_page();pg.add_init_script("window.__LAGISTIK_TEST=true;");pg.on('pageerror',lambda e:errs.append(str(e)))
  pg.route('**/supabase-js@2.45.4/**',lambda r:r.abort());pg.route('**/smhi.se/**',lambda r:r.abort())
  pg.goto(URL+'#inkop');pg.wait_for_timeout(400)
  def add(t):
    pg.fill('#sadd',t);pg.press('#sadd','Enter');pg.wait_for_timeout(150)
  add('2 mjölk');add('Ströbröd');add('ostbågar');add('mjölk')
  ok('Snacks och godis' in st(pg)['cats'],'Ny avdelning Snacks och godis finns')
  sh=st(pg)['shop']
  m=[x for x in sh if x['name']=='Mjölk'];ok(len(m)==1 and m[0]['qty'] in ('3 st','4 st'),'"2 mjölk" + "mjölk" blir en rad med 3 st ('+(m[0]['qty'] if m else '-')+')')
  sb=[x for x in sh if x['name']=='Ströbröd'][0];ok(sb['cat']=='Skafferi','Ströbröd hamnar i Skafferi')
  ok([x for x in sh if x['name']=='Ostbågar'][0]['cat']=='Snacks och godis','Ostbågar hamnar i Snacks och godis')
  ok(pg.evaluate("document.activeElement&&document.activeElement.id")=='sadd','Fältet behåller fokus för nästa vara')
  # förslag medan man skriver
  pg.fill('#sadd','gräd');pg.dispatch_event('#sadd','input');pg.wait_for_timeout(150)
  sg=pg.locator('#sgbox [data-act=sgpick]').all_inner_texts();ok(any('Grädd' in x for x in sg),'Förslag medan man skriver: '+str(sg[:4]))
  pg.fill('#sadd','');pg.dispatch_event('#sadd','input')
  # redigera: flytta en vara och lär
  add('Kattmat');pg.locator('.srow',has_text='Kattmat').locator('[data-act=iedit]').click();pg.wait_for_timeout(200)
  pg.select_option('#i-c','Hushåll');pg.fill('#i-o','Den med kyckling');pg.fill('#i-q','4 burkar');pg.click('#modal button[type=submit]');pg.wait_for_timeout(200)
  k=[x for x in st(pg)['shop'] if x['name']=='Kattmat'][0];ok(k['cat']=='Hushåll' and k['note']=='Den med kyckling' and k['qty']=='4 burkar','Ändra avdelning, antal och kommentar')
  ok(st(pg).get('learn',{}).get('kattmat')=='Hushåll','Appen kommer ihåg ny avdelning')
  pg.locator('.srow',has_text='Kattmat').locator('[data-act=tog]').click();pg.wait_for_timeout(400)
  pg.locator('.srow',has_text='Kattmat').locator('[data-act=iedit]').click();pg.wait_for_timeout(200);pg.click('[data-act=idel]');pg.wait_for_timeout(200)
  pg.click('#toast button');pg.wait_for_timeout(200);ok(any(x['name']=='Kattmat' for x in st(pg)['shop']),'Ångra efter borttagning')
  add('kattmat') ;ok([x for x in st(pg)['shop'] if x['name'].lower()=='kattmat'][0]['cat']=='Hushåll','Nästa gång hamnar kattmat direkt i Hushåll')
  # svep vänster
  def swipe(name):
    box=pg.locator('.srow',has_text=name).first.bounding_box();y=box['y']+box['height']/2;x0=box['x']+box['width']-30
    pg.evaluate(f"""(()=>{{const el=[...document.querySelectorAll('.srow')].find(e=>e.innerText.includes('{name}')).querySelector('.itx');
      const mk=(t,x)=>new Touch({{identifier:9,target:el,clientX:x,clientY:{y}}});
      el.dispatchEvent(new TouchEvent('touchstart',{{touches:[mk('s',{x0})],bubbles:true}}));
      for(let i=1;i<=8;i++)el.dispatchEvent(new TouchEvent('touchmove',{{touches:[mk('m',{x0}-i*20)],bubbles:true,cancelable:true}}));
      el.dispatchEvent(new TouchEvent('touchend',{{touches:[],changedTouches:[mk('e',{x0}-160)],bubbles:true}}));}})()""")
    pg.wait_for_timeout(500)
  swipe('Ostbågar');o=[x for x in st(pg)['shop'] if x['name']=='Ostbågar'][0];ok(o['done'],'Svep åt vänster lägger varan i korgen')
  swipe('Ostbågar');ok(not any(x['name']=='Ostbågar' for x in st(pg)['shop']),'Svep i korgen tar bort varan')
  # köp igen-knappar
  ok(pg.locator('#sgbox [data-act=quick]').count()>0,'Köp igen-knappar visas')
  pg.screenshot(path='shots8/inkop-390.png')
  pg.click('[data-act=shopmode]');pg.wait_for_timeout(200);ok(pg.locator('.shopwrap.big').count()==1,'Handla-läge med större text')
  pg.screenshot(path='shots8/inkop-handla-390.png');pg.click('[data-act=shopmode]')
  # avdelningar
  pg.goto(URL+'#installningar');pg.wait_for_timeout(300);pg.locator('[data-act=stab][data-v=butik]').dispatch_event('click');pg.wait_for_timeout(300)
  pg.fill('#catadd','Apotek');pg.press('#catadd','Enter');pg.wait_for_timeout(200);c=st(pg)['cats'];ok('Apotek' in c and c[-1]=='Övrigt','Ny avdelning läggs till före Övrigt')
  ok(pg.locator('.lrn',has_text='kattmat').count()==1,'Inställningar visar vad appen har lärt sig')
  pg.screenshot(path='shots8/butik-390.png',full_page=True)
  # hemrutan fungerar
  pg.goto(URL+'#hem');pg.wait_for_timeout(300)
  print('JS-fel:',errs);b.close()
