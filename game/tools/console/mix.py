# ゲームの音を、鳴った時刻の記録どおりに重ねて wav にする：mix.py <記録.json> <秒> <出す先.wav>
# 記録は [秒, 種類, 音量, 距離 m] か [秒, 'blip', Hz, 長さ, 音量, 波形] の並び。種類ごとの音量は sound.js の G と同じ
import sys, json, subprocess, re, os, wave
import numpy as np
SR = 44100; S = os.path.dirname(os.path.abspath(__file__)) + '/../../src/'; J = open(S + 'sound.js').read(); G = dict((a, float(b)) for a, b in re.findall(r'(\w+): ([\d.]+)', re.search(r'G = \{(.*?)\}', J).group(1))); C = {}
def load(k):
    if k not in C: C[k] = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{S}snd/{k}.mp3', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True).stdout, np.float32)
    return C[k]
def mix(L, sec, out):
    a = np.zeros(int(SR * sec) + SR * 4, np.float32); last = {}
    for q in sorted(L, key=lambda q: q[0]):
        t, k = q[0], q[1]
        if k == 'blip': f, d, v, w = q[2:6]; n = np.arange(int(SR * d)) / SR; s = np.sin(2 * np.pi * f * n); s = (np.sign(s) if w == 'square' else s) * v * np.minimum(1, n / .004) * np.minimum(1, (d - n) / (d * .4)); g = 1
        else:
            k = {'ok': 'click', 'ng': 'radiox'}.get(k, k); v, d = q[2], q[3]
            if not os.path.exists(f'{S}snd/{k}.mp3') or t - last.get(k, -1) < .05: continue
            last[k] = t; s = load(k); g = G.get(k, .5) * min(1.4, max(.3, .55 + v * .45)) / (1 + (d / (2600 if k in ('giant', 'blast', 'column', 'vls', 'asm') else 800)) ** 1.25)
        i = int(t * SR); s = s[:len(a) - i]; a[i:i + len(s)] += s * g
    a = np.tanh(a[:int(SR * sec)] * 1.25) * .9
    with wave.open(out, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((a * 32767).astype('<i2').tobytes())
def cues():   # コンソールの音（console.js の CUE と同じ）
    J = open(S + 'console.js').read(); n = lambda k: [float(x) for x in re.findall(r'[\d.]+', re.search(rf'\b{k} = (\[[^\]]*\]|[\d.]+)', J).group(1))]; L = [(t, 'tick', .4, 0) for t in n('KEY')] + [(n('PICK')[0], 'blip', 1560, .06, .04, 'sine')] + [(t, 'ok', .4, 0) for t in n('VIEW')] + [(t, 'ok', .7, 0) for t in n('SEL')] + [(t, 'blip', 900 + i * 130, .06, .035, 'sine') for i, t in enumerate(n('SEL'))] + [(t, 'tick', .65, 0) for t in n('SW')] + [(t, 'tick', .3, 0) for t in n('DIAL')]
    a, b = n('LID'); p = n('PUSH')[0]; return L + [(a, 'tick', .5, 0), (b, 'ok', .8, 0), (b + .07, 'tick', .4, 0), (p, 'ok', 1.2, 0), (p, 'clunk', .9, 0), (p, 'blip', 540, .34, .05, 'square')]
if __name__ == '__main__': mix(json.load(open(sys.argv[1])) if sys.argv[1] != 'cues' else cues(), float(sys.argv[2]), sys.argv[3])
