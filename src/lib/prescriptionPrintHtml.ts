import { escapeHtml, formatDisplayDate, formatPrescriptionDateParts } from "@/lib/utils";
import dentalCollageDataUrl from "@/assets/dental-collage.jpg?inline";
import type { PrescriptionPreviewData } from "@/components/prescription/PrescriptionDocument";

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ""));
    reader.readAsDataURL(blob);
  });
}

async function fetchAssetAsDataUrl(assetPath: string): Promise<string> {
  try {
    const res = await fetch(assetPath);
    if (res.ok) {
      return await blobToDataUrl(await res.blob());
    }
  } catch {
    // file:// URLs inside packaged Electron app fall back to IPC asset reader
  }
  if (window.smileCareAPI?.readAssetDataUrl) {
    try {
      return await window.smileCareAPI.readAssetDataUrl(assetPath);
    } catch {
      return "";
    }
  }
  return "";
}

async function buildInlineFontCss(): Promise<string> {
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule instanceof CSSFontFaceRule) {
          let cssText = rule.cssText;
          const matches = [...cssText.matchAll(/url\(["']?([^"')]+)["']?\)/g)];
          for (const m of matches) {
            const url = m[1];
            if (url && !url.startsWith("data:")) {
              const dataUrl = await fetchAssetAsDataUrl(url);
              if (dataUrl) {
                cssText = cssText.replace(url, dataUrl);
              }
            }
          }
          rules.push(cssText);
        }
      }
    } catch {
      // Skip cross-origin sheets if any
    }
  }
  return rules.join("\n");
}

const REFERENCE_HEADER_DOCTORS = [
  { nameMr: "डॉ. सुनिल उ. नारनवर", qualMr: "डेंटल सर्जन" },
  { nameMr: "डॉ. करिश्मा सु. नारनवर", qualMr: "डेंटल सर्जन" },
];

export async function buildPrescriptionPrintHtml(data: PrescriptionPreviewData): Promise<string> {
  const fontCss = await buildInlineFontCss();
  const collageDataUrl = data.collageSrc || dentalCollageDataUrl;

  const {
    prescriptionCode,
    prescriptionDate,
    hospital,
    doctor,
    patient,
    medicines,
    dietRestrictions,
    precautions,
    generalAdvice,
    additionalInstructions,
    followUpDate,
  } = data;

  const dateParts = formatPrescriptionDateParts(prescriptionDate);

  const clinicTitleMr = escapeHtml(hospital.hospital_name_mr || "स्माईल केअर डेंटल क्लिनिक");
  const addressDisplay = escapeHtml(hospital.address_mr || hospital.address || "");
  const timingsDisplay = escapeHtml(hospital.clinic_timings_mr || hospital.clinic_timings_en || "");

  const medicineRowsHtml = medicines
    .map(
      (m, idx) => `
      <tr>
        <td style="width:26px;font-weight:600;color:#475569;">${idx + 1}.</td>
        <td>
          <div style="font-weight:600;color:#020617;">${escapeHtml(m.medicine_name)}${m.strength ? ` <span style="font-weight:500;color:#334155;">(${escapeHtml(m.strength)})</span>` : ""}</div>
          ${m.generic_name ? `<div style="font-size:7.8pt;color:#64748b;">${escapeHtml(m.generic_name)}</div>` : ""}
          ${m.route ? `<div style="font-size:7.8pt;color:#64748b;">Route: ${escapeHtml(m.route)}</div>` : ""}
        </td>
        <td style="font-weight:500;">${escapeHtml(m.dosage || "—")}</td>
        <td style="font-weight:500;">${escapeHtml(m.frequency || "—")}</td>
        <td style="font-weight:500;">
          ${escapeHtml(m.duration || "—")}
          ${m.quantity ? `<div style="font-size:7.8pt;color:#64748b;">Qty: ${escapeHtml(m.quantity)}</div>` : ""}
        </td>
        <td>
          ${m.food_timing ? `<strong>${escapeHtml(m.food_timing)}</strong>` : ""}
          ${m.food_timing && m.instructions ? " — " : ""}
          ${escapeHtml(m.instructions || "")}
          ${m.additional_notes ? `<div style="font-size:7.8pt;color:#64748b;">${escapeHtml(m.additional_notes)}</div>` : ""}
        </td>
      </tr>`,
    )
    .join("");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Prescription ${escapeHtml(prescriptionCode || "")}</title>
  <style>
    ${fontCss}
    @page {
      size: A4 portrait;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Noto Sans Devanagari", "Inter", "Segoe UI", sans-serif;
    }
    .page-shell {
      width: 210mm;
      min-height: 297mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .header-banner {
      display: flex;
      height: 36mm;
      width: 100%;
      background-color: #3e756f;
      color: #ffffff;
      overflow: hidden;
    }
    .header-left {
      width: 39%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 8px 0 18px;
    }
    .header-doctors {
      width: 31%;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 0 8px;
    }
    .doc-item + .doc-item {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid rgba(255,255,255,0.45);
    }
    .header-collage {
      position: relative;
      width: 30%;
      overflow: hidden;
      background-color: #3e756f;
    }
    .sub-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      background-color: #6d5c6e;
      color: #ffffff;
      padding: 5px 12px;
      font-size: 7.1pt;
      font-weight: 500;
    }
    .body-wrap {
      padding: 14px 11mm 6px 11mm;
    }
    .patient-line {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 20px;
      padding-bottom: 7px;
      font-size: 10.5pt;
    }
    .patient-name-wrap {
      flex: 1;
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .patient-name-val {
      flex: 1;
      font-weight: 600;
    }
    .date-wrap {
      display: flex;
      align-items: baseline;
      gap: 4px;
      white-space: nowrap;
    }
    .date-slot {
      min-width: 20px;
      text-align: center;
      font-weight: 600;
    }
    .rx-symbol {
      margin-top: 14px;
      margin-bottom: 8px;
      font-family: Georgia, "Times New Roman", serif;
      font-size: 22pt;
      font-weight: 700;
      color: #1e293b;
      line-height: 1;
    }
    table.med-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.2pt;
      text-align: left;
      font-family: "Noto Sans Devanagari", "Inter", "Segoe UI", sans-serif;
    }
    table.med-table thead {
      display: table-header-group;
    }
    table.med-table th {
      background: #f1f5f9;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
      padding: 5px 7px;
      font-size: 8.2pt;
      color: #334155;
    }
    table.med-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    table.med-table td {
      padding: 6px 7px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .advice-box {
      margin-top: 14px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      border-radius: 5px;
      padding: 8px 10px;
      font-size: 8.8pt;
      line-height: 1.45;
      break-inside: avoid;
    }
    .sig-row {
      margin-top: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-bottom: 10px;
      break-inside: avoid;
    }
    .followup-badge {
      border: 1px solid rgba(61,123,116,0.45);
      background: #f0fdfa;
      color: #28534e;
      padding: 5px 10px;
      border-radius: 5px;
      font-size: 8.8pt;
      font-weight: 600;
    }
    .sig-box {
      min-width: 50mm;
      text-align: center;
      font-size: 8.5pt;
    }
    .sig-line {
      border-top: 1px solid #94a3b8;
      padding-top: 4px;
    }
    .footer-stack {
      margin-top: auto;
      break-inside: avoid;
    }
    .tagline {
      text-align: center;
      font-size: 12.5pt;
      font-weight: 700;
      font-style: italic;
      color: #6b2135;
      padding-bottom: 5px;
    }
    .footer-maroon {
      background-color: #6d5563;
      color: #ffffff;
      text-align: center;
      padding: 5px 10px;
      font-size: 8.1pt;
      font-weight: 700;
    }
    .footer-services {
      background-color: #a2b7b5;
      color: #0f172a;
      text-align: center;
      padding: 6px 10px;
      font-size: 7.7pt;
      font-weight: 500;
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div class="page-shell">
    <div>
      <div class="header-banner">
        <div class="header-left">
          ${
            hospital.logoDataUrl
              ? `<img src="${hospital.logoDataUrl}" style="height:23mm;width:20mm;object-fit:contain;" />`
              : `<svg style="height:23mm;width:19mm;flex-shrink:0;" viewBox="0 0 64 78" fill="#e2e8e7"><path d="M18 4C9.5 4 4 11 4 20.5c0 7.5 2.4 13.5 4.6 20.2C11 48 13.2 58 15 65.8c1 4.2 4.8 6.4 8.3 5.2 2.8-.9 4.5-3.4 5.2-6.8l2.4-12.5c.7-3.2 2.4-4.7 4.1-4.7s3.4 1.5 4.1 4.7l2.4 12.5c.7 3.4 2.4 5.9 5.2 6.8 3.5 1.2 7.3-1 8.3-5.2C56.8 58 59 48 61.4 40.7 63.6 34 66 28 66 20.5 66 11 60.5 4 52 4c-5.6 0-10.2 3-17 3S23.6 4 18 4z"/></svg>`
          }
          <div>
            ${
              hospital.hospital_name_mr === "स्माईल केअर डेंटल क्लिनिक" || !hospital.hospital_name_mr
                ? `<div style="font-size:20pt;font-weight:700;line-height:1.15;color:#e8efee;"><div>स्माईल केअर</div><div>डेंटल क्लिनिक</div></div>`
                : `<div style="font-size:18pt;font-weight:700;line-height:1.15;color:#e8efee;">${clinicTitleMr}</div>`
            }
          </div>
        </div>
        <div class="header-doctors">
          ${REFERENCE_HEADER_DOCTORS.map(
            (d) => `
            <div class="doc-item">
              <div style="font-size:11.2pt;font-weight:700;line-height:1.15;">${d.nameMr}</div>
              <div style="font-size:8.5pt;color:#ccfbf1;">${d.qualMr}</div>
            </div>`,
          ).join("")}
        </div>
        <div class="header-collage">
          ${collageDataUrl ? `<img src="${collageDataUrl}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />` : ""}
        </div>
      </div>

      <div class="sub-bar">
        <div>● ${addressDisplay} मो : ${escapeHtml(hospital.phone || "")}</div>
        <div>● ${timingsDisplay}</div>
      </div>

      <div class="body-wrap">
        <div class="patient-line">
          <div class="patient-name-wrap">
            <span style="font-weight:600;">पेशंटचे नाव :</span>
            <span class="patient-name-val">${escapeHtml(patient.full_name || "")}</span>
          </div>
          <div class="date-wrap">
            <span style="font-weight:600;">दिनांक :</span>
            <span class="date-slot">${dateParts.day}</span> /
            <span class="date-slot">${dateParts.month}</span> /
            <span class="date-slot" style="min-width:36px;">20${dateParts.yearShort}</span>
          </div>
        </div>

        <div class="rx-symbol">&#8478;</div>

        <table class="med-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Medicine</th>
              <th>Dosage</th>
              <th>Frequency</th>
              <th>Duration</th>
              <th>Timing &amp; Instructions</th>
            </tr>
          </thead>
          <tbody>
            ${medicineRowsHtml}
          </tbody>
        </table>

        ${
          dietRestrictions || precautions || generalAdvice || additionalInstructions
            ? `<div class="advice-box">
                ${dietRestrictions ? `<div><strong>Diet Restrictions:</strong> ${escapeHtml(dietRestrictions)}</div>` : ""}
                ${precautions ? `<div><strong>Precautions:</strong> ${escapeHtml(precautions)}</div>` : ""}
                ${generalAdvice ? `<div><strong>General Advice:</strong> ${escapeHtml(generalAdvice)}</div>` : ""}
                ${additionalInstructions ? `<div><strong>Additional Instructions:</strong> ${escapeHtml(additionalInstructions)}</div>` : ""}
              </div>`
            : ""
        }

        ${
          followUpDate || doctor.signatureDataUrl
            ? `<div class="sig-row">
                <div>
                  ${followUpDate ? `<div class="followup-badge">Next Follow-up Date: ${escapeHtml(formatDisplayDate(followUpDate))}</div>` : ""}
                </div>
                ${
                  doctor.signatureDataUrl
                    ? `<div class="sig-box">
                        <img src="${doctor.signatureDataUrl}" style="height:40px;margin:0 auto 4px;display:block;object-fit:contain;" />
                        <div class="sig-line"><strong>Signature</strong></div>
                      </div>`
                    : ""
                }
              </div>`
            : ""
        }
      </div>
    </div>

    <div class="footer-stack">
      <div class="tagline">${escapeHtml(hospital.tagline || "We care for your smile....")}</div>
      <div class="footer-maroon">${escapeHtml(hospital.footer_highlight_mr || "")}</div>
      <div class="footer-services">
        <div>${escapeHtml(hospital.footer_services_line1_mr || "")}</div>
        <div>${escapeHtml(hospital.footer_services_line2_mr || "")}</div>
        ${hospital.prescription_footer_note ? `<div style="font-size:7pt;color:#334155;">${escapeHtml(hospital.prescription_footer_note)}</div>` : ""}
      </div>
    </div>
  </div>
</body>
</html>`;
}
