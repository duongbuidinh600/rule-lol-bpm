"""Serve the local preview and save player assignments to its roster file."""

import argparse
import json
import os
import re
import tempfile
import threading
import unicodedata
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


DIST = Path(__file__).resolve().parent / "dist"
ROSTER = DIST / "players.json"
LOCK = threading.Lock()
MATCH_PATH = re.compile(r"/tran/[^/]+(?:/(?:tong-quan|thong-ke))?/?")


def key(value):
    return unicodedata.normalize("NFC", value).strip().casefold()


def edit(roster, request):
    if not isinstance(request, dict):
        raise ValueError("Dữ liệu chỉnh sửa chưa hợp lệ.")
    if request.get("revision") != roster["revision"]:
        return None
    member = next((p for p in roster["members"] if p["id"] == request.get("id")), None)
    if member is None or member["archived"]:
        raise ValueError("Hồ sơ này không thể chỉnh sửa.")

    tag, accounts = request.get("tag"), request.get("accounts")
    if not isinstance(tag, str) or not isinstance(accounts, list):
        raise ValueError("Dữ liệu tag hoặc Riot ID chưa hợp lệ.")
    tag = tag.strip().removeprefix("#").strip()
    if len(tag) > 32 or any(not c.isprintable() for c in tag):
        raise ValueError("Tag dùng tối đa 32 ký tự hiển thị.")
    if len(accounts) > 30 or any(not isinstance(a, str) for a in accounts):
        raise ValueError("Mỗi hồ sơ dùng tối đa 30 Riot ID.")
    accounts = [unicodedata.normalize("NFC", a.strip()) for a in accounts]
    for account in accounts:
        game_name, sep, tag_line = account.partition("#")
        if not sep or not game_name.strip() or not tag_line.strip() or "#" in tag_line or len(account) > 80:
            raise ValueError("Nhập Riot ID theo dạng Tên#TAG.")
        if any(not c.isprintable() for c in account):
            raise ValueError("Riot ID chứa ký tự không hợp lệ.")
    account_keys = {key(a) for a in accounts}
    if len(account_keys) != len(accounts):
        raise ValueError("Danh sách đang có Riot ID bị lặp.")
    for other in roster["members"]:
        if other is member or other["archived"]:
            continue
        if tag and key(tag) == key(other["tag"]):
            raise ValueError(f"Tag này đã gắn với {other['name']}.")
        for account in other["accounts"]:
            if key(account) in account_keys:
                raise ValueError(f"{account} đang gắn với {other['name']}.")

    pending = {key(a): a for a in roster["unassigned"] if key(a) not in account_keys}
    for removed in member["accounts"]:
        if key(removed) not in account_keys:
            pending[key(removed)] = removed
    member["tag"], member["accounts"] = tag, accounts
    roster["unassigned"] = list(pending.values())
    roster["revision"] += 1
    return roster


def save_roster(data):
    fd, pathname = tempfile.mkstemp(prefix=".players-", dir=DIST, text=True)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as file:
            json.dump(data, file, ensure_ascii=False, indent=2)
            file.write("\n")
        os.replace(pathname, ROSTER)
    finally:
        Path(pathname).unlink(missing_ok=True)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def translate_path(self, path):
        if MATCH_PATH.fullmatch(urlsplit(path).path):
            path = "/index.html"
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def send_json(self, code, value):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_PUT(self):
        if self.path != "/api/players":
            self.send_json(404, {"error": "Không tìm thấy đường dẫn."})
            return
        port = self.server.server_port
        allowed = {f"127.0.0.1:{port}", f"localhost:{port}"}
        host = self.headers.get("Host")
        if host not in allowed or self.headers.get("Origin") != f"http://{host}":
            self.send_json(403, {"error": "Mở bản xem trước nội bộ để lưu thay đổi."})
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, {"error": "Dữ liệu gửi lên phải là JSON."})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 8192:
                raise ValueError("Kích thước dữ liệu chưa hợp lệ.")
            try:
                request = json.loads(self.rfile.read(size))
            except (json.JSONDecodeError, UnicodeDecodeError) as error:
                raise ValueError("Dữ liệu chỉnh sửa chưa hợp lệ.") from error
            with LOCK:
                roster = json.loads(ROSTER.read_text(encoding="utf-8"))
                updated = edit(roster, request)
                if updated is not None:
                    save_roster(updated)
            if updated is None:
                self.send_json(409, {"error": "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.", "roster": roster})
                return
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return
        except OSError:
            self.send_json(500, {"error": "Không lưu được danh sách vào file dự án."})
            return
        self.send_json(200, updated)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        print(f"BPM LoL · http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
