"""Browser regressions for track cancellation and stale share links; no disk fixtures."""
import math
import os
import struct
import unittest

from playwright.sync_api import sync_playwright, expect

URL = os.environ.get('BOOMBOX_URL', 'http://127.0.0.1:8097/')


def wav_bytes(frequency=220):
    pcm = b''.join(struct.pack('<h', int(math.sin(i * frequency * 2 * math.pi / 8000) * 6000))
                   for i in range(8000))
    return (b'RIFF' + struct.pack('<I', 36 + len(pcm)) + b'WAVEfmt ' +
            struct.pack('<IHHIIHH', 16, 1, 1, 8000, 16000, 2, 16) +
            b'data' + struct.pack('<I', len(pcm)) + pcm)


class TrackRaces(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(headless=True, executable_path=os.environ.get('CHROMIUM_EXECUTABLE'))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.context = self.browser.new_context(service_workers='block')
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.errors = []
        self.page.on('pageerror', lambda e: self.errors.append(str(e)))
        self.page.goto(URL)
        expect(self.page.locator('html')).to_have_attribute('data-ready', 'true')

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def open_tracks(self):
        self.page.locator('#openTracks').click()

    def close_tracks(self):
        self.page.locator('#tracksSheet [data-close]').click()

    def wait_js(self, expression):
        # Poll via CDP evaluation: old Playwright/new Chromium wait_for_function can hit CSP eval restrictions.
        for _ in range(100):
            if self.page.evaluate(expression):
                return
            self.page.wait_for_timeout(50)
        self.fail(f'Timed out waiting for {expression}')

    def gate_init(self, call=1):
        self.page.evaluate('''call => {
            const e=boombox.engine, original=e.init.bind(e); let count=0;
            window.initBlocked=false; window.initReleased=false;
            e.init=async()=>{const result=await original(); if(++count===call){
                window.initBlocked=true; await new Promise(r=>window.releaseInit=r);
                window.initReleased=true;
            } return result;};
        }''', call)

    def release_init(self):
        self.page.evaluate('releaseInit()')
        self.wait_js('initReleased')
        self.page.wait_for_timeout(200)

    def assert_silent(self):
        self.assertEqual(self.page.evaluate('''[boombox.engine.playing, !!boombox.engine.code,
            ...boombox.engine.decks.map(d=>d.playing)]'''), [False] * 4)
        self.assertFalse(self.page.evaluate('!!boombox.engine.timer || !!boombox.engine.codeTimer'))

    def gate_decode(self):
        self.page.evaluate('''() => {
            const Original=window.OfflineAudioContext;
            window.decoded=[];
            window.OfflineAudioContext=class extends Original {
                async decodeAudioData(bytes) {
                    const result=await super.decodeAudioData(bytes);
                    await new Promise(resolve=>decoded.push(resolve));
                    return result;
                }
            };
        }''')

    def upload(self, deck, frequency=220):
        self.page.locator(f'input[aria-label="Load deck {deck}"]').set_input_files(
            {'name': f'{deck}.wav', 'mimeType': 'audio/wav', 'buffer': wav_bytes(frequency)})

    def test_parallel_deck_uploads_survive_unrelated_input(self):
        self.page.locator('[data-view=remix]').click()
        self.gate_decode()
        self.upload('A')
        self.wait_js('decoded.length===1')
        self.upload('B', 330)
        self.wait_js('decoded.length===2')
        self.page.locator('#master').evaluate("e=>{e.value='.5';e.dispatchEvent(new Event('input',{bubbles:true}));}")
        self.page.evaluate('decoded.forEach(release=>release())')
        for index, name in enumerate(['A', 'B']):
            expect(self.page.locator(f'#deckName{index}')).to_contain_text(f'{name}.wav · 1.0s')
        self.assertEqual(self.page.evaluate('boombox.engine.decks.map(d=>!!d.buffer)'), [True, True])
        self.assertIsNone(self.page.evaluate('boombox.engine.context'))
        captured = self.page.evaluate('async()=>{const s=await boombox.tracks.capture();return {assets:s.assets.size,decks:s.track.decks.map(d=>!!d)};}')
        self.assertEqual(captured, {'assets': 2, 'decks': [True, True]})

    def bundle_bytes(self):
        return bytes(self.page.evaluate('''async()=>{
            const {encodeBundle}=await import('./js/track-format.js');
            const {track,assets}=await boombox.tracks.capture();
            return Array.from(new Uint8Array(await (await encodeBundle(track,assets)).arrayBuffer()));
        }'''))

    def import_bundle(self, data):
        self.page.locator('#importTrack').set_input_files(
            {'name': 'replacement.bbx', 'mimeType': 'application/octet-stream', 'buffer': data})
        expect(self.page.locator('#tracksStatus')).to_contain_text('Loaded')

    def test_track_replacement_supersedes_inflight_upload(self):
        self.open_tracks()
        data = self.bundle_bytes()
        self.close_tracks()
        self.page.locator('[data-view=remix]').click()
        self.gate_decode()
        self.upload('A')
        self.wait_js('decoded.length===1')
        self.open_tracks()
        self.import_bundle(data)
        self.page.evaluate('decoded.forEach(release=>release())')
        self.page.wait_for_timeout(200)
        self.assertFalse(self.page.evaluate('!!boombox.engine.decks[0].buffer'))
        expect(self.page.locator('#deckName0')).to_have_text('No audio loaded')

    def prepare_link(self):
        self.page.locator('#prepareTrackLink').click()
        expect(self.page.locator('#copyTrackLink')).to_be_enabled()
        self.assertTrue(self.page.locator('#preparedLink').input_value())

    def assert_link_invalidated(self):
        expect(self.page.locator('#preparedLink')).to_have_value('')
        expect(self.page.locator('#copyTrackLink')).to_be_disabled()
        expect(self.page.locator('#shareTrackLink')).to_be_disabled()

    def test_button_mutations_invalidate_prepared_link(self):
        for selector in ['button[data-lane=kick][data-step="0"]',
                         'button[aria-label="mute kick"]', 'button[aria-label="solo kick"]']:
            with self.subTest(selector=selector):
                self.open_tracks()
                self.prepare_link()
                self.close_tracks()
                mixer = 'aria-label' in selector
                if mixer:
                    self.page.locator('[data-open=mixerSheet]').click()
                self.page.locator(selector).click()
                if mixer:
                    self.page.locator('#mixerSheet [data-close]').click()
                self.open_tracks()
                try:
                    self.assert_link_invalidated()
                finally:
                    self.close_tracks()

    def test_reverse_invalidates_prepared_link(self):
        self.page.locator('[data-view=remix]').click()
        self.upload('A')
        expect(self.page.locator('#deckName0')).to_contain_text('1.0s')
        self.open_tracks()
        self.prepare_link()
        self.close_tracks()
        self.page.locator('#deckReverse0').click()
        self.open_tracks()
        self.assert_link_invalidated()

    def test_reopening_changed_parts_invalidates_prepared_link(self):
        self.open_tracks()
        self.page.locator('#trackCode').check()
        self.prepare_link()
        self.close_tracks()
        self.open_tracks()
        expect(self.page.locator('#trackCode')).not_to_be_checked()
        self.assert_link_invalidated()

    def test_stop_cancels_track_play_waiting_for_initial_resume(self):
        self.open_tracks()
        self.gate_init()
        self.page.locator('#playTrack').click()
        self.wait_js('initBlocked')
        self.close_tracks()
        self.page.locator('#stop').click()
        self.release_init()
        self.assert_silent()

    def test_stop_cancels_track_play_inside_engine_play(self):
        self.open_tracks()
        self.gate_init(2)
        self.page.locator('#playTrack').click()
        self.wait_js('initBlocked')
        self.close_tracks()
        self.page.locator('#stop').click()
        self.release_init()
        self.assert_silent()

    def test_latest_track_play_survives_stale_start_cleanup(self):
        self.open_tracks()
        self.gate_init(2)
        self.page.locator('#playTrack').click()
        self.wait_js('initBlocked')
        self.page.locator('#trackGroove').uncheck()
        self.page.locator('#trackCode').check()
        self.page.locator('#playTrack').click()
        self.release_init()
        self.wait_js('!!boombox.engine.code')
        self.assertEqual(self.page.evaluate('[boombox.engine.playing,!!boombox.engine.code]'), [False, True])
        self.assertFalse(self.page.evaluate('!!boombox.engine.timer'))

    def test_unchanged_parts_reopening_preserves_prepared_link(self):
        self.open_tracks()
        self.prepare_link()
        link = self.page.locator('#preparedLink').input_value()
        self.close_tracks()
        self.open_tracks()
        expect(self.page.locator('#preparedLink')).to_have_value(link)
        expect(self.page.locator('#copyTrackLink')).to_be_enabled()

    def test_replacement_cancels_track_play_inside_run_code(self):
        self.open_tracks()
        self.page.locator('#trackGroove').uncheck()
        self.page.locator('#trackCode').check()
        data = self.bundle_bytes()
        self.gate_init(2)
        self.page.locator('#playTrack').click()
        self.wait_js('initBlocked')
        self.import_bundle(data)
        self.release_init()
        self.assert_silent()


if __name__ == '__main__':
    unittest.main(verbosity=2)
