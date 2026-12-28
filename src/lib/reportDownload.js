function downloadUrl(filename, url) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

export function savePoster(png) {
  downloadUrl('political-report.png', png);
}

export function download(filename, data) {
  const json = filename.endsWith('.json');
  const file = new Blob([json ? JSON.stringify(data, null, 2) + '\n' : data], {
    type: json ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
  });
  const url = URL.createObjectURL(file);
  downloadUrl(filename, url);
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
