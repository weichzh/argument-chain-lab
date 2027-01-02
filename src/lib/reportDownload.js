export function downloadFile(file) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function download(filename, data) {
  const json = filename.endsWith('.json');
  downloadFile(new File([json ? JSON.stringify(data, null, 2) + '\n' : data], filename, {
    type: json ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
  }));
}
