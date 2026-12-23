// Change history
// - 2026-12-23: Added sortable student columns, a combined search across student name, student ID, and email, and a status filter in the class edit student management table.
// - 2026-12-17: Created admin class edit form component.

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, CheckSquare, FileUp, Pencil, Save, Search, Trash2, UserCheck, UserPlus, Users, X } from "lucide-react";

type ClassData = {
  id: string;
  name: string;
  description: string | null;
};

type Props = {
  initialClass: ClassData;
};

/** Shared JSON fetch helper that surfaces server error messages and codes. */
async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(typeof data.error === "string" ? data.error : "Request failed.") as ApiError;
    err.code = typeof data.code === "string" ? data.code : undefined;
    err.data = data;
    throw err;
  }
  return data;
}




type ClassMemberRef = {
  id: string;
  status: string;
  classId: string;
  class: { id: string; name: string; description: string | null };
};

type StudentMember = {
  id: string;
  status: string;
  joinedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    studentId: string | null;
    mustChangePassword: boolean;
    classMembers: ClassMemberRef[];
  };
};

type ClassDetail = {
  id: string;
  name: string;
  description: string | null;
  members: StudentMember[];
};

type ClassOption = {
  id: string;
  name: string;
  subject: string;
  studentCount: number;
};

type ManualDuplicate = {
  studentId: string;
  name: string | null;
  email: string;
};

type ImportDuplicate = {
  row: number;
  studentId: string;
  name: string;
  existingId: string;
  existingName: string | null;
  existingEmail: string;
  alreadyMember: boolean;
};

type ImportReport = {
  total: number;
  created: number;
  linked: number;
  assigned: number;
  overwritten: number;
  rejected: number;
  alreadyMember: number;
  failed: number;
  temporaryPassword: string;
  errors: { row: number; studentId?: string; message: string }[];
  duplicates?: ImportDuplicate[];
  requiresExistingAssignment?: boolean;
};

type ExistingStudentOption = {
  id: string;
  name: string | null;
  email: string;
  studentId: string | null;
  memberships: ClassMemberRef[];
};

type ApiError = Error & { code?: string; data?: { duplicate?: ManualDuplicate } };

type StudentSortField = "name" | "studentId" | "email" | "status";
type StudentSortDirection = "asc" | "desc";

function StudentSortHeader({
  label,
  field,
  sortField,
  sortDirection,
  onSort,
}: {
  label: string;
  field: StudentSortField;
  sortField: StudentSortField;
  sortDirection: StudentSortDirection;
  onSort: (field: StudentSortField) => void;
}) {
  const active = sortField === field;
  const SortIcon = !active ? ArrowUpDown : sortDirection === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
      className="whitespace-nowrap px-3 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300"
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        title={`Sort by ${label.toLowerCase()}`}
        className={`inline-flex items-center gap-1.5 transition hover:text-teal-700 dark:hover:text-teal-300 ${active ? "text-teal-800 dark:text-teal-300" : ""}`}
      >
        {label}
        <SortIcon className="h-3.5 w-3.5" />
      </button>
    </th>
  );
}

/** Generates the placeholder email preview used by the manual add-student form. */
function previewStudentEmail(studentId: string) {
  const slug = studentId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "-").replace(/^-+|-+$/g, "");
  return slug ? `${slug}@studylea.com` : "";
}


export default function AdminClassEditForm({ initialClass }: Props) {
  const [name, setName] = useState(initialClass.name);
  const [description, setDescription] = useState(initialClass.description || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function saveClass(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/admin/classes/${initialClass.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name, description }),
      });
      setNotice("Class updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the class.");
    } finally {
      setBusy(false);
    }
  }

  const fieldClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-slate-900 dark:text-white";

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/admin/classes" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Classes
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Edit Class</span>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Class Management</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Edit "{initialClass.name}"</h1>
        </div>

        {error && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X className="h-4 w-4" /></button>
          </div>
        )}
        {notice && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice"><X className="h-4 w-4" /></button>
          </div>
        )}

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <form onSubmit={saveClass} className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 col-span-2 md:col-span-1">Class
              <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} />
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200 col-span-2 md:col-span-1">Description (optional)
              <input maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} className={fieldClass} />
            </label>
            <div className="col-span-2 md:col-span-2 flex justify-end gap-3">
              <Link href="/admin/classes" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
                <ArrowLeft className="h-4 w-4" /> Back
              </Link>
              <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                {busy ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </section>

        <ClassStudentsManager classid={initialClass.id} />
      </div>
    </main>
  );
}

function ClassStudentsManager({ classid }: { classid: string }) {
  const [classroom, setClassroom] = useState<ClassDetail | null>(null);
  const [allClasses, setAllClasses] = useState<ClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "BLOCKED">("ALL");
  const [sortField, setSortField] = useState<StudentSortField>("name");
  const [sortDirection, setSortDirection] = useState<StudentSortDirection>("asc");

  // Manual add-student form state.
  const [studentId, setStudentId] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [addDuplicate, setAddDuplicate] = useState<ManualDuplicate | null>(null);

  // CSV import modal state.
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<ImportReport | null>(null);
  // Follow-up prompt shown after new rows are imported, asking whether flagged existing students should be assigned to this class.
  const [existingAssignmentState, setExistingAssignmentState] = useState<"none" | "pending" | "done" | "skipped">("none");
  const [existingAssignMessage, setExistingAssignMessage] = useState("");

  // Edit student modal state.
  const [editMember, setEditMember] = useState<StudentMember | null>(null);
  const [editName, setEditName] = useState("");
  const [editStudentId, setEditStudentId] = useState("");
  const [editPassword, setEditPassword] = useState("");

  // Re-assignment modal state (one student or selected students).
  const [moveRequest, setMoveRequest] = useState<{ memberIds: string[]; label: string } | null>(null);
  const [moveTargetId, setMoveTargetId] = useState("");

  // Assign existing student from User table modal state.
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignSearch, setAssignSearch] = useState("");
  const [allStudents, setAllStudents] = useState<ExistingStudentOption[]>([]);
  const [pendingAssignStudent, setPendingAssignStudent] = useState<{
    student: ExistingStudentOption;
    existingClassNames: string[];
  } | null>(null);

  /**
   * Loads this class's members plus the list of other classes that can be
   * chosen as re-assignment destinations.
   */
  async function load() {
    try {
      setLoading(true);
      const [detail, classesData] = await Promise.all([
        requestJson(`/api/admin/classes/${classid}/students`),
        requestJson("/api/admin/classes"),
      ]);
      const loaded = (detail.classroom || null) as ClassDetail | null;
      setClassroom(loaded);
      setAllClasses((classesData.classes || []) as ClassOption[]);
      setSelectedIds((current) => loaded
        ? current.filter((id) => loaded.members.some((member) => member.id === id))
        : []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the class students.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classid]);

  const students = classroom ? classroom.members : [];
  const otherClasses = allClasses.filter((item) => item.id !== classid);
  const hasActiveFilters = Boolean(searchQuery.trim() || statusFilter !== "ALL");

  const filteredStudents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return students.filter((member) => {
      if (query) {
        const matchesQuery =
          (member.user.name ?? "").toLowerCase().includes(query) ||
          (member.user.studentId ?? "").toLowerCase().includes(query) ||
          (member.user.email ?? "").toLowerCase().includes(query);
        if (!matchesQuery) return false;
      }
      if (statusFilter !== "ALL" && member.status.toUpperCase() !== statusFilter) return false;
      return true;
    });
  }, [students, searchQuery, statusFilter]);

  const sortedStudents = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1;
    const valueFor = (member: StudentMember) => {
      if (sortField === "name") return (member.user.name ?? "").toLowerCase();
      if (sortField === "studentId") return (member.user.studentId ?? "").toLowerCase();
      if (sortField === "email") return (member.user.email ?? "").toLowerCase();
      return member.status.toLowerCase();
    };
    return [...filteredStudents].sort((a, b) => {
      const aValue = valueFor(a);
      const bValue = valueFor(b);
      const aEmpty = aValue.length === 0;
      const bEmpty = bValue.length === 0;
      if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
      return aValue.localeCompare(bValue, undefined, { numeric: true, sensitivity: "base" }) * direction;
    });
  }, [filteredStudents, sortField, sortDirection]);

  const allSelected = sortedStudents.length > 0 && sortedStudents.every((member) => selectedIds.includes(member.id));

  function toggleSelect(memberId: string) {
    setSelectedIds((current) => current.includes(memberId) ? current.filter((id) => id !== memberId) : [...current, memberId]);
  }

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds((current) => current.filter((id) => !sortedStudents.some((member) => member.id === id)));
    } else {
      setSelectedIds((current) => Array.from(new Set([...current, ...sortedStudents.map((member) => member.id)])));
    }
  }

  function handleSort(field: StudentSortField) {
    if (sortField === field) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  }

  function clearStudentFilters() {
    setSearchQuery("");
    setStatusFilter("ALL");
  }

  function resetAddForm() {
    setStudentId("");
    setName("");
    setPassword("");
    setAddDuplicate(null);
  }

  /**
   * Adds a student account to this class. The account is created (or updated
   * when the admin chooses overwrite for a duplicate Student ID) and assigned
   * to this class through the admin student API.
   */
  async function submitAdd(duplicateAction?: "overwrite" | "reject") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson("/api/admin/students", {
        method: "POST",
        body: JSON.stringify({
          studentId,
          name,
          password,
          classIds: [classid],
          ...(duplicateAction ? { duplicateAction } : {}),
        }),
      });
      setNotice(data.overwritten
        ? `Existing student overwritten and assigned to this class. Temporary password: ${data.temporaryPassword}`
        : `Student added to this class${data.temporaryPassword ? ` with temporary password ${data.temporaryPassword}` : ""}. They must change it on first sign-in.`);
      resetAddForm();
      await load();
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.code === "DUPLICATE_STUDENT_ID" && apiError.data?.duplicate) {
        setAddDuplicate(apiError.data.duplicate);
        return;
      }
      if (apiError.code === "DUPLICATE_REJECTED") {
        setNotice("Entry rejected — a student with that Student ID already exists.");
        setAddDuplicate(null);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not add the student.");
    } finally {
      setBusy(false);
    }
  }

  async function addStudent(event: React.FormEvent) {
    event.preventDefault();
    await submitAdd();
  }

  function openImport() {
    setImportOpen(true);
    setImportFile(null);
    setImportResult(null);
    setExistingAssignmentState("none");
    setExistingAssignMessage("");
    setError("");
  }

  async function openAssignExisting() {
    setAssignOpen(true);
    setAssignSearch("");
    setPendingAssignStudent(null);
    setError("");
    setAssignLoading(true);
    try {
      const data = await requestJson("/api/admin/students");
      setAllStudents((data.students || []) as ExistingStudentOption[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load existing students.");
    } finally {
      setAssignLoading(false);
    }
  }

  async function performAssignExisting(student: ExistingStudentOption) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson(`/api/admin/classes/${classid}/students`, {
        method: "POST",
        body: JSON.stringify({ userId: student.id }),
      });
      if (data.alreadyMember) {
        setNotice(data.message || `${student.name || student.email} is already in this class.`);
      } else {
        setNotice(`Assigned ${student.name || student.email} to ${classroom?.name || "this class"}.`);
      }
      setPendingAssignStudent(null);
      setAllStudents((curr) =>
        curr.map((item) =>
          item.id === student.id && !item.memberships.some((m) => m.classId === classid && m.status === "ACTIVE")
            ? {
                ...item,
                memberships: [
                  ...item.memberships,
                  {
                    id: `tmp-${Date.now()}`,
                    classId: classid,
                    status: "ACTIVE",
                    class: { id: classid, name: classroom?.name || "This class", description: null },
                  },
                ],
              }
            : item,
        ),
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign the student.");
    } finally {
      setBusy(false);
    }
  }

  function handleSelectExistingStudent(student: ExistingStudentOption) {
    const otherActiveClasses = student.memberships
      .filter((m) => m.classId !== classid && m.status === "ACTIVE")
      .map((m) => m.class.name);

    if (otherActiveClasses.length > 0) {
      setPendingAssignStudent({ student, existingClassNames: otherActiveClasses });
      return;
    }
    void performAssignExisting(student);
  }

  /**
   * Uploads a CSV of students to the selected class. New students are created
   * and assigned immediately; existing records are flagged in the response so
   * the admin can decide afterwards whether to assign them to this class.
   */
  async function runImport() {
    if (!importFile) {
      setError("Choose a CSV file to upload.");
      return;
    }
    setBusy(true);
    setError("");
    setExistingAssignMessage("");
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      formData.append("classId", classid);
      const response = await fetch("/api/admin/students/import", { method: "POST", body: formData });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not import students.");
      setImportResult(data as ImportReport);
      setExistingAssignmentState(data.requiresExistingAssignment ? "pending" : "none");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import students.");
    } finally {
      setBusy(false);
    }
  }

  async function importStudents(event: React.FormEvent) {
    event.preventDefault();
    await runImport();
  }

  /**
   * Confirms assigning the flagged existing student records to this class.
   * Sends their existing account IDs with overwrite/reject actions to the admin import endpoint.
   */
  async function assignFlaggedExisting() {
    const flagged = importResult?.duplicates ?? [];
    // Send all flagged students with "overwrite" action (assign to class)
    const studentActions = flagged.map((item) => ({
      studentId: item.existingId,
      action: "overwrite" as const,
    })).filter((item) => item.studentId);
    if (studentActions.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const data = await requestJson("/api/admin/students/import", {
        method: "POST",
        body: JSON.stringify({ existingStudentActions: studentActions, classroomIds: [classid] }),
      });
      setExistingAssignMessage(
        `Assigned ${Number(data.processed ?? 0)} existing ${Number(data.processed ?? 0) === 1 ? "student" : "students"} to this class (${Number(data.newAssignments ?? 0)} new classroom ${Number(data.newAssignments ?? 0) === 1 ? "assignment" : "assignments"}, ${Number(data.alreadyMember ?? 0)} already in this class).`,
      );
      setExistingAssignmentState("done");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign the existing students.");
    } finally {
      setBusy(false);
    }
  }

  /** Leaves flagged existing students unassigned; new accounts created in the import remain in the class. */
  function skipFlaggedExisting() {
    setExistingAssignMessage("Existing student records were not assigned to this class.");
    setExistingAssignmentState("skipped");
  }

  function openEdit(member: StudentMember) {
    setEditMember(member);
    setEditName(member.user.name || "");
    setEditStudentId(member.user.studentId || "");
    setEditPassword("");
    setError("");
  }

  /** Saves changes to the student's account details (not class membership). */
  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editMember) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/admin/students/${editMember.user.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName,
          studentId: editStudentId,
          ...(editPassword ? { password: editPassword } : {}),
        }),
      });
      setNotice(`Saved changes for ${editName || editMember.user.email}.`);
      setEditMember(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the student.");
    } finally {
      setBusy(false);
    }
  }

  /** Calls the admin bulk endpoint to remove selected students from this class. */
  async function removeFromClass(memberIds: string[], label: string) {
    if (memberIds.length === 0) return;
    if (!window.confirm(`Delete ${label} from "${classroom?.name}"? The student account will remain.`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson(`/api/admin/classes/${classid}/students/bulk`, {
        method: "POST",
        body: JSON.stringify({ action: "REMOVE", memberIds }),
      });
      const count = Number(data.deleted ?? 0);
      setNotice(`${count} ${count === 1 ? "student" : "students"} removed from this class. Their accounts still exist.`);
      setSelectedIds([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the selected students.");
    } finally {
      setBusy(false);
    }
  }

  function openMove(memberIds: string[], label: string) {
    setMoveRequest({ memberIds, label });
    setMoveTargetId(otherClasses[0]?.id || "");
    setError("");
  }

  /** Moves selected students from this class to the chosen destination class. */
  async function submitMove(event: React.FormEvent) {
    event.preventDefault();
    if (!moveRequest) return;
    setBusy(true);
    setError("");
    try {
      const data = await requestJson(`/api/admin/classes/${classid}/students/bulk`, {
        method: "POST",
        body: JSON.stringify({
          action: "MOVE",
          memberIds: moveRequest.memberIds,
          targetClassId: moveTargetId,
        }),
      });
      const count = Number(data.moved ?? 0);
      setNotice(`${count} ${count === 1 ? "student" : "students"} re-assigned to the selected class.`);
      setSelectedIds([]);
      setMoveRequest(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move the selected students.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-6">
        <section className="mb-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Student Management</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">{classroom ? classroom.name : "Loading…"}</h1>
          {classroom && (
            <p className="mt-1 text-sm font-semibold text-teal-900 dark:text-teal-200">
              {students.length} {students.length === 1 ? "student" : "students"}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={openImport} className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:text-teal-200 dark:hover:bg-white/5">
              <FileUp className="h-4 w-4" /> Import CSV to class
            </button>
            <button type="button" onClick={() => void openAssignExisting()} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200">
              <UserCheck className="h-4 w-4" /> Assign existing student
            </button>
          </div>
        </section>

        {error && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X className="h-4 w-4" /></button>
          </div>
        )}
        {notice && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice"><X className="h-4 w-4" /></button>
          </div>
        )}

        <section className="mb-6 rounded-3xl border border-sky-400 bg-sky-100 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <h2 className="flex items-center gap-2 text-xl font-black text-gray-900 dark:text-white"><UserPlus className="h-5 w-5" /> Add student manually</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
            New accounts sign in with their Student ID and the default password <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-xs dark:bg-white/10">00000</code>, and must change it on first sign-in.
          </p>
          <form onSubmit={addStudent} className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Student ID
              <input required maxLength={64} value={studentId} onChange={(event) => setStudentId(event.target.value)} placeholder="e.g. S12345" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Name
              <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="block text-sm font-bold text-slate-600 dark:text-slate-300">Email (generated)
              <input type="email" disabled value={previewStudentEmail(studentId)} placeholder="Generated from Student ID" className="mt-1 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-500 dark:border-white/10 dark:bg-slate-700/50 dark:text-slate-400" />
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Default password (optional)
              <input type="text" minLength={6} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Leave blank to use 00000" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            {addDuplicate && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 md:col-span-2 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
                <p className="font-bold">Student ID already exists</p>
                <p className="mt-1">
                  A student with Student ID <strong>{addDuplicate.studentId}</strong> already exists
                  {addDuplicate.name ? ` (${addDuplicate.name} · ${addDuplicate.email})` : ` (${addDuplicate.email})`}.
                  Choose whether to overwrite the existing student or reject this entry.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => submitAdd("overwrite")} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50">Overwrite existing student</button>
                  <button type="button" disabled={busy} onClick={() => submitAdd("reject")} className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-300/30 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-300/10">Reject entry</button>
                </div>
              </div>
            )}
            <div className="flex justify-end md:col-span-2">
              {!addDuplicate && (
                <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                  <UserPlus className="h-4 w-4" /> {busy ? "Saving…" : "Add student to class"}
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xl font-black text-gray-900 dark:text-white"><Users className="h-5 w-5" /> Class students</h2>
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              {hasActiveFilters ? `${sortedStudents.length} of ${students.length}` : students.length} {students.length === 1 ? "student" : "students"}
            </span>
          </div>

          {loading ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">Loading students…</p>
          ) : !classroom ? (
            <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">Class not found.</p>
          ) : students.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">No students in this class yet. Import a CSV or add a student above.</p>
          ) : (
            <>
              <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">Search students
                    <div className="relative mt-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Search by name, student ID, or email…"
                        aria-label="Search class students by name, student ID, or email"
                        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </label>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">Status
                    <select
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value as "ALL" | "ACTIVE" | "BLOCKED")}
                      aria-label="Filter class students by status"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="ALL">All statuses</option>
                      <option value="ACTIVE">Active</option>
                      <option value="BLOCKED">Blocked</option>
                    </select>
                  </label>
                </div>
                {hasActiveFilters && (
                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={clearStudentFilters}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-transparent dark:text-slate-200 dark:hover:bg-white/5"
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} disabled={busy || sortedStudents.length === 0} className="h-4 w-4 rounded border-slate-300 accent-teal-700" />
                    Select all ({sortedStudents.length})
                  </label>
                  {selectedIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{selectedIds.length} selected</span>
                      <button type="button" onClick={() => openMove(selectedIds, `${selectedIds.length} selected ${selectedIds.length === 1 ? "student" : "students"}`)} disabled={busy || otherClasses.length === 0} title={otherClasses.length === 0 ? "No other classes available" : undefined} className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-teal-300/30 dark:text-teal-200 dark:hover:bg-teal-300/10">
                        <ArrowRight className="h-3.5 w-3.5" /> Re-assign selected
                      </button>
                      <button type="button" onClick={() => removeFromClass(selectedIds, `${selectedIds.length} selected ${selectedIds.length === 1 ? "student" : "students"}`)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-200 dark:hover:bg-red-300/10">
                        <Trash2 className="h-3.5 w-3.5" /> Delete selected from class
                      </button>
                    </div>
                  )}
                </div>

                {sortedStudents.length === 0 ? (
                  <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                    <p>No students match the current filters.</p>
                    <button
                      type="button"
                      onClick={clearStudentFilters}
                      className="mt-3 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[880px] divide-y divide-slate-200 text-left text-sm dark:divide-white/10">
                      <thead className="bg-slate-50 dark:bg-white/5">
                        <tr>
                          <th scope="col" className="w-10 px-3 py-2.5">
                            <span className="sr-only">Select</span>
                          </th>
                          <StudentSortHeader label="Student Name" field="name" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                          <StudentSortHeader label="Student ID" field="studentId" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                          <StudentSortHeader label="Email" field="email" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                          <StudentSortHeader label="Status" field="status" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                          <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                        {sortedStudents.map((member) => {
                          const otherMemberships = member.user.classMembers.filter((item) => item.classId !== classid);
                          return (
                            <tr key={member.id} className={selectedIds.includes(member.id) ? "bg-teal-50/60 dark:bg-teal-300/5" : undefined}>
                              <td className="px-3 py-3 align-top">
                                <input type="checkbox" checked={selectedIds.includes(member.id)} onChange={() => toggleSelect(member.id)} disabled={busy} aria-label={`Select ${member.user.name || member.user.email}`} className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-teal-700" />
                              </td>
                              <td className="px-3 py-3">
                                <p className="text-sm font-bold text-slate-900 dark:text-white">{member.user.name || "Unnamed student"}</p>
                                {otherMemberships.length > 0 && (
                                  <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    Also in: {otherMemberships.map((item) => item.class.name).join(", ")}
                                  </p>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-3 py-3 text-sm text-slate-700 dark:text-slate-200">
                                {member.user.studentId || <span className="text-slate-400 dark:text-slate-500">Not set</span>}
                              </td>
                              <td className="break-all px-3 py-3 text-sm text-slate-700 dark:text-slate-200">{member.user.email}</td>
                              <td className="whitespace-nowrap px-3 py-3">
                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${member.status === "BLOCKED" ? "bg-red-100 text-red-700 dark:bg-red-300/15 dark:text-red-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-300/15 dark:text-emerald-200"}`}>{member.status === "BLOCKED" ? "Blocked" : "Active"}</span>
                              </td>
                              <td className="px-3 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button type="button" onClick={() => openEdit(member)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
                                    <Pencil className="h-3.5 w-3.5" /> Edit
                                  </button>
                                  <button type="button" onClick={() => openMove([member.id], member.user.name || member.user.email)} disabled={busy || otherClasses.length === 0} title={otherClasses.length === 0 ? "No other classes available" : undefined} className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-teal-300/30 dark:text-teal-200 dark:hover:bg-teal-300/10">
                                    <ArrowRight className="h-3.5 w-3.5" /> Re-assign
                                  </button>
                                  <button type="button" onClick={() => removeFromClass([member.id], member.user.name || member.user.email)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-200 dark:hover:bg-red-300/10">
                                    <Trash2 className="h-3.5 w-3.5" /> Delete from class
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

      {editMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveEdit} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">Edit student details</h3>
              <button type="button" onClick={() => setEditMember(null)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">Update the student's name or Student ID, or set a new temporary password.</p>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Student ID
              <input required maxLength={64} value={editStudentId} onChange={(event) => setEditStudentId(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Name
              <input required maxLength={120} value={editName} onChange={(event) => setEditName(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Reset temporary password (optional)
              <input type="text" minLength={6} maxLength={128} value={editPassword} onChange={(event) => setEditPassword(event.target.value)} placeholder="Leave blank to keep current password" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setEditMember(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">Cancel</button>
              <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950"><Save className="h-4 w-4" /> {busy ? "Saving…" : "Save student"}</button>
            </div>
          </form>
        </div>
      )}

      {moveRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={submitMove} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">Re-assign to another class</h3>
              <button type="button" onClick={() => setMoveRequest(null)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">
              Move <strong>{moveRequest.label}</strong> from <strong>{classroom?.name}</strong> to another class. They will be removed from this class and added to the destination class.
            </p>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Destination class
              <select required value={moveTargetId} onChange={(event) => setMoveTargetId(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                {otherClasses.map((item) => (
                  <option key={item.id} value={item.id}>{item.name} ({item.studentCount} students)</option>
                ))}
              </select>
            </label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setMoveRequest(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">Cancel</button>
              <button type="submit" disabled={busy || !moveTargetId} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950">
                <CheckSquare className="h-4 w-4" /> {busy ? "Moving…" : "Move students"}
              </button>
            </div>
          </form>
        </div>
      )}

      {assignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black text-navy dark:text-white">Assign existing student</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Select a student account from the user table to assign to <strong>{classroom?.name}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAssignOpen(false);
                  setPendingAssignStudent(null);
                }}
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {pendingAssignStudent && (
              <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
                <p className="font-bold">Student is already assigned to another class</p>
                <p className="mt-1">
                  <strong>{pendingAssignStudent.student.name || pendingAssignStudent.student.email}</strong>
                  {pendingAssignStudent.student.studentId ? ` (${pendingAssignStudent.student.studentId})` : ""} is already associated with:{" "}
                  <strong>{pendingAssignStudent.existingClassNames.join(", ")}</strong>.
                </p>
                <p className="mt-1">
                  Do you really want to assign this student to <strong>{classroom?.name}</strong>?
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void performAssignExisting(pendingAssignStudent.student)}
                    className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    {busy ? "Assigning…" : "Yes, add to class"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setPendingAssignStudent(null);
                      setNotice("Student assignment cancelled.");
                    }}
                    className="rounded-lg border border-amber-400 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-300/30 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-300/10"
                  >
                    No, cancel
                  </button>
                </div>
              </div>
            )}

            <label className="relative mb-4 block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={assignSearch}
                onChange={(event) => setAssignSearch(event.target.value)}
                placeholder="Search by name, Student ID, or email…"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>

            {assignLoading ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
                Loading students…
              </p>
            ) : (() => {
              const q = assignSearch.trim().toLowerCase();
              const filtered = allStudents.filter((student) => {
                if (!q) return true;
                return (
                  (student.name || "").toLowerCase().includes(q) ||
                  (student.studentId || "").toLowerCase().includes(q) ||
                  student.email.toLowerCase().includes(q)
                );
              });

              if (filtered.length === 0) {
                return (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
                    No matching student accounts found.
                  </p>
                );
              }

              return (
                <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                  {filtered.map((student) => {
                    const alreadyInThisClass = student.memberships.some(
                      (m) => m.classId === classid && m.status === "ACTIVE",
                    );
                    const otherClassesForStudent = student.memberships
                      .filter((m) => m.classId !== classid && m.status === "ACTIVE")
                      .map((m) => m.class.name);

                    return (
                      <li key={student.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {student.name || "Unnamed student"}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {student.studentId ? `Student ID: ${student.studentId} · ${student.email}` : student.email}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {alreadyInThisClass && (
                              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200">
                                Already in this class
                              </span>
                            )}
                            {otherClassesForStudent.length > 0 ? (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-300/15 dark:text-amber-200">
                                In class: {otherClassesForStudent.join(", ")}
                              </span>
                            ) : !alreadyInThisClass ? (
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                                No class assigned
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy || alreadyInThisClass}
                          onClick={() => handleSelectExistingStudent(student)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal-300 dark:text-slate-950"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {alreadyInThisClass ? "Assigned" : "Assign"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              );
            })()}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setAssignOpen(false);
                  setPendingAssignStudent(null);
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={importStudents} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">Import students to class</h3>
              <button type="button" onClick={() => setImportOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Upload students to <strong>{classroom?.name}</strong>. Each new student gets an account with email <strong>&lt;studentID&gt;@studylea.com</strong> that signs in with their <strong>studentID</strong> and the default password <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs dark:bg-white/10">00000</code>, and must change it on first sign-in.
            </p>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              <p className="font-bold">CSV format</p>
              <pre className="mt-2 overflow-x-auto font-mono">StudentID,Name{"\n"}S12345,Jane Doe{"\n"}S12346,John Smith</pre>
              <p className="mt-2">A header row is optional. Columns can be in either order if the header names are included.</p>
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">CSV file
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                required
                onChange={(event) => { setImportFile(event.target.files?.[0] ?? null); setImportResult(null); setExistingAssignmentState("none"); setExistingAssignMessage(""); }}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-700 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>

            {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</p>}

            {importResult && (
              <>
                <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
                  <p className="font-bold">Import complete</p>
                  <p className="mt-1">
                    {importResult.created} new {importResult.created === 1 ? "account" : "accounts"} created and assigned, {importResult.assigned} new classroom {importResult.assigned === 1 ? "assignment" : "assignments"} added, {(importResult.duplicates?.length ?? 0)} existing {(importResult.duplicates?.length ?? 0) === 1 ? "record" : "records"} flagged.
                  </p>
                  <p className="mt-1">Default password for new accounts: <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-xs text-teal-900 dark:bg-white/10 dark:text-teal-100">{importResult.temporaryPassword}</code></p>
                  {importResult.errors.length > 0 && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-300/20 dark:bg-red-950/40">
                      <p className="font-bold text-red-700 dark:text-red-200">{importResult.failed} {importResult.failed === 1 ? "row" : "rows"} skipped:</p>
                      <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs text-red-700 dark:text-red-200">
                        {importResult.errors.map((item, index) => (
                          <li key={`${item.row}-${index}`}>Row {item.row}{item.studentId ? ` (${item.studentId})` : ""}: {item.message}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {(importResult.duplicates?.length ?? 0) > 0 && (
                  <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
                    <p className="font-bold">Existing student records flagged</p>
                    <p className="mt-1">
                      These students already exist in the system and were not modified.{" "}
                      {existingAssignmentState === "pending"
                        ? "Assign them to this class? This adds/re-assigns their existing accounts to this class."
                        : "New accounts from the file were created and assigned without affecting these records."}
                    </p>
                    <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs">
                      {(importResult.duplicates ?? []).map((dup) => (
                        <li key={`${dup.row}-${dup.studentId}`}>
                          Row {dup.row}: <strong>{dup.studentId}</strong> → existing student {dup.existingName || "Unnamed"} ({dup.existingEmail}){dup.alreadyMember ? " · already in this class" : ""}
                        </li>
                      ))}
                    </ul>
                    {existingAssignmentState === "pending" && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" disabled={busy} onClick={assignFlaggedExisting} className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50">
                          {busy ? "Assigning…" : "Assign existing students to this class"}
                        </button>
                        <button type="button" disabled={busy} onClick={skipFlaggedExisting} className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-300/30 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-300/10">
                          Do not assign
                        </button>
                      </div>
                    )}
                    {existingAssignmentState === "none" && (importResult.duplicates ?? []).every((dup) => dup.alreadyMember) && (
                      <p className="mt-2 text-xs font-semibold">All flagged existing students are already in this class.</p>
                    )}
                    {existingAssignMessage && (
                      <p className="mt-3 rounded-lg border border-amber-300/60 bg-white/70 p-2 text-xs font-semibold text-amber-900 dark:border-amber-300/20 dark:bg-white/10 dark:text-amber-100">
                        {existingAssignMessage}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setImportOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">{importResult ? "Done" : "Cancel"}</button>
              {!importResult && (
                <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950">
                  <FileUp className="h-4 w-4" /> {busy ? "Importing..." : "Import students"}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
