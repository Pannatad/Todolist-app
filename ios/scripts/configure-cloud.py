"""Bundle only the public Supabase configuration used by the web client."""
import base64
import json
import os
import plistlib
import sys
from pathlib import Path
from urllib.parse import urlsplit

root, output = map(Path, sys.argv[1:])
fields = ("VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY")
values = {}
mode = os.environ.get("CONFIGURATION", "Debug").lower()
mode = "production" if mode == "release" else "development"

for name in (".env", ".env.local", f".env.{mode}", f".env.{mode}.local"):
    path = root / name
    if path.is_file():
        for line in path.read_text().splitlines():
            key, _, value = line.strip().removeprefix("export ").partition("=")
            if key.strip() in fields:
                values[key.strip()] = value.split("#", 1)[0].strip().strip("'\x22")

url, key = (os.environ.get(field) or values.get(field, "") for field in fields)

if not url or not key:
    if output.exists():
        output.unlink()
    print("warning: Supabase URL or public key missing. Daybook will run in guest mode.")
    sys.exit(0)

def is_public_key(value):
    if value.startswith("sb_publishable_"):
        return True
    try:
        _, payload, _ = value.split(".")
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        return claims.get("role") == "anon"
    except (ValueError, AttributeError):
        return False

server = urlsplit(url)
if server.scheme != "https" or not server.hostname or server.username or server.password:
    sys.exit("error: Daybook requires an HTTPS Supabase URL.")
if not is_public_key(key):
    sys.exit("error: Set VITE_SUPABASE_ANON_KEY to a public anon or publishable key.")

output.parent.mkdir(parents=True, exist_ok=True)
output.write_bytes(plistlib.dumps({"url": url, "key": key}))
