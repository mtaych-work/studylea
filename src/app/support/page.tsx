/**
 * Change history:
 * - 2026-12-30: Standardized brand casing to StudyLea across Support page.
 * - 2026-12-19: Restored Voluntary Contributions, How Contributions Are Used, and Making a Contribution sections for StudyLea, keeping dynamic Admin Settings contact details and URLs.
 * - 2026-12-18: Updated Support page for StudyLea and removed Idealea references.
 */
import Link from "next/link";
import prisma from "@/lib/prisma";
import PublicPageHeader from "@/components/PublicPageHeader";
import { getSiteContactSettings } from "@/lib/site-contact";
import { KOFI_URL, SHOW_KOFI_BUTTON } from "@/lib/support";

export const dynamic = "force-dynamic";
export const metadata = { title: "Support | StudyLea" };

async function isVoluntaryContributionEnabled(): Promise<boolean> {
  try {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "AppSettings" ADD COLUMN IF NOT EXISTS "voluntaryContributionEnabled" BOOLEAN NOT NULL DEFAULT false;`,
    );
    const rows = await prisma.$queryRawUnsafe<
      Array<{ voluntaryContributionEnabled: boolean | null }>
    >(`SELECT "voluntaryContributionEnabled" FROM "AppSettings" WHERE "id" = 1 LIMIT 1`);
    return rows[0]?.voluntaryContributionEnabled === true;
  } catch {
    return false;
  }
}

export default async function SupportPage() {
  const [{ supportEmail, websiteUrl, termsUrl, privacyUrl, guideUrl }, contributionsEnabled] =
    await Promise.all([getSiteContactSettings(), isVoluntaryContributionEnabled()]);

  return (
    <div className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <PublicPageHeader />
      <main className="mx-auto max-w-3xl px-5 py-12 text-slate-800 dark:text-slate-200">
      <h1 className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
        {contributionsEnabled ? "Support StudyLea" : "StudyLea Help & Support"}
      </h1>
      <p className="mt-4 leading-7">
        StudyLea is a classroom learning and assessment platform built for tutors and students. It supports structured
        lessons, presentation slides, code examples, module-based question banks, flash cards, timed classroom quizzes,
        self-directed practice quizzes, leaderboards, and challenge groups.
      </p>
      {contributionsEnabled && (
        <p className="mt-4 leading-7">
          If you find StudyLea useful, consider making a voluntary contribution to support its continued operation and
          development. Contributions are never expected.
        </p>
      )}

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
          <p className="mt-3">
            New to StudyLea? Browse the step-by-step{" "}
            <Link href={guideUrl} className="font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-600 dark:text-teal-300">
              User Guide
            </Link>{" "}
            for Students, Tutors, and Administrators.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">AI-Assisted Content Notice</h2>
          <p>
            Tutors may use AI-assisted tools in StudyLea to draft lessons, presentation slides, code examples, and
            practice questions. Generated materials are reviewed before publishing, but errors or omissions can still
            occur. Always verify important concepts against your course syllabus and primary references.
          </p>
        </section>

        {contributionsEnabled && (
          <>
            <section>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Voluntary Contributions</h2>
              <p>
                StudyLea is free to use. All features and content available in the current version can be accessed without
                making any payment. This may change in future, and any change will be clearly communicated in the app.
              </p>
              <p className="mt-2">
                Contributions are entirely optional and do not provide additional features, privileges, priority access or
                any other special benefits.
              </p>
              <p className="mt-2">
                They are simply a way to show appreciation and support the project. They are not payments for goods,
                services, subscriptions or any particular outcome.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">How Contributions Are Used</h2>
              <p>
                Contributions may help offset the costs of operating and maintaining StudyLea, including website hosting,
                infrastructure and AI-related services used to prepare and illustrate learning content.
              </p>
              <p className="mt-2">They may also help support the ongoing development and improvement of the project.</p>
              <p className="mt-2">
                Contributions are not allocated to any guaranteed purpose, and there is no obligation to continue developing
                or maintaining the project for any particular period.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Making a Contribution</h2>
              <p>
                Voluntary contributions are facilitated through Ko-fi, an independent third-party platform. Payments are
                processed through the payment methods made available by Ko-fi, such as PayPal or Stripe.
              </p>
              <p className="mt-2">
                Ko-fi and the relevant payment providers operate under their own terms, conditions and fee arrangements.
                Applicable platform or payment processing fees may apply.
              </p>
              <p className="mt-2">
                Contributions are generally non-refundable. If you were charged in error or charged more than once, contact
                the developer using the details below and each request will be considered individually. Ko-fi&apos;s and the
                payment provider&apos;s refund policies also apply.
              </p>
              <p className="mt-2">
                StudyLea is not a registered charity or an approved Institution of a Public Character (IPC) in Singapore.
                Contributions are not charitable donations and do not qualify for tax deductions in Singapore.
              </p>
              {SHOW_KOFI_BUTTON && KOFI_URL && (
                <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block">
                  <img
                    height={36}
                    style={{ border: 0, height: 36 }}
                    src="https://storage.ko-fi.com/cdn/kofi6.png?v=6"
                    alt="Buy Me a Coffee at ko-fi.com"
                  />
                </a>
              )}
            </section>
          </>
        )}

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Contact</h2>
          <p>
            For general enquiries, technical support,{" "}
            {contributionsEnabled ? "voluntary contributions, " : ""}
            or feedback about StudyLea, you can reach us at:
          </p>
          <p className="mt-2">
            <strong>Email:</strong>{" "}
            <a
              href={`mailto:${supportEmail}`}
              className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300"
            >
              {supportEmail}
            </a>
          </p>
          <p className="mt-1">
            <strong>Website:</strong>{" "}
            <a
              href={websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300"
            >
              {websiteUrl}
            </a>
          </p>
          {contributionsEnabled && (
            <p className="mt-2">
              For payment-related enquiries, please include relevant transaction details where appropriate. Payment
              processing and refunds may be subject to Ko-fi&apos;s and the relevant payment provider&apos;s policies.
            </p>
          )}
          <p className="mt-2">
            {contributionsEnabled &&
              "StudyLea does not receive or store your card, bank or PayPal details. Payments are handled by Ko-fi and the payment provider, and their privacy policies apply to donor information they collect. "}
            StudyLea&apos;s handling of account and learning data is described in our{" "}
            <Link href={privacyUrl} className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300">
              Privacy Policy
            </Link>
            , and your use of the platform is governed by our{" "}
            <Link href={termsUrl} className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300">
              Terms of Use
            </Link>
            .
          </p>
        </section>

        <p className="border-t border-slate-200 pt-6 dark:border-white/10">
          {contributionsEnabled
            ? "Thank you for taking the time to explore StudyLea. Whether you choose to contribute or simply continue using the app, your interest and support are appreciated."
            : "Thank you for using StudyLea. Please reach out if you need help or have feedback to share."}
        </p>
      </div>
      </main>
    </div>
  );
}
