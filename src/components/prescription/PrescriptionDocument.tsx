import { formatDisplayDate, formatPrescriptionDateParts } from "@/lib/utils";
import dentalCollageDataUrl from "@/assets/dental-collage.jpg?inline";
import type { Doctor, HospitalSettings, Patient, PrescriptionMedicine, VitalsSnapshot } from "@/types/database";

export interface PrescriptionPreviewData {
  prescriptionCode?: string;
  prescriptionDate?: string;
  status?: "draft" | "finalized" | "superseded";
  hospital: Partial<HospitalSettings> & { logoDataUrl?: string | null };
  doctor: Partial<Doctor> & { department_name?: string; signatureDataUrl?: string | null };
  clinicDoctors?: Array<Pick<Doctor, "full_name" | "display_name_mr" | "qualification" | "qualification_mr" | "registration_number">>;
  patient: Partial<Patient>;
  diagnosis?: string | null;
  symptoms?: string | null;
  allergies?: string | null;
  vitals?: VitalsSnapshot;
  clinicalNotes?: string | null;
  medicines: PrescriptionMedicine[];
  dietRestrictions?: string | null;
  precautions?: string | null;
  generalAdvice?: string | null;
  additionalInstructions?: string | null;
  followUpDate?: string | null;
  collageSrc?: string;
}

// Doctors fixed to match the attached hospital prescription letterhead
const REFERENCE_HEADER_DOCTORS = [
  {
    nameMr: "डॉ. सुनिल उ. नारनवर",
    qualMr: "डेंटल सर्जन",
  },
  {
    nameMr: "डॉ. करिश्मा सु. नारनवर",
    qualMr: "डेंटल सर्जन",
  },
];

const UNIFIED_RX_FONT = '"Noto Sans Devanagari", "Inter", "Segoe UI", sans-serif';

export function PrescriptionDocument({ data }: { data: PrescriptionPreviewData }) {
  const {
    prescriptionDate,
    status,
    hospital,
    doctor,
    patient,
    medicines,
    dietRestrictions,
    precautions,
    generalAdvice,
    additionalInstructions,
    followUpDate,
    collageSrc = dentalCollageDataUrl,
  } = data;

  const dateParts = formatPrescriptionDateParts(prescriptionDate);

  return (
    <div
      className="relative mx-auto flex min-h-[297mm] w-[210mm] flex-col justify-between bg-white text-slate-900 shadow-lg print:shadow-none"
      style={{ fontFamily: UNIFIED_RX_FONT }}
    >
      {/* Draft Watermark */}
      {status === "draft" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.05]">
          <span className="-rotate-45 text-[88px] font-black tracking-widest text-slate-900">
            DRAFT PREVIEW
          </span>
        </div>
      )}

      {/* TOP SECTION: Reference Letterhead + Name, Date & Medicines */}
      <div>
        {/* 1. Header Banner matching attached prescription */}
        <div
          className="relative flex h-[36mm] w-full items-stretch overflow-hidden"
          style={{ backgroundColor: "#3e756f" }}
        >
          {/* Left: White Tooth Logo + Marathi Clinic Title */}
          <div className="flex w-[39%] items-center gap-3 pl-5 pr-2 text-white">
            {hospital.logoDataUrl ? (
              <img
                src={hospital.logoDataUrl}
                alt="Clinic Logo"
                className="h-[23mm] w-[20mm] object-contain"
              />
            ) : (
              <svg
                className="h-[23mm] w-[19mm] shrink-0"
                viewBox="0 0 64 78"
                fill="#e2e8e7"
              >
                <path d="M18 4C9.5 4 4 11 4 20.5c0 7.5 2.4 13.5 4.6 20.2C11 48 13.2 58 15 65.8c1 4.2 4.8 6.4 8.3 5.2 2.8-.9 4.5-3.4 5.2-6.8l2.4-12.5c.7-3.2 2.4-4.7 4.1-4.7s3.4 1.5 4.1 4.7l2.4 12.5c.7 3.4 2.4 5.9 5.2 6.8 3.5 1.2 7.3-1 8.3-5.2C56.8 58 59 48 61.4 40.7 63.6 34 66 28 66 20.5 66 11 60.5 4 52 4c-5.6 0-10.2 3-17 3S23.6 4 18 4z" />
              </svg>
            )}
            <div className="leading-tight">
              {hospital.hospital_name_mr === "स्माईल केअर डेंटल क्लिनिक" || !hospital.hospital_name_mr ? (
                <div className="text-[20pt] font-bold tracking-tight text-[#e8efee] leading-[1.15]">
                  <div>स्माईल केअर</div>
                  <div>डेंटल क्लिनिक</div>
                </div>
              ) : (
                <div className="text-[18pt] font-bold tracking-tight text-[#e8efee] leading-[1.15]">
                  {hospital.hospital_name_mr}
                </div>
              )}
            </div>
          </div>

          {/* Center: Exact Doctors from Reference Prescription */}
          <div className="flex w-[31%] flex-col justify-center px-2 text-white">
            {REFERENCE_HEADER_DOCTORS.map((doc, idx) => (
              <div
                key={doc.nameMr}
                className={idx > 0 ? "mt-1.5 border-t border-white/45 pt-1.5" : ""}
              >
                <div className="text-[11.2pt] font-bold leading-tight text-white">
                  {doc.nameMr}
                </div>
                <div className="text-[8.5pt] text-teal-100 leading-tight">{doc.qualMr}</div>
              </div>
            ))}
          </div>

          {/* Right: HD 4-Photo Dental Collage */}
          <div
            className="relative ml-auto h-full w-[63mm] shrink-0 overflow-hidden"
            style={{ backgroundColor: "#3e756f" }}
          >
            <img
              src={collageSrc}
              alt="Smile Care Dental Services"
              className="block h-full w-full object-cover object-center"
            />
          </div>
        </div>

        {/* 2. Plum / Mauve Address & Timings Strip */}
        <div
          className="flex items-center justify-between gap-2 px-3.5 py-1.5 text-[7.1pt] font-medium text-white"
          style={{ backgroundColor: "#6d5c6e" }}
        >
          <div className="truncate">
            ● {hospital.address_mr || hospital.address} मो : {hospital.phone}
          </div>
          <div className="shrink-0 whitespace-nowrap">
            ● {hospital.clinic_timings_mr || hospital.clinic_timings_en}
          </div>
        </div>

        {/* 3. Patient Name & Today's Date ONLY (Extra info kept in Extra Patient Information tab) */}
        <div className="px-[11mm] pt-4">
          <div className="flex items-end justify-between gap-6 pb-2 text-[10.5pt]">
            <div className="flex flex-1 items-baseline gap-2">
              <span className="shrink-0 font-semibold text-slate-800">पेशंटचे नाव :</span>
              <span className="flex-1 font-semibold text-slate-950">
                {patient.full_name || ""}
              </span>
            </div>
            <div className="flex shrink-0 items-baseline gap-1 text-slate-800">
              <span className="font-semibold">दिनांक :</span>
              <span className="min-w-[20px] text-center font-semibold">
                {dateParts.day}
              </span>
              <span>/</span>
              <span className="min-w-[20px] text-center font-semibold">
                {dateParts.month}
              </span>
              <span>/</span>
              <span className="min-w-[36px] text-center font-semibold">
                20{dateParts.yearShort}
              </span>
            </div>
          </div>

          {/* 4. Classic Rx Symbol + Medicines Table (Unified Font) */}
          <div className="mt-4">
            <div
              className="mb-2 text-[22pt] font-serif font-bold leading-none text-slate-800"
              style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
            >
              &#8478;
            </div>

            {medicines.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                Add medicines from the prescription editor to preview them here.
              </div>
            ) : (
              <table className="w-full border-collapse text-left text-[9.2pt]" style={{ fontFamily: UNIFIED_RX_FONT }}>
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-100/80 text-[8.2pt] font-bold text-slate-700">
                    <th className="w-7 px-2 py-1.5">#</th>
                    <th className="px-2 py-1.5">Medicine</th>
                    <th className="px-2 py-1.5">Dosage</th>
                    <th className="px-2 py-1.5">Frequency</th>
                    <th className="px-2 py-1.5">Duration</th>
                    <th className="px-2 py-1.5">Timing &amp; Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {medicines.map((med, idx) => (
                    <tr key={med.id ?? idx} className="align-top break-inside-avoid">
                      <td className="px-2 py-2 font-semibold text-slate-600">{idx + 1}.</td>
                      <td className="px-2 py-2">
                        <div className="font-semibold text-slate-950">
                          {med.medicine_name}
                          {med.strength ? (
                            <span className="ml-1 font-medium text-slate-700">({med.strength})</span>
                          ) : null}
                        </div>
                        {med.generic_name && (
                          <div className="text-[7.8pt] text-slate-500">{med.generic_name}</div>
                        )}
                        {med.route && (
                          <div className="text-[7.8pt] text-slate-500">Route: {med.route}</div>
                        )}
                      </td>
                      <td className="px-2 py-2 font-medium text-slate-800">{med.dosage || "—"}</td>
                      <td className="px-2 py-2 font-medium text-slate-800">{med.frequency || "—"}</td>
                      <td className="px-2 py-2 font-medium text-slate-800">
                        {med.duration || "—"}
                        {med.quantity ? (
                          <div className="text-[7.8pt] text-slate-500">Qty: {med.quantity}</div>
                        ) : null}
                      </td>
                      <td className="px-2 py-2 text-[8.8pt] text-slate-700">
                        {med.food_timing && <span className="font-semibold">{med.food_timing}</span>}
                        {med.food_timing && med.instructions ? " — " : ""}
                        {med.instructions}
                        {med.additional_notes && (
                          <div className="text-[7.8pt] text-slate-500">{med.additional_notes}</div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* 5. Advice, Diet, Precautions & Follow-up (Only rendered if entered) */}
          {(dietRestrictions || precautions || generalAdvice || additionalInstructions) && (
            <div className="mt-4 space-y-1 rounded-md border border-slate-200 bg-slate-50/50 p-3 text-[8.8pt] text-slate-800">
              {dietRestrictions && (
                <p>
                  <strong>Diet Restrictions:</strong> {dietRestrictions}
                </p>
              )}
              {precautions && (
                <p>
                  <strong>Precautions:</strong> {precautions}
                </p>
              )}
              {generalAdvice && (
                <p>
                  <strong>General Advice:</strong> {generalAdvice}
                </p>
              )}
              {additionalInstructions && (
                <p>
                  <strong>Additional Instructions:</strong> {additionalInstructions}
                </p>
              )}
            </div>
          )}

          {/* Follow-up & Optional Signature Row */}
          {(followUpDate || doctor.signatureDataUrl) && (
            <div className="mt-6 flex items-end justify-between gap-6 pb-4">
              <div className="text-[9pt]">
                {followUpDate && (
                  <div className="inline-block rounded-md border border-clinicTeal-500/40 bg-teal-50/60 px-3 py-1.5 font-semibold text-clinicTeal-700">
                    Next Follow-up Date: {formatDisplayDate(followUpDate)}
                  </div>
                )}
              </div>

              {doctor.signatureDataUrl && (
                <div className="min-w-[50mm] text-center text-[8.5pt]">
                  <img
                    src={doctor.signatureDataUrl}
                    alt="Doctor Signature"
                    className="mx-auto mb-1 h-11 object-contain"
                  />
                  <div className="border-t border-slate-400 pt-1 font-semibold text-slate-800">
                    Signature
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM SECTION: Exact Reference Footer Stack */}
      <div className="mt-auto pt-2">
        <div
          className="pb-1.5 text-center text-[12.5pt] font-bold italic"
          style={{ color: "#6b2135" }}
        >
          {hospital.tagline || "We care for your smile...."}
        </div>

        <div
          className="px-3 py-1.5 text-center text-[8.2pt] font-bold text-white"
          style={{ backgroundColor: "#6d5563" }}
        >
          {hospital.footer_highlight_mr}
        </div>

        <div
          className="px-3 py-2 text-center text-[7.8pt] font-medium leading-snug text-slate-900"
          style={{ backgroundColor: "#a2b7b5" }}
        >
          <div>{hospital.footer_services_line1_mr}</div>
          <div className="mt-0.5">{hospital.footer_services_line2_mr}</div>
          {hospital.prescription_footer_note && (
            <div className="mt-0.5 text-[7pt] text-slate-700">{hospital.prescription_footer_note}</div>
          )}
        </div>
      </div>
    </div>
  );
}
