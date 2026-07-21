"use client";

import { useState, useEffect } from "react";
import DataTable, { type Column } from "@/components/DataTable";
import Modal from "@/components/Modal";
import { useCrud } from "@/lib/useCrud";
import { FileText, Receipt as ReceiptIcon, Plus, BarChart3 } from "lucide-react";

interface Transaction {
  id: string; type: string; category: string | null; description: string | null;
  amount: number; transaction_date: string; reference: string | null;
}

const columns: Column<Transaction>[] = [
  { key: "type", label: "Type", render: (t) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${t.type === "income" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{t.type}</span> },
  { key: "category", label: "Category" }, { key: "description", label: "Description" },
  { key: "amount", label: "Amount", render: (t) => `₹${t.amount.toLocaleString("en-IN")}` },
  { key: "transaction_date", label: "Date", render: (t) => new Date(t.transaction_date).toLocaleDateString() },
];

const defaultForm = { type: "income" as const, category: "", description: "", amount: "", transaction_date: "", reference: "" };

export default function AccountsPage() {
  const { data, loading, searchQuery, search, fetch, remove: deleteTx, supabase } = useCrud<Transaction>("transactions", ["category", "description", "reference"]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [clients, setClients] = useState<{ id: string; company_name: string }[]>([]);

  const clientMap = clients.reduce((acc: any, c) => { acc[c.id] = c.company_name; return acc; }, {} as Record<string, string>);

  useEffect(() => {
    supabase.from("clients").select("id, company_name").then(({ data: d }) => { if (d) setClients(d); });
  }, []);

  // Sub-features
  const [showInvoices, setShowInvoices] = useState(false);
  const [showReceipts, setShowReceipts] = useState(false);
  const [showPnL, setShowPnL] = useState(false);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<any[]>([]);
  const [invoiceForm, setInvoiceForm] = useState({ invoice_number: `INV-${Date.now()}`, amount: "", tax_amount: "0", client_id: "", status: "draft" });
  const [receiptForm, setReceiptForm] = useState({ amount: "", receipt_date: "", method: "", reference: "" });
  const [submittingSub, setSubmittingSub] = useState(false);
  const [subModal, setSubModal] = useState(false);
  const [subModalType, setSubModalType] = useState("");

  const openAdd = () => { setEditing(null); setForm(defaultForm); setModalOpen(true); };
  const openEdit = (item: Transaction) => { setEditing(item); setForm({ type: item.type as any, category: item.category || "", description: item.description || "", amount: item.amount.toString(), transaction_date: item.transaction_date, reference: item.reference || "" }); setModalOpen(true); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    const payload = { type: form.type, category: form.category || null, description: form.description || null, amount: parseFloat(form.amount) || 0, transaction_date: form.transaction_date || new Date().toISOString().split("T")[0], reference: form.reference || null };
    const { error } = editing ? await supabase.from("transactions").update(payload).eq("id", editing.id) : await supabase.from("transactions").insert([payload]);
    if (error) { setFormError(error.message); setSubmitting(false); return; }
    setSubmitting(false);
    setModalOpen(false); fetch(searchQuery);
  };

  const handleDelete = async (item: Transaction) => { if (await deleteTx(item.id)) fetch(searchQuery); };

  const loadInvoices = async () => {
    setShowInvoices(true); setShowReceipts(false); setShowPnL(false);
    const { data: d } = await supabase.from("invoices").select("*").order("created_at", { ascending: false });
    if (d) setInvoices(d);
  };
  const loadReceipts = async () => {
    setShowReceipts(true); setShowInvoices(false); setShowPnL(false);
    const { data: d } = await supabase.from("receipts").select("*").order("created_at", { ascending: false });
    if (d) setReceipts(d);
  };
  const loadPnL = () => { setShowPnL(true); setShowInvoices(false); setShowReceipts(false); };

  const handleSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingSub(true);
    const table = subModalType === "invoice" ? "invoices" : "receipts";
    const payload = subModalType === "invoice"
      ? { ...invoiceForm, amount: parseFloat(invoiceForm.amount) || 0, tax_amount: parseFloat(invoiceForm.tax_amount) || 0, total: (parseFloat(invoiceForm.amount) || 0) + (parseFloat(invoiceForm.tax_amount) || 0) }
      : { ...receiptForm, amount: parseFloat(receiptForm.amount) || 0, receipt_date: receiptForm.receipt_date || new Date().toISOString().split("T")[0] };
    const { error } = await supabase.from(table).insert([payload]);
    if (error) { setSubmittingSub(false); return; }
    setSubmittingSub(false);
    setSubModal(false); setSubModalType(""); setInvoiceForm({ invoice_number: `INV-${Date.now()}`, amount: "", tax_amount: "0", client_id: "", status: "draft" }); setReceiptForm({ amount: "", receipt_date: "", method: "", reference: "" }); subModalType === "invoice" ? loadInvoices() : loadReceipts();
  };

  const totalIncome = data.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = data.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);

  return (
    <div>
      {/* Summary Bar */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-green-50 rounded-xl p-4 border border-green-200"><p className="text-xs text-green-600 font-medium">Total Income</p><p className="text-xl font-bold text-green-700">₹{totalIncome.toLocaleString("en-IN")}</p></div>
        <div className="bg-red-50 rounded-xl p-4 border border-red-200"><p className="text-xs text-red-600 font-medium">Total Expenses</p><p className="text-xl font-bold text-red-700">₹{totalExpense.toLocaleString("en-IN")}</p></div>
        <div className="bg-blue-50 rounded-xl p-4 border border-blue-200"><p className="text-xs text-blue-600 font-medium">Net P&L</p><p className={`text-xl font-bold ${totalIncome - totalExpense >= 0 ? "text-green-700" : "text-red-700"}`}>₹{(totalIncome - totalExpense).toLocaleString("en-IN")}</p></div>
      </div>

      {/* Sub-module Buttons */}
      <div className="flex gap-3 mb-6">
        <button onClick={loadInvoices} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${showInvoices ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"}`}><FileText size={16} /> Invoices</button>
        <button onClick={loadReceipts} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${showReceipts ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"}`}><ReceiptIcon size={16} /> Receipts</button>
        <button onClick={loadPnL} className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition cursor-pointer ${showPnL ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:border-blue-300"}`}><BarChart3 size={16} /> P&L Report</button>
      </div>

      {/* Invoices */}
      {showInvoices && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Invoices</h2>
            <button onClick={() => { setSubModal(true); setSubModalType("invoice"); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> New Invoice</button>
          </div>
          {invoices.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No invoices yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["#", "Client", "Amount", "Tax", "Total", "Status", "Date"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{invoices.map((inv: any) => (
                  <tr key={inv.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">{inv.invoice_number}</td>
                    <td className="px-4 py-3">{clientMap[inv.client_id] || inv.client_id?.slice(0, 8) || "—"}</td>
                    <td className="px-4 py-3">₹{Number(inv.amount).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3">₹{Number(inv.tax_amount).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3 font-semibold">₹{Number(inv.total).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${inv.status === "paid" ? "bg-green-100 text-green-700" : inv.status === "overdue" ? "bg-red-100 text-red-700" : "bg-yellow-100 text-yellow-700"}`}>{inv.status}</span></td>
                    <td className="px-4 py-3">{new Date(inv.invoice_date || inv.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Receipts */}
      {showReceipts && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm mb-6">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h2 className="font-semibold text-slate-900">Receipts</h2>
            <button onClick={() => { setSubModal(true); setSubModalType("receipt"); }} className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium cursor-pointer"><Plus size={14} /> New Receipt</button>
          </div>
          {receipts.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No receipts yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-100">{["Amount", "Date", "Method", "Reference"].map((h) => <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase">{h}</th>)}</tr></thead>
                <tbody>{receipts.map((r: any) => (
                  <tr key={r.id} className="border-b border-slate-50 hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium">₹{Number(r.amount).toLocaleString("en-IN")}</td>
                    <td className="px-4 py-3">{new Date(r.receipt_date || r.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">{r.method || "—"}</td>
                    <td className="px-4 py-3">{r.reference || "—"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* P&L Report */}
      {showPnL && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 mb-6">
          <h2 className="font-semibold text-slate-900 mb-4">Profit & Loss Statement</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-slate-100"><span className="text-slate-600">Total Income</span><span className="font-semibold text-green-600">₹{totalIncome.toLocaleString("en-IN")}</span></div>
            <div className="flex justify-between py-2 border-b border-slate-100"><span className="text-slate-600">Total Expenses</span><span className="font-semibold text-red-600">₹{totalExpense.toLocaleString("en-IN")}</span></div>
            <div className="flex justify-between py-3 text-base"><span className="font-bold text-slate-900">Net {totalIncome - totalExpense >= 0 ? "Profit" : "Loss"}</span><span className={`font-bold ${totalIncome - totalExpense >= 0 ? "text-green-700" : "text-red-700"}`}>₹{(totalIncome - totalExpense).toLocaleString("en-IN")}</span></div>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-500 uppercase mb-2">GST Summary</h3>
            <p className="text-sm text-slate-500">GST reports require GST data linked to invoices.</p>
          </div>
        </div>
      )}

      {/* Transactions Table */}
      <DataTable title="Transactions" columns={columns} data={data} loading={loading} onAdd={openAdd} searchQuery={searchQuery} onSearchChange={search} searchPlaceholder="Search transactions..." onEdit={openEdit} onDelete={handleDelete} />

      {/* Transaction Form Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Edit Transaction" : "Add Transaction"}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Type *</label><select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as any })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="income">Income</option><option value="expense">Expense</option></select></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Category</label><input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Description</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount *</label><input type="number" required min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Date</label><input type="date" value={form.transaction_date} onChange={(e) => setForm({ ...form, transaction_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            <div><label className="block text-sm font-medium text-slate-700 mb-1">Reference</label><input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
          </div>
          {formError && <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">{formError}</div>}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submitting ? "Saving..." : editing ? "Update" : "Save Transaction"}</button>
          </div>
        </form>
      </Modal>

      {/* Invoice/Receipt Form Modal */}
      <Modal open={subModal} onClose={() => { setSubModal(false); setSubModalType(""); }} title={subModalType === "invoice" ? "New Invoice" : "New Receipt"}>
        <form onSubmit={handleSubSubmit} className="space-y-4">
          {subModalType === "invoice" ? (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Invoice Number *</label><input required value={invoiceForm.invoice_number} onChange={(e) => setInvoiceForm({ ...invoiceForm, invoice_number: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Amount *</label><input type="number" required value={invoiceForm.amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Tax Amount</label><input type="number" value={invoiceForm.tax_amount} onChange={(e) => setInvoiceForm({ ...invoiceForm, tax_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Client</label><select value={invoiceForm.client_id} onChange={(e) => setInvoiceForm({ ...invoiceForm, client_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select Client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}</select></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Status</label><select value={invoiceForm.status} onChange={(e) => setInvoiceForm({ ...invoiceForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="draft">Draft</option><option value="sent">Sent</option><option value="paid">Paid</option></select></div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Amount *</label><input type="number" required value={receiptForm.amount} onChange={(e) => setReceiptForm({ ...receiptForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Receipt Date</label><input type="date" value={receiptForm.receipt_date} onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
              <div><label className="block text-sm font-medium text-slate-700 mb-1">Method</label><select value={receiptForm.method} onChange={(e) => setReceiptForm({ ...receiptForm, method: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"><option value="">Select</option><option value="cash">Cash</option><option value="bank_transfer">Bank Transfer</option><option value="cheque">Cheque</option><option value="upi">UPI</option></select></div>
              <div className="col-span-2"><label className="block text-sm font-medium text-slate-700 mb-1">Reference</label><input value={receiptForm.reference} onChange={(e) => setReceiptForm({ ...receiptForm, reference: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500" /></div>
            </div>
          )}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => { setSubModal(false); setSubModalType(""); }} className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition cursor-pointer">Cancel</button>
            <button type="submit" disabled={submittingSub} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">{submittingSub ? "Saving..." : "Save"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
