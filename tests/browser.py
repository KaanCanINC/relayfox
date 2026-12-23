import http.server
import json
import os
import pathlib
import socket
import subprocess
import sys
import tempfile
import threading
import time
import zipfile

assert (
    "xvfb-run" in os.environ["XAUTHORITY"]
    and os.environ["DISPLAY"] == os.environ["TEST_DISPLAY"]
)
base = pathlib.Path(os.environ.get("TMPDIR", "/tmp"))
with socket.socket() as reserve:
    reserve.bind(("127.0.0.1", 0))
    marionette = reserve.getsockname()[1]
resume = "RESTART_PROFILE" in os.environ
root = (
    pathlib.Path(os.environ["RESTART_PROFILE"])
    if resume
    else pathlib.Path(tempfile.mkdtemp(prefix="relayfox-", dir=base))
)
assert root.resolve().parent == base.resolve() and root.name.startswith("relayfox-")
if resume:
    assert (root / "test-only").read_text() == "Relayfox test"
else:
    (root / "test-only").write_text("Relayfox test")
home = root / "home"
home.mkdir(exist_ok=True)
profile = root / "profile"
profile.mkdir(exist_ok=True)
runtime = root / "runtime"
runtime.mkdir(exist_ok=True)
runtime.chmod(0o700)
env = dict(
    PATH="/usr/bin:/bin",
    LANG="C.UTF-8",
    HOME=str(home),
    XDG_CONFIG_HOME=str(home / "config"),
    XDG_CACHE_HOME=str(home / "cache"),
    XDG_DATA_HOME=str(home / "data"),
    XDG_RUNTIME_DIR=str(runtime),
)
env.update(DISPLAY=os.environ["DISPLAY"], XAUTHORITY=os.environ["XAUTHORITY"])
(profile / "user.js").write_text(
    f'user_pref("layout.css.devPixelsPerPx","1.0");user_pref("marionette.port", {marionette});\nuser_pref("browser.shell.checkDefaultBrowser",false);\n'
)
env["PATH"] = str(pathlib.Path(sys.executable).parent) + ":/usr/bin:/bin"

ext = pathlib.Path(__file__).resolve().parents[1] / "extension"
xpi = root / "test.xpi"
with zipfile.ZipFile(xpi, "w", zipfile.ZIP_DEFLATED) as z:
    for p in ext.rglob("*"):
        if p.is_file():
            data = p.read_bytes()
            z.writestr(str(p.relative_to(ext)), data)


if os.environ.get("ADDON_ARCHIVE"):
    xpi.write_bytes(pathlib.Path(os.environ["ADDON_ARCHIVE"]).read_bytes())


class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(pathlib.Path(__file__).with_name("fixture.html").read_bytes())


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
proc = subprocess.Popen(
    [os.environ["BROWSER"], "-no-remote", "-profile", str(profile), "--marionette"],
    env=env,
    stdout=open(root / "log", "w"),
    stderr=subprocess.STDOUT,
)
try:
    for i in range(100):
        try:
            sock = socket.create_connection(("127.0.0.1", marionette), timeout=1)
            break
        except OSError:
            time.sleep(0.2)
    else:
        raise RuntimeError("marionette unavailable")
    sock.settimeout(40)
    f = sock.makefile("rb")

    def recv():
        n = b""
        while (c := f.read(1)) != b":":
            if not c:
                raise EOFError()
            n += c
        return json.loads(f.read(int(n)))

    print("hello", recv(), flush=True)
    seq = 0

    def cmd(name, args={}):
        global seq
        seq += 1
        data = json.dumps([0, seq, name, args]).encode()
        sock.sendall(str(len(data)).encode() + b":" + data)
        r = recv()
        if r[2]:
            raise RuntimeError(r)
        return r[3]

    cmd("WebDriver:NewSession", {"capabilities": {}})
    cmd("WebDriver:Navigate", {"url": "http://127.0.0.1:%s/" % server.server_port})
    print(
        "install",
        cmd("Addon:Install", {"path": str(xpi), "temporary": True}),
        flush=True,
    )
    print("READY", root, flush=True)
    time.sleep(1)
    import ctypes as c

    x = c.CDLL("libX11.so.6")
    t = c.CDLL("libXtst.so.6")
    x.XOpenDisplay.restype = c.c_void_p
    d = c.c_void_p(x.XOpenDisplay(None))
    assert d
    t.XTestFakeMotionEvent(d, 0, 280, 390, 0)
    x.XFlush(d)
    time.sleep(0.3)

    def keys(*codes):
        for k in codes:
            for z in [k, -k] if k > 1000 else [k]:
                t.XTestFakeKeyEvent(d, abs(z) % 1000, int(z > 0), 0)
                x.XFlush(d)
                time.sleep(0.018)
        time.sleep(0.35)

    def popup():
        keys(64, 50, 46, -46, -50, -64)
        time.sleep(1.8)

    def shot(label):
        subprocess.run(
            [
                "import",
                "-window",
                "root",
                "-crop",
                "1152x920+0+0",
                str(root / (label + ".png")),
            ],
            env=env,
        )

    if not resume:
        popup()
    import asyncio
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    if not resume:
        orig = cmd("WebDriver:GetWindowHandle")["value"]
        shot("offline")
        keys(1023, 1023, 1036)
        time.sleep(0.65)
        shot("after")
        handles = cmd("WebDriver:GetWindowHandles")
        print(handles)
        if isinstance(handles, dict):
            handles = handles["value"]
        assert len(handles) == 2
        cmd(
            "WebDriver:SwitchToWindow",
            {"handle": next(h for h in handles if h != orig)},
        )
        keys(1009)
        shot("setup")
        print("PASS plugin setup")
        cmd("WebDriver:SwitchToWindow", {"handle": orig})

    async def flow(pair):
        params = StdioServerParameters(
            command="node", args=["server.cjs"], cwd=os.environ["PLUGIN"], env=env
        )
        async with stdio_client(params) as (r, w), ClientSession(r, w) as c:
            await c.initialize()
            assert len((await c.list_tools()).tools) == 10

            async def use(name, **kw):
                v = await c.call_tool(name, kw)
                assert not v.isError, str(v.content)[:180]
                return json.loads(v.content[0].text)

            if pair:
                pin = await use("pairing_code")
                popup()
                shot("online")
                keys(1023, 1023, 1023)
                mapping = {
                    ch: code + i
                    for chars, code in [
                        ("1234567890-", 10),
                        ("qwertyuiop", 24),
                        ("asdfghjkl", 38),
                        ("zxcvbnm", 52),
                    ]
                    for i, ch in enumerate(chars)
                }
                codes = []
                for ch in pin:
                    n = mapping[ch.lower().replace("_", "-")]
                    codes.extend(
                        [50, n, -n, -50] if ch.isupper() or ch == "_" else [n, -n]
                    )
                keys(*codes, 1036)
            else:
                popup()
            time.sleep(1)
            shot("paired" if pair else "resumed")
            assert await use("tabs") == []
            print(
                "PASS paired" if pair else "PASS automatic reconnect, no grants",
                flush=True,
            )
            keys(1009)
            popup()
            if pair:
                keys(1023,1023,1065,1023,1036)
                await asyncio.sleep(.6)
                shot("reading")
                granted=(await use("tabs"))[0]
                assert granted["mode"]=="read" and granted["pixels"]
                shot_reply=await c.call_tool("screenshot",{"tab":granted["id"]})
                assert not shot_reply.isError and shot_reply.content[0].mimeType=="image/jpeg"
                assert (await c.call_tool("scroll",{"tab":granted["id"],"dy":10})).isError
                print("PASS screenshot opt-in and read mode")
                keys(1009)
                popup()
                keys(1023,1023,1065,1023,1023,1036)
            else:
                keys(1023, 1023, 1023, 1023, 1036)
            time.sleep(0.6)
            shot("grant" if pair else "restored-grant")
            g = (await use("tabs"))[0]
            print(g)
            tab = g["id"]
            snap = await use("snapshot", tab=tab)
            a, b = snap["elements"][:2]
            await use(
                "interact", tab=tab, ref=a["ref"], action="fill", value="İstanbul"
            )
            await use("interact", tab=tab, ref=b["ref"], action="click")
            assert (await use("wait", tab=tab, text="İstanbul"))["found"]
            assert (await use("extract", tab=tab, selector="h2"))[0]["text"].startswith(
                "Trails"
            )
            assert (
                len(
                    await use(
                        "batch",
                        steps=[
                            {"tab": tab, "op": "wait", "text": "Reading list"},
                            {"tab": tab, "op": "extract", "selector": "h2"},
                        ],
                    )
                )
                == 2
            )
            await use("scroll", tab=tab, dy=100)
            assert (await c.call_tool("screenshot", {"tab": tab})).isError
            print("PASS browser", flush=True)
            keys(1009)
            if not pair:
                async with (
                    stdio_client(params) as (r2, w2),
                    ClientSession(r2, w2) as second,
                ):
                    await second.initialize()
                    popup()
                    time.sleep(0.7)
                    shot("sessions")
                    assert json.loads(
                        (await second.call_tool("session_info", {})).content[0].text
                    )["connected"]
                    assert (await second.call_tool("tabs", {})).isError
                    assert len(await use("tabs")) == 1
                    keys(1023, 1023, 1116, 1036)
                    time.sleep(0.8)
                    result = await second.call_tool("tabs", {})
                    assert (
                        not result.isError and json.loads(result.content[0].text) == []
                    ), str(result)[:160]
                    assert (await c.call_tool("tabs", {})).isError
                    print("PASS session switch revoked grants")
                    keys(1009)
                if resume:
                    await asyncio.sleep(0.6)
                    popup()
                    keys(1023, 1023, 1023, 1023, 1023, 1023, 1036)
                    keys(1036)
                    await asyncio.sleep(0.7)
                    shot("forgot")
                    assert not list((home / ".relayfox").glob("*.json"))
                    assert not (await use("session_info"))["connected"]
                    print("PASS forget pairing")
                    keys(1009)

    if not resume:
        asyncio.run(flow(True))
    time.sleep(0.7)
    asyncio.run(flow(False))
    try:
        cmd("Marionette:Quit", {"flags": ["eForceQuit"]})
    except EOFError:
        pass
    proc.wait(timeout=15)
finally:
    if proc.poll() is None:
        proc.terminate()
    server.shutdown()
