-- Smile Care: Initial Hospital Settings, Departments, and Dental/Medical Medicine Catalogue

INSERT INTO public.hospital_settings (
  id,
  hospital_name,
  hospital_name_mr,
  tagline,
  address,
  address_mr,
  phone,
  clinic_timings_mr,
  clinic_timings_en,
  footer_highlight_mr,
  footer_services_line1_mr,
  footer_services_line2_mr,
  paper_size,
  session_timeout_minutes
) VALUES (
  1,
  'Smile Care Dental Clinic',
  'स्माईल केअर डेंटल क्लिनिक',
  'We care for your smile....',
  'Mahatma Phule Sankul, Mahatma Phule Chowk, Sangola',
  'महात्मा फुले संकुल, महात्मा फुले चौक, सांगोला.',
  '7770076505',
  'दवाखान्याची वेळ : स. १० ते रात्री ८.३० पर्यंत   साप्ताहिक सुट्टी : गुरूवार',
  'Clinic Timing: 10:00 AM to 8:30 PM | Weekly Holiday: Thursday',
  'सौंदर्यवर्धक दंतरोपण उपचार : दातांवरील दाग काढणे, दातातील फटी बुजवणे, रूट कॅनाल, टीथ व्हाइटनींग',
  'स्माईल डिझाईन । डेंटल डायमंड । कृत्रिम दंतरोपण (इम्प्लांट) । वेडेवाकडे दात सरळ करणे । मुख कर्करोग चिकित्सा',
  'लेसर सर्जरीज् । लहान मुलांच्या सर्व डेंटल ट्रिटमेंट । मेटल फ्री सेरॅमिक दात (Emax CZAR) । तंबाखू व्यसनमुक्ती व उपचार',
  'A4',
  60
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.departments (name, code, description) VALUES
  ('General Dentistry', 'DENT-GEN', 'Comprehensive oral examination, scaling, restoration, and preventive dentistry'),
  ('Endodontics & Root Canal', 'ENDO', 'Root canal treatment, post & core, and pulp therapy'),
  ('Prosthodontics & Implants', 'PROSTH', 'Dental implants, Emax/Zirconia crowns, bridges, and dentures'),
  ('Orthodontics', 'ORTHO', 'Braces, aligners, and dentofacial orthopedics'),
  ('Pediatric Dentistry', 'PEDO', 'Children''s dental care and preventive sealants'),
  ('Oral & Maxillofacial Surgery', 'OMFS', 'Extractions, laser surgeries, and oral pathology care')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.medicine_catalogue (
  medicine_name, generic_name, category, strength, dosage_form,
  default_dosage, default_frequency, default_duration, default_route, default_food_timing, default_instructions
) VALUES
  ('Tab. Augmentin 625 Duo', 'Amoxicillin + Clavulanic Acid', 'Antibiotic', '625 mg', 'Tablet', '1 Tab', 'Twice daily (1-0-1)', '5 days', 'Oral', 'After Food', 'Complete the full antibiotic course'),
  ('Tab. Moxikind-CV 625', 'Amoxicillin + Clavulanic Acid', 'Antibiotic', '625 mg', 'Tablet', '1 Tab', 'Twice daily (1-0-1)', '5 days', 'Oral', 'After Food', 'Complete the full course'),
  ('Tab. Zerodol-SP', 'Aceclofenac + Paracetamol + Serratiopeptidase', 'Analgesic / Anti-inflammatory', '100/325/15 mg', 'Tablet', '1 Tab', 'Twice daily (1-0-1)', '5 days', 'Oral', 'After Food', 'For pain and swelling'),
  ('Tab. Ketorol-DT', 'Ketorolac Tromethamine', 'Analgesic', '10 mg', 'Tablet', '1 Tab', 'SOS (When required for pain)', '3 days', 'Oral', 'After Food', 'Dissolve in a little water or swallow if severe pain'),
  ('Tab. Pan-D', 'Pantoprazole + Domperidone', 'Gastroprotective', '40 mg + 30 mg', 'Capsule', '1 Cap', 'Once daily (1-0-0)', '5 days', 'Oral', 'Before Food', 'Take 30 mins before breakfast'),
  ('Tab. Metrogyl 400', 'Metronidazole', 'Antibiotic', '400 mg', 'Tablet', '1 Tab', 'Three times daily (1-1-1)', '5 days', 'Oral', 'After Food', 'Avoid alcohol during therapy'),
  ('Tab. Dolo 650', 'Paracetamol', 'Antipyretic / Analgesic', '650 mg', 'Tablet', '1 Tab', 'Three times daily (1-1-1)', '3 days', 'Oral', 'After Food', 'For fever or mild pain'),
  ('Cap. Amoxicillin 500', 'Amoxicillin', 'Antibiotic', '500 mg', 'Capsule', '1 Cap', 'Three times daily (1-1-1)', '5 days', 'Oral', 'After Food', 'Complete course'),
  ('Hexidine Mouthwash', 'Chlorhexidine Gluconate 0.2%', 'Antiseptic Mouthwash', '0.2% w/v', 'Mouthwash', '10 ml', 'Twice daily (1-0-1)', '14 days', 'Topical / Oral Rinse', 'After Food', 'Swish for 30 seconds and spit; do not swallow or rinse with water for 30 mins'),
  ('Thermoseal RA Toothpaste', 'Potassium Nitrate + Sodium Monofluorophosphate', 'Desensitizing Paste', '5%', 'Paste', 'Pea-sized', 'Twice daily (1-0-1)', '30 days', 'Topical', 'After Food', 'Brush gently and leave foam for 2 mins before rinsing'),
  ('Dologel-CT', 'Choline Salicylate + Lidocaine', 'Oral Analgesic Gel', '8.7% + 2%', 'Gel', 'Apply locally', 'Three times daily (1-1-1)', '7 days', 'Topical', 'Before Food', 'Apply gently on affected ulcer/gum area 15 mins before meals'),
  ('Syr. Augmentin Duo', 'Amoxicillin + Clavulanic Acid', 'Pediatric Antibiotic', '228.5 mg/5 ml', 'Syrup', '5 ml', 'Twice daily (1-0-1)', '5 days', 'Oral', 'After Food', 'Shake well before use; refrigerate after reconstitution');
