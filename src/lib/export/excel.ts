import type { ReportSheet } from "@/utils/exportReport";

const NUM_FMT = { percent: "0%", score: "0.0", signed: "+0.00;-0.00;0.00" } as const;

/** Builds the workbook in the browser and downloads it. exceljs is loaded on demand. */
export async function downloadWorkbook(fileName: string, sheets: ReportSheet[], rtl: boolean): Promise<void> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Lafeef";

  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name, { views: [{ rightToLeft: rtl, state: "frozen", ySplit: 1 }] });
    ws.columns = s.columns.map((c) => ({
      header: c.header,
      width: c.width,
      style: {
        alignment: { vertical: "top", wrapText: !!c.wrap, horizontal: rtl ? "right" : "left" },
        ...(c.format ? { numFmt: NUM_FMT[c.format] } : {}),
      },
    }));
    ws.addRows(s.rows);
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF6D5BD0" } };
    head.alignment = { vertical: "middle", wrapText: true, horizontal: rtl ? "right" : "left" };
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}