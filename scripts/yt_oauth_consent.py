"""One-time OAuth consent for YouTube Analytics (read-only).

python3 scripts/yt_oauth_consent.py
Opens Google's consent page in the browser; the admin picks the account AND the
"Giải Mã Toán Olympic" channel, then allows. The refresh token is written to
.env as YT_OAUTH_REFRESH_TOKEN (never printed). Uses a loopback redirect + PKCE.
"""
import base64, hashlib, http.server, json, os, secrets, urllib.parse, urllib.request, webbrowser

ENV = os.path.join(os.path.dirname(__file__), "..", ".env")
env = dict(l.split("=", 1) for l in open(ENV).read().splitlines() if "=" in l and not l.startswith("#"))
CID, CSEC = env["YT_OAUTH_CLIENT_ID"], env["YT_OAUTH_CLIENT_SECRET"]
SCOPES = "https://www.googleapis.com/auth/yt-analytics.readonly https://www.googleapis.com/auth/youtube.readonly"
PORT = 8799
REDIRECT = f"http://127.0.0.1:{PORT}/"
verifier = secrets.token_urlsafe(64)
challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
state = secrets.token_urlsafe(16)
url = "https://accounts.google.com/o/oauth2/v2/auth?" + urllib.parse.urlencode({
    "client_id": CID, "redirect_uri": REDIRECT, "response_type": "code", "scope": SCOPES,
    "access_type": "offline", "prompt": "consent", "state": state,
    "code_challenge": challenge, "code_challenge_method": "S256",
    **({"login_hint": os.environ["LOGIN_HINT"]} if os.environ.get("LOGIN_HINT") else {})})
result = {}


class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        if q.get("state", [""])[0] != state:
            self.send_response(400); self.end_headers(); return
        result.update({k: v[0] for k, v in q.items()})
        self.send_response(200); self.send_header("Content-Type", "text/html; charset=utf-8"); self.end_headers()
        self.wfile.write("Xong, quay lại terminal nhé.".encode())

    def log_message(self, *a):
        pass


srv = http.server.HTTPServer(("127.0.0.1", PORT), H)
print("URL", url, flush=True)
pass
while "code" not in result and "error" not in result:
    srv.handle_request()
if "error" in result:
    raise SystemExit("consent error: " + result["error"])
body = urllib.parse.urlencode({"code": result["code"], "client_id": CID, "client_secret": CSEC,
                               "redirect_uri": REDIRECT, "grant_type": "authorization_code",
                               "code_verifier": verifier}).encode()
tok = json.load(urllib.request.urlopen("https://oauth2.googleapis.com/token", body))
if "refresh_token" not in tok:
    raise SystemExit("no refresh_token returned: " + ", ".join(tok))
lines = [l for l in open(ENV).read().splitlines() if not l.startswith("YT_OAUTH_REFRESH_TOKEN=")]
lines.append("YT_OAUTH_REFRESH_TOKEN=" + tok["refresh_token"])
open(ENV, "w").write("\n".join(lines) + "\n")
# which channel did we get?
req = urllib.request.Request("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
                             headers={"Authorization": "Bearer " + tok["access_token"]})
ch = json.load(urllib.request.urlopen(req)).get("items", [])
print("scopes:", tok.get("scope"))
print("channels:", [(c["id"], c["snippet"]["title"]) for c in ch])
print("refresh token saved to .env")
