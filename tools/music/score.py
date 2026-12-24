# score.py: what Meta's audiobox-aesthetics makes of each take (CE enjoyment, CU usefulness, PC complexity, PQ production)
import glob, os, json, sys
import soundfile as sf, torch
from audiobox_aesthetics.infer import initialize_predictor
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'takes')
pred = initialize_predictor()
def load(p):
    y, sr = sf.read(p, dtype='float32', always_2d=True)
    return {'path': torch.from_numpy(y.T.copy()), 'sample_rate': sr}
paths = sorted(glob.glob(os.path.join(OUT, '*', '*.wav')))
old = json.load(open(os.path.join(OUT, 'scores.json'))) if os.path.exists(os.path.join(OUT, 'scores.json')) else {}
todo = [p for p in paths if os.path.relpath(p, OUT) not in old]
for i in range(0, len(todo), 4):
    batch = todo[i:i + 4]
    for p, r in zip(batch, pred.forward([load(p) for p in batch])):
        old[os.path.relpath(p, OUT)] = {k: round(float(v), 2) for k, v in r.items()}
        print(os.path.relpath(p, OUT), old[os.path.relpath(p, OUT)], flush=True)
json.dump(old, open(os.path.join(OUT, 'scores.json'), 'w'), indent=1)
