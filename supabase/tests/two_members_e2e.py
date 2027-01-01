from playwright.sync_api import sync_playwright
import subprocess,sys
def sql(q): return subprocess.run(['psql','-h','/tmp/pg','-p','5544','-U','postgres','-d','e2e','-Atc',q],capture_output=True,text=True).stdout.strip()
U='http://localhost:8000/'
def step(s): print('OK ',s,flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    def person(name,email,gender,look,zipc):
        c=b.new_context(viewport={'width':390,'height':844}); c.route('**/fonts.g*/**',lambda r:r.abort()); c.route('**/geolocate**',lambda r:r.abort())
        p=c.new_page(); p.set_default_timeout(8000); p.on('pageerror',lambda e:print('PAGEERR',name,e))
        p.goto(U); p.get_by_role('button',name='Join').first.click()
        p.get_by_text('ready to meet someone').click(); p.get_by_text('Open to dating',exact=True).click()
        p.get_by_role('button',name=gender,exact=True).click(); p.get_by_role('button',name=look,exact=True).click()
        p.get_by_placeholder('e.g., 98101').fill(zipc)
        p.get_by_text('21',exact=False).last.scroll_into_view_if_needed()
        p.locator('button',has_text='confirm').or_(p.locator('button',has_text="I'm 21")).first.click()
        p.get_by_role('button',name='Continue').last.click()
        p.get_by_placeholder('Your name').fill(name); p.get_by_placeholder('you@example.com').fill(email); p.get_by_placeholder('••••••••').fill('Passw0rd!x')
        p.get_by_text('I agree to the').click(); p.get_by_role('button',name='Create account').click()
        p.get_by_text('check your email').wait_for()
        # confirmation link opened fresh, on a clean device
        c.clear_cookies(); p.evaluate('localStorage.clear()'); p.goto(U)
        return c,p
    def login(p,email):
        p.get_by_role('button',name='Log in').first.click(); p.get_by_placeholder('you@example.com').fill(email); p.get_by_placeholder('••••••••').fill('Passw0rd!x')
        assert p.get_by_text('Continue with Facebook').count()==0
        p.get_by_role('button',name='Log in').last.click(); p.get_by_role('tab').first.wait_for()
    ca,a=person('Ann Smith','ann@x.test','Woman','Men','60601'); login(a,'ann@x.test')
    cb,m=person('Bob Jones','bob@x.test','Man','Women','60601'); login(m,'bob@x.test')
    a.wait_for_timeout(800)
    got=sql("select string_agg(concat_ws('/',name,gender,seeking,metro,divorce_stage,terms_accepted_at is not null),' ; ' order by name) from profiles"); print('   ',got)
    assert got=='Ann Smith/woman/men/chicago/ready/t ; Bob Jones/man/women/chicago/ready/t'; step('signup answers and terms survive email confirmation')
    for p,age in((a,'44'),(m,'46')):
        p.get_by_role('button',name='Profile',exact=True).click(); p.get_by_role('button',name='Edit profile').click()
        p.get_by_label('Age').fill(age); p.get_by_label('City').fill('Chicago, IL'); p.get_by_label('About you').fill('Hello there')
        p.get_by_label('Choose a profile photo').set_input_files('/home/claude/haply4/public/images/hero-1.jpg'); p.get_by_text('Waiting for review').wait_for()
        if p is a: p.screenshot(path='/tmp/t/edit.png')
        p.get_by_role('button',name='Save profile').click(); p.get_by_text('Profile saved').wait_for()
    step('edit profile and photo upload'); 
    a.get_by_role('tab',name='Discover').click(); a.get_by_text("can't see you yet").wait_for(); a.screenshot(path='/tmp/t/disc0.png'); step('told what is missing')
    sql("select set_config('request.jwt.claims','{\"role\":\"service_role\"}',false); update profiles set divorce_verified=true; update photos set moderation='approved'")
    print('   verified',sql("select count(*) from profiles where divorce_verified"), sql("select string_agg(moderation,',') from photos"))
    for p in(a,m): p.reload(); p.get_by_role('tab',name='Discover').click()
    a.get_by_text('Bob, 46').wait_for(); m.get_by_text('Ann, 44').wait_for(); a.wait_for_timeout(500); a.screenshot(path='/tmp/t/disc1.png'); step('both see each other, first names only')
    a.get_by_role('button',name='search Search',exact=True).or_(a.get_by_role('button',name='Search',exact=True)).first.click(); a.wait_for_timeout(300); assert a.get_by_text('Bob, 46').count(); step('still there after pressing Search')
    a.get_by_label('Like Bob',exact=True).click(); a.wait_for_timeout(600); m.get_by_label('Like Ann',exact=True).click()
    m.get_by_text("It's a match!").wait_for(); m.screenshot(path='/tmp/t/match.png'); step('match pops for second person')
    a.get_by_text("It's a match!").wait_for(timeout=25000); step('match pops for first person without reload')
    m.get_by_role('button',name='Send a message').click(); m.get_by_placeholder('Type a message').fill('Hi Ann!'); m.keyboard.press('Enter')
    a.get_by_role('button',name='Send a message').click(); a.get_by_text('Hi Ann!').wait_for(); 
    a.get_by_placeholder('Type a message').fill('Hello Bob'); a.keyboard.press('Enter'); m.get_by_text('Hello Bob').wait_for(timeout=9000); m.screenshot(path='/tmp/t/chat.png'); step('live chat both ways')
    m.get_by_label('Close chat').click(); a.get_by_placeholder('Type a message').fill('Coffee?'); a.keyboard.press('Enter')
    m.get_by_role('tab',name='Messages (1)').wait_for(timeout=25000); m.get_by_role('tab',name='Messages').click(); m.get_by_text('Coffee?').wait_for(); step('unread badge and preview')
    m.get_by_role('tab',name='Community').click(); m.locator('input,textarea').first.wait_for(); 
    a.get_by_label('Safety options for Bob').click(); a.get_by_role('button',name='Report').click(); a.get_by_label('What happened?').select_option('scam'); a.screenshot(path='/tmp/t/report.png'); a.get_by_role('button',name='Send report').click(); a.get_by_text('Report sent').wait_for()
    assert sql("select count(*) from reports")=='1' and sql("select count(*) from blocks")=='1' and sql("select count(*) from matches where ended_at is null")=='0'; step('report + block ends match')
    m.reload(); m.get_by_role('tab',name='Matches').click(); m.get_by_text('No matches yet').wait_for(); step('gone on the other side')
    sql("insert into admins select id from profiles where name like 'Ann%'"); a.reload(); a.get_by_role('tab',name='Review').click(); a.get_by_text('Asking for money').wait_for(); a.screenshot(path='/tmp/t/review.png'); a.on('dialog',lambda d:d.accept()); a.get_by_role('button',name='Ban member').click(); a.get_by_text('Banned.').wait_for(); assert sql("select is_banned from profiles where name like 'Bob%'")=='t'; step('admin sees conversation and bans')
    m.get_by_role('button',name='Profile',exact=True).click(); m.get_by_text('Delete my account').click(); m.get_by_label('Type DELETE').fill('DELETE'); m.get_by_role('button',name='Delete permanently').click(); m.get_by_text('has been deleted').wait_for(); assert sql("select count(*) from profiles")=='1'; step('delete account')
    a.get_by_role('button',name='Log out').click(); a.get_by_role('button',name='Log in').first.click(); a.get_by_placeholder('you@example.com').fill('ann@x.test'); a.get_by_role('button',name='Forgot password?').click(); a.get_by_text('reset link').wait_for(); step('forgot password')
    b.close()
