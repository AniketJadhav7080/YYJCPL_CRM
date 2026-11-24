import { useState, useMemo } from "react";
import DataTable, { type Column } from "../../components/DataTable";
import Panel from "../../components/Panel";
import Avatar from "../../components/Avatar";
import { useCrud } from "../../lib/useCrud";
import { useAuth } from "../../contexts/AuthContext";
import { Eye, AlertCircle } from "lucide-react";

interface Student {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  course: string | null;
  status: string;
  photo_url: string | null;
  client_id: string | null;
}

interface Staff {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  department: string | null;
  designation: string | null;
  status: string;
  photo_url: string | null;
  client_id: string | null;
}

export default function VendorPortal() {
  const { user } = useAuth();
  const { data: students, loading: studentsLoading, supabase } = useCrud<Student>("students", ["full_name", "email", "course", "status"]);
  const { data: staff, loading: staffLoading } = useCrud<Staff>("staff", ["full_name", "email", "department", "designation", "status"]);
  const [activeTab, setActiveTab] = useState("students");
  const [changeModal, setChangeModal] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [staffSearch, setStaffSearch] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const visibleStudents = useMemo(() => {
    const mine = user?.client_id ? students.filter((s) => s.client_id === user.client_id) : students;
    const q = studentSearch.trim().toLowerCase();
    if (!q) return mine;
    return mine.filter((s) => [s.full_name, s.email, s.course, s.status].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [students, user?.client_id, studentSearch]);

  const visibleStaff = useMemo(() => {
    const mine = user?.client_id ? staff.filter((s) => s.client_id === user.client_id) : staff;
    const q = staffSearch.trim().toLowerCase();
    if (!q) return mine;
    return mine.filter((s) => [s.full_name, s.email, s.department, s.designation, s.status].some((v) => String(v || "").toLowerCase().includes(q)));
  }, [staff, user?.client_id, staffSearch]);

  const _openChangeRequest = (table: "students" | "staff", record: Student | Staff, field: string, _label: string) => {
    const current = String(record[field as keyof typeof record] || "");
    setChangeForm({ table, recordId: record.id, field, currentValue: current, requestedValue: "", note: "" });
    setChangeModal(true);
  };

  const studentColumns = useMemo((): Column<any>[] => [
    { key: "full_name", label: "Name", render: (s) => (
      <div className="flex items-center gap-2.5">
        <Avatar src={s.photo_url} name={s.full_name} size={32} />
        <span className="font-medium">{s.full_name}</span>
      </div>
    )},
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "course", label: "Course" },
    { key: "status", label: "Status", render: (s) => (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
        s.status === "active" ? "bg-green-100 text-green-700" :
        s.status === "inactive" ? "bg-red-100 text-red-700" :
        "bg-yellow-100 text-yellow-700"
      }`}>{s.status}</span>
    )},
    { key: "actions", label: "Actions", render: (s) => (
      <div className="flex items-center gap-2">
        <button onClick={() => _openChangeRequest("students", s, "email", "Email")} title="Request email change" className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"><AlertCircle size={15} /></button>
        <button onClick={() => _openChangeRequest("students", s, "phone", "Phone")} title="Request phone change" className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"><AlertCircle size={15} /></button>
        <button onClick={() => _openChangeRequest("students", s, "course", "Course")} title="Request course change" className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"><AlertCircle size={15} /></button>
      </div>
    )},
  ], []);

  const staffColumns = useMemo((): Column<any>[] => [
    { key: "full_name", label: "Name", render: (s) => (
      <div className="flex items-center gap-2.5">
        <Avatar src={s.photo_url} name={s.full_name} size={32} />
        <span className="font-medium">{s.full_name}</span>
      </div>
    )},
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "department", label: "Department" },
    { key: "designation", label: "Designation" },
    { key: "status", label: "Status", render: (s) => (
      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
        s.status === "active" ? "bg-green-100 text-green-700" :
        s.status === "inactive" ? "bg-red-100 text-red-700" :
        "bg-yellow-100 text-yellow-700"
      }`}>{s.status}</span>
    )},
    { key: "actions", label: "Actions", render: (s) => (
      <div className="flex items-center gap-2">
        <button onClick={() => _openChangeRequest("staff", s, "email", "Email")} title="Request email change" className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"><AlertCircle size={15} /></button>
        <button onClick={() => _openChangeRequest("staff", s, "phone", "Phone")} title="Request phone change" className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"><AlertCircle size={15} /></button>
        <button onClick={() => _openChangeRequest("staff", s, "department", "Department")} title="Request department change" className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition cursor-pointer"><AlertCircle size={15} /></button>
      </div>
    )},
  ], []);
  const [changeForm, setChangeForm] = useState<{ table: string; recordId: string; field: string; currentValue: string; requestedValue: string; note: string }>({
    table: "", recordId: "", field: "", currentValue: "", requestedValue: "", note: ""
  });

  const submitChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!user?.client_id) { setSubmitError("Your account is not linked to a client. Contact admin."); return; }
    const { error } = await supabase.from("change_requests").insert([{
      client_id: user.client_id,
      table_name: changeForm.table,
      record_id: changeForm.recordId,
      field: changeForm.field,
      current_value: changeForm.currentValue,
      requested_value: changeForm.requestedValue,
      note: changeForm.note,
      status: "pending",
    }]);
    if (error) { setSubmitError(error.message || "Failed to submit request"); return; }
    alert("Change request submitted. Admin will review.");
    setChangeModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Vendor Portal</h1>
        <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
          View Only Mode
        </span>
      </div>

      <div className="flex gap-3 border-b border-slate-200">
        <button onClick={() => setActiveTab("students")} className={`px-4 py-2 text-sm font-medium border-b-2 transition ${activeTab === "students" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
          <Eye size={16} className="inline mr-1" /> My Students
        </button>
        <button onClick={() => setActiveTab("staff")} className={`px-4 py-2 text-sm font-medium border-b-2 transition ${activeTab === "staff" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
          <Eye size={16} className="inline mr-1" /> My Staff
        </button>
      </div>

      {activeTab === "students" && (
        <Panel title="Students" action={null}>
          <DataTable
            title=""
            columns={studentColumns}
            data={visibleStudents}
            loading={studentsLoading}
            onAdd={undefined}
            searchPlaceholder="Search students..."
            searchQuery={studentSearch}
            onSearchChange={setStudentSearch}
            onEdit={undefined}
            onDelete={undefined}
          />
        </Panel>
      )}

      {activeTab === "staff" && (
        <Panel title="Staff" action={null}>
          <DataTable
            title=""
            columns={staffColumns}
            data={visibleStaff}
            loading={staffLoading}
            onAdd={undefined}
            searchPlaceholder="Search staff..."
            searchQuery={staffSearch}
            onSearchChange={setStaffSearch}
            onEdit={undefined}
            onDelete={undefined}
          />
        </Panel>
      )}

      {changeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Request Change</h3>
              <button onClick={() => setChangeModal(false)} className="text-slate-500 hover:text-slate-700">✕</button>
            </div>
            <form onSubmit={submitChangeRequest} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Field</label>
                <input value={changeForm.field} readOnly className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-slate-50" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Current Value</label>
                <input value={changeForm.currentValue} readOnly className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-slate-50" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Requested Value *</label>
                <input required value={changeForm.requestedValue} onChange={(e) => setChangeForm({ ...changeForm, requestedValue: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Note (optional)</label>
                <textarea value={changeForm.note} onChange={(e) => setChangeForm({ ...changeForm, note: e.target.value })} rows={2} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" placeholder="Why this change is needed..." />
              </div>
              {submitError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{submitError}</div>}
              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button type="button" onClick={() => setChangeModal(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition cursor-pointer">Submit Request</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}