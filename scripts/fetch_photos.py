#!/usr/bin/env python3
"""Download original photos listed in content/sources.txt into raw/.

The Tencent Docs image host requires a Referer header; without it the request
returns 403. Files are saved as raw/doc-01.<ext> in sources.txt order and a
manifest with size, sha256 and dimensions is written to raw/raw-meta.json.
"""
from __future__ import annotations

import hashlib
import io
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCES = ROOT / "content" / "sources.txt"
RAW_DIR = ROOT / "raw"
META_PATH = RAW_DIR / "raw-meta.json"

HEADERS = {
    "Referer": "https://docs.qq.com/",
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0"
    ),
}


def fetch(url: str) -> bytes:
    last_err: Exception | None = None
    for attempt, delay in enumerate((0, 1, 2)):
        if delay:
            time.sleep(delay)
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=60) as resp:
                data = resp.read()
                if resp.status != 200:
                    raise RuntimeError(f"HTTP {resp.status}")
                return data
        except (urllib.error.URLError, TimeoutError, RuntimeError) as err:  # noqa: PERF203
            last_err = err
    raise RuntimeError(f"failed after retries: {last_err}")


def main() -> int:
    sources = [line.strip() for line in SOURCES.read_text(encoding="utf-8").splitlines() if line.strip()]
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    results = []
    failures = []
    total_bytes = 0

    for index, url in enumerate(sources, start=1):
        ext = url.rsplit(".", 1)[-1].lower()
        target = RAW_DIR / f"doc-{index:02d}.{ext}"
        try:
            data = fetch(url)
            with Image.open(io.BytesIO(data)) as img:
                width, height = img.size
                fmt = img.format or ext.upper()
                img.verify()
            target.write_bytes(data)
        except Exception as err:  # noqa: BLE001
            failures.append({"url": url, "error": str(err)})
            print(f"[{index:02d}] FAIL {url} -> {err}")
            continue

        size = len(data)
        total_bytes += size
        results.append(
            {
                "file": f"raw/{target.name}",
                "url": url,
                "bytes": size,
                "sha256": hashlib.sha256(data).hexdigest(),
                "w": width,
                "h": height,
                "format": fmt,
            }
        )
        print(f"[{index:02d}] ok   {target.name}  {width}x{height}  {size / 1024:.0f} KB")

    results.sort(key=lambda item: item["file"])
    META_PATH.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    unique_hashes = len({item["sha256"] for item in results})
    print(
        f"downloaded {len(results)}/{len(sources)}, total {total_bytes / 1024 / 1024:.1f} MB, "
        f"unique hashes {unique_hashes}"
    )
    if failures:
        print(f"{len(failures)} failed:")
        for failure in failures:
            print(f"  - {failure['url']}: {failure['error']}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
