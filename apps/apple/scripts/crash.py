"""What crashed and where, from the reports of the system: python3 crash.py report.ips …"""

import json
import pathlib
import sys

for path in sys.argv[1:]:
    head, _, body = pathlib.Path(path).read_text(errors="replace").partition("\n")
    print(f"=== {pathlib.Path(path).name}")
    try:
        report = json.loads(body)
        print(report.get("procName"), report.get("captureTime"), json.dumps(report.get("exception")))
        print("said:", json.dumps(report.get("asi")))
        print("last exception:", json.dumps(report.get("lastExceptionBacktrace"))[:3000])
        images = report["usedImages"]
        thread = report["threads"][report["faultingThread"]]
        print("thread", report["faultingThread"], thread.get("name", ""), thread.get("queue", ""))
        for frame in thread["frames"]:
            place = f"{frame.get('sourceFile', '')}:{frame.get('sourceLine', '')}" if "sourceFile" in frame else ""
            print(" ", images[frame["imageIndex"]].get("name"), frame.get("symbol", hex(frame["imageOffset"])), place)
    except (ValueError, KeyError, IndexError) as error:
        print("cannot be read:", repr(error))
        print(body[:6000])
