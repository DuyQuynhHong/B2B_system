interface ReportSheet {
  name: string;
  rows: string[][];
}

export function downloadReport(name: string, sheets: ReportSheet[]) {
  const url = URL.createObjectURL(reportWorkbook(sheets));
  const link = document.createElement('a');

  link.href = url;
  link.download = name + '.xml';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeXml(value: string) {
  return Array.from(value)
    .filter((character) => {
      const code = character.codePointAt(0) ?? 0;

      return (
        code === 9 ||
        code === 10 ||
        code === 13 ||
        (code >= 32 && code !== 0xfffe && code !== 0xffff && !(code >= 0xd800 && code <= 0xdfff))
      );
    })
    .join('')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function cell(value: string) {
  const amount = value.match(/^(-?\d+(?:\.\d{3})*(?:,\d+)?) ₫$/);
  const percentage = value.match(/^(-?\d+(?:\.\d{3})*(?:,\d+)?)%$/);

  if (amount?.[1]) {
    const number = amount[1].replaceAll('.', '').replace(',', '.');

    return `<Cell ss:StyleID="Money"><Data ss:Type="Number">${number}</Data></Cell>`;
  }

  if (percentage?.[1]) {
    const number = Number(percentage[1].replaceAll('.', '').replace(',', '.')) / 100;

    return `<Cell ss:StyleID="Percent"><Data ss:Type="Number">${number}</Data></Cell>`;
  }

  return `<Cell><Data ss:Type="String">${escapeXml(value)}</Data></Cell>`;
}

export function reportWorkbook(sheets: ReportSheet[]) {
  const sheetsXml = sheets
    .map(({ name, rows }) => {
      const table = rows.map((row) => `<Row>${row.map(cell).join('')}</Row>`).join('');

      return `<Worksheet ss:Name="${escapeXml(name)}"><Table>${table}</Table></Worksheet>`;
    })
    .join('');

  return new Blob(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<?mso-application progid="Excel.Sheet"?>',
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
      '<Styles><Style ss:ID="Money"><NumberFormat ss:Format="#,##0.#### &quot;₫&quot;"/></Style><Style ss:ID="Percent"><NumberFormat ss:Format="0.#%"/></Style></Styles>',
      sheetsXml,
      '</Workbook>',
    ],
    { type: 'application/xml;charset=utf-8' },
  );
}
