import "dotenv/config";
import express from "express";
import cors from "cors";
import db from "./db.js";
import crypto from "crypto";
import path from 'path';
import { fileURLToPath } from 'url';



const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
const PORT = 5000;

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
});

function hashPasswordNative(plainText) {
  return crypto.createHash("sha256").update(String(plainText)).digest("hex");
}

function formatDbTimeTo12Hour(dbTimeStr) {
  const clean = String(dbTimeStr || "").trim();
  if (clean.includes("AM") || clean.includes("PM") || clean.includes("Walk-in")) return clean;

  const parts = clean.split(":");
  if (parts.length < 2) return clean;

  let h = parseInt(parts[0]);
  const m = parts[1];

  if (h === 4 || h === 16) return "04:" + m + " PM";
  if (h === 8) return "08:" + m + " AM";
  if (h === 9) return "09:" + m + " AM";
  if (h === 10) return "10:" + m + " AM";
  if (h === 11) return "11:" + m + " AM";

  const ampm = h >= 12 ? "PM" : "AM";
  const displayHours = h % 12 === 0 ? 12 : h % 12;
  return `${String(displayHours).padStart(2, "0")}:${m} ${ampm}`;
}

function to24Hour(t) {
  const s = String(t || "").trim().toUpperCase();
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  if (m[3] === "PM" && h < 12) h += 12;
  if (m[3] === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}:00`;
}

function parseAppointmentDetails(serviceId, serviceText, feeAmount, trueItemCode) {
  const sId = parseInt(serviceId);
  const baseFee = parseFloat(feeAmount || 0);
  const rawText = String(serviceText || "").trim();

  const isUniformSelection = /(Polo|Blouse|Skirt|Pants|T-Shirt|NSTP):/.test(rawText);

  if (sId === 11 || isUniformSelection) {
    // Each group is recognised by its items, so any subset of uniform items can be ordered
    let schoolPart = "";
    let pePart = "";
    let nstpPart = "";
    rawText.split("|").map((s) => s.trim()).filter(Boolean).forEach((segment) => {
      const lower = segment.toLowerCase();
      if (lower.startsWith("nstp:")) nstpPart = segment;
      else if (/(^|,\s*)(pe t-shirt|t-shirt|pe pants):/.test(lower)) pePart = segment;
      else schoolPart = segment;
    });

    const combinedSchoolText = [schoolPart, nstpPart].filter(Boolean).join(" · ") || "Standard Uniforms";

    return {
      type: "uniform",
      price: baseFee,
      schoolSelections: { "Items Ordered": combinedSchoolText },
      peSelections: pePart ? { "Items Ordered": pePart } : {}
    };
  }

  if (sId === 10) {
    return {
      type: "book",
      title: rawText,
      code: trueItemCode || "BAU-B",
      price: baseFee
    };
  }

  if (sId === 12) {
    return {
      type: "sablay",
      department: rawText.includes("Sablay - ") ? rawText.split(" - ")[1] || "CCSAS" : "CCSAS",
      size: rawText.includes(" - ") ? rawText.split(" - ")[2] || "Regular" : "Regular"
    };
  }

  return null;
}

// Reads which uniform items were ordered from the saved service text, so any subset of items can be ordered.
function uniformRowsFromText(text) {
  const rows = new Set();
  const segments = String(text || "").split("|").map((s) => s.trim()).filter(Boolean);

  segments.forEach((segment) => {
    const items = segment.split(",").map((part) => {
      const [label, ...rest] = part.split(":");
      return { label: label.trim().toLowerCase(), size: rest.join(":").trim() };
    }).filter((item) => item.size);
    const labels = items.map((item) => item.label);

    items.forEach(({ label }) => {
      if (label === "polo") rows.add("male polo");
      else if (label === "blouse") rows.add("female blouse");
      else if (label === "skirt") rows.add("female skirt");
      else if (label === "male pants") rows.add("male pants");
      else if (label === "female pants") rows.add("female pants");
      else if (label === "pe pants") rows.add("pe pants");
      else if (label === "t-shirt" || label === "pe t-shirt") rows.add("pe t-shirt");
      else if (label === "nstp") rows.add("nstp shirt");
      else if (label === "pants") {
        // Older records only say "Pants": decide from the other items in the same group
        if (labels.includes("polo")) rows.add("male pants");
        else if (labels.includes("blouse") || labels.includes("skirt")) rows.add("female pants");
        else rows.add("pe pants");
      }
    });
  });

  return rows;
}

async function calculateDynamicUniformFee(itemsText) {
  const cleanText = String(itemsText || "").trim();
  let accumulatedTotal = 0.00;

  const matches = [];

  try {
    const [prices] = await db.query("SELECT sub_service_name, fee_amount FROM sub_services WHERE service_id = 11");

    if (Array.isArray(prices)) {
      const lowercaseOrder = cleanText.toLowerCase();

      // 1. FALLBACK PATH: Truncated default values or empty configurations
      if (lowercaseOrder === "uniforms" || cleanText === "") {
        prices.forEach((row) => {
          const rowName = String(row.sub_service_name).toLowerCase().trim();
          const basePrice = parseFloat(row.fee_amount || 0);

          if (["male polo", "male pants", "pe t-shirt", "pe pants", "nstp shirt"].includes(rowName)) {
            accumulatedTotal += basePrice;
            matches.push(`${row.sub_service_name} (Fallback): ₱${basePrice}`);
          }
        });
        console.log(`[Fee Engine Fallback] Matched items:`, matches, `| Total: ₱${accumulatedTotal.toFixed(2)}`);
        return accumulatedTotal;
      }

      // 2. PRIMARY CALCULATION PATH: each ordered item is read from its own label
      const orderedRows = uniformRowsFromText(cleanText);
      prices.forEach((row) => {
        const rowName = String(row.sub_service_name).toLowerCase().trim();
        const basePrice = parseFloat(row.fee_amount || 0);

        if (orderedRows.has(rowName)) {
          accumulatedTotal += basePrice;
          matches.push(`${row.sub_service_name}: ₱${basePrice}`);
        }
      });

      console.log(`[Fee Engine Debug] Input: "${cleanText}" | Matched rows:`, matches, `| Calculated Total: ₱${accumulatedTotal.toFixed(2)}`);
    }
  } catch (err) {
    console.error("Dynamic Uniform Price Isolation Failure:", err.message);
  }

  return accumulatedTotal;
}




function resolveFrontendStatus(dbStatus, timeSlot, receiverName) {
  const current = String(dbStatus || "pending").toLowerCase().trim();
  if (current === "cancelled") {
    if (String(receiverName).toUpperCase() === "NO_SHOW") return "No-show";
    return "Cancelled";
  }
  if (current === "approved") return "Claimed";
  if (String(timeSlot).toLowerCase().includes("walk-in")) return "Processing";
  return "Submitted";
}

function resolveOfficeByServiceId(serviceId) {
  const id = parseInt(serviceId);
  if ([1, 2, 3, 9].includes(id)) return "MISU";
  if ([4, 5, 6, 15].includes(id)) return "SRAU";
  if ([10, 11, 12, 13, 14].includes(id)) return "BAU";
  return "HSU";
}
// PART 2 OF 10: USER APPOINTMENT FETCHING AND DATA FORMATTING APIS
// PART 2 OF 10: USER APPOINTMENT FETCHING AND DATA FORMATTING APIS
app.get("/api/appointments", async (req, res) => {
  const { studentNumber, userId } = req.query;
  const hasNoStudentNumber = !studentNumber || studentNumber === "undefined" || studentNumber === "null" || !studentNumber.trim();
  const hasNoUserId = !userId || userId === "undefined" || userId === "null";

  if (hasNoStudentNumber && hasNoUserId) {
    return res.json([]);
  }

  let queryClause = "WHERE u.student_id_number = ?";
  let queryParam = String(studentNumber).trim();

  if (hasNoStudentNumber && !hasNoUserId) {
    queryClause = "WHERE a.student_id = ?";
    queryParam = parseInt(userId);
  }

  try {
    const [appointments] = await db.query(`
      SELECT 
        a.id,
        a.controlNumber,
        a.appointment_date,
        a.time_slot,
        a.status AS dbStatus,
        a.queue,
        a.receiverName,
        a.service_id,
        IFNULL(a.sub_service_text, s.service_name) AS service,
        CASE 
          WHEN a.service_id = 4 THEN COALESCE(sub.fee_amount, 0) + COALESCE(CAST(s.fee_text AS DECIMAL(10,2)), 0)
          ELSE COALESCE(sub.fee_amount, s.fee_text, 0)
        END AS feeText,
        IFNULL(TRIM(SUBSTRING_INDEX(sub.sub_service_name, ' ', 1)), 'BAU-BK') AS trueItemCode,
        u.name AS student_name,
        u.student_id_number AS student_program
      FROM appointments a
      LEFT JOIN services s ON a.service_id = s.id
      LEFT JOIN offices o ON s.office_id = o.id
      LEFT JOIN users u ON a.student_id = u.id
      LEFT JOIN sub_services sub ON a.service_id = sub.service_id AND (
        a.sub_service_text LIKE CONCAT('%', TRIM(SUBSTRING_INDEX(sub.sub_service_name, '—', -1)), '%') OR
        TRIM(SUBSTRING_INDEX(sub.sub_service_name, '—', -1)) LIKE CONCAT('%', a.sub_service_text, '%')
      )
      ${queryClause}
      GROUP BY a.id
      ORDER BY a.id DESC
    `, [queryParam]);

    const formatted = await Promise.all(appointments.map(async (r) => {
      const isBook = parseInt(r.service_id) === 10;
      const isUniform = parseInt(r.service_id) === 11 || /(polo|blouse|skirt|pants|t-shirt|nstp):/i.test(String(r.service));
      const passCode = isBook ? r.trueItemCode : null;

      let finalFeeAmount = parseFloat(r.feeText || 0);
      if (isUniform) {
        finalFeeAmount = await calculateDynamicUniformFee(r.service);
      }

      return {
        ...r,
        id: String(r.id),
        dbId: r.id,
        time_slot: formatDbTimeTo12Hour(r.time_slot),
        status: resolveFrontendStatus(r.dbStatus, r.time_slot, r.receiverName),
        officeCode: resolveOfficeByServiceId(r.service_id),
        details: parseAppointmentDetails(r.service_id, r.service, finalFeeAmount, passCode),
        feeText: finalFeeAmount > 0 ? "₱" + finalFeeAmount.toFixed(2) : "No fee"
      };
    }));

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PART 3 OF 10: ADMINISTRATIVE BACKEND DATA VIEW ROUTE FOR OFFICE DISPATCHERS
app.get("/api/admin/appointments/:officeCode", async (req, res) => {
  const { officeCode } = req.params;
  const targetCode = String(officeCode).toUpperCase().trim();

  let relationalRangeClause = "a.department = " + db.escape(targetCode);
  if (targetCode === "MISU") {
    relationalRangeClause = "(a.department = 'MISU' OR a.service_id IN (1, 2, 3, 9))";
  } else if (targetCode === "SRAU") {
    relationalRangeClause = "(a.department = 'SRAU' OR a.service_id IN (4, 5, 6, 15))";
  } else if (targetCode === "HSU") {
    relationalRangeClause = "(a.department = 'HSU' OR (a.service_id IS NULL AND s.office_id = 1))";
  } else if (targetCode === "BAU") {
    relationalRangeClause = "(a.department = 'BAU' OR a.service_id IN (10, 11, 12, 13, 14))";
  }

  try {
    const [appointments] = await db.query(`
      SELECT 
        a.id AS dbId,
        IFNULL(a.controlNumber, CAST(a.id AS CHAR)) AS id,
        DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS date,
        a.time_slot AS time,
        a.status AS dbStatus,
        a.queue,
        a.receiverName,
        a.service_id,
        a.controlNumber,
        IFNULL(a.sub_service_text, s.service_name) AS product,
        IFNULL(a.sub_service_text, s.service_name) AS service,
        COALESCE(sub.fee_amount, s.fee_text) AS fee,
        IFNULL(TRIM(SUBSTRING_INDEX(sub.sub_service_name, ' ', 1)), 'BAU-BK') AS trueItemCode,
        u.name AS student,
        u.student_id_number AS number,
        u.student_id_number AS program
      FROM appointments a
      LEFT JOIN services s ON a.service_id = s.id
      LEFT JOIN users u ON a.student_id = u.id
      LEFT JOIN sub_services sub ON a.service_id = sub.service_id AND (
        a.sub_service_text LIKE CONCAT('%', TRIM(SUBSTRING_INDEX(sub.sub_service_name, '—', -1)), '%') OR 
        TRIM(SUBSTRING_INDEX(sub.sub_service_name, '—', -1)) LIKE CONCAT('%', a.sub_service_text, '%')
      )
      WHERE ${relationalRangeClause}
      GROUP BY a.id
      ORDER BY a.id DESC
    `);

    const formatted = await Promise.all(appointments.map(async (r) => {
      const isBook = parseInt(r.service_id) === 10;
      const isUniform = parseInt(r.service_id) === 11 || /(polo|blouse|skirt|pants|t-shirt|nstp):/i.test(String(r.service));
      const passCode = isBook ? r.trueItemCode : null;
      let finalFeeAmount = parseFloat(r.fee || 0);

      if (isUniform) {
        finalFeeAmount = await calculateDynamicUniformFee(r.service);
      }

      return {
        ...r,
        id: r.controlNumber || String(r.dbId),
        time: formatDbTimeTo12Hour(r.time),
        time_slot: formatDbTimeTo12Hour(r.time),
        status: resolveFrontendStatus(r.dbStatus, r.time_slot || r.time, r.receiverName),
        type: String(r.time).toLowerCase().includes("walk-in") ? "Walk-in" : "Booked",
        officeCode: targetCode,
        details: parseAppointmentDetails(r.service_id, r.service, finalFeeAmount, passCode),
        feeText: finalFeeAmount > 0 ? "₱" + finalFeeAmount.toFixed(2) : "No fee"
      };
    }));

    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// PART 4 OF 10: ADMINISTRATIVE ACTIONS, AUDIT LOGGING, AND DYNAMIC SLOT COUNTER CONTROLLERS
app.put("/api/admin/appointments/:id/status", async (req, res) => {
  const { id } = req.params;
  const checkText = String(req.body?.status || "").toLowerCase().trim();

  // Keep the endpoint compatible with both database IDs and control numbers.
  const allowedStatuses = ["cancelled", "served", "claimed", "ready for pickup", "approved", "no-show"];
  if (!allowedStatuses.includes(checkText)) {
    return res.status(400).json({ success: false, error: "Unsupported appointment status." });
  }

  const dbStatus = ["cancelled", "no-show"].includes(checkText) ? "cancelled" : "approved";
  const isNoShow = checkText === "no-show";
  let connection;
  let transactionStarted = false;

  try {
    // A transaction must use one checked-out connection. Calling pool.query()
    // separately for START TRANSACTION/UPDATE/COMMIT can use different connections.
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    // Resolve the supplied identifier to one actual appointment row.
    const [matches] = await connection.query(
      "SELECT id FROM appointments WHERE id = ? OR controlNumber = ? LIMIT 1 FOR UPDATE",
      [id, id]
    );

    if (!matches.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ success: false, error: "Appointment not found." });
    }

    const databaseId = matches[0].id;
    await connection.query(
      "UPDATE appointments SET status = ?, receiverName = CASE WHEN ? THEN 'NO_SHOW' ELSE receiverName END WHERE id = ?",
      [dbStatus, isNoShow, databaseId]
    );

    await connection.query(
      'INSERT INTO audit_logs (action, details, ip_address) VALUES ("UPDATE_STATUS", ?, ?)',
      [`Updated record #${databaseId} to state: ${dbStatus} (${checkText})`, req.ip]
    );

    await connection.commit();
    transactionStarted = false;
    return res.json({
      success: true,
      id: String(databaseId),
      status: isNoShow ? "No-show" : (checkText === "cancelled" ? "Cancelled" : "Claimed")
    });
  } catch (err) {
    if (connection && transactionStarted) {
      try { await connection.rollback(); } catch (rollbackError) {
        console.error("Appointment status rollback failed:", rollbackError);
      }
    }
    console.error("Appointment status update failed:", err);
    return res.status(500).json({ success: false, error: "The appointment status could not be saved." });
  } finally {
    if (connection) connection.release();
  }
});

app.get("/api/admin/audit-logs", async (req, res) => {
  try {
    const [logs] = await db.query("SELECT * FROM audit_logs ORDER BY log_id DESC LIMIT 100");
    const [users] = await db.query("SELECT * FROM users");
    const formattedLogs = logs.map((log) => {
      const actor = users.find((u) => u.id === log.user_id) || {};
      return {
        id: log.log_id || Math.random(),
        created_at: log.timestamp,
        action: log.action || "SYSTEM_EVENT",
        details: log.details || "Administrative operation logged.",
        user: actor.name || "System / Admin"
      };
    });
    res.json(formattedLogs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/appointments/count", async (req, res) => {
  const { officeCode, date, time } = req.query;
  const targetCode = String(officeCode).toUpperCase().trim();

  let clause = "a.department = " + db.escape(targetCode);
  if (targetCode === "MISU") {
    clause = "(a.department = 'MISU' OR a.service_id IN (1, 2, 3, 9))";
  } else if (targetCode === "SRAU") {
    clause = "(a.department = 'SRAU' OR a.service_id IN (4, 5, 6, 15))";
  } else if (targetCode === "HSU") {
    clause = "(a.department = 'HSU' OR (a.service_id IS NULL AND a.department = 'HSU'))";
  } else if (targetCode === "BAU") {
    clause = "(a.department = 'BAU' OR a.service_id IN (10, 11, 12, 13, 14))";
  }

  try {
    const [rows] = await db.query(
      `SELECT COUNT(*) as count FROM appointments a WHERE ${clause} AND a.appointment_date = ? AND a.time_slot = ? AND a.status != 'cancelled'`,
      [date, to24Hour(time) || time]
    );
    res.json({ count: rows?.[0]?.count || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// PART 5 OF 10: CORE APPOINTMENTS SUBMISSION REGISTRATION HANDLING ENGINE
app.post("/api/appointments", async (req, res) => {
  const { controlNumber, officeCode, service, date, time, student, feeText, receiverName } = req.body;
  try {
    await db.query("START TRANSACTION");

    const studentProgram = String(req.body.studentNumber || req.body.student_id_number || student?.studentNumber || student?.program || req.body.studentProgram || "").trim();
    if (!studentProgram) {
      await db.query("ROLLBACK");
      return res.status(400).json({ error: "Student number is required." });
    }
    const studentName = String(req.body.profileName || req.body.studentName || req.body.name || student?.name || req.body.fullName || "Student User").trim();
    const studentEmail = student?.email || req.body.studentEmail || null;

    let cleanOffice = officeCode || req.body.officeCode || req.body.department || "GENERAL";
    const cleanService = service || req.body.service || req.body.config?.service || "Books Collection";
    const cleanDate = date || req.body.appointment_date || req.body.appointmentDate || "2026-12-01";
    const cleanTime = to24Hour(time || req.body.time_slot || req.body.timeSlot || "09:00 AM") || "09:00:00";

    const [users] = await db.query("SELECT * FROM users WHERE student_id_number = ?", [studentProgram]);
    let userId;

    if (!users || users.length === 0) {
      const uniqueSuffix = `${Date.now().toString().slice(-4)}`;
      const uniqueEmail = studentEmail || `student_${uniqueSuffix}@rtu.edu.ph`;
      const [newStudent] = await db.query(
        'INSERT INTO users (student_id_number, name, email, password, role) VALUES (?, ?, ?, "hashed_pass", "student")',
        [studentProgram, studentName, uniqueEmail]
      );
      userId = newStudent.insertId;
    } else {
      userId = users[0]?.id || 1;
    }

    let resolvedServiceId = 10;
    const lowercaseTitle = cleanService.toLowerCase();

    if (cleanOffice === "HSU" || lowercaseTitle.includes("medical") || lowercaseTitle.includes("dental") || lowercaseTitle.includes("consultation") || lowercaseTitle.includes("assessment")) {
      cleanOffice = "HSU";
      resolvedServiceId = null;
    } else if (lowercaseTitle.includes("receipt")) {
      resolvedServiceId = 1;
      cleanOffice = "MISU";
    } else if (lowercaseTitle.includes("grade")) {
      resolvedServiceId = 2;
      cleanOffice = "MISU";
    } else if (lowercaseTitle.includes("registration")) {
      resolvedServiceId = 3;
      cleanOffice = "MISU";
    } else if (lowercaseTitle.includes("student id")) {
      resolvedServiceId = 9;
      cleanOffice = "MISU";
    } else if (lowercaseTitle.includes("transcript")) {
      resolvedServiceId = 4;
      cleanOffice = "SRAU";
    } else if (lowercaseTitle.includes("certificate")) {
      resolvedServiceId = 5;
      cleanOffice = "SRAU";
    } else if (lowercaseTitle.includes("diploma")) {
      resolvedServiceId = 6;
      cleanOffice = "SRAU";
    } else if (lowercaseTitle.includes("authentication") || lowercaseTitle.includes("ctc")) {
      resolvedServiceId = 15;
      cleanOffice = "SRAU";
    } else if (lowercaseTitle.includes("books") || lowercaseTitle.includes("book")) {
      resolvedServiceId = 10;
      cleanOffice = "BAU";
    } else if (lowercaseTitle.includes("uniform")) {
      resolvedServiceId = 11;
      cleanOffice = "BAU";
    } else if (lowercaseTitle.includes("sablay")) {
      resolvedServiceId = 12;
      cleanOffice = "BAU";
    } else if (lowercaseTitle.includes("pictorial") || lowercaseTitle.includes("yearbook")) {
      resolvedServiceId = 13;
      cleanOffice = "BAU";
    }

    if (cleanOffice === "HSU") {
      // Bypass clinic check
    } else if ([1, 2, 3, 9].includes(resolvedServiceId)) {
      cleanOffice = "MISU";
    } else if ([4, 5, 6, 15].includes(resolvedServiceId)) {
      cleanOffice = "SRAU";
    } else if ([10, 11, 12, 13, 14].includes(resolvedServiceId)) {
      cleanOffice = "BAU";
    }

    const [officeCheck] = await db.query("SELECT is_open FROM offices WHERE office_code = ?", [cleanOffice]);
    if (officeCheck && officeCheck.length > 0 && officeCheck[0].is_open === 0) {
      await db.query("ROLLBACK");
      return res.status(400).json({ error: `Halt: The ${cleanOffice} office is currently closed.` });
    }

    const [queueCheck] = await db.query(
      "SELECT COUNT(*) as count FROM appointments WHERE service_id = ? AND appointment_date = ?",
      [resolvedServiceId, cleanDate]
    );
    const nextQueue = (queueCheck?.[0]?.count || 0) + 1;

    let generatedControlNo = controlNumber;
    if (!generatedControlNo && cleanDate) {
      const parts = String(cleanDate).slice(0, 10).split("-");
      const officeLetter = cleanOffice === "HSU" ? "H" : cleanOffice === "SRAU" ? "R" : cleanOffice === "BAU" ? "B" : cleanOffice === "MISU" ? "M" : "G";
      const isUniformOrder = /(polo|blouse|skirt|pants|t-shirt|nstp):/i.test(cleanService);
      const serviceCode = isUniformOrder ? "UNF" : cleanService.substring(0, 3).toUpperCase();
      generatedControlNo = `${parts[1] || "12"}-${parts[2] || "01"}-${officeLetter}-${String(nextQueue).padStart(3, "0")}-${serviceCode}-10${Date.now().toString().slice(-4)}`;
    }

    // Aligns calculation parameters dynamically right before committing data rows to clear token leaks
    let adjustedFeeValue = feeText || "0.00";
    const isUniformRequest = parseInt(resolvedServiceId) === 11 || /(polo|blouse|skirt|pants|t-shirt|nstp):/i.test(lowercaseTitle);

    if (isUniformRequest) {
      const evaluatedUniformTotalCost = await calculateDynamicUniformFee(cleanService);
      adjustedFeeValue = String(evaluatedUniformTotalCost.toFixed(2));
    }

    const [result] = await db.query(
      `INSERT INTO appointments (student_id, service_id, sub_service_text, appointment_date, time_slot, status, controlNumber, queue, receiverName, department) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
      [userId, resolvedServiceId, cleanService, cleanDate, cleanTime, generatedControlNo, nextQueue, receiverName || null, cleanOffice]
    );

    await db.query('INSERT INTO audit_logs (action, details, ip_address) VALUES ("BOOK_APPOINTMENT", ?, ?)', [`Student ${studentName} booked service. [Office: ${cleanOffice}]`, req.ip]);
    await db.query("COMMIT");

    res.status(201).json({
      id: String(result.insertId),
      controlNumber: generatedControlNo,
      officeCode: cleanOffice,
      service: cleanService,
      status: "Submitted",
      queue: nextQueue,
      time_slot: formatDbTimeTo12Hour(cleanTime),
      feeText: adjustedFeeValue
    });
  } catch (err) {
    await db.query("ROLLBACK");
    console.error("Server Booking Transaction Mapping Error Exception:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// PART 6 OF 10: USER LOGIN VALIDATION AND ACCESS DISPATCHER
app.post("/auth/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "Please enter your identification credentials and password." });
  const cleanUser = String(username).trim();


  const adminAccounts = {
    "SrauAdmin": { role: "srau-admin", officeCode: "SRAU", name: "Registrar Records Head" },
    "MisuAdmin": { role: "misu-admin", officeCode: "MISU", name: "MISU Tech Window Administrator" },
    "HsuAdmin": { role: "hsu-admin", officeCode: "HSU", name: "Health Clinic Staff Lead" },
    "BauAdmin": { role: "bau-admin", officeCode: "BAU", name: "Business Affairs Supervisor" },
    "SuperAdmin": { role: "super-admin", officeCode: "SUPER", name: "System Super Admin" }
  };

  if (adminAccounts[cleanUser]) {
    if (process.env.ADMIN_PASSWORD && password === process.env.ADMIN_PASSWORD) {
      return res.json({
        role: adminAccounts[cleanUser].role,
        officeCode: adminAccounts[cleanUser].officeCode,
        user: { name: adminAccounts[cleanUser].name, studentNumber: "" }
      });
    } else {
      return res.status(401).json({ error: "Invalid password for administrative clearance." });
    }
  }

  try {
    const [users] = await db.query("SELECT * FROM users WHERE student_id_number = ? OR email = ?", [cleanUser, cleanUser]);
    if (!users || users.length === 0) return res.status(404).json({ error: "Account identifier not recognized in registries." });
    const targetUser = users[0];

    const computedLoginHash = hashPasswordNative(password);
    if (computedLoginHash !== targetUser.password && targetUser.password !== "hashed_pass") {
      return res.status(401).json({ error: "Incorrect account password. Please try again." });
    }

    const rawRole = String(targetUser.role || "student").toLowerCase().trim();
    const idKey = String(targetUser.student_id_number || "").toLowerCase().trim();

    let assignedRole = "student";
    let resolvedOfficeCode = null;

    if (rawRole === "admin" || rawRole === "staff") {
      if (idKey.includes("hsu")) { assignedRole = "hsu-admin"; resolvedOfficeCode = "HSU"; }
      else if (idKey.includes("srau")) { assignedRole = "srau-admin"; resolvedOfficeCode = "SRAU"; }
      else if (idKey.includes("misu")) { assignedRole = "misu-admin"; resolvedOfficeCode = "MISU"; }
      else if (idKey.includes("bau")) { assignedRole = "bau-admin"; resolvedOfficeCode = "BAU"; }
      else { assignedRole = "super-admin"; resolvedOfficeCode = "SUPER"; }
    }

    return res.json({
      role: assignedRole,
      officeCode: resolvedOfficeCode,
      user: {
        id: targetUser.id,
        name: targetUser.name || "Administrative Staff",
        studentNumber: targetUser.student_id_number,
        email: targetUser.email
      }
    });
  } catch (err) {
    return res.status(500).json({ error: "Server authentication error: " + err.message });
  }
});
// PART 7 OF 10: PASSWORD RECOVERY AND STUDENT REGISTRATION CONTROLLERS
app.post("/auth/forgot-password", async (req, res) => {
  const { studentNumber, email, newPassword } = req.body;
  if (!studentNumber || !email || !newPassword) return res.status(400).json({ error: "All configuration inputs are required to reset password." });

  const cleanNumber = String(studentNumber).trim();
  const cleanEmail = String(email).trim().toLowerCase();

  try {
    await db.query("START TRANSACTION");
    const [users] = await db.query("SELECT id, name FROM users WHERE student_id_number = ? AND email = ?", [cleanNumber, cleanEmail]);
    if (!users || users.length === 0) {
      await db.query("ROLLBACK");
      return res.status(404).json({ error: "No matching account profile found." });
    }
    const targetUser = users[0];

    const encryptedRecoveryPassword = hashPasswordNative(newPassword);
    await db.query("UPDATE users SET password = ? WHERE id = ?", [encryptedRecoveryPassword, targetUser.id]);
    await db.query('INSERT INTO audit_logs (action, details, ip_address) VALUES ("PASSWORD_RESET", ?, ?)', [`Account password updated successfully for: ${targetUser.name}`, req.ip]);
    await db.query("COMMIT");
    res.json({ success: true, message: "Password updated successfully." });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/auth/register", async (req, res) => {
  const { studentNumber, fullName, email, password } = req.body;
  if (!studentNumber || !fullName || !email || !password) return res.status(400).json({ error: "All fields required to create a profile." });
  const cleanNumber = String(studentNumber).trim();
  const cleanName = String(fullName).trim();
  const cleanEmail = String(email).trim().toLowerCase();

  const studentPattern = /^20\d{2}-\d{5,6}$/;
  if (!studentPattern.test(cleanNumber)) {
    return res.status(400).json({ error: "Invalid ID format layout." });
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(cleanEmail)) {
    return res.status(400).json({ error: "Please provide a valid university email address." });
  }

  try {
    const nameParts = cleanName.split(" ");
    const fName = nameParts[0] || "";
    const lName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";

    const nlpResponse = await fetch(process.env.NLP_SERVICE_URL || "http://localhost:8000/check-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: cleanEmail, first_name: fName, last_name: lName }),
      signal: AbortSignal.timeout(1500)
    });

    if (nlpResponse.ok) {
      const nlpData = await nlpResponse.json();
      if (nlpData.verdict === "reject" || nlpData.verdict === "review") {
        return res.status(400).json({ error: `Security Halt: Registration denied.` });
      }
    }
  } catch (e) {
    console.warn("[NLP Bridge Link Offline] Fallback verification logic enabled.");
  }

  try {
    await db.query("START TRANSACTION");
    const [existing] = await db.query("SELECT id FROM users WHERE student_id_number = ? OR email = ?", [cleanNumber, cleanEmail]);
    if (existing && existing.length > 0) {
      await db.query("ROLLBACK");
      return res.status(400).json({ error: "This Student ID number or email address is already registered." });
    }

    const encryptedRegistrationPassword = hashPasswordNative(password);
    const [result] = await db.query("INSERT INTO users (student_id_number, name, email, password, role) VALUES (?, ?, ?, ?, 'student')", [cleanNumber, cleanName, cleanEmail, encryptedRegistrationPassword]);
    await db.query('INSERT INTO audit_logs (action, details, ip_address) VALUES ("STUDENT_REGISTRATION", ?, ?)', [`Student registration success: ${cleanName}`, req.ip]);
    await db.query("COMMIT");
    res.status(201).json({ success: true, role: "student", user: { id: result.insertId, name: cleanName, studentNumber: cleanNumber, email: cleanEmail } });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});
// PART 8 OF 10: MODIFICATION ENDPOINTS AND SERVICE CONTROL CONTROLLERS
app.put("/api/appointments/:id/cancel", async (req, res) => {
  try {
    await db.query("UPDATE appointments SET status = 'cancelled' WHERE id = ? OR controlNumber = ?", [req.params.id, req.params.id]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/appointments/:id/reschedule", async (req, res) => {
  try {
    await db.query("UPDATE appointments SET appointment_date = ?, time_slot = ? WHERE id = ? OR controlNumber = ?", [req.body.date, to24Hour(req.body.time) || req.body.time, req.params.id, req.params.id]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/admin/services/:officeCode", async (req, res) => {
  const code = String(req.params.officeCode).toUpperCase().trim();
  let oId = code === "HSU" ? 1 : code === "SRAU" ? 2 : 3;
  try {
    const [rows] = await db.query("SELECT id, service_name, fee_text FROM services WHERE office_id = ? OR id IN (1,2,3,9)", [oId]);
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/admin/services/:serviceId/fee", async (req, res) => {
  try {
    await db.query("UPDATE services SET fee_text = ? WHERE id = ?", [req.body.feeText, req.params.serviceId]);
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/admin/services/:serviceId/sub-services", async (req, res) => {
  try {
    const [sub] = await db.query("SELECT id, service_id, sub_service_name AS name, fee_amount AS fee, is_available AS available FROM sub_services WHERE service_id = ?", [req.params.serviceId]);
    res.json(sub);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put("/api/admin/sub-services/batch", async (req, res) => {
  try {
    await db.query("START TRANSACTION");
    for (let item of req.body.items) {
      const price = parseFloat(item.fee) || 0;
      const status = item.available ? 1 : 0;
      const itemName = item.sub_service_name || item.name;

      if (!item.id || item.id === null) {
        await db.query(
          "INSERT INTO sub_services (service_id, sub_service_name, fee_amount, is_available) VALUES (?, ?, ?, ?)",
          [item.service_id, itemName, price, status]
        );
      } else {
        await db.query(
          "UPDATE sub_services SET fee_amount = ?, is_available = ? WHERE id = ?",
          [price, status, item.id]
        );
      }
    }
    await db.query("COMMIT");
    res.json({ success: true });
  } catch (e) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: e.message });
  }
});
// PART 9 OF 10: SUPERADMIN ACCOUNT, CONFIGURATION BATCH, AND ANALYTICS CONTROLLER
app.put("/api/superadmin/services/batch", async (req, res) => {
  const { services } = req.body;
  if (!services || !Array.isArray(services)) {
    return res.status(400).json({ error: "Invalid layout dataset wrapper inputs." });
  }

  try {
    await db.query("START TRANSACTION");
    for (let s of services) {
      await db.query(
        "UPDATE services SET service_name = ?, fee_text = ? WHERE id = ?",
        [String(s.service).trim(), String(s.fee).trim(), parseInt(s.id)]
      );
    }
    await db.query("COMMIT");
    res.json({ success: true, message: "Master pricing matrices saved successfully." });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/superadmin/offices/:code/toggle", async (req, res) => {
  const { code } = req.params;
  try {
    await db.query("START TRANSACTION");
    const [rows] = await db.query("SELECT is_open FROM offices WHERE office_code = ?", [code]);
    if (!rows || rows.length === 0) {
      await db.query("ROLLBACK");
      return res.status(404).json({ error: "Target office code mapping cell not found." });
    }

    const nextState = rows[0].is_open === 1 ? 0 : 1;
    const nextStateLabel = nextState === 1 ? "Open" : "Closed";

    await db.query("UPDATE offices SET is_open = ? WHERE office_code = ?", [nextState, code]);
    await db.query("COMMIT");
    res.json({ success: true, status: nextStateLabel });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/superadmin/offices/:code/status", async (req, res) => {
  const { code } = req.params;
  try {
    const [rows] = await db.query("SELECT is_open FROM offices WHERE office_code = ?", [code]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ error: "Office code not found." });
    }
    const statusLabel = rows[0].is_open === 1 ? "Open" : "Closed";
    res.json({ status: statusLabel });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/superadmin/analytics/busiest-hours", async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT HOUR(time_slot) as hour_num, TIME_FORMAT(time_slot, '%h %p') as time_label, COUNT(*) as count FROM appointments WHERE status != 'cancelled' GROUP BY HOUR(time_slot) ORDER BY HOUR(time_slot) ASC`);
    const maxCount = rows.reduce((max, r) => r.count > max ? r.count : max, 0);
    const formatted = rows.map(r => ({
      t: r.time_label.replace(/^0/, ""),
      v: maxCount > 0 ? Math.round((r.count / maxCount) * 100) : 0,
      rawCount: r.count
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/superadmin/analytics/requested-services", async (req, res) => {
  try {
    const [rows] = await db.query(`SELECT IFNULL(a.sub_service_text, s.service_name) as service_name, COUNT(*) as count FROM appointments a LEFT JOIN services s ON a.service_id = s.id GROUP BY service_name ORDER BY count DESC LIMIT 3`);
    const formatted = rows.map((r, idx) => ({
      rank: String(idx + 1).padStart(2, "0"),
      name: r.service_name,
      demand: r.count > 10 ? "High" : r.count > 4 ? "Medium" : "Low"
    }));
    res.json(formatted);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// PART 10 OF 10: USER PROFILING, IDENTITY VERIFIERS, AND SERVER BOOTSTRAP
app.get("/api/slots/:officeCode", async (req, res) => {
  const { officeCode } = req.params;
  try {
    const [rows] = await db.query(
      "SELECT time_label AS time, capacity, is_closed AS closed FROM time_slots WHERE UPPER(office_code) = UPPER(?)",
      [officeCode]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/slots/:officeCode", async (req, res) => {
  const { officeCode } = req.params;
  const { time, capacity, closed } = req.body;
  try {
    await db.query(
      "UPDATE time_slots SET capacity = ?, is_closed = ? WHERE UPPER(office_code) = UPPER(?) AND time_label = ?",
      [parseInt(capacity), closed ? 1 : 0, officeCode, time]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/superadmin/users", async (req, res) => {
  const { name, email, password, office, adminId } = req.body;
  if (!name || !email || !password || !office || !adminId) {
    return res.status(400).json({ error: "All profile configuration inputs are required." });
  }

  const cleanName = String(name).trim();
  const cleanEmail = String(email).trim().toLowerCase();
  const selectedOffice = String(office).toLowerCase().trim().replace(/[^a-z]/g, "");

  const dynamicOfficePrefix = selectedOffice === "none" ? "STU" : selectedOffice.toUpperCase();
  const cleanAdminId = `${dynamicOfficePrefix}-${String(adminId).trim().toUpperCase().replace(/^(HSU|SRAU|MISU|BAU)-/g, "")}`;

  let calculatedRole = "student";
  if (["hsu", "srau", "misu", "bau"].includes(selectedOffice)) {
    calculatedRole = "admin";
  }

  try {
    await db.query("START TRANSACTION");
    const [existing] = await db.query("SELECT id FROM users WHERE email = ? OR student_id_number = ?", [cleanEmail, cleanAdminId]);
    if (existing && existing.length > 0) {
      await db.query("ROLLBACK");
      return res.status(400).json({ error: "This identification code or email address is already registered." });
    }

    const encryptedAdminPassword = hashPasswordNative(password);
    const [result] = await db.query(
      "INSERT INTO users (student_id_number, name, email, role, password) VALUES (?, ?, ?, ?, ?)",
      [cleanAdminId, cleanName, cleanEmail, calculatedRole, encryptedAdminPassword]
    );

    await db.query('INSERT INTO audit_logs (action, details, ip_address) VALUES ("CREATE_ADMIN_ACCOUNT", ?, ?)', [`SuperAdmin created fresh profile for: ${cleanName}`, req.ip]);
    await db.query("COMMIT");
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});

app.put("/api/superadmin/users/:id/role", async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;
  if (!role) return res.status(400).json({ error: "Role parameter field input is required." });

  const rawRole = String(role).toLowerCase().trim();
  const isRevoked = rawRole === "student" || rawRole === "none";

  // FIXED: Maps composite frontend strings into native schema validation tokens to satisfy column ENUM requirements
  const targetEnumRole = isRevoked ? "student" : "admin";

  try {
    await db.query("START TRANSACTION");
    const [users] = await db.query("SELECT student_id_number, name FROM users WHERE id = ?", [id]);
    if (!users || users.length === 0) {
      await db.query("ROLLBACK");
      return res.status(404).json({ error: "Target profile account not found." });
    }

    const currentId = String(users[0].student_id_number || "");
    const cleanRawId = currentId.replace(/^(HSU|SRAU|MISU|BAU|STU)-/i, "");

    let nextOfficePrefix = "STU";
    if (!isRevoked) {
      nextOfficePrefix = rawRole.split("-")[0].toUpperCase();
    }
    const finalAlignedId = `${nextOfficePrefix}-${cleanRawId}`;

    // FIXED: Uses targetEnumRole to safely pass MySQL column checks
    await db.query("UPDATE users SET role = ?, student_id_number = ? WHERE id = ?", [targetEnumRole, finalAlignedId, id]);
    await db.query('INSERT INTO audit_logs (action, details, ip_address) VALUES ("UPDATE_USER_ROLE", ?, ?)', [`SuperAdmin updated clearances for ${users[0].name} to: ${rawRole.toUpperCase()}`, req.ip]);
    await db.query("COMMIT");
    res.json({ success: true });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});


app.get("/api/superadmin/users", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT id, name, email, role, student_id_number, DATE_FORMAT(created_at, '%Y-%m-%d') AS joined FROM users ORDER BY name ASC");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/superadmin/validate-student/:studentNumber", async (req, res) => {
  const { studentNumber } = req.params;
  try {
    const [rows] = await db.query("SELECT name, student_id_number FROM users WHERE student_id_number = ? AND role = 'student' LIMIT 1", [studentNumber.trim()]);
    if (rows.length > 0) {
      res.json({ valid: true, name: rows[0].name });
    } else {
      res.json({ valid: false, error: "No active student match found." });
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => console.log(`Backend Server running on port ${PORT}`));
