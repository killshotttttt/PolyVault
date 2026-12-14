"""Index public listing links and thumbnail URLs. Entitlements and downloads stay on Poliigon."""
import json, re, time, tempfile
from pathlib import Path
from bs4 import BeautifulSoup
import requests
session=requests.Session()
session.headers["User-Agent"]="OpenPolyDex/0.5 (desktop catalog builder)"
cache=Path(tempfile.gettempdir())/"opd-public-catalog"
cache.mkdir(exist_ok=True)
rows={}
for route in ("free","models","hdris","textures"):
    page=1
    while True:
        file=cache/f"{route}-{page}.html"
        if not file.exists():
            time.sleep(.8)
            response=session.get("https://www.poliigon.com/"+route,params={"page":page} if page>1 else {},timeout=30)
            if not response.ok:
                print(route,page,response.status_code,flush=True)
                break
            file.write_bytes(response.content)
        doc=BeautifulSoup(file.read_bytes(),"html.parser")
        seen=0
        for link in doc.select("a.asset-box__item-link[href]"):
            match=re.fullmatch(r"/(texture|model|hdri)/[\w-]+/(\d+)",link["href"])
            title=link.parent.find("h3")
            img=link.parent.find("img",src=re.compile("^https://cdn.poliigon.com/assets/"))
            if not (match and title and img):continue
            kind={"texture":"Material","model":"Model","hdri":"HDRI"}[match[1]]
            rows.setdefault(match[2],dict(id=match[2],kind=kind,source="Poliigon",name=title.get_text(strip=True),url=link["href"],thumb=img["src"].replace("/900px","/300px"),free=route=="free" or bool(link.parent.select_one(".free-tag")),tags=""))
            seen+=1
        Path("vision/poliigon.json").write_text(json.dumps(list(rows.values()),ensure_ascii=False),encoding="utf8")
        if not seen or not doc.select_one(f'a[href="/{route}?page={page+1}"]'):break
        page+=1
    print(route,page,len(rows),flush=True)
