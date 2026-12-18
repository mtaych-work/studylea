// Change history
// - 2026-12-17: Created admin class edit page wrapper component.

"use client";

import { useEffect, useState } from "react";
import AdminClassEditForm from "./AdminClassEditForm";

type InitialClass = {
  id: string;
  name: string;
  description: string | null;
};

export default function AdminClassEditPage({ initialClass }: { initialClass: InitialClass }) {
  return <AdminClassEditForm initialClass={initialClass} />;
}