"""Kaçırılan günlük yedeğin telafisini ve klasör kolunun kalıcılığını doğrular."""
import datetime,os,shutil
from playwright.sync_api import sync_playwright

BASE=os.environ.get('SEYIR_TEST_URL','http://127.0.0.1:18765')
PASSWORD='Synthetic-Backup-123!'

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=shutil.which('google-chrome') or shutil.which('chromium'),args=['--no-sandbox'])
 context=browser.new_context(accept_downloads=True)
 page=context.new_page();errors=[];bad_responses=[];favicon_requests=[]
 page.clock.install()
 page.on('pageerror',lambda error:errors.append(str(error)))
 page.on('response',lambda response:bad_responses.append((response.status,response.url)) if response.status>=400 else None)
 page.on('request',lambda request:favicon_requests.append(request.url) if request.url.endswith('/favicon.ico') else None)
 page.goto(BASE+'/admin.html')
 page.locator('#local-auth-password').fill(PASSWORD)
 page.locator('#local-auth-password-repeat').fill(PASSWORD)
 page.locator('#local-auth-submit').click()
 page.wait_for_function('() => window.dataReady && !!window.editorRelease')

 # Gelecekteki saat seçildiğinde en son planlı çalışma dündür; yeniden açılış bunu telafi etmelidir.
 future=(datetime.datetime.now()+datetime.timedelta(hours=1)).strftime('%H:%M')
 page.evaluate("""future=>{
  appData.otomatikYedek={aktif:true,saat:future,hedefTur:'dahili',klasorAdi:'',sonYedekTarihi:'',sonYedekZamani:''};
  appData.yedekGecmisi=[];
  saveData();
 }""",future)
 page.reload();page.wait_for_function("() => window.dataReady && appData.yedekGecmisi.length === 1")
 assert page.evaluate("appData.yedekGecmisi[0].tur")=='Otomatik'
 first_date=page.evaluate("appData.otomatikYedek.sonYedekTarihi")
 page.reload();page.wait_for_function('() => window.dataReady')
 page.wait_for_timeout(500)
 assert page.evaluate("appData.yedekGecmisi.length")==1
 assert page.evaluate("appData.otomatikYedek.sonYedekTarihi")==first_date

 # FileSystemDirectoryHandle yapılandırma IndexedDB'sinde yenilemeden sonra da okunabilmelidir.
 stored_name=page.evaluate("""async()=>{
  const handle=await navigator.storage.getDirectory();
  await window.SeyirBackupHandleStore.save(handle);
  return handle.name;
 }""")
 page.reload();page.wait_for_function('() => window.dataReady')
 restored_name=page.evaluate("async()=> (await window.SeyirBackupHandleStore.get()).name")
 assert restored_name==stored_name

 # Planlı klasör yedeği izin ve yazma hatalarında yeniden denenebilmeli.
 old_public=page.evaluate("async () => {\n"
  "  window.testBackup = { permission: 'denied', failWrite: true, closed: 0, aborted: 0, data: null };\n"
  "  chosenDirectoryHandle = {\n"
  "    queryPermission: async () => testBackup.permission,\n"
  "    getFileHandle: async () => ({ createWritable: async () => ({\n"
  "      write: async body => { if (testBackup.failWrite) throw new Error('Sentetik yazma hatası'); testBackup.data = JSON.parse(await body.text()); },\n"
  "      close: async () => { testBackup.closed++; }, abort: async () => { testBackup.aborted++; }\n"
  "    }) })\n"
  "  };\n"
  "  Object.assign(appData.otomatikYedek, { hedefTur:'klasor', sonYedekTarihi:'' });\n"
  "  appData.okulAdi = 'Sentetik kayıtlı okul'; appData.yedekGecmisi = []; saveData();\n"
  "  return localStorage.getItem('seyir_public_data');\n"
  "}")
 page.locator('#inp-okulAdi').evaluate("(input) => { input.value = 'Sentetik form taslağı'; }")
 countdown=page.locator('#auto-backup-countdown')
 page.clock.run_for(31000)
 page.wait_for_function("() => document.querySelector('#auto-backup-countdown').textContent.includes('yazma iznini')")
 assert page.evaluate("appData.otomatikYedek.sonYedekTarihi === '' && appData.yedekGecmisi.length === 0")
 assert page.evaluate('testBackup.closed === 0')
 page.evaluate("testBackup.permission = 'granted'")
 page.clock.run_for(31000)
 page.wait_for_function("() => document.querySelector('#auto-backup-countdown').textContent.includes('Sentetik yazma hatası')")
 assert page.evaluate("appData.otomatikYedek.sonYedekTarihi === '' && appData.yedekGecmisi.length === 0 && testBackup.aborted === 1")
 page.evaluate('testBackup.failWrite = false')
 page.clock.run_for(31000)
 page.wait_for_function("() => appData.otomatikYedek.sonYedekTarihi !== '' && appData.yedekGecmisi.length === 1")
 assert page.evaluate("testBackup.closed === 1 && testBackup.data.veri.okulAdi === 'Sentetik kayıtlı okul'")
 assert page.locator('#inp-okulAdi').input_value()=='Sentetik form taslağı'
 assert page.evaluate("localStorage.getItem('seyir_public_data')")==old_public
 assert 'bekliyor' not in countdown.text_content()
 page.clock.run_for(31000)
 assert page.evaluate('testBackup.closed === 1')
 assert errors==[],errors
 assert bad_responses==[],bad_responses
 assert favicon_requests==[],favicon_requests
 context.close();browser.close()

print('Planlı yedek telafisi, klasör izin/yazma hataları, tekrar deneme ve taslak ayrımı geçti.')
