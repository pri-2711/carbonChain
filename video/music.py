"""Original background music, synthesised from scratch (no samples, no third-party material)."""
import wave
from pathlib import Path
import numpy as np

RATE, LENGTH = 48000, 88.0
BPM = 84
BEAT = 60 / BPM
rng = np.random.default_rng(7)
mix = np.zeros((int(RATE * (LENGTH + 4)), 2))

def hz(midi):
    return 440 * 2 ** ((midi - 69) / 12)

def add(start, signal, pan=0.0, gain=1.0):
    i = int(start * RATE)
    j = min(len(mix), i + len(signal))
    mix[i:j, 0] += signal[: j - i] * gain * np.sqrt((1 - pan) / 2)
    mix[i:j, 1] += signal[: j - i] * gain * np.sqrt((1 + pan) / 2)

def pad(note, length):
    t = np.arange(int(RATE * length)) / RATE
    tone = sum(np.sin(2 * np.pi * hz(note) * (1 + d) * t) for d in (-0.003, 0, 0.003))
    tone += 0.25 * np.sin(4 * np.pi * hz(note) * t)
    return tone * np.minimum(t / 1.2, 1) * np.minimum((length - t) / 1.4, 1)

def pluck(note):
    t = np.arange(int(RATE * 1.4)) / RATE
    tone = np.sin(2 * np.pi * hz(note) * t) + 0.3 * np.sin(4 * np.pi * hz(note) * t) * np.exp(-t * 6)
    return tone * np.minimum(t / 0.008, 1) * np.exp(-t * 4.2)

def kick():
    t = np.arange(int(RATE * 0.35)) / RATE
    return np.sin(2 * np.pi * (48 * t + 40 * (1 - np.exp(-t * 30)) / 30)) * np.exp(-t * 11)

# Cmaj7, Am7, Fmaj7, Gsus: warm and hopeful. Two bars each.
CHORDS = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 60, 62]]
PATTERN = [0, 2, 1, 3, 2, 1, 3, 2]
bar = 4 * BEAT
for n in range(int(np.ceil(LENGTH / (2 * bar)))):
    chord, start = CHORDS[n % 4], n * 2 * bar
    for k, note in enumerate(chord):
        add(start, pad(note, 2 * bar + 1.2), pan=(k - 1.5) * 0.3, gain=0.05)
    add(start, pad(chord[0] - 12, 2 * bar + 0.8), gain=0.07)
    for step in range(16):
        at = start + step * BEAT / 2
        if 8 <= at < 80:  # arpeggio joins after the introduction
            add(at, pluck(chord[PATTERN[step % 8]] + 12), pan=0.35 * (-1) ** step, gain=0.07 if step % 4 == 0 else 0.045)
    for beat in range(8):
        at = start + beat * BEAT
        if 16 <= at < 78 and beat % 2 == 0:
            add(at, kick(), gain=0.16)
        if 30 <= at < 78:
            hat = rng.standard_normal(int(RATE * 0.05))
            hat = np.diff(hat, prepend=0) * np.exp(-np.arange(len(hat)) / (RATE * 0.008))
            add(at + BEAT / 2, hat, pan=0.2, gain=0.012)

# A short bell at each scene change.
for at in (0.4, 8, 16, 30, 45, 65, 78):
    for note, delay in ((84, 0), (91, 0.12)):
        add(at + delay, pluck(note), gain=0.05)

mix = mix[: int(RATE * LENGTH)]
t = np.arange(len(mix)) / RATE
mix *= (np.minimum(t / 1.5, 1) * np.minimum((LENGTH - t) / 4, 1))[:, None]
mix *= 0.8 / np.abs(mix).max()
out = Path(__file__).parent / "assets" / "music.wav"
with wave.open(str(out), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(RATE)
    w.writeframes((mix * 32767).astype("<i2").tobytes())
print("wrote", out)
