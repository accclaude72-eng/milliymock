"use client";

import { useEffect, useState } from "react";
import { api, errorText } from "@/lib/api";
import type { APlusPath, WeeklyResult } from "@/lib/school";
import type { ReviewOut } from "./review-view";
import type { InboxItem, TestOut } from "./live";

export interface Lesson {
  id: string;
  groupId: string;
  groupName: string;
  title: string;
  body: string | null;
  kind: "video" | "file" | "link" | "text" | "test";
  url: string | null;
  hasFile: boolean;
  fileName: string | null;
  mime: string | null;
  size: number | null;
  hasSolution: boolean;
  solutionName: string | null;
  solutionText: string | null;
  createdAt: string;
}

export interface StudentHome {
  me: { name: string; candidateId: string; firstName: string };
  groups: { id: string; name: string; subject: string | null; teacher: string | null }[];
  results: WeeklyResult[];
  lessons: Lesson[];
  labs: Record<"chemistry" | "biology" | "physics", boolean>;
  aPlus: APlusPath;
  reviews: ReviewOut[];
  tests: TestOut[];
  inbox: InboxItem[];
}

/** Loads the signed-in student's school dashboard. */
export function useStudentHome() {
  const [data, setData] = useState<StudentHome | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api<StudentHome>("/api/school/student")
      .then(setData)
      .catch((e) => setErr(errorText(e)));
  }, []);
  return { data, err };
}

export async function openLesson(l: Lesson, part: "file" | "solution" = "file") {
  if (part === "file" && !l.hasFile && l.url) return window.open(l.url, "_blank", "noopener");
  const w = window.open("about:blank", "_blank");
  try {
    const { url } = await api<{ url: string }>(`/api/school/lesson-url?id=${l.id}&part=${part}`);
    if (w) {
      w.opener = null;
      w.location.href = url;
    } else window.location.href = url;
  } catch (e) {
    w?.close();
    alert(errorText(e));
  }
}

export const fmtSize = (b: number | null) => (b == null ? "" : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
