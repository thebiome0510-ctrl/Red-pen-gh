import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import type { VoiceNoteData } from '../../types/redpen';
import { formatTimer } from '../../utils/markingLogic';

interface VoiceNotePlayerProps {
  voiceNote: VoiceNoteData;
}

const WAVEFORM_HEIGHTS = [
  38, 62, 48, 84, 70, 42, 92, 58, 76, 44, 88, 65, 50, 95, 72, 40, 82, 60, 52,
  86, 68, 45, 78, 56,
];

export function VoiceNotePlayer({ voiceNote }: VoiceNotePlayerProps) {
  const hasRealAudio = Boolean(voiceNote.audioDataUrl);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [durationSec, setDurationSec] = useState(Math.max(1, voiceNote.durationSec));
  const [showTranscript, setShowTranscript] = useState(true);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  useEffect(() => {
    setDurationSec(Math.max(1, voiceNote.durationSec));
    setElapsedSec(0);
    setIsPlaying(false);
    setPlaybackError(null);
    setShowTranscript(true);
  }, [voiceNote.audioDataUrl, voiceNote.durationSec]);

  // Real <audio> listeners when a recorded audioDataUrl is attached
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !hasRealAudio) return;

    const handleTimeUpdate = () => {
      setElapsedSec(Math.floor(audio.currentTime));
    };
    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationSec(Math.max(1, Math.round(audio.duration)));
      }
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setElapsedSec(durationSec);
    };
    const handlePause = () => setIsPlaying(false);
    const handlePlay = () => setIsPlaying(true);

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('play', handlePlay);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('play', handlePlay);
    };
  }, [hasRealAudio, durationSec]);

  // Only real <audio> playback is supported; if no audioDataUrl is attached, render transcript only.
  const progressRatio =
    durationSec > 0 ? Math.min(1, elapsedSec / durationSec) : 0;

  const handleTogglePlay = async () => {
    setPlaybackError(null);
    if (!hasRealAudio || !audioRef.current) return;
    const audio = audioRef.current;

    try {
      if (isPlaying) {
        audio.pause();
      } else {
        if (elapsedSec >= durationSec) {
          audio.currentTime = 0;
          setElapsedSec(0);
        }
        await audio.play();
      }
    } catch {
      setPlaybackError('Unable to play audio in this browser. Read the examiner summary below.');
      setIsPlaying(false);
    }
  };

  const handleRestart = async () => {
    setElapsedSec(0);
    if (!hasRealAudio || !audioRef.current) return;
    audioRef.current.currentTime = 0;
    try {
      await audioRef.current.play();
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeek = (nextSec: number) => {
    if (!hasRealAudio || !audioRef.current) return;
    const clamped = Math.max(0, Math.min(durationSec, nextSec));
    setElapsedSec(clamped);
    audioRef.current.currentTime = clamped;
  };

  return (
    <section
      aria-label="90-Second Examiner Voice Note"
      className="bg-[#0F172A] text-white rounded-2xl p-4 sm:p-5 border border-slate-800 space-y-3"
    >
      {hasRealAudio && (
        <audio ref={audioRef} src={voiceNote.audioDataUrl} preload="metadata" className="hidden" />
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white truncate">
            90s Examiner Voice Note
          </h3>
        </div>
        <span className="font-mono text-xs text-slate-200 tabular-nums shrink-0">
          {formatTimer(elapsedSec)} / {formatTimer(durationSec)}
        </span>
      </div>

      {hasRealAudio ? (
        <>
          {/* Prominent WhatsApp-style Play Button + Waveform Progress Bar */}
          <button
            type="button"
            onClick={() => void handleTogglePlay()}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-100"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                <span>Pause 90s Examiner Voice Note</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                <span>Play 90s Examiner Voice Note</span>
              </>
            )}
          </button>

          <div className="flex items-center gap-3">
            {/* Interactive Waveform Progress */}
            <div className="flex-1 min-w-0">
              <div
                role="slider"
                tabIndex={0}
                aria-label="Voice note playback progress"
                aria-valuemin={0}
                aria-valuemax={durationSec}
                aria-valuenow={elapsedSec}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  handleSeek(Math.round(ratio * durationSec));
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    handleSeek(elapsedSec + 5);
                  } else if (e.key === 'ArrowLeft') {
                    handleSeek(elapsedSec - 5);
                  }
                }}
                className="h-9 flex items-end gap-[3px] cursor-pointer py-1"
              >
                {WAVEFORM_HEIGHTS.map((heightPct, i) => {
                  const barRatio = (i + 1) / WAVEFORM_HEIGHTS.length;
                  const isPassed = barRatio <= progressRatio;
                  return (
                    <span
                      key={i}
                      style={{
                        height: `${heightPct}%`,
                        animationDelay: `${(i % 6) * 110}ms`,
                      }}
                      className={`flex-1 rounded-full transition-colors ${
                        isPlaying ? 'animate-voice-bar' : ''
                      } ${
                        isPassed
                          ? 'bg-emerald-400'
                          : isPlaying
                            ? 'bg-emerald-300/70'
                            : 'bg-white/25'
                      }`}
                    />
                  );
                })}
              </div>
              <p className="text-xs text-slate-300 mt-1 truncate">
                {voiceNote.examinerCode}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleRestart()}
              aria-label="Restart voice note"
              className="min-w-[44px] min-h-[44px] rounded-xl border border-white/15 text-slate-200 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 active:scale-[0.97] transition-transform duration-100"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </>
      ) : (
        <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-xs text-slate-200">
          Written examiner summary available below (audio recording not attached).
          <span className="block text-slate-300 mt-0.5 truncate">{voiceNote.examinerCode}</span>
        </div>
      )}

      {playbackError && (
        <p role="alert" className="text-xs text-amber-300 font-medium">
          {playbackError}
        </p>
      )}

      {/* Transcript Toggle */}
      <div className="pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={() => setShowTranscript((prev) => !prev)}
          aria-expanded={showTranscript}
          className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 transition-colors min-h-[36px]"
        >
          {showTranscript ? 'Hide key voice note summary' : 'Read key voice note summary'}
        </button>
        {showTranscript && (
          <p className="mt-1.5 text-xs sm:text-sm text-slate-200 leading-relaxed">
            {voiceNote.summaryTranscript}
          </p>
        )}
      </div>
    </section>
  );
}
