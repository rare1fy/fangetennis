"""Build the game soundbank from local Stable Audio 3 Medium + SAME-L."""

import os
import subprocess
import sys
import tempfile
from pathlib import Path


TAKES = [
    ('sea-band',53114,31.,'Instrumental music. Joyful tropical seaside tennis club, warm real acoustic Latin funk band live in a studio, 110 bpm. Bouncy syncopated nylon rhythm guitar, acoustic drum kit with brushed snare and shaker, rounded warm electric bass, catchy muted trumpet hook, clean sunny beach holiday sports game lobby. Playful, light and groovy steady beat. Full studio mix. No singing.'),
    ('rally-live',19936,6.,'On court sports sound recording. Close microphone at a professional outdoor tennis rally in an empty stadium. Distinct individual hard forehand strokes with short resonant whack, thwacking woven strings on the ball, natural outdoor air and short diffuse echo from stands. Real television sport foley recording.'),
    ('serve-live',10927,5.,'Field recording of a real professional player hitting two fast tennis serves. Distinct impactful pop string bed twang, natural court reverb, whoosh followed by crisp thwack. Outdoor clay court, from the view of the player, empty surroundings. High fidelity sound effect.'),
    ('clay-live',2652,5.,'Field recording up close at ground level of running, stopping and shuffling on a dry red clay tennis court. Crunching and sliding gritty sand under sneakers. Outdoor sports real world foley, high quality.'),
    ('bounce-live',65018,4.,'A recording of a player bouncing a tennis ball, soft tennis ball bouncing repeatedly on an outdoor hardcourt with the natural ambience of the wide empty sports court. Field recording, from nearby.'),
    ('club-wood',73609,3.,'Close studio recording of a hand lightly tapping and flicking two small blocks of solid oak wood. Four soft dry taps and a pair of quick double taps. Lifelike subtle wood grain resonance. Silence between impacts. Natural field-recording, high fidelity foley.'),
    ('club-fabric',90023,3.,'Close microphone studio foley, quick swipes through a tight bag full of thick playing cards and cloth. Each swipe is brief and tactile. Subtle crunchy paper and a little fabric. High fidelity dry recording with silent spaces.'),
    ('palm',45219,3.8,'Real recording from a tennis court, someone claps quietly twice and then a small group of players clapping after a point. Dry warm hand claps and mild echo in open air at a sports club.'),
    ('gravel',33839,3.,'Foley field recording on an outdoor clay tennis court, sneakers running with multiple clear rhythmic foot steps, soft dry sand under rubber trainers, small grit taps and dirt. Quiet sports club.'),
    ('aces',62281,5.,'Foley, outdoor live professional european clay tennis tournament, real tennis ball hit with a racquet at high speed, thick resonant string twang and distant empty stadium echoes. Four distinct heavy forehand shots in a row. No music or crowd.'),
    ('slam', 90476, 5.0, 'Sound of an outdoor tennis match captured by a courtside microphone. Rackets slamming tennis balls very hard over the net on a clay court. Thick full-bodied resonance of graphite racket strings. Ambience of an empty stadium, distant reflections. Sports broadcast.'),
    ('rally-park', 46364, 6.0, 'A recording of a real tennis match, playing a long rally with a tennis ball. Soft wind and the sound of a tennis racket hitting the ball back and forth on a professional tennis court. Realistic stereo sports sound, open air ambience, faint sneakers on clay.'),
    ('toss', 18314, 4.0, 'Foley, medium sized sports bag is quickly tossed onto a wooden bench. Soft padded falling thump, airy canvas rustling and faint sound of a tennis racket in the bag. Very detailed studio foley, high quality dry recording.'),
    ('rim',91818,3.,'Acoustic wooden clave and muted rim clicks, played by a percussionist between warm plucked nylon guitar chords, at a sports club in Brazil. Live studio recording.'),
    ('stands',1060,3.0,"A crowd erupts in joyful cheers and applause immediately after a brilliant rally in an outdoor tennis stadium. Lively and warm stadium sound effect, handclaps, no speech or music."),
    ('ember',6932,1.7,"Short roaring fireball rushing past with an explosive fiery swoosh and a tiny crackling flame tail. Punchy fast action game sound effect. Clean high definition stereo, silence at end."),
    ('arc',9919,1.25,"A quick electrical lightning zap with a short sharp crack, a burst of sparking electricity shooting through the air, playful fast arcade game sound, dry and isolated."),
    ('glass',4621,1.3,"A magical burst of ice crystals cracking, breaking up in bright twinkling frozen shards. Short crisp fantasy game ice attack, airy shattering sound, isolated sound design."),
    ('wind',4727,1.5,"Quick swirling gust of wind like a tiny spinning tornado sweeping past the microphone, rising into a bright clean windy swoosh and fading quickly. Short cartoon game sound effect."),
    ('mist',9918,1.32,"Magical cartoon ninja teleport vanishing poof. A punchy pop of smoke, a quick airy whisper with an eerie warbling reverse suction effect. Clean fantasy sound effect, very short."),
    ('star',3579,1.5,"One cartoon shooting star magic sparkle burst with high pitched glittering twinkling bells cascading into delicate bright shimmering chimes. Clean positive short reward sound for a game."),
    ('win',2151,2.8,"Very short victory fanfare jingle for an adorable animal sports game. Playful staccato trumpets, bells and bouncy percussion, a cheerful glorious final major chord. No voices."),
    ('loss',5871,2.25,"Short whimsical lose jingle for a cute cartoon game, three descending notes of a warm soft trombone with a humorous little wobble ending, no voices. Clean studio sound."),
    ('whistle',1241,1.2,"A referee blows a single short sports whistle, clean high pitched chirp. Outdoor game ready signal, isolated with no voices."),
    ('net',4821,1.25,"Short slap of a tennis ball hitting a tightly woven net. A soft muted nylon thwip with a snappy springy pop. Isolated sports foley game sound effect, dry clear attack."),
    ('land',8194,1.5,"Heavy padded fall with a muffled thump and a short scrape across the sandy ground. Punchy soft cartoon landing thud. Clean close studio foley isolated sound."),
    ('swoosh',8802,1.5,"A single quick airy silky cinematic transition whoosh swish, fast gust of wind zooming past the ear. Clean short wideband white noise whoosh with a rapidly rising and falling airy tone. Isolated sound design."),
    ('fly',7435,1.7,"Short fast whoosh of a sword slicing the air from left to right. Airy swish, rapid soft wind whipping past. High quality dry action game sound effect, silent background."),
]

CUTS = {
    # asset: recording, search start (ms), duration, high-pass Hz, tail fade (ms)
    'hit0': ('serve-live', 21, 332, 86, 122),
    'hit1': ('rally-live', 1010, 417, 92, 148),
    'hit2': ('rally-park', 2540, 376, 88, 118),
    'hit3': ('slam', 1250, 430, 92, 151),
    'hit4': ('rally-park', 4170, 392, 88, 133),
    'hit5': ('rally-live', 3980, 416, 92, 144),
    'serve': ('aces', 28, 560, 80, 173),
    'body': ('slam', 3430, 533, 85, 175),
    'bounce0': ('bounce-live', 0, 265, 100, 76),
    'bounce1': ('bounce-live', 1200, 242, 104, 71),
    'bounce2': ('bounce-live', 1690, 256, 102, 76),
    'shoe': ('clay-live', 2490, 378, 120, 92),
    'step0': ('gravel', 388, 201, 128, 63),
    'step1': ('gravel', 769, 215, 128, 61),
    'drum': ('rim', 1470, 135, 106, 43),
    'key': ('club-wood', 662, 136, 165, 47),
    'tap': ('club-wood', 420, 154, 150, 48),
    'ready': ('rim', 1090, 172, 173, 49),
    'count': ('club-wood', 1340, 186, 165, 55),
    'perfect': ('rim', 2160, 235, 147, 63),
    'pick': ('club-fabric', 536, 236, 145, 62),
    'fall': ('clay-live', 149, 438, 80, 84),
    'point': ('palm', 609, 973, 118, 197),
    'entry': ('toss', 685, 383, 97, 118),
    'air': ('fly', 29, 200, 195, 44),
    'dash': ('swoosh', 389, 335, 185, 61),
    'net': ('net', 20, 205, 110, 52),
    'land': ('land', 20, 452, 62, 95),
    'stands': ('stands', 85, 1990, 180, 430),
    'whistle': ('whistle', 10, 270, 300, 52),
    'ember': ('ember', 0, 675, 63, 156),
    'arc': ('arc', 33, 510, 170, 130),
    'glass': ('glass', 0, 652, 330, 125),
    'wind': ('wind', 670, 735, 122, 114),
    'mist': ('mist', 132, 673, 158, 150),
    'star': ('star', 0, 823, 322, 186),
    'win': ('win', 0, 2430, 110, 252),
    'loss': ('loss', 20, 1930, 132, 196),
}


def generate(target):
    # Load T5, DiT, and decoder once per batch. No model downloads during production.
    import numpy as np
    sys.path.insert(0, str(Path.cwd() / 'scripts'))
    import sa3_tflite as sa

    p = sa.P
    threads = 6
    tok = p.Tokenizer()
    t5 = p.T5GemmaTFLite(sa.ensure_local(sa.T5_REL), threads)
    decoder = sa.RungDecoder(sa.ensure_local(sa.dec_rel('same-l', 'w8a8')),
                             threads=threads, trim=sa.RUNG_TRIM['same-l'])
    model = None
    for index, (name, seed, seconds, prompt) in enumerate(TAKES, 1):
        ids, mask = tok(prompt)
        n = sa.valid_T_lat(seconds)
        x0, noise = p.make_noise(n, 8, seed)
        params = (n, t5(ids, mask), mask.astype(np.float32), seconds)
        if model is None:
            model = sa.make_dit_backend(
                sa.ensure_local(sa.dit_rel('medium', 'w8a8')), *params,
                threads, cfg=1., apg=1., null_hidden=None, null_mask=None,
                local_add_cond=None, batched=False)
        else:
            model.set_conditioning(*params)
        latent = p.sample(model, x0, noise, p.build_pingpong_schedule(8, 1.), None, None)
        sample = decoder.decode(latent)[0, :, :round(seconds * 44100)]
        if not np.isfinite(sample).all() or np.abs(sample).max() < .0001:
            raise ValueError(name)
        p.save_wav(str(target / (name + '.wav')), sample)
        print(f'{index}/{len(TAKES)} {name}', flush=True)


def master(raw, output):
    import numpy as np
    import soundfile as sf
    from scipy.signal import butter, resample_poly, sosfilt
    def crop(source, start, duration, cutoff, threshold):
        signal, rate = sf.read(raw / (source + '.wav'))
        if rate != 44100:
            raise ValueError(f"Unexpected sample rate: {rate}")
        x = signal.mean(axis=1)
        x = sosfilt(butter(2, cutoff, btype='highpass', fs=rate, output='sos'), x)
        x = resample_poly(x, 80, 147)[24 * start:]
        n = 24 * duration
        # Leave half a millisecond before the first transient to avoid clicks.
        gate = threshold * np.max(np.abs(x[:n]))
        first = int(np.flatnonzero(np.abs(x) >= gate)[0])
        lead = min(max(0, first - 12), max(0, len(x) - n))
        x = x[lead:lead + n]
        if len(x) != n or not np.isfinite(x).all():
            raise ValueError(f"Could not crop {source}")
        return x / np.max(np.abs(x))

    for name, (source, start, duration, cutoff, fade) in CUTS.items():
        # Close the gap before quiet transients without chopping off cloth
        # and gravel textures. Keep the court reflections in their own takes.
        live = source.endswith('-live') or source in ('aces', 'gravel', 'club-wood', 'rim', 'slam', 'rally-park', 'toss')
        x = crop(source, start, duration, cutoff, .11 if live else .026)
        x[:12] *= np.linspace(0, 1, 12)
        x[-24 * fade:] *= np.cos(np.linspace(0, np.pi * 0.5, 24 * fade)) ** 2
        x /= np.max(np.abs(x))
        if not live:
            x = np.tanh(.79 * x) / np.tanh(.79)
        sf.write(output / (name + '.wav'), .86 * x, 24000, subtype='PCM_16')

    # Eight bars of the 110 BPM performance. Overlap into the following
    # bar, placing the blend in the pickup before the kick. At the wrap
    # the final sample and the first are neighbors in the original take.
    from scipy.signal import resample
    music, rate = sf.read(raw / 'sea-band.wav')
    x = sosfilt(butter(2, 39, btype='highpass', fs=rate, output='sos'), music.mean(axis=1))
    x = resample_poly(x, 24000, rate)
    start, n, fade = round(24000 * 4.18), round(24000 * 32 * 60 / 110), 3600
    loop = x[start:start + n].copy()
    angle = np.linspace(0, np.pi / 2, fade)
    loop[:fade] = loop[:fade] * np.sin(angle) + x[start + n:start + n + fade] * np.cos(angle)
    # Encode whole 1024-byte mono IMA blocks so the decoder never plays
    # the encoder's final silence padding. Duration adjustment is <0.13%.
    loop = resample(loop, round(n / 2041) * 2041)
    sf.write(output / 'lobby.wav', .8 * loop / np.max(np.abs(loop)), 24000, subtype='IMA_ADPCM')


def build():
    from shutil import copyfile

    home = Path(os.environ.get('STABLE_AUDIO_TFLITE',
                               Path.home() / 'ai-tools/stable-audio-3/optimized/tflite'))
    py = os.environ.get('STABLE_AUDIO_PYTHON', home / '.venv/Scripts/python.exe')
    dest = Path(__file__).resolve().parent
    with tempfile.TemporaryDirectory(prefix='tennis-audio-') as folder:
        raw = Path(folder)
        output = raw / 'bank'
        output.mkdir()
        subprocess.run([py, Path(__file__).resolve(), '--render', raw], cwd=home,
                       env={**os.environ, 'HF_HUB_OFFLINE': '1'}, check=True)
        master(raw, output)
        for name in (*CUTS, 'lobby'):
            wav = name + '.wav'
            copyfile(output / wav, dest / wav)
    print(f'Wrote {len(CUTS)+1} files to {dest}')


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == '--render':
        generate(Path(sys.argv[2]))
    else:
        build()

