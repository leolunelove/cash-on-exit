#!/bin/zsh
cd -- "$(dirname -- "$0")" || exit 1
exec python3 - <<'PYCODE'
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Timer
import webbrowser
server=ThreadingHTTPServer(('127.0.0.1',5524),SimpleHTTPRequestHandler)
url='http://127.0.0.1:'+str(server.server_port)+'/'
print('Cash on Exit Original — '+url+'\nClose this window or press Control-C to stop.',flush=True)
Timer(.3,lambda:webbrowser.open(url)).start()
try: server.serve_forever()
except KeyboardInterrupt: server.server_close()
PYCODE
