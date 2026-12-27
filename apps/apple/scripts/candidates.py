"""Real people who speak German freely, for the comparison of models: python3 candidates.py <folder>

From the test part of VoxPopuli (CC0): speeches in the European Parliament, on different days. Needs pyarrow and soundfile."""

import collections
import io
import json
import pathlib
import re
import sys
import urllib.request

import pyarrow.parquet
import soundfile

folder = pathlib.Path(sys.argv[1])
if (folder / "speeches.json").exists():
    sys.exit()
folder.mkdir(parents=True, exist_ok=True)
source = "https://huggingface.co/datasets/facebook/voxpopuli/resolve/main/de/test-00000-of-00001.parquet"
urllib.request.urlretrieve(source, folder / "test.parquet")
people = collections.defaultdict(list)
for batch in pyarrow.parquet.ParquetFile(folder / "test.parquet").iter_batches(64):
    for row in batch.to_pylist():
        # Figures can be written in too many ways to count what is wrong with them.
        if row["speaker_id"] == "None" or not row["raw_text"] or re.search(r"\d", row["raw_text"] + row["normalized_text"]):
            continue
        sound, rate = soundfile.read(io.BytesIO(row["audio"]["bytes"]), dtype="float32")
        if rate == 16000 and sound.ndim == 1 and 3 <= len(sound) / rate <= 16:
            people[row["speaker_id"]].append((row["audio_id"], row["raw_text"], sound))
chosen = sorted(people, key=lambda one: (-len(people[one]), one))[:30]
result = []
for speaker in chosen:
    for name, text, sound in sorted(people[speaker], key=lambda one: one[0])[:18]:
        # Everybody is about as loud as the others.
        sound = sound * min(0.06 / max(1e-4, float((sound**2).mean()) ** 0.5), 0.9 / max(1e-4, float(abs(sound).max())))
        file = re.sub(r"[^\w-]", "_", name) + ".wav"
        soundfile.write(folder / file, sound, 16000)
        result.append({"speaker": speaker, "text": text, "file": file, "seconds": len(sound) / 16000})
(folder / "test.parquet").unlink()
(folder / "speeches.json").write_text(json.dumps(result, ensure_ascii=False, indent=1))
print(len(chosen), "people,", len(result), "speeches,", round(sum(one["seconds"] for one in result) / 60), "minutes")
