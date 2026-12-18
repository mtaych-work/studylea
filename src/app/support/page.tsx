/**
 * Change history:
 * - 2026-12-18: Updated Support page for StudyLea and removed Idealea references.
 */
import Link from "next/link";
import IdealeaBrand from "@/components/IdealeaBrand";

export const metadata = { title: "Support | StudyLea" };

export default function SupportPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-slate-800 dark:text-slate-200">
      <div className="text-2xl font-bold dark:text-teal-300">
        <Link href="/" className="flex items-center gap-3" aria-label="StudyLea home">
          <IdealeaBrand />
        </Link>
      </div>
      <h1 className="mt-8 text-3xl font-extrabold text-slate-900 dark:text-white">Support StudyLea</h1>
      <p className="mt-4 leading-7">
        StudyLea is a classroom learning and assessment platform built for tutors and students. It supports structured
        lessons, presentation slides, code examples, module-based question banks, timed classroom quizzes, and
        self-directed practice quizzes.
      </p>

      <div className="mt-8 space-y-6 leading-7">
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Getting Help</h2>
          <p>
            If you need help with your StudyLea account, classroom enrollment, lesson materials, question banks, or quiz
            attempts:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>
              <strong>Students:</strong> Contact your assigned tutor or institution administrator for classroom codes,
              password resets, or quiz availability questions.
            </li>
            <li>
              <strong>Tutors &amp; Administrators:</strong> Check your workspace settings or reach out to StudyLea support
              for technical issues, LLM configuration questions, or bug reports.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">AI-Assisted Content Notice</h2>
          <p>
            Tutors may use AI-assisted tools in StudyLea to draft lessons, presentation slides, code examples, and
            practice questions. Generated materials are reviewed before publishing, but errors or omissions can still
            occur. Always verify important concepts against your course syllabus and primary references.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Contact</h2>
          <p>
            For general enquiries, technical support, or feedback about StudyLea, you can reach us at:
          </p>
          <p className="mt-2">
            <strong>Email:</strong>{" "}
            <a
              href="mailto:support@studylea.com"
              className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300"
            >
              support@studylea.com
            </a>
          </p>
          <p className="mt-2">
            Information about how StudyLea handles account and learning data is described in our{" "}
            <Link href="/privacy" className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300">
              Privacy Policy
            </Link>
            , and your use of the platform is governed by our{" "}
            <Link href="/terms" className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300">
              Terms of Use
            </Link>
            .
          </p>
        </section>

        <p className="border-t border-slate-200 pt-6 dark:border-white/10">
          Thank you for using StudyLea for teaching and learning.
        </p>
      </div>
    </main>
  );
}
