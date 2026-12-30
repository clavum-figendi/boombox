package app.boombox.local;

import android.app.Instrumentation;
import android.os.Bundle;
import android.content.Intent;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;

/** Real bundled WebView test, with networking disabled by the CI harness. */
public class OfflineTest extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }
    private MainActivity app;
    private volatile MainActivity resumed;
    private volatile long resumedAt;
    @Override public void callActivityOnResume(android.app.Activity activity) {
        super.callActivityOnResume(activity);
        if (activity instanceof MainActivity) {resumed=(MainActivity) activity;resumedAt=android.os.SystemClock.elapsedRealtime();}
    }
    @Override public void callActivityOnDestroy(android.app.Activity activity) {
        if (resumed==activity) resumed=null;
        super.callActivityOnDestroy(activity);
    }
    private MainActivity awaitStableActivity(MainActivity excluded) throws Exception {
        long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(45);
        while (System.nanoTime()<deadline) {
            MainActivity candidate=resumed;
            // First-boot overlays can recreate the Activity after sys.boot_completed.
            if (candidate!=null && candidate!=excluded && !candidate.isDestroyed() && candidate.bundledLoads>0 && android.os.SystemClock.elapsedRealtime()-resumedAt>=3000) return candidate;
            Thread.sleep(100);
        }
        throw new AssertionError("No stable resumed bundled Activity");
    }
    private String eval(String script) throws Exception {
        Bundle progress = new Bundle();progress.putString("stream", "EVAL: " + script + "\n");sendStatus(0, progress);
        ArrayBlockingQueue<String> q = new ArrayBlockingQueue<>(1);
        runOnMainSync(() -> {
            android.util.Log.i("BoomboxTest", "Submitting JS; URL=" + app.web.getUrl() + " progress=" + app.web.getProgress());
            app.web.evaluateJavascript(script, value -> {
                android.util.Log.i("BoomboxTest", "Callback: " + value);q.offer(value);
            });
            android.util.Log.i("BoomboxTest", "evaluateJavascript returned");
        });
        String result = q.poll(15, TimeUnit.SECONDS);
        if (result == null) {
            for (java.util.Map.Entry<Thread,StackTraceElement[]> entry : Thread.getAllStackTraces().entrySet()) {
                android.util.Log.e("BoomboxTest", "THREAD " + entry.getKey().getName() + " " + entry.getKey().getState());
                for (StackTraceElement frame : entry.getValue()) android.util.Log.e("BoomboxTest", "  " + frame);
            }
            throw new AssertionError("JavaScript callback timeout: " + script);
        }
        return result;
    }
    private void awaitBundledLoad(int previous) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(45);
        while (app.bundledLoads <= previous) {
            if (System.nanoTime() > deadline) throw new AssertionError("Bundled document did not finish loading");
            Thread.sleep(100);
        }
    }
    /** The page keeps clear of the system bars, which Android 15 draws over the app; Back closes a sheet, not the app. */
    private void testWindow() throws Exception {
        runOnMainSync(() -> {
            android.graphics.Insets bars = app.web.getRootWindowInsets().getInsets(android.view.WindowInsets.Type.systemBars());
            int[] at = new int[2]; app.web.getLocationInWindow(at);
            if (bars.top == 0 || at[1] < bars.top || at[1] + app.web.getHeight() > app.web.getRootView().getHeight() - bars.bottom) throw new AssertionError("Page at " + at[1] + ", " + app.web.getHeight() + " high, under " + bars);
        });
        eval("document.querySelector('#settingsSheet').showModal();true");
        sendKeyDownUpSync(android.view.KeyEvent.KEYCODE_BACK);
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10);
        while (!"true".equals(eval("document.querySelector('dialog[open]')===null"))) {
            if (System.nanoTime() > deadline) throw new AssertionError("Back did not close the sheet");
            Thread.sleep(200);
        }
        if (!app.web.hasWindowFocus()) throw new AssertionError("Back left the app instead of closing the sheet");
    }
    private void testTrackSharing() throws Exception {
        java.lang.reflect.Method bundled=MainActivity.class.getDeclaredMethod("isBundledPage",String.class);
        bundled.setAccessible(true);
        for(String url:new String[]{"https://boombox.local/","https://boombox.local/#bbx=test"})
            if(!Boolean.TRUE.equals(bundled.invoke(app,url)))throw new AssertionError("Bundled fragment rejected");
        for(String url:new String[]{"https://boombox.local.evil/","https://u@boombox.local/","https://boombox.local/?x=1","https://boombox.local/js/app.js","javascript:alert(1)"})
            if(Boolean.TRUE.equals(bundled.invoke(app,url)))throw new AssertionError("Foreign or non-document bridge target accepted");
        eval("""
            (()=>{
              window.__trackProbe={done:false};
              (async()=>{
                const {normalizeTrack,assetId,encodeLink}=await import('https://boombox.local/js/track-format.js');
                const {TrackStore}=await import('https://boombox.local/js/track-store.js');
                const bytes=new ArrayBuffer(44+8000*2),v=new DataView(bytes);
                const text=(at,s)=>{for(let i=0;i<s.length;i++)v.setUint8(at+i,s.charCodeAt(i));};
                text(0,'RIFF');v.setUint32(4,bytes.byteLength-8,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,16000,true);
                for(let i=0;i<8000;i++)v.setInt16(44+i*2,Math.round(6000*Math.sin(2*Math.PI*110*i/8000)),true);
                const audio=new Blob([bytes],{type:'audio/wav'}),hash=await assetId(audio);
                const settings=JSON.parse(JSON.stringify(boombox.settings));settings.seed=987654321;
                const track=normalizeTrack({format:'boombox-track',version:1,title:'Android shared superposition',settings,
                  code:'use_bpm 120\\nlive_loop :tick do\\n  sample :bd_haus\\n  sleep 1\\nend\\n',
                  parts:{groove:true,code:true,decks:[true,false]},
                  decks:[{assetId:hash,gain:.5,rate:1,cutoff:20000,low:0,mid:0,high:0,start:0,end:1,reverse:false},null],
                  crossfade:0,assets:[{id:hash,name:'native-clip.wav',type:'audio/wav',size:audio.size}]});
                const assets=new Map([[hash,audio]]),store=new TrackStore();
                const id=await store.save(track,assets),restored=await store.load(id);
                if(restored.track.settings.seed!==987654321||restored.assets.get(hash).size!==audio.size)throw Error('Track library readback mismatch');
                await store.remove(id);if((await store.list()).some(row=>row.id===id))throw Error('Track deletion readback mismatch');store.close();
                const shared=await encodeLink(track,assets,{includeAudio:true});
                if(!shared.includesAudio||shared.missing.length)throw Error('Self-contained audio share was incomplete');
                history.replaceState(null,'',new URL(shared.url).hash);
                BoomboxAndroid.copyLink(shared.url);
                window.__trackProbe={done:true,ok:true,link:shared.url};
              })().catch(error=>{window.__trackProbe={done:true,ok:false,error:String(error)};});
              return true;
            })()
            """);
        long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(30);
        while(!"true".equals(eval("window.__trackProbe.done"))){
            if(System.nanoTime()>deadline)throw new AssertionError("Track codec/storage probe timed out");
            Thread.sleep(200);
        }
        if(!"true".equals(eval("window.__trackProbe.ok")))throw new AssertionError("Track codec/storage failed: "+eval("window.__trackProbe.error"));
        String expected=(String)new org.json.JSONTokener(eval("window.__trackProbe.link")).nextValue();
        String[] copied=new String[1];deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(5);
        do {
            runOnMainSync(()->{android.content.ClipboardManager c=(android.content.ClipboardManager)app.getSystemService(android.content.Context.CLIPBOARD_SERVICE);android.content.ClipData clip=c.getPrimaryClip();copied[0]=clip==null?null:String.valueOf(clip.getItemAt(0).getText());});
            if(expected.equals(copied[0]))break;
            Thread.sleep(100);
        }while(System.nanoTime()<deadline);
        if(!expected.equals(copied[0]))throw new AssertionError("Native share-link clipboard readback failed on fragment URL");
        int before=app.bundledLoads;runOnMainSync(()->app.web.reload());awaitBundledLoad(before);
        deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(30);
        while(!"true".equals(eval("document.documentElement.dataset.ready==='true' && boombox.settings.seed===987654321"))){
            if(System.nanoTime()>deadline)throw new AssertionError("Initial shared track did not override fresh-on-visit");
            Thread.sleep(200);
        }
        if(!"true".equals(eval("boombox.engine.context===null && !boombox.engine.playing && !boombox.engine.code")))throw new AssertionError("Loading a shared track must not autoplay");
        if(!"true".equals(eval("(()=>{const b=document.querySelector('#playTrack');if(!b)return false;b.click();return true;})()")))throw new AssertionError("Play track action absent");
        deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(10);
        while(!"true".equals(eval("boombox.engine.playing && !!boombox.engine.code && boombox.engine.decks[0].playing"))){
            if(System.nanoTime()>deadline)throw new AssertionError("Combined groove/code/deck playback did not start");
            Thread.sleep(200);
        }
        eval("document.querySelector('#stop').click();true");
    }
    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            Intent launch = new Intent(getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivitySync(launch);
            app=awaitStableActivity(null);
            // Deterministic regression: never keep evaluating a destroyed WebView.
            MainActivity previous=app;
            runOnMainSync(() -> {if (resumed==previous && !previous.isDestroyed()) previous.recreate();});
            app=awaitStableActivity(previous);
            if (app==previous || !previous.isDestroyed()) throw new AssertionError("Activity recreation was not followed by the harness");
            eval("1+1");
            long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(45);
            while (!"true".equals(eval("location.href==='https://boombox.local/' && document.documentElement.dataset.ready==='true' && !!window.boombox"))) {
                if (System.nanoTime() > end) throw new AssertionError("Bundled offline UI not ready");
                Thread.sleep(300);
            }
            testWindow();
            if (!"true".equals(eval("boombox.settings.style==='techno' && boombox.settings.channels.lead.gain<=0.1 && boombox.settings.channels.kick.gain>=0.7 && !boombox.engine.playing"))) throw new AssertionError("Expected quiet, dark techno default without autoplay");
            String clicked = eval("(()=>{let b=document.querySelector('#playButton')||document.querySelector('#play')||Array.from(document.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')==='Play');if(!b)return false;b.click();return true})()");
            if (!"true".equals(clicked)) throw new AssertionError("Play button missing");
            Thread.sleep(1800);
            if (!"true".equals(eval("window.boombox.engine.playing"))) throw new AssertionError("Real UI did not start playback");
            String energy = eval("(()=>{let a=window.boombox.engine.analyser;if(!a)return false;let v=new Float32Array(a.fftSize);a.getFloatTimeDomainData(v);return v.some(x=>Math.abs(x)>.0001)})()");
            if (!"true".equals(energy)) throw new AssertionError("No synthesized audio signal");
            eval("window.boombox.engine.stop();true");
            String seed = eval("window.boombox.settings.seed");
            eval("document.querySelector('#variation').click();true");
            if (seed.equals(eval("window.boombox.settings.seed"))) throw new AssertionError("Variation did not change the seed");
            String reloadSeed = eval("window.boombox.settings.seed");
            int previousLoads = app.bundledLoads;
            runOnMainSync(() -> app.web.reload());
            awaitBundledLoad(previousLoads);
            end = System.nanoTime() + TimeUnit.SECONDS.toNanos(45);
            while (!"true".equals(eval("document.documentElement.dataset.ready==='true' && !!window.boombox && window.boombox.settings.seed!==" + reloadSeed))) {
                if (System.nanoTime() > end) throw new AssertionError("Offline refresh did not produce a fresh sound");
                Thread.sleep(300);
            }
            if (!"false".equals(eval("window.boombox.engine.playing"))) throw new AssertionError("Refresh must not autoplay");
            String expanded = eval("(()=>{const scale=document.querySelector('#scale');scale.value='lydian';scale.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-open=mixerSheet]').click();const lead=document.querySelector('[aria-label=\"lead instrument\"]');if(!lead)return false;lead.value='fm_bell';lead.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#mixerSheet').close();return boombox.settings.scale==='lydian'&&boombox.settings.channels.lead.instrument==='fm_bell';})()");
            if (!"true".equals(expanded)) throw new AssertionError("Expanded scale or instrument controls did not reach the engine");
            eval("(()=>{const minutes=document.querySelector('#variationMinutes');minutes.value='0.1';minutes.dispatchEvent(new Event('input',{bubbles:true}));minutes.dispatchEvent(new Event('change',{bubbles:true}));const enabled=document.querySelector('#autoVariation');enabled.checked=true;enabled.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('#play').click();return true;})()");
            String autoSeed = eval("window.boombox.settings.seed");
            end = System.nanoTime() + TimeUnit.SECONDS.toNanos(14);
            while (autoSeed.equals(eval("window.boombox.settings.seed"))) {
                if (System.nanoTime() > end) throw new AssertionError("Automatic variation did not run without a session timer");
                Thread.sleep(500);
            }
            if (!"true".equals(eval("window.boombox.engine.playing && document.querySelector('#timer').value==='0'"))) throw new AssertionError("Automatic variation should continue unlimited playback");
            eval("document.querySelector('#stop').click();true");
            testTrackSharing();
            result.putString("stream", "BOOMBOX_OFFLINE_AUDIO_PASS: offline audio, recreated Activity, automatic variation, local track storage, fragment/clipboard link restore and groove/code/deck superposition\n");
            finish(ActivityResult.OK, result);
        } catch (Throwable e) { result.putString("stream", "FAIL: " + e + "\n"); finish(ActivityResult.FAIL, result); }
    }
    private static final class ActivityResult { static final int OK = -1; static final int FAIL = 0; }
}
