"""
Full end-to-end test of Sahaj, driven like a real user in a browser.

Run with tests/run-local.sh (fresh local database + local server), or point it at a server:
    python3 tests/e2e_full.py http://localhost:8787 owner@test.dev <temp-password>

Covers: sign-in and first password, sample patients, adding a patient (typing letter by
letter, to catch focus bugs), walk-in session with every instrument, checkout with a package,
persistence after reload, profile tabs, file upload and delete, booking, calendar, billing,
reports and CSV, settings (typing), team, reminders, command search, dark mode, the patient's
exercise link, offline saving, removing sample patients, front-desk restrictions, phone layout,
and sign-out. Fails on any uncaught page error.
"""
import datetime, json, re, sys, time, traceback
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
TODAY = datetime.datetime.now(IST).date()
iso = lambda d: d.isoformat()
from contextlib import contextmanager
from pathlib import Path
from playwright.sync_api import sync_playwright, expect, Page

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8787').rstrip('/')
EMAIL = sys.argv[2] if len(sys.argv) > 2 else 'owner@test.dev'
TEMP = sys.argv[3] if len(sys.argv) > 3 else 'temp-pass-0000'
NEWPW = 'owner-new-pass-2026'
SHOTS = Path(__file__).resolve().parent / 'shots'
SHOTS.mkdir(exist_ok=True)

results: list[tuple[str, bool, str]] = []
current = ['start']
page_errors: list[str] = []
expect.set_options(timeout=8000)


@contextmanager
def step(name: str, page: Page | None = None):
    t = time.time()
    current[0] = name
    if page and results and not results[-1][1]:  # after a failed step, close any pop-up it left open
        for _ in range(2):
            if page.locator('[role=dialog]').count(): page.keyboard.press('Escape'); page.wait_for_timeout(250)
    try:
        yield
        results.append((name, True, f'{time.time() - t:.1f}s'))
        print(f'  PASS  {name}')
    except Exception as e:
        msg = f'{type(e).__name__}: ' + ' | '.join(l.strip() for l in str(e).splitlines()[:4] if l.strip())[:400]
        results.append((name, False, msg))
        print(f'  FAIL  {name}\n        {msg}')
        if page:
            try: page.screenshot(path=str(SHOTS / f'FAIL_{re.sub(r"[^a-z0-9]+", "_", name.lower())}.png'), full_page=True)
            except Exception: pass


def watch(page: Page, who: str):
    page.on('pageerror', lambda e: page_errors.append(f'{who} during "{current[0]}": {e}\n{(e.stack or "")[:600]}'))


def type_slow(page: Page, locator, text: str):
    """Click, then type one key at a time, like a person. Catches focus jumping."""
    locator.click()
    page.keyboard.type(text, delay=35)


def wait_saved(page: Page, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        t = page.locator('[role=status]').first.inner_text() if page.locator('[role=status]').count() else ''
        if 'Saved' in t:
            return
        page.wait_for_timeout(500)
    raise AssertionError('changes did not finish saving')


def sign_in(page: Page, email: str, pw: str):
    page.goto(BASE + '/')
    expect(page.get_by_role('button', name='Sign in')).to_be_visible()
    if page.get_by_role('button', name='Not you?').is_visible():  # this browser signed in before
        page.get_by_role('button', name='Not you?').click()
    page.get_by_label('Email').fill(email)
    page.get_by_label('Password', exact=True).fill(pw)
    page.get_by_role('button', name='Sign in').click()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        pg = ctx.new_page(); watch(pg, 'owner')
        print(f'Testing {BASE}')
        if len(sys.argv) > 4:  # run only steps whose name contains this text (the rest still run but are not the focus)
            pass

        with step('Wrong password is refused with a message', pg):
            sign_in(pg, EMAIL, 'not-the-password')
            expect(pg.get_by_role('alert')).to_contain_text('do not match')

        with step('First sign-in asks for a new password', pg):
            pg.get_by_label('Password', exact=True).fill(TEMP)
            pg.get_by_role('button', name='Sign in').click()
            expect(pg.get_by_text('Set your own password')).to_be_visible()
            pg.get_by_label('Temporary password').fill(TEMP)
            pw = pg.locator('input[autocomplete=new-password]')
            pw.nth(0).fill(NEWPW); pw.nth(1).fill(NEWPW)
            pg.get_by_role('button', name='Save and open my clinic').click()
            expect(pg.get_by_role('heading', level=1)).to_contain_text('Dr.')

        with step('Sample patients are added and saved', pg):
            expect(pg.get_by_text('sample patients', exact=False).first).to_be_visible()
            wait_saved(pg, 60)

        with step('New patient form keeps each field while typing', pg):
            pg.get_by_role('button', name='New patient').first.click()
            dlg = pg.get_by_role('dialog', name='New patient')
            phone = dlg.locator('input[inputmode=tel]')
            type_slow(pg, phone, '9876543210')
            name = dlg.get_by_label('Full name')
            type_slow(pg, name, 'Asha Rao')
            age = dlg.get_by_label('Age')
            type_slow(pg, age, '58')
            cond = dlg.get_by_label('Condition (optional)')
            type_slow(pg, cond, 'Knee pain after a fall')
            expect(phone).to_have_value('9876543210')
            expect(name).to_have_value('Asha Rao')
            expect(age).to_have_value('58')
            expect(cond).to_have_value('Knee pain after a fall')

        with step('Add patient needs consent, then opens the profile', pg):
            dlg = pg.get_by_role('dialog', name='New patient')
            expect(dlg.get_by_role('button', name='Add patient')).to_be_disabled()
            dlg.get_by_role('checkbox').check()
            dlg.get_by_role('button', name='Add patient').click()
            expect(pg.get_by_role('heading', name=re.compile('Asha Rao'))).to_be_visible()

        with step('Walk-in session: body map, pain dial, goniometer, treatment, exercises, note', pg):
            pg.get_by_role('button', name='Start session now').click()
            expect(pg.get_by_role('slider', name='Pain today, 0 to 10')).to_be_visible()
            pg.get_by_role('button', name='Knee', exact=True).first.click()  # body map comes first
            dial = pg.get_by_role('slider', name='Pain today, 0 to 10'); dial.focus()
            for _ in range(4): pg.keyboard.press('ArrowRight')
            expect(dial).to_have_attribute('aria-valuenow', '4')
            gonio = pg.get_by_role('slider', name='Knee flexion'); gonio.focus()
            before = int(gonio.get_attribute('aria-valuenow'))
            for _ in range(3): pg.keyboard.press('ArrowRight')
            expect(gonio).to_have_attribute('aria-valuenow', str(before + 15))
            pg.get_by_role('button', name='IFT', exact=True).click()
            pg.get_by_role('button', name='Add Quad sets').click()
            pg.get_by_role('button', name='Add Heel slides').click()
            # His own treatment and exercise, typed once
            pg.get_by_label('Add a treatment').fill('Cupping therapy'); pg.get_by_label('Add a treatment').press('Enter')
            expect(pg.get_by_role('button', name='Cupping therapy', exact=True)).to_have_attribute('aria-pressed', 'true')
            pg.get_by_role('button', name='MRI knee', exact=True).click()
            pg.get_by_label('Add an investigation').fill('X-ray left knee AP & lateral'); pg.get_by_label('Add an investigation').press('Enter')
            expect(pg.get_by_text('2 on the sheet and the WhatsApp plan')).to_be_visible()
            pg.get_by_role('button', name='Type your own exercise').click()
            pg.get_by_label('Exercise name').fill('Wall push-ups')
            pg.get_by_label('How to do it').fill('Hands on the wall, bend the elbows slowly')
            pg.get_by_label('Hold for, in seconds (optional)').fill('5')
            pg.get_by_role('button', name='Add exercise').click()
            expect(pg.get_by_role('button', name=re.compile('^Remove '))).to_have_count(3)
            expect(pg.get_by_text('3 in the home programme')).to_be_visible()
            expect(pg.get_by_role('button', name=re.compile('^Wall push-ups$'))).to_have_attribute('aria-pressed', 'true')  # now a favourite
            pg.get_by_role('button', name='More reps').first.click()
            note = pg.get_by_placeholder('Anything worth remembering next time')
            type_slow(pg, note, 'Walked in with a stick')
            expect(note).to_have_value('Walked in with a stick')
            pg.screenshot(path=str(SHOTS / 'session.png'), full_page=True)

        with step('Checkout sells a package and records the session', pg):
            pg.get_by_role('button', name=re.compile('^Finish session')).click()
            dlg = pg.get_by_role('dialog')
            dlg.get_by_role('button', name=re.compile('10-session rehab')).click()
            dlg.get_by_role('button', name=re.compile('^Mark .* paid')).click()
            expect(pg.get_by_role('dialog', name='Session recorded')).to_be_visible()
            expect(pg.get_by_text('Session 1 of 10 done')).to_be_visible()
            pg.get_by_role('button', name='Back to queue').click()
            wait_saved(pg)

        with step('Everything is still there after reloading', pg):
            pg.reload()
            data = pg.request.get(BASE + '/api/data').json()
            ses = data['session'][-1]
            own = [x for x in ses['exercises'] if x['id'].startswith('cx_')]
            assert own and own[0]['name'] == 'Wall push-ups' and own[0]['hold'] == 5 and 'elbows' in own[0]['cue'], ses['exercises']
            assert 'Cupping therapy' in ses['modalities'], ses['modalities']
            assert ses.get('investigations') == ['MRI knee', 'X-ray left knee AP & lateral'], ses.get('investigations')
            expect(pg.get_by_role('heading', level=1)).to_contain_text('Dr.', timeout=15000)
            pg.evaluate("location.hash='patients'")
            search = pg.get_by_placeholder('Name, phone or condition')
            type_slow(pg, search, 'Asha')
            expect(search).to_have_value('Asha')
            pg.get_by_role('button', name='Asha Rao').click()
            expect(pg.get_by_text('9 left')).to_be_visible()
            pg.get_by_role('button', name='Sessions', exact=True).click()
            expect(pg.get_by_text('Walked in with a stick')).to_be_visible()

        with step('Files: upload an X-ray, view it, delete it', pg):
            png = SHOTS / 'xray.png'
            png.write_bytes(bytes.fromhex(
                '89504e470d0a1a0a0000000d4948445200000010000000100802000000909168'
                '360000001d49444154789c63fccf00012c40c2c0c2c0c2c0c2c0c2c0c2c0c2c0'
                'c2c0c00000aa1c04f5b6d8c4f10000000049454e44ae426082'))
            pg.get_by_role('button', name=re.compile('^Files')).click()
            pg.locator('input[type=file]').set_input_files(str(png))
            ld = pg.get_by_role('dialog', name='What are you uploading?')
            ld.get_by_role('button', name='X-ray', exact=True).click()
            ld.get_by_label('Report details').fill('Left knee')
            pg.screenshot(path=str(SHOTS / 'upload-type.png'))
            ld.get_by_role('button', name='Upload X-ray · Left knee').click()
            img = pg.locator('img[src^="/api/files/"]')
            expect(img).to_have_count(1, timeout=15000)
            expect(pg.get_by_text('X-ray · Left knee', exact=True)).to_be_visible()
            pg.get_by_role('button', name='Change type of X-ray · Left knee').click()
            ld = pg.get_by_role('dialog', name='Type of report')
            ld.get_by_role('button', name='MRI', exact=True).click(); ld.get_by_role('button', name='Save').click()
            expect(pg.get_by_text('MRI · Left knee', exact=True)).to_be_visible()
            pg.screenshot(path=str(SHOTS / 'files-typed.png'))
            fl = pg.request.get(BASE + '/api/data').json()['file']; assert [f.get('label') for f in fl] == ['MRI · Left knee'], fl
            r = pg.request.get(BASE + img.first.get_attribute('src'))
            assert r.status == 200 and r.headers['content-type'].startswith('image/'), r.status
            img.first.hover()
            pg.get_by_role('button', name=re.compile('^Delete ')).click()
            pg.get_by_role('dialog').get_by_role('button', name='Delete').click()
            expect(img).to_have_count(0)

        with step('Booking from the profile shows on the calendar', pg):
            pg.get_by_role('button', name='Book', exact=True).click()
            dlg = pg.get_by_role('dialog', name='Book appointment')
            dlg.locator('button[aria-pressed]').filter(has_text=re.compile(r'^\D{3}\d+$')).nth(1).click()
            dlg.locator('button:not([disabled])').filter(has_text=re.compile(r'^\d\d:\d\d$')).first.click()
            dlg.get_by_role('button', name=re.compile('^Book')).last.click()
            pg.evaluate("location.hash='calendar'")
            expect(pg.get_by_role('button', name=re.compile('Asha Rao')).first).to_be_visible()

        with step('Billing: collect an unpaid bill', pg):
            pg.evaluate("location.hash='billing'")
            expect(pg.get_by_role('heading', name='Billing')).to_be_visible()
            pg.wait_for_timeout(800)  # let the page finish animating in
            btn = pg.get_by_role('button', name=re.compile('^Collect '))
            n = btn.count()
            assert n >= 1, 'no unpaid bill to collect'
            btn.first.click()
            pg.get_by_role('dialog').get_by_role('button', name=re.compile('^Mark .* paid')).click()
            expect(btn).to_have_count(n - 1)

        with step('Reports load, switch range, export CSV', pg):
            pg.evaluate("location.hash='reports'")
            expect(pg.get_by_text('Collected', exact=True)).to_be_visible()
            pg.get_by_role('button', name='This year').click()
            with pg.expect_download() as d:
                pg.get_by_role('button', name='Bills CSV').click()
            assert d.value.suggested_filename.endswith('.csv')
            pg.screenshot(path=str(SHOTS / 'reports.png'), full_page=True)

        with step('Settings fields keep focus while typing and save', pg):
            pg.evaluate("location.hash='settings'")
            cname = pg.get_by_label('Clinic name')
            cname.fill('')
            type_slow(pg, cname, 'PhysioMitra Clinic')
            expect(cname).to_have_value('PhysioMitra Clinic')
            pkg = pg.get_by_label('Name', exact=True).first  # the package name, not "Clinic name"
            pkg.fill('')
            type_slow(pg, pkg, '10 sessions knee')
            expect(pkg).to_have_value('10 sessions knee')
            pg.reload()  # straight away, with no pause: nothing typed may be lost
            expect(pg.get_by_role('heading', level=1)).to_be_visible(timeout=15000)
            pg.evaluate("location.hash='settings'")
            expect(pg.get_by_label('Clinic name')).to_have_value('PhysioMitra Clinic')
            expect(pg.get_by_label('Name', exact=True).first).to_have_value('10 sessions knee')
            wait_saved(pg)
            me = pg.request.get(BASE + '/api/me').json()
            assert me['clinic']['name'] == 'PhysioMitra Clinic', me['clinic']['name']

        desk_temp = ''
        with step('Team: add a front-desk login', pg):
            pg.evaluate("location.hash='settings'")
            pg.get_by_role('button', name='Add staff').click()
            dlg = pg.get_by_role('dialog', name='Add staff')
            n = dlg.get_by_label('Full name'); type_slow(pg, n, 'Pooja Sharma')
            e = dlg.get_by_label('Email (used to sign in)'); type_slow(pg, e, 'pooja@test.dev')
            expect(n).to_have_value('Pooja Sharma'); expect(e).to_have_value('pooja@test.dev')
            dlg.get_by_role('button', name='Add and get login').click()
            msg = pg.get_by_role('dialog', name='Send this login').locator('pre').inner_text()
            desk_temp = re.search(r'Temporary password: (\S+)', msg).group(1)
            pg.get_by_role('button', name='Done').click()
            expect(pg.get_by_text('pooja@test.dev', exact=True)).to_be_visible()

        with step('Reminders: switch on and pick a language', pg):
            sw = pg.get_by_role('switch', name='Automatic reminders')
            sw.click(); expect(sw).to_have_attribute('aria-checked', 'true')
            expect(pg.get_by_text('not connected yet')).to_be_visible()
            wait_saved(pg)

        with step('Your account: password fields keep their text', pg):
            cur = pg.get_by_label('Current password'); type_slow(pg, cur, 'abc')
            nxt = pg.get_by_label('New password (10+ characters)'); type_slow(pg, nxt, 'abcdefghij')
            expect(cur).to_have_value('abc'); expect(nxt).to_have_value('abcdefghij')

        with step('Two patients in session at once, each keeps its own work', pg):
            pg.evaluate("location.hash='today'")
            starts = pg.locator('li').get_by_role('button', name='Start', exact=True)
            expect(starts.first).to_be_visible(timeout=10000)
            n0 = starts.count(); assert n0 >= 2, n0
            starts.first.click()
            note = pg.get_by_placeholder('Anything worth remembering next time')
            expect(note).to_be_visible()
            first = pg.get_by_role('heading', level=1).inner_text()
            type_slow(pg, note, 'On the IFT machine')
            pg.get_by_role('button', name='Queue').click()
            pg.locator('li').get_by_role('button', name='Start', exact=True).first.click()
            expect(pg.get_by_role('heading', level=1)).not_to_have_text(re.compile('^Good |' + re.escape(first) + '$'))
            second = pg.get_by_role('heading', level=1).inner_text()
            assert second != first, (first, second)
            expect(pg.get_by_placeholder('Anything worth remembering next time')).to_have_value('')
            tabs = pg.get_by_role('tablist', name=re.compile('Patients in')).get_by_role('tab')
            expect(tabs).to_have_count(2)
            pg.screenshot(path=str(SHOTS / 'two-in-session.png'))
            tabs.filter(has_text=first.split(' ')[0]).click()
            expect(pg.get_by_role('heading', level=1)).to_have_text(first)
            expect(pg.get_by_placeholder('Anything worth remembering next time')).to_have_value('On the IFT machine')
            pg.get_by_role('button', name='Queue').click()
            expect(pg.locator('li').get_by_role('button', name=re.compile('^Continue'))).to_have_count(4)  # 2 on the Now panel, 2 in the queue
            board = pg.get_by_role('region', name=re.compile('^In session now'))
            expect(board).to_contain_text('In session now2')
            expect(board.get_by_role('button', name=re.compile('^Continue'))).to_have_count(2)
            t1 = board.get_by_label(re.compile('minutes in session')).first.inner_text(); pg.wait_for_timeout(2100)
            assert board.get_by_label(re.compile('minutes in session')).first.inner_text() != t1, 'clock is not running'
            pg.screenshot(path=str(SHOTS / 'live-board.png'), full_page=True)
            # Her profile agrees: in session, Continue, and no second Start
            pg.evaluate("location.hash='patients'")
            row = pg.get_by_role('row').filter(has_text=first)
            expect(row.get_by_text('In session', exact=True)).to_be_visible()
            row.get_by_role('button', name=first).click()
            expect(pg.get_by_text(re.compile(r'^In session · \d+ min$'))).to_be_visible()
            expect(pg.get_by_role('button', name=re.compile('^Start session'))).to_have_count(0)
            n_appts = len(pg.request.get(BASE + '/api/data').json()['appointment'])
            pg.get_by_role('button', name='Continue session').click()
            expect(pg.get_by_role('heading', level=1)).to_have_text(first)
            expect(pg.get_by_placeholder('Anything worth remembering next time')).to_have_value('On the IFT machine')
            pg.wait_for_timeout(1500)
            assert len(pg.request.get(BASE + '/api/data').json()['appointment']) == n_appts, 'a second appointment was made'
            pg.get_by_role('button', name='Queue').click()
            expect(pg.locator('li').get_by_role('button', name='Start', exact=True)).to_have_count(n0 - 2)

        with step('Signature photo and payment QR: cleaned, saved, printed, shown at checkout', pg):
            from PIL import Image, ImageDraw
            import math
            # A phone photo of a signature: off-white paper, a shadow across it, blue ink
            im = Image.new('RGB', (900, 500), (236, 232, 222)); dr = ImageDraw.Draw(im)
            for x in range(900): dr.line([(x, 0), (x, 500)], fill=(236 - x // 30, 232 - x // 30, 222 - x // 30))
            pts = [(150 + t * 6, 260 + int(60 * math.sin(t / 6)) + (t % 17)) for t in range(100)]
            dr.line(pts, fill=(30, 45, 120), width=9)
            sigf = SHOTS.parent / 'sig-photo.jpg'; im.save(sigf, quality=85)
            pg.evaluate("location.hash='settings'")
            pg.get_by_label('Signature photo').set_input_files(str(sigf))
            sig = pg.get_by_role('img', name='Your signature')
            expect(sig).to_be_visible(timeout=15000)
            expect(sig).to_have_attribute('src', re.compile(r'^/api/clinic/image/signature\?v=\d+'))
            r = pg.request.get(BASE + sig.get_attribute('src'))
            assert r.ok and r.headers['content-type'] == 'image/png', r.status
            with open('/tmp/sig-clean.png', 'wb') as f: f.write(r.body())
            cl = Image.open('/tmp/sig-clean.png'); assert cl.mode == 'RGBA' and cl.getpixel((2, 2))[3] == 0, (cl.mode, cl.getpixel((2, 2)))
            assert cl.width <= 600 and cl.height < 260, cl.size  # cropped to the ink
            upi = pg.get_by_label('UPI ID (optional)'); upi.fill('physiomitra@okhdfcbank')
            pg.get_by_role('switch', name='Print the QR on sheets').click()
            pg.screenshot(path=str(SHOTS / 'settings-sign-qr.png'))
            wait_saved(pg)
            pg.reload(); pg.evaluate("location.hash='settings'")
            expect(pg.get_by_label('UPI ID (optional)')).to_have_value('physiomitra@okhdfcbank')
            expect(pg.get_by_role('img', name='Your signature')).to_be_visible()
            # On the printout and at checkout
            pg.evaluate("location.hash='today'")
            pg.get_by_role('region', name=re.compile('^In session now')).get_by_role('button', name=re.compile('^Continue')).first.click()
            pg.get_by_role('radio', name='Printout').or_(pg.get_by_role('button', name='Printout')).first.click()
            sheet = pg.get_by_label('Preview of the printed sheet')
            expect(sheet.get_by_role('img', name="Doctor's signature")).to_be_visible()
            expect(sheet.get_by_text('Scan to pay')).to_be_visible()
            expect(sheet.get_by_role('img', name='UPI QR code')).to_be_visible()
            sheet.screenshot(path=str(SHOTS / 'sheet-signed.png'))
            dial = pg.get_by_role('slider', name='Pain today, 0 to 10'); dial.focus(); dial.press('ArrowUp')
            pg.get_by_role('button', name=re.compile('^Dry needling')).click()  # a paid extra, so something is due
            pg.get_by_role('button', name=re.compile('^Finish session')).click()
            dlg = pg.get_by_role('dialog')
            expect(dlg.get_by_text('Patient scans to pay')).to_be_visible()
            expect(dlg.get_by_role('img', name='UPI QR code')).to_be_visible()
            expect(dlg.get_by_text('Amount is filled in. Paying physiomitra@okhdfcbank.')).to_be_visible()
            dlg.screenshot(path=str(SHOTS / 'checkout-qr.png'))
            dlg.get_by_role('button', name='Close').or_(dlg.get_by_role('button', name='Cancel')).first.click()

        with step('Visits left open on an earlier day show on Today: finish one, close one', pg):
            data = pg.request.get(BASE + '/api/data').json()
            pats = [p for p in data['patient'] if p.get('name')][:3]
            assert len(pats) == 3, len(pats)
            y = iso(TODAY - datetime.timedelta(days=1)); y2 = iso(TODAY - datetime.timedelta(days=2)); y3 = iso(TODAY - datetime.timedelta(days=3))
            for pid, st, d, aid in [(pats[0]['id'], 'in-session', y, 'a_left_insession'), (pats[1]['id'], 'arrived', y2, 'a_left_arrived'), (pats[2]['id'], 'in-session', y3, 'a_left_record')]:
                r = pg.evaluate("""async ([id, data]) => (await fetch('/api/records/appointment/' + id, { method: 'PUT', headers: { 'X-Sahaj': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) })).status""",
                                [aid, {'id': aid, 'patientId': pid, 'date': d, 'time': '19:21', 'mins': 30, 'kind': 'Session', 'status': st, 'startedAt': d + 'T13:51:17.006Z' if st == 'in-session' else None}])
                assert r == 200, r
            pg.reload(); pg.evaluate("location.hash='today'")
            first0 = pats[0]['name'].split(' ')[0]
            row = pg.get_by_role('listitem').filter(has_text=re.compile(f"{re.escape(pats[0]['name'])}'s session on .* wasn't finished"))
            expect(row).to_be_visible(timeout=15000)
            expect(pg.get_by_role('listitem').filter(has_text='checked in on')).to_contain_text(pats[1]['name'])
            pg.screenshot(path=str(SHOTS / 'leftovers.png'), full_page=True)
            # "Not seen" clears it without recording anything
            pg.get_by_role('button', name=re.compile(f"^{re.escape(pats[1]['name'].split(' ')[0])} was not seen on .*: close it$")).click()
            expect(pg.get_by_role('listitem').filter(has_text='checked in on')).to_have_count(0)
            # "Yes, record it": the visit goes on its own date, with how it was paid
            first2 = pats[2]['name'].split(' ')[0]
            pg.get_by_role('button', name=re.compile(f"^Yes, {re.escape(first2)} was seen on")).click()
            rd = pg.get_by_role('dialog', name=re.compile(f"^Record {re.escape(first2)}'s session on"))
            if rd.get_by_role('group', name='How was it paid').count():
                rd.get_by_role('button', name='Not paid yet').click()
            rd.get_by_role('button', name='Record session').click()
            expect(pg.get_by_text(re.compile(f"{re.escape(first2)}'s session on .* recorded"))).to_be_visible()
            row.get_by_role('button', name='Open and add notes').click()
            expect(pg.get_by_role('heading', level=1)).to_have_text(pats[0]['name'])
            expect(pg.get_by_text(re.compile(r'^00:0\d$')).first).to_be_visible()  # a fresh clock, not 20 hours
            pg.get_by_role('button', name='Queue').click()
            expect(pg.get_by_role('region', name=re.compile('^In session now'))).to_contain_text(pats[0]['name'])
            expect(pg.get_by_role('listitem').filter(has_text=re.compile("wasn't finished"))).to_have_count(0)
            pg.wait_for_timeout(1500)
            all_ = pg.request.get(BASE + '/api/data').json()
            ap = {a['id']: a for a in all_['appointment']}
            assert ap['a_left_record']['status'] == 'done' and not ap['a_left_record'].get('closed'), ap['a_left_record']
            rec = [x for x in all_['session'] if x['patientId'] == pats[2]['id'] and x['date'] == y3]
            assert len(rec) == 1, rec
            invs = [i for i in all_['invoice'] if i['patientId'] == pats[2]['id'] and i['date'] == y3]
            assert len(invs) == 1 and (invs[0]['status'] == 'due' or invs[0]['total'] == 0), invs
            assert ap['a_left_arrived']['status'] == 'done' and ap['a_left_arrived'].get('closed') is True, ap['a_left_arrived']
            assert ap['a_left_insession']['date'] == iso(TODAY) and ap['a_left_insession']['status'] == 'in-session', ap['a_left_insession']

        with step('Search (Ctrl K) finds a patient', pg):
            pg.keyboard.press('Control+k')
            box = pg.get_by_placeholder('Type a name, phone number, exercise or action')
            pg.keyboard.type('Asha', delay=40)
            expect(box).to_have_value('Asha')
            pg.keyboard.press('Enter')
            expect(pg.get_by_role('heading', name=re.compile('Asha Rao'))).to_be_visible()

        with step('Sahaj icon: installable, one-tap install, and opening with no internet', pg):
            pg.evaluate("location.hash='today'"); pg.wait_for_timeout(1500)
            cdp = ctx.new_cdp_session(pg)
            assert cdp.send('Page.getInstallabilityErrors')['installabilityErrors'] == []
            man = pg.request.get(BASE + '/manifest.webmanifest')
            assert man.ok and man.headers['content-type'].startswith('application/manifest+json')
            m = man.json(); assert m['name'] == 'Sahaj' and m['display'] == 'standalone' and {i['sizes'] for i in m['icons']} >= {'192x192', '512x512'}
            for i in m['icons'] + [{'src': '/apple-touch-icon.png'}, {'src': '/favicon.svg'}]:
                assert pg.request.get(BASE + i['src']).ok, i
            # Chrome's offer to install, as the browser sends it
            pg.evaluate("""() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => { window.__prompted = 1 }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e) }""")
            pg.get_by_role('button', name='Install Sahaj on this computer').click()
            expect(pg.get_by_text('Sahaj is installed on this computer')).to_be_visible()
            assert pg.evaluate('window.__prompted') == 1
            pg.reload(); pg.wait_for_timeout(2500)
            ctx.set_offline(True); pg.reload()
            expect(pg.get_by_role('heading', name='No internet right now')).to_be_visible(timeout=10000)
            ctx.set_offline(False); pg.evaluate("window.dispatchEvent(new Event('online'))")
            expect(pg.get_by_role('heading', level=1)).to_contain_text('Dr.', timeout=15000)

        with step('Dark mode switches and stays', pg):
            pg.get_by_role('button', name='Switch to dark').click()
            assert pg.evaluate('document.documentElement.dataset.theme') == 'dark'
            pg.reload(); pg.wait_for_timeout(2500)
            assert pg.evaluate('document.documentElement.dataset.theme') == 'dark'
            pg.get_by_role('button', name='Switch to light').click()

        with step("Patient's exercise link opens on a phone", pg):
            asha = next(x for x in pg.request.get(BASE + '/api/data').json()['patient'] if x['name'] == 'Asha Rao')
            tok = pg.request.post(BASE + '/api/share', headers={'X-Sahaj': '1', 'Content-Type': 'application/json'}, data=json.dumps({'patientId': asha['id'], 'plan': {'first': 'Asha', 'clinic': 'PhysioMitra', 'phone': '', 'doctor': 'Dr. Test', 'next': 'Tomorrow', 'lang': 'en', 'exercises': asha['current']}})).json()['token']
            phone = browser.new_context(viewport={'width': 390, 'height': 844}).new_page(); watch(phone, 'patient')
            phone.goto(f'{BASE}/?plan={tok}')
            expect(phone.get_by_role('heading', name='Hello, Asha')).to_be_visible()
            phone.get_by_role('button', name='Mark done').first.click()
            expect(phone.get_by_text('1 done today')).to_be_visible()
            phone.screenshot(path=str(SHOTS / 'patient_link.png'), full_page=True)

        with step('Patients check in by QR: a new patient and a booked one appear on Today', pg):
            H = {'X-Sahaj': '1', 'Content-Type': 'application/json'}
            asha = next(x for x in pg.request.get(BASE + '/api/data').json()['patient'] if x['name'] == 'Asha Rao')
            assert pg.request.put(BASE + '/api/records/appointment/a_qr_booked', headers=H, data=json.dumps({'data': {'id': 'a_qr_booked', 'patientId': asha['id'], 'date': iso(TODAY), 'time': '23:30', 'mins': 30, 'kind': 'Session', 'status': 'booked', 'token': 'A-50'}})).ok
            pg.evaluate("location.hash='settings'"); pg.reload(); pg.wait_for_timeout(2500)
            pg.get_by_role('button', name='QR check-in').click()
            card = pg.locator('#set-checkin').locator('..')
            card.get_by_role('button', name='Turn on').click()
            expect(card.get_by_role('img', name='Check-in QR code')).to_be_visible()
            jt = pg.request.get(BASE + '/api/join-link').json()['token']; assert jt
            pg.evaluate("location.hash='today'"); pg.wait_for_timeout(1500)
            expect(pg.get_by_role('button', name='Check-in QR')).to_be_visible()
            ph = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True).new_page(); watch(ph, 'check-in')
            ph.goto(f'{BASE}/?join={jt}')
            expect(ph.get_by_role('heading', name='Welcome')).to_be_visible()
            ph.get_by_label('Mobile number').fill('98111 22334'); ph.get_by_label('Full name').fill('Neeraj Kumar'); ph.get_by_label('Age (years)').fill('41')
            ph.get_by_role('radio', name='Male', exact=True).click(); ph.get_by_role('radio', name='Shoulder').click()
            ph.get_by_label(re.compile('Tell us a little')).fill('Cannot lift my arm')
            btn = ph.get_by_role('button', name='Check in', exact=True); expect(btn).to_be_disabled()
            ph.get_by_role('checkbox').check(); btn.click()
            expect(ph.get_by_role('heading', name='You are checked in')).to_be_visible()
            new_tok = ph.locator('.num').filter(has_text=re.compile(r'^A-\d+$')).inner_text()
            ph.get_by_role('button', name='Check in someone else').click()
            ph.get_by_label('Mobile number').fill(asha['phone']); ph.get_by_label('Full name').fill('asha'); ph.get_by_label('Age (years)').fill(str(asha['age']))
            ph.get_by_role('radio', name='Female', exact=True).click(); ph.get_by_role('checkbox').check(); ph.get_by_role('button', name='Check in', exact=True).click()
            expect(ph.get_by_text('A-50', exact=True)).to_be_visible()  # her booking, not a second visit
            # The doctor's Today shows them within a few seconds, without reloading
            expect(pg.get_by_text(f'Neeraj Kumar checked in · token {new_tok}')).to_be_visible(timeout=25000)
            expect(pg.get_by_text('Checked in by QR').first).to_be_visible()
            d = pg.request.get(BASE + '/api/data').json()
            nk = [x for x in d['patient'] if x['name'] == 'Neeraj Kumar']
            assert len(nk) == 1 and nk[0]['phone'] == '+91 98111 22334' and nk[0]['region'] == 'Shoulder' and nk[0]['condition'] == 'Cannot lift my arm' and nk[0]['consentAt'], nk
            na = [a for a in d['appointment'] if a['patientId'] == nk[0]['id']]
            assert len(na) == 1 and na[0]['status'] == 'arrived' and na[0]['self'] and na[0]['token'] == new_tok and na[0]['date'] == iso(TODAY), na
            aa = [a for a in d['appointment'] if a['patientId'] == asha['id'] and a['date'] == iso(TODAY)]
            assert [(a['id'], a['status']) for a in aa if a['status'] != 'done'] == [('a_qr_booked', 'arrived')], aa
            assert len([x for x in d['patient'] if x['name'] == 'Asha Rao']) == 1
            # Bad input, and misuse from one phone
            bad = ph.evaluate("async ([t, b]) => { const r = await fetch('/api/join/' + t, { method: 'POST', headers: { 'X-Sahaj': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); return [r.status, (await r.json()).error] }",
                              [jt, {'phone': '12345', 'name': 'X Y', 'sex': 'M', 'age': 30, 'consent': True}])
            assert bad == [400, 'Please type a 10-digit mobile number.'], bad
            again = {'phone': asha['phone'], 'name': 'Asha', 'sex': 'F', 'age': asha['age'], 'consent': True}
            codes = [ph.evaluate("async ([t, b]) => (await fetch('/api/join/' + t, { method: 'POST', headers: { 'X-Sahaj': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(b) })).status", [jt, again]) for _ in range(5)]
            assert codes == [200, 200, 200, 200, 429], codes
            # Turning it off stops the code
            pg.evaluate("location.hash='settings'"); pg.wait_for_timeout(1500)
            pg.get_by_role('button', name='QR check-in').click(); card.get_by_role('button', name='Turn off').click()
            expect(card.get_by_role('button', name='Turn on')).to_be_visible()
            ph.reload(); expect(ph.get_by_text('This check-in code is no longer in use. Please tell the front desk.')).to_be_visible()
            ph.context.close()

        with step('Offline: changes wait on the device and save when back online', pg):
            pg.evaluate("location.hash='today'"); pg.wait_for_timeout(800)
            ctx.set_offline(True)
            pg.get_by_role('button', name='New patient').first.click()
            dlg = pg.get_by_role('dialog', name='New patient')
            type_slow(pg, dlg.locator('input[inputmode=tel]'), '9811122233')
            type_slow(pg, dlg.get_by_label('Full name'), 'Offline Test')
            dlg.get_by_role('checkbox').check()
            dlg.get_by_role('button', name='Add patient').click()
            expect(pg.get_by_role('status')).to_contain_text('Offline')
            ctx.set_offline(False)
            pg.evaluate("window.dispatchEvent(new Event('online'))")
            wait_saved(pg)
            names = [x['name'] for x in pg.request.get(BASE + '/api/data').json()['patient']]
            assert 'Offline Test' in names, names

        with step('Edit a patient: fix the mobile number, add an allergy note', pg):
            pg.evaluate("location.hash='patients'"); pg.wait_for_timeout(600)
            pg.get_by_text('Offline Test').first.click()
            pg.get_by_role('button', name='Edit details').click()
            ed = pg.get_by_role('dialog', name='Edit details')
            expect(ed.get_by_label('Mobile number')).to_have_value('9811122233')
            ed.get_by_label('Mobile number').fill('98111')
            expect(ed.get_by_role('button', name='Save changes')).to_be_disabled()
            expect(ed.get_by_text('Enter a 10-digit mobile number.')).to_be_visible()
            ed.get_by_label('Mobile number').fill('98765 43210')
            ed.get_by_label('Age').fill('58')
            ed.get_by_label('Important note').fill('Allergic to penicillin')
            ed.get_by_role('button', name='Save changes').click()
            expect(pg.get_by_text('Saved. Reminders and WhatsApp now go to 98765 43210')).to_be_visible()
            expect(pg.get_by_role('link', name='98765 43210')).to_have_attribute('href', 'tel:9876543210')
            expect(pg.get_by_text('Allergic to penicillin')).to_be_visible()
            pg.evaluate("window.__opened = []; window.__tabs = []; window.open = (u, name) => { window.__opened.push(String(u)); window.__tabs.push(String(name)); return null }; 0")
            pg.get_by_role('button', name='WhatsApp', exact=True).click()
            pg.get_by_role('button', name='WhatsApp', exact=True).click()
            assert set(pg.evaluate('window.__tabs')) == {'sahaj-whatsapp'}, list(zip(pg.evaluate('window.__opened'), pg.evaluate('window.__tabs')))  # one WhatsApp tab, reused
            opened = pg.evaluate('window.__opened')
            assert any(u.startswith('https://web.whatsapp.com/send?phone=919876543210&text=') for u in opened), opened  # straight to WhatsApp Web, no app-or-web page
            wait_saved(pg)
            saved = next(x for x in pg.request.get(BASE + '/api/data').json()['patient'] if x['name'] == 'Offline Test')
            assert saved['phone'] == '98765 43210' and saved['age'] == 58 and saved['precaution'] == 'Allergic to penicillin', saved

        with step('Remove sample patients keeps real ones', pg):
            pg.evaluate("location.hash='today'")
            pg.get_by_role('button', name='Remove sample patients').click()
            pg.get_by_role('dialog').get_by_role('button', name=re.compile('^Remove ')).click()
            wait_saved(pg)
            names = [x['name'] for x in pg.request.get(BASE + '/api/data').json()['patient']]
            assert sorted(names) == ['Asha Rao', 'Neeraj Kumar', 'Offline Test'], names

        # ---------- front desk ----------
        dctx = browser.new_context(viewport={'width': 1440, 'height': 900})
        d = dctx.new_page(); watch(d, 'desk')
        with step('Front desk signs in and sets a password', d):
            assert desk_temp, 'no desk login was created'
            sign_in(d, 'pooja@test.dev', desk_temp)
            d.get_by_label('Temporary password').fill(desk_temp)
            pw = d.locator('input[autocomplete=new-password]'); pw.nth(0).fill('desk-pass-2026'); pw.nth(1).fill('desk-pass-2026')
            d.get_by_role('button', name='Save and open my clinic').click()
            expect(d.get_by_role('heading', level=1)).to_contain_text('Pooja')

        with step('Front desk: no Reports, no session notes, no session start, no team', d):
            nav = d.locator('aside nav').inner_text()
            assert 'Reports' not in nav and 'Patients' in nav, nav
            assert d.get_by_role('button', name='Start', exact=True).count() == 0
            r = d.request.put(BASE + '/api/records/session/x1', headers={'X-Sahaj': '1', 'Content-Type': 'application/json'}, data=json.dumps({'data': {}}))
            assert r.status == 403, r.status
            assert d.request.get(BASE + '/api/team').status == 403
            assert d.request.get(BASE + '/api/data').json()['session'] == []
            d.evaluate("location.hash='patients'")
            d.get_by_role('button', name='Asha Rao').click()
            assert d.get_by_role('button', name='Sessions', exact=True).count() == 0
            d.evaluate("location.hash='settings'")
            expect(d.get_by_text('Your account')).to_be_visible()
            assert d.get_by_role('button', name='Add staff').count() == 0

        # ---------- phone ----------
        mctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        m = mctx.new_page(); watch(m, 'phone')
        with step('Phone: sign in, bottom menu, and typing in a form', m):
            sign_in(m, EMAIL, NEWPW)
            expect(m.get_by_role('heading', level=1)).to_contain_text('Dr.')
            m.locator('nav[aria-label=Main]').last.get_by_role('button', name='Patients').click()
            expect(m.get_by_role('heading', name='Patients')).to_be_visible()
            m.get_by_role('button', name='New patient').first.click()
            dlg = m.get_by_role('dialog', name='New patient')
            n = dlg.get_by_label('Full name'); type_slow(m, n, 'Phone Typing')
            ph = dlg.locator('input[inputmode=tel]'); type_slow(m, ph, '9000000001')
            expect(n).to_have_value('Phone Typing'); expect(ph).to_have_value('9000000001')
            m.screenshot(path=str(SHOTS / 'phone_form.png'))
            dlg.get_by_role('button', name='Cancel').click()

        with step('Sign out returns to the sign-in page', pg):
            pg.evaluate("location.hash='today'")
            pg.locator('aside').get_by_role('button', name='Sign out').click()
            expect(pg.get_by_role('button', name='Sign in')).to_be_visible()
            # Back again: the email is remembered and the cursor is in the password box
            expect(pg.get_by_role('heading', name=re.compile('^Good (morning|afternoon|evening)$'))).to_be_visible()
            expect(pg.get_by_text('owner@test.dev', exact=True)).to_be_visible()
            expect(pg.get_by_label('Password', exact=True)).to_be_focused()
            pg.screenshot(path=str(SHOTS / 'login-returning.png'))
            pg.get_by_label('Password', exact=True).fill(NEWPW)
            pg.get_by_role('button', name='Sign in').click()
            expect(pg.get_by_role('heading', level=1)).to_contain_text('Dr.', timeout=15000)

        browser.close()

    print()
    failed = [r for r in results if not r[1]]
    print(f'{len(results) - len(failed)} passed, {len(failed)} failed, {len(page_errors)} page errors')
    for e in page_errors[:10]:
        print('  PAGE ERROR', e[:300])
    sys.exit(1 if failed or page_errors else 0)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        traceback.print_exc(); sys.exit(2)
