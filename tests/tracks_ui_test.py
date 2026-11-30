"""Real local track roundtrips. Run a web server, then BOOMBOX_URL=... python this file."""
import base64

import math
import os
import struct
import unittest

from playwright.sync_api import sync_playwright, expect

URL = os.environ.get('BOOMBOX_URL', 'http://127.0.0.1:8123')

def wav_bytes(freq=220):
    pcm=b''.join(struct.pack('<h',int(math.sin(i*freq*2*math.pi/8000)*6000)) for i in range(1600))
    return b'RIFF'+struct.pack('<I',36+len(pcm))+b'WAVEfmt '+struct.pack('<IHHIIHH',16,1,1,8000,16000,2,16)+b'data'+struct.pack('<I',len(pcm))+pcm

class TracksUI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        kind = os.environ.get('BROWSER', 'chromium')
        executable=os.environ.get('WEBKIT_EXECUTABLE' if kind=='webkit' else 'CHROMIUM_EXECUTABLE')
        cls.browser = getattr(cls.pw, kind).launch(headless=True,executable_path=executable)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close(); cls.pw.stop()

    def setUp(self):
        self.context = self.browser.new_context(service_workers='block', accept_downloads=True)
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.errors = []
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.goto(URL)
        expect(self.page.locator('html')).to_have_attribute('data-ready', 'true')

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def tracks(self):
        self.page.locator('#openTracks').click()
        expect(self.page.locator('#tracksSheet')).to_be_visible()

    def wait_idle(self):
        expect(self.page.locator('#tracksSheet')).to_have_attribute('aria-busy', 'false')

    def audio(self, both=False):
        p = self.page
        p.locator('[data-view=remix]').click()
        for i in range(2 if both else 1):
            p.locator(f'input[aria-label="Load deck {"B" if i else "A"}"]').set_input_files({'name':f'tone{i}.wav','mimeType':'audio/wav','buffer':wav_bytes(220+i*110)})
            expect(p.locator(f'#deckName{i}')).to_contain_text('0.2s')
        self.assertIsNone(p.evaluate('boombox.engine.context'))

    def signal(self):
        for _ in range(80):
            value=self.page.evaluate('''() => {const a=boombox.engine.analyser;if(!a)return 0;const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);return Math.sqrt(d.reduce((s,x)=>s+x*x,0)/d.length);}''')
            if value > .0001:return value
            self.page.wait_for_timeout(50)
        self.fail('No audible analyser PCM')

    def test_library_survives_close_reload_with_audio_and_controls(self):
        p=self.page; self.audio(True)
        p.locator('[data-deck-index="0"] [data-deck-control=gain] input').evaluate("e=>{e.value='0';e.dispatchEvent(new Event('input'));}")
        p.locator('[data-deck-index="1"] [data-deck-control=rate] input').evaluate("e=>{e.value='1.25';e.dispatchEvent(new Event('input'));}")
        self.tracks();p.locator('#trackTitle').fill('Exact <mix>')
        p.locator('#trackCode').check();p.locator('#trackDeckA').check();p.locator('#trackDeckB').check()
        saved=p.evaluate('boombox.settings.seed')
        p.locator('#saveTrack').click();self.wait_idle()
        expect(p.locator('#tracksStatus')).to_contain_text('Saved')
        p.evaluate('boombox.tracks.store.close()');p.reload();expect(p.locator('html')).to_have_attribute('data-ready','true')
        self.tracks();expect(p.locator('#trackLibrary strong')).to_have_text('Exact <mix>')
        p.locator('#trackLibrary button',has_text='Load').click();self.wait_idle()
        self.assertEqual(p.evaluate('boombox.settings.seed'),saved)
        self.assertEqual(p.evaluate('boombox.engine.decks.map(d=>[!!d.buffer,d.gain,d.rate])'),[[True,0,1],[True,.8,1.25]])
        self.assertIsNone(p.evaluate('boombox.engine.context'))
        p.locator('#playTrack').click();self.signal()
        self.assertEqual(p.evaluate('[boombox.engine.playing,!!boombox.engine.code,...boombox.engine.decks.map(d=>d.playing)]'),[True,True,True,True])

    def test_full_bundle_fresh_context_and_atomic_invalid_import(self):
        p=self.page;self.audio();self.tracks();p.locator('#trackTitle').fill('Portable');p.locator('#trackCode').check();p.locator('#trackDeckA').check()
        seed=p.evaluate('boombox.settings.seed')
        with p.expect_download() as event:p.locator('#exportTrack').click()
        download=event.value
        with open(download.path(),'rb') as stream:data=stream.read()
        self.wait_idle()
        context=self.browser.new_context(service_workers='block');self.addCleanup(context.close);other=context.new_page();other.goto(URL);expect(other.locator('html')).to_have_attribute('data-ready','true');other.locator('#openTracks').click()
        other.locator('#importTrack').set_input_files({'name':'Portable.bbx','mimeType':'application/octet-stream','buffer':data})
        expect(other.locator('#tracksStatus')).to_contain_text('Loaded “Portable”')
        self.assertEqual(other.evaluate('boombox.settings.seed'),seed);self.assertIsNone(other.evaluate('boombox.engine.context'))
        other.locator('#playTrack').click();other.wait_for_timeout(300)
        self.assertTrue(other.evaluate('boombox.engine.playing && !!boombox.engine.code && boombox.engine.decks[0].playing'))
        other.locator('#importTrack').set_input_files({'name':'bad.bbx','mimeType':'application/octet-stream','buffer':b'not a bundle'})
        expect(other.locator('#tracksStatus')).to_contain_text('Unsupported bundle header')
        self.assertEqual(other.evaluate('boombox.settings.seed'),seed);self.assertTrue(other.evaluate('boombox.engine.playing'))

    def test_small_audio_link_bootstrap_and_no_autoplay(self):
        p=self.page;self.audio();self.tracks();p.locator('#trackTitle').fill('Shared');p.locator('#trackCode').check();p.locator('#trackDeckA').check()
        seed=p.evaluate('boombox.settings.seed');p.locator('#prepareTrackLink').click();self.wait_idle()
        link=p.locator('#preparedLink').input_value();self.assertTrue(link.startswith('https://clavum-figendi.github.io/boombox/#bbx='))
        context=self.browser.new_context(service_workers='block');self.addCleanup(context.close);other=context.new_page();other.goto(URL+'/'+link[link.index('#'):]);expect(other.locator('html')).to_have_attribute('data-ready','true')
        self.assertEqual(other.evaluate('boombox.settings.seed'),seed);self.assertIsNone(other.evaluate('boombox.engine.context'))
        self.assertTrue(other.locator('#trackDeckA').is_checked());self.assertIn('#bbx=',other.url)
        other.locator('#playTrack').click();other.wait_for_timeout(250);self.assertTrue(other.evaluate('boombox.engine.playing && !!boombox.engine.code && boombox.engine.decks[0].playing'))

    def test_recipe_missing_hash_reattach_and_invalid_link_atomic(self):
        p=self.page;self.audio();self.tracks();p.locator('#trackDeckA').check();p.locator('#trackIncludeAudio').uncheck();p.locator('#prepareTrackLink').click();self.wait_idle()
        link=p.locator('#preparedLink').input_value();p.locator('#pasteTrackLink').fill(link);p.locator('#openTrackLink').click();self.wait_idle()
        expect(p.locator('#tracksStatus')).to_contain_text('1 missing audio')
        self.assertFalse(p.evaluate('!!boombox.engine.decks[0].buffer'))
        seed=p.evaluate('boombox.settings.seed');p.locator('#playTrack').click();expect(p.locator('#tracksStatus')).to_contain_text('missing audio');self.assertIsNone(p.evaluate('boombox.engine.context'))
        p.locator('#pasteTrackLink').fill('#bbx=garbage');p.locator('#openTrackLink').click();self.wait_idle();self.assertEqual(p.evaluate('boombox.settings.seed'),seed)
        p.locator('#tracksSheet [data-close]').click();p.locator('[data-view=remix]').click()
        file=p.locator('input[aria-label="Load deck A"]');file.set_input_files({'name':'wrong.wav','mimeType':'audio/wav','buffer':wav_bytes(330)})
        expect(p.locator('#status')).to_contain_text('not the matching original');self.assertFalse(p.evaluate('!!boombox.engine.decks[0].buffer'))
        file.set_input_files({'name':'original.wav','mimeType':'audio/wav','buffer':wav_bytes()});expect(p.locator('#deckName0')).to_contain_text('0.2s')
        self.assertIsNone(p.evaluate('boombox.engine.context'))

    def test_source_combinations_compile_gate_and_selection_is_silent(self):
        p=self.page;self.audio(True);self.tracks()
        for mask in range(1,8):
            # Seven advertised groove/code/deck source families; deck family uses both decks.
            expected=[bool(mask&1),bool(mask&2),bool(mask&4),bool(mask&4)]
            for key,value in zip(['trackGroove','trackCode','trackDeckA','trackDeckB'],expected):p.locator('#'+key).set_checked(value)
            captured=p.evaluate('async()=> (await boombox.tracks.capture()).track.parts')
            self.assertEqual([captured['groove'],captured['code'],*captured['decks']],expected)
            p.locator('#playTrack').click();self.signal()
            self.assertEqual(p.evaluate('[boombox.engine.playing,!!boombox.engine.code,...boombox.engine.decks.map(d=>d.playing)]'),expected)
        p.locator('#tracksSheet [data-close]').click();p.locator('#stop').click();p.locator('[data-view=code]').click();p.locator('#codeEditor').fill('this is invalid code');self.tracks();p.locator('#trackCode').check();p.locator('#trackGroove').check();p.locator('#playTrack').click()
        self.assertFalse(p.evaluate('boombox.engine.playing || !!boombox.engine.code || boombox.engine.decks.some(d=>d.playing)'))

    def test_native_share_gesture_and_clipboard_fallback(self):
        p=self.page;self.tracks()
        p.evaluate('''() => {window.nativeCalls=[];window.BoomboxAndroid={shareLink:url=>nativeCalls.push(['share',navigator.userActivation.isActive,url]),copyLink:url=>nativeCalls.push(['copy',navigator.userActivation.isActive,url])};}''')
        p.locator('#prepareTrackLink').click();self.wait_idle();p.locator('#shareTrackLink').click();p.locator('#copyTrackLink').click()
        calls=p.evaluate('nativeCalls');self.assertEqual([x[:2] for x in calls],[['share',True],['copy',True]])
        p.evaluate('''() => {delete window.BoomboxAndroid;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.reject(new Error('denied'))}});}''')
        p.locator('#copyTrackLink').click();expect(p.locator('#tracksStatus')).to_contain_text('Select and copy');self.assertEqual(p.locator('#preparedLink').evaluate('(e)=>e.selectionEnd-e.selectionStart'),len(p.locator('#preparedLink').input_value()))

    def test_mobile_targets_no_overflow_rename_delete(self):
        p=self.page;p.set_viewport_size({'width':320,'height':780});self.tracks();p.locator('#trackTitle').fill('Delete <exact title>');p.locator('#saveTrack').click();self.wait_idle()
        metrics=p.evaluate('''() => ({page:document.documentElement.scrollWidth,dialog:document.querySelector('#tracksSheet').scrollWidth,width:document.querySelector('#tracksSheet').clientWidth,targets:[...document.querySelectorAll('#tracksSheet button,#tracksSheet .track-parts label,#tracksSheet .file-button,#tracksSheet .track-field input')].map(e=>e.getBoundingClientRect().height)})''')
        self.assertLessEqual(metrics['page'],320);self.assertLessEqual(metrics['dialog'],metrics['width']);self.assertTrue(all(h>=44 for h in metrics['targets']))
        p.once('dialog',lambda d:d.accept('Renamed exact'));p.locator('#trackLibrary button',has_text='Rename').click();self.wait_idle();expect(p.locator('#trackLibrary strong')).to_have_text('Renamed exact')
        seen=[]
        def confirm(d):seen.append(d.message);d.accept()
        p.once('dialog',confirm);p.locator('#trackLibrary button',has_text='Delete').click();self.wait_idle();self.assertIn('“Renamed exact”',seen[0]);expect(p.locator('#trackLibrary strong')).to_have_count(0)

if __name__=='__main__':unittest.main(verbosity=2)
