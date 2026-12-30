/*
 * Change history
 * - 2026-12-30: Standardized brand casing to StudyLea, updated account provisioning notice (no public self-registration), and noted standalone offline HTML quiz exports.
 * - 2026-12-21: Removed Guest Preview section and course requests wording, updated features list, and added tutor material ownership and non-liability clauses.
 * - 2026-12-18: Updated Terms of Use for StudyLea and removed Idealea references.
 */
import Link from "next/link";
import PublicPageHeader from "@/components/PublicPageHeader";
import { getSiteContactSettings } from "@/lib/site-contact";

export const dynamic = "force-dynamic";
export const metadata = { title: "Terms of Use | StudyLea" };

export default async function TermsPage({ searchParams }: { searchParams: { from?: string } }) {
  const fromConsent = searchParams.from === "consent";
  const { supportEmail, websiteUrl, supportUrl, privacyUrl } = await getSiteContactSettings();
  return (
    <div className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <PublicPageHeader
        backHref={fromConsent ? "/consent" : "/"}
        backLabel={fromConsent ? "Back to review terms" : "Home"}
      />
      <main className="mx-auto max-w-3xl px-5 py-12 text-slate-800 dark:text-slate-200">
      <h1 className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">Terms of Use</h1>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-400">Last updated: 30 December 2026</p>

      <div className="mt-8 space-y-6 leading-7">
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">1. About StudyLea</h2>
          <p>
            StudyLea (&quot;StudyLea&quot;, &quot;we&quot;, &quot;us&quot; or &quot;our&quot;) is a classroom learning and
            assessment platform designed for tutors, students, and educational administrators.
          </p>
          <p className="mt-2">
            StudyLea enables tutors to organize classrooms, author and share lessons, presentation slides, and code
            examples, manage question banks, configure flash cards, and assign quizzes, while allowing students to study
            materials, complete assessments, run custom practice quizzes, participate in leaderboards and challenge
            groups, and track their learning activity.
          </p>
          <p className="mt-2">
            By accessing or using StudyLea, you agree to these Terms of Use. If you do not agree, please do not use the
            service.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">2. Who Can Use StudyLea</h2>
          <p>You must be legally permitted to use StudyLea under applicable laws.</p>
          <p className="mt-2">
            If you are under 18, you should use StudyLea only with the involvement and permission of a parent, legal
            guardian, or authorised educational institution. Your parent, guardian, or tutor should review these Terms
            with you and supervise your use where appropriate.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">3. Your Account</h2>
          <p>Most features of StudyLea require an account (provisioned by an administrator or tutor; public self-registration is disabled). You agree to:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Provide accurate and up-to-date registration information.</li>
            <li>Keep your login credentials confidential and change default passwords when prompted.</li>
            <li>Take reasonable steps to prevent unauthorised access to your account.</li>
            <li>Notify us or your administrator if you believe your account has been accessed without permission.</li>
          </ul>
          <p className="mt-2">
            You are responsible for activities carried out through your account, to the extent permitted by applicable law.
            We may take reasonable steps to protect accounts and the service where suspicious or unauthorised activity is
            detected.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">4. Lessons, Slides, Flash Cards, Question Banks and Quizzes</h2>
          <p>StudyLea hosts educational materials and assessments created by tutors and administrators. Content may include:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Structured lessons, presentation slides, and downloadable slide decks.</li>
            <li>Code examples and technical walkthroughs.</li>
            <li>Module question banks (including images), flash cards, multi-format interactive quizzes, and tutor-exported standalone offline HTML quiz apps.</li>
            <li>Classroom assignments, self-directed practice quizzes, coins, leaderboards, and challenge groups.</li>
          </ul>
          <p className="mt-2">
            Some lessons, slides, or quiz questions may be drafted, summarised, or refined with the assistance of
            artificial intelligence (AI) tools and reviewed by tutors or administrators before publication.
          </p>
          <p className="mt-2">
            Although reasonable efforts are made to maintain quality and accuracy, errors, omissions, or outdated
            information may occur. We do not guarantee that all content is complete, accurate, or current.
          </p>
          <p className="mt-2">
            <strong>Tutor Material Ownership &amp; Responsibility:</strong> Tutors must only upload, enter, attach, or
            otherwise work with their own original materials or third-party materials that they legally own, license, or
            have authorisation to use for educational purposes (including when supplying reference materials or prompts
            to AI-assisted generation tools). Tutors are solely responsible for ensuring their materials comply with
            copyright and other applicable laws. StudyLea does not verify ownership or licensing of tutor-supplied
            materials and is not responsible or liable for any unauthorised use, infringement, or claims arising from
            such materials.
          </p>
          <p className="mt-2">
            <strong>Educational Disclaimer:</strong> Content on StudyLea is provided for educational and instructional
            purposes only. It is not a substitute for advice from an appropriately qualified professional, and outcomes
            can vary with individual circumstances.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">5. Learning Activities and Feedback</h2>
          <p>
            StudyLea may provide optional learning activities, topic recommendations, leaderboards, challenge groups,
            and custom practice tools. You can adjust personal learning and display preferences in your profile.
          </p>
          <p className="mt-2">If you submit suggestions or feedback:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>You acknowledge that we are not obligated to accept or implement them.</li>
            <li>You understand that we may use the feedback to improve StudyLea.</li>
            <li>You agree not to submit unlawful, abusive, or infringing material.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">6. Intellectual Property and Use of Content</h2>
          <p>
            Unless otherwise stated, the original materials created for StudyLea, including its website design, interface,
            and platform software, are owned by or licensed to StudyLea&apos;s operator. Tutors and institutions retain
            applicable rights to original course materials they author or upload, and confirm that they hold the
            necessary rights or legal permission for any materials they bring onto the platform. StudyLea assumes no
            responsibility or liability for intellectual property claims relating to tutor- or user-supplied materials.
          </p>
          <p className="mt-2">You may access and use platform content for authorised educational and personal learning purposes.</p>
          <p className="mt-2">You must not, without prior permission or another valid legal basis:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Copy or reproduce substantial portions of StudyLea&apos;s platform or restricted course content.</li>
            <li>Republish or redistribute lessons, question banks, or quiz materials outside authorised classrooms.</li>
            <li>Sell, license, or commercially exploit platform content.</li>
            <li>Scrape or systematically extract content or question banks from the platform.</li>
            <li>Remove copyright notices or other ownership information.</li>
          </ul>
          <p className="mt-2">
            If you believe content on StudyLea infringes your intellectual property rights, please contact us using the
            details in Section 12.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">7. Acceptable Use</h2>
          <p>You agree not to:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Use StudyLea for unlawful purposes or to harm others.</li>
            <li>Upload, share, or process copyrighted or proprietary third-party materials without proper legal right or permission.</li>
            <li>Attempt to access accounts, classrooms, personal data, or systems without authorisation.</li>
            <li>Interfere with, disrupt, or overload the platform.</li>
            <li>Introduce malicious software or attempt to compromise the security of the service.</li>
            <li>Scrape, harvest, or systematically collect information or assessment items without permission.</li>
            <li>Share quiz answers or bypass assessment controls in violation of classroom rules.</li>
          </ul>
          <p className="mt-2">We may take reasonable action if these rules are breached.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">8. Availability and Changes to StudyLea</h2>
          <p>
            We make reasonable efforts to keep StudyLea available, but uninterrupted access cannot be guaranteed.
          </p>
          <p className="mt-2">
            Features, content, and functionality may be added, modified, suspended, or discontinued from time to time. We
            may also temporarily restrict access for maintenance, security, technical issues, or other operational reasons.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">9. Account Suspension and Termination</h2>
          <p>
            You may stop using StudyLea at any time. Where self-service deletion is enabled, you can delete your account
            from Account settings, which removes your account and associated personal data as described in our Privacy
            Policy.
          </p>
          <p className="mt-2">We may suspend or terminate access to an account where reasonably necessary, including where:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>These Terms have been materially breached.</li>
            <li>An account is being used for unlawful or unauthorised activities.</li>
            <li>There is a security risk or suspected misuse.</li>
            <li>Continued access may harm the platform or other users.</li>
          </ul>
          <p className="mt-2">Where reasonably practicable, we will take appropriate steps to notify affected users.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">10. Disclaimer and Limitation of Liability</h2>
          <p>StudyLea is provided on an &quot;as is&quot; and &quot;as available&quot; basis.</p>
          <p className="mt-2">To the extent permitted by law, we make no guarantee that:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>The platform will always be available or uninterrupted.</li>
            <li>All content will be accurate, complete, or up to date.</li>
            <li>The platform will be free from errors or technical issues.</li>
            <li>The service will meet every user&apos;s individual requirements.</li>
          </ul>
          <p className="mt-2">
            To the extent permitted by applicable law, we will not be liable for any indirect, incidental, special, or
            consequential losses arising from the use of, or inability to use, StudyLea, or for any claims, losses, or
            disputes resulting from materials uploaded, entered, or used by tutors or other users without proper rights
            or permissions.
          </p>
          <p className="mt-2">
            Nothing in these Terms excludes or limits any liability, right, or remedy that cannot legally be excluded or
            limited under Singapore law.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">11. Privacy</h2>
          <p>
            Your privacy matters to us. Our{" "}
            <Link href={privacyUrl} className="font-medium text-teal-700 hover:text-teal-600 dark:text-teal-300">
              Privacy Policy
            </Link>{" "}
            explains how personal data is collected, used, disclosed, retained, and protected when you access or use
            StudyLea. The Privacy Policy should be read together with these Terms.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">12. Governing Law and Contact</h2>
          <p>
            These Terms are governed by the laws of Singapore. Any disputes arising from the use of StudyLea will be
            subject to the jurisdiction of the courts of Singapore, subject to any mandatory rights or protections
            available under applicable law.
          </p>
          <p className="mt-2">
            If you have questions, feedback, account-related requests, or concerns about these Terms, you can contact us
            at:
          </p>
          <p className="mt-2 font-semibold">StudyLea – Support</p>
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
          <p className="mt-2">We will make reasonable efforts to review and respond to enquiries.</p>
        </section>

        <p className="pt-2 text-center font-semibold text-slate-900 dark:text-white">
          Thank you for using StudyLea.
        </p>
      </div>
      </main>
    </div>
  );
}
