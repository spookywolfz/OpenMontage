# sfx_library — reusable, catalogued sound-effects library

The durable, cross-video SFX asset (the SFX counterpart to `music_library/`). Every video is one *draw* from this library; the library is what compounds. Override the location with the `SFX_LIBRARY_DIR` env var.

```
sfx_library/
├── catalog.json   # what EXISTS — the manifest the agent reuses from (id, file, category, tags, duration, loudness, source, prompt, used_in)
├── palette.json   # what it SHOULD contain — generic generation recipes for filling misses
└── clips/*.mp3    # loudness-normalized clips (~-20 LUFS) so per-cue gain_db is meaningful
```

**Library-first, always.** Before generating a new sound, search `catalog.json` for one that fits. Name/tag clips **generically** (`whoosh-soft`, `pop-reveal`, `ui-click`) so future videos reuse them — never per-video names.

**Adding a clip** (only for genuinely-missing sounds):
1. Generate from a `palette.json` recipe — ElevenLabs `sound-generation` (`duration_seconds` must be 0.5–30). See the `sound-effects` skill.
2. Normalize: `ffmpeg -i in.mp3 -af "loudnorm=I=-20:TP=-1.5:LRA=11" -ar 48000 clips/<id>.mp3`
3. Register it in `catalog.json` with generic tags.

Authoring guidance (word-synced cue planning, the `sfx-plan.json` schema, and how it maps to `audio_mixer`): **`skills/creative/sound-design.md` → "SFX-on-Word"**.
