import { useRef, useState } from 'react';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

type Status = 'idle' | 'working' | 'done' | 'error';

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null);
  const progressTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [fileName, setFileName] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('یک فایل نقشه انتخاب کنید.');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [outputName, setOutputName] = useState('');

  function stopProgressTimer() {
    if (progressTimerRef.current !== null) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  }

  async function convert(file?: File) {
    if (!file) return;
    stopProgressTimer();
    if (!file.name.toLowerCase().endsWith('.dwg')) {
      setStatus('error');
      setMessage('فرمت فایل انتخاب‌شده پشتیبانی نمی‌شود.');
      return;
    }

    setFileName(file.name);
    setResult(null);
    setProgress(5);
    setStatus('working');
    setMessage('در حال آماده‌سازی نقشه…');
    progressTimerRef.current = setInterval(() => {
      setProgress(current => current < 84 ? Math.min(84, current + 1) : current);
    }, 550);

    const worker = new Worker(new URL('./dwg.worker.ts', import.meta.url), { type: 'module' });

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data;
      if (data.type === 'progress') {
        setProgress(current => Math.max(current, data.value));
        setMessage(data.message);
      }
      if (data.type === 'success') {
        stopProgressTimer();
        setResult(new Uint8Array(data.bytes));
        const name = file.name.replace(/\.dwg$/i, '') + '.dxf';
        setOutputName(name);
        setProgress(100);
        setStatus('done');
        setMessage('نقشه با موفقیت آماده شد.');
        worker.terminate();
      }
      if (data.type === 'error') {
        stopProgressTimer();
        setStatus('error');
        setMessage(data.message || 'آماده‌سازی نقشه انجام نشد.');
        worker.terminate();
      }
    };

    worker.onerror = () => {
      stopProgressTimer();
      setStatus('error');
      setMessage('در پردازش نقشه مشکلی رخ داد. لطفاً فایل دیگری را آزمایش کنید.');
      worker.terminate();
    };

    try {
      const bytes = await file.arrayBuffer();
      worker.postMessage({ type: 'convert', fileName: file.name, bytes }, [bytes]);
    } catch {
      stopProgressTimer();
      setStatus('error');
      setMessage('خواندن فایل انتخاب‌شده ممکن نشد.');
      worker.terminate();
    }
  }

  async function save() {
    if (!result) return;
    try {
      const base64 = btoa(Array.from(result, b => String.fromCharCode(b)).join(''));
      const saved = await Filesystem.writeFile({
        path: outputName,
        data: base64,
        directory: Directory.Documents,
        recursive: true
      });
      setMessage('نقشه ذخیره شد: ' + saved.uri);
      try {
        await Share.share({ title: 'نقشه آماده‌شده', text: 'فایل نقشه', url: saved.uri });
      } catch {}
    } catch {
      setMessage('ذخیره نقشه ممکن نشد؛ فضای ذخیره‌سازی را بررسی کنید.');
    }
  }

  function downloadInBrowser() {
    if (!result) return;
    const url = URL.createObjectURL(
      new Blob([result.slice().buffer as ArrayBuffer], { type: 'application/dxf' })
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = outputName;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="app">
      <header>
        <div className="mark">SP</div>
        <div>
          <h1>Surveying Pro</h1>
          <p>مدیریت و آماده‌سازی نقشه‌ها</p>
        </div>
      </header>

      <section className="panel">
        <h2>باز کردن نقشه</h2>
        <p className="muted">فایل نقشه خود را انتخاب کنید تا در محیط برنامه آماده شود.</p>
        <input
          ref={inputRef}
          type="file"
          accept=".dwg,application/acad"
          hidden
          onChange={e => convert(e.target.files?.[0])}
        />
        <button className="primary" onClick={() => inputRef.current?.click()}>
          انتخاب فایل نقشه
        </button>
        {fileName && <div className="filename">فایل انتخاب‌شده: {fileName}</div>}
        {status !== 'working' && <div className="status">{message}</div>}
        {status === 'done' && <button className="primary" onClick={save}>ذخیره نقشه</button>}
        {status === 'done' && <button className="secondary" onClick={downloadInBrowser}>دریافت نقشه</button>}
        {status === 'error' && <button className="secondary" onClick={() => inputRef.current?.click()}>انتخاب فایل دیگر</button>}
      </section>

      {status === 'working' && (
        <div className="progress-overlay" role="status" aria-live="polite">
          <div className="progress-card">
            <div className="bouncer" aria-hidden="true"><span /></div>
            <div className="progress-number">{progress}%</div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
            <div className="progress-message">{message}</div>
          </div>
        </div>
      )}

      <footer>Surveying Pro · ابزار آماده‌سازی نقشه</footer>
    </main>
  );
}
