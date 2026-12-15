# StudyLea

StudyLea is a Next.js application for teachers to prepare lessons and quizzes and for students to read lessons and submit quiz attempts.

## Local setup

1. Install dependencies:
   `npm install`
2. Create `.env.local` using `.env.example`.
3. Start a local PostgreSQL database and set `STUDYLEA_DATABASE_URL`.
4. Push the Prisma schema:
   `npm run db:push`
5. Start the application:
   `npm run dev`

Required environment variables:

- `STUDYLEA_DATABASE_URL`
- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL`
