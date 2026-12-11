"""Real disconnected module reload, link import and local-library acceptance."""
import json
import os
from playwright.sync_api import sync_playwright, expect

URL=os.environ.get('BOOMBOX_URL','http://127.0.0.1:8097/')
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))
    context=browser.new_context()
    page=context.new_page()
    def await_state(expression):
        for _ in range(150):
            if page.evaluate(expression):return
            page.wait_for_timeout(100)
        raise AssertionError('Timed out: '+expression)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(URL)
    expect(page.locator('html')).to_have_attribute('data-ready','true')
    await_state('()=>!!navigator.serviceWorker.controller')
    report=page.evaluate("""async()=>{
      async function request(type){return new Promise(resolve=>{const c=new MessageChannel();c.port1.onmessage=e=>resolve(e.data);navigator.serviceWorker.controller.postMessage({type},[c.port2]);});}
      const before=await request('CHECK_OFFLINE');if(!before.ready)throw Error('Initial cache incomplete');
      const key=(await caches.keys()).find(k=>k.startsWith('boombox-')&&k.endsWith('1.4.0'));
      const cache=await caches.open(key);await cache.delete(new URL('./js/tracks-ui.js',location.href));
      const damaged=await request('CHECK_OFFLINE');if(damaged.ready||!damaged.missing.some(u=>u.endsWith('/tracks-ui.js')))throw Error('Missing track UI was not detected');
      const repaired=await request('SAVE_OFFLINE');if(!repaired.ready)throw Error('Repair failed');
      return {assets:before.total,missingDetected:true,repaired:true};
    }""")
    page.locator('#openTracks').click()
    page.locator('#trackTitle').fill('Offline combo')
    page.locator('#trackGroove').check()
    page.locator('#trackCode').check()
    page.locator('#saveTrack').click()
    expect(page.locator('#tracksStatus')).to_contain_text('Saved “Offline combo”')
    page.locator('#prepareTrackLink').click()
    expect(page.locator('#tracksStatus')).to_contain_text('Link ready')
    link=page.locator('#preparedLink').input_value()
    assert '#bbx=' in link
    context.set_offline(True)
    page.goto(URL+'#'+link.split('#',1)[1])
    page.reload()
    expect(page.locator('html')).to_have_attribute('data-ready','true')
    expect(page.locator('#tracksStatus')).to_contain_text('Loaded “Offline combo”')
    assert page.evaluate('boombox.engine.context===null && !boombox.engine.playing && !boombox.engine.code')
    assert page.evaluate('(async()=> (await boombox.tracks.store.list()).length)()')==1
    page.locator('#playTrack').click()
    await_state('()=>boombox.engine.playing && !!boombox.engine.code')
    assert not errors,errors
    print(json.dumps({**report,'disconnectedLinkLoad':True,'librarySurvived':True,'grooveAndCodePlaying':True,'noAutoplay':True,'pageErrors':errors}))
    context.close()
    browser.close()
