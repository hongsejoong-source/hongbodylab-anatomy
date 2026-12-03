"""로컬 전용 정적 서버 (이 컴퓨터에서만 접속 가능: 127.0.0.1)."""
import http.server, socketserver, os, sys, webbrowser, threading

PORT = 8765
ROOT = os.path.dirname(os.path.abspath(__file__))

class H(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
                      '.bin': 'application/octet-stream', '.html': 'text/html; charset=utf-8', '.css': 'text/css'}
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def log_message(self, *a):
        pass

class S(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

if __name__ == '__main__':
    url0 = f'http://127.0.0.1:{PORT}/'
    try:
        srv = S(('127.0.0.1', PORT), H)
    except OSError:          # 이미 실행 중이면 브라우저만 연다
        webbrowser.open(url0); sys.exit(0)
    with srv:
        url = f'http://127.0.0.1:{PORT}/'
        print('3D 해부학 앱 실행 중:', url, '  (종료: Ctrl+C 또는 창 닫기)')
        if '--no-browser' not in sys.argv:
            threading.Timer(0.8, lambda: webbrowser.open(url)).start()
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass
