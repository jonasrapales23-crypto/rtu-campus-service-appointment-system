const BACKEND_URL = `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api";

export const STATUS_STEPS = ["Submitted", "Processing", "Ready for pickup", "Claimed"];

export function isUpcoming(appointment) {
  const OPEN_STATUSES = ["Submitted", "Processing", "Ready for pickup"];
  return OPEN_STATUSES.includes(appointment?.status);
}

/* MASTER CONFIRMATION FORMATTING LAYER: Maps student logs and ticket properties cleanly */
function formatAppointment(item) {
  if (!item) return null;

  let rawDate = "2026-11-17";
  if (item.appointment_date || item.date) {
    const fallbackDate = item.appointment_date || item.date;
    if (typeof fallbackDate === "string") {
       rawDate = fallbackDate.split("T")[0];
    } else if (fallbackDate instanceof Date && !isNaN(fallbackDate.getTime())) {
      const y = fallbackDate.getFullYear();
      const m = String(fallbackDate.getMonth() + 1).padStart(2, "0");
      const d = String(fallbackDate.getDate()).padStart(2, "0");
      rawDate = `${y}-${m}-${d}`;
    }
  }

  const resolvedTime = item.time_slot || item.time || "09:00 AM";
  const dbRowId = String(item.id || item.dbId || 1);

  let initialOffice = item.officeCode || item.office_code || item.department;
  const currentServiceText = String(item.service || "").toLowerCase().trim();

  if (currentServiceText.includes("receipt") || currentServiceText.includes("grade") || currentServiceText.includes("registration") || currentServiceText.includes("student id")) {
    initialOffice = "MISU";
  } else if (currentServiceText.includes("transcript") || currentServiceText.includes("certificate") || currentServiceText.includes("diploma") || currentServiceText.includes("authentication")) {
    initialOffice = "SRAU";
  } else if (currentServiceText.includes("book") || currentServiceText.includes("uniform") || currentServiceText.includes("sablay") || currentServiceText.includes("pictorial")) {
    initialOffice = "BAU";
  } else if (currentServiceText.includes("medical") || currentServiceText.includes("dental") || currentServiceText.includes("consultation")) {
    initialOffice = "HSU";
  }

  const activeOffice = String(initialOffice || "HSU").toUpperCase().trim();
  const cachedService = sessionStorage.getItem("last_booked_service");
  let cleanService = item.service;

  if (!cleanService || cleanService === "Books" || cleanService === "General Service" || cleanService === "Campus Service") {
    cleanService = cachedService || (activeOffice === "HSU" ? "Medical Assessment (Freshmen)" : activeOffice === "SRAU" ? "Transcript of Records" : "Books");
  }
 const isUniformSelectionText = /(polo|blouse|skirt|pants|t-shirt|nstp):/i.test(String(cleanService));

  if (!isUniformSelectionText && (!cleanService || cleanService === "Books" || cleanService === "General Service" || cleanService === "Campus Service")) {
    cleanService = cachedService || (activeOffice === "HSU" ? "Medical Assessment (Freshmen)" : activeOffice === "SRAU" ? "Transcript of Records" : "Books");
  }

  const serviceCodes = {
    "Medical Assessment (Freshmen)": "MAF", "Medical Assessment for Freshmen": "MAF",
    "Dental Examination (Freshmen)": "DEF", "Dental Examination for Freshmen": "DEF",
    "Medical Consultation": "MDC", "Dental Consultation": "DNC",
    "Medical Assessment (Internship)": "MAI", "Transcript of Records": "TOR",
    "Certificates": "CRT", "CTC / Authentication": "CTC", "Diploma": "DPL",
    "Books": "BKS", "Uniforms": "UNF", "Sablay": "SBL", "Graduation Pictorial": "PIC",
    "Receipt": "RCP", "Grade Slip": "GRD", "Registration Form": "REG", "Student ID": "SID"
  };

  let abbreviationCode = serviceCodes[cleanService];

  if (!abbreviationCode) {
    const checkText = String(cleanService).toLowerCase();
    if (checkText.includes("book") || checkText.includes("testing") || checkText.includes("management") || checkText.includes("history") || checkText.includes("contracts") || checkText.includes("purposive")) {
      abbreviationCode = "BKS";
    } else {
      abbreviationCode = cleanService.substring(0, 3).toUpperCase();
    }
  }

  const parts = String(rawDate).split("-");
  const month = parts[1] || "11";
  const day = parts[2] || "17";

  const officeLetter = activeOffice === "HSU" ? "H" : activeOffice === "SRAU" ? "R" : activeOffice === "BAU" ? "B" : activeOffice === "MISU" ? "M" : "G";
  const queueStr = String(item.queue || 1).padStart(3, "0");
  const customControlNo = item.controlNumber || `${month}-${day}-${officeLetter}-${queueStr}-${abbreviationCode}-10${dbRowId.padStart(4, "0")}`;

  const currentStatus = String(item.status || "").toLowerCase().trim();
  const normalizedStatus = (currentStatus === "served" || currentStatus === "claimed") ? "Claimed" : 
                           currentStatus === "no-show" ? "No-show" :
                           currentStatus === "processing" ? "Processing" :
                           currentStatus === "ready for pickup" ? "Ready for pickup" :
                           currentStatus === "cancelled" ? "Cancelled" : "Submitted";

  return {
    ...item,
    id: dbRowId,
    dbId: item.id || parseInt(dbRowId) || 1,
    controlNumber: customControlNo,
    officeCode: activeOffice,
    officeLetter: officeLetter,
    service: cleanService,
    product: cleanService,
    date: rawDate,
    time: resolvedTime,
    status: normalizedStatus, 
    queue: item.queue || 1,
    feeText: item.feeText || item.fee || "₱0.00",
    receiverName: item.receiverName || "",
    student: {
      name: item.student_name || item.student?.name || "Juan Dela Cruz",
      program: item.student_program || item.student?.program || "BSIT"
    }
  };
}

export function availableSlots(timeSlots, officeCode, date) { return timeSlots; }

export async function listAppointments(studentNumber, userId) {
  try {
    let url = `${BACKEND_URL}/appointments`;
    
    if (studentNumber || userId) {
      url += `?studentNumber=${encodeURIComponent(studentNumber || "")}&userId=${encodeURIComponent(userId || "")}`;
    }

    const response = await fetch(url);
    const data = await response.json();
    if (!response.ok || !Array.isArray(data)) return [];
    return data.map(formatAppointment);
  } catch { 
    return []; 
  }
}


export async function getAppointment(id) {
  try {
    const studentNumber = localStorage.getItem("studentNumber") || "";
    const userId = localStorage.getItem("userId") || "";

    let url = `${BACKEND_URL}/appointments`;
    if (studentNumber || userId) {
      url += `?studentNumber=${encodeURIComponent(studentNumber)}&userId=${encodeURIComponent(userId)}`;
    }

    const response = await fetch(url);
    const list = await response.json();
    if (!response.ok || !Array.isArray(list)) return null;
    
    const formattedList = list.map(formatAppointment);
    return formattedList.find((item) => String(item.id) === String(id) || String(item.controlNumber) === String(id)) || null;
  } catch { 
    return null; 
  }
}


export async function createAppointment(payload) {
  const cleanStudentNum = localStorage.getItem("studentNumber") || "";
  const cleanProfileName = localStorage.getItem("profileName") || "";

  // Explicit payload building that completely seals off admin keys from entering the request body
  const alignedPayload = {
  officeCode: payload.officeCode,
  service: payload.service,
  date: payload.date,
  time: payload.time || payload.time_slot,
  feeText: payload.feeText || "0.00",

  // BAU item details (book code, uniform selections, sizes, etc.)
  details: payload.details || null,

  studentNumber: cleanStudentNum,
  profileName: cleanProfileName,
  studentProgram: cleanStudentNum,
  studentName: cleanProfileName
};

  const response = await fetch(`${BACKEND_URL}/appointments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(alignedPayload),
  });
  
  if (!response.ok) throw new Error("SERVER_ERROR");
  const result = await response.json();
  return formatAppointment(result);
}



export async function cancelAppointment(id) {
  try {
    const response = await fetch(`${BACKEND_URL}/appointments/${id}/cancel`, { method: "PUT" });
    return await response.json();
  } catch { return null; }
}

export async function rescheduleAppointment(id, config, date, time) {
  const response = await fetch(`${BACKEND_URL}/appointments/${id}/reschedule`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ date, time }),
  });
  if (!response.ok) throw new Error("SERVER_ERROR");
  return await response.json();
}

/* FIXED ADMIN APPOINTMENTS HOOK: Points securely down the parameterized path */
export async function fetchAdminAppointments(officeCode) {
  if (!officeCode) return [];
  try {
    const response = await fetch(`${BACKEND_URL}/admin/appointments/${String(officeCode).toUpperCase().trim()}`);
    const data = await response.json();
    if (!Array.isArray(data)) return [];

    return data.map((row) => ({
  // The API returns dbId as the numeric appointments.id primary key.
  // row.id is the human-readable control number, not the database key.
  dbId: row.dbId ?? null,
  id: row.controlNumber || String(row.id),
  student: row.student || "Juan Dela Cruz",
  number: row.number || "2023-00123",
  program: row.program || "BSIT",
  product: row.product || row.service,

  // Preserve BAU details returned by the backend
  details: row.details || null,

  date: row.date,
  time: row.time || "09:00 AM",
  type: row.type || "Booked",
  status: row.status || "Submitted"
}));
  } catch (err) {
    console.error("Admin dataset lookup failure:", err);
    return [];
  }
}
export async function updateAdminStatus(appointmentId, status, adminName) {
  if (appointmentId === null || appointmentId === undefined || String(appointmentId).trim() === "") {
    throw new Error("MISSING_APPOINTMENT_ID");
  }

  const response = await fetch(`${BACKEND_URL}/admin/appointments/${encodeURIComponent(appointmentId)}/status`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status, adminName }),
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("INVALID_SERVER_RESPONSE");
  }

  if (!response.ok || result?.success !== true) {
    throw new Error(result?.error || `STATUS_UPDATE_FAILED_${response.status}`);
  }

  return result;
}

export async function fetchOfficeServices(officeCode) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/services/${officeCode}`);
    return response.ok ? await response.json() : [];
  } catch { return []; }
}

export async function updateServiceFee(serviceId, feeText, adminName) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/services/${serviceId}/fee`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feeText, adminName }),
    });
    return await response.json();
  } catch { return null; }
}

export async function fetchSubServices(serviceId) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/services/${serviceId}/sub-services`);
    return response.ok ? await response.json() : [];
  } catch { return []; }
}

export async function createSubService(serviceId, payload) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/services/${serviceId}/sub-services`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

export async function updateBatchSubServices(items, adminName) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/sub-services/batch`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items, adminName }),
    });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
/* RESTORED: Core audit logger fetching function required by SuperAdmin.jsx */
export async function fetchAuditLogs() {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/audit-logs`);
    const data = await response.json();

    if (!response.ok || !Array.isArray(data)) return [];

    return data.map((log) => {
      const dateObj = log.created_at
        ? new Date(log.created_at)
        : new Date();

      const dateKey = [
        dateObj.getFullYear(),
        String(dateObj.getMonth() + 1).padStart(2, "0"),
        String(dateObj.getDate()).padStart(2, "0"),
      ].join("-");

      return {
        date: dateKey,
        time: dateObj.toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        }),
        user: log.user || "System",
        action: log.details || log.action || "Activity recorded",
      };
    });
  } catch (err) {
    console.error("Failed to fetch audit logs:", err);
    return [];
  }
}