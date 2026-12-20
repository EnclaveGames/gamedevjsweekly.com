import json, glob, urllib.parse as u, urllib.request as req, urllib.error as err
import time, re, collections, concurrent.futures, threading
from html.parser import HTMLParser

links = json.load(open("src/data/link-status.json"))
dates = {}
class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        url = dict(attrs).get("href")
        if tag == 'a' and url in links:
            dates.setdefault(url, row["published"][:10].replace("-", ""))
for path in sorted(glob.glob('archive/*.json')):
    row = json.load(open(path))
    Links().feed(row["content"])
assert len(dates) == len(links) == 367
lock = threading.Lock()
next_request = 0
class NoRedirect(req.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def read(url):
    global next_request
    with lock:
        time.sleep(max(0, next_request - time.monotonic()))
        next_request = time.monotonic() + 0.45
    request = req.Request(url, headers={'User-Agent':'GamedevjsWeekly/1.0 (archive link check; contact@gamedevjsweekly.com)'})
    with req.build_opener(NoRedirect).open(request, timeout=12) as res:
        if res.status != 200: raise ValueError()
        return res.read(250000).decode("utf8", "replace")

def check(item):
    i, url = item
    page = url.split('#')[0]
    query = u.urlencode(dict(url=page, timestamp=dates[url]))
    capture = ''
    try:
        hit = json.loads(read('https://archive.org/wayback/available?' + query)).get('archived_snapshots', {}).get('closest')
        if not hit or not hit.get('available') or str(hit.get('status')) != '200':
            return [i, 'none']
        stamp = hit['timestamp']
        if not re.fullmatch('[0-9]{14}',stamp): return [i,'invalid']
        target = hit['url'].split('/web/' + stamp + '/')[-1]
        if target.split('://')[-1].rstrip('/') != page.split('://')[-1].rstrip('/'):
            return [i, 'different']
        capture = 'https://web.archive.org/web/' + stamp + '/' + target
        html = read(capture)
        title = re.search(r'<title\b[^>]*>(.*?)</title>',html,re.I|re.S)
        if not title: return [i,'untitled',capture]
        return [i,'review', capture,' '.join(title[1].split())[:180]]
    except err.HTTPError as ex:
        if ex.code == 429:
            global next_request
            with lock: next_request = max(next_request,time.monotonic()+15)
        return [i,str(ex.code),capture]
    except Exception as ex:
        return [i,type(ex).__name__,capture]

with concurrent.futures.ThreadPoolExecutor(4) as pool:
    results = []
    for result in pool.map(check,enumerate(links)):
        results.append(result)
        print('RESULT',json.dumps(result,ensure_ascii=True))
print(collections.Counter(r[1] for r in results))
json.dump(results,open('captures.json','w'))
