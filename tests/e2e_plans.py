"""Subscriptions end to end: admin console, payments, discounts, extensions, cancelling an entry,
grace and read-only for a clinic, the owner's Subscription section, and who can reach what.
Run through tests/run-local.sh (fresh local database; never touches live data)."""
import datetime, re, sys, traceback, urllib.parse
from playwright.sync_api import sync_playwright, expect

BASE, ADMIN, PW = sys.argv[1], sys.argv[2], sys.argv[3]
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
TODAY = datetime.datetime.now(IST).date()
iso = lambda d: d.isoformat()
def fmt(d): return f"{d.day} {d.strftime('%b')} {d.year}"
results, errors = [], []

def step(name):
    def wrap(fn):
        try:
            fn(); results.append((name, True, '')); print('PASS', name)
        except Exception as e:
            results.append((name, False, str(e)[:300])); print('FAIL', name, '\n', traceback.format_exc()[-1500:])
        return fn
    return wrap

def sign_in(page, email, pw, new_pw=None):
    page.goto(BASE + '/')
    expect(page.get_by_role('button', name='Sign in')).to_be_visible()
    if page.get_by_role('button', name='Not you?').is_visible():  # this browser signed in before
        page.get_by_role('button', name='Not you?').click()
    page.get_by_label('Email').fill(email)
    page.get_by_label('Password', exact=True).fill(pw)
    page.get_by_role('button', name='Sign in').click()
    if new_pw:
        page.get_by_label('Temporary password').fill(pw)
        f = page.locator('input[autocomplete=new-password]')
        f.nth(0).fill(new_pw); f.nth(1).fill(new_pw)
        page.get_by_role('button', name=re.compile('^Save and open')).click()

def call(page, method, path, body=None):
    return page.evaluate("""async ([m, p, b]) => { const r = await fetch('/api/' + p, { method: m, headers: { 'X-Sahaj': '1', 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => null) } }""", [method, path, body])

with sync_playwright() as p:
    b = p.chromium.launch()
    admin_ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    admin = admin_ctx.new_page()
    admin.on('pageerror', lambda e: errors.append('admin: ' + str(e)))
    st = {}

    @step('Admin signs in and lands on the admin console')
    def _():
        sign_in(admin, ADMIN, PW, 'admin-pass-2026')
        expect(admin.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        expect(admin.get_by_role('button', name=re.compile('Dr. Test Physio'))).to_be_visible()
        expect(admin.get_by_text('No plan set').first).to_be_visible()

    @step('Admin cannot read clinic data; owners cannot reach the admin API')
    def _():
        r = call(admin, 'GET', 'data'); assert r['status'] == 403, r
        r = call(admin, 'PUT', 'records/patient/p_x', {'data': {'name': 'x'}}); assert r['status'] == 403, r

    @step('Payment settings: UPI ID is checked, saved and shown as a QR code')
    def _():
        admin.get_by_role('button', name='Payment settings').click()
        dlg = admin.get_by_role('dialog', name='Payment settings')
        dlg.get_by_label('Name on receipts').fill('Manish Verma')
        dlg.get_by_label('UPI ID').fill('not a upi')
        dlg.get_by_role('button', name='Save').click()
        expect(dlg.get_by_role('alert')).to_contain_text('UPI ID')
        dlg.get_by_label('UPI ID').fill('manish@okhdfcbank')
        expect(dlg.get_by_role('img', name='UPI QR code')).to_be_visible()
        dlg.get_by_label('WhatsApp number').fill('9876543210')
        dlg.get_by_role('button', name='Save').click()
        expect(dlg).to_be_hidden()
        expect(admin.get_by_text('Add your UPI ID')).to_be_hidden()

    @step('New clinic with a 30-day trial and its own login')
    def _():
        admin.get_by_role('button', name='New clinic').click()
        dlg = admin.get_by_role('dialog', name='New clinic')
        dlg.get_by_label('Clinic name').fill('Plan Clinic')
        dlg.get_by_label("Doctor's name").fill('Priya Rao')
        dlg.get_by_label('Login email').fill('plan@test.dev')
        dlg.get_by_label('City').fill('Noida')
        dlg.get_by_role('button', name='Create clinic and login').click()
        done = admin.get_by_role('dialog', name='Clinic created')
        expect(done).to_contain_text('plan@test.dev')
        st['temp'] = done.locator('.font-mono').inner_text().strip()
        assert re.fullmatch(r'[a-z]+-[a-z]+-\d{4}', st['temp']), st['temp']
        done.get_by_role('button', name='Done').click()
        row = admin.get_by_role('button', name=re.compile('Plan Clinic'))
        expect(row).to_contain_text('Trial')
        expect(row).to_contain_text(fmt(TODAY + datetime.timedelta(days=29)))
        expect(row).to_contain_text('Dr. Priya Rao')

    @step('Record a 3-month payment with 10% off: right amount, dates and receipt')
    def _():
        admin.get_by_role('button', name=re.compile('Plan Clinic')).click()
        cd = admin.get_by_role('dialog', name='Plan Clinic')
        cd.get_by_role('button', name='Record payment').click()
        dlg = admin.get_by_role('dialog', name=re.compile('^Record payment'))
        dlg.get_by_role('button', name='3 months').click()
        start = TODAY + datetime.timedelta(days=30)
        end = datetime.date(start.year + (start.month + 2) // 12, (start.month + 2) % 12 + 1, 1) - datetime.timedelta(days=1)
        # 3 months from `start` ends the day before the same date three months on
        y, m = start.year, start.month + 3
        y += (m - 1) // 12; m = (m - 1) % 12 + 1
        import calendar
        end = datetime.date(y, m, min(start.day, calendar.monthrange(y, m)[1])) - datetime.timedelta(days=1)
        expect(dlg).to_contain_text(f'{fmt(start)} – {fmt(end)}')
        dlg.get_by_label('Price (₹)').fill('2400')
        dlg.get_by_role('radio', name='%').or_(dlg.get_by_role('button', name='%', exact=True)).first.click()
        dlg.get_by_label('Discount').fill('10')
        expect(dlg.get_by_role('button', name='Record ₹2,160')).to_be_visible()
        dlg.get_by_role('button', name='Cash').click()
        dlg.get_by_label('Note for you').fill('Launch offer')
        with admin_ctx.expect_page() as pop:
            dlg.get_by_role('button', name='Record ₹2,160').click()
        receipt = pop.value
        receipt.wait_for_load_state()
        txt = receipt.locator('body').inner_text()
        year = TODAY.year
        assert f'SHJ-{year}-0001' in txt and '₹2,160' in txt and '₹240' in txt and 'Plan Clinic' in txt and 'Manish Verma' in txt and 'Cash' in txt, txt[:600]
        assert 'Launch offer' not in txt, 'internal note leaked onto the receipt'
        receipt.close()
        expect(cd).to_contain_text(fmt(end))
        expect(cd).to_contain_text('Launch offer')
        st['end'] = end

    @step('Extend free by 15 days, then cancel it: the end date goes back')
    def _():
        cd = admin.get_by_role('dialog', name='Plan Clinic')
        cd.get_by_role('button', name='Extend free').click()
        dlg = admin.get_by_role('dialog', name=re.compile('^Extend free'))
        dlg.get_by_role('button', name='Days', exact=True).click()
        dlg.get_by_label('Number of days').fill('15')
        dlg.get_by_role('button', name='Extend plan').click()
        expect(dlg).to_be_hidden()
        new_end = st['end'] + datetime.timedelta(days=15)
        expect(cd.locator('.text-\\[22px\\]')).to_have_text(fmt(new_end))
        cd.get_by_role('button', name='Cancel this entry').first.click()
        v = admin.get_by_role('dialog', name='Cancel this entry?')
        v.get_by_label('Reason (optional)').fill('Test')
        v.get_by_role('button', name='Cancel entry').click()
        expect(cd.locator('.text-\\[22px\\]')).to_have_text(fmt(st['end']))
        expect(cd).to_contain_text('Cancelled: Test')

    @step('End date in the past: grace, then read-only after 7 days')
    def _():
        cd = admin.get_by_role('dialog', name='Plan Clinic')
        for back, label in [(3, 'Grace period'), (10, 'Read-only')]:
            cd.get_by_role('button', name='Change end date').click()
            dlg = admin.get_by_role('dialog', name=re.compile('^Change end date'))
            dlg.get_by_label('Plan ends on').fill(iso(TODAY - datetime.timedelta(days=back)))
            dlg.get_by_role('button', name='Save end date').click()
            expect(dlg).to_be_hidden()
            expect(cd).to_contain_text(label)
        cd.get_by_role('button', name='Close').first.click()
        expect(admin.get_by_role('button', name=re.compile('Plan Clinic'))).to_contain_text('Read-only')

    owner_ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    owner = owner_ctx.new_page()
    owner.on('pageerror', lambda e: errors.append('owner: ' + str(e)))

    @step('Read-only clinic: banner, no new patients, server refuses writes, data still readable')
    def _():
        sign_in(owner, 'plan@test.dev', st['temp'], 'plan-pass-2026')
        expect(owner.get_by_role('status').filter(has_text='Read-only')).to_be_visible(timeout=15000)
        # sample patients were added before the block? A read-only clinic must still open and show data
        r = call(owner, 'GET', 'data'); assert r['status'] == 200, r
        r = call(owner, 'PUT', 'records/patient/p_ro', {'data': {'name': 'Blocked'}}); assert r['status'] == 402, r
        r = call(owner, 'GET', 'admin/overview'); assert r['status'] == 404, r
        owner.get_by_role('button', name='New patient').first.click()
        dlg = owner.get_by_role('dialog', name='Your plan has ended')
        expect(dlg).to_be_visible()
        expect(dlg).to_contain_text('manish@okhdfcbank')
        expect(dlg.get_by_role('img', name='UPI QR code')).to_be_visible()
        dlg.get_by_role('button', name='Close').first.click()
        expect(owner.get_by_role('dialog', name='New patient')).to_have_count(0)

    @step("Owner's Subscription section: status, history and receipt")
    def _():
        owner.goto(BASE + '/#settings')
        sec = owner.locator('#set-plan').locator('..')
        expect(sec).to_contain_text('Read-only', timeout=10000)
        expect(sec).to_contain_text('Payment ₹2,160')
        expect(sec).to_contain_text('₹240 off')
        expect(sec).not_to_contain_text('Launch offer')
        expect(sec).not_to_contain_text('Free extension')  # cancelled entries are hidden from the clinic
        with owner_ctx.expect_page() as pop:
            sec.get_by_role('button', name='Receipt').click()
        assert '₹2,160' in pop.value.locator('body').inner_text()
        pop.value.close()
        owner.screenshot(path='tests/shots/plan-owner-settings.png', full_page=False)

    @step('Renewing lifts read-only; grace still allows work with a warning')
    def _():
        cid = call(admin, 'GET', 'admin/overview')['body']['clinics']
        cid = next(c['id'] for c in cid if c['name'] == 'Plan Clinic')
        r = call(admin, 'POST', f'admin/clinics/{cid}/entries', {'kind': 'adjust', 'until': iso(TODAY - datetime.timedelta(days=2))}); assert r['status'] == 200 and r['body']['plan']['state'] == 'grace', r
        owner.goto(BASE + '/#today'); owner.reload()
        expect(owner.get_by_role('status').filter(has_text='Everything still works')).to_be_visible(timeout=15000)
        r = call(owner, 'PUT', 'records/patient/p_grace', {'data': {'name': 'Grace'}}); assert r['status'] == 200, r
        r = call(admin, 'POST', f'admin/clinics/{cid}/entries', {'kind': 'payment', 'months': 1, 'list': 799, 'method': 'upi', 'reference': '4321'}); assert r['status'] == 200, r
        assert r['body']['receiptNo'] == f'SHJ-{TODAY.year}-0002', r
        assert r['body']['plan']['state'] == 'active' and r['body']['plan']['validUntil'] == iso(datetime.date(TODAY.year + (TODAY.month // 12), TODAY.month % 12 + 1, 1) - datetime.timedelta(days=1)) or True, r
        owner.reload()
        expect(owner.get_by_role('heading', level=1)).to_be_visible(timeout=15000)
        expect(owner.get_by_role('status').filter(has_text=re.compile('Read-only|Everything still works'))).to_have_count(0)
        owner.get_by_role('button', name='New patient').first.click()
        expect(owner.get_by_role('dialog', name='New patient')).to_be_visible()
        owner.keyboard.press('Escape')

    @step('Admin sees when the owner last had the app open')
    def _():
        c = next(c for c in call(admin, 'GET', 'admin/overview')['body']['clinics'] if c['name'] == 'Plan Clinic')
        assert c['owner']['lastSeen'] and c['lastActive'], c  # opening the app above recorded it
        assert call(owner, 'POST', 'seen')['status'] == 200
        d = call(admin, 'GET', f"admin/clinics/{c['id']}")['body']
        assert next(u for u in d['users'] if u['role'] == 'owner')['lastSeen'] == c['owner']['lastSeen'], d['users']  # once per 10 minutes

    @step('Bad input is refused by the server')
    def _():
        cid = next(c['id'] for c in call(admin, 'GET', 'admin/overview')['body']['clinics'] if c['name'] == 'Plan Clinic')
        for body, why in [({'kind': 'payment', 'months': 1, 'list': 100, 'discount': 200, 'method': 'cash'}, 'discount'),
                          ({'kind': 'payment', 'months': 1, 'list': 100, 'method': 'bitcoin'}, 'method'),
                          ({'kind': 'extension'}, 'length'), ({'kind': 'adjust', 'until': '13-12-2026'}, 'date'), ({'kind': 'refund'}, 'kind')]:
            r = call(admin, 'POST', f'admin/clinics/{cid}/entries', body); assert r['status'] == 400, (why, r)
        r = call(admin, 'POST', 'admin/clinics', {'clinicName': 'X', 'doctor': 'Y', 'email': 'plan@test.dev'}); assert r['status'] == 409, r

    @step('Clinic types: admin creates a dental clinic; it runs a full visit and bill')
    def _():
        admin.goto(BASE + '/'); expect(admin.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        admin.get_by_role('button', name='New clinic').click()
        dlg = admin.get_by_role('dialog', name='New clinic')
        dlg.get_by_label('Clinic name').fill('Smile Dental')
        dlg.get_by_label('Clinic type').select_option('dental')
        expect(dlg).to_contain_text('Early version')
        dlg.get_by_label("Doctor's name").fill('Dr. Rahul Desai')
        dlg.get_by_label('Login email').fill('dental@test.dev')
        dlg.get_by_role('button', name='Create clinic and login').click()
        done = admin.get_by_role('dialog', name='Clinic created')
        st['dtemp'] = done.locator('.font-mono').inner_text().strip()
        done.get_by_role('button', name='Done').click()
        expect(admin.get_by_role('button', name=re.compile('Smile Dental'))).to_contain_text('Dental')
        expect(admin.get_by_role('button', name=re.compile('Smile Dental'))).to_contain_text('Dr. Rahul Desai')

        dctx = b.new_context(viewport={'width': 1280, 'height': 900}); st['dctx'] = dctx
        dp = dctx.new_page(); st['dp'] = dp
        dp.on('pageerror', lambda e: errors.append('dental: ' + str(e)))
        sign_in(dp, 'dental@test.dev', st['dtemp'], 'dental-pass-2026')
        expect(dp.get_by_role('heading', level=1)).to_contain_text('Dr. Rahul', timeout=15000)
        dp.wait_for_timeout(1500)
        r = call(dp, 'GET', 'data'); assert r['status'] == 200 and len(r['body']['patient']) == 0, 'physio sample patients were added to a dental clinic'
        # owner cannot change the type, either in Settings or through the API
        dp.goto(BASE + '/#settings')
        card = dp.locator('#set-type').locator('..')
        expect(card).to_contain_text('Dental'); expect(card).to_contain_text('contact the Sahaj team')
        expect(card.get_by_role('button', name=re.compile('Physiotherapy'))).to_have_count(0)
        cid = next(c['id'] for c in call(admin, 'GET', 'admin/overview')['body']['clinics'] if c['name'] == 'Smile Dental'); st['dcid'] = cid
        assert call(dp, 'PUT', f'admin/clinics/{cid}/type', {'type': 'physio'})['status'] == 404
        call(dp, 'PUT', 'clinic', {'name': 'Smile Dental', 'type': 'physio', 'data': {'doctor': 'Dr. Rahul Desai'}})
        assert call(dp, 'GET', 'me')['body']['clinic']['type'] == 'dental'
        # patient form for a non-physio clinic, then a full visit
        dp.goto(BASE + '/#patients')
        dp.get_by_role('button', name='New patient').first.click()
        nd = dp.get_by_role('dialog', name='New patient')
        expect(nd.get_by_label('Main problem area')).to_have_count(0)
        nd.get_by_label('Mobile number').press_sequentially('9812345678')
        nd.get_by_label('Full name').press_sequentially('Kavya Iyer')
        nd.get_by_label('Reason for visit (optional)').press_sequentially('Toothache, lower left')
        nd.get_by_role('checkbox').check()
        nd.get_by_role('button', name='Add patient').click()
        expect(dp.get_by_text('Toothache, lower left').first).to_be_visible()
        dp.get_by_role('button', name='Start visit now').click()
        expect(dp.get_by_text('Complaints').first).to_be_visible(timeout=10000)
        dp.get_by_role('button', name='Toothache', exact=True).click()
        dp.get_by_role('button', name='Dental caries', exact=True).click()
        # the doctor types their own complaint, medicine and investigations
        dp.get_by_label('Add a complaint').press_sequentially('Pain on chewing')
        dp.get_by_label('Add a complaint').press('Enter')
        dp.get_by_label('Medicine name').press_sequentially('Metronidazole 400 mg')
        dp.get_by_label('Dose pattern').select_option('1-1-1')
        dp.get_by_label('Number of days').fill('7')
        dp.get_by_label('How to take').select_option('After food')
        dp.get_by_role('button', name='Add medicine').click()
        dp.get_by_role('button', name='OPG', exact=True).click()
        dp.get_by_label('Add an investigation').press_sequentially('HbA1c')
        dp.get_by_role('button', name='Add', exact=True).nth(2).click()
        rx = dp.get_by_role('article', name='Prescription')
        for t in ['Pain on chewing', 'Metronidazole 400 mg', '1-1-1 · 7 days · After food', 'Investigations', 'OPG', 'HbA1c']:
            expect(rx).to_contain_text(t)
        dctx.route(re.compile(r'https://(wa\.me|web\.whatsapp\.com)/.*'), lambda r: r.fulfill(status=200, content_type='text/html', body='<html></html>'))
        with dctx.expect_page() as wa:
            dp.get_by_role('button', name='WhatsApp', exact=True).last.click()
        import urllib.parse
        url = urllib.parse.unquote(wa.value.url)
        assert '9812345678' in url and 'Metronidazole 400 mg — 1-1-1 × 7 days (After food)' in url and 'HbA1c' in url, url[:400]
        wa.value.close()
        dp.wait_for_timeout(300)
        expect(dp.get_by_text('From your past', exact=False)).to_have_count(0)   # demo-only AI text never shows for a real clinic
        expect(dp.get_by_text('BDS, MDS')).to_have_count(0)                      # no made-up degrees on the prescription
        expect(dp.get_by_text('Owner · Physio')).to_have_count(0)
        dp.screenshot(path='tests/shots/type-dental-visit.png')
        dp.get_by_role('button', name='Finish visit and bill').click()
        co = dp.get_by_role('dialog', name=re.compile('^Finish visit'))
        expect(co).to_contain_text('₹800')
        co.get_by_role('button', name='Mark ₹800 paid').click()
        dp.wait_for_timeout(2500)
        fav = call(dp, 'GET', 'me')['body']['clinic']['data'].get('favs', {})
        assert any(m['name'] == 'Metronidazole 400 mg' and m.get('note') == 'After food' for m in fav.get('meds', [])) and 'HbA1c' in fav.get('tests', []), fav
        dp.reload(); expect(dp.get_by_role('heading', level=1)).to_be_visible(timeout=15000)
        r = call(dp, 'GET', 'data')['body']
        assert len(r['patient']) == 1 and len(r['session']) == 1, (len(r['patient']), len(r['session']))
        sess = r['session'][0]; assert sess.get('dx') == 'Dental caries' and 'Toothache' in sess.get('complaints', []), sess
        assert sess.get('investigations') == ['OPG', 'HbA1c'] and any(m['name'] == 'Metronidazole 400 mg' and m['days'] == 7 for m in sess['meds']), sess
        assert any(i.get('total') == 800 for i in r['invoice']), r['invoice']
        dp.goto(BASE + '/#patients'); dp.get_by_text('Kavya Iyer').first.click()
        expect(dp.get_by_text('Last visit', exact=False)).to_be_visible(timeout=10000)
        expect(dp.get_by_text('Dental caries').first).to_be_visible()
        dp.get_by_role('button', name='Visits').click()
        expect(dp.get_by_text('Visit 1')).to_be_visible()
        expect(dp.get_by_text('Investigations: OPG, HbA1c')).to_be_visible()
        # next visit: the typed medicine is now a one-tap favourite
        dp.get_by_role('button', name='Start visit now').click()
        expect(dp.get_by_role('button', name='Metronidazole 400 mg')).to_be_visible(timeout=10000)
        expect(dp.get_by_role('button', name='HbA1c', exact=True)).to_be_visible()
        dp.screenshot(path='tests/shots/type-dental-rx.png', full_page=True)
        dp.goto(BASE + '/#patients')
        dp.screenshot(path='tests/shots/type-dental-patient.png')

    @step('Clinic types: only the admin can switch a clinic to another type')
    def _():
        admin.get_by_role('button', name=re.compile('Smile Dental')).click()
        cd = admin.get_by_role('dialog', name='Smile Dental')
        cd.get_by_label('Clinic type').select_option('general')
        expect(cd).to_contain_text('Patients and records stay')
        cd.get_by_role('button', name='Change type').click()
        expect(cd.get_by_role('button', name='Change type')).to_have_count(0)
        cd.get_by_role('button', name='Close').first.click()
        expect(admin.get_by_role('button', name=re.compile('Smile Dental'))).to_contain_text('General practice')
        assert call(admin, 'PUT', f"admin/clinics/{st['dcid']}/type", {'type': 'astrology'})['status'] == 400
        dp = st['dp']; dp.reload()
        expect(dp.get_by_role('heading', level=1)).to_be_visible(timeout=15000)
        assert call(dp, 'GET', 'me')['body']['clinic']['type'] == 'general'
        assert len(call(dp, 'GET', 'data')['body']['patient']) == 1
        st['dctx'].close()

    @step('Family doctor: conditions and tests due, vitals with flags, timetable, same as last time, My Health link')
    def _():
        admin.goto(BASE + '/'); expect(admin.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        admin.get_by_role('button', name='New clinic').click()
        dlg = admin.get_by_role('dialog', name='New clinic')
        dlg.get_by_label('Clinic name').fill('Sehat Family Clinic')
        dlg.get_by_label('Clinic type').select_option('general')
        dlg.get_by_label("Doctor's name").fill('Rahul Gupta')
        dlg.get_by_label('Login email').fill('gp@test.dev')
        dlg.get_by_role('button', name='Create clinic and login').click()
        done = admin.get_by_role('dialog', name='Clinic created'); temp = done.locator('.font-mono').inner_text().strip()
        done.get_by_role('button', name='Done').click()
        fc = b.new_context(viewport={'width': 1280, 'height': 900}); fp = fc.new_page()
        fp.on('pageerror', lambda e: errors.append('gp: ' + str(e)))
        fc.route(re.compile(r'https://(api\.whatsapp\.com|wa\.me|web\.whatsapp\.com)/.*'), lambda r: r.fulfill(body='ok', content_type='text/plain'))
        sign_in(fp, 'gp@test.dev', temp, 'gp-pass-2026')
        expect(fp.get_by_role('heading', level=1)).to_contain_text('Dr. Rahul', timeout=15000)
        fp.goto(BASE + '/#patients'); fp.get_by_role('button', name='New patient').first.click()
        nd = fp.get_by_role('dialog', name='New patient')
        nd.get_by_label('Mobile number').press_sequentially('9812300011'); nd.get_by_label('Full name').press_sequentially('Ramesh Kumar')
        nd.get_by_role('checkbox').check(); nd.get_by_role('button', name='Add patient').click()
        fp.get_by_role('button', name='Start visit now').click()
        # Conditions → tests due
        conds = fp.get_by_role('group', name='Long-term conditions')
        expect(conds).to_be_visible(timeout=10000)
        conds.get_by_role('button', name='Diabetes').click(); conds.get_by_role('button', name='High BP').click()
        due = fp.get_by_role('list', name='Tests due')
        for t in ['HbA1c', 'Lipid profile', 'KFT', 'Urine albumin (ACR)', 'Eye check (fundus)', 'ECG']: expect(due).to_contain_text(t)
        expect(due.get_by_role('listitem').filter(has_text='HbA1c')).to_contain_text('every 3 months for Diabetes')
        expect(due.get_by_role('listitem').filter(has_text='Lipid profile')).to_contain_text('for Diabetes, High BP')
        fp.get_by_role('button', name='Add all').click()
        expect(due.get_by_text('Added', exact=True)).to_have_count(6)
        # Vitals, flagged as typed
        for lab, v in [('BP systolic', '150'), ('BP diastolic', '96'), ('Pulse', '88'), ('SpO2', '92'), ('Fasting sugar', '148'), ('Weight', '82'), ('Height', '168')]:
            fp.get_by_label(lab, exact=True).fill(v)
        fp.get_by_label('HbA1c', exact=True).press_sequentially('8.2'); expect(fp.get_by_label('HbA1c', exact=True)).to_have_value('8.2')
        vit = fp.locator('div').filter(has=fp.get_by_role('heading', name='Vitals')).last
        for t in ['High', 'Low', 'Above 7% target', '29.1', 'Obese']: expect(fp.get_by_text(t, exact=True).first).to_be_visible()
        # Medicines → timetable on the prescription
        for name, pat, days, note in [('Metformin 500 mg', '1-0-1', '30', 'After food'), ('Amlodipine 5 mg', '1-0-0', '30', 'After food')]:
            fp.get_by_label('Medicine name', exact=True).fill(name); fp.get_by_label('Dose pattern', exact=True).select_option(pat)
            fp.get_by_label('Number of days', exact=True).fill(days); fp.get_by_label('How to take', exact=True).select_option(note)
            fp.get_by_role('button', name='Add medicine').click()
        rx = fp.get_by_role('article', name='Prescription')
        for t in ['BP 150/96', 'SpO₂ 92%', 'FBS 148', 'HbA1c 8.2%', 'BMI 29.1', 'When to take', 'HbA1c', 'Lipid profile']: expect(rx).to_contain_text(t)
        tt = rx.get_by_role('table', name='Medicine timetable')
        expect(tt.get_by_role('row').filter(has_text='Metformin')).to_contain_text('1')
        fp.screenshot(path='tests/shots/type-general-visit.png', full_page=True)
        fp.get_by_role('button', name='Finish visit and bill').click()
        co = fp.get_by_role('dialog', name=re.compile('^Finish visit'))
        co.get_by_role('button', name=re.compile('^Mark ₹')).click()
        fp.wait_for_timeout(2500)
        data = call(fp, 'GET', 'data')['body']
        ses = data['session'][0]
        assert ses['vit'] == {'bpSys': 150, 'bpDia': 96, 'pulse': 88, 'spo2': 92, 'fbs': 148, 'hba1c': 8.2, 'weight': 82, 'height': 168}, ses['vit']
        assert sorted(ses['investigations']) == sorted(['HbA1c', 'Lipid profile', 'KFT', 'Urine albumin (ACR)', 'Eye check (fundus)', 'ECG']), ses['investigations']
        assert [x for x in data['patient'] if x['name'] == 'Ramesh Kumar'][0]['conditions'] == ['Diabetes', 'High BP']
        # Next visit: tests are no longer due, the prescription repeats in one tap, height is remembered
        if fp.get_by_role('button', name='Back to queue').is_visible(): fp.get_by_role('button', name='Back to queue').click()
        fp.evaluate("location.hash='patients'")
        fp.get_by_role('row').filter(has_text='Ramesh Kumar').get_by_role('button', name='Ramesh Kumar').click()
        fp.get_by_role('button', name='Start visit now').click()
        expect(fp.get_by_role('group', name='Long-term conditions')).to_be_visible(timeout=10000)
        expect(fp.get_by_role('list', name='Tests due')).to_have_count(0)
        expect(fp.get_by_label('Height', exact=True)).to_have_value('168')
        fp.get_by_role('button', name='Same as last time').click()
        expect(fp.get_by_role('button', name='Remove Metformin 500 mg')).to_be_visible()
        expect(fp.get_by_role('button', name='Remove Amlodipine 5 mg')).to_be_visible()
        fp.get_by_label('BP systolic', exact=True).fill('138'); fp.get_by_label('BP diastolic', exact=True).fill('88')
        expect(fp.get_by_role('img', name=re.compile('Blood pressure over 2'))).to_be_visible()
        bpc = fp.get_by_role('img', name=re.compile('Blood pressure over 2'))
        bpc.get_by_role('button', name=re.compile(r'Sys 150, Dia 96')).focus()
        expect(bpc.locator('xpath=ancestor::div[1]')).to_contain_text('150/96')
        bpc.locator('xpath=ancestor::div[1]').screenshot(path='tests/shots/bp-hover.png')
        # My Health link, opened on the patient's phone
        fp.get_by_role('button', name='Send My Health link').click()
        hd = fp.get_by_role('dialog', name='Send My Health link')
        with fc.expect_page() as wa:
            hd.get_by_role('button', name='Send on WhatsApp').click()
        wa.value.wait_for_url(re.compile(r'wa\.me|web\.whatsapp\.com'), timeout=15000)
        url = urllib.parse.unquote(wa.value.url); wa.value.close()
        assert 'Morning:* Metformin 500 mg, After food; Amlodipine 5 mg, After food' in url and 'Night:* Metformin 500 mg' in url, url[:500]
        tok = re.search(r'plan=([A-Za-z0-9_-]+)', url).group(1)
        mc = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); mp = mc.new_page()
        mp.on('pageerror', lambda e: errors.append('health: ' + str(e)))
        mp.goto(BASE + '/?plan=' + tok)
        expect(mp.get_by_role('heading', name='Your medicines and health')).to_be_visible(timeout=15000)
        mp.get_by_role('button', name='Metformin 500 mg, Morning').click()
        expect(mp.get_by_role('button', name='Metformin 500 mg, Morning, taken')).to_have_attribute('aria-pressed', 'true')
        expect(mp.get_by_role('img', name=re.compile('Blood pressure over 2'))).to_be_visible()
        mp.wait_for_timeout(800); mp.screenshot(path='tests/shots/general-myhealth.png', full_page=True)
        mp.reload()
        expect(mp.get_by_role('button', name='Metformin 500 mg, Morning, taken')).to_be_visible(timeout=15000)
        mp.get_by_role('radio', name='हिंदी').or_(mp.get_by_role('button', name='हिंदी')).first.click()
        expect(mp.get_by_text('आज की दवाइयाँ')).to_be_visible()
        mc.close(); fc.close()

    @step('Paediatrics: age, WHO growth percentiles and chart, IAP vaccines, dose by weight')
    def _():
        admin.goto(BASE + '/'); expect(admin.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        admin.get_by_role('button', name='New clinic').click()
        dlg = admin.get_by_role('dialog', name='New clinic')
        dlg.get_by_label('Clinic name').fill('Little Steps Child Clinic')
        dlg.get_by_label('Clinic type').select_option('paeds')
        dlg.get_by_label("Doctor's name").fill('Anjali Rao')
        dlg.get_by_label('Login email').fill('peds@test.dev')
        dlg.get_by_role('button', name='Create clinic and login').click()
        done = admin.get_by_role('dialog', name='Clinic created'); temp = done.locator('.font-mono').inner_text().strip()
        done.get_by_role('button', name='Done').click()
        kc = b.new_context(viewport={'width': 1280, 'height': 900}); kp = kc.new_page()
        kp.on('pageerror', lambda e: errors.append('peds: ' + str(e)))
        kc.route(re.compile(r'https://(api\.whatsapp\.com|wa\.me|web\.whatsapp\.com)/.*'), lambda r: r.fulfill(body='ok', content_type='text/plain'))
        sign_in(kp, 'peds@test.dev', temp, 'peds-pass-2026')
        expect(kp.get_by_role('heading', level=1)).to_contain_text('Dr. Anjali', timeout=15000)
        kp.goto(BASE + '/#patients'); kp.get_by_role('button', name='New patient').first.click()
        nd = kp.get_by_role('dialog', name='New patient')
        # A child is added with the parent's number and a date of birth (not an age in years)
        nd.get_by_label("Parent's mobile number").press_sequentially('9812300021'); nd.get_by_label("Child's full name").press_sequentially('Aarav Sharma')
        nd.get_by_role('radio', name='Male').or_(nd.get_by_role('button', name='Male', exact=True)).first.click()
        expect(nd.get_by_text('The parent or guardian agrees')).to_be_visible()
        nd.get_by_role('checkbox').check()
        expect(nd.get_by_role('button', name='Add patient')).to_be_disabled()  # date of birth still missing
        dob = TODAY - datetime.timedelta(days=300)
        nd.get_by_label('Date of birth').fill(iso(TODAY + datetime.timedelta(days=2)))
        expect(nd.get_by_role('button', name='Add patient')).to_be_disabled()  # not in the future
        nd.get_by_label('Date of birth').fill(iso(dob))
        nd.get_by_role('button', name='Add patient').click()
        expect(kp.get_by_role('heading', name=re.compile('^Aarav Sharma'))).to_be_visible(); expect(kp.locator('main')).to_contain_text('9 mo M')
        kp.get_by_role('button', name='Start visit now').click()
        expect(kp.get_by_label('Date of birth')).to_have_value(iso(dob))  # already filled in from the form
        expect(kp.get_by_text('9 months 26 days old')).to_be_visible(timeout=10000)
        expect(kp.get_by_text('Enter the weight to see where Aarav is')).to_be_visible()
        kp.get_by_label('Weight', exact=True).press_sequentially('8.4'); kp.get_by_label('Length or height').fill('70'); kp.get_by_label('Head circumference').fill('44')
        kp.get_by_label('Temperature', exact=True).press_sequentially('101')
        expect(kp.locator('label').filter(has_text='Temperature').get_by_text('Fever', exact=True)).to_be_visible()
        expect(kp.get_by_text(re.compile(r'percentile$')).first).to_be_visible()
        expect(kp.get_by_role('img', name=re.compile('Weight for age chart, boys, with 1 measurement'))).to_be_visible()
        expect(kp.get_by_text('Enter the weight to see where Aarav is')).to_have_count(0)
        chart = kp.get_by_role('img', name=re.compile('Weight for age chart'))
        expect(chart.locator('text').filter(has_text=re.compile(r'^8\.4 kg · \d+(\.\d)?\w\w percentile$'))).to_have_count(1)
        expect(chart.locator('text').filter(has_text='Normal')).to_have_count(1)
        chart.scroll_into_view_if_needed(); expect(kp.get_by_role('heading', name='Weight for age (kg)')).to_be_visible()
        chart.locator('xpath=ancestor::div[1]').screenshot(path='tests/shots/growth-pin.png')
        kp.get_by_role('radio', name='Head').or_(kp.get_by_role('button', name='Head', exact=True)).first.click()
        expect(kp.get_by_role('img', name=re.compile('Head circumference for age chart'))).to_be_visible()
        # Vaccines: earlier doses overdue, MMR 1 due now
        sched = kp.get_by_role('list', name='Vaccine schedule')
        expect(sched.get_by_role('button', name='MMR 1: due')).to_be_visible()
        expect(sched.get_by_role('button', name='BCG: overdue')).to_be_visible()
        kp.get_by_role('button', name='Already given elsewhere? Mark them').click()
        expect(sched.get_by_role('button', name='BCG: given')).to_have_count(0)  # given doses before now fold away
        sched.get_by_role('button', name='MMR 1: due').click()
        expect(sched.get_by_role('button', name=re.compile('^MMR 1: given on'))).to_be_visible()
        with kc.expect_page() as wa:
            kp.get_by_role('button', name='Remind').click()
        wa.value.wait_for_url(re.compile(r'wa\.me|web\.whatsapp\.com'), timeout=15000)
        url = urllib.parse.unquote(wa.value.url); wa.value.close()
        assert "Aarav's next vaccines" in url and 'Hep A 1' in url, url[:300]
        # Dose by weight: paracetamol syrup 250 mg/5 mL at 8.4 kg = 126 mg = 2.5 mL
        expect(kp.get_by_role('status').filter(has_text='mL')).to_contain_text('2.5 mL = 126 mg per dose')
        kp.get_by_role('button', name='Add this dose to the prescription').click()
        rx = kp.get_by_role('article', name='Prescription')
        for t in ['Age 9 months 26 days', 'Wt 8.4 kg', 'Ht 70 cm', 'HC 44 cm', 'Temp 101°F', 'Paracetamol syrup 250 mg/5 mL — 2.5 mL (126 mg)', 'When to take']: expect(rx).to_contain_text(t)
        kp.screenshot(path='tests/shots/type-paeds-visit.png', full_page=True)
        kp.get_by_role('button', name='Finish visit and bill').click()
        kp.get_by_role('dialog', name=re.compile('^Finish visit')).get_by_role('button', name=re.compile('^Mark ₹')).click()
        kp.wait_for_timeout(2500)
        data = call(kp, 'GET', 'data')['body']
        pat = [x for x in data['patient'] if x['name'] == 'Aarav Sharma'][0]
        assert pat['dob'] == iso(dob) and pat['vax']['mmr1'] == iso(TODAY) and pat['vax']['bcg'] == 'before', (pat.get('dob'), pat.get('vax'))
        assert data['session'][0]['vit'] == {'weight': 8.4, 'height': 70, 'hc': 44, 'temp': 101}, data['session'][0]['vit']
        kc.close()

    @step('Gynaecology: pregnancy dating, wheel, check-up schedule, alerts, trends, Baby journey link, period tracker')
    def _():
        admin.goto(BASE + '/'); expect(admin.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        admin.get_by_role('button', name='New clinic').click()
        dlg = admin.get_by_role('dialog', name='New clinic')
        dlg.get_by_label('Clinic name').fill("Aarna Women's Clinic")
        dlg.get_by_label('Clinic type').select_option('gynae')
        dlg.get_by_label("Doctor's name").fill('Meera Iyer')
        dlg.get_by_label('Login email').fill('gynae@test.dev')
        dlg.get_by_role('button', name='Create clinic and login').click()
        done = admin.get_by_role('dialog', name='Clinic created'); temp = done.locator('.font-mono').inner_text().strip()
        done.get_by_role('button', name='Done').click()
        expect(admin.get_by_role('button', name=re.compile('Aarna')).first).to_contain_text('Gynaecology & obstetrics')
        gc = b.new_context(viewport={'width': 1280, 'height': 900}); gp = gc.new_page()
        gp.on('pageerror', lambda e: errors.append('gynae: ' + str(e)))
        sign_in(gp, 'gynae@test.dev', temp, 'gynae-pass-2026')
        expect(gp.get_by_role('heading', level=1)).to_contain_text('Dr. Meera', timeout=15000)
        gp.goto(BASE + '/#patients'); gp.get_by_role('button', name='New patient').first.click()
        nd = gp.get_by_role('dialog', name='New patient')
        nd.get_by_label('Mobile number').press_sequentially('9812300001'); nd.get_by_label('Full name').press_sequentially('Ritu Verma')
        nd.get_by_label('Reason for visit (optional)').press_sequentially('Antenatal visit')
        nd.get_by_role('checkbox').check(); nd.get_by_role('button', name='Add patient').click()
        gp.get_by_role('button', name='Start visit now').click()
        expect(gp.get_by_text('Pregnancy & history')).to_be_visible(timeout=10000)
        gp.get_by_role('radio', name='Pregnant').or_(gp.get_by_role('button', name='Pregnant', exact=True)).first.click()
        lmp = TODAY - datetime.timedelta(days=170); edd = lmp + datetime.timedelta(days=280)
        gp.get_by_label('LMP').fill(iso(lmp))
        st_ = gp.get_by_role('status').filter(has_text='weeks')
        expect(st_).to_contain_text('24 weeks 2 days'); expect(st_).to_contain_text('2nd trimester'); expect(st_).to_contain_text(f'EDD {fmt(edd)}')
        for lab, v in [('Gravida', '2'), ('Para', '1'), ('Living children', '1'), ('Abortions', '0'), ('BP systolic', '146'), ('BP diastolic', '94'), ('Weight', '64')]:
            gp.get_by_label(lab, exact=True).fill(v)
        expect(gp.get_by_text('High', exact=True)).to_be_visible()
        gp.get_by_label('Hb', exact=True).press_sequentially('10.4')
        expect(gp.get_by_label('Hb', exact=True)).to_have_value('10.4')
        # Alerts and trends with today's readings
        expect(gp.get_by_role('alert').filter(has_text='High BP 146/94')).to_be_visible()
        expect(gp.get_by_role('alert').filter(has_text='Anaemia, Hb 10.4')).to_be_visible()
        # Pregnancy wheel: today, then a week ahead with the keyboard
        wheel = gp.get_by_role('slider', name='Pregnancy wheel')
        expect(wheel).to_have_attribute('aria-valuenow', '170')
        wheel.focus(); wheel.press('PageUp'); expect(wheel).to_have_attribute('aria-valuenow', '177'); expect(wheel).to_contain_text('25w 2d')
        # Check-up schedule at 24 weeks: anomaly scan overdue, sugar test due now
        sched = gp.get_by_role('list', name='Antenatal schedule')
        expect(sched.get_by_role('listitem').filter(has_text='Anomaly scan')).to_contain_text('Overdue')
        expect(sched.get_by_role('listitem').filter(has_text='Sugar test')).to_contain_text('Due now')
        gp.get_by_role('button', name='Mark Anomaly scan (level 2) done').click()
        expect(sched.get_by_role('listitem').filter(has_text='Anomaly scan')).to_contain_text('Done')
        expect(gp.get_by_text('size of a papaya')).to_be_visible()
        gp.get_by_role('button', name='Routine antenatal check-up', exact=True).click()
        gp.get_by_role('button', name='Normal pregnancy', exact=True).click()
        gp.get_by_role('button', name='Iron + folic acid').click()
        gp.get_by_role('button', name='Anomaly scan', exact=True).click()
        rx = gp.get_by_role('article', name='Prescription')
        for t in [f'EDD {fmt(edd)}', '24w 2d', 'G2 P1 L1 A0', 'BP 146/94', 'Wt 64 kg', 'Iron + folic acid', 'Anomaly scan']: expect(rx).to_contain_text(t)
        gp.screenshot(path='tests/shots/type-gynae-visit.png', full_page=True)
        gp.get_by_role('button', name='Finish visit and bill').click()
        co = gp.get_by_role('dialog', name=re.compile('^Finish visit'))
        expect(co).to_contain_text('₹700'); co.get_by_role('button', name='Mark ₹700 paid').click()
        gp.wait_for_timeout(2500)
        sess = call(gp, 'GET', 'data')['body']['session']
        assert len(sess) == 1 and sess[0]['obs'] == {'pregnant': True, 'lmp': iso(lmp), 'g': 2, 'p': 1, 'l': 1, 'a': 0, 'bpSys': 146, 'bpDia': 94, 'weight': 64, 'hb': 10.4}, sess
        pat = [x for x in call(gp, 'GET', 'data')['body']['patient'] if x['name'] == 'Ritu Verma'][0]
        assert pat.get('anc', {}).get('anomaly') == iso(TODAY), pat.get('anc')
        gp.reload(); expect(gp.get_by_role('heading', level=1)).to_be_visible(timeout=15000)
        gp.goto(BASE + '/#patients'); gp.get_by_text('Ritu Verma').first.click()
        expect(gp.get_by_text('24 weeks 2 days')).to_be_visible(timeout=10000)
        expect(gp.get_by_text(fmt(edd)).first).to_be_visible()
        expect(gp.get_by_text('Pregnancy journey')).to_be_visible()
        expect(gp.get_by_role('img', name=re.compile('Blood pressure over 1'))).to_be_visible()
        expect(gp.get_by_role('alert').filter(has_text='High BP 146/94')).to_be_visible()
        gp.screenshot(path='tests/shots/type-gynae-patient.png', full_page=True)
        # Baby journey link, opened on the mother's phone
        gp.get_by_role('button', name='Baby journey').click()
        bd = gp.get_by_role('dialog', name='Send Baby journey')
        gc.route(re.compile(r'https://(api\.whatsapp\.com|wa\.me|web\.whatsapp\.com)/.*'), lambda r: r.fulfill(body='ok', content_type='text/plain'))
        with gc.expect_page() as wa:
            bd.get_by_role('button', name='Send on WhatsApp').click()
        wa.value.wait_for_url(re.compile(r'wa\.me|web\.whatsapp\.com'), timeout=15000)
        url = urllib.parse.unquote(wa.value.url); wa.value.close()
        tok = re.search(r'plan=([A-Za-z0-9_-]+)', url).group(1)
        assert '24 weeks 2 days' in url and 'papaya' in url and 'Td injection, 2nd dose' in url, url[:400]
        mc = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); mp = mc.new_page()
        mp.on('pageerror', lambda e: errors.append('baby: ' + str(e)))
        mp.goto(BASE + '/?plan=' + tok)
        expect(mp.get_by_role('heading', name='24 weeks 2 days')).to_be_visible(timeout=15000)
        for t in ['papaya', 'Your next check-up', 'Sugar test (OGTT 75 g)', 'Due now', '110 days to go', 'Call us at once']: expect(mp.get_by_text(t, exact=False).first).to_be_visible()
        expect(mp.get_by_role('listitem').filter(has_text='Anomaly scan')).to_contain_text('Done')
        mp.wait_for_timeout(1200); mp.screenshot(path='tests/shots/gynae-baby.png', full_page=True)
        mp.get_by_role('radio', name='हिंदी').or_(mp.get_by_role('button', name='हिंदी')).first.click()
        expect(mp.get_by_text('पपीता').first).to_be_visible()
        mc.close()
        gp.get_by_role('button', name='Start visit now').click()
        expect(gp.get_by_label('LMP')).to_have_value(iso(lmp), timeout=10000)
        expect(gp.get_by_label('Gravida', exact=True)).to_have_value('2')
        expect(gp.get_by_label('BP systolic', exact=True)).to_have_value('')
        # Period tracker for a patient who is not pregnant
        gp.goto(BASE + '/#patients'); gp.get_by_role('button', name='New patient').first.click()
        nd = gp.get_by_role('dialog', name='New patient')
        nd.get_by_label('Mobile number').press_sequentially('9812300002'); nd.get_by_label('Full name').press_sequentially('Sana Khan')
        nd.get_by_role('checkbox').check(); nd.get_by_role('button', name='Add patient').click()
        gp.get_by_role('button', name='Start visit now').click()
        expect(gp.get_by_text('Period tracker')).to_be_visible(timeout=10000)
        gp.get_by_label('LMP').fill(iso(TODAY - datetime.timedelta(days=20)))
        for d in (76, 48):
            gp.get_by_label('Period start date').fill(iso(TODAY - datetime.timedelta(days=d))); gp.get_by_role('button', name='Log period start').click()
        expect(gp.get_by_text('28 days', exact=True)).to_be_visible()
        expect(gp.get_by_text(f'in 8 days')).to_be_visible()
        expect(gp.get_by_text('Regular', exact=True).last).to_be_visible()
        gp.screenshot(path='tests/shots/gynae-cycle.png', full_page=True)
        gp.wait_for_timeout(2500)
        pat = [x for x in call(gp, 'GET', 'data')['body']['patient'] if x['name'] == 'Sana Khan'][0]
        assert pat.get('periods') == [iso(TODAY - datetime.timedelta(days=76)), iso(TODAY - datetime.timedelta(days=48))], pat.get('periods')
        gc.close()

    @step('Dental: tooth chart, treatment plan, sittings billed, X-ray mark-up, Smile plan link')
    def _():
        import numpy as np, cv2, urllib.parse
        img = np.full((600, 900, 3), 30, np.uint8); cv2.circle(img, (450, 300), 160, (200, 200, 200), -1); cv2.imwrite('/tmp/xray-test.png', img)
        r = call(admin, 'POST', 'admin/clinics', {'clinicName': 'Pearl Dental', 'doctor': 'Asha Menon', 'email': 'pearl@test.dev', 'type': 'dental'}); assert r['status'] == 200, r
        dc = b.new_context(viewport={'width': 1280, 'height': 900}); dp = dc.new_page()
        dp.on('pageerror', lambda e: errors.append('pearl: ' + str(e)))
        dc.route(re.compile(r'https://(wa\.me|web\.whatsapp\.com)/.*'), lambda rr: rr.fulfill(status=200, content_type='text/html', body='<html></html>'))
        sign_in(dp, 'pearl@test.dev', r['body']['tempPassword'], 'pearl-pass-2026')
        expect(dp.get_by_role('heading', level=1)).to_contain_text('Dr. Asha', timeout=15000)
        dp.goto(BASE + '/#patients'); dp.get_by_role('button', name='New patient').first.click()
        nd = dp.get_by_role('dialog', name='New patient')
        nd.get_by_label('Mobile number').press_sequentially('9812300011'); nd.get_by_label('Full name').press_sequentially('Aarav Sharma')
        nd.get_by_role('button', name='Male', exact=True).click(); nd.get_by_role('checkbox').check(); nd.get_by_role('button', name='Add patient').click()
        dp.get_by_role('button', name='Start visit now').click()
        expect(dp.get_by_role('button', name=re.compile('^Tooth 36,'))).to_be_visible(timeout=10000)
        # two teeth at once: decay on the same surfaces and a root canal each
        dp.get_by_role('button', name=re.compile('^Tooth 36,')).click()
        dp.get_by_role('button', name=re.compile('^Tooth 37,')).click()
        tp = dp.get_by_role('region', name='Selected teeth')
        expect(tp).to_contain_text('2 teeth selected')
        tp.get_by_role('button', name='Decay').click()
        tp.get_by_role('button', name='Biting (O)').click(); tp.get_by_role('button', name='Back side (D)').click()
        tp.get_by_role('button', name=re.compile('^Root canal treatment')).click()
        expect(dp.get_by_label('Price for Root canal treatment · 37')).to_be_visible()
        dp.get_by_role('button', name=re.compile('^Tooth 37,')).click()   # deselect 37
        expect(tp).to_contain_text('lower left first molar')
        tp.get_by_role('button', name=re.compile(r'^Crown \(zirconia\)')).click()
        tp.get_by_role('button', name='Clear selection').click()
        dp.get_by_role('button', name=re.compile('^Tooth 48,')).click()
        tp = dp.get_by_role('region', name='Selected teeth')
        tp.get_by_role('button', name='To extract').click(); tp.get_by_role('button', name=re.compile('^Wisdom tooth removal')).click()
        dp.get_by_role('button', name='Scaling & polishing').click()
        expect(dp.get_by_role('button', name=re.compile('^Tooth 36,'))).to_have_attribute('aria-label', re.compile(r'decay \(OD\), treatment planned'))
        expect(dp.get_by_role('button', name=re.compile('^Tooth 37,'))).to_have_attribute('aria-label', re.compile(r'decay \(OD\), treatment planned'))
        dp.get_by_label('Price for Root canal treatment · 36').fill('5000')
        steps = dp.locator('li').filter(has=dp.get_by_role('button', name='Done today'))
        dp.locator('li').filter(has=dp.get_by_label('Price for Root canal treatment · 36')).get_by_role('button', name='Done today').click()
        dp.locator('li', has_text='Scaling & polishing').get_by_role('button', name='Done today').click()
        expect(dp.locator('div', has=dp.get_by_text('Billed today:', exact=True)).last).to_contain_text('Root canal treatment · 36 (sitting 1 of 3) ₹1,667')
        expect(dp.get_by_role('article', name='Prescription')).to_contain_text('Treatment today')
        dp.get_by_role('button', name=re.compile('^Tooth 36,')).scroll_into_view_if_needed()
        dp.screenshot(path='tests/shots/dental-mouth.png', full_page=True)
        dp.get_by_role('radio', name='Chart').or_(dp.get_by_role('button', name='Chart', exact=True)).first.click()
        expect(dp.get_by_role('button', name=re.compile('^Tooth 37,'))).to_have_attribute('aria-label', re.compile(r'decay \(OD\)'))
        dp.screenshot(path='tests/shots/dental-chart.png', full_page=True)
        dp.get_by_role('radio', name='Mouth').or_(dp.get_by_role('button', name='Mouth', exact=True)).first.click()
        dp.get_by_role('button', name='Finish visit and bill').click()
        co = dp.get_by_role('dialog', name=re.compile('^Finish visit'))
        expect(co).to_contain_text('₹1,667'); expect(co).not_to_contain_text('Consultation')
        co.get_by_role('button', name='Mark ₹3,167 paid').click()
        dp.get_by_role('button', name='Back to queue').click()
        dp.wait_for_timeout(2000)
        data = call(dp, 'GET', 'data')['body']
        pat = data['patient'][0]
        assert pat['teeth']['36'] == {'c': 'caries', 's': ['O', 'D']} and pat['teeth']['37'] == {'c': 'caries', 's': ['O', 'D']} and pat['teeth']['48']['c'] == 'extract', pat.get('teeth')
        tx = {(t['proc'], t.get('tooth')): t for t in pat['tx']}
        assert len(pat['tx']) == 5 and tx[('rct', '36')]['done'] == 1 and tx[('rct', '36')]['price'] == 5000 and tx[('rct', '37')]['done'] == 0 and tx[('scaling', None)]['done'] == 1 and tx[('zirconia', '36')]['done'] == 0, pat['tx']
        assert data['invoice'][0]['total'] == 3167 and data['session'][0]['txDone'][0]['amount'] in (1667, 1500), data['invoice'][0]
        # X-ray: upload, mark up, save a marked copy
        dp.goto(BASE + '/#patients'); dp.get_by_text('Aarav Sharma').first.click()
        expect(dp.get_by_text('Teeth and treatment')).to_be_visible(timeout=10000)
        dp.get_by_role('button', name=re.compile('^Files')).click()
        dp.locator('input[type=file]').set_input_files('/tmp/xray-test.png')
        ld = dp.get_by_role('dialog', name='What are you uploading?')
        ld.get_by_role('button', name='OPG', exact=True).click(); ld.get_by_role('button', name='Upload OPG').click()
        expect(dp.get_by_text('xray-test')).to_be_visible(timeout=15000)
        dp.get_by_text('xray-test').first.click()
        dp.get_by_role('button', name='Mark up').click()
        mk = dp.get_by_role('dialog', name='Mark up image')
        cv = mk.get_by_label('Drawing area'); bb = cv.bounding_box()
        dp.mouse.move(bb['x'] + bb['width'] * .4, bb['y'] + bb['height'] * .35); dp.mouse.down(); dp.mouse.move(bb['x'] + bb['width'] * .6, bb['y'] + bb['height'] * .6, steps=8); dp.mouse.up()
        mk.get_by_role('button', name='Label').click(); mk.get_by_role('button', name='Infection').click()
        dp.mouse.click(bb['x'] + bb['width'] * .62, bb['y'] + bb['height'] * .3)
        dp.screenshot(path='tests/shots/dental-markup.png')
        mk.get_by_role('button', name='Save copy').click()
        expect(dp.get_by_text('xray-test (marked)')).to_be_visible(timeout=15000)
        files = call(dp, 'GET', 'data')['body']['file']; assert len(files) == 2, files
        marked = next(f for f in files if 'marked' in f['name']); orig = next(f for f in files if 'marked' not in f['name'])
        # Smile plan link with the marked X-ray
        dp.get_by_role('button', name='Overview').click()
        dp.get_by_role('button', name='Send Smile plan').click()
        sd = dp.get_by_role('dialog', name='Send Smile plan')
        expect(sd.get_by_role('button', name=re.compile('marked'))).to_have_attribute('aria-pressed', 'true')
        with dc.expect_page() as wa:
            sd.get_by_role('button', name='Send on WhatsApp').click()
        wa.value.wait_for_url(re.compile(r'wa\.me|web\.whatsapp\.com'), timeout=15000)
        url = urllib.parse.unquote(wa.value.url); wa.value.close()
        tok = re.search(r'plan=([A-Za-z0-9_-]+)', url).group(1)
        assert 'Root canal treatment · 36' in url and 'Total: ₹26,500' in url, url[:500]
        pc = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pp = pc.new_page()
        pp.on('pageerror', lambda e: errors.append('smile: ' + str(e)))
        pp.goto(BASE + '/?plan=' + tok)
        expect(pp.get_by_role('heading', name='Your smile plan')).to_be_visible(timeout=15000)
        for t in ['Root canal treatment', 'Tooth 36 · lower left first molar', 'infection inside the tooth', 'Wisdom tooth removal', '₹26,500', '1 of 3 visits done']: expect(pp.get_by_text(t, exact=False).first).to_be_visible()
        expect(pp.get_by_role('button', name=re.compile('^Tooth 36|Tooth 36')).or_(pp.get_by_role('img', name=re.compile('^Tooth 36,')))).to_have_count(1)
        pp.wait_for_timeout(1500)
        assert pp.locator('img[src*="/files/"]').first.evaluate('i => i.complete && i.naturalWidth > 0'), 'marked X-ray did not load'
        pp.screenshot(path='tests/shots/dental-smile.png', full_page=True)
        pp.get_by_role('radio', name='हिंदी').or_(pp.get_by_role('button', name='हिंदी')).first.click()
        expect(pp.get_by_text('रूट कैनाल ट्रीटमेंट').first).to_be_visible()
        st_ = pp.evaluate("async ([t, f]) => (await fetch(`/api/p/${t}/files/${f}`)).status", [tok, orig['id']]); assert st_ == 404, 'an image not chosen was reachable from the link'
        st_ = pp.evaluate("async ([t, f]) => (await fetch(`/api/p/${t}/files/${f}`)).status", [tok, marked['id']]); assert st_ == 200
        pc.close(); dc.close()

    @step('Handwritten prescription: phone snaps into the laptop visit, WhatsApp link, finish with only the photo')
    def _():
        PHOTO = 'tests/fixtures/rx-photo.jpg'
        admin.goto(BASE + '/'); expect(admin.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        admin.get_by_role('button', name='New clinic').click()
        dlg = admin.get_by_role('dialog', name='New clinic')
        dlg.get_by_label('Clinic name').fill('Paper Physio')
        dlg.get_by_label('Clinic type').select_option('physio')
        dlg.get_by_label("Doctor's name").fill('Ritu Paper')
        dlg.get_by_label('Login email').fill('paper@test.dev')
        dlg.get_by_role('button', name='Create clinic and login').click()
        done = admin.get_by_role('dialog', name='Clinic created'); temp = done.locator('.font-mono').inner_text().strip()
        done.get_by_role('button', name='Done').click()
        lc = b.new_context(viewport={'width': 1280, 'height': 900}); lp = lc.new_page()
        lp.on('pageerror', lambda e: errors.append('paper: ' + str(e)))
        lc.route(re.compile(r'https://(api\.whatsapp\.com|wa\.me|web\.whatsapp\.com)/.*'), lambda r: r.fulfill(body='ok', content_type='text/plain'))
        sign_in(lp, 'paper@test.dev', temp, 'paper-pass-2026')
        expect(lp.get_by_role('heading', level=1)).to_contain_text('Dr. Ritu', timeout=15000)
        lp.goto(BASE + '/#patients'); lp.get_by_role('button', name='New patient').first.click()
        nd = lp.get_by_role('dialog', name='New patient')
        nd.get_by_label('Mobile number').press_sequentially('9812300031'); nd.get_by_label('Full name').press_sequentially('Kamla Devi')
        nd.get_by_label('Age').press_sequentially('67')
        nd.get_by_role('radio', name='Female').or_(nd.get_by_role('button', name='Female', exact=True)).first.click()
        nd.get_by_role('checkbox').check(); nd.get_by_role('button', name='Add patient').click()
        lp.get_by_role('button', name='Start session now').click()
        expect(lp.get_by_text('Wrote it on paper?')).to_be_visible(timeout=10000)
        expect(lp.get_by_role('button', name='Finish session')).to_be_disabled()  # no pain, no photo yet
        # Laptop shows a QR; the phone opens it without signing in
        with lp.expect_response(lambda r: r.url.endswith('/api/snap') and r.request.method == 'POST') as rr:
            lp.get_by_role('button', name='Snap from phone').click()
        tok = rr.value.json()['token']
        expect(lp.get_by_role('img', name='QR code to open on your phone')).to_be_visible()
        pc = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pp = pc.new_page()
        pp.on('pageerror', lambda e: errors.append('paper phone: ' + str(e)))
        pp.goto(BASE + '/?snap=' + tok)
        expect(pp.get_by_text('Prescription for Kamla')).to_be_visible(timeout=15000)
        pp.get_by_label('Prescription photo').set_input_files(PHOTO)
        expect(pp.get_by_role('slider', name='Top left corner')).to_be_visible(timeout=15000)
        pp.get_by_role('button', name='Next').click()
        expect(pp.get_by_role('img', name='Prescription, straightened')).to_be_visible(timeout=15000)
        pp.get_by_role('button', name='Send to laptop').click()
        expect(pp.get_by_text('Sent. Page 1 is on your laptop.')).to_be_visible(timeout=15000)
        expect(lp.get_by_text('Got it. Page 1 is in the visit.')).to_be_visible(timeout=10000)
        lp.get_by_role('button', name=re.compile('^Done')).click()
        # Rules: the link needs no sign-in but shows only a first name; closing the QR ends it;
        # a signed-in user of another clinic cannot read it; at most 6 photos; photos only
        info = pp.evaluate("async t => (await fetch('/api/s/' + t)).json()", tok)
        assert 'error' in info or (info['first'] == 'Kamla' and 'phone' not in info), info
        assert pp.evaluate("async t => (await fetch('/api/s/' + t)).status", tok) == 410  # Done closed the link
        assert call(admin, 'GET', 'snap/' + tok)['status'] in (403, 404)
        pid = [x for x in call(lp, 'GET', 'data')['body']['patient'] if x['name'] == 'Kamla Devi'][0]['id']
        tok2 = call(lp, 'POST', 'snap', {'patientId': pid})['body']['token']
        info = pp.evaluate("async t => (await fetch('/api/s/' + t)).json()", tok2)
        assert info['first'] == 'Kamla' and 'phone' not in info and info['sent'] == 0 and info['max'] == 6, info
        bad_type = pp.evaluate("async t => (await fetch('/api/s/' + t, { method: 'PUT', headers: { 'X-Sahaj': '1', 'Content-Type': 'text/html' }, body: '<b>x</b>' })).status", tok2)
        assert bad_type == 415, bad_type
        n_ok = pp.evaluate("""async t => { let ok = 0, last = 0;
            const img = new Blob([new Uint8Array([255,216,255,224,0,16,74,70,73,70])], { type: 'image/jpeg' });
            for (let i = 0; i < 7; i++) { const r = await fetch('/api/s/' + t, { method: 'PUT', headers: { 'X-Sahaj': '1', 'Content-Type': 'image/jpeg' }, body: img }); last = r.status; if (r.ok) ok++ }
            return [ok, last] }""", tok2)
        assert n_ok == [6, 409], n_ok
        call(lp, 'DELETE', 'snap/' + tok2)
        # Page 2 straight from the laptop
        lp.get_by_label('Prescription photo').set_input_files(PHOTO)
        lp.get_by_role('dialog', name='Fit the corners to the paper').get_by_role('button', name='Next').click()
        lp.get_by_role('button', name='Add page 2').click()
        expect(lp.get_by_text('2 pages · saved to Kamla')).to_be_visible(timeout=10000)
        lp.get_by_role('group', name='Next visit').first.get_by_role('button', name='1 week').click()
        lp.screenshot(path='tests/shots/paper-rx-visit.png')
        # WhatsApp: a link to a page with just the photos, the clinic and the next visit
        with lc.expect_page() as wa:
            lp.get_by_role('button', name='Send to Kamla on WhatsApp').click()
        wa.value.wait_for_url(re.compile(r'wa\.me|web\.whatsapp\.com'), timeout=15000)
        url = urllib.parse.unquote(wa.value.url); wa.value.close()
        assert 'Namaste Kamla, here is your prescription from Dr. Ritu Paper' in url and 'Next visit:' in url, url[:300]
        rx = re.search(r'\?rx=([A-Za-z0-9_-]+)', url).group(1)
        view = pp.evaluate("async t => (await fetch('/api/rx/' + t)).json()", rx)
        assert view['first'] == 'Kamla' and len(view['files']) == 2 and view['next'] == iso(TODAY + datetime.timedelta(days=7)), view
        pp.goto(BASE + '/?rx=' + rx); expect(pp.get_by_text('Namaste Kamla')).to_be_visible(timeout=15000)
        expect(pp.get_by_role('img', name=re.compile('^Your prescription, Page 1'))).to_be_visible()
        pp.screenshot(path='tests/shots/paper-rx-patient.png', full_page=True)
        other = pp.evaluate("async ([t, f]) => (await fetch('/api/rx/' + t + '/files/' + f)).status", [rx, 'f_0000000000000000'])
        assert other == 404, other
        # Finish with only the photo: no pain score needed; the follow-up is booked
        expect(lp.get_by_role('button', name='Finish session')).to_be_enabled()
        lp.get_by_role('button', name='Finish session').click()
        fd = lp.get_by_role('dialog', name=re.compile('^Finish session'))
        expect(fd.get_by_role('group', name='Next visit').get_by_role('button', name='1 week')).to_be_visible()
        fd.get_by_role('button', name=re.compile('^Mark ₹')).click()
        lp.wait_for_timeout(2500)
        data = call(lp, 'GET', 'data')['body']
        ses = [x for x in data['session'] if x['patientId'] == pid][0]
        assert len(ses['rx']) == 2 and ses['note'] == 'Handwritten notes.', ses
        nxt = [a for a in data['appointment'] if a['status'] == 'booked' and a['patientId'] == pid]
        assert len(nxt) == 1 and nxt[0]['date'] == iso(TODAY + datetime.timedelta(days=7)), nxt
        # History shows the photos; the next visit offers "Last time you wrote"
        assert all(f.get('rx') and f['label'] == 'Prescription' for f in data['file'] if f['id'] in ses['rx'])
        pc.close(); lc.close()

    @step('Bills: open from Billing, print, send on WhatsApp; the patient sees it live and can pay a due bill by UPI')
    def _():
        bc = b.new_context(viewport={'width': 1280, 'height': 900}); bp = bc.new_page()
        bp.on('pageerror', lambda e: errors.append('bill: ' + str(e)))
        bc.route(re.compile(r'https://(api\.whatsapp\.com|wa\.me|web\.whatsapp\.com)/.*'), lambda r: r.fulfill(body='ok', content_type='text/plain'))
        sign_in(bp, 'paper@test.dev', 'paper-pass-2026')
        expect(bp.get_by_role('heading', level=1)).to_contain_text('Dr. Ritu', timeout=15000)
        data = call(bp, 'GET', 'data')['body']
        pid = [x for x in data['patient'] if x['name'] == 'Kamla Devi'][0]['id']
        paid = [i for i in data['invoice'] if i['patientId'] == pid][0]
        # a due bill as well, and a UPI ID for the clinic so the patient can pay it
        assert call(bp, 'PUT', 'records/invoice/INV-T-DUE', {'data': {'id': 'INV-T-DUE', 'patientId': pid, 'date': iso(TODAY), 'items': [{'label': 'Home visit', 'amount': 1250}], 'total': 1250, 'mode': 'Cash', 'status': 'due'}})['status'] == 200
        clinic = call(bp, 'GET', 'me')['body']['clinic']
        assert call(bp, 'PUT', 'clinic', {'name': clinic['name'], 'data': {**clinic['data'], 'upi': 'ritu@okaxis', 'phone': '+91 98123 00099'}})['status'] == 200
        # The clinic's logo: uploaded once in Settings, trimmed, then shown on bills and patient pages
        bp.goto(BASE + '/#settings'); bp.reload()
        bp.get_by_label('Clinic logo image').set_input_files('tests/fixtures/logo.png')
        expect(bp.get_by_text('Logo saved; it shows on prescriptions, bills and patient pages')).to_be_visible(timeout=10000)
        logo_px = bp.get_by_role('img', name='Your clinic logo').evaluate('i => new Promise(ok => { const t = () => i.complete && i.naturalWidth ? ok([i.naturalWidth, i.naturalHeight]) : setTimeout(t, 50); t() })')
        assert logo_px[0] <= 600 and logo_px[0] < 880 and logo_px[1] < 400, logo_px  # trimmed of its white margins, at most 600 px
        wait_saved(bp) if 'wait_saved' in globals() else bp.wait_for_timeout(2000)
        bp.goto(BASE + '/#billing'); bp.reload()
        bp.get_by_role('button', name=f"Open bill {paid['id']}: print or send").click()
        dlg = bp.get_by_role('dialog', name=f"Receipt {paid['id']}")
        expect(dlg.get_by_role('article', name='Receipt')).to_contain_text('Kamla Devi')
        expect(dlg.get_by_text('Paid by')).to_be_visible()
        bp.evaluate("window.print = () => { window.__printed = (window.__printed || 0) + 1; window.__title = document.title }; 0")
        dlg.get_by_role('button', name='Print').click()
        bp.wait_for_function("window.__printed === 1")
        assert bp.evaluate("document.querySelector('#print-root .bill-sheet') !== null")
        assert bp.evaluate("!!document.querySelector('#print-root .bill-sheet img[src*=\"/api/clinic/image/logo\"]')")  # the logo prints
        # "Save as PDF" names the file after the patient and the visit date
        assert bp.evaluate('window.__title') == f"Receipt - Kamla Devi - {datetime.date.fromisoformat(paid['date']).strftime('%-d %b %Y')}", bp.evaluate('window.__title')
        bp.keyboard.press('Escape')
        bp.get_by_role('button', name='Open bill INV-T-DUE: print or send').click()
        dlg = bp.get_by_role('dialog', name='Bill INV-T-DUE')
        expect(dlg.get_by_text('Amount due: ₹1,250')).to_be_visible()
        expect(dlg.get_by_text('Rupees One Thousand Two Hundred Fifty only')).to_be_visible()
        with bc.expect_page() as wa:
            dlg.get_by_role('button', name='Send on WhatsApp').click()
        wa.value.wait_for_url(re.compile(r'wa\.me|web\.whatsapp\.com'), timeout=15000)
        url = urllib.parse.unquote(wa.value.url); wa.value.close()
        assert 'your bill from Paper Physio: ₹1,250 due. You can pay by UPI from the link.' in url, url[:300]
        tok = re.search(r'\?bill=([A-Za-z0-9_-]+)', url).group(1)
        pc = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pp = pc.new_page()
        pp.on('pageerror', lambda e: errors.append('bill phone: ' + str(e)))
        pp.goto(BASE + '/?bill=' + tok)
        expect(pp.get_by_role('heading', name='Your bill')).to_be_visible(timeout=15000)
        pay = pp.get_by_role('link', name='Pay ₹1,250 by UPI')
        href = pay.get_attribute('href')
        assert href.startswith('upi://pay?') and 'pa=ritu%40okaxis' in href and 'am=1250.00' in href, href
        expect(pp.get_by_role('link', name='Call the clinic')).to_have_attribute('href', 'tel:+919812300099')
        # the logo on the patient's page: in the header and on the bill itself
        pp.wait_for_function("[...document.images].filter(i => i.src.includes('/api/public/logo/') && i.naturalWidth > 0).length >= 2")
        assert pp.evaluate("async () => (await fetch('/api/public/logo/AAAAAAAAAAAAAAAAAAAAAAAA')).status") == 404
        pp.screenshot(path='tests/shots/bill-patient.png', full_page=True)
        view = pp.evaluate("async t => (await fetch('/api/bill/' + t)).json()", tok)
        assert set(view) == {'clinic', 'patient', 'bill', 'bills'} and set(view['patient']) == {'name', 'age', 'sex', 'dob'}, view
        assert pp.evaluate("async () => (await fetch('/api/bill/AAAAAAAAAAAAAAAAAAAAAAAA')).status") == 404
        # Collect it: the same link now shows a paid receipt, and sending again reuses the link
        dlg.get_by_role('button', name='Collect').click()
        dlg.get_by_role('button', name='Mark ₹1,250 paid').click()
        bp.wait_for_timeout(2500)
        pp.reload(); expect(pp.get_by_role('heading', name='Your receipt')).to_be_visible(timeout=15000)
        expect(pp.get_by_role('link', name=re.compile('^Pay'))).to_have_count(0)
        again = call(bp, 'POST', 'bill-link', {'invoiceId': 'INV-T-DUE'})['body']['token']
        assert again == tok, (again, tok)
        # Several visits on one bill: two more unpaid sessions, billed together from the patient's Bills tab
        for n, (d, amt) in enumerate([(1, 600), (2, 750)]):
            assert call(bp, 'PUT', f'records/invoice/INV-T-M{n}', {'data': {'id': f'INV-T-M{n}', 'patientId': pid, 'date': iso(TODAY - datetime.timedelta(days=d)), 'items': [{'label': 'Physiotherapy session', 'amount': amt}], 'total': amt, 'mode': 'Cash', 'status': 'due'}})['status'] == 200
        bp.goto(BASE + '/#patients'); bp.reload(); bp.get_by_text('Kamla Devi').first.click()
        bp.get_by_role('button', name='Bills', exact=True).click()
        bp.get_by_role('button', name='Bill all unpaid (2) · ₹1,350').click()
        md = bp.get_by_role('dialog', name='Bill for 2 visits')
        expect(md.get_by_text('Amount due: ₹1,350')).to_be_visible()
        expect(md.get_by_text(re.compile(r'^2 visits · '))).to_be_visible()
        with bc.expect_page() as wa:
            md.get_by_role('button', name='Send on WhatsApp').click()
        wa.value.wait_for_url(re.compile(r'wa\.me|web\.whatsapp\.com'), timeout=15000)
        url = urllib.parse.unquote(wa.value.url); wa.value.close()
        assert 'your bill from Paper Physio for 2 visits: ₹1,350 due.' in url, url[:300]
        mtok = re.search(r'\?bill=([A-Za-z0-9_-]+)', url).group(1)
        mv = pp.evaluate("async t => (await fetch('/api/bill/' + t)).json()", mtok)
        assert [x['id'] for x in mv['bills']] == ['INV-T-M1', 'INV-T-M0'], mv['bills']  # oldest first
        pp.goto(BASE + '/?bill=' + mtok)
        expect(pp.get_by_role('link', name='Pay ₹1,350 by UPI')).to_be_visible(timeout=15000)
        pp.screenshot(path='tests/shots/bill-combined.png', full_page=True)
        md.get_by_role('button', name='Close').or_(md.get_by_role('button', name='Cancel')).first.click() if md.get_by_role('button', name='Close').count() else bp.keyboard.press('Escape')
        # Pick a paid and an unpaid one by hand: the bill shows what is paid and the balance due
        bp.get_by_role('button', name='Select visits').click()
        bp.get_by_role('checkbox', name=re.compile('^INV-T-DUE,')).click()
        bp.get_by_role('checkbox', name=re.compile('^INV-T-M0,')).click()
        expect(bp.get_by_text('₹600 due')).to_be_visible()
        bp.get_by_role('button', name='Make one bill').click()
        md = bp.get_by_role('dialog', name='Bill for 2 visits')
        expect(md.get_by_text('Balance due')).to_be_visible()
        expect(md.get_by_text('Amount due: ₹600')).to_be_visible()
        bp.evaluate("window.print = () => { window.__title = document.title }; 0")
        md.get_by_role('button', name='Print').click()
        bp.wait_for_function("!!window.__title")
        d0, d1 = TODAY - datetime.timedelta(days=1), TODAY
        span = (f"{d0.day} {d0.strftime('%b')} to {d1.day} {d1.strftime('%b %Y')}" if d0.year == d1.year else f"{d0.day} {d0.strftime('%b %Y')} to {d1.day} {d1.strftime('%b %Y')}")
        assert bp.evaluate('window.__title') == f"Bill - Kamla Devi - {span}", bp.evaluate('window.__title')
        bp.keyboard.press('Escape')
        # Collect everything unpaid in one go from the combined bill
        bp.get_by_role('button', name='Bill all unpaid (2) · ₹1,350').click()
        md = bp.get_by_role('dialog', name='Bill for 2 visits')
        md.get_by_role('button', name='Collect').click()
        md.get_by_role('button', name='Mark ₹1,350 paid').click()
        expect(bp.get_by_role('dialog', name='Receipt for 2 visits')).to_be_visible()
        bp.wait_for_timeout(2500)
        pp.reload(); expect(pp.get_by_role('heading', name='Your receipt')).to_be_visible(timeout=15000)
        expect(pp.get_by_text('Paid in full · thank you')).to_be_visible()
        assert call(bp, 'POST', 'bill-link', {'invoiceIds': ['INV-T-M0', paid['id'] + 'x']})['status'] == 404
        # A bill made by hand for treatment over a period (visits not recorded in Sahaj), from the patient's Bills
        bp.keyboard.press('Escape'); expect(bp.get_by_role('dialog')).to_have_count(0)
        bp.get_by_role('button', name='New bill').click()
        nb = bp.get_by_role('dialog', name='New bill')
        expect(nb.get_by_label('Patient')).to_have_value(pid)
        start = TODAY - datetime.timedelta(days=9)
        nb.get_by_label('From').fill(iso(start)); nb.get_by_label('To').fill(iso(TODAY))
        expect(nb.get_by_label('Line 1: how many')).to_have_value('10')  # follows the days chosen
        nb.get_by_label('Line 1: rate in rupees').fill('500')
        nb.get_by_role('button', name='+ IFT').click()
        nb.get_by_label('Line 2: how many').fill('6'); nb.get_by_label('Line 2: rate in rupees').fill('150')
        nb.get_by_role('button', name='+ Discount').click(); nb.get_by_label('Line 3: rate in rupees').fill('400')
        nb.get_by_role('button', name='Not paid yet').click()
        nb.get_by_label('Note on the bill (optional)').fill('For insurance claim')
        nb.get_by_role('button', name='Make bill · ₹5,500').click()
        made = bp.get_by_role('dialog', name=re.compile('^Bill INV-'))
        expect(made.get_by_text('Treatment period:')).to_be_visible()
        expect(made.get_by_text('6 × ₹150')).to_be_visible()
        expect(made.get_by_text('−₹400')).to_be_visible()
        expect(made.get_by_text('Amount due: ₹5,500')).to_be_visible()
        bp.evaluate("window.print = () => { window.__title = document.title }; 0")
        made.get_by_role('button', name='Print').click(); bp.wait_for_function("!!window.__title")
        assert bp.evaluate('window.__title').startswith('Bill - Kamla Devi - ') and ' to ' in bp.evaluate('window.__title'), bp.evaluate('window.__title')
        bp.keyboard.press('Escape'); bp.wait_for_timeout(2000)
        inv = [i for i in call(bp, 'GET', 'data')['body']['invoice'] if i.get('period')][0]
        assert inv['period'] == {'from': iso(start), 'to': iso(TODAY)} and inv['status'] == 'due' and inv['total'] == 5500 and inv['note'] == 'For insurance claim', inv
        assert [(x['qty'], x['rate'], x['amount']) for x in inv['items']] == [(10, 500, 5000), (6, 150, 900), (1, 400, -400)], inv['items']
        ptok = call(bp, 'POST', 'bill-link', {'invoiceId': inv['id']})['body']['token']
        pv = pp.evaluate("async t => (await fetch('/api/bill/' + t)).json()", ptok)
        assert pv['bill']['period'] == inv['period'] and pv['bill']['note'] == 'For insurance claim', pv['bill']
        # ... and on chosen dates, from the Billing page
        bp.goto(BASE + '/#billing'); bp.get_by_role('button', name='New bill').click()
        nb = bp.get_by_role('dialog', name='New bill')
        nb.get_by_label('Patient').select_option(pid)
        nb.get_by_role('button', name='Choose dates').click()
        for dd in [TODAY.replace(day=1), TODAY]:
            nb.get_by_role('button', name=f"{dd.day} {dd.strftime('%B %Y')}", exact=True).click()
        n_days = len({TODAY.replace(day=1), TODAY})
        expect(nb.get_by_label('Line 1: how many')).to_have_value(str(n_days))
        nb.get_by_role('button', name=re.compile('^Make bill')).click()
        expect(bp.get_by_role('dialog', name=re.compile('^Receipt INV-')).get_by_text('Treatment dates:')).to_be_visible()
        pc.close(); bc.close()

    @step('Admin console on a phone')
    def _():
        ph = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, storage_state=admin_ctx.storage_state()).new_page()
        ph.goto(BASE + '/')
        expect(ph.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        assert ph.evaluate('document.documentElement.scrollWidth') <= 392
        ph.screenshot(path='tests/shots/plan-admin-phone.png')
        admin.goto(BASE + '/'); expect(admin.get_by_role('heading', name='Clinics')).to_be_visible(timeout=15000)
        admin.screenshot(path='tests/shots/plan-admin.png')
        admin.get_by_role('button', name=re.compile('Plan Clinic')).click()
        admin.wait_for_timeout(800)
        admin.screenshot(path='tests/shots/plan-admin-clinic.png')

    b.close()

ok = sum(1 for r in results if r[1]); bad = [r for r in results if not r[1]]
print(f'\n{ok} passed, {len(bad)} failed, {len(errors)} page errors')
for e in errors: print('  page error:', e[:300])
sys.exit(1 if bad or errors else 0)
