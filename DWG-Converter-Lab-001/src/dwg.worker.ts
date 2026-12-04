/// <reference lib="webworker" />
declare const self: DedicatedWorkerGlobalScope;
type Runtime = {
  FS: { writeFile(path: string, data: Uint8Array): void; readFile(path: string): Uint8Array; unlink(path: string): void };
  callMain?: (args: string[]) => number;
  dwg_write_dxf?: (input: string, output: string) => number;
};
self.onmessage = async (event: MessageEvent) => {
  if (event.data?.type !== 'convert') return;
  const { bytes } = event.data as { fileName: string; bytes: ArrayBuffer };
  const inputPath = '/input.dwg', outputPath = '/output.dxf';
  try {
    self.postMessage({ type: 'progress', value: 15, message: 'بارگذاری موتور LibreDWG…' });
    const moduleUrl = new URL('/wasm/libredwg-web.js', self.location.origin).href;
    const factory = (await import(/* @vite-ignore */ moduleUrl)).default;
    const runtime = await factory() as Runtime;
    self.postMessage({ type: 'progress', value: 45, message: 'در حال تبدیل DWG به DXF…' });
    runtime.FS.writeFile(inputPath, new Uint8Array(bytes));
    let code = 0;
    if (runtime.dwg_write_dxf) code = runtime.dwg_write_dxf(inputPath, outputPath);
    else if (runtime.callMain) code = runtime.callMain(['-o', outputPath, inputPath]);
    else throw new Error('تابع تبدیل در نسخه موتور بارگذاری‌شده پیدا نشد.');
    if (code !== 0) throw new Error('موتور LibreDWG کد خطا برگرداند: ' + code);
    const output = runtime.FS.readFile(outputPath);
    const dxf = new TextDecoder().decode(output);
    if (!dxf.includes('SECTION') || !dxf.trimEnd().endsWith('EOF')) throw new Error('فایل DXF خروجی ناقص یا نامعتبر است.');
    self.postMessage({ type: 'progress', value: 90, message: 'بررسی ساختار فایل خروجی…' });
    const transferable = output.slice().buffer;
    self.postMessage({ type: 'success', bytes: transferable }, [transferable]);
  } catch (error) {
    self.postMessage({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
export {};