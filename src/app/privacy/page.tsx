/*
 * Change history
 * - 2026-12-12: Draft for review. Added Ko-fi donation data (section 2.5), donation purpose (section 3),
 *   Ko-fi as a third-party service (section 4.3), overseas transfer (section 5), Ko-fi cookie note (section 6),
 *   and donor data retention (section 7). Dates updated to 12 December 2026.
 */
import Link from "next/link";

export const metadata = { title: "Privacy Policy | Idealea" };

export default function PrivacyPage({ searchParams }: { searchParams: { from?: string } }) {
  const fromConsent = searchParams.from === "consent";
  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-slate-800 dark:text-slate-200">
      <Link href={fromConsent ? "/consent" : "/register"} className="text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300">
        {fromConsent ? "← Back to review terms" : "← Back to registration"}
      </Link>
      <h1 className="mt-6 text-3xl font-extrabold text-slate-900 dark:text-white">Privacy Policy</h1>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-400">Effective Date: 12 December 2026</p>
      <p className="mt-1 text-sm text-slate-700 dark:text-slate-400">Last Updated: 12 December 2026</p>

      <div className="mt-8 space-y-6 leading-7">
        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">1. Introduction</h2>
          <p>Welcome to Idealea.</p>
          <p className="mt-2">
            Idealea (&quot;Idealea&quot;, &quot;we&quot;, &quot;us&quot; or &quot;our&quot;) is a personal learning project developed and maintained by an
            individual in Singapore. It was created out of an interest in lifelong learning and sharing knowledge through
            short educational lessons, key insights, interactive quizzes and optional learning challenges.
          </p>
          <p className="mt-2">
            This Privacy Policy explains how personal data is collected, used, disclosed, stored and protected when you
            visit or use Idealea:{" "}
            <a className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300" href="https://idealea.vercel.app/">https://idealea.vercel.app/</a>
          </p>
          <p className="mt-2">
            We respect your privacy and handle personal data in accordance with applicable Singapore laws, including the
            Personal Data Protection Act 2012 (&quot;PDPA&quot;). When you create an account, you consent to this Privacy Policy
            by ticking the box at registration.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">2. Personal Data We Collect</h2>
          <p>The information we collect depends on how you use Idealea. It may include the following categories.</p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.1 Account Information</h3>
          <p>When you register for an account, we may collect:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Email address</li>
            <li>Username or display name</li>
            <li>Account creation date and account status</li>
            <li>Authentication-related information required to manage your account</li>
          </ul>
          <p className="mt-2">
            Passwords are stored only in hashed form, never in plain text.
          </p>
          <p className="mt-2">
            <span className="font-medium text-slate-900 dark:text-white">Children.</span> If you are under 18, please use
            Idealea with a parent or guardian&apos;s permission. A parent or guardian with concerns about a child&apos;s personal
            data can contact us using the details in Section 9.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.2 Learning Activity and Preferences</h3>
          <p>To provide the learning features, we may collect:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Lessons viewed or completed</li>
            <li>Lessons saved to your personal learning library</li>
            <li>Quiz answers, scores and results</li>
            <li>Learning progress and activity</li>
            <li>Selected topics and learning preferences</li>
            <li>Participation in optional learning challenges</li>
          </ul>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.3 Course Requests</h3>
          <p>When you suggest a course, we collect the book title, topic, or website URL you provide, any extra context or learning goal you enter, and the number of lessons you request. Each request is linked to your account. An administrator reviews requests before any course is published, and the request content is sent to the AI service described in Section 4.2 to generate the course. If you submit a website URL, we fetch the text of that public page. That website operates independently and has its own privacy policy, and we are not responsible for how it handles personal data.</p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.4 Technical Information</h3>
          <p>
            When you access Idealea, certain technical information may be collected automatically by the website or its
            service providers. Depending on the services and configurations used, this may include:
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>IP address</li>
            <li>Browser type and version</li>
            <li>Device and operating system information</li>
            <li>Date and time of access</li>
            <li>Session identifiers and cookie information</li>
            <li>Technical logs and diagnostic information</li>
          </ul>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">2.5 Voluntary Contributions</h3>
          <p>
            If you choose to make a voluntary contribution through Ko-fi, Ko-fi and its payment providers collect the payment
            details needed to process it. Idealea does not receive or store your card, bank or PayPal details. Depending on
            your Ko-fi settings, Idealea may receive your name or display name, email address, the amount and date of the
            contribution, and any message you include.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">3. How We Use Personal Data</h2>
          <p>We use personal data for purposes reasonably related to operating and improving Idealea, including:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Creating, authenticating and managing user accounts</li>
            <li>Providing lessons, quizzes and other learning features</li>
            <li>Generating and refining lessons and courses from requests, using the AI model providers in section 4.2</li>
            <li>Maintaining saved lessons and learning progress</li>
            <li>Remembering learning preferences</li>
            <li>Reviewing content requests and feedback</li>
            <li>Responding to enquiries</li>
            <li>Acknowledging voluntary contributions received through Ko-fi</li>
            <li>Maintaining the security, reliability and performance of the website</li>
            <li>Identifying and preventing unauthorised access or misuse</li>
            <li>Meeting applicable legal obligations</li>
          </ul>
          <p className="mt-2">
            We will not use personal data for purposes unrelated to these without your consent, where the PDPA requires it.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">4. Third-Party Services and Disclosure</h2>
          <p>Idealea relies on external services to operate. These providers may process personal data as necessary to deliver their services.</p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">4.1 Website Hosting and Database</h3>
          <p>
            Idealea&apos;s website, server code and database are hosted through Vercel. Accounts, lessons, progress and
            requests are all stored and processed on Vercel. These services may process account information, learning
            activity and technical information necessary to operate, secure and maintain the platform.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">4.2 AI Model Providers</h3>
          <p>
            When the admin team generates or refines lessons and courses, the topics and course details in a request may be
            sent to a third-party AI model provider, which may be located outside Singapore, or to a model server the
            operator configures.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">4.3 Donation Platform (Ko-fi)</h3>
          <p>
            Voluntary contributions are processed by Ko-fi, an independent third-party platform, using payment providers such
            as PayPal or Stripe. Ko-fi and those providers collect and process your payment and donor information under their
            own privacy policies. The Support page loads Ko-fi&apos;s donation button image from Ko-fi&apos;s servers.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">4.4 Other Permitted Disclosures</h3>
          <p>Personal data may also be disclosed where reasonably necessary to:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Comply with applicable laws or lawful requests</li>
            <li>Investigate suspected fraud, misuse or security incidents</li>
            <li>Protect the rights, property or safety of users or others</li>
            <li>Enforce applicable terms or agreements</li>
          </ul>
          <p className="mt-2">We do not sell or rent users&apos; personal data.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">5. Overseas Transfer of Personal Data</h2>
          <p>
            Some service providers used by Idealea,             including Vercel and other infrastructure providers, and Ko-fi and the payment providers it uses, may store or
            process personal data outside Singapore.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">6. Cookies and Similar Technologies</h2>
          <p>Idealea uses only essential cookies, which:</p>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            <li>Maintain your login session</li>
            <li>Store the sample lessons shown in the guest preview</li>
          </ul>
          <p className="mt-2">
            We do not use analytics or advertising cookies. When you click through to Ko-fi from the Support page, Ko-fi&apos;s own
            cookies and policies apply on its site. You can manage or disable cookies through your browser settings.
            However, disabling these cookies may affect features such as account login and the guest preview.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">7. Data Retention and Account Deletion</h2>
          <p>
            We retain personal data only for as long as reasonably necessary to fulfil the purposes for which it was
            collected, or as required by applicable laws.
          </p>
          <p className="mt-2">
            When personal data is no longer required, we will take reasonable steps to delete, anonymise or securely
            dispose of it.
          </p>
          <p className="mt-2">
            You can delete your Idealea account at any time from Account settings, as described in Section 8.2.
          </p>
          <p className="mt-2">
            When you delete your account, we keep a deletion record containing your email address and the date and time
            of deletion. It does not contain your name or user ID. We keep it to show that a deletion was carried out, and
            we delete it within 3 months of the deletion.
          </p>
                      <p className="mt-2">
                        Donor information received through Ko-fi (such as name, email address, amount and message) is kept for 3 months
                        and then deleted, unless a longer period is required by applicable law.
                      </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">8. Your Rights and Choices</h2>
          <p>You may:</p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">8.1 Access and Correct Your Data</h3>
          <p>
            View your profile details on your profile page. Your name, email address and password can be updated in Account
            settings, and your learning interests and recommendation mode on your profile. Changing your email address
            requires your current password. To correct other personal data, contact us using the details in Section 9.
          </p>

          <h3 className="mt-4 font-semibold text-slate-900 dark:text-white">8.2 Delete Your Account</h3>
          <p>
            Delete your account at any time from Account settings. You must enter your current password to confirm. This
            permanently removes your account and associated personal data, including your saved lessons, learning progress,
            quiz attempts and course requests. Published lessons remain in the library. A deletion record with your email
            address is kept for 3 months, as described in Section 7.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">9. Contact and Data Protection Enquiries</h2>
          <p>
            If you have questions about this Privacy Policy, wish to exercise your personal data rights or have concerns
            about how your information is handled, you may contact:
          </p>
          <p className="mt-2 font-semibold">Idealea – Privacy and Data Protection Enquiries</p>
          <p className="mt-1">
            Email:{" "}
            <a className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300" href="mailto:idealea.support@gmail.com">idealea.support@gmail.com</a>
          </p>
          <p className="mt-1">
            Website:{" "}
            <a className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-300" href="https://idealea.vercel.app/">https://idealea.vercel.app/</a>
          </p>
          <p className="mt-2">We will make reasonable efforts to review and respond to enquiries in accordance with applicable Singapore law.</p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">10. Changes to This Privacy Policy</h2>
          <p>
            This Privacy Policy may be updated from time to time to reflect changes to Idealea&apos;s features, technology,
            service providers or applicable legal requirements.
          </p>
          <p className="mt-2">
            When changes are made, the revised policy will be published on this page and the &quot;Last Updated&quot; date will be
            amended.
          </p>
          <p className="mt-2">
            Where changes materially affect how personal data is collected, used or disclosed, we will take reasonable steps
            to notify users or obtain consent where required by law.
          </p>
        </section>
      </div>
    </main>
  );
}
