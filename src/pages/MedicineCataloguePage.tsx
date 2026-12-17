import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit, Pill, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { getErrorMessage } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Badge, Card } from "@/components/ui/Card";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import type { MedicineCatalogueItem } from "@/types/database";

export function MedicineCataloguePage() {
  const { role, profile } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const canEdit = role === "doctor" || role === "admin";

  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [page, setPage] = React.useState(0);
  const pageSize = 50;
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<MedicineCatalogueItem | null>(null);

  const [medicineName, setMedicineName] = React.useState("");
  const [genericName, setGenericName] = React.useState("");
  const [category, setCategory] = React.useState("");
  const [strength, setStrength] = React.useState("");
  const [dosageForm, setDosageForm] = React.useState("Tablet");
  const [defaultDosage, setDefaultDosage] = React.useState("1 Tab");
  const [defaultFrequency, setDefaultFrequency] = React.useState("Twice daily (1-0-1)");
  const [defaultDuration, setDefaultDuration] = React.useState("5 days");
  const [defaultRoute, setDefaultRoute] = React.useState("Oral");
  const [defaultFoodTiming, setDefaultFoodTiming] = React.useState("After Food");
  const [defaultInstructions, setDefaultInstructions] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const { data: medicines = [], isLoading } = useQuery({
    queryKey: ["medicine-catalogue-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("medicine_catalogue")
        .select("*")
        .order("medicine_name");
      if (error) throw error;
      return (data ?? []) as MedicineCatalogueItem[];
    },
  });

  const categories = React.useMemo(() => {
    const set = new Set<string>();
    for (const m of medicines) {
      if (m.category) set.add(m.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [medicines]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (categoryFilter !== "all" && (m.category ?? "") !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.medicine_name.toLowerCase().includes(q) ||
        (m.generic_name ?? "").toLowerCase().includes(q) ||
        (m.category ?? "").toLowerCase().includes(q) ||
        (m.strength ?? "").toLowerCase().includes(q)
      );
    });
  }, [medicines, search, categoryFilter]);

  React.useEffect(() => {
    setPage(0);
  }, [search, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const paged = React.useMemo(
    () => filtered.slice(safePage * pageSize, (safePage + 1) * pageSize),
    [filtered, safePage],
  );

  const openModal = (item?: MedicineCatalogueItem) => {
    if (item) {
      setEditing(item);
      setMedicineName(item.medicine_name);
      setGenericName(item.generic_name ?? "");
      setCategory(item.category ?? "");
      setStrength(item.strength ?? "");
      setDosageForm(item.dosage_form ?? "Tablet");
      setDefaultDosage(item.default_dosage ?? "");
      setDefaultFrequency(item.default_frequency ?? "");
      setDefaultDuration(item.default_duration ?? "");
      setDefaultRoute(item.default_route ?? "Oral");
      setDefaultFoodTiming(item.default_food_timing ?? "After Food");
      setDefaultInstructions(item.default_instructions ?? "");
    } else {
      setEditing(null);
      setMedicineName("");
      setGenericName("");
      setCategory("");
      setStrength("");
      setDosageForm("Tablet");
      setDefaultDosage("1 Tab");
      setDefaultFrequency("Twice daily (1-0-1)");
      setDefaultDuration("5 days");
      setDefaultRoute("Oral");
      setDefaultFoodTiming("After Food");
      setDefaultInstructions("");
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medicineName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        medicine_name: medicineName.trim(),
        generic_name: genericName.trim() || null,
        category: category.trim() || null,
        strength: strength.trim() || null,
        dosage_form: dosageForm.trim() || "Tablet",
        default_dosage: defaultDosage.trim() || null,
        default_frequency: defaultFrequency.trim() || null,
        default_duration: defaultDuration.trim() || null,
        default_route: defaultRoute.trim() || "Oral",
        default_food_timing: defaultFoodTiming.trim() || "After Food",
        default_instructions: defaultInstructions.trim() || null,
      };
      if (editing) {
        const { error } = await supabase
          .from("medicine_catalogue")
          .update(payload)
          .eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("medicine_catalogue")
          .insert({ ...payload, created_by: profile?.id ?? null });
        if (error) throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ["medicine-catalogue-all"] });
      await queryClient.invalidateQueries({ queryKey: ["medicine-catalogue-active"] });
      setModalOpen(false);
      notify("success", editing ? "Medicine updated" : "Medicine added");
    } catch (err) {
      notify("error", "Save failed", getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: MedicineCatalogueItem) => {
    const { error } = await supabase.from("medicine_catalogue").delete().eq("id", item.id);
    if (error) {
      notify("error", "Delete failed", error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["medicine-catalogue-all"] });
    await queryClient.invalidateQueries({ queryKey: ["medicine-catalogue-active"] });
    notify("success", "Removed from catalogue");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Pill className="h-5 w-5 text-medical-600" />
            <span>Medicine Catalogue</span>
            <Badge variant="blue">{medicines.length} medicines</Badge>
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Standardized clinic medicines with editable default dosages and frequencies for fast prescribing.
          </p>
        </div>
        {canEdit && (
          <Button onClick={() => openModal()}>
            <Plus className="h-4 w-4" />
            <span>Add Medicine</span>
          </Button>
        )}
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[260px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicines by brand, generic, strength, or category..."
            />
          </div>
          <div className="w-64">
            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">All Categories ({medicines.length})</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>
          <div className="ml-auto text-xs text-slate-500">
            Showing {filtered.length === 0 ? 0 : safePage * pageSize + 1}–
            {Math.min((safePage + 1) * pageSize, filtered.length)} of {filtered.length}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 font-semibold uppercase text-slate-500">
              <th className="px-4 py-3">Medicine</th>
              <th className="px-4 py-3">Generic</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Default Dose / Freq</th>
              <th className="px-4 py-3">Duration / Timing</th>
              {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  Loading medicines...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  No medicines found.
                </td>
              </tr>
            ) : (
              paged.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{m.medicine_name}</div>
                    <div className="text-[11px] text-slate-500">
                      {m.dosage_form} {m.strength ? `• ${m.strength}` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{m.generic_name || "—"}</td>
                  <td className="px-4 py-3">
                    {m.category ? <Badge variant="teal">{m.category}</Badge> : "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {m.default_dosage || "—"} • {m.default_frequency || "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {m.default_duration || "—"} ({m.default_food_timing || "After Food"})
                  </td>
                  {canEdit && (
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="ghost" onClick={() => openModal(m)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(m)}>
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
            <span>
              Page {safePage + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Medicine" : "Add Medicine to Catalogue"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <Label required>Medicine Name</Label>
              <Input
                required
                value={medicineName}
                onChange={(e) => setMedicineName(e.target.value)}
                placeholder="e.g., Tab. Augmentin 625 Duo"
              />
            </div>
            <div>
              <Label>Generic Name</Label>
              <Input value={genericName} onChange={(e) => setGenericName(e.target.value)} />
            </div>
            <div>
              <Label>Category</Label>
              <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Antibiotic" />
            </div>
            <div>
              <Label>Strength</Label>
              <Input value={strength} onChange={(e) => setStrength(e.target.value)} placeholder="625 mg" />
            </div>
            <div>
              <Label>Dosage Form</Label>
              <Input value={dosageForm} onChange={(e) => setDosageForm(e.target.value)} placeholder="Tablet" />
            </div>
            <div>
              <Label>Default Dosage</Label>
              <Input value={defaultDosage} onChange={(e) => setDefaultDosage(e.target.value)} />
            </div>
            <div>
              <Label>Default Frequency</Label>
              <Input value={defaultFrequency} onChange={(e) => setDefaultFrequency(e.target.value)} />
            </div>
            <div>
              <Label>Default Duration</Label>
              <Input value={defaultDuration} onChange={(e) => setDefaultDuration(e.target.value)} />
            </div>
            <div>
              <Label>Default Food Timing</Label>
              <Input value={defaultFoodTiming} onChange={(e) => setDefaultFoodTiming(e.target.value)} />
            </div>
            <div>
              <Label>Default Route</Label>
              <Input value={defaultRoute} onChange={(e) => setDefaultRoute(e.target.value)} />
            </div>
            <div className="col-span-2">
              <Label>Default Instructions</Label>
              <Textarea
                value={defaultInstructions}
                onChange={(e) => setDefaultInstructions(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Medicine"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
