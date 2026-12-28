"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Award,
  Crown,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  Trophy,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type {
  ClassroomLeaderboardData,
  GroupLeaderboardEntry,
} from "@/lib/leaderboard";

type ClassmateOption = {
  userId: string;
  studentId: string;
  name: string;
  groupId: string | null;
  groupName: string | null;
  groupRole: string | null;
};

type ApiResponse = ClassroomLeaderboardData & {
  viewerRole: "STUDENT" | "TUTOR" | "ADMIN";
  viewerUserId: string;
};

export default function ChallengeGroupsView({
  classroomId,
  leaderboardHref,
}: {
  classroomId: string;
  leaderboardHref: string;
}) {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [classmates, setClassmates] = useState<ClassmateOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Create group modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newMemberIds, setNewMemberIds] = useState<string[]>([]);

  // Edit group modal
  const [editingGroup, setEditingGroup] = useState<GroupLeaderboardEntry | null>(null);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [memberToAdd, setMemberToAdd] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [lbRes, cmRes] = await Promise.all([
        fetch(`/api/classes/${classroomId}/leaderboard?timeframe=all`, { cache: "no-store" }),
        fetch(`/api/classes/${classroomId}/classmates`, { cache: "no-store" }),
      ]);
      const lbJson = await lbRes.json().catch(() => ({}));
      if (!lbRes.ok) throw new Error(lbJson.error || "Could not load challenge groups.");
      setData(lbJson as ApiResponse);
      if (cmRes.ok) {
        const cmJson = await cmRes.json().catch(() => ({}));
        setClassmates(cmJson.classmates || []);
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load challenge groups.");
    } finally {
      setLoading(false);
    }
  }, [classroomId]);

  useEffect(() => {
    void load();
  }, [load]);

  const isTutorOrAdmin = data?.viewerRole === "TUTOR" || data?.viewerRole === "ADMIN";
  const groupsCount = data?.groupsAll.length ?? 0;
  const maxGroups = data?.maxGroups ?? 5;
  const classroomFull = groupsCount >= maxGroups;
  const myCreatedGroup =
    data?.groupsAll.find((g) => g.createdById === data.viewerUserId) ?? null;
  const myJoinedGroup =
    data?.groupsAll.find((g) => g.members.some((m) => m.userId === data.viewerUserId)) ?? null;

  const createBlockedReason = (() => {
    if (!data) return null;
    if (classroomFull) {
      return `All ${maxGroups} challenge groups have already been created for this classroom. No new groups can be created.`;
    }
    if (!isTutorOrAdmin && myCreatedGroup) {
      return `You have already created the group "${myCreatedGroup.name}". Delete your existing group first if you want to create a new one.`;
    }
    if (!isTutorOrAdmin && myJoinedGroup) {
      return `You are currently a member of "${myJoinedGroup.name}". Leave your current group first if you want to create a new one.`;
    }
    return null;
  })();

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/classes/${classroomId}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          description: newDesc.trim(),
          memberUserIds: newMemberIds,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not create group.");
      setCreateOpen(false);
      setNewName("");
      setNewDesc("");
      setNewMemberIds([]);
      setNotice("Challenge group created!");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create group.");
    } finally {
      setBusy(false);
    }
  }

  function openEditGroup(group: GroupLeaderboardEntry) {
    setEditingGroup(group);
    setEditName(group.name);
    setEditDesc(group.description);
    setMemberToAdd("");
    setError("");
  }

  async function handleSaveGroupDetails(e: React.FormEvent) {
    e.preventDefault();
    if (!editingGroup) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/classes/${classroomId}/groups/${editingGroup.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim(), description: editDesc.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not update group.");
      setNotice("Group details updated.");
      setEditingGroup(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update group.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddMember(groupId: string) {
    if (!memberToAdd) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/classes/${classroomId}/groups/${groupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addUserId: memberToAdd }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not add member.");
      setMemberToAdd("");
      setNotice("Member added to group.");
      setEditingGroup(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add member.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveMember(groupId: string, userId: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/classes/${classroomId}/groups/${groupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ removeUserId: userId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not remove member.");
      setNotice("Member removed.");
      setEditingGroup(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove member.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveGroup(groupId: string) {
    if (!window.confirm("Leave this challenge group?")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/classes/${classroomId}/groups/${groupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leave" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not leave group.");
      setNotice("You left the challenge group.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave group.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteGroup(group: GroupLeaderboardEntry) {
    if (!window.confirm(`Delete challenge group "${group.name}"?`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/classes/${classroomId}/groups/${group.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not delete group.");
      setNotice("Challenge group deleted.");
      setEditingGroup(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete group.");
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading challenge groups…</p>;
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700 dark:border-red-400/20 dark:bg-red-950/30 dark:text-red-200">
        {error || "Challenge groups unavailable."}
      </div>
    );
  }

  const availableStudentsForNew = classmates.filter(
    (c) => !c.groupId && c.userId !== data.viewerUserId,
  );
  const availableStudentsForEdit = editingGroup
    ? classmates.filter((c) => !c.groupId)
    : [];

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
          {notice}
        </div>
      )}

      {/* Summary & Create button */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
        <div>
          <p className="flex items-center gap-2 text-lg font-black text-navy dark:text-white">
            <Users className="h-5 w-5 text-teal-700 dark:text-teal-300" />
            {groupsCount} / {maxGroups} Challenge Groups Created
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            Max {maxGroups} groups per classroom · Max {data.maxGroupSize}{" "}
            {data.maxGroupSize === 1 ? "member" : "members"} per group · Each student can belong to 1 group and create at most 1 group.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={leaderboardHref}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            <Trophy className="h-4 w-4" /> View Leaderboard
          </Link>
          <button
            type="button"
            disabled={Boolean(createBlockedReason)}
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Create Challenge Group
          </button>
        </div>
      </section>

      {/* Clear prompt explaining why creation is blocked */}
      {createBlockedReason && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{createBlockedReason}</span>
        </div>
      )}

      {/* Groups list */}
      {data.groupsAll.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
          No challenge groups created yet. Click <strong>Create Challenge Group</strong> to start one!
        </p>
      ) : (
        <div className="grid gap-4">
          {data.groupsAll.map((group) => {
            const isMember = group.members.some((m) => m.userId === data.viewerUserId);
            const isLeader =
              group.createdById === data.viewerUserId ||
              group.members.some((m) => m.userId === data.viewerUserId && m.role === "LEADER");
            const canManage = isTutorOrAdmin || isLeader;
            return (
              <section
                key={group.id}
                className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-800 ${
                  isMember
                    ? "border-teal-500 ring-1 ring-teal-500/30 dark:border-teal-400/50"
                    : "border-slate-200 dark:border-white/10"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 sm:flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-black text-navy dark:text-white">{group.name}</h3>
                      {isMember && (
                        <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-900 dark:bg-teal-400/20 dark:text-teal-200">
                          Your group
                        </span>
                      )}
                      {isLeader && !isTutorOrAdmin && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-amber-200">
                          <Crown className="h-3 w-3" /> Creator / Leader
                        </span>
                      )}
                    </div>
                    {group.description && (
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{group.description}</p>
                    )}
                    <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Members: {group.memberCount}/{data.maxGroupSize} · Avg score: {group.avgScore} · Total score: {group.totalScore}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {group.members.map((m) => (
                        <span
                          key={m.userId}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200"
                        >
                          {m.role === "LEADER" && <Crown className="h-3 w-3 text-amber-500" />}
                          {m.studentId} ({m.totalScore})
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditGroup(group)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Manage
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteGroup(group)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-400/30 dark:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </>
                    )}
                    {isMember && !isTutorOrAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleLeaveGroup(group.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-50 dark:border-amber-400/30 dark:text-amber-200"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Leave
                      </button>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Create Group Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleCreateGroup}
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-black text-navy dark:text-white">
                <Award className="h-5 w-5 text-teal-700 dark:text-teal-300" /> Create Challenge Group
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Group Name *
              <input
                required
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Binary Beasts"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>

            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Description (optional)
              <input
                maxLength={300}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short motto or goal"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>

            {(() => {
              const maxSelectable = isTutorOrAdmin ? data.maxGroupSize : Math.max(0, data.maxGroupSize - 1);
              const atLimit = newMemberIds.length >= maxSelectable;
              return (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      Add Members{" "}
                      <span className="text-xs font-normal text-slate-500">
                        (max {data.maxGroupSize} total{isTutorOrAdmin ? "" : " including leader"})
                      </span>
                    </p>
                    <span className={`text-xs font-bold ${atLimit ? "text-amber-600 dark:text-amber-300" : "text-slate-500 dark:text-slate-400"}`}>
                      {newMemberIds.length} / {maxSelectable} selected
                    </span>
                  </div>
                  {availableStudentsForNew.length === 0 ? (
                    <p className="text-xs text-slate-500">No unassigned classmates available right now.</p>
                  ) : (
                    <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2.5 dark:border-white/10 dark:bg-slate-900">
                      {availableStudentsForNew.map((c) => {
                        const checked = newMemberIds.includes(c.userId);
                        const disabled = !checked && atLimit;
                        return (
                          <label
                            key={c.userId}
                            className={`flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 ${disabled ? "cursor-not-allowed opacity-45" : "cursor-pointer"}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={() =>
                                setNewMemberIds((curr) => {
                                  if (checked) return curr.filter((id) => id !== c.userId);
                                  if (curr.length >= maxSelectable) return curr;
                                  return [...curr, c.userId];
                                })
                              }
                              className="rounded accent-teal-700 disabled:cursor-not-allowed"
                            />
                            <span className="font-bold">{c.studentId}</span>
                            <span className="text-slate-500">({c.name})</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                  {atLimit && (
                    <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                      Maximum of {data.maxGroupSize} member{data.maxGroupSize === 1 ? "" : "s"} reached. Uncheck someone to select another.
                    </p>
                  )}
                </div>
              );
            })()}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {busy ? "Creating…" : "Create Group"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manage / Edit Group Modal */}
      {editingGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg space-y-5 overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-navy dark:text-white">Manage Group</h3>
              <button type="button" onClick={() => setEditingGroup(null)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGroupDetails} className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Group Name
                <input
                  required
                  maxLength={80}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Description
                <input
                  maxLength={300}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                Save Name &amp; Description
              </button>
            </form>

            <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-white/10">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Members ({editingGroup.memberCount}/{data.maxGroupSize})
              </p>
              <div className="space-y-1.5">
                {editingGroup.members.map((m) => (
                  <div
                    key={m.userId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-white/10"
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                      {m.role === "LEADER" && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
                      <span className="break-words">{m.studentId}</span>
                      <span className="font-normal text-slate-500">({m.name})</span>
                    </span>
                    {(m.role !== "LEADER" || isTutorOrAdmin) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRemoveMember(editingGroup.id, m.userId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 font-bold text-red-700 hover:bg-red-50 dark:border-red-400/30 dark:text-red-300"
                      >
                        <UserMinus className="h-3 w-3" /> Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {editingGroup.memberCount < data.maxGroupSize && availableStudentsForEdit.length > 0 && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <select
                    value={memberToAdd}
                    onChange={(e) => setMemberToAdd(e.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">Select unassigned classmate…</option>
                    {availableStudentsForEdit.map((c) => (
                      <option key={c.userId} value={c.userId}>
                        {c.studentId} ({c.name})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy || !memberToAdd}
                    onClick={() => void handleAddMember(editingGroup.id)}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-between border-t border-slate-200 pt-4 dark:border-white/10">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDeleteGroup(editingGroup)}
                className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-400/30 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete Group
              </button>
              <button
                type="button"
                onClick={() => setEditingGroup(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
