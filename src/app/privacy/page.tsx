/*
 * Change history
 * - 2026-12-30: Standardized brand casing to StudyLea, updated account provisioning notice, noted per-account preference storage, and aligned deletion audit record fields.
 * - 2026-12-18: Updated Privacy Policy for StudyLea and removed Idealea references.
 */
import Link from "next/link";
import PublicPageHeader from "@/components/PublicPageHeader";
import { getSiteContactSettings } from "@/lib/site-contact";

export const dynamic = "force-dynamic";
export const metadata = { title: "Privacy Policy | StudyLea" };

export default async function PrivacyPage({ searchParams }: { searchParams: { from?: string } }) {
  const fromConsent = searchParams.from === "consent";
  const { supportEmail, websiteUrl, supportUrl } = await getSiteContactSettings();
  return (
    <div className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <PublicPageHeader
        backHref={fromConsent ? "/consent" : "/"}
        backLabel={fromConsent ? "Back to review terms" : "Home"}
      />
      <main className="mx-auto max-w-3xl px-5 py-12 text-slate-800 dark:text-slate-200">
      <h1 className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">Privacy Policy</h1>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-400">Effective Date: 21 December 2026</p>
      <p className="mt-1 text-sm text-slate-700 dark:text-slate-400">Last Updated: 30 December 2026</p>

      <div className="mt-8 space-y-6 leading-7">
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">1. Introduction</h2>
          <p>Welcome to StudyLea.</p>
          <p className="mt-2">
            StudyLea (&quot;StudyLea&quot;, &quot;we&quot;, &quot;us&quot; or &quot;our&quot;) is a classroom learning and
            assessment platform for tutors, students, and educational administrators. It supports structured lessons,
            presentation slides, code examples, module question banks, flash cards, classroom quizzes, self-directed
            practice, leaderboards, and challenge groups.
          </p>
          <p className="mt-2">
            This Privacy Policy explains how personal data is collected, used, disclosed, stored, and protected when you
            visit or use StudyLea.
          </p>
          <p className="mt-2">
            We respect your privacy and handle personal data in accordance with applicable Singapore laws, including the
            Personal Data Protection Act 2012 (&quot;PDPA&quot;). When you create an account or confirm consent, you
            acknowledge and consent to this Privacy Policy.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">2. Personal Data We Collect</h2>
          <p>The information we collect depends on your role and how you use StudyLea. It may include the following categories.</p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.1 Account Information</h3>
          <p>When an account is provisioned by an administrator or tutor, we may collect:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Email address and/or student identifier</li>
            <li>Name or display name and assigned role (student, tutor, or administrator)</li>
            <li>Account creation date and account status</li>
            <li>Authentication-related information required to manage your account</li>
          </ul>
          <p className="mt-2">
            Passwords are stored only in hashed form, never in plain text.
          </p>
          <p className="mt-2">
            <span className="font-medium text-slate-900 dark:text-white">Students Under 18.</span> If you are under 18,
            please use StudyLea with a parent, guardian, or school&apos;s permission. A parent or guardian with concerns
            about a child&apos;s personal data can contact us using the details in Section 9.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.2 Classroom, Learning, and Quiz Activity</h3>
          <p>To deliver classroom and assessment features, we may collect:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Classroom memberships and class assignments</li>
            <li>Lessons viewed, saved, or completed</li>
            <li>Tutor-authored lessons, slides, flash card decks, and question banks (including uploaded images)</li>
            <li>Quiz attempts, flash card attempts, submitted answers, scores, timings, and custom practice quiz configurations</li>
            <li>Coins earned, classroom leaderboard rankings (displaying Student ID for individual rankings), and challenge group names and memberships</li>
            <li>Display preferences (such as theme, font size, font family, accent color, and surface mood), stored per user account on the server so they follow you across devices and browsers</li>
          </ul>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.3 Uploaded Materials &amp; Feedback</h3>
          <p>
            When tutors upload source documents or question/option images, or enter prompts to generate lessons or quiz
            questions, or when users submit feedback, we store and process those inputs to deliver the requested learning
            materials. Tutors must only upload or use materials they own or are legally authorised to use, and should
            avoid uploading sensitive personal data in source documents or prompts.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.4 Technical Information</h3>
          <p>
            When you access StudyLea, certain technical information may be collected automatically by the application or
            its infrastructure providers, including:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>IP address</li>
            <li>Browser type and version</li>
            <li>Device and operating system information</li>
            <li>Date and time of access</li>
            <li>Session identifiers and essential cookie information</li>
            <li>Technical logs and diagnostic information</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">3. How We Use Personal Data</h2>
          <p>We use personal data for purposes reasonably related to operating and improving StudyLea, including:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Creating, authenticating, and managing user accounts and classroom memberships</li>
            <li>Delivering lessons, slide decks, question banks, and quizzes</li>
            <li>Generating and refining lessons and questions using configured AI model providers</li>
            <li>Recording quiz attempts, scores, and learning progress for students and tutors</li>
            <li>Remembering display and learning preferences</li>
            <li>Responding to support enquiries and feedback</li>
            <li>Maintaining the security, reliability, and performance of the platform</li>
            <li>Identifying and preventing unauthorised access or misuse</li>
            <li>Meeting applicable legal obligations</li>
          </ul>
          <p className="mt-2">
            We will not use personal data for purposes unrelated to these without your consent, where the PDPA requires it.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">4. Third-Party Services and Disclosure</h2>
          <p>StudyLea relies on external services to operate. These providers may process data as necessary to deliver their services.</p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">4.1 Website Hosting and Database</h3>
          <p>
            StudyLea&apos;s application, server code, and database are hosted on cloud infrastructure providers. Account
            details, classrooms, lessons, question banks, and quiz activity are stored and processed on these systems to
            operate, secure, and maintain the platform.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">4.2 AI Model Providers</h3>
          <p>
            When tutors or administrators generate or refine lessons, slides, or quiz questions, the supplied prompts,
            topics, and attached lesson/material excerpts may be sent to a configured third-party AI model provider (which
            may be located outside Singapore) or to a self-hosted model server configured by the administrator.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">4.3 Other Permitted Disclosures</h3>
          <p>Personal data may also be disclosed where reasonably necessary to:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Comply with applicable laws or lawful requests</li>
            <li>Investigate suspected fraud, misuse, or security incidents</li>
            <li>Protect the rights, property, or safety of users or others</li>
            <li>Enforce applicable terms or agreements</li>
          </ul>
          <p className="mt-2">We do not sell or rent users&apos; personal data.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">5. Overseas Transfer of Personal Data</h2>
          <p>
            Some infrastructure or AI service providers used by StudyLea may store or process data outside Singapore. Where
            such transfers occur, we take reasonable steps to ensure an appropriate standard of protection.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">6. Cookies and Similar Technologies</h2>
          <p>StudyLea uses only essential cookies, which:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Maintain your authenticated login session</li>
          </ul>
          <p className="mt-2">
            We do not use advertising cookies. You can manage or disable cookies through your browser settings, though
            disabling essential cookies may prevent login and session features from working.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">7. Data Retention and Account Deletion</h2>
          <p>
            We retain personal data only for as long as reasonably necessary to fulfil the purposes for which it was
            collected, or as required by applicable laws.
          </p>
          <p className="mt-2">
            When personal data is no longer required, we will take reasonable steps to delete, anonymise, or securely
            dispose of it.
          </p>
          <p className="mt-2">
            You can delete your StudyLea account from Account settings, as described in Section 8.2. When an account is
            deleted, we retain a minimal deletion audit record containing the student name, student ID (if applicable),
            user role, and deletion timestamp for up to 3 months to verify that the deletion was completed.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">8. Your Rights and Choices</h2>
          <p>You may:</p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">8.1 Access and Correct Your Data</h3>
          <p>
            View and update your profile details on your profile page and Account settings (including display preferences,
            name, email address, and password). To correct other personal data, contact us using the details in Section 9.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">8.2 Delete Your Account</h3>
          <p>
            Delete your account from Account settings by entering your current password to confirm. This removes your
            account and associated personal data, including saved lessons, learning progress, and quiz attempts. Published
            classroom lessons authored by tutors may remain available unless removed by an administrator.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">9. Contact and Data Protection Enquiries</h2>
          <p>
            If you have questions about this Privacy Policy, wish to exercise your personal data rights, or have concerns
            about how your information is handled, you may contact:
          </p>
          <p className="mt-2 font-semibold">StudyLea – Privacy and Data Protection Enquiries</p>
          <p className="mt-1">
            Email:{" "}
            <a className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300" href={`mailto:${supportEmail}`}>
              {supportEmail}
            </a>
          </p>
          <p className="mt-1">
            Website:{" "}
            <a
              className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300"
              href={websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              {websiteUrl}
            </a>
          </p>
          <p className="mt-1">
            Support Page:{" "}
            <Link className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300" href={supportUrl}>
              {supportUrl}
            </Link>
          </p>
          <p className="mt-2">We will make reasonable efforts to review and respond to enquiries in accordance with applicable Singapore law.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">10. Changes to This Privacy Policy</h2>
          <p>
            This Privacy Policy may be updated from time to time to reflect changes to StudyLea&apos;s features,
            technology, service providers, or applicable legal requirements.
          </p>
          <p className="mt-2">
            When changes are made, the revised policy will be published on this page and the &quot;Last Updated&quot; date
            will be amended.
          </p>
          <p className="mt-2">
            Where changes materially affect how personal data is collected, used, or disclosed, we will take reasonable steps
            to notify users or obtain consent where required by law.
          </p>
        </section>
      </div>
      </main>
    </div>
  );
}
