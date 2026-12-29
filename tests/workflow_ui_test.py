"""Real-click checks for undo/redo, sequencer painting, pattern tools, deck transport and code keys.
Run a web server, then: python tests/workflow_ui_test.py [test_name]."""
import io
import math
import struct
import unittest
import wave
from playwright.sync_api import expect
from ui_test import UIHarness

SETTINGS = 'JSON.parse(JSON.stringify(boombox.settings))'


def tone(seconds=2):
    data = io.BytesIO()
    with wave.open(data, 'wb') as wav:
        wav.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
        wav.writeframes(b''.join(struct.pack('<h', int(9000*math.sin(i*2*math.pi*220/8000))) for i in range(8000*seconds)))
    return data.getvalue()


class WorkflowUI(UIHarness):
    def state(self):
        return self.page.evaluate(SETTINGS)

    def pattern(self, lane):
        return [i for i, on in enumerate(self.state()['patterns'][lane]) if on]

    def step(self, lane, index):
        return self.page.locator(f'.step[data-lane="{lane}"][data-step="{index}"]')

    def test_undo_redo_buttons_keys_and_coalesced_drags(self):
        page = self.page
        start = self.state()
        expect(page.locator('#undo')).to_be_disabled()
        expect(page.locator('#redo')).to_be_disabled()
        page.locator('#variation').click()
        varied = self.state()
        self.assertNotEqual(start['seed'], varied['seed'])
        page.locator('#undo').click()
        self.assertEqual(self.state(), start)
        expect(page.locator('#styleTitle')).to_contain_text('Techno')
        expect(page.locator('#redo')).to_be_enabled()
        page.locator('#redo').click()
        self.assertEqual(self.state(), varied)
        # One slider gesture is one undo step, however many input events it fires.
        page.locator('#density').focus()
        for _ in range(6):
            page.keyboard.press('ArrowRight')
        self.assertNotEqual(self.state()['density'], varied['density'])
        page.locator('body').click(position={'x': 5, 'y': 5})
        page.keyboard.press('Control+z')
        self.assertEqual(self.state(), varied)
        page.keyboard.press('Control+Shift+z')
        self.assertNotEqual(self.state()['density'], varied['density'])
        page.keyboard.press('Control+z')
        page.keyboard.press('Control+z')
        self.assertEqual(self.state(), start)
        expect(page.locator('#undo')).to_be_disabled()
        # A new edit drops the redo branch; text fields keep their own native undo.
        self.step('kick', 1).click()
        expect(page.locator('#redo')).to_be_disabled()
        self.workspace('code')
        page.locator('#codeEditor').click()
        page.keyboard.press('Control+z')
        self.assertEqual(self.pattern('kick'), [0, 1, 4, 8, 12])
        # Undo survives a reload as the saved sound, not as history.
        page.reload()
        page.wait_for_function("document.documentElement.dataset.ready === 'true'")
        expect(page.locator('#undo')).to_be_disabled()

    def test_paint_arrow_keys_and_lane_mute(self):
        page = self.page
        # Visits start from a fresh variation, so put the hat lane in a known state first.
        page.locator('#toolLane').select_option('hat')
        page.locator('#toolHits').fill('4')
        page.locator('#laneSpread').click()
        page.locator('#laneShiftRight').click()
        page.locator('#laneShiftRight').click()
        self.assertEqual(self.pattern('hat'), [2, 6, 10, 14])
        bass = self.pattern('bass')
        first, last = self.step('hat', 3).bounding_box(), self.step('hat', 7).bounding_box()
        page.mouse.move(first['x']+first['width']/2, first['y']+first['height']/2)
        page.mouse.down()
        page.mouse.move(last['x']+last['width']/2, last['y']+last['height']/2, steps=12)
        # Straying into another lane must not paint it.
        other = self.step('bass', 7).bounding_box()
        page.mouse.move(other['x']+other['width']/2, other['y']+other['height']/2, steps=4)
        page.mouse.up()
        self.assertEqual(self.pattern('hat'), [2, 3, 4, 5, 6, 7, 10, 14])
        self.assertEqual(self.pattern('bass'), bass)
        # Starting on a lit step erases instead.
        page.mouse.move(first['x']+first['width']/2, first['y']+first['height']/2)
        page.mouse.down()
        page.mouse.move(last['x']+last['width']/2, last['y']+last['height']/2, steps=12)
        page.mouse.up()
        self.assertEqual(self.pattern('hat'), [2, 10, 14])
        self.step('hat', 2).click()
        self.assertEqual(self.pattern('hat'), [10, 14])
        self.step('kick', 15).focus()
        page.keyboard.press('ArrowRight')
        expect(self.step('kick', 0)).to_be_focused()
        page.keyboard.press('ArrowUp')
        expect(self.step('kick', 0)).to_be_focused()
        page.keyboard.press('ArrowDown')
        page.keyboard.press('ArrowLeft')
        expect(self.step('snare', 15)).to_be_focused()
        snare = set(self.pattern('snare'))
        page.keyboard.press('Enter')
        self.assertEqual(set(self.pattern('snare')) ^ snare, {15})
        label = page.get_by_role('button', name='Mute bass lane', exact=True)
        label.click()
        expect(label).to_have_attribute('aria-pressed', 'true')
        self.assertTrue(self.state()['channels']['bass']['mute'])
        page.locator('[data-open="mixerSheet"]').click()
        mixer = page.get_by_role('button', name='mute bass', exact=True)
        expect(mixer).to_have_attribute('aria-pressed', 'true')
        mixer.click()
        page.keyboard.press('Escape')
        expect(label).to_have_attribute('aria-pressed', 'false')
        self.assertFalse(self.state()['channels']['bass']['mute'])

    def test_pattern_tools_and_tap_tempo(self):
        page = self.page
        snare = self.pattern('snare')
        page.locator('#toolLane').select_option('kick')
        page.locator('#toolHits').fill('5')
        page.locator('#laneSpread').click()
        self.assertEqual(self.pattern('kick'), [0, 4, 7, 10, 13])
        expect(page.locator('#status')).to_have_text('5 hits spread evenly across the bar.')
        page.locator('#laneShiftRight').click()
        self.assertEqual(self.pattern('kick'), [1, 5, 8, 11, 14])
        page.locator('#laneShiftLeft').click()
        page.locator('#laneShiftLeft').click()
        self.assertEqual(self.pattern('kick'), [3, 6, 9, 12, 15])
        self.assertEqual(self.pattern('snare'), snare, 'a single-lane tool must leave other lanes alone')
        for bad in ['17', '', '2.5']:
            page.locator('#toolHits').fill(bad)
            page.locator('#laneSpread').click()
            expect(page.locator('#status')).to_have_text('Hits must be a whole number from 0 to 16.')
            self.assertEqual(self.pattern('kick'), [3, 6, 9, 12, 15])
        page.locator('#toolLane').select_option('all')
        before = self.state()['patterns']
        page.locator('#laneRandom').click()
        self.assertNotEqual(self.state()['patterns'], before)
        page.locator('#laneClear').click()
        self.assertTrue(all(not any(lane) for lane in self.state()['patterns'].values()))
        self.assertEqual(page.locator('.step[aria-pressed="true"]').count(), 0)
        page.locator('#undo').click()
        page.locator('#undo').click()
        self.assertEqual(self.state()['patterns'], before)
        for _ in range(5):
            page.locator('#tapTempo').click()
            page.wait_for_timeout(500)
        bpm = self.state()['bpm']
        self.assertTrue(100 <= bpm <= 126, bpm)
        self.assertEqual(page.locator('#bpm').input_value(), str(bpm))
        # Out-of-range typing is clamped for the engine and shown once the field is committed.
        page.locator('#bpm').fill('999')
        page.locator('#bpm').blur()
        self.assertEqual(self.state()['bpm'], 240)
        self.assertEqual(page.locator('#bpm').input_value(), '240')

    def test_deck_pause_resumes_stop_rewinds_and_waveform_seeks(self):
        page = self.page
        self.workspace('remix')
        page.get_by_label('Load deck A', exact=True).set_input_files({'name': 'tone.wav', 'mimeType': 'audio/wav', 'buffer': tone()})
        expect(page.locator('#deckName0')).to_contain_text('tone.wav · 2.0s')
        progress = 'boombox.engine.deckProgress(0)'
        self.assertEqual(page.evaluate(progress), 0)
        self.assertIsNone(page.evaluate('boombox.engine.deckProgress(1)'))
        page.locator('#deckPlay0').click()
        expect(page.locator('#deckPlay0')).to_have_attribute('aria-pressed', 'true')
        page.wait_for_timeout(600)
        page.locator('#deckPlay0').click()
        paused = page.evaluate(progress)
        self.assertTrue(.15 < paused < .7, paused)
        page.wait_for_timeout(300)
        self.assertEqual(page.evaluate(progress), paused)
        page.locator('#deckPlay0').click()
        page.wait_for_timeout(150)
        resumed = page.evaluate(progress)
        self.assertTrue(paused < resumed < paused+.35, (paused, resumed))
        page.locator('#deck0end').fill('1.5')
        page.locator('#deck0end').blur()
        box = page.locator('#wave0').bounding_box()
        page.mouse.click(box['x']+box['width']*.5, box['y']+box['height']/2)
        sought = page.evaluate(progress)
        self.assertTrue(.5 <= sought < .62, sought)
        self.assertTrue(page.evaluate('boombox.engine.decks[0].playing && !!boombox.engine.decks[0].source'))
        page.mouse.click(box['x']+box['width']*.95, box['y']+box['height']/2)
        self.assertTrue(page.evaluate(progress) < .75, 'seeking is confined to the loop')
        page.get_by_role('button', name='■ Stop').first.click()
        self.assertEqual(page.evaluate(progress), 0)
        expect(page.locator('#deckPlay0')).to_have_attribute('aria-pressed', 'false')
        page.mouse.click(box['x']+box['width']*.25, box['y']+box['height']/2)
        self.assertAlmostEqual(page.evaluate(progress), .25, delta=.02)
        self.assertFalse(page.evaluate('boombox.engine.decks[0].playing'))
        # Dropping a file on the deck loads it like the picker.
        page.evaluate('''bytes => {
          const transfer=new DataTransfer();transfer.items.add(new File([new Uint8Array(bytes)],'dropped.wav',{type:'audio/wav'}));
          document.querySelector('[data-deck-index="1"]').dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}));
        }''', list(tone(1)))
        expect(page.locator('#deckName1')).to_contain_text('dropped.wav · 1.0s')

    def test_page_rests_between_changes_and_saves_an_edit_when_left(self):
        page = self.page
        page.evaluate("localStorage.setItem('boombox.freshVisits.v1','false')")
        work = page.evaluate('''async()=>{
          const clear=CanvasRenderingContext2D.prototype.clearRect,frame=window.requestAnimationFrame;let work=0;
          CanvasRenderingContext2D.prototype.clearRect=function(...box){work++;return clear.apply(this,box);};
          window.requestAnimationFrame=callback=>{work++;return frame(callback);};
          const slide=value=>{const input=document.querySelector('#density');input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));};
          slide('0.5');await new Promise(r=>setTimeout(r,500));const resting=work;
          document.querySelector('.step').click();await new Promise(r=>setTimeout(r,50));const painted=work-resting;
          slide('0.11');return {resting,painted};
        }''')
        self.assertEqual(work, {'resting': 0, 'painted': 1}, 'only a changed pattern repaints the score')
        page.reload()
        page.wait_for_function("document.documentElement.dataset.ready === 'true'")
        self.assertEqual(self.state()['density'], .11)

    def test_controls_follow_undo_in_place(self):
        page = self.page
        self.assertEqual(page.locator('#mixer .channel').count(), 0, 'the mixer is built when it first opens')
        page.locator('[data-open="mixerSheet"]').click()
        gain = page.get_by_label('kick gain', exact=True)
        before = self.state()['channels']['kick']
        self.slider(gain, .25)
        page.get_by_label('kick instrument', exact=True).select_option('kick_industrial')
        page.get_by_role('button', name='solo kick', exact=True).click()
        page.keyboard.press('Escape')
        for _ in range(3):
            page.locator('#undo').click()
        self.assertEqual(self.state()['channels']['kick'], before)
        page.locator('[data-open="mixerSheet"]').click()
        self.assertAlmostEqual(float(gain.input_value()), before['gain'], delta=.006)
        expect(page.get_by_label('kick instrument', exact=True)).to_have_value(before['instrument'])
        expect(page.get_by_role('button', name='solo kick', exact=True)).to_have_attribute('aria-pressed', 'false')
        page.keyboard.press('Escape')
        # Strips lent to the tour come back to their place.
        page.locator('#melodyQuick').click()
        expect(page.locator('#tourControls [data-channel="lead"]')).to_be_visible()
        page.locator('#tourSkip').click()
        expect(page.locator('#mixer .channel')).to_have_count(6)
        self.assertEqual(page.locator('#mixer .channel').evaluate_all('els=>els.map(e=>e.dataset.channel)'), ['kick', 'snare', 'hat', 'bass', 'lead', 'pad'])
        # A step keeps the keyboard focus while the pattern around it changes.
        self.step('snare', 3).focus()
        page.keyboard.press('Control+z')
        expect(self.step('snare', 3)).to_be_focused()

    def test_code_run_shortcut_chords_and_error_line_selection(self):
        page = self.page
        self.workspace('code')
        page.locator('#codeExample').select_option('Chord drift')
        page.locator('#codeEditor').focus()
        page.keyboard.press('Control+Enter')
        expect(page.locator('#codeStatus')).to_contain_text('Code running locally')
        self.assertEqual(page.evaluate('boombox.engine.code.compiled.loops.map(l=>l.name)'), ['chords', 'arp', 'low'])
        page.locator('#stopCode').click()
        page.locator('#codeEditor').fill('use_bpm 120\nlive_loop :x do\n  play chord(:e3, :nope)\n  sleep 1\nend')
        page.locator('#runCode').click()
        expect(page.locator('#codeStatus')).to_have_text('Line 3: Unsupported chord')
        self.assertEqual(page.evaluate('(()=>{const e=document.querySelector("#codeEditor");return document.activeElement===e&&e.value.slice(e.selectionStart,e.selectionEnd);})()'), '  play chord(:e3, :nope)')
        self.assertIsNone(page.evaluate('boombox.engine.code'))

    def test_meter_follows_audio_and_twelve_genres_fit_small_screens(self):
        page = self.page
        self.assertEqual(page.locator('[data-genre]').count(), 12)
        # Lit share of the meter's middle pixel row.
        scale = "(()=>{const canvas=document.querySelector('#meter'),row=canvas.getContext('2d').getImageData(0,canvas.height>>1,canvas.width,1).data;return row.filter((v,i)=>i%4===3&&v>0).length/canvas.width;})()"
        page.locator('#play').click()
        for _ in range(100):
            if page.evaluate(scale) > .01:
                break
            page.wait_for_timeout(50)
        self.assertGreater(page.evaluate(scale), .01)
        page.locator('#stop').click()
        self.assertEqual(page.evaluate(scale), 0)
        for width in [320, 390, 768]:
            page.set_viewport_size({'width': width, 'height': 844})
            self.assertFalse(page.evaluate('document.documentElement.scrollWidth > innerWidth'), width)
            small = page.locator('.pattern-tools button:visible, .history-control button:visible, .lane-label:visible').evaluate_all('els=>els.map(e=>e.getBoundingClientRect()).filter(r=>r.width<43.99||r.height<43.99).length')
            self.assertEqual(small, 0 if width < 600 else small)


if __name__ == '__main__':
    unittest.main()
