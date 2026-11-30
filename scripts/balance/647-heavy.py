"""Chạy lệnh qua heavy.sh và khóa flock dùng chung trên macOS."""
import fcntl
import os
from pathlib import Path
import subprocess
import sys

game = Path(__file__).resolve().parents[2]
os.chdir(game)
with open("/tmp/tg-heavy.lock", "a") as lock:
    print("647b: chờ /tmp/tg-heavy.lock", flush=True)
    fcntl.flock(lock, fcntl.LOCK_EX)
    print("647b: đã giữ /tmp/tg-heavy.lock", flush=True)
    env = dict(os.environ)
    env.setdefault("VITEST_MAX_THREADS", "4")
    env.setdefault("VITEST_MAX_FORKS", "4")
    result = subprocess.run(["bash", "../../.local/bin/heavy.sh", *sys.argv[1:]], env=env)
    sys.exit(result.returncode)
