import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { KeyRound, Printer, Save, Settings, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useHospitalSettings } from "@/hooks/useHospitalSettings";
import { recordAuditLog } from "@/lib/audit";
import { getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { useToast } from "@/components/ui/Toast";
import type { PrinterDevice } from "../../electron/preload";

export function SettingsPage() {
  const { role, profile } = useAuth();
  const { data: settings } = useHospitalSettings();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const isAdmin = role === "admin";
  const [printers, setPrinters] = React.useState<PrinterDevice[]>([]);

  // Hospital Settings form
  const [hospitalName, setHospitalName] = React.useState("");
  const [hospitalNameMr, setHospitalNameMr] = React.useState("");
  const [tagline, setTagline] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [addressMr, setAddressMr] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [regNumber, setRegNumber] = React.useState("");
  const [timingsMr, setTimingsMr] = React.useState("");
  const [timingsEn, setTimingsEn] = React.useState("");
  const [footerHighlightMr, setFooterHighlightMr] = React.useState("");
  const [footerLine1Mr, setFooterLine1Mr] = React.useState("");
  const [footerLine2Mr, setFooterLine2Mr] = React.useState("");
  const [headerNote, setHeaderNote] = React.useState("");
  const [footerNote, setFooterNote] = React.useState("");
  const [paperSize, setPaperSize] = React.useState<"A4" | "A5" | "Letter">("A4");
  const [defaultPrinter, setDefaultPrinter] = React.useState("");
  const [sessionTimeout, setSessionTimeout] = React.useState(60);
  const [savingSettings, setSavingSettings] = React.useState(false);

  // Own Password Change
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [changingPw, setChangingPw] = React.useState(false);
  const logoInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (settings) {
      setHospitalName(settings.hospital_name);
      setHospitalNameMr(settings.hospital_name_mr);
      setTagline(settings.tagline);
      setAddress(settings.address);
      setAddressMr(settings.address_mr);
      setPhone(settings.phone);
      setEmail(settings.email ?? "");
      setRegNumber(settings.registration_number ?? "");
      setTimingsMr(settings.clinic_timings_mr);
      setTimingsEn(settings.clinic_timings_en);
      setFooterHighlightMr(settings.footer_highlight_mr);
      setFooterLine1Mr(settings.footer_services_line1_mr);
      setFooterLine2Mr(settings.footer_services_line2_mr);
      setHeaderNote(settings.prescription_header_note ?? "");
      setFooterNote(settings.prescription_footer_note ?? "");
      setPaperSize(settings.paper_size);
      setDefaultPrinter(settings.default_printer_name ?? "");
      setSessionTimeout(settings.session_timeout_minutes);
    }
  }, [settings]);

  React.useEffect(() => {
    if (window.smileCareAPI) {
      window.smileCareAPI.listPrinters().then(setPrinters).catch(() => {});
    }
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingSettings(true);
    try {
      const { error } = await supabase
        .from("hospital_settings")
        .update({
          hospital_name: hospitalName.trim(),
          hospital_name_mr: hospitalNameMr.trim(),
          tagline: tagline.trim(),
          address: address.trim(),
          address_mr: addressMr.trim(),
          phone: phone.trim(),
          email: email.trim() || null,
          registration_number: regNumber.trim() || null,
          clinic_timings_mr: timingsMr.trim(),
          clinic_timings_en: timingsEn.trim(),
          footer_highlight_mr: footerHighlightMr.trim(),
          footer_services_line1_mr: footerLine1Mr.trim(),
          footer_services_line2_mr: footerLine2Mr.trim(),
          prescription_header_note: headerNote.trim() || null,
          prescription_footer_note: footerNote.trim() || null,
          paper_size: paperSize,
          default_printer_name: defaultPrinter || null,
          session_timeout_minutes: Number(sessionTimeout) || 60,
          updated_by: profile?.id ?? null,
        })
        .eq("id", 1);

      if (error) throw error;
      if (profile) {
        await recordAuditLog({
          actorId: profile.id,
          actorRole: profile.role,
          actorName: profile.full_name,
          action: "SETTINGS_UPDATE",
          entityType: "hospital_settings",
          entityId: "1",
          summary: "Updated hospital branding, prescription letterhead, and printer settings",
        });
      }
      await queryClient.invalidateQueries({ queryKey: ["hospital-settings"] });
      notify("success", "Settings saved", "New prescriptions will automatically use updated branding.");
    } catch (err) {
      notify("error", "Save failed", getErrorMessage(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !isAdmin) return;
    try {
      const path = `logo/hospital-logo-${Date.now()}.${file.name.split(".").pop() || "png"}`;
      const { error: upErr } = await supabase.storage
        .from("hospital-assets")
        .upload(path, file, { contentType: file.type, upsert: true });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabase
        .from("hospital_settings")
        .update({ logo_storage_path: path })
        .eq("id", 1);
      if (dbErr) throw dbErr;

      await queryClient.invalidateQueries({ queryKey: ["hospital-settings"] });
      notify("success", "Hospital logo updated");
    } catch (err) {
      notify("error", "Logo upload failed", getErrorMessage(err));
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      notify("warning", "Password too short", "Minimum 8 characters required.");
      return;
    }
    if (newPassword !== confirmPassword) {
      notify("warning", "Mismatch", "Passwords do not match.");
      return;
    }
    setChangingPw(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      if (profile) {
        await supabase.from("profiles").update({ must_change_password: false }).eq("id", profile.id);
      }
      setNewPassword("");
      setConfirmPassword("");
      notify("success", "Password changed");
    } catch (err) {
      notify("error", "Failed to change password", getErrorMessage(err));
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Settings className="h-5 w-5 text-medical-600" />
          <span>Hospital &amp; Application Settings</span>
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Configure hospital branding, prescription letterhead, default Windows printer, and account security. Historical finalized prescriptions retain their original snapshots.
        </p>
      </div>

      {isAdmin && (
        <form onSubmit={handleSaveSettings} className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Hospital Identity &amp; Prescription Letterhead</CardTitle>
              <div className="flex items-center gap-2">
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Custom Logo</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <Label required>Hospital Name (English)</Label>
                <Input required value={hospitalName} onChange={(e) => setHospitalName(e.target.value)} />
              </div>
              <div>
                <Label required>Hospital Name (Marathi Letterhead)</Label>
                <Input required value={hospitalNameMr} onChange={(e) => setHospitalNameMr(e.target.value)} />
              </div>
              <div>
                <Label>Tagline</Label>
                <Input value={tagline} onChange={(e) => setTagline(e.target.value)} />
              </div>
              <div>
                <Label>Hospital Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <Label>Hospital Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <Label>Hospital Registration Details</Label>
                <Input value={regNumber} onChange={(e) => setRegNumber(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label>Address (Marathi)</Label>
                <Input value={addressMr} onChange={(e) => setAddressMr(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label>Address (English)</Label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label>Clinic Timings (Marathi)</Label>
                <Input value={timingsMr} onChange={(e) => setTimingsMr(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label>Footer Highlight Bar (Marathi)</Label>
                <Input value={footerHighlightMr} onChange={(e) => setFooterHighlightMr(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label>Footer Services Line 1 (Marathi)</Label>
                <Input value={footerLine1Mr} onChange={(e) => setFooterLine1Mr(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label>Footer Services Line 2 (Marathi)</Label>
                <Input value={footerLine2Mr} onChange={(e) => setFooterLine2Mr(e.target.value)} />
              </div>
              <div className="md:col-span-2">
                <Label>Additional Prescription Footer Note</Label>
                <Textarea value={footerNote} onChange={(e) => setFooterNote(e.target.value)} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Printer className="h-4 w-4 text-clinicTeal-600" />
                <span>Printer &amp; Security Configuration</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <Label>Default Windows Printer</Label>
                <Select value={defaultPrinter} onChange={(e) => setDefaultPrinter(e.target.value)}>
                  <option value="">System Default / Prompt</option>
                  {printers.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.displayName}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Prescription Paper Size</Label>
                <Select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value as "A4" | "A5" | "Letter")}
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="A5">A5</option>
                  <option value="Letter">Letter</option>
                </Select>
              </div>
              <div>
                <Label>Session Inactivity Timeout (mins)</Label>
                <Input
                  type="number"
                  min={5}
                  max={720}
                  value={sessionTimeout}
                  onChange={(e) => setSessionTimeout(Number(e.target.value))}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={savingSettings}>
              <Save className="h-4 w-4" />
              <span>{savingSettings ? "Saving Settings..." : "Save Hospital Settings"}</span>
            </Button>
          </div>
        </form>
      )}

      {/* Account Password Update (Available for all authenticated users) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-medical-600" />
            <span>My Account Security ({profile?.email})</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordChange} className="grid grid-cols-1 gap-3 md:grid-cols-3 items-end">
            <div>
              <Label required>New Password</Label>
              <Input
                required
                minLength={8}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
              />
            </div>
            <div>
              <Label required>Confirm New Password</Label>
              <Input
                required
                minLength={8}
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <div>
              <Button type="submit" variant="outline" disabled={changingPw}>
                {changingPw ? "Updating..." : "Change Password"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
