import { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, Sparkles, Square, Trash2 } from 'lucide-react';

function formatDuration(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function VoiceRecorderInput({ label = 'Voice Input (Tamil / Tanglish / English)', onExtract, busy = false }) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Audio recording is not supported in this browser. Try a supported browser or device.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = preferred.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const ext = finalMime.includes('mp4') ? 'm4a' : finalMime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        setFile(new File([blob], `voice-doc-${Date.now()}.${ext}`, { type: finalMime }));
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };
      recorder.start();
      setFile(null);
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch (err) {
      setError(err.message || 'Microphone access denied.');
    }
  }

  function discardRecording() {
    setFile(null);
    setError('');
  }

  function stop() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  async function handleExtract() {
    if (!file) return;
    setError('');
    try {
      await onExtract(file);
    } catch (err) {
      setError(err.message || 'Voice extraction failed.');
    }
  }

  return (
    <section className={`voice-doc-box${recording ? ' is-recording' : ''}${file ? ' has-audio' : ''}`}>
      <div className="voice-doc-intro">
        <span className="voice-doc-icon"><AudioLines size={19} /></span>
        <div>
          <strong>{label}</strong>
          <p>Record the details naturally. You can review and correct extracted fields before saving.</p>
        </div>
        <span className="voice-doc-language-badge">Tamil · Tanglish · English</span>
      </div>

      <div className="voice-doc-recorder">
        <div className="voice-doc-waveform" aria-hidden="true">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((bar) => (
            <span className={`voice-doc-wave-bar voice-doc-wave-bar-${bar}`} key={bar} />
          ))}
        </div>
        <button
          type="button"
          className={`voice-doc-record-button${recording ? ' is-recording' : ''}`}
          onClick={recording ? stop : start}
          disabled={busy}
          aria-label={recording ? `Stop recording at ${formatDuration(seconds)}` : 'Start voice recording'}
        >
          {recording ? <Square size={20} fill="currentColor" /> : <Mic size={23} />}
        </button>
        <div className="voice-doc-recorder-status" role="status" aria-live="polite">
          <strong>{recording ? 'Recording in progress' : file ? 'Recording ready' : 'Ready when you are'}</strong>
          <span>{recording ? `Tap the button to stop · ${formatDuration(seconds)}` : 'Select the microphone and speak clearly'}</span>
        </div>
      </div>

      {file && (
        <div className="voice-doc-file">
          <span className="voice-doc-file-icon"><AudioLines size={17} /></span>
          <div className="voice-doc-file-details">
            <strong>Voice recording captured</strong>
            <span>{file.name} · {Math.max(1, Math.round(file.size / 1024))} KB</span>
          </div>
          <button
            type="button"
            className="btn btn-small voice-doc-discard"
            onClick={discardRecording}
            disabled={busy}
            aria-label="Discard recording"
          >
            <Trash2 size={14} />
            Discard
          </button>
          <button
            type="button"
            className="btn btn-primary voice-doc-extract"
            onClick={handleExtract}
            disabled={busy || recording}
          >
            <Sparkles size={15} />
            {busy ? 'Extracting...' : 'Extract details'}
          </button>
        </div>
      )}
      {error && <div className="alert alert-danger small-alert">{error}</div>}
    </section>
  );
}
