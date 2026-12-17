import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Spracheingabe über die Web Speech API (Safari: webkitSpeechRecognition).
 * Nicht überall verfügbar – als Alternative bleibt immer das Mikrofon der iPhone-Tastatur.
 */

interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechAlternative;
}
interface SpeechResultEvent {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: SpeechResult };
}
interface SpeechErrorEvent {
  readonly error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: ((e: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechCtor = new () => SpeechRecognitionLike;

function getCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const speechSupported = () => getCtor() !== null;

const ERROR_TEXT: Record<string, string> = {
  'not-allowed': 'Mikrofon-Zugriff wurde nicht erlaubt. Erlaube ihn in den iPhone-Einstellungen (Safari → Mikrofon) oder nutze das Mikrofon auf der Tastatur.',
  'service-not-allowed': 'Spracherkennung ist hier nicht verfügbar (z. B. Siri/Diktieren deaktiviert). Nutze das Mikrofon auf der Tastatur.',
  'audio-capture': 'Kein Mikrofon gefunden.',
  network: 'Spracherkennung braucht eine Internetverbindung.',
  'language-not-supported': 'Deutsch wird von der Spracherkennung hier nicht unterstützt.',
};

/**
 * Hängt Gesprochenes an `base` an. `onText` bekommt laufend den Gesamttext (inkl. Zwischenergebnis).
 */
export function useSpeechInput(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = useCallback((base: string) => {
    const Ctor = getCtor();
    if (!Ctor) {
      setError('Spracheingabe wird von diesem Browser nicht unterstützt. Nutze das Mikrofon auf der Tastatur.');
      return;
    }
    recRef.current?.abort();
    setError('');
    const rec = new Ctor();
    rec.lang = 'de-DE';
    rec.continuous = true;
    rec.interimResults = true;
    const prefix = base.trim() ? `${base.trim()} ` : '';
    let finalText = '';
    rec.onresult = (e) => {
      let interim = '';
      finalText = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      onTextRef.current((prefix + finalText + interim).replace(/\s+/g, ' '));
    };
    rec.onerror = (e) => {
      if (e.error !== 'aborted' && e.error !== 'no-speech') setError(ERROR_TEXT[e.error] ?? `Spracheingabe-Fehler: ${e.error}`);
    };
    rec.onend = () => {
      setListening(false);
      if (recRef.current === rec) recRef.current = null;
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setError('Spracheingabe konnte nicht gestartet werden.');
    }
  }, []);

  useEffect(() => () => recRef.current?.abort(), []);

  return { listening, error, start, stop, supported: speechSupported() };
}
