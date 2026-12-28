export function saveBlob(filename, file) {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(file);
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
}

export function download(filename, data) {
  const json = filename.endsWith('.json');
  const file = new Blob([json ? JSON.stringify(data, null, 2) + '\n' : data], {
    type: json ? 'application/json;charset=utf-8' : 'text/plain;charset=utf-8',
  });
  saveBlob(filename, file);
}
