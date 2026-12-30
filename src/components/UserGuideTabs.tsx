"use client";

import { useState } from "react";
import {
  BookOpen,
  Bot,
  ClipboardList,
  Coins,
  Database,
  GraduationCap,
  Layers,
  Palette,
  School,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";

type RoleTab = "student" | "tutor" | "admin";

type GuideSection = {
  icon: typeof BookOpen;
  title: string;
  steps: string[];
  tip?: string;
};

const GUIDE_CONTENT: Record<RoleTab, { label: string; subtitle: string; sections: GuideSection[] }> = {
  student: {
    label: "Student",
    subtitle: "Learn inside your assigned classrooms, practice with quizzes and flash cards, earn coins, and climb the Top 5 leaderboard.",
    sections: [
      {
        icon: School,
        title: "1. Signing In & Selecting Your Classroom",
        steps: [
          "Accounts are provisioned by your tutor or administrator (public self-registration is disabled). Sign in using your Student ID (e.g. 1234567) or email and password.",
          "If you are using a default password, you will be prompted to enter your existing password and confirm your new password twice on first sign-in.",
          "From your Dashboard, select a classroom under My Classrooms to open its spaces: Quiz & Flash Card Spaces, Challenges, and My Spaces.",
        ],
      },
      {
        icon: BookOpen,
        title: "2. Studying Lessons & Learning Paths",
        steps: [
          "Open Explore lessons to browse, search, and filter lessons assigned to your classroom by topic.",
          "Inside a lesson, read through modular panels (rich text, markdown, code blocks, interactive flash cards, quick quiz, embedded PDFs/URLs, and slide decks).",
          "Click Finish & continue at the bottom of a lesson to mark it completed and earn Lesson Completion Coins (awarded once per lesson per classroom).",
          "Use Learning path to follow topics step by step and Saved lessons to bookmark lessons for quick revision.",
        ],
        tip: "Click Fit Screen Width or Print in the lesson header for wider reading space or printing. On mobile, use the classroom dropdown switcher and the lightbulb button for role-aware tips.",
      },
      {
        icon: ClipboardList,
        title: "3. Quizzes & DIY Practice Quizzes",
        steps: [
          "Open Quizzes inside your classroom to view tutor-assigned quizzes (check their active dates and duration).",
          "Start a tutor-assigned quiz to answer MCQ, multi-select, fill-in-the-blank, matching, short answer, or code review questions. Your best score counts toward the classroom Leaderboard.",
          "Use Run Your Own Quiz (DIY) to build a custom practice quiz from available topics. Finishing a DIY quiz earns DIY Quiz Completion Coins each time.",
          "Review past attempts, correct answers, images, and explanations inside My activity.",
        ],
      },
      {
        icon: Layers,
        title: "4. Flash Cards",
        steps: [
          "Open Flash Cards (shown when your tutor assigns an active deck to the classroom).",
          "Give your session a title, select a flash card deck and topics, and begin practicing.",
          "For each card you can: enter an answer to check & flip, skip to the next card without revealing the answer, or end the session and return to the dashboard.",
          "Answer the tutor-configured number of unique cards correctly per day to earn Flash Card Reward Coins.",
        ],
      },
      {
        icon: Trophy,
        title: "5. Coins, Leaderboard & Challenge Groups",
        steps: [
          "Click the gold Coins badge on Quizzes, Flash Cards, or Explore lessons cards to see exactly how coins are earned (published items only).",
          "Open Leaderboard to view the Top 5 Individual (by Student ID for privacy; ties sorted by Student ID) and Top 5 Group rankings (ties sorted alphabetically by group name) across This Week, This Month, or All Time.",
          "Open Challenge Groups to create your own group (max 1 created/joined per student, up to 5 groups per classroom, up to the tutor-configured max members per group) and manage members if you are the group creator.",
        ],
      },
      {
        icon: Coins,
        title: "6. My Activity & Personalising Your Display",
        steps: [
          "Open My activity inside your classroom (or from the main dashboard) to track Recent Activity, Quiz Scores, Flash Card Progress, and Coin Collection across published items only.",
          "Go to Profile → Display & Accessibility to switch Light/Dark mode, Font Size, Font Type, Accent Color, Surface Mood, Wallpaper, and Card Corner Design. Preferences are saved to your individual account across browsers and devices.",
        ],
      },
    ],
  },
  tutor: {
    label: "Tutor",
    subtitle: "Organize classrooms, author or AI-generate lessons and question banks, assign quizzes and flash cards, track progress, and manage rewards.",
    sections: [
      {
        icon: School,
        title: "1. Classroom & Student Management",
        steps: [
          "Open Classroom Management to create, edit, or delete classrooms (with module code and description). Lessons are managed centrally inside Lesson Management.",
          "Open a classroom's Student List to add students manually, bulk-import via CSV (StudentID,Name), block/unblock access, or remove students.",
          "Default student passwords must be changed (entered twice to confirm) on first sign-in.",
        ],
      },
      {
        icon: BookOpen,
        title: "2. Lesson Management & New Lesson Editor",
        steps: [
          "Open Lesson Management to search, filter, preview, publish/set draft, edit, or delete lessons.",
          "Click + New Lesson to build a lesson with modular panels (Rich Text, Markdown with Line Break / <br> support, Code Block template, inline Flash Cards supporting multi-line text and code blocks, HTML, Attachment, URL), optional slides, and a Card Cover Style.",
          "New lessons start as Draft and switch to Published when saved and assigned to at least one classroom.",
          "Click Student View or Preview to inspect the full student reading view inside a modal without leaving the page.",
        ],
        tip: "Only upload or enter materials you own or are legally authorised to use. For PowerPoint decks with animations/designs, export as PDF or embed via URL panel.",
      },
      {
        icon: Sparkles,
        title: "3. Lesson Generation with AI",
        steps: [
          "From Lesson Management, click Lesson Generation with AI.",
          "Enter your Lesson details, Topic, Difficulty, and choose which materials to generate (All, Lesson Sections, Slides, Code Examples, Flash Cards, Quiz). You may also attach reference notes/files.",
          "Click Generate Lesson and follow the single-line progress bar. If interrupted, you can Resume/Retry or Abort & Clear.",
          "In Review, Edit & Approve, inspect the draft, open View Student Preview, pick a Card Cover Style, assign classrooms, and click Approve & Save Lesson (or Reject Draft).",
        ],
      },
      {
        icon: Database,
        title: "4. Question Banks, Quizzes & Flash Cards",
        steps: [
          "Open Question Banks, Quizzes and FlashCards (ordered in three matching tabs).",
          "In Question Banks, manually add questions (with optional images, option images, code snippets, add/delete MCQ options, and Fill-in-the-Blank accepted alternatives), move or duplicate selected questions between banks, or Export/Import JSON (with duplicate review).",
          "Use Question Generation with AI to draft multi-format questions aligned with your prompt, topic, and attached source materials.",
          "In Quizzes and FlashCards, configure title, linked question banks, topics, active period, duration (for quizzes), and assigned classrooms. New items default to Draft until published.",
          "Click Export on any quiz (tutor-only) to download a standalone offline HTML quiz app students can run without internet access, or Export JSON on any question bank.",
        ],
      },
      {
        icon: ClipboardList,
        title: "5. Progress Reports & Leaderboards",
        steps: [
          "Open Progress Reports to see consolidated lesson completion, quiz participation, average quiz scores, flash card progress, and coin collection across published and assigned items only.",
          "Click View student breakdown to drill into individual students, or use Reset Progress to clear student lesson and quiz attempt records for a classroom.",
          "Open Leaderboard and Coin Rules to configure Coin Reward Rules globally across all classrooms (DIY Quiz Coins, Flash Card batch & reward coins, Lesson Completion Coins).",
          "From each classroom row, view Top 5 Leaderboards, manage Challenge Groups, or click Reset Coins & Challenges (clears coins and flash card attempts while keeping challenge groups intact).",
        ],
      },
      {
        icon: Trash2,
        title: "6. LLM Configuration & Trash Bin",
        steps: [
          "Open LLM Configuration to add your own private AI provider API keys (saved securely encrypted) or select from Admin-shared System Models.",
          "Whenever you delete a lesson, quiz, flash card deck, or question bank, it is moved safely into your personal Trash Bin.",
          "Open Trash Bin to filter by type, Restore mistakenly deleted items, or confirm Delete permanently.",
        ],
      },
    ],
  },
  admin: {
    label: "Administrator",
    subtitle: "Oversee user accounts, classes, shared public links, audit records, and platform-wide system settings.",
    sections: [
      {
        icon: Users,
        title: "1. User Management",
        steps: [
          "Open User Management to create accounts, update user details, reset passwords, and assign roles (Student, Tutor, or Admin). Public self-registration is disabled; the first admin account is created via the setup script (scripts/create-admin.cmd).",
          "Use search, role filters, and bulk selection controls to manage accounts efficiently. Self-deletion is protected so admins cannot accidentally remove their own account.",
        ],
      },
      {
        icon: School,
        title: "2. Class Management",
        steps: [
          "Open Class Management to create and organize classes across the institution.",
          "Manage each class's Student List: import students via CSV, add new accounts, assign existing students (with multi-class confirmation), edit details, remove, or re-assign students.",
        ],
      },
      {
        icon: Bot,
        title: "3. System LLM Providers & Site Settings",
        steps: [
          "Configure shared System Models and API keys securely in Admin LLM Settings so tutors without private keys can still use AI generation.",
          "Update Contact & Legal Pages settings (support email, website URL, Terms of Use, Privacy Policy, and Support page links) and control the Voluntary Contribution master toggle (disabled by default).",
        ],
      },
      {
        icon: ShieldCheck,
        title: "4. Shared Links & Deletion Records",
        steps: [
          "Open Shared Links to see all public read-only lesson share links, who created them, view counts, and disable or re-enable links at any time.",
          "Open Deletion Records to audit deleted user accounts (Student Name, Student ID, Role, Deleted At, and Action) and clear old records as needed.",
        ],
      },
      {
        icon: UserCheck,
        title: "5. Terms, Privacy & Support Oversight",
        steps: [
          "Ensure Terms of Use, Privacy Policy, and Support details remain accurate and reflect your institution's policies and contact email.",
          "Remind tutors to use only original or legally licensed materials when authoring lessons or uploading reference files to AI tools.",
        ],
      },
      {
        icon: Palette,
        title: "6. Profile & Display Preferences",
        steps: [
          "Use Profile → Display & Accessibility to customise your own Light/Dark mode, Font Size, Font Type, Accent Color, Surface Mood, Wallpaper, and Card Corner Design. Settings are stored per user account across devices.",
        ],
      },
    ],
  },
};

const ROLE_TABS: Array<{ key: RoleTab; label: string; icon: typeof GraduationCap }> = [
  { key: "student", label: "Student", icon: GraduationCap },
  { key: "tutor", label: "Tutor", icon: BookOpen },
  { key: "admin", label: "Administrator", icon: ShieldCheck },
];

export default function UserGuideTabs() {
  const [activeRole, setActiveRole] = useState<RoleTab>("student");
  const current = GUIDE_CONTENT[activeRole];

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="User guide roles"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm dark:border-white/10 dark:bg-slate-800/90"
      >
        {ROLE_TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeRole === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveRole(tab.key)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition sm:flex-none sm:px-6 ${
                selected
                  ? "bg-teal-700 text-white shadow-sm dark:bg-teal-400 dark:text-slate-950"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800/80 sm:p-8">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
          {current.label} Manual
        </p>
        <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
          How to use StudyLea as {activeRole === "admin" ? "an" : "a"} {current.label}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {current.subtitle}
        </p>

        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {current.sections.map((section) => {
            const Icon = section.icon;
            return (
              <section
                key={section.title}
                className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-white/10 dark:bg-slate-900/50"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="pt-1.5 text-base font-black text-slate-900 dark:text-white">
                    {section.title}
                  </h3>
                </div>
                <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {section.steps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
                {section.tip && (
                  <p className="mt-4 rounded-xl border border-amber-300/70 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                    <strong>Tip:</strong> {section.tip}
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
