// frontend/src/services/appointments.js
const BACKEND_URL = "http://localhost:5000/api";

export const STATUS_STEPS = ["Submitted", "Processing", "Ready for pickup", "Claimed"];

export function isUpcoming(appointment) {
  const OPEN_STATUSES = ["Submitted", "Processing", "Ready for pickup"];
  return OPEN_STATUSES.includes(appointment?.status);
}

function formatAppointment(item) {
  if (!item) return null;

  let rawDate = "2026-11-17";
  if (item.appointment_date || item.date) {
    const fallbackDate = item.appointment_date || item.date;
    if (typeof fallbackDate === "string") {
       rawDate = fallbackDate.slice(0, 10);
    } else if (fallbackDate instanceof Date && !isNaN(fallbackDate.getTime())) {
      const y = fallbackDate.getFullYear();
      const m = String(fallbackDate.getMonth() + 1).padStart(2, "0");
      const d = String(fallbackDate.getDate()).padStart(2, "0");
      rawDate = `${y}-${m}-${d}`;
    }
  }

  const resolvedTime = item.time_slot || item.time || "09:00 AM";
  const dbRowId = String(item.id || 1);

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

  const serviceCodes = {
    "Medical Assessment (Freshmen)": "MAF",
    "Medical Assessment for Freshmen": "MAF",
    "Dental Examination (Freshmen)": "DEF",
    "Dental Examination for Freshmen": "DEF",
    "Medical Consultation": "MDC",
    "Dental Consultation": "DNC",
    "Medical Assessment (Internship)": "MAI",
    "Transcript of Records": "TOR",
    "Certificates": "CRT",
    "CTC / Authentication": "CTC",
    "Diploma": "DPL",
    "Books": "BKS",
    "Uniforms": "UNF",
    "Sablay": "SBL",
    "Graduation Pictorial": "PIC",
    "Receipt": "RCP",
    "Grade Slip": "GRD",
    "Registration Form": "REG",
    "Student ID": "SID"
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
  const normalizedStatus = (currentStatus === "served" || currentStatus === "claimed") ? "Served" : 
                           currentStatus === "no-show" ? "No-show" :
                           currentStatus === "processing" ? "Processing" :
                           currentStatus === "ready for pickup" ? "Ready for pickup" :
                           currentStatus === "cancelled" ? "Cancelled" : "Submitted";

  const incomingFee = item.feeText || item.fee || item.fee_text || "0.00";
  const cleanNumericString = String(incomingFee).replace(/[^0-9.]/g, "");
  const parsedPriceFloat = parseFloat(cleanNumericString);
  const formattedFeeOutput = !isNaN(parsedPriceFloat) ? `₱${parsedPriceFloat.toFixed(2)}` : "₱0.00";

  return {
    ...item,
    id: dbRowId,
    dbId: item.id || parseInt(dbRowId),
    controlNumber: customControlNo,
    officeCode: activeOffice,
    officeLetter: officeLetter,
    service: cleanService,
    date: rawDate,
    time: resolvedTime,
    status: normalizedStatus, 
    queue: item.queue || 1,
    feeText: formattedFeeOutput,
    receiverName: item.receiverName || "",
    student: {
      name: item.student_name || item.student?.name || "Juan Dela Cruz",
      program: item.student_program || item.student?.program || "BSIT"
    }
  };
}

export function availableSlots(timeSlots, officeCode, date) {
  return timeSlots;
}

export async function listAppointments() {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/appointments`);
    const data = await response.json();
    if (!response.ok || !Array.isArray(data)) return [];
    return data.map(formatAppointment);
  } catch {
    return [];
  }
}

export async function getAppointment(id) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/appointments`);
    const list = await response.json();
    if (!response.ok || !Array.isArray(list)) return null;
    const formattedList = list.map(formatAppointment);
    return formattedList.find((item) => String(item.id) === String(id)) || null;
  } catch {
    return null;
  }
}
export async function createAppointment(payload) {
  const selectedServiceText = payload.service || "Medical Assessment (Freshmen)";
  const selectedOfficeCode = payload.officeCode || payload.config?.code || "GENERAL";

  sessionStorage.setItem("last_booked_service", selectedServiceText);

  const cleanPayload = {
    officeCode: selectedOfficeCode,
    service: selectedServiceText,
    date: payload.date,
    time: payload.time,
    receiverName: payload.receiverName || "",
    student: payload.student || null,
    details: payload.details || null,
    feeText: payload.feeText || ""
  };

  const response = await fetch(`${BACKEND_URL}/appointments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(cleanPayload),
  });

  if (!response.ok) throw new Error("SERVER_ERROR");
  const result = await response.json();

  return formatAppointment(result);
}

export async function cancelAppointment(id) {
  try {
    const response = await fetch(`${BACKEND_URL}/appointments/${id}/cancel`, { method: "PUT" });
    return await response.json();
  } catch {
    return null;
  }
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

// ==========================================
// ADMIN SERVICE HELPERS
// ==========================================

export async function fetchAdminAppointments(targetOffice = null) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/appointments`);
    const data = await response.json();

    if (!response.ok || !Array.isArray(data)) return [];

    return data
      .filter((row) => {
        /* FIXED LOOKUP BUFFER: Check BOTH raw column fields and control number text blocks to ensure no data row gets lost or skipped */
        const controlNo = String(row.controlNumber || "").toUpperCase();
        const initialOffice = String(row.officeCode || row.department || "").toUpperCase().trim();
        
        let resolvedOffice = initialOffice || "GENERAL";
        if (controlNo.includes("-R-")) resolvedOffice = "SRAU";
        else if (controlNo.includes("-H-")) resolvedOffice = "HSU";
        else if (controlNo.includes("-B-")) resolvedOffice = "BAU";
        else if (controlNo.includes("-M-")) resolvedOffice = "MISU";

        return !targetOffice || resolvedOffice === targetOffice.toUpperCase().trim();
      })
      .map((row) => {
        let cleanDate = new Date().toISOString().slice(0, 10);
        
        if (row.date) {
          if (typeof row.date === "string") {
            cleanDate = row.date.slice(0, 10);
          } else {
            const parsed = new Date(row.date);
            if (!Number.isNaN(parsed.getTime())) {
              const y = parsed.getFullYear();
              const m = String(parsed.getMonth() + 1).padStart(2, "0");
              const d = String(parsed.getDate()).padStart(2, "0");
              cleanDate = `${y}-${m}-${d}`;
            }
          }
        }
            const formatted = formatAppointment({ ...row, date: cleanDate });
        
        /* FIXED UNIFIED STATUS MATRIX LAYER */
        const rawStatus = row.status || formatted?.status || "Submitted";
        const currentStatus = String(rawStatus).toLowerCase().trim();
        
        // Ensure that both database 'claimed' values match the word 'Served' on screen, while preserving 'No-show'
        const adminStatus = (currentStatus === "claimed" || currentStatus === "served") ? "Served" :
                            currentStatus === "no-show" ? "No-show" :
                            currentStatus === "processing" ? "Processing" :
                            currentStatus === "ready for pickup" ? "Ready for pickup" :
                            currentStatus === "cancelled" ? "Cancelled" : "Submitted";

         return {
          ...formatted,
          /* FIXED PRIMARY ID TARGETING RULE: Explicitly maps the true database primary key integer */
          dbId: row.id || row.dbId, 
          id: formatted.controlNumber,
          student: row.student || formatted.student.name,
          number: row.number || formatted.student.program,
          program: row.program || "BSIT",
          service: formatted.service,
          product: formatted.service,
          date: cleanDate,
          time: row.time || formatted.time,
          type: row.time === "Walk-in" ? "Walk-in" : "Booked",
          status: row.status || formatted.status || "Submitted", 
          receiver: row.receiverName || row.student || "Juan Dela Cruz"
        };
      });
  } catch (err) {
    console.error("Failed to fetch admin appointments:", err);
    return [];
  }
}

export async function updateAdminStatus(dbId, status, adminName) {
  try {
    /* FIXED: Bypass all string splitting algorithms and send the true primary key integer directly */
    const cleanId = dbId; 

    const response = await fetch(`${BACKEND_URL}/admin/appointments/${cleanId}/status`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, adminName }),
    });
    return await response.json();
  } catch (err) {
    console.error("Failed to update status:", err);
    return null;
  }
}

export async function fetchAuditLogs() {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/audit-logs`);
    const data = await response.json();
    if (!response.ok || !Array.isArray(data)) return [];
    return data.map((log) => {
      const dateObj = log.created_at ? new Date(log.created_at) : new Date();
      const timeStr = dateObj.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      return {
        time: timeStr,
        user: log.user || "System",
        action: log.details || log.action,
      };
    });
  } catch (err) {
    console.error("Failed to fetch audit logs:", err);
    return [];
  }
}

export async function fetchOfficeServices(officeCode) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/services/${officeCode}`);
    if (!response.ok) return [];
    return await response.json();
  } catch (err) {
    console.error("Failed to fetch office services:", err);
    return [];
  }
}

export async function updateServiceFee(serviceId, feeText, adminName) {
  try {
    const response = await fetch(`${BACKEND_URL}/admin/services/${serviceId}/fee`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feeText, adminName }),
    });
    return await response.json();
  } catch (err) {
    console.error("Failed to update service fee:", err);
    return null;
  }
}

export async function fetchSubServices(serviceId) {
  const response = await fetch(`${BACKEND_URL}/admin/services/${serviceId}/sub-services`);
  return response.ok ? await response.json() : [];
}

export async function createSubService(serviceId, payload) {
  const response = await fetch(`${BACKEND_URL}/admin/services/${serviceId}/sub-services`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return response.ok ? await response.json() : null;
}

export async function updateBatchSubServices(items, adminName) {
  const response = await fetch(`${BACKEND_URL}/admin/sub-services/batch`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items, adminName }),
  });
  return response.ok ? await response.json() : null;
}