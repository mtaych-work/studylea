// Change history
// - 2026-12-23: Added a status filter and sortable student columns (name, student ID, email, status) to the classroom students section.
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, Ban, CheckCircle2, Save, Search, Trash2, UserCheck, UserPlus, Users, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

export type ClassroomMemberRow = {
  id: string;
  role: string;
  status: string;
  joinedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    studentId: string | null;
  };
};

export type AvailableClassOption = {
  id: string;
  name: string;
  description: string | null;
  studentCount: number;
};

export type InitialTutorClassroom = {
  id: string;
  name: string;
  subject: string;
  description: string;
  classId: string | null;
  members: ClassroomMemberRow[];
};

type AvailableStudentOption = {
  id: string;
  name: string | null;
  studentId: string | null;
  email: string;
  classNames?: string[];
};

type Props = {
  initialClassroom: InitialTutorClassroom;
  availableClasses: AvailableClassOption[];
};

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

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Request failed.");
  return data;
}

export default function TutorClassroomEditPage({ initialClassroom, availableClasses }: Props) {
  const [name, setName] = useState(initialClassroom.name);
  const [subject, setSubject] = useState(initialClassroom.subject);
  const [description, setDescription] = useState(initialClassroom.description);

  const [classId, setClassId] = useState(initialClassroom.classId ?? "");
  const [replaceStudents, setReplaceStudents] = useState(false);

  const [members, setMembers] = useState<ClassroomMemberRow[]>(initialClassroom.members);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "BLOCKED">("ALL");
  const [sortField, setSortField] = useState<StudentSortField>("name");
  const [sortDirection, setSortDirection] = useState<StudentSortDirection>("asc");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Assign individual student directly from the User table.
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignSearch, setAssignSearch] = useState("");
  const [availableStudents, setAvailableStudents] = useState<AvailableStudentOption[]>([]);

  async function fetchAvailableStudents(query: string) {
    setAssignLoading(true);
    try {
      const data = await requestJson(
        `/api/tutor/classrooms/${initialClassroom.id}/available-students?q=${encodeURIComponent(query.trim())}`,
      );
      setAvailableStudents((data.students || []) as AvailableStudentOption[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load student accounts.");
    } finally {
      setAssignLoading(false);
    }
  }

  function openAssignModal() {
    setAssignOpen(true);
    setAssignSearch("");
    setError("");
    void fetchAvailableStudents("");
  }

  async function assignStudentDirectly(student: AvailableStudentOption) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson(`/api/tutor/classrooms/${initialClassroom.id}/members`, {
        method: "POST",
        body: JSON.stringify({ userId: student.id }),
      });
      if (data.member) {
        const added: ClassroomMemberRow = {
          id: data.member.id,
          role: data.member.role,
          status: data.member.status,
          joinedAt: data.member.joinedAt ?? new Date().toISOString(),
          user: {
            id: data.member.user.id,
            name: data.member.user.name,
            email: data.member.user.email,
            studentId: data.member.user.studentId,
          },
        };
        setMembers((curr) => [...curr, added]);
      }
      setAvailableStudents((curr) => curr.filter((item) => item.id !== student.id));
      setNotice(`Assigned ${student.name || student.email} directly to this classroom.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign student to this classroom.");
    } finally {
      setBusy(false);
    }
  }

  const students = useMemo(
    () => members.filter((m) => m.role === "STUDENT"),
    [members],
  );

  const hasActiveFilters = Boolean(searchQuery.trim() || statusFilter !== "ALL");

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((m) => {
      if (q) {
        const n = (m.user.name || "").toLowerCase();
        const sid = (m.user.studentId || "").toLowerCase();
        const email = m.user.email.toLowerCase();
        if (!n.includes(q) && !sid.includes(q) && !email.includes(q)) return false;
      }
      if (statusFilter !== "ALL" && (m.status || "").toUpperCase() !== statusFilter) return false;
      return true;
    });
  }, [students, searchQuery, statusFilter]);

  const sortedStudents = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1;
    const valueFor = (member: ClassroomMemberRow) => {
      if (sortField === "name") return (member.user.name ?? "").toLowerCase();
      if (sortField === "studentId") return (member.user.studentId ?? "").toLowerCase();
      if (sortField === "email") return (member.user.email ?? "").toLowerCase();
      return (member.status ?? "").toLowerCase();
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

  async function saveDetails(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson(`/api/tutor/classrooms/${initialClassroom.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name, subject, description }),
      });
      if (data.classroom) {
        setName(data.classroom.name);
        setSubject(data.classroom.subject);
        setDescription(data.classroom.description ?? "");
      }
      setNotice("Classroom details updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update classroom details.");
    } finally {
      setBusy(false);
    }
  }

  async function saveClassAssignment(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson(`/api/tutor/classrooms/${initialClassroom.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          classId: classId || null,
          replaceStudents,
        }),
      });
      if (data.classroom?.members) {
        setMembers(data.classroom.members);
      }
      setSelectedIds([]);
      setNotice(classId ? "Class assigned and active students synced to this classroom." : "Class assignment cleared.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update class assignment.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleBlockStudent(member: ClassroomMemberRow) {
    const nextStatus = member.status === "BLOCKED" ? "ACTIVE" : "BLOCKED";
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await requestJson(`/api/tutor/classrooms/${initialClassroom.id}/members/${member.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      if (data.member) {
        setMembers((curr) => curr.map((m) => (m.id === member.id ? data.member : m)));
      }
      setNotice(`${member.user.name || member.user.email} is now ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update student status.");
    } finally {
      setBusy(false);
    }
  }

  async function removeStudent(member: ClassroomMemberRow) {
    if (!window.confirm(`Remove ${member.user.name || member.user.email} from "${name}"?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/tutor/classrooms/${initialClassroom.id}/members/${member.id}`, {
        method: "DELETE",
      });
      setMembers((curr) => curr.filter((m) => m.id !== member.id));
      setSelectedIds((curr) => curr.filter((id) => id !== member.id));
      setNotice(`${member.user.name || member.user.email} removed from classroom.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove student.");
    } finally {
      setBusy(false);
    }
  }

  async function bulkAction(action: "BLOCK" | "UNBLOCK" | "DELETE") {
    if (selectedIds.length === 0) return;
    if (action === "DELETE" && !window.confirm(`Remove ${selectedIds.length} selected students from "${name}"?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/tutor/classrooms/${initialClassroom.id}/members/bulk`, {
        method: "POST",
        body: JSON.stringify({ action, memberIds: selectedIds }),
      });
      const refreshed = await requestJson(`/api/tutor/classrooms/${initialClassroom.id}`);
      if (refreshed.classroom?.members) {
        setMembers(refreshed.classroom.members);
      }
      setSelectedIds([]);
      setNotice(`Updated ${selectedIds.length} selected ${selectedIds.length === 1 ? "student" : "students"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update selected students.");
    } finally {
      setBusy(false);
    }
  }

  const allFilteredSelected =
    sortedStudents.length > 0 && sortedStudents.every((s) => selectedIds.includes(s.id));

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/tutor/classrooms/management" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Classrooms
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Edit Classroom</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">
            Classroom Management
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            Edit &ldquo;{name}&rdquo;
          </h1>
          <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">
            Update classroom details, assign a class roster, and manage associated students.
          </p>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

        {/* 1. Classroom Details */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <h2 className="mb-4 text-lg font-black text-navy dark:text-white">Classroom Details</h2>
          <form onSubmit={saveDetails} className="space-y-4">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Classroom *
              <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Module Code *
                <input required maxLength={100} value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Description
                <input maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
            </div>
            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                <Save className="h-4 w-4" /> {busy ? "Saving…" : "Save details"}
              </button>
            </div>
          </form>
        </section>

        {/* 2. Class Assignment */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <h2 className="mb-1 text-lg font-black text-navy dark:text-white">Class Assignment</h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Select a class from the Class list to associate its active students with this classroom.
          </p>
          <form onSubmit={saveClassAssignment} className="space-y-4">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Assigned Class
              <select
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              >
                <option value="">No class assigned</option>
                {availableClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}{cls.description ? ` (${cls.description})` : ""} · {cls.studentCount} {cls.studentCount === 1 ? "student" : "students"}
                  </option>
                ))}
              </select>
            </label>

            {classId && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={replaceStudents}
                  onChange={(e) => setReplaceStudents(e.target.checked)}
                  className="h-4 w-4 rounded accent-teal-700"
                />
                Replace existing classroom students with the selected class&apos;s active students
              </label>
            )}

            <div className="flex justify-end">
              <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                <Save className="h-4 w-4" /> {busy ? "Syncing…" : "Assign class & sync students"}
              </button>
            </div>
          </form>
        </section>

        {/* 3. Classroom Students Management */}
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200">
                <Users className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-black text-navy dark:text-white">
                  Students ({students.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Block, unblock, or remove students from this classroom.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openAssignModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950"
              >
                <UserCheck className="h-3.5 w-3.5" /> Assign student directly
              </button>
              <Link
                href={`/tutor/classrooms/${initialClassroom.id}/students`}
                className="rounded-xl border border-teal-200 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200"
              >
                Open Full Student List
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative flex w-full items-center sm:w-72">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student name, ID, or email…"
                  aria-label="Search classroom students by name, student ID, or email"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="sr-only">Filter students by status</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "BLOCKED")}
                  aria-label="Filter classroom students by status"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="ALL">All statuses</option>
                  <option value="ACTIVE">Active</option>
                  <option value="BLOCKED">Blocked</option>
                </select>
              </label>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearStudentFilters}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-white/10 dark:bg-transparent dark:text-slate-200 dark:hover:bg-white/5"
                >
                  Clear filters
                </button>
              )}
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{selectedIds.length} selected</span>
                <button type="button" disabled={busy} onClick={() => void bulkAction("BLOCK")} className="rounded-lg border border-amber-300 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-50 dark:border-amber-300/30 dark:text-amber-200">
                  Block selected
                </button>
                <button type="button" disabled={busy} onClick={() => void bulkAction("UNBLOCK")} className="rounded-lg border border-emerald-300 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-300/30 dark:text-emerald-200">
                  Unblock selected
                </button>
                <button type="button" disabled={busy} onClick={() => void bulkAction("DELETE")} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300">
                  Remove selected
                </button>
              </div>
            )}
          </div>

          {sortedStudents.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              {students.length === 0
                ? "No students are associated with this classroom yet. Assign a class above to sync students."
                : "No students match your search or status filter."}
            </p>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
              <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={allFilteredSelected}
                  onChange={() => {
                    if (allFilteredSelected) {
                      setSelectedIds((curr) => curr.filter((id) => !sortedStudents.some((s) => s.id === id)));
                    } else {
                      setSelectedIds(Array.from(new Set([...selectedIds, ...sortedStudents.map((s) => s.id)])));
                    }
                  }}
                  className="h-4 w-4 rounded accent-teal-700"
                />
                <span>Select all ({sortedStudents.length})</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] divide-y divide-slate-200 text-left text-sm dark:divide-white/10">
                  <thead className="bg-slate-50 dark:bg-white/[0.03]">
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
                      const isBlocked = member.status === "BLOCKED";
                      return (
                        <tr key={member.id} className={selectedIds.includes(member.id) ? "bg-teal-50/60 dark:bg-teal-300/5" : undefined}>
                          <td className="px-3 py-3 align-top">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(member.id)}
                              onChange={() =>
                                setSelectedIds((curr) =>
                                  curr.includes(member.id) ? curr.filter((id) => id !== member.id) : [...curr, member.id],
                                )
                              }
                              aria-label={`Select ${member.user.name || member.user.email}`}
                              className="mt-0.5 h-4 w-4 rounded accent-teal-700"
                            />
                          </td>
                          <td className="px-3 py-3 font-bold text-slate-900 dark:text-white">
                            {member.user.name || "Unnamed student"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-slate-700 dark:text-slate-200">
                            {member.user.studentId || <span className="text-slate-400 dark:text-slate-500">Not set</span>}
                          </td>
                          <td className="break-all px-3 py-3 text-slate-700 dark:text-slate-200">{member.user.email}</td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                isBlocked
                                  ? "bg-red-100 text-red-800 dark:bg-red-400/20 dark:text-red-200"
                                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                              }`}
                            >
                              {isBlocked ? "Blocked" : "Active"}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void toggleBlockStudent(member)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold disabled:opacity-50 ${
                                  isBlocked
                                    ? "border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-300/30 dark:text-emerald-200"
                                    : "border-amber-300 text-amber-800 hover:bg-amber-50 dark:border-amber-300/30 dark:text-amber-200"
                                }`}
                              >
                                {isBlocked ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                                {isBlocked ? "Unblock" : "Block"}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void removeStudent(member)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>
      {assignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black text-navy dark:text-white">Assign student directly</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Search and assign existing student accounts from the user table directly to <strong>{name || initialClassroom.name}</strong>.
                </p>
              </div>
              <button type="button" onClick={() => setAssignOpen(false)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex gap-2">
              <label className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={assignSearch}
                  onChange={(e) => {
                    const next = e.target.value;
                    setAssignSearch(next);
                    void fetchAvailableStudents(next);
                  }}
                  placeholder="Search by name, Student ID, or email…"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>

            {assignLoading ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
                Loading students…
              </p>
            ) : availableStudents.length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
                {assignSearch.trim()
                  ? "No matching student accounts available to assign."
                  : "All existing student accounts are already in this classroom."}
              </p>
            ) : (
              <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                {availableStudents.map((student) => (
                  <li key={student.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {student.name || "Unnamed student"}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {student.studentId ? `Student ID: ${student.studentId} · ${student.email}` : student.email}
                      </p>
                      {student.classNames && student.classNames.length > 0 && (
                        <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          Class: {student.classNames.join(", ")}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void assignStudentDirectly(student)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950"
                    >
                      <UserPlus className="h-3.5 w-3.5" /> Assign
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
