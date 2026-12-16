"""Serve the local preview, player profiles and confirmed daily lineups."""

import argparse
import hmac
import json
import os
import re
import secrets
import tempfile
import threading
import time
import unicodedata
from datetime import date, datetime
from http.cookies import CookieError, SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo


DIST = Path(__file__).resolve().parent / "dist"
ROSTER = DIST / "players.json"
PUBLISHED_LINEUP = DIST / "team-lineup.json"
LOCAL_DATA = DIST.parent / ".local"
TEAM_FUND = LOCAL_DATA / "team-fund.json"
LINEUPS = LOCAL_DATA / "lineups.json"
ADMIN_PASSWORD = LOCAL_DATA / "admin-password.txt"
ADMIN_COOKIE = "bpm_admin"
ADMIN_SESSION_SECONDS = 8 * 60 * 60
TEAM_TIME_ZONE = ZoneInfo("Asia/Ho_Chi_Minh")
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
    estimated_rank = request.get("estimatedRank")
    if estimated_rank is not None and (type(estimated_rank) is not int or not 1 <= estimated_rank <= 2**53 - 1):
        raise ValueError("Hạng dự kiến phải là số nguyên dương.")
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
    if "estimatedRank" in request:
        if estimated_rank is None:
            member.pop("estimatedRank", None)
        else:
            member["estimatedRank"] = estimated_rank
    roster["unassigned"] = list(pending.values())
    roster["revision"] += 1
    return roster


def save_json(path, data):
    fd, pathname = tempfile.mkstemp(prefix=f".{path.stem}-", dir=path.parent, text=True)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as file:
            json.dump(data, file, ensure_ascii=False, indent=2)
            file.write("\n")
        os.replace(pathname, path)
    finally:
        Path(pathname).unlink(missing_ok=True)


def load_team_fund():
    if not TEAM_FUND.exists():
        return {"balance": None, "revision": 0, "updatedAt": None}
    data = json.loads(TEAM_FUND.read_text(encoding="utf-8"))
    if "entries" not in data:
        data["entries"] = [dict(data, delta=None, reason="Số dư đầu kỳ")]
    return data


def load_admin_password():
    LOCAL_DATA.mkdir(mode=0o700, parents=True, exist_ok=True)
    try:
        with os.fdopen(os.open(ADMIN_PASSWORD, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as file:
            file.write(secrets.token_urlsafe(24) + "\n")
    except FileExistsError:
        pass
    return ADMIN_PASSWORD.read_text(encoding="utf-8").strip()


def today_key():
    return datetime.now(TEAM_TIME_ZONE).date().isoformat()


def load_lineups():
    lineups = {}
    try:
        published = json.loads(PUBLISHED_LINEUP.read_text(encoding="utf-8"))
        lineups[published["date"]] = {"revision": 0, **published["lineup"]}
    except FileNotFoundError:
        pass
    try:
        lineups.update(json.loads(LINEUPS.read_text(encoding="utf-8")))
    except FileNotFoundError:
        pass
    return lineups


def lineup_from_request(request, roster):
    blue, red = request.get("blue"), request.get("red")
    blue_slots = request.get("blueSlots", [1, 4, 6, 7, 10])
    if blue_slots not in ([1, 3, 5, 8, 10], [1, 4, 6, 7, 10]) or any(type(n) is not int for n in blue_slots):
        raise ValueError("Suất chia đội không hợp lệ.")
    if not all(isinstance(team, list) and len(team) == 5 for team in (blue, red)):
        raise ValueError("Mỗi đội cần đúng 5 người.")
    ids = blue + red
    members = {member["id"]: member["name"] for member in roster["members"] if not member["archived"]}
    if not all(isinstance(player_id, str) and player_id in members for player_id in ids) or len(set(ids)) != 10:
        raise ValueError("Cần 10 thành viên khác nhau trong danh sách hiện tại.")
    return {
        "blue": [members[player_id] for player_id in blue],
        "red": [members[player_id] for player_id in red],
        "memberIds": ids,
        "blueSlots": blue_slots,
    }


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

    def send_json(self, code, value, *, cookie=None):
        body = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if cookie is not None:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def is_local_write(self):
        port = self.server.server_port
        allowed = {f"127.0.0.1:{port}", f"localhost:{port}"}
        host = self.headers.get("Host")
        return host in allowed and self.headers.get("Origin") == f"http://{host}"

    def read_json(self):
        size = int(self.headers.get("Content-Length", "0"))
        if not 0 < size <= 8192:
            raise ValueError("Kích thước dữ liệu chưa hợp lệ.")
        try:
            request = json.loads(self.rfile.read(size))
        except (json.JSONDecodeError, UnicodeDecodeError) as error:
            raise ValueError("Dữ liệu gửi lên chưa hợp lệ.") from error
        if not isinstance(request, dict):
            raise ValueError("Dữ liệu gửi lên chưa hợp lệ.")
        return request

    def admin_token(self):
        try:
            cookie = SimpleCookie(self.headers.get("Cookie", "")).get(ADMIN_COOKIE)
            return cookie.value if cookie else ""
        except CookieError:
            return ""

    def is_admin(self):
        with LOCK:
            return self.server.admin_sessions.get(self.admin_token(), 0) > time.monotonic()

    def do_GET(self):
        parsed = urlsplit(self.path)
        if parsed.path == "/api/admin/session":
            self.send_json(200, {"admin": self.is_admin()})
        elif parsed.path == "/api/team-fund":
            try:
                fund = load_team_fund()
                if parse_qs(parsed.query).get("history") == ["1"]:
                    fund.setdefault("entries", [])
                else:
                    fund.pop("entries", None)
                self.send_json(200, fund)
            except (ValueError, OSError):
                self.send_json(500, {"error": "Chưa tải được số dư quỹ."})
        elif parsed.path == "/api/team-lineups":
            today = today_key()
            day = parse_qs(parsed.query).get("date", [today])[0]
            try:
                if date.fromisoformat(day).isoformat() != day:
                    raise ValueError
            except ValueError:
                self.send_json(400, {"error": "Ngày thi đấu chưa hợp lệ."})
                return
            try:
                self.send_json(200, {"today": today, "date": day, "lineup": load_lineups().get(day)})
            except (OSError, ValueError):
                self.send_json(500, {"error": "Chưa tải được đội hình."})
        else:
            super().do_GET()

    def do_POST(self):
        if self.path != "/api/admin/session":
            self.send_json(404, {"error": "Không tìm thấy đường dẫn."})
            return
        if not self.is_local_write():
            self.send_json(403, {"error": "Đăng nhập qua bản nội bộ."})
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, {"error": "Dữ liệu gửi lên phải là JSON."})
            return
        try:
            password = self.read_json().get("password")
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return
        if not isinstance(password, str) or not hmac.compare_digest(password.encode("utf-8", "replace"), self.server.admin_password.encode()):
            self.send_json(401, {"error": "Mật khẩu quản trị không đúng."})
            return
        token = secrets.token_urlsafe(32)
        now = time.monotonic()
        with LOCK:
            sessions = self.server.admin_sessions
            self.server.admin_sessions = {key: end for key, end in sessions.items() if end > now}
            self.server.admin_sessions[token] = now + ADMIN_SESSION_SECONDS
        self.send_json(200, {"admin": True}, cookie=f"{ADMIN_COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age={ADMIN_SESSION_SECONDS}")

    def do_DELETE(self):
        if self.path != "/api/admin/session":
            self.send_json(404, {"error": "Không tìm thấy đường dẫn."})
            return
        if not self.is_local_write():
            self.send_json(403, {"error": "Đăng xuất qua bản nội bộ."})
            return
        with LOCK:
            self.server.admin_sessions.pop(self.admin_token(), None)
        self.send_json(200, {"admin": False}, cookie=f"{ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0")

    def save_lineup(self, request):
        day = today_key()
        revision = request.get("revision")
        if request.get("date") != day or type(revision) is not int or revision < 0:
            raise ValueError("Ngày thi đấu đã đổi. Hãy tải lại trang để chốt đội hình hôm nay.")
        with LOCK:
            lineups = load_lineups()
            current = lineups.get(day)
            if (current["revision"] if current else 0) == revision:
                roster = json.loads(ROSTER.read_text(encoding="utf-8"))
                lineup = {**lineup_from_request(request, roster), "revision": revision + 1}
                lineups[day] = lineup
                save_json(LINEUPS, lineups)
            else:
                lineup = None
        if lineup is None:
            self.send_json(409, {"error": "Đội hình đã thay đổi. Hãy xem bản đã chốt trước khi cập nhật."})
        else:
            self.send_json(200, {"date": day, "lineup": lineup})

    def do_PUT(self):
        if self.path not in ("/api/players", "/api/team-lineups", "/api/team-fund"):
            self.send_json(404, {"error": "Không tìm thấy đường dẫn."})
            return
        if not self.is_local_write():
            self.send_json(403, {"error": "Mở bản xem trước nội bộ để lưu thay đổi."})
            return
        if self.path in ("/api/players", "/api/team-fund") and not self.is_admin():
            self.send_json(401, {"error": "Hãy đăng nhập quản trị để lưu thay đổi."})
            return
        if self.path == "/api/team-lineups" and not self.is_admin():
            self.send_json(403, {"error": "Chỉ quản trị viên được chốt đội hình."})
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, {"error": "Dữ liệu gửi lên phải là JSON."})
            return
        try:
            request = self.read_json()
            if self.path == "/api/team-fund":
                if not isinstance(request, dict):
                    raise ValueError("Dữ liệu không hợp lệ.")
                kind, amount, reason = request.get("kind"), request.get("amount"), request.get("reason")
                if not isinstance(reason, str) or not 1 <= len(reason.strip()) <= 200:
                    raise ValueError("Nhập lý do từ 1 đến 200 ký tự.")
                if kind not in ("income", "expense", "balance") or type(amount) is not int or not (0 if kind == "balance" else 1) <= amount < 2**53 or type(request.get("revision")) is not int:
                    raise ValueError("Khoản thu chi không hợp lệ.")
                with LOCK:
                    current = load_team_fund()
                    if request["revision"] != current["revision"]:
                        self.send_json(409, {"error": "Quỹ vừa thay đổi. Hãy kiểm tra số dư rồi nhập lại."})
                        return
                    before = current["balance"] or 0
                    balance = amount if kind == "balance" else before + (amount if kind == "income" else -amount)
                    if balance < 0 or balance >= 2**53 or current["balance"] == balance:
                        raise ValueError("Kiểm tra lại số tiền và số dư quỹ.")
                    updated = {"balance": balance, "revision": current["revision"] + 1,
                               "updatedAt": datetime.now(TEAM_TIME_ZONE).isoformat()}
                    entry = dict(updated, delta=balance-before, reason=reason.strip())
                    save_json(TEAM_FUND, dict(updated, entries=[entry, *current.get("entries", [])]))
                self.send_json(200, updated)
                return
            if self.path == "/api/team-lineups":
                self.save_lineup(request)
                return
            with LOCK:
                roster = json.loads(ROSTER.read_text(encoding="utf-8"))
                updated = edit(roster, request)
                if updated is not None:
                    save_json(ROSTER, updated)
            if updated is None:
                self.send_json(409, {"error": "Danh sách vừa thay đổi. Hãy mở lại hồ sơ trước khi lưu.", "roster": roster})
                return
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
            return
        except OSError:
            self.send_json(500, {"error": "Chưa lưu được dữ liệu. Hãy thử lại."})
            return
        self.send_json(200, updated)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--export-lineup", action="store_true", help="Xuất đội hình hôm nay để deploy lên Sites.")
    args = parser.parse_args()
    if args.export_lineup:
        day = today_key()
        lineup = load_lineups().get(day)
        if lineup is None:
            parser.error("Chưa có đội hình đã chốt hôm nay.")
        save_json(PUBLISHED_LINEUP, {"date": day, "lineup": lineup})
        print(f"Đã xuất đội hình ngày {day} vào {PUBLISHED_LINEUP}")
        raise SystemExit(0)
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.admin_password = load_admin_password()
        server.admin_sessions = {}
        print(f"BPM LoL · http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
