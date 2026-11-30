"""Independent all-layer fragment roundtrip and audible playback acceptance."""
import json
import os

from playwright.sync_api import sync_playwright, expect

URL=os.environ.get('BOOMBOX_URL','http://127.0.0.1:8097/')
with sync_playwright() as p:
    kind=os.environ.get('BROWSER','chromium')
    executable=os.environ.get('WEBKIT_EXECUTABLE' if kind=='webkit' else 'CHROMIUM_EXECUTABLE')
    browser=getattr(p,kind).launch(headless=True,executable_path=executable)
    source=browser.new_page(service_workers='block')
    source.goto(URL)
    expect(source.locator('html')).to_have_attribute('data-ready','true')
    links=source.evaluate("""async base=>{
      const {normalizeTrack,assetId,encodeLink}=await import('./js/track-format.js');
      const {defaultSettings}=await import('./js/engine.js');
      async function clip(freq){
        const bytes=new ArrayBuffer(16044),v=new DataView(bytes),text=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
        text(0,'RIFF');v.setUint32(4,16036,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,16000,true);
        for(let i=0;i<8000;i++)v.setInt16(44+i*2,Math.round(6000*Math.sin(2*Math.PI*freq*i/8000)),true);
        const blob=new Blob([bytes],{type:'audio/wav'});return {blob,id:await assetId(blob)};
      }
      const files=[await clip(110),await clip(220)],assets=new Map(files.map(f=>[f.id,f.blob])),results=[];
      for(let mask=1;mask<16;mask++){
        const settings=defaultSettings();settings.seed=10000+mask;
        const parts={groove:!!(mask&1),code:!!(mask&2),decks:[!!(mask&4),!!(mask&8)]};
        const track=normalizeTrack({format:'boombox-track',version:1,title:'Layers '+mask,settings,
          code:'use_bpm 120\\nlive_loop :tick do\\n  sample :bd_haus\\n  sleep 1\\nend\\n',parts,
          decks:files.map(f=>({assetId:f.id,gain:.5,rate:1,cutoff:20000,low:0,mid:0,high:0,start:0,end:1,reverse:false})),crossfade:0,
          assets:files.map((f,i)=>({id:f.id,name:'tone-'+i+'.wav',type:'audio/wav',size:f.blob.size}))});
        const shared=await encodeLink(track,assets,{includeAudio:true,baseURL:base});
        if(!shared.includesAudio||shared.missing.length)throw Error('Share omitted audio');
        results.push({mask,parts,url:shared.url});
      }
      return results;
    }""",URL)
    source.close()
    reports=[]
    for item in links:
        device=p.devices['iPhone 13'] if kind=='webkit' else {}
        context=browser.new_context(service_workers='block',**device)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        requests=[]
        page.on('request',lambda r:requests.append(r.url))
        page.goto(item['url'])
        expect(page.locator('html')).to_have_attribute('data-ready','true',timeout=15000)
        state=page.evaluate("({seed:boombox.settings.seed,context:boombox.engine.context,groove:boombox.engine.playing,code:!!boombox.engine.code})")
        assert state=={'seed':10000+item['mask'],'context':None,'groove':False,'code':False},state
        assert page.evaluate('boombox.variationClock.enabled') is False
        assert all('#bbx=' not in u and '?bbx=' not in u for u in requests),requests
        if not page.locator('#tracksSheet').is_visible():
            page.locator('[data-open="tracksSheet"]').first.click()
        page.locator('#playTrack').click()
        actual=None
        for _ in range(100):
            actual=page.evaluate("({groove:boombox.engine.playing,code:!!boombox.engine.code,decks:boombox.engine.decks.map(d=>d.playing)})")
            if actual==item['parts']:break
            page.wait_for_timeout(30)
        assert actual==item['parts'],(item['mask'],actual,item['parts'])
        signal=0
        for _ in range(100):
            signal=page.evaluate("()=>{const a=boombox.engine.analyser;if(!a)return 0;const v=new Float32Array(a.fftSize);a.getFloatTimeDomainData(v);return v.reduce((p,x)=>Math.max(p,Math.abs(x)),0);}")
            if signal>.00001:break
            page.wait_for_timeout(30)
        assert signal>.00001,(item['mask'],signal)
        assert not errors,errors
        reports.append({'mask':item['mask'],'parts':actual,'signal':signal,'urlCharacters':len(item['url']),'noAutoplay':True,'fragmentNotRequested':True})
        context.close()
    print(json.dumps({'browser':kind,'layerCombinations':len(reports),'allAudible':True,'noAutoplay':True,'fragmentNotRequested':True,'checks':reports},indent=2))
    browser.close()
