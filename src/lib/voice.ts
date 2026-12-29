import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface UseVoiceInputOptions {
  onTranscript: (text: string, isFinal: boolean) => void;
}

export function useVoiceInput({ onTranscript }: UseVoiceInputOptions) {
  const [supported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [listening, setListening] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callbackRef = useRef(onTranscript);
  callbackRef.current = onTranscript;

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, []);

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setHint('当前环境不支持网页直录，请点输入框并用 iPhone 键盘右下角 🎙️ 麦克风听写');
      return;
    }

    setHint(null);
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    rec.lang = 'zh-CN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setListening(true);
      setHint('正在聆听，请直接说（例如：喝了50毫升水）...');
    };

    rec.onresult = (event) => {
      let full = '';
      let isFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        full += res[0]?.transcript ?? '';
        if (res.isFinal) isFinal = true;
      }
      const cleaned = full.trim().replace(/[。，！？.,!?]+$/g, '');
      if (cleaned) {
        callbackRef.current(cleaned, isFinal);
      }
    };

    rec.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setHint('未获得麦克风权限，请在 Safari/系统设置允许麦克风，或直接用 iPhone 键盘 🎙️ 听写');
      } else if (event.error === 'no-speech') {
        setHint('没听清，请靠近麦克风再试一次');
      } else {
        setHint('语音识别中断，可直接用 iPhone 键盘右下角 🎙️ 听写');
      }
    };

    rec.onend = () => {
      setListening(false);
      setHint((prev) => (prev?.startsWith('正在聆听') ? null : prev));
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setListening(false);
      setHint('无法启动网页语音，请直接点输入框用 iPhone 键盘 🎙️ 听写');
    }
  }, []);

  const toggle = useCallback(() => {
    if (listening) stop();
    else start();
  }, [listening, start, stop]);

  const clearHint = useCallback(() => setHint(null), []);

  return { supported, listening, hint, start, stop, toggle, clearHint };
}
