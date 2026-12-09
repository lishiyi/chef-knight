# BGM_IMPORT_SPEC.md — chef-knight

Reusable specification for replacing ANY of the 11 BGM tracks in `public/assets/audio/` using custom AI-generated audio (e.g., Google Flow / Lyria 3.5). Works for single-track or multi-track imports.

## 1. Supported `TARGET_KEY` Values & Role Rules

| `TARGET_KEY` | Target Loop Duration | MP3 Bitrate (32 kHz Stereo CBR) | `entryBeats` Policy |
| :--- | :--- | :--- | :--- |
| `kitchen` | `90–105s` | `80k` | 3–4 bar-aligned offsets (`>= 0`, `< beats`, `% 4 === 0`) |
| `fungal`, `seafood`, `jungle`, `candy`, `volcano`, `freezer`, `honey`, `starlight` | `65–85s` | `96k` | 3–4 bar-aligned offsets (`>= 0`, `< beats`, `% 4 === 0`) |
| `boss` | `55–70s` (strongest heroic chorus + climax) | `96k` | Omit `entryBeats` (always open on bar 1) |
| `urgent` | `12–20s` | `96k` | Omit `entryBeats` (always open on bar 1) |

## 2. Scope Guard
- **ONLY commit** to `main`:
  - `public/assets/audio/bgm_<TARGET_KEY>.mp3` (only for requested key(s))
  - `src/data/assets.ts` (only matching `BGM_TRACKS` entry/entries)
- **Zero raw audio in `main` history**: Never commit raw `.wav`/`.m4a`/`.flac`/source `.mp3` files or temp scripts to `main`.

## 3. Source Intake (Execute First on `main`)
First run `git checkout main && git pull --rebase origin main`. Then locate the raw audio into `/tmp/bgm_inbox/` using whichever source was provided:
1. **Temporary GitHub branch `audio-inbox` (Recommended — zero `main` history bloat)**:
   - Run `git fetch origin audio-inbox`.
   - List audio files (`.m4a`, `.wav`, `.mp3`, `.flac`) added on `origin/audio-inbox` relative to `main` (`git diff --name-only origin/main..origin/audio-inbox`).
   - Extract the matched file(s) directly to `/tmp/bgm_inbox/` via `git show "origin/audio-inbox:<path>" > "/tmp/bgm_inbox/<basename>"` (do NOT merge `audio-inbox` into `main`).
2. **Direct URL (e.g., GitHub Release asset for >25 MB WAV)**:
   - Download into `/tmp/bgm_inbox/` via `curl -fSL "<url>" -o "/tmp/bgm_inbox/source.<ext>"`.
3. **Fallback (`tmp_audio/` or untracked file on `main`)**:
   - Copy to `/tmp/bgm_inbox/` and remove the raw file from the working tree (`git rm -f` if tracked, `rm -rf` if untracked).
- If zero or ambiguous audio files are found for a requested `TARGET_KEY`, stop immediately and ask the user instead of guessing.

## 4. Seamless Loop & Mastering Pipeline (Python + `ffmpeg`)
Apply to each requested `TARGET_KEY`:
1. **Inspect & Trim**:
   - Probe duration/channels/sample rate via `ffprobe`; decode working PCM in `/tmp/bgm_inbox/`.
   - Skip quiet fade-in intros and trailing fade-out outros so loop energy stays consistent.
   - Detect true BPM and bar grid. Select a bar-aligned loop core (`beats >= 32`, `beats % 4 === 0`) within the Role Rules duration range (centered around `PREFERRED_WINDOW` if provided instead of `auto`), optimizing for high harmonic/timbral similarity between loop start and loop end.
2. **Zero-Click Equal-Power Tail Wrap-Around**:
   - Take `2.0–3.0s` (or 4 beats) immediately AFTER the loop end point and equal-power crossfade it onto `0.0s` of the loop so rhythm, harmony, and reverb tails wrap smoothly with zero audible click or volume dip.
3. **Loudness & Lean Mobile Encoding**:
   - Run 2-pass `ffmpeg` `loudnorm` to **-16 LUFS** (`I=-16:TP=-1.5:LRA=7`) so all tracks balance evenly under game SFX.
   - Encode to **32 kHz stereo CBR MP3** (`-ar 32000 -ac 2 -b:a <80k|96k>`) writing to `public/assets/audio/bgm_<TARGET_KEY>.mp3`.
   - Verify with `ffprobe` and file size check: MUST be strictly `< 1_150_000` bytes (under the `1_200_000` ceiling in `graphicsAudioPolish.test.ts`; if over, trim 16 beats or drop bitrate to `80k`).

## 5. Sync `src/data/assets.ts`
Update ONLY the replaced `BGM_TRACKS.<TARGET_KEY>` entry:
- `loopDurationSec`: exact trimmed musical loop duration in seconds (before MP3 frame padding).
- `beats`: exact bar-aligned integer (`>= 32`, `% 4 === 0`) such that `computeBgmHalfBeatSec(loopDurationSec, beats)` lies within `(0.05, 0.4]` sec.
- `entryBeats`: follow the Role Rules table above.

## 6. Cleanup, Verification & Delivery
1. Remove `/tmp/bgm_inbox` and any temporary scripts. Confirm `git status --short` shows ONLY `public/assets/audio/bgm_<TARGET_KEY>.mp3` and `src/data/assets.ts` (plus deleted raw file if fallback mode 3 was used).
2. Run locally:
   - `npx tsc --noEmit`
   - `npx biome check src/data/assets.ts`
   - `npm run test -- --reporter=dot`
3. Commit to `main` (`feat(audio): replace <TARGET_KEY> BGM with custom Lyria loop`) and `git push origin main`.
4. If the source came from the temporary `audio-inbox` branch, delete the remote branch after pushing `main`: `git push origin --delete audio-inbox`.
5. Report in <= 6 bullets: source window, BPM, `beats`, `loopDurationSec`, bitrate, file size (KB), measured LUFS, and confirmation that `audio-inbox` / temp files were cleaned up.
