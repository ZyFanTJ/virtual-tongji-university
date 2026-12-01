"""Render the bundled OpenMSX MIDI with a small, deterministic instrumental palette."""
from pathlib import Path
from struct import unpack_from
import subprocess
import tempfile
import wave
import numpy as np

root = Path(__file__).resolve().parents[1] / "public/campus/audio"
data = (root / "relax-song.mid").read_bytes()
tracks, division = unpack_from(">HH", data, 10)
offset = 8 + int.from_bytes(data[4:8], "big")
events = []

def variable(data, cursor):
    value = 0
    while True:
        byte = data[cursor]
        cursor += 1
        value = (value << 7) | (byte & 127)
        if byte < 128:
            return value, cursor

for track in range(tracks):
    length = int.from_bytes(data[offset+4:offset+8], "big")
    buf = data[offset+8:offset+8+length]
    offset += 8 + length
    i = tick = status = 0
    while i < len(buf):
        delta, i = variable(buf, i)
        tick += delta
        if buf[i] >= 128:
            status = buf[i]
            i += 1
        if status == 255:
            kind = buf[i]
            size, i = variable(buf, i+1)
            if kind == 81:
                events.append((tick, 0, 0, int.from_bytes(buf[i:i+size], "big"), 0))
            i += size
        elif status in (240, 247):
            size, i = variable(buf, i)
            i += size
        else:
            kind, channel = status >> 4, status & 15
            count = 1 if kind in (12, 13) else 2
            events.append((tick, kind, channel, buf[i], buf[i+1] if count == 2 else 0))
            i += count

tempo, last_tick, seconds = 500000, 0, 0
active, notes = {}, []
programs, volumes = [0]*16, [1.0]*16
for tick, kind, channel, key, velocity in sorted(events, key=lambda e: e[0]):
    seconds += (tick-last_tick)*tempo/1e6/division
    last_tick = tick
    if kind == 0:
        tempo = key
    elif kind == 12:
        programs[channel] = key
    elif kind == 11 and key == 7:
        volumes[channel] = velocity/127
    elif kind in (8, 9):
        previous = active.pop((channel, key), None)
        if previous:
            notes.append((*previous, seconds, channel, key))
        if kind == 9 and velocity:
            active[channel, key] = (seconds, velocity/127*volumes[channel], programs[channel])

rate = 24000
audio = np.zeros(int((seconds+1)*rate), dtype=np.float32)
rng = np.random.default_rng(20)
for start, gain, program, end, channel, key in notes:
    duration = min(8, end-start)
    if duration <= 0:
        continue
    n = int((duration+.16)*rate)
    t = np.arange(n)/rate
    phase = 2*np.pi*440*2**((key-69)/12)*t
    if channel == 9:
        tone = (np.sin(phase*.55) if key in (35,36,41,43) else rng.uniform(-.5,.5,n))*np.exp(-t*27)*.28
    else:
        mellow = program//8 in (0,1,3,4)
        tone = (np.sin(phase)+.23*np.sin(2*phase)+(.10 if mellow else .18)*np.sin(3*phase))
        tone *= np.exp(-t*(1.8 if mellow else .65))
    envelope = np.minimum(1,t/.012)*np.exp(-np.maximum(0,t-duration)*32)
    at = int(start*rate)
    audio[at:at+n] += tone*gain*envelope
audio = np.tanh(audio*.43)
audio *= .88/max(.01,np.max(np.abs(audio)))
with tempfile.TemporaryDirectory() as temp:
    wav = str(Path(temp)/"score.wav")
    with wave.open(wav, "wb") as stream:
        stream.setparams((1,2,rate,0,"NONE","not compressed"))
        stream.writeframes((audio*32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg","-y","-loglevel","error","-i",wav,"-c:a","libvorbis","-q:a","2",str(root/"campus-music.ogg")],check=True)

