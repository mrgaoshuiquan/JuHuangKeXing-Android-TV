"""维护者用：替换 APK 后在仓库根目录运行  python tools/update_manifest.py  （需先 pip install androguard）。"""
import hashlib, json, os, glob
from loguru import logger; logger.remove()
from androguard.core.apk import APK
out=[]
for p in sorted(glob.glob('APK/**/*.apk', recursive=True)):
    a=APK(p); b=open(p,'rb').read()
    abis=sorted({f.split('/')[1] for f in a.get_files() if f.startswith('lib/')})
    certs=a.get_certificates_der_v2()
    out.append(dict(path=p,package=a.get_package(),label=a.get_app_name(),versionName=a.get_androidversion_name(),
      versionCode=int(a.get_androidversion_code()),minSdk=int(a.get_min_sdk_version()),abis=abis,size=len(b),
      sha256=hashlib.sha256(b).hexdigest(),certSha256=hashlib.sha256(certs[0]).hexdigest() if certs else None,
      activity=a.get_main_activity()))
json.dump({"repository":"mrgaoshuiquan/JuHuangKeXing-Android-TV","branch":"main","apks":out},open('apks.json','w'),ensure_ascii=False,indent=2)
print(len(out),"APK 已写入 apks.json")
