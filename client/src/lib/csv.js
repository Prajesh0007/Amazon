/** Saves rows as a file that opens in Excel or Google Sheets. */
export function downloadCsv(name, rows) {
  // A cell that starts like a formula is kept as text, so a customer's note cannot run in a spreadsheet.
  const cell = (value) => `"${String(value ?? '').replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`;
  saveFile(name, new Blob(['\ufeff', rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
}

export function saveFile(name, blob) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
