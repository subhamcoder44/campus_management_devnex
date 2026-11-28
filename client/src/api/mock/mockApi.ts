import { todayStr } from '@/lib/dates';
import { calcAttendancePercentage, calculateGrade } from '@/lib/utils';
import type { ApiClient } from '@/api/types';
import { getDb, saveDb } from './db';
import type { MockDatabase } from './seedData';
import type {
  AdminStats,
  AtRiskStudentItem,
  AttendanceEntryInput,
  AttendanceRecord,
  AuthSession,
  Course,
  CourseAttendanceHistoryItem,
  CourseAttendanceSummary,
  CourseMarksSummary,
  CourseStudentOverview,
  CreateCourseInput,
  CreateFacultyInput,
  CreateNoticeInput,
  CreateStudentInput,
  Department,
  ExamType,
  FacultyCourseStat,
  FacultyDashboardData,
  FacultyProfile,
  MarkEntryInput,
  MarkRecord,
  MarksDistributionBucket,
  Notice,
  NoticeAudience,
  PendingMarksItem,
  SaveMetadata,
  StudentDashboardData,
  StudentProfile,
  UpdateCourseInput,
  UpdateFacultyInput,
  UpdateNoticeInput,
  UpdateStudentInput,
} from '@/types';

/**
 * Simulates realistic network latency (300 to 700 ms).
 */
function delay(): Promise<void> {
  const ms = 300 + Math.floor(Math.random() * 401);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function nextId(items: Array<{ id: number }>): number {
  return items.length === 0 ? 1 : Math.max(...items.map((item) => item.id)) + 1;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function computeAttendancePercentage(records: AttendanceRecord[]): number {
  const present = records.filter((r) => r.status === 'PRESENT').length;
  const late = records.filter((r) => r.status === 'LATE').length;
  return calcAttendancePercentage(present, late, records.length);
}

function getCurrentSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('sms_session');
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

function assertFacultyCourseOwnership(db: MockDatabase, courseId: number): Course {
  const course = db.courses.find((c) => c.id === courseId);
  if (!course) {
    throw new Error('Course not found');
  }

  const session = getCurrentSession();
  if (session?.user.role === 'FACULTY' && course.facultyId !== session.profileId) {
    throw new Error('Forbidden: this course is not assigned to you');
  }
  if (session?.user.role === 'STUDENT') {
    throw new Error('Forbidden: faculty access required');
  }

  return course;
}

export const mockApi: ApiClient = {
  // ==========================================================================
  // AUTH
  // ==========================================================================
  async login(email: string, password: string): Promise<AuthSession> {
    await delay();
    const db = getDb();
    const normalizedEmail = email.trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

    if (!user || db.passwords[user.id] !== password) {
      throw new Error('Invalid email or password');
    }

    if (!user.isActive) {
      throw new Error('Account disabled');
    }

    let profileId = user.id;
    if (user.role === 'STUDENT') {
      const profile = db.students.find((s) => s.userId === user.id);
      if (!profile) throw new Error('Student profile not found');
      profileId = profile.id;
    } else if (user.role === 'FACULTY') {
      const profile = db.faculty.find((f) => f.userId === user.id);
      if (!profile) throw new Error('Faculty profile not found');
      profileId = profile.id;
    }

    return {
      user,
      token: `mock-jwt-${user.role.toLowerCase()}-${user.id}`,
      profileId,
    };
  },

  async logout(): Promise<void> {
    await delay();
  },

  // ==========================================================================
  // STUDENT
  // ==========================================================================
  async getStudentDashboard(studentId: number): Promise<StudentDashboardData> {
    await delay();
    const db = getDb();
    const student = db.students.find((s) => s.id === studentId);
    if (!student) {
      throw new Error('Student not found');
    }

    const studentEnrollments = db.enrollments.filter((e) => e.studentId === studentId);
    const enrolledCourses = studentEnrollments
      .map((e) => db.courses.find((c) => c.id === e.courseId))
      .filter((c): c is Course => Boolean(c));

    const allAttendance = db.attendance.filter((a) => a.studentId === studentId);
    const allMarks = db.marks.filter((m) => m.studentId === studentId);

    const courseAttendance: CourseAttendanceSummary[] = enrolledCourses.map((course) => {
      const records = allAttendance.filter((a) => a.courseId === course.id);
      const present = records.filter((r) => r.status === 'PRESENT').length;
      const absent = records.filter((r) => r.status === 'ABSENT').length;
      const late = records.filter((r) => r.status === 'LATE').length;
      return {
        course,
        total: records.length,
        present,
        absent,
        late,
        percentage: computeAttendancePercentage(records),
      };
    });

    const overallAttendance = computeAttendancePercentage(allAttendance);

    const marksSummary: CourseMarksSummary[] = enrolledCourses.map((course) => {
      const courseMarks = allMarks.filter((m) => m.courseId === course.id);
      const totalObtained = courseMarks.reduce((sum, m) => sum + m.marksObtained, 0);
      const totalMax = courseMarks.reduce((sum, m) => sum + m.maxMarks, 0);
      const percentage = totalMax > 0 ? roundOneDecimal((totalObtained / totalMax) * 100) : 0;
      return {
        course,
        marks: courseMarks,
        totalObtained,
        totalMax,
        percentage,
      };
    });

    const weighted = marksSummary.reduce(
      (acc, item) => {
        if (item.totalMax === 0) return acc;
        const { gradePoint } = calculateGrade(item.percentage);
        return {
          points: acc.points + gradePoint * item.course.credits,
          credits: acc.credits + item.course.credits,
        };
      },
      { points: 0, credits: 0 }
    );

    const cgpaEstimate =
      weighted.credits > 0 ? Math.round((weighted.points / weighted.credits) * 100) / 100 : 0;

    const recentNotices = db.notices
      .filter((n) => n.audience === 'ALL' || n.audience === 'STUDENTS')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5);

    return {
      student,
      overallAttendance,
      courseAttendance,
      marksSummary,
      recentNotices,
      cgpaEstimate,
    };
  },

  async getStudentAttendance(studentId: number): Promise<AttendanceRecord[]> {
    await delay();
    const db = getDb();
    return db.attendance
      .filter((a) => a.studentId === studentId)
      .sort((a, b) => b.date.localeCompare(a.date));
  },

  async getStudentMarks(studentId: number): Promise<MarkRecord[]> {
    await delay();
    const db = getDb();
    return db.marks.filter((m) => m.studentId === studentId);
  },

  async getNotices(audience?: NoticeAudience): Promise<Notice[]> {
    await delay();
    const db = getDb();
    const filtered = audience
      ? db.notices.filter((n) => n.audience === 'ALL' || n.audience === audience)
      : db.notices;
    return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  // ==========================================================================
  // FACULTY
  // ==========================================================================
  async getFacultyDashboard(facultyId: number): Promise<FacultyDashboardData> {
    await delay();
    const db = getDb();
    const session = getCurrentSession();
    if (session?.user.role === 'FACULTY' && session.profileId !== facultyId) {
      throw new Error('Forbidden: cannot access another faculty dashboard');
    }

    const faculty = db.faculty.find((f) => f.id === facultyId);
    if (!faculty) {
      throw new Error('Faculty profile not found');
    }

    const assignedCourses = db.courses.filter((c) => c.facultyId === facultyId);
    const assignedCourseIds = new Set(assignedCourses.map((c) => c.id));
    const uniqueStudentIds = new Set<number>();

    const courseStats: FacultyCourseStat[] = [];
    const pendingAttendanceToday: Array<{ course: Course }> = [];
    const pendingMarks: PendingMarksItem[] = [];
    const atRiskStudents: AtRiskStudentItem[] = [];
    const distributionBuckets = [
      { range: '0-39', min: 0, max: 39.999, count: 0 },
      { range: '40-59', min: 40, max: 59.999, count: 0 },
      { range: '60-79', min: 60, max: 79.999, count: 0 },
      { range: '80-100', min: 80, max: 100.001, count: 0 },
    ];

    const today = todayStr();
    const examTypes: ExamType[] = ['ASSIGNMENT', 'INTERNAL', 'MIDTERM', 'FINAL'];

    for (const course of assignedCourses) {
      const enrolledIds = db.enrollments
        .filter((e) => e.courseId === course.id)
        .map((e) => e.studentId);
      const enrolledStudents = db.students.filter((s) => enrolledIds.includes(s.id));
      for (const s of enrolledStudents) uniqueStudentIds.add(s.id);

      const courseAttendance = db.attendance.filter((a) => a.courseId === course.id);
      const courseMarks = db.marks.filter((m) => m.courseId === course.id);

      const hasToday = courseAttendance.some((a) => a.date === today);
      if (!hasToday && enrolledStudents.length > 0) {
        pendingAttendanceToday.push({ course });
      }

      // Per-exam missing marks check
      for (const examType of examTypes) {
        const enteredStudentIds = new Set(
          courseMarks.filter((m) => m.examType === examType).map((m) => m.studentId)
        );
        const missingCount = enrolledStudents.filter(
          (s) => !enteredStudentIds.has(s.id)
        ).length;
        if (missingCount > 0) {
          pendingMarks.push({ course, examType, missingCount });
        }
      }

      let marksPctSum = 0;
      let marksStudentCount = 0;

      for (const student of enrolledStudents) {
        const studentAtt = courseAttendance.filter((a) => a.studentId === student.id);
        const attPct = computeAttendancePercentage(studentAtt);
        if (studentAtt.length > 0 && attPct < 75) {
          atRiskStudents.push({ student, course, attendancePercentage: attPct });
        }

        const studentMarks = courseMarks.filter((m) => m.studentId === student.id);
        const totalObt = studentMarks.reduce((sum, m) => sum + m.marksObtained, 0);
        const totalMax = studentMarks.reduce((sum, m) => sum + m.maxMarks, 0);
        if (totalMax > 0) {
          const pct = roundOneDecimal((totalObt / totalMax) * 100);
          marksPctSum += pct;
          marksStudentCount += 1;

          const bucket = distributionBuckets.find((b) => pct >= b.min && pct <= b.max);
          if (bucket) bucket.count += 1;
        }
      }

      courseStats.push({
        course,
        studentCount: enrolledStudents.length,
        avgAttendance: computeAttendancePercentage(courseAttendance),
        avgMarksPercentage:
          marksStudentCount > 0 ? roundOneDecimal(marksPctSum / marksStudentCount) : 0,
      });
    }

    const allAssignedAttendance = db.attendance.filter((a) =>
      assignedCourseIds.has(a.courseId)
    );
    const avgAttendance = computeAttendancePercentage(allAssignedAttendance);

    atRiskStudents.sort((a, b) => a.attendancePercentage - b.attendancePercentage);
    const marksDistribution: MarksDistributionBucket[] = distributionBuckets.map((b) => ({
      range: b.range,
      count: b.count,
    }));

    return {
      faculty,
      totalCourses: assignedCourses.length,
      totalStudents: uniqueStudentIds.size,
      avgAttendance,
      pendingAttendanceToday,
      pendingMarks,
      courseStats,
      atRiskStudents: atRiskStudents.slice(0, 10),
      marksDistribution,
    };
  },

  async getFacultyCourses(facultyId: number): Promise<Course[]> {
    await delay();
    const db = getDb();
    const session = getCurrentSession();
    if (session?.user.role === 'FACULTY' && session.profileId !== facultyId) {
      throw new Error('Forbidden: cannot view courses of another faculty member');
    }
    return db.courses.filter((c) => c.facultyId === facultyId);
  },

  async getCourseStudents(courseId: number): Promise<StudentProfile[]> {
    await delay();
    const db = getDb();
    assertFacultyCourseOwnership(db, courseId);
    const enrolledIds = new Set(
      db.enrollments.filter((e) => e.courseId === courseId).map((e) => e.studentId)
    );
    return db.students.filter((s) => enrolledIds.has(s.id));
  },

  async getCourseOverview(courseId: number): Promise<CourseStudentOverview[]> {
    await delay();
    const db = getDb();
    assertFacultyCourseOwnership(db, courseId);

    const enrolledIds = new Set(
      db.enrollments.filter((e) => e.courseId === courseId).map((e) => e.studentId)
    );
    const enrolledStudents = db.students.filter((s) => enrolledIds.has(s.id));

    return enrolledStudents.map((student) => {
      const attRecords = db.attendance.filter(
        (a) => a.courseId === courseId && a.studentId === student.id
      );
      const markRecords = db.marks.filter(
        (m) => m.courseId === courseId && m.studentId === student.id
      );
      const totalObtained = markRecords.reduce((sum, m) => sum + m.marksObtained, 0);
      const totalMax = markRecords.reduce((sum, m) => sum + m.maxMarks, 0);

      return {
        student,
        attendancePercentage: computeAttendancePercentage(attRecords),
        avgMarksPercentage:
          totalMax > 0 ? roundOneDecimal((totalObtained / totalMax) * 100) : 0,
      };
    });
  },

  async getCourseAttendance(courseId: number, date: string): Promise<AttendanceRecord[]> {
    await delay();
    const db = getDb();
    assertFacultyCourseOwnership(db, courseId);
    return db.attendance.filter((a) => a.courseId === courseId && a.date === date);
  },

  async getCourseAttendanceHistory(
    courseId: number
  ): Promise<CourseAttendanceHistoryItem[]> {
    await delay();
    const db = getDb();
    assertFacultyCourseOwnership(db, courseId);

    const byDate = new Map<string, AttendanceRecord[]>();
    for (const rec of db.attendance) {
      if (rec.courseId !== courseId) continue;
      const list = byDate.get(rec.date) ?? [];
      list.push(rec);
      byDate.set(rec.date, list);
    }

    return Array.from(byDate.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, 30)
      .map(([date, list]) => ({
        date,
        present: list.filter((r) => r.status === 'PRESENT').length,
        absent: list.filter((r) => r.status === 'ABSENT').length,
        late: list.filter((r) => r.status === 'LATE').length,
        total: list.length,
      }));
  },

  async getCourseAttendanceMeta(
    courseId: number,
    date: string
  ): Promise<SaveMetadata | null> {
    await delay();
    const db = getDb();
    assertFacultyCourseOwnership(db, courseId);
    return db.attendanceMeta[`${courseId}:${date}`] ?? null;
  },

  async saveCourseAttendance(
    courseId: number,
    date: string,
    records: AttendanceEntryInput[]
  ): Promise<void> {
    await delay();
    if (!date.trim()) {
      throw new Error('Attendance date is required');
    }

    const db = getDb();
    const course = assertFacultyCourseOwnership(db, courseId);

    for (const entry of records) {
      const existing = db.attendance.find(
        (a) => a.courseId === courseId && a.studentId === entry.studentId && a.date === date
      );
      if (existing) {
        existing.status = entry.status;
      } else {
        db.attendance.push({
          id: nextId(db.attendance),
          studentId: entry.studentId,
          courseId,
          date,
          status: entry.status,
        });
      }
    }

    const session = getCurrentSession();
    const nowIso = new Date().toISOString();
    const actorName = session?.user.name ?? 'Faculty Member';

    db.attendanceMeta[`${courseId}:${date}`] = {
      lastUpdatedAt: nowIso,
      lastUpdatedBy: actorName,
    };

    db.auditLogs.push({
      id: nextId(db.auditLogs),
      userId: session?.user.id ?? 0,
      action: 'UPDATE',
      entity: 'Attendance',
      details: `Saved attendance for ${course.code} on ${date} (${records.length} students)`,
      createdAt: nowIso,
    });

    saveDb(db);
  },

  async getCourseMarks(courseId: number, examType: ExamType): Promise<MarkRecord[]> {
    await delay();
    const db = getDb();
    assertFacultyCourseOwnership(db, courseId);
    return db.marks.filter((m) => m.courseId === courseId && m.examType === examType);
  },

  async getCourseMarksMeta(
    courseId: number,
    examType: ExamType
  ): Promise<SaveMetadata | null> {
    await delay();
    const db = getDb();
    assertFacultyCourseOwnership(db, courseId);
    return db.marksMeta[`${courseId}:${examType}`] ?? null;
  },

  async saveCourseMarks(
    courseId: number,
    examType: ExamType,
    maxMarks: number,
    entries: MarkEntryInput[]
  ): Promise<void> {
    await delay();
    if (maxMarks <= 0) {
      throw new Error('maxMarks must be greater than 0');
    }

    for (const entry of entries) {
      if (entry.marksObtained < 0 || entry.marksObtained > maxMarks) {
        throw new Error(`Marks must be between 0 and ${maxMarks}`);
      }
    }

    const db = getDb();
    const course = assertFacultyCourseOwnership(db, courseId);

    for (const entry of entries) {
      const existing = db.marks.find(
        (m) =>
          m.courseId === courseId &&
          m.studentId === entry.studentId &&
          m.examType === examType
      );
      if (existing) {
        existing.maxMarks = maxMarks;
        existing.marksObtained = entry.marksObtained;
        existing.remarks = entry.remarks;
      } else {
        db.marks.push({
          id: nextId(db.marks),
          studentId: entry.studentId,
          courseId,
          examType,
          maxMarks,
          marksObtained: entry.marksObtained,
          remarks: entry.remarks,
        });
      }
    }

    const session = getCurrentSession();
    const nowIso = new Date().toISOString();
    const actorName = session?.user.name ?? 'Faculty Member';

    db.marksMeta[`${courseId}:${examType}`] = {
      lastUpdatedAt: nowIso,
      lastUpdatedBy: actorName,
    };

    db.auditLogs.push({
      id: nextId(db.auditLogs),
      userId: session?.user.id ?? 0,
      action: 'UPDATE',
      entity: 'Mark',
      details: `Saved ${examType} marks (/${maxMarks}) for ${course.code} (${entries.length} entries)`,
      createdAt: nowIso,
    });

    saveDb(db);
  },

  // ==========================================================================
  // ADMIN
  // ==========================================================================
  async getAdminStats(): Promise<AdminStats> {
    await delay();
    const db = getDb();

    const avgAttendance = computeAttendancePercentage(db.attendance);

    const attendanceByDepartment = db.departments.map((dept) => {
      const deptStudentIds = new Set(
        db.students.filter((s) => s.departmentId === dept.id).map((s) => s.id)
      );
      const deptRecords = db.attendance.filter((a) => deptStudentIds.has(a.studentId));
      return {
        department: dept.code,
        percentage: computeAttendancePercentage(deptRecords),
      };
    });

    const semesterCounts = new Map<number, number>();
    for (const student of db.students) {
      semesterCounts.set(student.semester, (semesterCounts.get(student.semester) ?? 0) + 1);
    }

    const studentsBySemester = Array.from(semesterCounts.entries())
      .sort(([a], [b]) => a - b)
      .map(([semester, count]) => ({ semester, count }));

    return {
      totalStudents: db.students.length,
      totalFaculty: db.faculty.length,
      totalCourses: db.courses.length,
      totalDepartments: db.departments.length,
      avgAttendance,
      noticesCount: db.notices.length,
      attendanceByDepartment,
      studentsBySemester,
    };
  },

  async listStudents(): Promise<StudentProfile[]> {
    await delay();
    return [...getDb().students];
  },

  async createStudent(input: CreateStudentInput): Promise<StudentProfile> {
    await delay();
    const db = getDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedRoll = input.rollNo.trim().toUpperCase();

    if (!input.name.trim() || !normalizedEmail || !normalizedRoll) {
      throw new Error('Name, email, and roll number are required');
    }

    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('A user with this email already exists');
    }

    if (db.students.some((s) => s.rollNo.toUpperCase() === normalizedRoll)) {
      throw new Error('A student with this roll number already exists');
    }

    const userId = nextId(db.users);
    db.users.push({
      id: userId,
      name: input.name.trim(),
      email: normalizedEmail,
      role: 'STUDENT',
      isActive: true,
    });
    db.passwords[userId] = 'Student@123';

    const student: StudentProfile = {
      id: nextId(db.students),
      userId,
      name: input.name.trim(),
      email: normalizedEmail,
      rollNo: normalizedRoll,
      departmentId: input.departmentId,
      semester: input.semester,
      batchYear: input.batchYear,
      phone: input.phone,
      guardianName: input.guardianName,
      address: input.address,
      dateOfBirth: input.dateOfBirth,
    };
    db.students.push(student);

    // Auto-enroll in courses matching department + semester
    const matchingCourses = db.courses.filter(
      (c) => c.departmentId === student.departmentId && c.semester === student.semester
    );
    for (const course of matchingCourses) {
      db.enrollments.push({
        id: nextId(db.enrollments),
        studentId: student.id,
        courseId: course.id,
      });
    }

    saveDb(db);
    return student;
  },

  async updateStudent(id: number, input: UpdateStudentInput): Promise<StudentProfile> {
    await delay();
    const db = getDb();
    const student = db.students.find((s) => s.id === id);
    if (!student) {
      throw new Error('Student not found');
    }

    const user = db.users.find((u) => u.id === student.userId);

    if (input.email) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const duplicate = db.users.some(
        (u) => u.id !== student.userId && u.email.toLowerCase() === normalizedEmail
      );
      if (duplicate) throw new Error('Email is already in use');
      student.email = normalizedEmail;
      if (user) user.email = normalizedEmail;
    }

    if (input.rollNo) {
      const normalizedRoll = input.rollNo.trim().toUpperCase();
      const duplicate = db.students.some(
        (s) => s.id !== id && s.rollNo.toUpperCase() === normalizedRoll
      );
      if (duplicate) throw new Error('Roll number is already in use');
      student.rollNo = normalizedRoll;
    }

    if (input.name !== undefined) {
      student.name = input.name.trim();
      if (user) user.name = student.name;
    }
    if (input.departmentId !== undefined) student.departmentId = input.departmentId;
    if (input.semester !== undefined) student.semester = input.semester;
    if (input.batchYear !== undefined) student.batchYear = input.batchYear;
    if (input.phone !== undefined) student.phone = input.phone;
    if (input.guardianName !== undefined) student.guardianName = input.guardianName;
    if (input.address !== undefined) student.address = input.address;
    if (input.dateOfBirth !== undefined) student.dateOfBirth = input.dateOfBirth;
    if (input.isActive !== undefined && user) user.isActive = input.isActive;

    saveDb(db);
    return student;
  },

  async deleteStudent(id: number): Promise<void> {
    await delay();
    const db = getDb();
    const student = db.students.find((s) => s.id === id);
    if (!student) {
      throw new Error('Student not found');
    }

    db.students = db.students.filter((s) => s.id !== id);
    db.users = db.users.filter((u) => u.id !== student.userId);
    delete db.passwords[student.userId];
    db.enrollments = db.enrollments.filter((e) => e.studentId !== id);
    db.attendance = db.attendance.filter((a) => a.studentId !== id);
    db.marks = db.marks.filter((m) => m.studentId !== id);

    saveDb(db);
  },

  async listFaculty(): Promise<FacultyProfile[]> {
    await delay();
    return [...getDb().faculty];
  },

  async createFaculty(input: CreateFacultyInput): Promise<FacultyProfile> {
    await delay();
    const db = getDb();
    const normalizedEmail = input.email.trim().toLowerCase();
    const normalizedEmpId = input.employeeId.trim().toUpperCase();

    if (!input.name.trim() || !normalizedEmail || !normalizedEmpId) {
      throw new Error('Name, email, and employee ID are required');
    }

    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw new Error('A user with this email already exists');
    }

    if (db.faculty.some((f) => f.employeeId.toUpperCase() === normalizedEmpId)) {
      throw new Error('A faculty member with this employee ID already exists');
    }

    const userId = nextId(db.users);
    db.users.push({
      id: userId,
      name: input.name.trim(),
      email: normalizedEmail,
      role: 'FACULTY',
      isActive: true,
    });
    db.passwords[userId] = 'Faculty@123';

    const facultyProfile: FacultyProfile = {
      id: nextId(db.faculty),
      userId,
      name: input.name.trim(),
      email: normalizedEmail,
      employeeId: normalizedEmpId,
      departmentId: input.departmentId,
      designation: input.designation.trim(),
      phone: input.phone,
    };
    db.faculty.push(facultyProfile);

    saveDb(db);
    return facultyProfile;
  },

  async updateFaculty(id: number, input: UpdateFacultyInput): Promise<FacultyProfile> {
    await delay();
    const db = getDb();
    const member = db.faculty.find((f) => f.id === id);
    if (!member) {
      throw new Error('Faculty member not found');
    }

    const user = db.users.find((u) => u.id === member.userId);

    if (input.email) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const duplicate = db.users.some(
        (u) => u.id !== member.userId && u.email.toLowerCase() === normalizedEmail
      );
      if (duplicate) throw new Error('Email is already in use');
      member.email = normalizedEmail;
      if (user) user.email = normalizedEmail;
    }

    if (input.employeeId) {
      const normalizedEmpId = input.employeeId.trim().toUpperCase();
      const duplicate = db.faculty.some(
        (f) => f.id !== id && f.employeeId.toUpperCase() === normalizedEmpId
      );
      if (duplicate) throw new Error('Employee ID is already in use');
      member.employeeId = normalizedEmpId;
    }

    if (input.name !== undefined) {
      member.name = input.name.trim();
      if (user) user.name = member.name;
    }
    if (input.departmentId !== undefined) member.departmentId = input.departmentId;
    if (input.designation !== undefined) member.designation = input.designation.trim();
    if (input.phone !== undefined) member.phone = input.phone;
    if (input.isActive !== undefined && user) user.isActive = input.isActive;

    saveDb(db);
    return member;
  },

  async deleteFaculty(id: number): Promise<void> {
    await delay();
    const db = getDb();
    const member = db.faculty.find((f) => f.id === id);
    if (!member) {
      throw new Error('Faculty member not found');
    }

    db.faculty = db.faculty.filter((f) => f.id !== id);
    db.users = db.users.filter((u) => u.id !== member.userId);
    delete db.passwords[member.userId];
    db.courses = db.courses.map((c) =>
      c.facultyId === id ? { ...c, facultyId: undefined } : c
    );

    saveDb(db);
  },

  async listCourses(): Promise<Course[]> {
    await delay();
    return [...getDb().courses];
  },

  async createCourse(input: CreateCourseInput): Promise<Course> {
    await delay();
    const db = getDb();
    const normalizedCode = input.code.trim().toUpperCase();

    if (!normalizedCode || !input.name.trim()) {
      throw new Error('Course code and name are required');
    }
    if (input.credits <= 0) {
      throw new Error('Course credits must be greater than 0');
    }
    if (db.courses.some((c) => c.code.toUpperCase() === normalizedCode)) {
      throw new Error('A course with this code already exists');
    }

    const course: Course = {
      id: nextId(db.courses),
      code: normalizedCode,
      name: input.name.trim(),
      credits: input.credits,
      semester: input.semester,
      departmentId: input.departmentId,
      facultyId: input.facultyId,
    };
    db.courses.push(course);

    // Auto-enroll matching students
    const matchingStudents = db.students.filter(
      (s) => s.departmentId === course.departmentId && s.semester === course.semester
    );
    for (const student of matchingStudents) {
      db.enrollments.push({
        id: nextId(db.enrollments),
        studentId: student.id,
        courseId: course.id,
      });
    }

    saveDb(db);
    return course;
  },

  async updateCourse(id: number, input: UpdateCourseInput): Promise<Course> {
    await delay();
    const db = getDb();
    const course = db.courses.find((c) => c.id === id);
    if (!course) {
      throw new Error('Course not found');
    }

    if (input.code) {
      const normalizedCode = input.code.trim().toUpperCase();
      const duplicate = db.courses.some(
        (c) => c.id !== id && c.code.toUpperCase() === normalizedCode
      );
      if (duplicate) throw new Error('Course code is already in use');
      course.code = normalizedCode;
    }

    if (input.credits !== undefined && input.credits <= 0) {
      throw new Error('Course credits must be greater than 0');
    }

    if (input.name !== undefined) course.name = input.name.trim();
    if (input.credits !== undefined) course.credits = input.credits;
    if (input.semester !== undefined) course.semester = input.semester;
    if (input.departmentId !== undefined) course.departmentId = input.departmentId;
    if ('facultyId' in input) course.facultyId = input.facultyId;

    saveDb(db);
    return course;
  },

  async deleteCourse(id: number): Promise<void> {
    await delay();
    const db = getDb();
    const exists = db.courses.some((c) => c.id === id);
    if (!exists) {
      throw new Error('Course not found');
    }

    db.courses = db.courses.filter((c) => c.id !== id);
    db.enrollments = db.enrollments.filter((e) => e.courseId !== id);
    db.attendance = db.attendance.filter((a) => a.courseId !== id);
    db.marks = db.marks.filter((m) => m.courseId !== id);

    saveDb(db);
  },

  async listNotices(): Promise<Notice[]> {
    await delay();
    return [...getDb().notices].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async createNotice(input: CreateNoticeInput): Promise<Notice> {
    await delay();
    if (!input.title.trim() || !input.body.trim()) {
      throw new Error('Notice title and body are required');
    }

    const db = getDb();
    const notice: Notice = {
      id: nextId(db.notices),
      title: input.title.trim(),
      body: input.body.trim(),
      audience: input.audience,
      priority: input.priority,
      postedByName: input.postedByName?.trim() || 'Dr. Subhajit Chatterjee',
      createdAt: new Date().toISOString(),
      expiresAt: input.expiresAt,
    };
    db.notices.unshift(notice);
    saveDb(db);
    return notice;
  },

  async updateNotice(id: number, input: UpdateNoticeInput): Promise<Notice> {
    await delay();
    const db = getDb();
    const notice = db.notices.find((n) => n.id === id);
    if (!notice) {
      throw new Error('Notice not found');
    }

    if (input.title !== undefined) notice.title = input.title.trim();
    if (input.body !== undefined) notice.body = input.body.trim();
    if (input.audience !== undefined) notice.audience = input.audience;
    if (input.priority !== undefined) notice.priority = input.priority;
    if (input.expiresAt !== undefined) notice.expiresAt = input.expiresAt;

    saveDb(db);
    return notice;
  },

  async deleteNotice(id: number): Promise<void> {
    await delay();
    const db = getDb();
    const exists = db.notices.some((n) => n.id === id);
    if (!exists) {
      throw new Error('Notice not found');
    }
    db.notices = db.notices.filter((n) => n.id !== id);
    saveDb(db);
  },

  async listDepartments(): Promise<Department[]> {
    await delay();
    return [...getDb().departments];
  },
};
