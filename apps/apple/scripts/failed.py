"""Names the tests that have failed, one per line, as `-only-testing` wants them: failed.py build/tests.xcresult"""

import json
import subprocess
import sys

command = ["xcrun", "xcresulttool", "get", "test-results", "summary", "--path", sys.argv[1]]
answer = subprocess.run(command, capture_output=True, text=True)
failures = json.loads(answer.stdout or "{}").get("testFailures", [])
names = set()
for failure in failures:
    target = failure["targetName"]
    # Without the page, a test takes no time, and its name is written in another way.
    test = failure.get("testIdentifierString", "").removesuffix("()")
    names.add(f"{target}/{test}" if target == "UniteUITests" and test.count("/") == 1 else target)
print("\n".join(sorted(names)), end="\n" if names else "")
