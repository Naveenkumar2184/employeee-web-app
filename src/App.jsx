import { useEffect, useMemo, useState } from "react";

const API_BASE_URL =
  import.meta.env.VITE_API_URL ||
  "https://employee-service-hfy5.onrender.com/api/employees";

const EMPTY_FORM = {
  name: "",
  email: "",
  department: "",
  salary: "",
};

const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #6366f1, #8b5cf6)",
  "linear-gradient(135deg, #06b6d4, #3b82f6)",
  "linear-gradient(135deg, #10b981, #059669)",
  "linear-gradient(135deg, #f59e0b, #ea580c)",
  "linear-gradient(135deg, #ec4899, #e11d48)",
];

function getInitials(name) {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarGradient(id) {
  return AVATAR_GRADIENTS[Math.abs(Number(id) || 0) % AVATAR_GRADIENTS.length];
}

function formatCurrency(value) {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (Number.isNaN(num)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(num);
}

async function parseError(response) {
  try {
    const text = await response.text();
    if (!text) return `Request failed (${response.status})`;
    try {
      const json = JSON.parse(text);
      return json.message || json.error || text;
    } catch {
      return text;
    }
  } catch {
    return `Request failed (${response.status})`;
  }
}

export default function App() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [wakingUp, setWakingUp] = useState(false);

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  const [editingId, setEditingId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [toasts, setToasts] = useState([]);

  function addToast(message, type = "info") {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }

  async function loadEmployees() {
    setLoading(true);
    setError("");
    const wakeTimer = setTimeout(() => setWakingUp(true), 3000);

    try {
      const res = await fetch(API_BASE_URL);
      if (!res.ok) throw new Error(await parseError(res));
      const data = await res.json();
      setEmployees(data);
    } catch (err) {
      setError(`Failed to load employees: ${err.message}`);
    } finally {
      clearTimeout(wakeTimer);
      setWakingUp(false);
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEmployees();
  }, []);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") {
        setIsFormOpen(false);
        setDeleteTarget(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const departments = useMemo(() => {
    return [
      ...new Set(
        employees.map((e) => (e.department || "").trim()).filter(Boolean)
      ),
    ].sort();
  }, [employees]);

  const avgSalary = useMemo(() => {
    const salaries = employees
      .map((e) => Number(e.salary))
      .filter((s) => !Number.isNaN(s) && s > 0);
    if (!salaries.length) return 0;
    return salaries.reduce((sum, s) => sum + s, 0) / salaries.length;
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = employees.filter((emp) => {
      const matchesDept =
        !departmentFilter || (emp.department || "").trim() === departmentFilter;
      const matchesQuery =
        !q ||
        (emp.name || "").toLowerCase().includes(q) ||
        (emp.email || "").toLowerCase().includes(q) ||
        (emp.department || "").toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "name") return (a.name || "").localeCompare(b.name || "");
      if (sortBy === "salary-desc")
        return (Number(b.salary) || 0) - (Number(a.salary) || 0);
      return (b.id || 0) - (a.id || 0);
    });
  }, [employees, search, departmentFilter, sortBy]);

  function openCreateModal() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setIsFormOpen(true);
  }

  function openEditModal(emp) {
    setEditingId(emp.id);
    setForm({
      name: emp.name || "",
      email: emp.email || "",
      department: emp.department || "",
      salary: emp.salary ?? "",
    });
    setIsFormOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    const salaryStr = String(form.salary).trim();
    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      department: form.department.trim() || null,
      salary: salaryStr === "" ? null : Number(salaryStr),
    };

    setSaving(true);
    try {
      const url = editingId ? `${API_BASE_URL}/${editingId}` : API_BASE_URL;
      const method = editingId ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(await parseError(res));

      setIsFormOpen(false);
      addToast(editingId ? "Employee updated" : "Employee created", "success");
      await loadEmployees();
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(await parseError(res));

      setDeleteTarget(null);
      addToast("Employee deleted", "success");
      await loadEmployees();
    } catch (err) {
      addToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div>
            <h1>Employee Directory</h1>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            className="btn btn-secondary"
            type="button"
            onClick={loadEmployees}
            disabled={loading}
          >
            Refresh
          </button>
          <button
            className="btn btn-primary"
            type="button"
            onClick={openCreateModal}
          >
            + Add Employee
          </button>
        </div>
      </header>

      <section className="stats-grid">
        <div className="stat-card">
          <div>
            <span className="stat-label">Total Employees</span>
            <strong className="stat-value">{employees.length}</strong>
          </div>
          <div className="stat-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
          </div>
        </div>

        <div className="stat-card">
          <div>
            <span className="stat-label">Departments</span>
            <strong className="stat-value">{departments.length}</strong>
          </div>
          <div className="stat-icon amber" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
          </div>
        </div>

        <div className="stat-card">
          <div>
            <span className="stat-label">Average Salary</span>
            <strong className="stat-value">{formatCurrency(avgSalary)}</strong>
          </div>
          <div className="stat-icon green" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="12" y1="1" x2="12" y2="23" />
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="toolbar">
          <div className="search-wrap">
            <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              className="input"
              placeholder="Search by name, email, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search employees"
            />
          </div>

          <select
            className="input select"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
          >
            <option value="">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            className="input select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort employees"
          >
            <option value="newest">Newest First</option>
            <option value="name">Name (A–Z)</option>
            <option value="salary-desc">Salary (High–Low)</option>
          </select>
        </div>

        {wakingUp && (
          <div className="status-banner">
            Waking up the Render backend (free tier can take ~30s on first request)...
          </div>
        )}
        {error && <div className="status-banner error">{error}</div>}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Email</th>
                <th>Department</th>
                <th>Salary</th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row}>
                    <td><div className="skeleton" style={{ width: "160px" }} /></td>
                    <td><div className="skeleton" style={{ width: "180px" }} /></td>
                    <td><div className="skeleton" style={{ width: "100px" }} /></td>
                    <td><div className="skeleton" style={{ width: "80px" }} /></td>
                    <td><div className="skeleton" style={{ width: "110px", marginLeft: "auto" }} /></td>
                  </tr>
                ))
              ) : filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan="5" className="empty-cell">
                    {employees.length === 0
                      ? 'No employees yet. Click "+ Add Employee" to create one.'
                      : "No employees match your current search or filter."}
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => (
                  <tr key={emp.id}>
                    <td>
                      <div className="emp-cell">
                        <div
                          className="avatar"
                          style={{ background: getAvatarGradient(emp.id) }}
                        >
                          {getInitials(emp.name)}
                        </div>
                        <div>
                          <div className="emp-name">{emp.name}</div>
                          <div className="emp-id">ID #{emp.id}</div>
                        </div>
                      </div>
                    </td>
                    <td className="email-cell">{emp.email}</td>
                    <td>
                      {emp.department ? (
                        <span className="dept-pill">{emp.department}</span>
                      ) : (
                        <span className="email-cell">—</span>
                      )}
                    </td>
                    <td className="salary-cell">{formatCurrency(emp.salary)}</td>
                    <td className="actions-col">
                      <button
                        className="btn btn-secondary btn-sm"
                        type="button"
                        onClick={() => openEditModal(emp)}
                      >
                        Edit
                      </button>{" "}
                      <button
                        className="btn btn-danger-ghost btn-sm"
                        type="button"
                        onClick={() => setDeleteTarget(emp)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {isFormOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setIsFormOpen(false)}
        >
          <div className="modal">
            <div className="modal-header">
              <h2>{editingId ? `Edit Employee #${editingId}` : "Add Employee"}</h2>
              <button
                className="icon-btn"
                type="button"
                aria-label="Close"
                onClick={() => setIsFormOpen(false)}
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSave}>
              <div className="form-group">
                <label htmlFor="nameInput">Full Name *</label>
                <input
                  id="nameInput"
                  className="input"
                  required
                  autoFocus
                  placeholder="e.g. Jane Doe"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label htmlFor="emailInput">Email Address *</label>
                <input
                  id="emailInput"
                  type="email"
                  className="input"
                  required
                  placeholder="e.g. jane@company.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label htmlFor="departmentInput">Department</label>
                <input
                  id="departmentInput"
                  className="input"
                  placeholder="e.g. Engineering"
                  value={form.department}
                  onChange={(e) =>
                    setForm({ ...form, department: e.target.value })
                  }
                />
              </div>
              <div className="form-group">
                <label htmlFor="salaryInput">Annual Salary (USD)</label>
                <input
                  id="salaryInput"
                  type="number"
                  className="input"
                  min="0"
                  step="0.01"
                  placeholder="e.g. 85000"
                  value={form.salary}
                  onChange={(e) => setForm({ ...form, salary: e.target.value })}
                />
              </div>
              <div className="modal-footer">
                <button
                  className="btn btn-secondary"
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                >
                  Cancel
                </button>
                <button className="btn btn-primary" type="submit" disabled={saving}>
                  {saving ? "Saving..." : editingId ? "Update Employee" : "Create Employee"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setDeleteTarget(null)}
        >
          <div className="modal modal-sm">
            <div className="modal-header">
              <h2>Delete Employee</h2>
              <button
                className="icon-btn"
                type="button"
                aria-label="Close"
                onClick={() => setDeleteTarget(null)}
              >
                &times;
              </button>
            </div>
            <p className="delete-text">
              Are you sure you want to delete <strong>{deleteTarget.name}</strong> ({deleteTarget.email})? This action cannot be undone.
            </p>
            <div className="modal-footer">
              <button
                className="btn btn-secondary"
                type="button"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                className="btn btn-danger"
                type="button"
                disabled={deleting}
                onClick={handleDelete}
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
}
