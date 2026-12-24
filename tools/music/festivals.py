# festivals.py NAME [NAME...]: candidates for the four festival tracks, made on this machine with ACE-Step 1.5 turbo.
#   ACE_STEP=/path/to/ACE-Step-1.5 $ACE_STEP/.venv/bin/python tools/music/festivals.py yuanxiao     (N=2 takes each)
# Output: tools/music/takes/<name>/*.wav, for score.py and the ear to choose from; the take chosen is sent to
# public/assets/audio/fest_<name>.mp3 with ffmpeg.
import os, sys, time
ROOT = os.path.expanduser(os.environ['ACE_STEP'])
sys.path.insert(0, ROOT)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'takes')

TRACKS = {
  # festival set pieces (~60 s each); the play agent's beats are fitted to each take's own build
  'yuanxiao': dict(bpm=84, dur=66, cap='instrumental Chinese Lantern Festival night, Jiangnan sizhu ensemble, sheng pad and dizi intro, then erhu and pipa melody, building gradually to a warm joyous full swell with a soft cymbal roll at the climax, then thinning to xiao flute, festive but elegant, pentatonic, warm acoustic recording, no vocals'),
  'duanwu': dict(bpm=132, dur=66, cap='instrumental Chinese dragon boat race, driving big drum ensemble with luogu gongs and cymbals, bright suona melody over steady pounding drums, energetic, rising excitement, festive outdoor, pentatonic, no vocals'),
  'zhongqiu': dict(bpm=56, dur=66, cap='instrumental Mid-Autumn moon night, solo guqin, very sparse and spacious, xiao flute answering, long reverb, harmonics, serene and tender, slow, quiet dynamics, no drums, no vocals'),
  'chuxi': dict(bpm=120, dur=66, cap='instrumental Chinese New Year eve celebration, joyful luogu gong and drum pattern, suona and sheng melody, bright cymbals, festive and lively, traditional folk ensemble, pentatonic, no vocals'),
}

names = sys.argv[1:] or list(TRACKS)
os.makedirs(OUT, exist_ok=True)
from acestep.handler import AceStepHandler
from acestep.llm_inference import LLMHandler
from acestep.inference import GenerationParams, GenerationConfig, generate_music
dit = AceStepHandler()
msg, ok = dit.initialize_service(project_root=ROOT, config_path='acestep-v15-turbo', device='auto', offload_to_cpu=False)
print('dit', ok, msg, flush=True)
llm = LLMHandler()
msg, ok = llm.initialize(checkpoint_dir=os.path.join(ROOT, 'checkpoints'), lm_model_path='acestep-5Hz-lm-1.7B', backend='mlx', device='auto', offload_to_cpu=False, dtype=None)
print('llm', ok, msg, flush=True)
for n in names:
    t = TRACKS[n]
    for k in range(int(os.environ.get('SEED0', 0)), int(os.environ.get('SEED0', 0)) + int(os.environ.get('N', 2))):
        t0 = time.time()
        p = GenerationParams(task_type='text2music', thinking=True, caption=t['cap'], lyrics='[Instrumental]', instrumental=True,
                             bpm=t['bpm'], duration=t['dur'], inference_steps=8, guidance_scale=1.0, seed=1000 + k * 77 + len(n))
        r = generate_music(dit, llm, params=p, config=GenerationConfig(batch_size=1, audio_format='wav'), save_dir=os.path.join(OUT, n))
        paths = [a.get('path') for a in r.audios] if r.success else []
        print(n, k, 'ok' if r.success else 'FAIL ' + str(r.status_message), round(time.time() - t0, 1), 's', paths, flush=True)
