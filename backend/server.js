import express from "express";
import cors from "cors";
import db from "./db.js";

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// ==========================================
// STUDENT & ADMIN APPOINTMENT ENDPOINTS
// ==========================================

// 1. FETCH ALL APPOINTMENTS FOR STUDENT TICKET & HISTORY
app.get("/api/appointments", async (req, res) => {
  try {
    const [appointments] = await db.query(`
      SELECT 
        a.id,
        a.controlNumber,
        a.appointment_date,
        a.time_slot,
        a.status,
        a.queue,
        o.office_code AS officeCode,
        a.receiverName,
        IFNULL(a.sub_service_text, s.service_name) AS service,
        COALESCE(sub.fee_amount, s.fee_text) AS feeText,
        u.name AS student_name,
        u.student_id_number AS student_program
      FROM appointments a
      LEFT JOIN services s ON a.service_id = s.id
      LEFT JOIN offices o ON s.office_id = o.id
      LEFT JOIN users u ON a.student_id = u.id
      LEFT JOIN sub_services sub ON a.service_id = sub.service_id AND sub.sub_service_name = a.sub_service_text
      ORDER BY a.id DESC
    `);
    res.json(appointments);
  } catch (err) {
    console.error("Fetch Appointments Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// 2. FIXED: STRICT OFFICE-SPECIFIC ADMINISTRATIVE FETCHING ENGINE
app.get("/api/admin/appointments/:officeCode", async (req, res) => {
  const { officeCode } = req.params;
  try {
    const [appointments] = await db.query(`
      SELECT 
        a.id AS dbId,
        IFNULL(a.controlNumber, CAST(a.id AS CHAR)) AS id,
        DATE_FORMAT(a.appointment_date, '%Y-%m-%d') AS date,
        a.time_slot AS time,
        CASE 
          WHEN LOWER(a.status) = 'claimed' THEN 'Served'
          WHEN LOWER(a.status) = 'no-show' THEN 'No-show'
          WHEN LOWER(a.status) = 'cancelled' THEN 'Cancelled'
          WHEN LOWER(a.status) = 'processing' THEN 'Processing'
          WHEN LOWER(a.status) = 'ready for pickup' THEN 'Ready for pickup'
          ELSE 'Submitted'
        END AS status,
        a.queue,
        a.receiverName,
        o.office_code AS officeCode,
        IFNULL(a.sub_service_text, s.service_name) AS product,
        COALESCE(sub.fee_amount, s.fee_text) AS fee,
        u.name AS student,
        u.student_id_number AS number,
        u.student_id_number AS program,
        IF(a.time_slot = 'Walk-in', 'Walk-in', 'Booked') AS type
      FROM appointments a
      LEFT JOIN services s ON a.service_id = s.id
      LEFT JOIN offices o ON s.office_id = o.id
      LEFT JOIN users u ON a.student_id = u.id
      LEFT JOIN sub_services sub ON a.service_id = sub.service_id AND sub.sub_service_name = a.sub_service_text
      WHERE o.office_code = ?
      ORDER BY a.appointment_date DESC, a.time_slot ASC, a.id DESC
    `, [String(officeCode).toUpperCase().trim()]);
    res.json(appointments);
  } catch (err) {
    console.error("Admin Centralized Fetch Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});

// 3. FIXED: HARD-COMMITTED CASING ALIGNMENT STATUS UPDATE ENDPOINT
app.put("/api/admin/appointments/:id/status", async (req, res) => {
  const { id } = req.params;
  const { status, adminName = "Office Admin" } = req.body;
  let dbStatus = "Submitted";
  const checkText = String(status).toLowerCase().trim();

  if (checkText === "served" || checkText === "claimed") dbStatus = "Claimed";
  else if (checkText === "no-show") dbStatus = "No-show";
  else if (checkText === "processing") dbStatus = "Processing";
  else if (checkText === "ready for pickup") dbStatus = "Ready for pickup";
  else if (checkText === "cancelled") dbStatus = "Cancelled";

  try {
    await db.query("START TRANSACTION");
    await db.query("UPDATE appointments SET status = ? WHERE id = ?", [dbStatus, id]);
    await db.query(
      'INSERT INTO audit_logs (action, details, ip_address) VALUES ("UPDATE_STATUS", ?, ?)',
      [`${adminName} marked appointment #${id} as ${dbStatus}`, req.ip]
    );
    await db.query("COMMIT");
    res.json({ success: true, id, status: dbStatus });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});

// 4. FETCH LIVE AUDIT LOGS FOR SUPER ADMIN
app.get("/api/admin/audit-logs", async (req, res) => {
  try {
    const [logs] = await db.query("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100");
    const [users] = await db.query("SELECT * FROM users");
    const formattedLogs = logs.map((log) => {
      const actor = users.find((u) => u.id === log.user_id) || {};
      return {
        id: log.id || Math.random(),
        created_at: log.created_at,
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

// 5. COUNT SLOTS
app.get("/api/appointments/count", async (req, res) => {
  const { officeCode, date, time } = req.query;
  try {
    const [rows] = await db.query(
      `SELECT COUNT(*) as count FROM appointments a
       LEFT JOIN services s ON a.service_id = s.id
       LEFT JOIN offices o ON s.office_id = o.id
       WHERE o.office_code = ? AND a.appointment_date = ? AND a.time_slot = ? AND a.status != 'cancelled'`,
      [officeCode, date, time]
    );
    res.json({ count: rows?.[0]?.count || 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// 6. CREATE BOOKING: Relational lookup mapping and transaction handling
app.post("/api/appointments", async (req, res) => {
  const { controlNumber, officeCode, service, date, time, student, feeText, receiverName } = req.body;
  try {
    await db.query("START TRANSACTION");
    const studentProgram = String(student?.program || req.body.studentProgram || "BSIT").trim();
    const studentName = String(student?.name || req.body.studentName || "Juan Dela Cruz").trim();
    const studentEmail = student?.email || req.body.studentEmail || null;

    let cleanOffice = officeCode || req.body.officeCode || req.body.department || "GENERAL";
    const cleanService = service || req.body.service || req.body.config?.service || "Books";
    const cleanDate = date || req.body.appointment_date || req.body.appointmentDate || "2026-11-23";
    const cleanTime = time || req.body.time_slot || req.body.timeSlot || "09:00 AM";

    const [users] = await db.query("SELECT * FROM users WHERE student_id_number = ?", [studentProgram]);
    let userId = users[0]?.id || 1;

    let resolvedServiceId = 1;
    const [primaryServiceCheck] = await db.query("SELECT id FROM services WHERE service_name = ?", [cleanService]);
    if (primaryServiceCheck && primaryServiceCheck.length > 0) {
      resolvedServiceId = primaryServiceCheck[0].id;
    } else {
      const lowercaseTitle = cleanService.toLowerCase();
      if (lowercaseTitle.includes("receipt")) resolvedServiceId = 1;
      else if (lowercaseTitle.includes("grade")) resolvedServiceId = 2;
      else if (lowercaseTitle.includes("registration")) resolvedServiceId = 3;
      else if (lowercaseTitle.includes("student id")) resolvedServiceId = 9;
      else if (lowercaseTitle.includes("transcript")) resolvedServiceId = 4;
      else if (lowercaseTitle.includes("certificate")) resolvedServiceId = 5;
      else if (lowercaseTitle.includes("diploma")) resolvedServiceId = 6;
      else if (lowercaseTitle.includes("authentication") || lowercaseTitle.includes("ctc")) resolvedServiceId = 15;
      else resolvedServiceId = 10;
    }

    if ([1, 2, 3, 9].includes(resolvedServiceId)) cleanOffice = "MISU";
    else if ([4, 5, 6, 15].includes(resolvedServiceId)) cleanOffice = "SRAU";
    else if ([10, 11, 12, 13, 14].includes(resolvedServiceId)) cleanOffice = "BAU";

    const [queueCheck] = await db.query("SELECT COUNT(*) as count FROM appointments WHERE service_id = ? AND appointment_date = ?", [resolvedServiceId, cleanDate]);
    const nextQueue = (queueCheck?.[0]?.count || 0) + 1;

    let generatedControlNo = controlNumber;
    if (!generatedControlNo && cleanDate) {
      const parts = String(cleanDate).slice(0, 10).split("-");
      const officeLetter = cleanOffice === "HSU" ? "H" : cleanOffice === "SRAU" ? "R" : cleanOffice === "BAU" ? "B" : cleanOffice === "MISU" ? "M" : "G";
      generatedControlNo = `${parts[1] || "11"}-${parts[2] || "23"}-${officeLetter}-${String(nextQueue).padStart(3, "0")}-${cleanService.substring(0, 3).toUpperCase()}-10${Date.now().toString().slice(-4)}`;
    }

    const [result] = await db.query(
      `INSERT INTO appointments (student_id, service_id, sub_service_text, appointment_date, time_slot, status, controlNumber, queue, receiverName) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [userId, resolvedServiceId, cleanService, cleanDate, cleanTime, "Submitted", generatedControlNo, nextQueue, receiverName || null]
    );

    await db.query('INSERT INTO audit_logs (action, details, ip_address) VALUES ("BOOK_APPOINTMENT", ?, ?)', [`Student ${studentName} booked service. [Office: ${cleanOffice}]`, req.ip]);
    await db.query("COMMIT");
    res.status(201).json({ id: String(result.insertId), controlNumber: generatedControlNo, officeCode: cleanOffice, service: cleanService, status: "Submitted", queue: nextQueue, feeText: feeText || "0.00" });
  } catch (err) {
    await db.query("ROLLBACK");
    res.status(500).json({ error: err.message });
  }
});

// 7. ACCOUNT DYNAMIC AUTHENTICATION GATEWAY
app.post("/auth/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: "Please enter both credentials." });
  const cleanUser = String(username).trim();

  const adminAccounts = {
    "SrauAdmin": { role: "srau-admin", officeCode: "SRAU", name: "Registrar Records Head" },
    "MisuAdmin": { role: "misu-admin", officeCode: "MISU", name: "MIS Tech Window Administrator" },
    "HsuAdmin":  { role: "hsu-admin", officeCode: "HSU",  name: "Health Clinic Staff Lead" },
    "BauAdmin":  { role: "bau-admin", officeCode: "BAU",  name: "Business Affairs Supervisor" },
    "SuperAdmin": { role: "super-admin", officeCode: "SUPER", name: "System Super Admin" }
  };

  if (adminAccounts[cleanUser]) {
    if (password === "Admin") return res.json({ role: adminAccounts[cleanUser].role, officeCode: adminAccounts[cleanUser].officeCode, user: { name: adminAccounts[cleanUser].name, studentNumber: "" } });
    return res.status(401).json({ error: "Invalid credentials." });
  }

  try {
    const [users] = await db.query("SELECT * FROM users WHERE student_id_number = ?", [cleanUser]);
    if (!users || users.length === 0) return res.status(404).json({ error: "Account not recognized." });
    const targetUser = users[0];

    if (password !== targetUser.password) return res.status(401).json({ error: "Incorrect password." });
    return res.json({ role: targetUser.role || "student", officeCode: null, user: { id: targetUser.id, name: targetUser.name, studentNumber: targetUser.student_id_number, email: targetUser.email } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// 8. SECURE ACCOUNT RECOVERY ENGINE GATEWAY
app.post("/auth/forgot-password", async (req, res) => {
  const { studentNumber, email, newPassword } = req.body;
  if (!studentNumber || !email || !newPassword) return res.status(400).json({ error: "All inputs are required." });
  try {
    await db.query("START TRANSACTION");
    const [users] = await db.query("SELECT id FROM users WHERE student_id_number = ? AND email = ?", [String(studentNumber).trim(), String(email).trim().toLowerCase()]);
    if (!users || users.length === 0) { await db.query("ROLLBACK"); return res.status(404).json({ error: "No matching profile found." }); }
    await db.query("UPDATE users SET password = ? WHERE id = ?", [newPassword, users[0].id]);
    await db.query("COMMIT");
    res.json({ success: true });
  } catch (err) { await db.query("ROLLBACK"); res.status(500).json({ error: err.message }); }
});

// REGISTRATION PIPELINE ENHANCED WITH LIVE REPAIRED FASTAPI BRIDGE AT PORT 8000
app.post("/api/auth/register", async (req, res) => {
  const { studentNumber, fullName, email, password } = req.body;
  if (!studentNumber || !fullName || !email || !password) return res.status(400).json({ error: "All fields required." });
  const cleanNumber = String(studentNumber).trim();
  const cleanName = String(fullName).trim();
  const cleanEmail = String(email).trim().toLowerCase();

  try {
    const nameParts = cleanName.split(" ");
    const fName = nameParts[0] || "";
    const lName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : "";

    const nlpResponse = await fetch("http://localhost:8000/check-email", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: cleanEmail, first_name: fName, last_name: lName })
});

    if (nlpResponse.ok) {
      const nlpData = await nlpResponse.json();
      if (nlpData.verdict === "reject" || nlpData.verdict === "review") {
        return res.status(400).json({ error: `Security Halt: Registration denied. Reason: ${nlpData.reasons.join(", ")}` });
      }
    }
  } catch (e) { console.warn("[NLP Bridge Link Offline] Proceeding with structural fallback fields."); }

  try {
    await db.query("START TRANSACTION");
    const [existing] = await db.query("SELECT id FROM users WHERE student_id_number = ? OR email = ?", [cleanNumber, cleanEmail]);
    if (existing && existing.length > 0) { await db.query("ROLLBACK"); return res.status(400).json({ error: "Student ID or Email already registered." }); }
    
    const [result] = await db.query("INSERT INTO users (student_id_number, name, email, password, role) VALUES (?, ?, ?, ?, 'student')", [cleanNumber, cleanName, cleanEmail, password]);
    await db.query("COMMIT");
    res.status(201).json({ success: true, role: "student", user: { id: result.insertId, name: cleanName, studentNumber: cleanNumber, email: cleanEmail } });
  } catch (err) { await db.query("ROLLBACK"); res.status(500).json({ error: err.message }); }
});

// 9. RE-ALIGN CANCEL AND RESCHEDULE CONTROLLERS 
app.put("/api/appointments/:id/cancel", async (req, res) => {
  try { await db.query('UPDATE appointments SET status = "cancelled" WHERE id = ?', [req.params.id]); res.json({ success: true }); } 
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.put("/api/appointments/:id/reschedule", async (req, res) => {
  try { await db.query("UPDATE appointments SET appointment_date = ?, time_slot = ? WHERE id = ?", [req.body.date, req.body.time, req.params.id]); res.json({ success: true }); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// SERVICE MATRIX LOOKUP ASSISTANTS FOR OFFICE CONTROLS
app.get("/api/admin/services/:officeCode", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT s.id, s.service_name, s.fee_text FROM services s JOIN offices o ON s.office_id = o.id WHERE o.office_code = ?", [req.params.officeCode.toUpperCase()]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put("/api/admin/services/:serviceId/fee", async (req, res) => {
  try {
    await db.query("UPDATE services SET fee_text = ? WHERE id = ?", [req.body.feeText, req.params.serviceId]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/admin/services/:serviceId/sub-services", async (req, res) => {
  try {
    const [sub] = await db.query("SELECT id, service_id, sub_service_name AS name, fee_amount AS fee, is_available AS available FROM sub_services WHERE service_id = ?", [req.params.serviceId]);
    res.json(sub);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put("/api/admin/sub-services/batch", async (req, res) => {
  try {
    await db.query("START TRANSACTION");
    for (let item of req.body.items) { await db.query("UPDATE sub_services SET fee_amount = ?, is_available = ? WHERE id = ?", [parseFloat(item.fee) || 0, item.available ? 1 : 0, item.id]); }
    await db.query("COMMIT"); res.json({ success: true });
  } catch (e) { await db.query("ROLLBACK"); res.status(500).json({ error: e.message }); }
});

app.listen(PORT, () => console.log(`Backend Server running on port ${PORT}`));
