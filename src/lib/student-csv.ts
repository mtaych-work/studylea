// Change history
// - 2026-12-17: Added duplicate student ID detection with overwrite or reject handling for CSV imports.
// - 2026-12-17: Added CSV parsing and bulk student account import for teacher classrooms.

import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { newLearnerTrialEndsAt } from "@/lib/account-access";
import { DEFAULT_STUDENT_PASSWORD } from "@/lib/teacher-classrooms";

export const MAX_CSV_ROWS = 500;

export type StudentCsvRow = {
  row: number;
  name: string;
  studentId: string;
};

export type StudentImportError = {
  row: number;
  studentId?: string;
  message: string;
};

export type StudentImportDuplicate = {
  row: number;
  studentId: string;
  name: string;
  existingName: string | null;
  existingEmail: string;
  alreadyMember: boolean;
};

export type DuplicateAction = "overwrite" | "reject";

export type StudentImportResult = {
  total: number;
  created: number;
  linked: number;
  overwritten: number;
  rejected: number;
  alreadyMember: number;
  failed: number;
  temporaryPassword: string;
  errors: StudentImportError[];
  requiresConfirmation?: boolean;
  duplicates?: StudentImportDuplicate[];
};

class CsvImportError extends Error {}

/** Default email for school-managed accounts that sign in with a student ID. */
export function studentPlaceholderEmail(studentId: string): string {
  const slug = studentId
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/^-+|-+$/g, "") || "student";
  return `${slug}@studylea.com`;
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  const candidates = [",", ";", "\t"];
  let best = ",";
  let bestCount = -1;
  for (const delimiter of candidates) {
    let count = 0;
    let inQuotes = false;
    for (const char of firstLine) {
      if (char === '"') inQuotes = !inQuotes;
      else if (!inQuotes && char === delimiter) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = delimiter;
    }
  }
  return best;
}

/** Splits CSV text into trimmed rows, supporting quoted fields, escaped quotes, and comma/semicolon/tab delimiters. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < clean.length; index++) {
    const char = clean[index];
    if (inQuotes) {
      if (char === '"') {
        if (clean[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && clean[index + 1] === "\n") index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => cells.some((cell) => cell.length > 0));
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const NAME_HEADERS = ["name", "fullname", "studentname", "learnername", "displayname"];
const ID_HEADERS = ["studentid", "studentnumber", "studentno", "studentcode", "learnerid", "studentidentifier", "id"];

/** Reads name + studentID rows from a CSV, accepting an optional header row in any column order. */
export function parseStudentCsv(text: string): { rows: StudentCsvRow[]; errors: StudentImportError[] } {
  const table = parseCsv(text);
  if (table.length === 0) throw new CsvImportError("The CSV file is empty.");

  let nameIndex = 0;
  let idIndex = 1;
  let startRow = 0;

  const headerCells = table[0].map(normalizeHeader);
  const headerNameIndex = headerCells.findIndex((cell) => NAME_HEADERS.includes(cell));
  const headerIdIndex = headerCells.findIndex((cell) => ID_HEADERS.includes(cell));
  if (headerNameIndex !== -1 && headerIdIndex !== -1) {
    nameIndex = headerNameIndex;
    idIndex = headerIdIndex;
    startRow = 1;
  } else if (table[0].length < 2) {
    throw new CsvImportError("CSV rows must contain a name and a studentID column.");
  }

  const dataRows = table.slice(startRow);
  if (dataRows.length === 0) throw new CsvImportError("The CSV file has a header but no student rows.");
  if (dataRows.length > MAX_CSV_ROWS) {
    throw new CsvImportError(`A single upload can include at most ${MAX_CSV_ROWS} students.`);
  }

  const rows: StudentCsvRow[] = [];
  const errors: StudentImportError[] = [];
  const seenIds = new Set<string>();

  dataRows.forEach((cells, index) => {
    const rowNumber = startRow + index + 1;
    const name = (cells[nameIndex] ?? "").trim();
    const studentId = (cells[idIndex] ?? "").trim();

    if (!name && !studentId) return;
    if (!name) {
      errors.push({ row: rowNumber, studentId: studentId || undefined, message: "Student name is missing." });
      return;
    }
    if (!studentId) {
      errors.push({ row: rowNumber, message: "Student ID is missing." });
      return;
    }
    if (name.length > 120) {
      errors.push({ row: rowNumber, studentId, message: "Student name must be 120 characters or fewer." });
      return;
    }
    if (studentId.length > 64) {
      errors.push({ row: rowNumber, studentId, message: "Student ID must be 64 characters or fewer." });
      return;
    }
    if (!/^[A-Za-z0-9._@-]+$/.test(studentId)) {
      errors.push({ row: rowNumber, studentId, message: "Student ID may only contain letters, numbers, dots, underscores, @, and hyphens." });
      return;
    }
    const normalizedId = studentId.toLowerCase();
    if (seenIds.has(normalizedId)) {
      errors.push({ row: rowNumber, studentId, message: "Duplicate student ID in this CSV file." });
      return;
    }
    seenIds.add(normalizedId);
    rows.push({ row: rowNumber, name, studentId });
  });

  return { rows, errors };
}

async function findExistingStudent(studentId: string) {
  const placeholderEmail = studentPlaceholderEmail(studentId);
  return prisma.user.findFirst({
    where: {
      OR: [
        { studentId: { equals: studentId, mode: "insensitive" } },
        { email: placeholderEmail },
      ],
    },
    select: { id: true, role: true, studentId: true, email: true, name: true },
  });
}

/** Finds valid CSV rows whose Student ID already belongs to an existing student account. */
export async function findCsvImportDuplicates(classroomId: string, csvText: string): Promise<StudentImportDuplicate[]> {
  const { rows } = parseStudentCsv(csvText);
  const duplicates: StudentImportDuplicate[] = [];
  for (const row of rows) {
    const existing = await findExistingStudent(row.studentId);
    if (!existing || existing.role !== "STUDENT") continue;
    const member = await prisma.classroomMember.findUnique({
      where: { userId_classroomId: { userId: existing.id, classroomId } },
      select: { id: true },
    });
    duplicates.push({
      row: row.row,
      studentId: row.studentId,
      name: row.name,
      existingName: existing.name,
      existingEmail: existing.email,
      alreadyMember: Boolean(member),
    });
  }
  return duplicates;
}

/**
 * Creates (or reuses) student accounts for each CSV row and enrolls them in the classroom.
 * New accounts use their student ID as the login identifier and DEFAULT_STUDENT_PASSWORD,
 * with mustChangePassword enabled so they pick a new password on first sign-in.
 * If rows match existing student IDs and no duplicateAction is provided, returns
 * requiresConfirmation with the duplicate list; otherwise overwrites or rejects those rows.
 */
export async function importStudentsFromCsv(
  classroomId: string,
  csvText: string,
  duplicateAction?: DuplicateAction,
): Promise<StudentImportResult> {
  const { rows, errors } = parseStudentCsv(csvText);
  const result: StudentImportResult = {
    total: rows.length + errors.length,
    created: 0,
    linked: 0,
    overwritten: 0,
    rejected: 0,
    alreadyMember: 0,
    failed: errors.length,
    temporaryPassword: DEFAULT_STUDENT_PASSWORD,
    errors,
  };

  if (rows.length === 0) {
    result.total = errors.length;
    return result;
  }

  if (!duplicateAction) {
    const duplicates = await findCsvImportDuplicates(classroomId, csvText);
    if (duplicates.length > 0) {
      return {
        ...result,
        requiresConfirmation: true,
        duplicates,
      };
    }
  }

  const defaultPasswordHash = await bcrypt.hash(DEFAULT_STUDENT_PASSWORD, 12);
  const trialEndsAt = await newLearnerTrialEndsAt("STUDENT");
  const now = new Date();

  for (const row of rows) {
    try {
      const existingUser = await findExistingStudent(row.studentId);
      const placeholderEmail = studentPlaceholderEmail(row.studentId);

      if (existingUser) {
        if (existingUser.role !== "STUDENT") {
          result.failed++;
          result.errors.push({ row: row.row, studentId: row.studentId, message: "This student ID belongs to a non-student account." });
          continue;
        }

        if (duplicateAction === "reject") {
          result.rejected++;
          result.failed++;
          result.errors.push({ row: row.row, studentId: row.studentId, message: "Student ID already exists; entry rejected." });
          continue;
        }

        const existingMember = await prisma.classroomMember.findUnique({
          where: { userId_classroomId: { userId: existingUser.id, classroomId } },
          select: { id: true },
        });
        const nextEmail = existingUser.email.endsWith("@student.local") ? placeholderEmail : existingUser.email;
        if (nextEmail !== existingUser.email) {
          const conflictingEmail = await prisma.user.findUnique({ where: { email: nextEmail }, select: { id: true } });
          if (conflictingEmail && conflictingEmail.id !== existingUser.id) {
            result.failed++;
            result.errors.push({ row: row.row, studentId: row.studentId, message: "The generated email for this student ID is already in use." });
            continue;
          }
        }
        await prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: existingUser.id },
            data: {
              name: row.name,
              studentId: existingUser.studentId || row.studentId,
              email: nextEmail,
              password: defaultPasswordHash,
              mustChangePassword: true,
            },
          });
          if (!existingMember) {
            await tx.classroomMember.create({
              data: { userId: existingUser.id, classroomId, role: "STUDENT", status: "ACTIVE" },
            });
          }
        });
        result.overwritten++;
        continue;
      }

      const conflictingEmail = await prisma.user.findUnique({ where: { email: placeholderEmail }, select: { id: true } });
      if (conflictingEmail) {
        result.failed++;
        result.errors.push({ row: row.row, studentId: row.studentId, message: "A placeholder account email for this student ID is already in use." });
        continue;
      }

      await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: row.name,
            studentId: row.studentId,
            email: placeholderEmail,
            password: defaultPasswordHash,
            role: "STUDENT",
            mustChangePassword: true,
            trialEndsAt,
            termsAcceptedAt: now,
            privacyAcceptedAt: now,
          },
          select: { id: true },
        });
        await tx.classroomMember.create({
          data: { userId: user.id, classroomId, role: "STUDENT", status: "ACTIVE" },
        });
      });
      result.created++;
    } catch (error) {
      console.error("CSV student import row error:", error);
      result.failed++;
      result.errors.push({ row: row.row, studentId: row.studentId, message: "Could not create this student account." });
    }
  }

  result.total = rows.length + result.errors.length;
  return result;
}

export { CsvImportError };
