import { useRef, useState } from 'react';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
type Status = 'idle' | 'working' | 'done' | 'error';
export default function App() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('یک فایل DWG انتخاب کنید.');
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [outputName, setOutputName] = useState('');
  async function convert(file?: File) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.dwg')) { setStatus('error'); setMessage('لطفاً فایل با پسوند DWG انتخاب کنید.'); return; }
    setFileName(file.name); setResult(null); setProgress(5); setStatus('working'); setMessage('در حال آماده‌سازی موتور تبدیل…');
    const worker = new Worker(new URL('./dwg.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (event: MessageEvent) => {
      const data = event.data;
      if (data.type === 'progress') { setProgress(data.value); setMessage(data.message); }
      if (data.type === 'success') {
        setResult(new Uint8Array(data.bytes));
        const name = file.name.replace(/\.dwg$/i, '') + '.dxf';
        setOutputName(name); setProgress(100); setStatus('done'); setMessage('تبدیل انجام شد. فایل خروجی را ذخیره کنید.'); worker.terminate();
      }
      if (data.type === 'error') { setStatus('error'); setMessage(data.message || 'تبدیل انجام نشد.'); worker.terminate(); }
    };
    worker.onerror = () => { setStatus('error'); setMessage('خطای اجرای موتور تبدیل.'); worker.terminate(); };
    const bytes = await file.arrayBuffer();
    worker.postMessage({ type: 'convert', fileName: file.name, bytes }, [bytes]);
  }
  async function save() {
    if (!result) return;
    try {
      const base64 = btoa(Array.from(result, b => String.fromCharCode(b)).join(''));
      const saved = await Filesystem.writeFile({ path: outputName, data: base64, directory: Directory.Documents, recursive: true });
      setMessage('فایل ذخیره شد: ' + saved.uri);
      try { await Share.share({ title: outputName, text: 'فایل DXF تبدیل‌شده', url: saved.uri }); } catch {}
    } catch { setMessage('ذخیره در پوشه Documents ممکن نشد؛ مجوزها یا فضای ذخیره‌سازی را بررسی کنید.'); }
  }
  function downloadInBrowser() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.slice().buffer as ArrayBuffer], { type: 'application/dxf' }));
    const a = document.createElement('a'); a.href = url; a.download = outputName; a.click(); URL.revokeObjectURL(url);
  }
  return <main className="app">
    <header><div className="mark">DWG</div><div><h1>DWG Converter Lab</h1><p>نسخه آزمایشی ۰۰۱ · تبدیل آفلاین</p></div></header>
    <section className="panel">
      <h2>تبدیل فایل نقشه</h2><p className="muted">فایل اصلی DWG دست‌نخورده می‌ماند و خروجی DXF جداگانه ساخته می‌شود.</p>
      <input ref={inputRef} type="file" accept=".dwg,application/acad" hidden onChange={e => convert(e.target.files?.[0])} />
      <button className="primary" onClick={() => inputRef.current?.click()}>انتخاب فایل DWG</button>
      {fileName && <div className="filename">فایل انتخاب‌شده: {fileName}</div>}
      <div className="progress"><div style={{width: `${progress}%`}} /></div><div className="status">{message}</div>
      {status === 'working' && <div className="muted">تا پایان تبدیل برنامه را نبندید.</div>}
      {status === 'done' && <button className="primary" onClick={save}>ذخیره فایل DXF</button>}
      {status === 'done' && <button className="secondary" onClick={downloadInBrowser}>دریافت خروجی</button>}
    </section>
    <footer>نمونه آزمایشی؛ صحت تبدیل انواع موجودیت‌های DWG و فایل‌های حجیم باید با نقشه‌های واقعی آزموده شود.</footer>
  </main>;
}