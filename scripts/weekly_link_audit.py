"""One-time audit. Run from repository root with Python 3.11+."""
from html.parser import HTMLParser
from pathlib import Path
from collections import Counter, defaultdict, deque
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from datetime import datetime, timezone
from urllib.parse import urlsplit, urljoin, quote, unquote
from http.client import HTTPConnection, HTTPSConnection
from threading import Lock
import csv, html, ipaddress, json, os, re, socket, ssl, time

OUT = Path("audit-output")
CTX = ssl.create_default_context()
GONE = {"404","410"}
guard = Lock()
paused = set()
starts = defaultdict(float)
def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")
def page(url):
    return url.split("#",1)[0]
def host(url):
    return urlsplit(url).hostname.lower().removeprefix("www.")

class Extract(HTMLParser):
    def __init__(self, row, dest):
        super().__init__()
        self.row, self.dest, self.section, self.txt = row, dest, "", ""
    def handle_starttag(self,k,a):
        if k in ("a","h2"):
            self.txt = ""
        if k == "a":
            self.url = dict(a)["href"]
    def handle_data(self,d):
        self.txt += d
    def handle_endtag(self,k):
        if k == "h2":
            self.section = self.txt.strip()
        if k == "a":
            self.dest[self.url].append(dict(issue=self.row["number"],date=self.row["published"][:10],
                section=self.section,title=self.txt.strip()))

def archive():
    data = defaultdict(list)
    for n in range(1,677):
        row = json.loads(Path(f"archive/{n:03}.json").read_text())
        assert row["number"] == n
        parser = Extract(row, data)
        parser.feed(row["content"])
        parser.close()
    assert len(data)==9723 and sum(map(len,data.values()))==10198
    return data

def connect_public(address,timeout,*args,**kwargs):
    # Connect to the checked IP, keeping the original HTTP Host and TLS name.
    name, port = address
    addresses = socket.getaddrinfo(name,port,type=socket.SOCK_STREAM)
    for entry in addresses:
        ip = ipaddress.ip_address(entry[4][0])
        if not ip.is_global or ip.is_multicast or ip.is_reserved:
            raise ValueError("Nonpublic destination")
    addr = next((a for a in addresses if a[0]==socket.AF_INET),addresses[0])
    sock = socket.socket(*addr[:3])
    try:
        sock.settimeout(timeout)
        sock.connect(addr[4])
        return sock
    except Exception:
        sock.close()
        raise

def check(url):
    current = url
    res = dict(at=now(),result="error",final=url,hops=0)
    try:
        for i in range(9):
            parts = urlsplit(current)
            if (parts.scheme not in ("http","https") or not parts.hostname or parts.username is not None
                or parts.port not in (None,80,443) or "\\" in parts.netloc):
                raise ValueError("Unsupported URL")
            name = parts.hostname.encode("idna").decode("ascii")
            key = host(current)
            with guard:
                if key in paused:
                    return dict(res,result="rate-limited")
                start = max(starts[key],time.monotonic())
                starts[key] = start + 0.5
            time.sleep(max(0,start-time.monotonic()))
            if parts.scheme=="https":
                conn = HTTPSConnection(name,parts.port,timeout=10,context=CTX)
            else:
                conn = HTTPConnection(name,parts.port,timeout=10)
            conn._create_connection = connect_public
            try:
                path = (parts.path or "/") + (("?" + parts.query) if parts.query else "")
                conn.request("GET",quote(path,safe="/;:@!$&'()*+,=-._~%?[]"),headers={
                    "User-Agent":"GamedevjsWeekly-LinkChecker/1.0 (+https://gamedevjsweekly.com/about)",
                    "Accept":"text/html,application/xhtml+xml,*/*;q=0.8","Connection":"close"})
                with conn.getresponse() as response:
                    code = response.status
                    res.update(final=current,hops=i)
                    if code in (301,302,303,307,308) and response.getheader("Location"):
                        current = page(urljoin(current,response.getheader("Location")))
                        continue
                    if code == 429:
                        with guard:
                            paused.add(key)
                    if "html" in response.getheader("Content-Type","").lower() and code in (200,404,410):
                        sample = response.read1(24576).decode("utf8","replace")
                        t = re.search(r"<title[^>]*>(.*?)</title>",sample,re.I|re.S)
                        title = html.unescape(" ".join(t.group(1).split()))[:180] if t else ""
                        if re.search(r"just a moment|attention required|access denied|robot check|captcha|checking your browser|security verification|verify you are human",title,re.I) or "cf-chl-" in sample:
                            return dict(res,result="challenge",status=code)
                        if code==200 and re.search(r"page (?:not found|doesn.t exist)|^404\b|domain (?:is )?for sale|buy this domain|domain expired|website is for sale|site not found",title,re.I):
                            return dict(res,result="review",status=code)
                    return dict(res,result=str(code))
            finally:
                conn.close()
        res["result"]="redirect-limit"
    except socket.gaierror:
        res["result"]="dns"
    except TimeoutError:
        res["result"]="timeout"
    except ssl.SSLError:
        res["result"]="tls"
    except ValueError:
        res["result"]="skipped"
    except Exception as exc:
        res["error"] = type(exc).__name__
    return res

def category(url,hist):
    if not hist:
        return "Unchecked"
    last = hist[-1]
    result = last["result"]
    if result in GONE:
        if len(hist)>=2 and hist[-2]["result"] in GONE:
            return "Repeated 404/410"
        return "Single 404/410"
    if result in ("401","403","407","429","451","challenge","rate-limited","999"):
        return "Restricted"
    if result=="review":
        return "Check page content"
    if result.startswith("2") and result.isdigit():
        if not last["hops"]:
            return "Reachable"
        dest = urlsplit(last["final"])
        if (urlsplit(url).path.strip("/") and not dest.query and
            re.fullmatch(r"/?(?:(?:en|en-us)/)?(?:index\.(?:html?|php)|blog|news|articles|games|home|archive|login|search)?/?",dest.path,re.I)):
            return "Check landing page"
        return "Redirected"
    if result.startswith("5") and result.isdigit():
        return "Server error"
    return {"timeout":"Timeout","tls":"TLS error","dns":"DNS error","skipped":"Skipped"}.get(result,"Other inconclusive")

def run_batch(urls, logs, label):
    queues = defaultdict(deque)
    for url in urls:
        queues[host(url)].append(url)
    order = deque(sorted(queues,key=lambda k:-len(queues[k])))
    pending,active = {},Counter()
    done = 0
    print(label,len(urls),"pages")
    with ThreadPoolExecutor(max_workers=40) as pool, (OUT/"checks.jsonl").open("a") as out:
        while order or pending:
            for _ in range(len(order)):
                if len(pending)>=40:
                    break
                key = order.popleft()
                if active[key]<2:
                    url = queues[key].popleft()
                    pending[pool.submit(check,url)] = (url,key)
                    active[key]+=1
                if queues[key]:
                    order.append(key)
            if not pending:
                break
            for future in wait(pending,return_when=FIRST_COMPLETED)[0]:
                url,key = pending.pop(future)
                active[key]-=1
                result = future.result()
                logs[url].append(result)
                print(json.dumps([url,result]),file=out,flush=True)
                done+=1
                if done%500==0 or done==len(urls):
                    print(label,done,"of",len(urls),dict(Counter(category(k,v) for k,v in logs.items() if v)))

def export(data,logs):
    pages = list(dict.fromkeys(map(page,data)))
    by_url = {url:dict(category=category(page(url),logs[page(url)]),checks=logs[page(url)],appearances=app)
        for url,app in data.items()}
    (OUT/"links.json").write_text(json.dumps(by_url,ensure_ascii=False))
    def clean(s):
        return "'"+s if isinstance(s,str) and s.lstrip().startswith(("=","+","-","@")) else s
    def rows():
        for u,record in by_url.items():
            checks = record["checks"]
            last = checks[-1] if checks else {}
            for a in record["appearances"]:
                yield [record["category"],a["issue"],a["date"],a["section"],a["title"],u,
                    " / ".join(c["result"] for c in checks),last.get("final",""),last.get("at",""),
                    "https://web.archive.org/web/*/"+page(u)]
    with (OUT/"appearances.csv").open("w",encoding="utf-8-sig",newline="") as out:
        writer=csv.writer(out)
        writer.writerow(["Result","Issue","Date","Section","Title","Original URL","Checks","Last destination","Last check UTC","Wayback history"])
        writer.writerows(map(clean,row) for row in rows())
    counts = Counter(category(p,logs[p]) for p in pages)
    summary = ["# Gamedev.js Weekly archive audit", "",f"Issues 1-676, generated {now()}.","",
        "| Result | Pages | URLs | Appearances |","|---|---:|---:|---:|"]
    for k,n in counts.most_common():
        hits=[r for r in by_url.values() if r["category"]==k]
        summary.append(f"| {k} | {n} | {len(hits)} | {sum(len(r['appearances']) for r in hits)} |")
    summary.append("| Total | 9696 | 9723 | 10198 |")
    summary+=["",f"Pages with a successful HTTP response on retry: {sum(len(v)>1 and v[-1]['result'].startswith('2') for v in logs.values())}.",
        f"Requests deferred after rate limits: {sum(bool(v) and v[-1]['result']=='rate-limited' for v in logs.values())}.",
        "", "Only two consecutive 404/410 responses count as missing. Access challenges and rate limits stay inconclusive. Successful responses do not prove content matches. Fragment targets are not checked. Wayback links open history searches, not verified snapshots."]
    (OUT/"summary.md").write_text("\n".join(summary)+"\n")
    template=Path(__file__).with_name("weekly_report.html")
    if template.is_file():
        (OUT/"report.html").write_text(template.read_text().replace("/*DATA*/",json.dumps(by_url).replace("<","\\u003c")))
    print("\n".join(summary))

def main():
    data = archive()
    pages = list(dict.fromkeys(map(page,data)))
    assert len(pages)==9696
    logs = defaultdict(list)
    OUT.mkdir(exist_ok=True)
    file = OUT/"checks.jsonl"
    if file.exists():
        for line in file.read_text().splitlines():
            url,res = json.loads(line)
            logs[url].append(res)
    try:
        run_batch([u for u in pages if not logs[u]],logs,"First pass")
        export(data,logs)
        retry = [u for u in pages if len(logs[u])==1 and category(u,logs[u]) in
            {"Single 404/410","DNS error","Timeout","Server error","Other inconclusive","TLS error"}]
        if retry:
            time.sleep(25)
            run_batch(retry,logs,"Retry")
    finally:
        export(data,logs)
if __name__=="__main__":
    main()
