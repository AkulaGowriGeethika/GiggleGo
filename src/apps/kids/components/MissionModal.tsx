import { FormEvent, useEffect, useState } from 'react';
import { Camera, CheckCircle2, Clock, Coins, Play, Pause, RotateCcw, Upload, Volume2, X } from 'lucide-react';
import { AgeGroup, Mission } from '../../../types/gigglego';
import { compressImageToDataUrl } from '../../../lib/photoUtils';

interface MissionModalProps {
  mission: Mission;
  ageGroup: AgeGroup;
  alreadySubmittedToday: boolean;
  onClose: () => void;
  onSubmit: (proofNote: string, photo: { dataUrl: string; mimeType: 'image/jpeg' | 'image/webp' } | null) => Promise<void>;
}

export function MissionModal({ mission, ageGroup, alreadySubmittedToday, onClose, onSubmit }: MissionModalProps) {
  const [proofNote, setProofNote] = useState('');
  const [photo, setPhoto] = useState<{ dataUrl: string; mimeType: 'image/jpeg' | 'image/webp' } | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [timerActive, setTimerActive] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(mission.estimatedMinutes * 60);

  useEffect(() => {
    if (!timerActive) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerActive]);

  const speakPrompt = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(mission.voicePrompt || mission.description);
    utter.rate = ageGroup === 'LITTLE_EXPLORERS' ? 0.92 : 1;
    utter.pitch = ageGroup === 'LITTLE_EXPLORERS' ? 1.08 : 1;
    window.speechSynthesis.speak(utter);
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhoto(compressed);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not load that photo.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (alreadySubmittedToday || submitting) return;
    if (mission.proofType === 'PHOTO' && !photo) {
      setPhotoError('Please add a photo of what you finished!');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(proofNote, photo);
    } finally {
      setSubmitting(false);
    }
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const isLittle = ageGroup === 'LITTLE_EXPLORERS';
  const isMaster = ageGroup === 'CHALLENGE_MASTERS';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-sm p-0 sm:p-4">
      <div
        className={`animate-pop w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl ${
          isMaster ? 'border border-slate-200' : ''
        }`}
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white/95 backdrop-blur px-6 py-5">
          <div>
            <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
              <span>{mission.category}</span>
              <span aria-hidden="true">·</span>
              <span>{mission.estimatedMinutes} min</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-700 font-semibold tabular-nums">
                <Coins className="h-3.5 w-3.5" />+{mission.rewardCoins}
              </span>
            </div>
            <h2 className={`font-display font-bold text-slate-900 mt-1 ${isLittle ? 'text-2xl' : 'text-xl'}`}>
              {mission.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if ('speechSynthesis' in window) window.speechSynthesis.cancel();
              onClose();
            }}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            aria-label="Close mission"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className={`text-slate-700 leading-relaxed ${isLittle ? 'text-base' : 'text-sm'}`}>
            {mission.description}
          </p>

          {/* Voice instruction helper (highlighted for Little Explorers) */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={speakPrompt}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                isLittle
                  ? 'bg-amber-400 text-amber-950 hover:bg-amber-500'
                  : 'border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Volume2 className="h-4 w-4" />
              {isLittle ? 'Read it to me!' : 'Listen to instructions'}
            </button>

            <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5">
              <Clock className="h-4 w-4 text-slate-600" />
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                {mins}:{secs}
              </span>
              <button
                type="button"
                onClick={() => setTimerActive((v) => !v)}
                className="p-1.5 rounded-lg bg-white text-slate-800 hover:bg-slate-50 shadow-sm"
                aria-label={timerActive ? 'Pause timer' : 'Start timer'}
              >
                {timerActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerActive(false);
                  setSecondsLeft(mission.estimatedMinutes * 60);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900"
                aria-label="Reset timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {alreadySubmittedToday ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-emerald-950 text-sm">Already sent for today</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Your grown-up will check it and send your GiggleCoins soon. Try another mission!
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mission.proofType === 'PHOTO' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-2">
                    {isLittle ? 'Snap a picture of what you made!' : 'Upload private photo proof'}
                  </label>
                  <p className="text-xs text-slate-500 mb-2.5">
                    Only your parent can see this photo. It stays private.
                  </p>
                  {photo ? (
                    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                      <img src={photo.dataUrl} alt="Proof preview" className="w-full max-h-56 object-cover" />
                      <button
                        type="button"
                        onClick={() => setPhoto(null)}
                        className="absolute top-2 right-2 rounded-full bg-slate-900/75 p-1.5 text-white hover:bg-slate-900"
                        aria-label="Remove photo"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 py-8 px-4 text-center hover:border-teal-500 hover:bg-teal-50/40 transition-colors">
                      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm text-teal-700">
                        <Camera className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                        <Upload className="h-3.5 w-3.5" /> Choose or take a photo
                      </span>
                      <span className="text-xs text-slate-500">Saved privately for parent approval</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        onChange={(e) => void handleFileChange(e.target.files?.[0])}
                      />
                    </label>
                  )}
                  {photoError && <p className="mt-2 text-xs font-medium text-rose-600">{photoError}</p>}
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  {mission.proofType === 'REFLECTION'
                    ? 'What did you learn or enjoy?'
                    : mission.proofType === 'PARENT_CONFIRM'
                      ? 'Add a quick note for your parent (optional)'
                      : 'Tell your parent about your creation (optional)'}
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  required={mission.proofType === 'REFLECTION'}
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder={
                    isLittle
                      ? 'I had so much fun!'
                      : 'Share one quick sentence about finishing this activity.'
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full rounded-2xl py-3.5 px-5 text-sm font-bold text-white transition-colors disabled:opacity-50 ${
                  isLittle
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-base'
                    : isMaster
                      ? 'bg-slate-900 hover:bg-slate-800'
                      : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {submitting
                  ? 'Sending to your parent...'
                  : mission.proofType === 'PARENT_CONFIRM'
                    ? 'Ask parent to confirm'
                    : 'Send proof for approval'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
