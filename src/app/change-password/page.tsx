"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import Link from "next/link";
import { Lock, Check } from "lucide-react";
import { cn } from "@/lib/utils";

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetch("/api/consent")
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (!data.mustChangePassword && data.role !== "STUDENT") {
            router.replace("/dashboard");
          }
        }
      })
      .catch(() => {});
  }, [router]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not change password");
        setLoading(false);
        return;
      }

      setSuccess(true);
      setLoading(false);

      setTimeout(() => {
        router.replace("/dashboard");
      }, 1500);
    } catch {
      setError("An unexpected error occurred");
      setLoading(false);
    }
  };

  if (success) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
        <div className="bg-white rounded-xl p-8 shadow max-w-md w-full text-center dark:bg-gray-800">
          <Check className="w-12 h-12 mx-auto mb-4 text-green-500" />
          <h2 className="text-2xl font-bold mb-2">Password Changed</h2>
          <p className="text-gray-600 mb-4">Your password has been updated successfully.</p>
          <p className="text-sm text-gray-500">
            You can now <Link href="/dashboard" className="font-medium text-indigo-600 hover:text-indigo-500">
              continue to the dashboard
            </Link>.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
      <div className="bg-white rounded-xl p-8 shadow max-w-md w-full text-center dark:bg-gray-800">
        <Lock className="w-12 h-12 mx-auto mb-4 text-indigo-600" />
        <h2 className="text-2xl font-bold mb-4">Change Your Password</h2>
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-700 mb-4">
            {error}
          </div>
        )}
        {!error && (
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Current Password (default password)
              </label>
              <input
                type="password"
                required
                className={cn(
                  "w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all",
                  error && "border-red-500 focus:ring-red-500"
                )}
                placeholder="Enter your current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={6}
                className={cn(
                  "w-full px-4 py-3 rounded-xl border border-gray-200 bg-gray-50 text-gray-900 placeholder:text-gray-600 dark:placeholder:text-gray-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all",
                  error && "border-red-500 focus:ring-red-500"
                )}
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <button type="submit" disabled={loading} className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white transition-all disabled:opacity-70 bg-indigo-600 hover:bg-indigo-700 focus:ring-2 focus:ring-indigo-300 focus:outline-none">
              {loading ? "Changing..." : "Change Password"}
            </button>
          </form>
        )}
        <p className="mt-4 text-sm text-gray-500">
          <Link href="/login" className="font-medium text-indigo-600 hover:text-indigo-500">
            Go back to sign in
          </Link>
        </p>
      </div>
    </main>
  )
}