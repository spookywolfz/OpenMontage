# Sound Design for Video Production

> Sources: W3C accessibility standards, BBC audio guidelines, YouTube/TikTok platform specs,
> Sweetwater mastering guides, ElevenLabs documentation, Boris FX, HookSounds, Artlist

## Quick Reference Card

```
DIALOGUE:       -12 dB peak  |  -16 to -14 LUFS integrated
MUSIC BED:      -30 to -20 dB (18-20 dB below dialogue)
SFX:            -18 to -12 dB (6 dB below dialogue minimum)
WHOOSH TIMING:  Start 10-20ms before visual, duration 400-500ms
MUSIC BPM:      Calm 60-80 | Standard 90-110 | Upbeat 120-140
TRUE PEAK:      Never exceed -1.5 dBTP
VOICE EQ:       HPF 80Hz, cut 500Hz, boost 2-5kHz, cut 6-8kHz
VOICE COMP:     3:1 ratio, 1-5ms attack, 10-20ms release
TARGET LUFS:    -14 LUFS (YouTube/TikTok/IG) | -16 LUFS (podcasts)
```

## Audio Ducking Levels

| Element | Peak Level | Notes |
|---------|-----------|-------|
| Dialogue / Narration | -6 dB to -12 dB | Primary element |
| Background music (during speech) | -18 dB to -20 dB | 18-20 dB below dialogue |
| Sound effects | -12 dB to -18 dB | Between dialogue and music |
| Final mix | -10 dB to -20 dB | Never exceed 0 dB |

**Ducking rules:**
- W3C accessibility: music must be **20 dB lower** than foreground speech
- BBC guideline: lower music by an additional **4 dB** from where you think it sounds right
- Duck music **6-12 dB** when narration is active; for complex educational topics, duck up to **22 dB**
- EQ trick: cut **2-4 kHz** on background music to make room for speech clarity
- When testing, adjust in **1 dB increments** from a -20 dB baseline upward

## Music Selection by Content Type

| Content Type | BPM Range | Mood |
|-------------|-----------|------|
| Calm explainer / tutorial | 60-80 | Contemplative, focused, trust-building |
| Corporate / testimonial | 60-100 | Professional, calm, credible |
| Standard explainer / educational | 90-110 | Steady, engaging, not distracting |
| Upbeat explainer / promo | 110-130 | Enthusiastic, approachable |
| High-energy / product demo | 120-140 | Exciting, urgent, dynamic |
| Action / fast-paced | 140-200 | Adrenaline, intensity |

**Genre recommendations for explainers:**
- Lo-fi (steady, non-distracting, modern feel)
- Ambient (atmospheric, stays in background)
- Light acoustic guitar instrumentals (warm, approachable)
- Contemporary pop instrumentals (upbeat, familiar)
- Inspiring soundtrack / cinematic light (builds emotion without overwhelming)

**Key rules:**
- Always use **instrumental** tracks when voiceover is present — lyrics compete with narration
- Choose dynamically **even** tracks — avoid dramatic crescendos or beat drops
- Match energy to the learning context: upbeat for "exciting new concept," gentle for serious topics

## Sound Effects (SFX) Placement

### SFX Categories for Explainer Videos

| SFX Type | Use Case | Duration | Level |
|----------|----------|----------|-------|
| Whoosh / Swish | Scene transitions, slide changes | 400-500ms | -18 to -12 dB |
| Pop / Pluck | Text appearing, bullet points | <200ms | -15 to -12 dB |
| Click / Tap | UI interactions, button presses | <100ms | -20 to -15 dB |
| Riser / Swell | Building to a reveal or key point | 1-3s | -18 to -12 dB |
| Impact / Hit | Key reveal, important stat | <300ms | -12 to -6 dB |
| Subtle whoosh | Element sliding in/out | 200-400ms | -20 to -15 dB |

### Timing rules
- Start whoosh **10-20ms before** the visual transition (brain processes audio faster)
- Peak of whoosh energy should coincide with the **moment of greatest visual change**
- Fine-tune in **1-frame increments** for sync
- When stacking whooshes, keep them in different frequency bands

## Platform Loudness Targets (2025)

| Platform | Integrated LUFS | True Peak | Notes |
|----------|----------------|-----------|-------|
| YouTube | -14 LUFS | -1.5 dBTP | Normalizes down, not up |
| YouTube Shorts | -14 LUFS | -1.5 dBTP | Same as long-form |
| TikTok | -14 LUFS | -1 dBTP | Prioritize 2-4 kHz for phone speakers |
| Instagram Reels | -14 LUFS | -1 dBTP | Same mobile optimization |
| Spotify | -14 LUFS | -2 dBTP | Stricter true peak |
| Apple Podcasts | -16 LUFS | -1 dBTP | More headroom for speech |

### Content-type LUFS

| Content Type | Integrated LUFS | Dynamic Range |
|-------------|----------------|---------------|
| Dialogue-heavy / educational | -16 to -14 LUFS | 6-12 dB |
| Music videos | -14 to -12 LUFS | 6-10 dB |
| Gaming content | -14 to -12 LUFS | 8-12 dB |

### Technical specs
- Sample rate: **48 kHz** preferred
- Bit depth: **24-bit** preferred
- Bitrate: **192 kbps** minimum
- Noise floor: below **-60 dB**
- Headroom: at least **-6 dB** in the final mix

## AI TTS (ElevenLabs) Mixing

### Processing Chain

1. **High-pass filter:** 80-100 Hz (24 dB/oct slope) — removes rumble and low-frequency TTS artifacts
2. **EQ:**
   - Cut ~500 Hz: removes muddiness/boxy quality
   - Boost 2-5 kHz (+2-3 dB): adds presence and clarity
   - Cut 6-8 kHz (gentle): reduces sibilance/harshness common in AI voices
   - Optional: boost 120-250 Hz for thinner AI voices
3. **Compression:**
   - Ratio: **3:1** (range 2:1 to 4:1)
   - Attack: **1-5 ms**
   - Release: **10-20 ms** (increase to 30ms if pumping)
   - Threshold: **-26 dB** (target -4 to -6 dB gain reduction)
   - Output gain: **+6 dB**
4. **De-esser:** target **6-8 kHz** if sibilance remains
5. **Limiter:** ceiling at **-1.5 dBTP**

### AI-specific tips
- AI TTS has inconsistent dynamics — compression is more important than for human speech
- ElevenLabs may have subtle artifacts in 4-6 kHz; use narrow notch cut if detected
- Sidechain background music to voiceover track for automatic ducking
- Cut 2-4 kHz on the music bed to clear the "intelligibility band" for voice
- Always test on phone speakers — if voice disappears, boost 2-4 kHz more aggressively

## SFX-on-Word: authoring a synced cue sheet

The tables above are the *levels*; this is the *process*. SFX that land on the exact word/frame read as intentional; SFX sprinkled "near" a beat read as amateur. Author a declarative **`sfx-plan.json`** (the source of truth), sourced **library-first** from `sfx_library/`, mixed via the existing `audio_mixer` — with a hard **user-audit gate** before mixing. Ported from the `suggest-sfx` discipline; uses OpenMontage's own tools (no new mixer/generator).

### Inputs (read every session)
- **This section's level/timing tables** — the SFX taste contract (subtle, felt-not-heard, always under the voice; -18 to -12 dB; whoosh starts 10–20 ms early).
- **A word-level transcript** (ms timings) — from `transcriber`/`speech-to-text`. Sync cues to the exact word (a pop on "boom", a click on "select").
- **The visual beats** — the scene/shot timings (e.g. a `WebScreencast` click frame, a reveal). Convert a shot-local frame to master seconds: `at_s = shot_start_s + local_frame / fps`. Don't guess — the cue must land on the exact frame the thing happens.
- **`sfx_library/catalog.json`** — the clips you reuse from and grow.

### Workflow
1. **Read** the tables + transcript + visual beats + catalog. Pull exact cue times.
2. **Propose cues — function-first.** For each candidate beat ask what it needs: **motion** (whoosh) · **tension** (riser) · **emphasis** (impact/pop) · **snap** (click). Score key transitions, reveals, and tasteful click-sequences (a 3–4-click sequence = ONE gesture). Mark deniable texture `"optional": true`.
3. **Layer the 2–3 biggest moments only** (build-and-drop): two events at the same/adjacent `at_s` that sum — `riser → impact` on a scripted reveal, `whoosh → pop` so a cut stands out.
4. **Library-first sourcing.** For each distinct sound, reuse a `catalog.json` clip if one fits. For a genuine miss: add a generic recipe to `sfx_library/palette.json`, generate (ElevenLabs `sound-generation`, `duration_seconds` 0.5–30, see the `sound-effects` skill), normalize (`loudnorm=I=-20:TP=-1.5`), register in `catalog.json`. Name/tag GENERICALLY so the next video reuses it.
5. **Author `sfx-plan.json`** (schema below), one event per cue, `at_s` on the master timeline.
6. **USER-AUDIT GATE (hard).** Present the resolved cue sheet and get approval/notes BEFORE mixing — same gate as any asset stage.
7. **Mix** via `audio_mixer` (below), audition, iterate on notes.

### `sfx-plan.json` schema
```jsonc
{
  "project": "my-video",
  "fps": 30,
  "cues": [
    { "at_s": 4.20, "clip": "whoosh-soft", "gain_db": -14, "fade_in_s": 0.0, "fade_out_s": 0.10,
      "reason": "cut from intro to dashboard", "word": "watch" },
    { "at_s": 7.35, "clip": "ui-click",    "gain_db": -16, "reason": "cursor clicks Products", "word": "products" },
    { "at_s": 9.10, "clip": "riser-short", "gain_db": -15, "reason": "build into the reveal (layer A)" },
    { "at_s": 9.70, "clip": "impact-soft", "gain_db": -11, "reason": "the reveal lands (layer B)", "optional": false }
  ]
}
```

### Mapping to `audio_mixer` (no new tool)
The mixer's `mix` operation already takes timed SFX tracks — translate each cue to a track and mix over the narration (+music) so ducking applies:
```jsonc
{ "operation": "mix", "normalize": true, "loudnorm_target": -14,   // -14 LUFS for YouTube/TikTok/IG
  "ducking": { "enabled": true, "music_volume_during_speech": 0.15 },
  "tracks": [
    { "path": "narration.wav", "role": "speech", "volume": 1.0 },
    { "path": "music.mp3",     "role": "music",  "volume": 0.20 },
    // one per cue: role "sfx", start_seconds = at_s, volume = 10^(gain_db/20)
    { "path": "sfx_library/clips/whoosh-soft.mp3", "role": "sfx", "start_seconds": 4.20, "volume": 0.200, "fade_out_seconds": 0.10 },
    { "path": "sfx_library/clips/ui-click.mp3",    "role": "sfx", "start_seconds": 7.35, "volume": 0.158 }
  ] }
```
**`gain_db` → `volume` (linear):** `volume = 10^(gain_db/20)` (e.g. -12 dB → 0.25, -14 → 0.20, -16 → 0.158). Because clips are pre-normalized to ~-20 LUFS, these gains are perceptually consistent across the library. QA: audition the mix and confirm every cue lands on its word and sits under the voice.

## Applying to OpenMontage

When the **audio_mixer** tool is used in the compose stage:

1. Set narration as primary track, music as secondary
2. Apply ducking: music -18 to -20 dB below narration during speech
3. Select music BPM from the table above based on the playbook mood
4. Place SFX at transition points with 10-20ms audio lead
5. Target -14 LUFS integrated for YouTube output
6. Keep true peak below -1.5 dBTP
7. For AI TTS narration, apply the processing chain above before mixing
8. Test the final mix on phone speakers — most viewers watch on mobile
