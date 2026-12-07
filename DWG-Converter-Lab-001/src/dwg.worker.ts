/// <reference lib="webworker" />
declare const self: DedicatedWorkerGlobalScope;

type Runtime = {
  FS: {
    writeFile(path: string, data: Uint8Array): void;
    readFile(path: string): Uint8Array;
    unlink(path: string): void;
    analyzePath(path: string, dontResolveLastLink?: boolean): { exists: boolean };
  };
  dwg_write_dxf?: (input: string, output: string) => number;
  HEAPU8?: Uint8Array;
};

function hasAsciiAtStart(bytes: Uint8Array, value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    if (bytes[i] !== value.charCodeAt(i)) return false;
  }
  return true;
}

function hasAsciiAtEnd(bytes: Uint8Array, value: string): boolean {
  let end = bytes.length;
  while (end > 0 && (bytes[end - 1] === 10 || bytes[end - 1] === 13 || bytes[end - 1] === 32 || bytes[end - 1] === 9)) end--;
  const start = end - value.length;
  if (start < 0) return false;
  for (let i = 0; i < value.length; i++) {
    if (bytes[start + i] !== value.charCodeAt(i)) return false;
  }
  return true;
}

self.onmessage = async (event: MessageEvent) => {
  if (event.data?.type !== 'convert') return;

  const { bytes } = event.data as { fileName: string; bytes: ArrayBuffer };
  const inputPath = '/input.dwg';
  const outputPath = '/output.dxf';
  let runtime: Runtime | undefined;

  try {
    if (!(bytes instanceof ArrayBuffer) || bytes.byteLength < 16) {
      throw new Error('فایل انتخاب‌شده خالی یا ناقص است.');
    }

    self.postMessage({ type: 'progress', value: 12, message: 'در حال بارگذاری ابزار نقشه…' });
    const moduleUrl = new URL('/wasm/libredwg-web.js', self.location.origin).href;
    const factory = (await import(/* @vite-ignore */ moduleUrl)).default;
    runtime = await factory() as Runtime;

    self.postMessage({ type: 'progress', value: 32, message: 'در حال خواندن اطلاعات نقشه…' });
    runtime.FS.writeFile(inputPath, new Uint8Array(bytes));

    if (typeof runtime.dwg_write_dxf !== 'function') {
      throw new Error('موتور پردازش نقشه به‌درستی بارگذاری نشده است.');
    }

    self.postMessage({ type: 'progress', value: 55, message: 'در حال پردازش اجزای نقشه…' });
    const code = runtime.dwg_write_dxf(inputPath, outputPath);
    if (code !== 0) {
      if (code === 8192) {
        throw new Error('حافظه کافی برای پردازش این نقشه وجود ندارد. نسخه موتور باید با ظرفیت حافظه بیشتر ساخته شود.');
      }
      throw new Error('پردازش نقشه با خطای داخلی موتور متوقف شد (کد ' + code + ').');
    }

    self.postMessage({ type: 'progress', value: 88, message: 'در حال بررسی و نهایی‌سازی نقشه…' });
    const output = runtime.FS.readFile(outputPath);
    if (!output || output.length < 16 ||
        !hasAsciiAtStart(output, '  0') ||
        !hasAsciiAtEnd(output, 'EOF')) {
      throw new Error('اطلاعات نقشه خروجی ناقص است و نمی‌توان آن را باز کرد.');
    }

    // FS.readFile already returns an owned Uint8Array; transfer its backing buffer
    // instead of duplicating a potentially very large DXF output in memory.
    const transferable = output.buffer as ArrayBuffer;
    self.postMessage({ type: 'success', bytes: transferable }, [transferable]);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const memoryTrap = /memory access out of bounds|out of memory|oom|wasm memory/i.test(detail);
    const message = memoryTrap
      ? 'حافظه موتور برای پردازش این نقشه کافی نیست. باید موتور WebAssembly با حافظه اولیه بزرگ‌تر بازسازی شود؛ فایل اصلی دست‌نخورده است.'
      : detail || 'آماده‌سازی نقشه انجام نشد.';
    self.postMessage({ type: 'error', message });
  } finally {
    try {
      if (runtime?.FS?.analyzePath(inputPath, false).exists) runtime.FS.unlink(inputPath);
      if (runtime?.FS?.analyzePath(outputPath, false).exists) runtime.FS.unlink(outputPath);
    } catch {}
  }
};

export {};
