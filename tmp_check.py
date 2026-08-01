import urllib.request

with urllib.request.urlopen('http://127.0.0.1:8001/api/events', timeout=5) as r:
    body = r.read(300).decode('utf-8', 'ignore')
    print('STATUS', r.status)
    print(body)
