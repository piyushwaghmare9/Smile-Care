import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { HospitalSettings } from "@/types/database";

export const DEFAULT_HOSPITAL_SETTINGS: HospitalSettings = {
  id: 1,
  hospital_name: "Smile Care Dental Clinic",
  hospital_name_mr: "स्माईल केअर डेंटल क्लिनिक",
  tagline: "We care for your smile....",
  logo_storage_path: null,
  address: "Mahatma Phule Sankul, Mahatma Phule Chowk, Sangola",
  address_mr: "महात्मा फुले संकुल, महात्मा फुले चौक, सांगोला.",
  phone: "7770076505",
  email: null,
  registration_number: null,
  clinic_timings_mr: "दवाखान्याची वेळ : स. १० ते रात्री ८.३० पर्यंत   साप्ताहिक सुट्टी : गुरूवार",
  clinic_timings_en: "Clinic Timing: 10:00 AM to 8:30 PM | Weekly Holiday: Thursday",
  footer_highlight_mr:
    "सौंदर्यवर्धक दंतरोपण उपचार : दातांवरील दाग काढणे, दातातील फटी बुजवणे, रूट कॅनाल, टीथ व्हाइटनींग",
  footer_services_line1_mr:
    "स्माईल डिझाईन । डेंटल डायमंड । कृत्रिम दंतरोपण (इम्प्लांट) । वेडेवाकडे दात सरळ करणे । मुख कर्करोग चिकित्सा",
  footer_services_line2_mr:
    "लेसर सर्जरीज् । लहान मुलांच्या सर्व डेंटल ट्रिटमेंट । मेटल फ्री सेरॅमिक दात (Emax CZAR) । तंबाखू व्यसनमुक्ती व उपचार",
  prescription_header_note: null,
  prescription_footer_note: null,
  paper_size: "A4",
  default_printer_name: null,
  session_timeout_minutes: 60,
  updated_at: new Date().toISOString(),
};

export function useHospitalSettings() {
  return useQuery({
    queryKey: ["hospital-settings"],
    queryFn: async (): Promise<HospitalSettings & { logoDataUrl?: string | null }> => {
      const { data, error } = await supabase
        .from("hospital_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();

      if (error) throw error;
      const settings: HospitalSettings = (data as HospitalSettings) ?? DEFAULT_HOSPITAL_SETTINGS;

      let logoDataUrl: string | null = null;
      if (settings.logo_storage_path) {
        const { data: blob } = await supabase.storage
          .from("hospital-assets")
          .download(settings.logo_storage_path);
        if (blob) {
          logoDataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result ?? ""));
            reader.readAsDataURL(blob);
          });
        }
      }

      return { ...settings, logoDataUrl };
    },
    staleTime: 5 * 60 * 1000,
  });
}
