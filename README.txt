Job Application Auto-Fill Assistant  (v1.9.2)
=============================================

SITES
LinkedIn, Naukri, Shine, Indeed, Foundit and Michael Page (michaelpage.co.in)

HOW TO INSTALL (Chrome / Edge / Brave)
1. Unzip this folder somewhere permanent.
2. Go to chrome://extensions and turn on "Developer mode".
3. Remove any older copy, then click "Load unpacked" and pick this folder.
4. Click the extension icon, fill in your profile (including Full Name and
   Email) and press "Save Profile Settings".

MICHAEL PAGE AUTO-APPLY
1. In the popup press "Michael Page" - it opens michaelpage.co.in/jobs
   (or /jobs/<title>/<city> from your Search Target).
2. Sign in to your Michael Page MyPage account once (recommended).
3. A dark bar with "Start Auto-Apply" appears top-right. Press it.
4. For up to 15 jobs on the page it will: open the job -> click Apply ->
   fill personal information -> click Next/Continue -> tick the privacy / (and UNtick "Email me more jobs") /
   consent box -> click Apply/Submit -> next job. It handles up to 8 form
   steps per job. Progress survives page changes. Press "Stop Auto-Apply"
   at any time.
   TIP: if you are already on a michaelpage.co.in/job-apply/... page,
   just press Start - it continues the application from that page
   (Next -> privacy checkbox -> Apply Now).
5. If it can't find an Apply/Submit button, or you are logged out, it
   skips the job / stops and tells you in the bar.

INDEED AUTO-APPLY (in.indeed.com)
1. Sign in to Indeed once. In the popup press "Indeed" - it opens a search
   for your Target Job Title / City.
2. Press "Start Auto-Apply" in the dark bar (top-right). Use a full-width
   browser window so the job detail pane shows beside the list.
3. For up to 15 jobs it will: open the job -> click "Apply now" -> in the
   Smart Apply tab fill contact/salary/experience fields -> Continue ... ->
   "Submit your application" -> close that tab -> next job.
3b. v1.7: the same title filter / skip words as Michael Page (popup) are applied to Indeed job titles BEFORE opening a job,
   and it moves on to the next result pages (up to 60 cards) until 15 applications are done.
   The popup's Indeed button adds &iafilter=1 (Easily apply jobs only; Indeed may ignore it on some accounts).
4. Skipped automatically: "Apply on company site" jobs, jobs already
   applied, and jobs with questions it can't answer from your profile
   (e.g. "years of experience with <specific skill>", yes/no screening
   questions, assessments, CV uploads). Nothing is guessed.
5. If you're already on a smartapply.indeed.com form, Start just finishes
   that one application. Change IND_MAX_JOBS at the top of indeed.js to
   raise/lower the per-run limit.

TITLE FILTER (Michael Page)
- Popup: "Job title must contain" (comma-separated alternatives, e.g. IT Manager, IT Head, Head of IT, CIO)
  and "Skip titles containing" (default: presales, pre-sales, sales). Only matching jobs are applied to.
  Leave the first box empty to use the words from Target Job Title. The next 5 result pages are scanned
  automatically to find enough matches. Press Save Profile Settings after editing.

REMEMBERED DROPDOWNS (Michael Page)
- The first time a dropdown (Industry, Sub Industry, Department, Current Role...) is empty, pick it
  yourself and click Next. The choice is saved by field label and re-selected automatically on
  every later job (parent first, so Sub Industry/Current Role fill after Industry/Department).
- Or type the answers once in the popup (Michael Page dropdown answers) - exact option text - and Save.
- If the form is rejected (red "This field is required"), the run STOPS on that page and lists what is empty.
- Popup -> "Forget remembered dropdown answers" clears them.

NAUKRI AUTO-APPLY (naukri.com)  - rewritten in v1.8
1. Log in to Naukri. Open a search ("Naukri" button in the popup) or Recommended jobs, then press "Start Auto-Apply".
2. Only jobs whose title matches the popup's "Job title must contain" / not in "Skip titles containing" are used.
3. Each job opens in a new tab (opened by the extension), "Apply" is clicked, the tab closes, the next job follows.
   Up to 15 successful applications; it also moves to the next result pages.
4. Skipped: "Apply on company site" and already-applied jobs.
5. RECRUITER QUESTIONS (v1.9): when Naukri shows "Kindly answer all the recruiter's questions" it answers them, in this order:
   (a) your rules in the popup ("zoho = 3", "relocate = Yes"), (b) answers it learned from you before,
   (c) your profile (total experience, current/expected CTC, notice period, city, phone, email),
   (d) unknown question -> it waits indefinitely for YOU to answer (type + Save) and remembers the answer. The job tab stays open; use Stop Auto-Apply if you want to cancel.
   "Years of experience in <skill>" is never answered with your total experience - set a rule or answer it once.
   Please keep answers truthful - recruiters read them.

STOP BUTTON (v1.9.1)
- "Stop Auto-Apply" now sets a global stop flag that every tab and every loop checks, so nothing restarts it.
  All open bars switch to "Stopped", and no job is counted or navigated after you press Stop.

NAUKRI QUESTIONS - YOU ARE ALWAYS IN CONTROL (v1.9.2)
- Automatic mode: the script announces its answer and waits 5 s. Click or type anywhere in the chat and it backs off
  completely; it then waits for you (the 90 s timer restarts every time you type) and remembers what you answered.
- Manual mode (popup, now the safe default): the script never types or submits; you answer, it only learns. The automation does not move to another job while the recruiter chat is waiting for you.

NOTES
- Michael Page may ask for a CV upload or extra questions; those can't be
  auto-filled, so such jobs are skipped. Check your MyPage "applications"
  list afterwards to confirm what actually went through.
- Automated applying may breach a site's terms of use; use at your own risk
  and keep batches small.
- Change MP_MAX_JOBS at the top of the Michael Page section in content.js
  to raise/lower the per-run limit.
