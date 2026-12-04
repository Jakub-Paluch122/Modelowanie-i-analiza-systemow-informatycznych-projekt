from pathlib import Path
import subprocess
import sys
import uuid

folder = Path(__file__).resolve().parent
project = "masi-km2-test-" + uuid.uuid4().hex[:8]
command = ["docker", "compose", "-p", project, "-f", str(folder / "compose.test.yaml")]
result = 1
try:
    result = subprocess.run(command + ["up", "--abort-on-container-exit", "--exit-code-from", "tests"]).returncode
finally:
    subprocess.run(command + ["down", "--remove-orphans"], check=False)
sys.exit(result)
