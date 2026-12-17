export function getShareableAppUrl(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (origin.includes('://ais-dev-')) {
    return origin.replace('://ais-dev-', '://ais-pre-');
  }
  return origin;
}

export async function downloadStandaloneApkHtml(filename = 'index.html'): Promise<void> {
  let res = await fetch('/SCAVENGER_Standalone_App.html');
  if (!res.ok) {
    res = await fetch('/ASCENT_PANOPTIC_Platform.html');
  }
  if (!res.ok) {
    throw new Error(`Could not fetch standalone platform HTML (HTTP ${res.status})`);
  }
  let html = await res.text();
  // Ensure exported standalone HTML never retains dev-proxy scripts such as _aistudio-iframe.js
  html = html.replace(/<script\b[^>]*\bsrc=["'][^"']*_aistudio-iframe\.js[^"']*["'][^>]*>\s*<\/script>/gi, '');
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadApkLauncherHtml(): void {
  void downloadStandaloneApkHtml('index.html');
}
