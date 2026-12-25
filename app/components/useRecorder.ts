"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { blobToWav16k } from "@/lib/audio.ts";

export type RecorderPhase = "idle" | "recording" | "processing";

/**
 * Records from the microphone and hands back a small 16 kHz WAV. Stops by
 * itself after `maxSeconds`. `onWav` does the work with the recording (for
 * example sends it for understanding); `onProblem` is told if there is no
 * microphone or the recording cannot be read.
 */
export function useRecorder(maxSeconds: number, onWav: (wav: Blob) => Promise<void>, onProblem: (kind: "no-mic" | "failed") => void) {
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
    },
    [],
  );

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return onProblem("no-mic");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return onProblem("no-mic");
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream);
    recorder.current = rec;
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      if (timer.current) clearTimeout(timer.current);
      setPhase("processing");
      try {
        await onWav(await blobToWav16k(new Blob(chunks, { type: rec.mimeType })));
      } catch {
        onProblem("failed");
      } finally {
        setPhase("idle");
      }
    };
    rec.start();
    setPhase("recording");
    timer.current = setTimeout(() => rec.state === "recording" && rec.stop(), maxSeconds * 1000);
  }, [maxSeconds, onWav, onProblem]);

  const stop = useCallback(() => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }, []);

  return { phase, start, stop };
}
