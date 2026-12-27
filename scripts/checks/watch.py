"""One external watchdog per Vitest invocation. Each isolated fork runs one file."""
import asyncio
import ctypes as c
import json
import os
from pathlib import Path
import signal
import sys
import time

limits = json.loads(Path("scripts/checks/cpu-ms.json").read_text())
parent = os.getppid()

if sys.platform == "darwin":
    lib = c.CDLL(None)
    scale = (c.c_uint32 * 2)()
    lib.mach_timebase_info(scale)
    seconds = scale[0] / scale[1] / 1e9

    def children(pid):
        size = 32
        while True:
            ids = (c.c_int * size)()
            n = lib.proc_listchildpids(pid, ids, c.sizeof(ids))
            if n < size:
                return ids[:max(0, n)]
            size *= 2

    def usage(pid, root):
        # rusage_info_v2 counts reaped descendants in Mach absolute units.
        r = (c.c_uint64 * 20)()
        if lib.proc_pid_rusage(pid, 2, r):
            raise ProcessLookupError(pid)
        own = (r[2] + r[3]) * seconds
        if root:
            # The first pthread of an isolated Node fork runs the tests.
            # PROC_PIDLISTTHREADS, PROC_PIDTHREADINFO (nanoseconds).
            threads = (c.c_uint64 * 64)()
            info = (c.c_uint64 * 14)()
            if (lib.proc_pidinfo(pid, 6, 0, threads, c.sizeof(threads)) < 8 or
                    lib.proc_pidinfo(pid, 5, c.c_uint64(threads[0]), info, c.sizeof(info)) != c.sizeof(info)):
                raise ProcessLookupError(pid)
            own = (info[0] + info[1]) / 1e9
        return own, (r[12] + r[13]) * seconds
elif sys.platform == "linux":
    hz = os.sysconf("SC_CLK_TCK")

    def children(pid):
        return [int(p) for path in Path(f"/proc/{pid}/task").glob("*/children")
                for p in path.read_text().split()]

    def usage(pid, root):
        path = f"/proc/{pid}/task/{pid}" if root else f"/proc/{pid}"
        fields = Path(path + "/stat").read_text().rsplit(")", 1)[1].split()
        return sum(map(int, fields[11:13])) / hz, sum(map(int, fields[13:15])) / hz
else:
    raise RuntimeError("CPU watchdog requires macOS or Linux")


def tree(pid, root=True):
    # Sample before adding live children. If one was reaped during the
    # walk its final CPU appears in the parent's next sample, never twice.
    own, descendants = usage(pid, root)
    for child in children(pid):
        try:
            descendants += sum(tree(child, False))
        except (ProcessLookupError, FileNotFoundError):
            pass
    return own, descendants


def stop(pid):
    try:
        os.kill(pid, signal.SIGSTOP)
        for child in children(pid):
            stop(child)
        os.kill(pid, signal.SIGKILL)
    except ProcessLookupError:
        pass


workers = set()


async def watch(reader, writer):
    pid = None
    try:
        pid, file = json.loads(await reader.readline())
        if pid not in children(parent):
            raise RuntimeError("Expected an isolated Vitest fork")
        workers.add(pid)
        limit = max(60, 10 * limits.get(file, 0) / 1000)
        start, reaped = tree(pid)
        active = time.monotonic()
        last = previous = last_child = 0
        name = "collection / beforeAll"
        waiting = ""
        writer.write(b"ready\n")
        while True:
            try:
                line = await asyncio.wait_for(reader.readline(), .5)
                if not line:
                    return
            except asyncio.TimeoutError:
                line = None
            own, descendants = tree(pid)
            cpu = own - start + descendants - reaped
            now = time.monotonic()
            # Ignore event-loop housekeeping while awaiting a promise.
            if descendants - reaped > last_child:
                last_child = descendants - reaped
                active = now
            if cpu - last >= .05:
                # Repeated failed polling must not keep a dead loader alive.
                # Disregard only small increments while poll retries are active.
                if not waiting or cpu - previous >= .01:
                    active = now
                last = cpu
            previous = cpu
            if cpu > limit or now - active >= 60:
                why = f"{cpu:.2f} s CPU > {limit:g} s" if cpu > limit else "60 s không tiến triển"
                message = f"IC-WATCH {file} > {name} — {why}"
                if waiting:
                    message += " · waitForReady: " + waiting
                print(message, file=sys.stderr, flush=True)
                if os.environ.get("IC_CHECK_REPORT"):
                    with open(os.environ["IC_CHECK_REPORT"] + ".limits", "a") as out:
                        print(message, file=out)
                if pid in children(parent):
                    stop(pid)
                return
            if line:
                event = json.loads(line)
                if isinstance(event, dict):
                    waiting = event.get("waiting", "")
                    if not waiting:
                        active = now
                    continue
                if event is None:
                    if os.environ.get("IC_CPU_RECORD"):
                        with open(os.environ["IC_CPU_RECORD"], "a") as out:
                            print(json.dumps([file, round(cpu * 1000, 3)]), file=out)
                    writer.write(b"done\n")
                    return
                name, waiting = event, ""
                active = now
    except (ProcessLookupError, FileNotFoundError, ConnectionError):
        return
    finally:
        workers.discard(pid)
        writer.close()


async def main():
    socket = Path(sys.argv[1])
    server = await asyncio.start_unix_server(watch, str(socket))
    try:
        async with server:
            print("ready", flush=True)
            # EOF also terminates the watcher when Vitest is interrupted.
            await asyncio.get_running_loop().run_in_executor(None, sys.stdin.read)
            # Vitest may exit on a broken IPC channel after a fork is killed.
            # Only still-connected workers of this invocation can be left behind.
            for pid in workers:
                stop(pid)
    finally:
        # A fatal worker exit can prevent Vitest from invoking global teardown.
        socket.unlink(missing_ok=True)
        if socket.parent.name.startswith(".checks-cpu-"):
            try:
                socket.parent.rmdir()
            except OSError:
                pass


asyncio.run(main())
