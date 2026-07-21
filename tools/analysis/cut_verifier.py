"""Cut verifier — machine QA over a rendered/cut video.

Two checks, ported from the clean-cut `verify_cut` discipline:

1. **A/V duration gate (always, deterministic).** ffprobe the video-stream vs
   the audio-stream duration; they must be within tolerance. verify-by-transcript
   budgets GROW along the timeline and mask an accumulating drift — the
   equal-duration check is the definitive one. No ASR, no network.

2. **Second-pass ghost/clip check (optional, needs a transcriber).** ASR the
   RENDER and inspect it: low-confidence tokens are "listen here" flags; when an
   `intended_words` list is supplied, diff render-vs-intended — EXTRA words are
   ghost speech (untranscribed false starts that rode along, e.g. "and it—"
   glued to a word tail), MISSING words are clipped/dropped. A transcript diff
   alone can't see a mistimed onset or an untranscribed false start; this pass can.

Run after any cut/render, before declaring it good. Every finding is a
"listen here": explain it or fix it.
"""

from __future__ import annotations

import difflib
import json
import re
import subprocess
import time
from pathlib import Path
from typing import Any, Optional

from tools.base_tool import (
    BaseTool,
    Determinism,
    ExecutionMode,
    ResourceProfile,
    ToolResult,
    ToolRuntime,
    ToolStability,
    ToolStatus,
    ToolTier,
)


def _stream_duration(path: Path, stream: str) -> Optional[float]:
    """Duration (s) of the first stream of a kind. `stream` is 'v:0' or 'a:0'."""
    try:
        out = subprocess.run(
            [
                "ffprobe", "-v", "error",
                "-select_streams", stream,
                "-show_entries", "stream=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(path),
            ],
            capture_output=True, text=True, timeout=60,
        )
        val = out.stdout.strip().splitlines()[0] if out.stdout.strip() else ""
        return float(val) if val and val != "N/A" else None
    except (subprocess.SubprocessError, ValueError, IndexError):
        return None


def _norm_tokens(words: list[str]) -> list[str]:
    """Lowercase, strip surrounding punctuation, drop empties."""
    out = []
    for w in words:
        t = re.sub(r"[^\w']+", "", str(w).lower())
        if t:
            out.append(t)
    return out


class CutVerifier(BaseTool):
    name = "cut_verifier"
    version = "0.1.0"
    tier = ToolTier.CORE
    capability = "analysis"
    provider = "local"
    stability = ToolStability.PRODUCTION
    execution_mode = ExecutionMode.SYNC
    determinism = Determinism.DETERMINISTIC
    runtime = ToolRuntime.LOCAL

    dependencies = ["binary:ffprobe"]
    install_instructions = (
        "Requires ffprobe on PATH (part of ffmpeg). The optional second-pass "
        "ghost/clip check additionally uses the 'transcriber' tool (run_asr=true)."
    )

    agent_skills = ["whisperx"]

    capabilities = ["verify_cut", "av_drift_gate", "ghost_speech_check"]
    best_for = [
        "catching audio/video drift after a cut or render (the definitive gate)",
        "catching ghost speech — untranscribed false starts that survive a cut",
        "catching clipped words at cut joins via a second ASR pass",
    ]
    not_good_for = [
        "authoring the cut itself (use silence_cutter / a recut skill)",
        "subjective pacing judgment (that is a human review)",
    ]

    input_schema = {
        "type": "object",
        "required": ["video_path"],
        "properties": {
            "video_path": {
                "type": "string",
                "description": "The rendered/cut video (or audio) to verify.",
            },
            "av_tolerance_s": {
                "type": "number",
                "default": 0.05,
                "description": (
                    "Max allowed |video_duration - audio_duration| in seconds. "
                    "Drift accumulates, so keep this tight (default 0.05)."
                ),
            },
            "run_asr": {
                "type": "boolean",
                "default": False,
                "description": (
                    "Run the second-pass ASR ghost/clip check via the transcriber "
                    "tool. Off by default (it costs an ASR call)."
                ),
            },
            "intended_words": {
                "type": "array",
                "items": {"type": "string"},
                "description": (
                    "The words the cut SHOULD contain (kept-transcript). When "
                    "provided with run_asr, the render is diffed against these: "
                    "EXTRA = ghost speech, MISSING = clipped."
                ),
            },
            "min_token_confidence": {
                "type": "number",
                "default": 0.4,
                "description": "Flag rendered ASR tokens below this confidence.",
            },
            "report_path": {
                "type": "string",
                "description": "Optional path to write a markdown verify report.",
            },
        },
    }

    resource_profile = ResourceProfile(
        cpu_cores=1, ram_mb=128, vram_mb=0, disk_mb=0, network_required=False
    )
    side_effects = []
    user_visible_verification = [
        "Read the verify report; treat every finding as 'listen here'",
    ]

    def get_status(self) -> ToolStatus:
        return ToolStatus.AVAILABLE

    def estimate_cost(self, inputs: dict[str, Any]) -> float:
        return 0.0

    def execute(self, inputs: dict[str, Any]) -> ToolResult:
        start = time.time()
        video = Path(inputs["video_path"])
        if not video.exists():
            return ToolResult(success=False, error=f"Video not found: {video}")

        tol = float(inputs.get("av_tolerance_s", 0.05))
        errors: list[str] = []
        warnings: list[str] = []
        info: list[str] = []

        # --- Check 1: A/V duration gate (always) ---
        v_dur = _stream_duration(video, "v:0")
        a_dur = _stream_duration(video, "a:0")
        av: dict[str, Any] = {"video_s": v_dur, "audio_s": a_dur, "drift_s": None}
        if a_dur is None:
            warnings.append("No audio stream found — A/V gate skipped.")
        elif v_dur is None:
            info.append("No video stream (audio-only input) — A/V gate skipped.")
        else:
            drift = round(abs(v_dur - a_dur), 4)
            av["drift_s"] = drift
            if drift > tol:
                errors.append(
                    f"A/V drift {drift}s exceeds tolerance {tol}s "
                    f"(video {v_dur}s vs audio {a_dur}s) — accumulating drift; re-time to true CFR."
                )
            else:
                info.append(f"A/V drift {drift}s within tolerance {tol}s.")

        # --- Check 2: second-pass ghost/clip (optional) ---
        asr: dict[str, Any] = {"ran": False}
        if inputs.get("run_asr"):
            rendered_words, asr_err = self._transcribe(video)
            if asr_err:
                warnings.append(f"ASR second pass unavailable: {asr_err}")
            else:
                asr["ran"] = True
                asr["rendered_token_count"] = len(rendered_words)
                min_conf = float(inputs.get("min_token_confidence", 0.4))
                low = [
                    w["text"] for w in rendered_words
                    if w.get("confidence") is not None and w["confidence"] < min_conf
                ]
                if low:
                    warnings.append(
                        f"{len(low)} low-confidence rendered token(s) "
                        f"(<{min_conf}): {', '.join(low[:8])} — listen here."
                    )
                intended = inputs.get("intended_words")
                if intended:
                    ghost, clipped = self._diff_tokens(
                        _norm_tokens(intended),
                        _norm_tokens([w["text"] for w in rendered_words]),
                    )
                    asr["ghost_words"] = ghost
                    asr["clipped_words"] = clipped
                    if ghost:
                        errors.append(
                            f"Ghost speech — {len(ghost)} EXTRA word(s) in the render "
                            f"not in the intended cut: {', '.join(ghost[:8])}."
                        )
                    if clipped:
                        errors.append(
                            f"Clipped/dropped — {len(clipped)} intended word(s) "
                            f"MISSING from the render: {', '.join(clipped[:8])}."
                        )
                    if not ghost and not clipped:
                        info.append("Render tokens match the intended cut (no ghosts/clips).")

        passed = len(errors) == 0
        data = {
            "passed": passed,
            "av": av,
            "asr": asr,
            "errors": errors,
            "warnings": warnings,
            "info": info,
            "error_count": len(errors),
            "warning_count": len(warnings),
        }

        report_path = inputs.get("report_path")
        if report_path:
            self._write_report(Path(report_path), video, data)
            data["report_path"] = str(report_path)

        elapsed = round(time.time() - start, 2)
        if not passed:
            return ToolResult(
                success=False,
                data=data,
                error="; ".join(errors[:3]),
                duration_seconds=elapsed,
            )
        return ToolResult(success=True, data=data, duration_seconds=elapsed)

    # ---- helpers ----

    @staticmethod
    def _transcribe(video: Path) -> tuple[list[dict], Optional[str]]:
        """Return (rendered_words, error). Each word: {text, start, end, confidence?}."""
        try:
            from tools.analysis.transcriber import Transcriber
        except Exception as e:  # noqa: BLE001
            return [], f"transcriber import failed: {e}"
        try:
            res = Transcriber().execute({"input_path": str(video), "word_timestamps": True})
        except Exception as e:  # noqa: BLE001
            return [], f"transcriber raised: {e}"
        if not getattr(res, "success", False):
            return [], getattr(res, "error", "transcription failed")
        raw = (res.data or {}).get("word_timestamps", []) or []
        words = []
        for w in raw:
            words.append({
                "text": w.get("text") or w.get("word") or "",
                "start": w.get("start"),
                "end": w.get("end"),
                "confidence": w.get("confidence", w.get("score")),
            })
        return words, None

    @staticmethod
    def _diff_tokens(intended: list[str], rendered: list[str]) -> tuple[list[str], list[str]]:
        """Align intended vs rendered; return (ghost=extra-in-render, clipped=missing-from-render)."""
        sm = difflib.SequenceMatcher(a=intended, b=rendered, autojunk=False)
        ghost: list[str] = []
        clipped: list[str] = []
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag in ("insert", "replace"):
                ghost.extend(rendered[j1:j2])
            if tag in ("delete", "replace"):
                clipped.extend(intended[i1:i2])
        return ghost, clipped

    @staticmethod
    def _write_report(path: Path, video: Path, data: dict) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        lines = [
            f"# Cut verify report — {video.name}",
            "",
            f"**Result:** {'PASS' if data['passed'] else 'FAIL'} "
            f"({data['error_count']} error(s), {data['warning_count']} warning(s))",
            "",
            "## A/V duration gate",
            f"- video: {data['av']['video_s']}s · audio: {data['av']['audio_s']}s · drift: {data['av']['drift_s']}s",
            "",
        ]
        if data["asr"].get("ran"):
            lines += ["## Second-pass ASR", f"- rendered tokens: {data['asr'].get('rendered_token_count')}"]
            if "ghost_words" in data["asr"]:
                lines.append(f"- ghost words: {data['asr']['ghost_words']}")
                lines.append(f"- clipped words: {data['asr']['clipped_words']}")
            lines.append("")
        for label, items in (("Errors", data["errors"]), ("Warnings", data["warnings"]), ("Info", data["info"])):
            if items:
                lines.append(f"## {label}")
                lines += [f"- {x}" for x in items]
                lines.append("")
        path.write_text("\n".join(lines), encoding="utf-8")
