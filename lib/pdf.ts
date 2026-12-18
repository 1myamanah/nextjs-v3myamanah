"use client";

export async function exportTablePdf(
  title: string,
  columns: string[],
  rows: (string | number)[][],
  filename: string,
  subtitle?: string
) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: columns.length > 6 ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFillColor(13, 21, 38);
  doc.rect(0, 0, pageW, 64, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("MYAMANAH", 36, 28);
  doc.setFontSize(8);
  doc.setFont("helvetica", "normal");
  doc.text("Sistem Pengurusan Ahli · Parti Amanah Negara", 36, 42);
  doc.setTextColor(13, 21, 38);
  doc.setFontSize(13);
  doc.setFont("helvetica", "bold");
  doc.text(title, 36, 88);
  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(102, 112, 133);
  doc.text(subtitle || "Dijana pada " + new Date().toLocaleString("en-MY"), 36, 102);
  autoTable(doc, {
    startY: 114,
    head: [columns],
    body: rows.map((r) => r.map((c) => String(c ?? "-"))),
    styles: { fontSize: 7.5, cellPadding: 4, textColor: [52, 64, 84] },
    headStyles: { fillColor: [247, 146, 31], textColor: [255, 255, 255], fontStyle: "bold", fontSize: 7.5 },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    margin: { left: 36, right: 36 },
  });
  doc.save(filename);
}
