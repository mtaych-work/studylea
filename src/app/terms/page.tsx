/*
 * Change history
 * - 2026-12-14: Added the shared general educational disclaimer wording to the lesson-content terms.
 * - 2026-12-12: Draft for review. Section 6 now covers voluntary contributions via Ko-fi and third-party links;
 *   section 9 commits to notice before any paid features are introduced. Last updated date set to 12 December 2026.
 */
import Link from "next/link";

export const metadata = { title: "Terms of Use | Idealea" };

export default function TermsPage({ searchParams }: { searchParams: { from?: string } }) {
  const fromConsent = searchParams.from === "consent";
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-slate-800 dark:text-slate-200">
      <Link href={fromConsent ? "/consent" : "/register"} className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">
        {fromConsent ? "← Back to review terms" : "← Back to registration"}
      </Link>
      <h1 className="mt-6 text-3xl font-extrabold text-slate-900 dark:text-white">Terms of Use</h1>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-400">Last updated: 14 December 2026</p>

      <div className="mt-8 space-y-6 leading-7">
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">1. About Idealea</h2>
          <p>
            Idealea (&quot;Idealea&quot;, &quot;we&quot;, &quot;us&quot; or &quot;our&quot;) is a personal learning app developed and maintained by an
            individual in Singapore.
          </p>
          <p className="mt-2">
            It is a small independent hobby project created out of an interest in lifelong learning and sharing knowledge
            through short educational lessons, key insights, quizzes and optional learning challenges.
          </p>
          <p className="mt-2">
            By accessing or using Idealea, you agree to these Terms of Use. If you do not agree, please do not use the service.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">2. Who Can Use Idealea</h2>
          <p>You must be legally permitted to use Idealea under applicable laws.</p>
          <p className="mt-2">
            If you are under 18, you should use Idealea only with the involvement and permission of a parent or legal guardian.
            Your parent or guardian should review these Terms with you and supervise your use where appropriate.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">3. Your Account</h2>
          <p>Some features of Idealea require you to register for an account. When creating an account, you agree to:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Provide accurate and up-to-date registration information.</li>
            <li>Keep your login credentials confidential.</li>
            <li>Take reasonable steps to prevent unauthorised access to your account.</li>
            <li>Notify us if you believe your account has been accessed or used without your permission.</li>
          </ul>
          <p className="mt-2">
            You are responsible for activities carried out through your account, to the extent permitted by applicable law.
            We may take reasonable steps to protect accounts and the service where suspicious or unauthorised activity is
            detected.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">4. Guest Preview</h2>
          <p>Idealea may provide a limited selection of lessons that can be accessed without registering for an account.</p>
          <p className="mt-2">Guest preview content:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Is provided for introductory purposes.</li>
            <li>May have limited functionality.</li>
            <li>Is not necessarily saved to a personal learning account.</li>
            <li>May be changed, expanded or removed at any time.</li>
          </ul>
          <p className="mt-2">An account may be required to access additional features and maintain personal learning progress.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">5. Lessons and Learning Content</h2>
          <p>Idealea provides educational content for general learning and personal interest. The content may include:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Short educational lessons.</li>
            <li>Key insights and summaries.</li>
            <li>Interactive quizzes and assessments.</li>
            <li>Learning challenges and other educational activities.</li>
          </ul>
          <p className="mt-2">
            Some content may be drafted, summarised or refined with the assistance of artificial intelligence (AI) tools and
            may be reviewed or edited before publication.
          </p>
          <p className="mt-2">
            Although reasonable efforts are made to maintain the quality and accuracy of the content, errors, omissions or
            outdated information may occur. We do not guarantee that all content is complete, accurate or current.
          </p>
          <p className="mt-2">
            <strong>Educational Disclaimer:</strong> The information in this lesson is provided for general educational and
            informational purposes only. It is not a substitute for advice from an appropriately qualified professional,
            and outcomes can vary with individual circumstances.
          </p>
          <p className="mt-2">
            Please verify important facts, consider your own situation and applicable laws or requirements, and seek
            personalised professional guidance before acting on any sensitive or consequential decision described in a lesson.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">6. Challenges, Course Requests, Feedback and Voluntary Contributions</h2>
          <p>
            Idealea may provide optional brain-break challenges and other learning activities. You can turn brain-break
            challenges off in your profile.
          </p>
          <p className="mt-2">You may also submit suggestions, feedback or requests for books, courses and learning topics. By submitting a request or suggestion:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>You acknowledge that we are not obligated to accept or implement it.</li>
            <li>You understand that we may use the feedback to improve Idealea.</li>
            <li>You agree not to submit unlawful, abusive or infringing material.</li>
          </ul>
          <p className="mt-2">We do not guarantee that any requested content or feature will be developed or made available.</p>
          <p className="mt-2">
            <span className="font-medium text-slate-900 dark:text-white">Voluntary contributions.</span> Idealea may accept
            voluntary contributions through Ko-fi, a third-party platform. Contributions are optional and do not give you any
            additional features, privileges, priority access or other benefits. They are not payments for goods, services or
            subscriptions. Ko-fi and the payment providers it uses operate under their own terms and fee arrangements. To make
            a contribution, you must be legally able to make the payment under Ko-fi&apos;s terms, including any minimum age
            requirement.
          </p>
          <p className="mt-2">
            Contributions are generally non-refundable. If you were charged in error or more than once, contact us and each
            request will be considered individually. Ko-fi&apos;s and the payment provider&apos;s refund policies also apply.
          </p>
          <p className="mt-2">
            Idealea is not a registered charity or an approved Institution of a Public Character in Singapore, and
            contributions are not tax-deductible.
          </p>
          <p className="mt-2">
            <span className="font-medium text-slate-900 dark:text-white">Third-party links.</span> Links to third-party websites,
            including Ko-fi, are provided for convenience. We do not control those sites and are not responsible for their
            content or practices. Their own terms and privacy policies apply when you use them.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">7. Intellectual Property and Use of Content</h2>
          <p>
            Unless otherwise stated, the original materials created for Idealea, including its website design, interface,
            lesson presentation, original text, quizzes and other original content, are owned by or used with permission by
            Idealea&apos;s operator.
          </p>
          <p className="mt-2">You may access and use the content for personal, non-commercial learning purposes.</p>
          <p className="mt-2">You must not, without prior permission or another valid legal basis:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Copy or reproduce substantial portions of Idealea&apos;s original content.</li>
            <li>Republish or redistribute its lessons or learning materials.</li>
            <li>Sell, license or commercially exploit its content.</li>
            <li>Scrape or systematically extract content from the platform.</li>
            <li>Remove copyright notices or other ownership information.</li>
          </ul>
          <p className="mt-2">
            Some lessons may refer to, discuss or summarise books, ideas, concepts and other third-party materials. The
            underlying rights to those materials remain with their respective copyright owners. Idealea does not claim
            ownership of third-party works merely because they are discussed or referenced on the platform.
          </p>
          <p className="mt-2">
            If you believe content on Idealea infringes your intellectual property rights, please contact us using the details
            in Section 13.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">8. Acceptable Use</h2>
          <p>You agree not to:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Use Idealea for unlawful purposes or to harm others.</li>
            <li>Attempt to access accounts, personal data or systems without authorisation.</li>
            <li>Interfere with, disrupt or overload the platform.</li>
            <li>Introduce malicious software or attempt to compromise the security of the service.</li>
            <li>Scrape, harvest or systematically collect information from the platform without permission.</li>
            <li>Copy, redistribute or resell content in violation of these Terms or applicable law.</li>
            <li>Misuse the platform in a way that affects other users or its operation.</li>
          </ul>
          <p className="mt-2">We may take reasonable action if these rules are breached.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">9. Availability and Changes to Idealea</h2>
          <p>
            Idealea is a small independent project. We make reasonable efforts to keep it available, but uninterrupted access
            cannot be guaranteed.
          </p>
          <p className="mt-2">
            Features, content and functionality may be added, modified, suspended or discontinued from time to time. We may
            also temporarily restrict access for maintenance, security, technical issues or other operational reasons.
          </p>
          <p className="mt-2">We do not guarantee that Idealea will remain available indefinitely.</p>
          <p className="mt-2">
            Idealea is currently free to use. If paid features or charges are introduced in future, we will clearly
            communicate this in the app before the change takes effect.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">10. Account Suspension and Termination</h2>
          <p>
            You may stop using Idealea at any time. You can delete your account from your profile, which removes your account
            and associated personal data as described in our Privacy Policy.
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
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">11. Disclaimer and Limitation of Liability</h2>
          <p>Idealea is provided on an &quot;as is&quot; and &quot;as available&quot; basis.</p>
          <p className="mt-2">To the extent permitted by law, we make no guarantee that:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>The platform will always be available or uninterrupted.</li>
            <li>All content will be accurate, complete or up to date.</li>
            <li>The platform will be free from errors or technical issues.</li>
            <li>The service will meet every user&apos;s individual requirements.</li>
          </ul>
          <p className="mt-2">
            To the extent permitted by applicable law, we will not be liable for indirect, incidental, special or consequential
            losses arising from the use of, or inability to use, Idealea.
          </p>
          <p className="mt-2">
            Nothing in these Terms excludes or limits any liability, right or remedy that cannot legally be excluded or limited
            under Singapore law.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">12. Privacy</h2>
          <p>
            Your privacy matters to us. Our{" "}
            <Link href="/privacy" className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">
              Privacy Policy
            </Link>{" "}
            explains how personal data is collected, used, disclosed, retained and protected when you access or use Idealea.
            The Privacy Policy should be read together with these Terms.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">13. Governing Law and Contact</h2>
          <p>
            These Terms are governed by the laws of Singapore. Any disputes arising from the use of Idealea will be subject to
            the jurisdiction of the courts of Singapore, subject to any mandatory rights or protections available under
            applicable law.
          </p>
          <p className="mt-2">
            If you have questions, feedback, account-related requests or concerns about these Terms, you can contact us at:
          </p>
          <p className="mt-2 font-semibold">Idealea – Support</p>
          <p className="mt-1">
            Email:{" "}
            <a className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300" href="mailto:idealea.support@gmail.com">idealea.support@gmail.com</a>
          </p>
          <p className="mt-1">
            Website:{" "}
            <a className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300" href="https://idealea.vercel.app/">https://idealea.vercel.app/</a>
          </p>
          <p className="mt-2">We will make reasonable efforts to review and respond to enquiries.</p>
        </section>

        <p className="pt-2 text-center font-semibold text-slate-900 dark:text-white">
          Thank you for using Idealea and being part of this learning project.
        </p>
      </div>
    </main>
  );
}
