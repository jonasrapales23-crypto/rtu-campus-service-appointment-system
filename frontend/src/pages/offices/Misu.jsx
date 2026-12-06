import { useMemo, useState, useEffect } from "react";
import Navbar from "../../navbar/Navbar.jsx";
import { createAppointment } from "../../services/appointments.js";
import "../../styles/Login.css";
import "../../styles/hsu.css";
import "../../styles/misu.css";
import { Receipt, FileText, ClipboardList, IdCard } from "lucide-react";

const services = [
  {
    id: "receipt",
    title: "Receipt",
    description: "Request a first-time receipt or reprint an existing receipt.",
    icon: <Receipt size={20} strokeWidth={1.8} />,
  },
  {
    id: "grade-slip",
    title: "Grade Slip",
    description: "Request your student grade slip.",
    icon: <FileText size={20} strokeWidth={1.8} />,
  },
  {
    id: "regiform",
    title: "Registration Form",
    description: "Request a copy of your registration form.",
    icon: <ClipboardList size={20} strokeWidth={1.8} />,
  },
  {
    id: "id",
    title: "Student ID",
    description: "Request a new student ID or a replacement.",
    icon: <IdCard size={20} strokeWidth={1.8} />,
  },
];

function formatDate(date) {
  return date.toLocaleDateString("en-US", {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function Calendar({ selectedDate, onSelectDate }) {
  const [visibleMonth, setVisibleMonth] = useState(
    new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];

  return (
    <div className="hsu-calendar">
      <div className="hsu-calendar-header">
        <button type="button" onClick={() => setVisibleMonth(new Date(year, month - 1, 1))} disabled={year === today.getFullYear() && month === today.getMonth()}>‹</button>
        <h3>{visibleMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h3>
        <button type="button" onClick={() => setVisibleMonth(new Date(year, month + 1, 1))}>›</button>
      </div>
      <div className="hsu-weekdays">
        {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}
      </div>
         <div className="hsu-calendar-days">
        {days.map((day, index) => {
          if (!day) return <span key={`misu-empty-day-${index}`} />;
          const date = new Date(year, month, day); 
          date.setHours(0, 0, 0, 0);
          
          const isWeekend = date.getDay() === 0 || date.getDay() === 6;
          const disabled = date < today || isWeekend;
          const selected = getDateKey(date) === getDateKey(selectedDate);
          
          return (
            <button key={`misu-active-day-${day}`} type="button" disabled={disabled} className={selected ? "selected" : ""} onClick={() => onSelectDate(date)}>
              {day}
            </button>
          );
        })}
      </div>

    </div>
  );
}

function PickupTimeGrid({ selectedDate, selectedTime, onSelectTime, appointmentsRows, timeSlots }) {
  const selectedDateKey = getDateKey(selectedDate);
  const selectedDateLabel = formatDate(selectedDate);

  return (
    <div className="hsu-time-column">
      <h3>{selectedDateLabel}</h3>
      <div className="hsu-time-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "8px", maxHeight: "300px", overflowY: "auto" }}>
                {timeSlots.map((slot) => {
          const currentSlotTimeLabel = slot.time;
          
          const activeBookingsCount = appointmentsRows ? appointmentsRows.filter(r => {
            const cleanRowDate = String(r.date || r.appointment_date || "").split("T")[0].trim();
            if (cleanRowDate !== selectedDateKey) return false;
            if (["Cancelled", "cancelled"].includes(r.status)) return false;

            const getMinutes = (tStr) => {
              const clean = String(tStr || "").trim().toUpperCase();
              const match = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/);
              if (!match) return 0;
              let h = parseInt(match[1]);
              const m = parseInt(match[2]);
              const ampm = match[3];
              if (ampm === "PM" && h < 12) h += 12;
              if (!ampm && h === 4) h = 16; 
              return h * 60 + m;
            };

            return getMinutes(r.time || r.time_slot) === getMinutes(currentSlotTimeLabel);
          }).length : 0;

          const balanceRemaining = Math.max(0, slot.capacity - activeBookingsCount);
          const isClosedFlag = slot.closed === 1 || slot.closed === true;
          const isFull = balanceRemaining === 0 || isClosedFlag;

          return (
            <button 
              key={currentSlotTimeLabel} 
              type="button" 
              disabled={isFull} 
              className={`${selectedTime === currentSlotTimeLabel ? "selected" : ""} ${isFull ? "slot-full-disabled" : ""}`} 
              onClick={() => onSelectTime(currentSlotTimeLabel)}
              style={isFull ? { opacity: 0.5, backgroundColor: "#e2e8f0", color: "#94a3b8", cursor: "not-allowed", border: "1px solid #cbd5e1" } : {}}
            >
              {currentSlotTimeLabel}
              {isClosedFlag ? (
                <span style={{ color: "#6b7280", fontSize: "11px" }}> · Closed</span>
              ) : isFull ? (
                <span style={{ color: "#94a3b8", fontSize: "11px", fontWeight: "700" }}> · Full</span>
              ) : (
                <span style={{ color: "#059669", fontSize: "11px" }}> · {balanceRemaining} slots</span>
              )}
            </button>
          );
        })}
      </div>
      {!selectedTime && <p className="hsu-selection-hint">Please select an appointment time.</p>}
    </div>
  );
}

export default function Misu() {
  const [step, setStep] = useState("services");
  const [selectedService, setSelectedService] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    while (date.getDay() === 0 || date.getDay() === 6) date.setDate(date.getDate() + 1);
    return date;
  });
  const [selectedTime, setSelectedTime] = useState("");
  const [form, setForm] = useState({ requestType: "first-time" });
  const [uploadedFile, setUploadedFile] = useState(null);
  const [receiptFile, setReceiptFile] = useState(null);
  const [ticketNumber, setTicketNumber] = useState("");

  const [appointmentsRows, setAppointmentsRows] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);

  const selectedDateLabel = useMemo(() => formatDate(selectedDate), [selectedDate]);

  const needsUpload =
    (selectedService?.id === "receipt" && form.requestType === "reprint") ||
    (selectedService?.id === "id" && form.requestType === "replacement");

  const uploadTitle =
    selectedService?.id === "receipt"
      ? "Upload a copy/photo of your old receipt"
      : "Upload your Affidavit of Loss";

  const requestTypeLabel =
    selectedService?.id === "receipt"
      ? form.requestType === "reprint" ? "Receipt Reprint" : "First-time Receipt"
      : selectedService?.id === "id"
      ? form.requestType === "replacement" ? "Replacement ID" : "First-time ID"
      : "";

   useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/admin/appointments/MISU")
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setAppointmentsRows(data); })
      .catch((err) => console.error("Dynamic student slot tracker error:", err));
      
    fetch(`${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/slots/MISU")
      .then((res) => res.json())
      .then((data) => { if (Array.isArray(data)) setTimeSlots(data); })
      .catch((err) => console.error("Database slots load crash:", err));
  }, [selectedDate]);

  function chooseService(service) {
    setSelectedService(service);
    setSelectedTime("");
    setUploadedFile(null);
    setReceiptFile(null);
    setForm({ requestType: "first-time" });
    setStep("booking");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateForm(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

    async function confirmAppointment(event) {
    event.preventDefault();

    const activeStudentNumber = localStorage.getItem("studentNumber") || "";
    const activeProfileName = localStorage.getItem("profileName") || "";

    if (!activeStudentNumber || !activeProfileName) {
      alert("Please log into your student account freshly before requesting a booking slot.");
      return;
    }

    if (needsUpload && !uploadedFile) {
      alert("Please upload the required document.");
      return;
    }

    if (selectedService.id === "id" && form.requestType === "replacement" && !receiptFile) {
      alert("Please upload a copy of your receipt.");
      return;
    }

    if (!selectedTime) {
      alert("Please select an appointment time.");
      return;
    }

    try {
      const countRes = await fetch(`http://localhost:5000/api/appointments/count?officeCode=MISU&date=${getDateKey(selectedDate)}&time=${encodeURIComponent(selectedTime)}`);
      const countData = await countRes.json();
      
      const currentSlotConfig = timeSlots.find(s => String(s.time).toLowerCase().trim() === String(selectedTime).toLowerCase().trim());
      const maxCapacityAllowed = currentSlotConfig ? currentSlotConfig.capacity : 12;

      if (countData.count >= maxCapacityAllowed) {
        alert("This specific time slot has reached full capacity. Please select an alternative pickup schedule.");
        return;
      }

      const activeServiceString = selectedService.title;

      const appointment = await createAppointment({
        officeCode: "MISU",
        service: activeServiceString,
        date: getDateKey(selectedDate),
        time: selectedTime,
        studentNumber: activeStudentNumber,
        profileName: activeProfileName,
        student: {
          name: activeProfileName,
          program: activeStudentNumber
        },
        feeText: "No fee"
      });

      window.location.href = `/ticket?id=${encodeURIComponent(appointment.id)}&service=${encodeURIComponent(activeServiceString)}&price=No%20fee`;
    } catch (err) {
      alert("Server Write Exception: " + err.message);
    }      
  }


  function startOver() {
    setStep("services");
    setSelectedService(null);
    setSelectedTime("");
    setUploadedFile(null);
    const next = new Date();
    next.setHours(0, 0, 0, 0);
    while (next.getDay() === 0 || next.getDay() === 6) next.setDate(next.getDate() + 1);
    setSelectedDate(next);
    setTicketNumber("");
    setForm({ requestType: "first-time" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  return (
    <div className="site-shell">
      <Navbar />

      <main className="hsu-main misu-main">
        {step !== "ticket" && (
          <header className="hsu-page-heading">
            <p className="hsu-eyebrow">RTU CAMPUS SERVICES</p>
            <h1>Management Information Systems Unit (MISU)</h1>
            <p>Request your receipts, grade slips, registration forms, and student ID services.</p>
          </header>
        )}

        {step === "services" && (
          <>
            <div className="hsu-step-heading">
              <button type="button" className="hsu-back-button" onClick={() => window.history.back()} aria-label="Go back">‹</button>
              <h2>Select a service</h2>
            </div>

            <section className="hsu-panel">
              <div className="hsu-panel-heading">
                <h2>Available Services</h2>
                <p>Choose the service you need to continue.</p>
              </div>

              <div className="srau-service-list">
                {services.map((service) => (
                  <button type="button" className="hsu-service-option" key={service.id} onClick={() => chooseService(service)}>
                    <span className="hsu-service-icon">{service.icon}</span>
                    <span className="hsu-service-copy">
                      <strong>{service.title}</strong>
                      <small>{service.description}</small>
                    </span>
                    <span className="hsu-service-arrow">›</span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {step === "booking" && selectedService && (
          <>
            <div className="hsu-step-heading">
              <button type="button" className="hsu-back-button" onClick={() => setStep("services")} aria-label="Back to services">‹</button>
              <h2>Complete your request</h2>
            </div>

            <form className="hsu-booking-form" onSubmit={confirmAppointment}>
              <section className="hsu-panel hsu-details-form">
                <div className="hsu-panel-heading">
                  <h2>1 · Service Parameters</h2>
                  <p>{selectedService.title} · Fixed Account Integration</p>
                </div>

                <div className="srau-fee-note">
                  Logged in as student identifier: <strong>{localStorage.getItem("studentNumber")}</strong>
                </div>

                {selectedService.id === "receipt" && (
                  <div className="misu-extra-field">
                    <label htmlFor="receiptType">Receipt Request Type *</label>
                    <select id="receiptType" name="requestType" value={form.requestType} onChange={updateForm} required>
                      <option value="first-time">First-time Receipt</option>
                      <option value="reprint">Receipt Reprint</option>
                    </select>
                  </div>
                )}

                {selectedService.id === "id" && (
                  <div className="misu-extra-field">
                    <label htmlFor="idType">ID Request Type *</label>
                    <select id="idType" name="requestType" value={form.requestType} onChange={updateForm} required>
                      <option value="first-time">First-time ID</option>
                      <option value="replacement">Replacement ID</option>
                    </select>
                  </div>
                )}

                {needsUpload && (
  <>
    <div className="misu-upload-field">
      <label htmlFor="misuDocument">{uploadTitle} *</label>
      <input
        id="misuDocument"
        type="file"
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={(e) => setUploadedFile(e.target.files?.[0] || null)}
        required
      />
      {uploadedFile && (
        <p className="misu-file-name">
          Selected file: {uploadedFile.name}
        </p>
      )}
    </div>

    {selectedService.id === "id" && form.requestType === "replacement" && (
      <div className="misu-upload-field">
        <label htmlFor="misuReceipt">Upload a copy/photo of your receipt *</label>
        <input
          id="misuReceipt"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
          required
        />
        {receiptFile && (
          <p className="misu-file-name">
            Selected file: {receiptFile.name}
          </p>
        )}
      </div>
    )}
  </>
)}
              </section>

              <section className="hsu-panel hsu-schedule-panel">
                <div className="hsu-panel-heading">
                  <h2>2 · Pick a date and time</h2>
                  <p>{selectedService.title}</p>
                </div>

                <div className="hsu-schedule-content">
                  <div className="hsu-calendar-column">
                    <Calendar selectedDate={selectedDate} onSelectDate={(date) => { setSelectedDate(date); setSelectedTime(""); }} />
                  </div>
                  
                  <PickupTimeGrid
                    selectedDate={selectedDate}
                    selectedTime={selectedTime}
                    onSelectTime={setSelectedTime}
                    appointmentsRows={appointmentsRows}
                    timeSlots={timeSlots}
                  />
                </div>
              </section>

              <div className="hsu-booking-submit">
                <button type="submit" className="hsu-primary-button">Generate Ticket</button>
              </div>
            </form>
          </>
        )}
        {step === "ticket" && selectedService && (
          <section className="hsu-ticket-page">
            <h1>Your ticket</h1>
            <div className="hsu-ticket-card">
              <p className="hsu-ticket-label">Control number</p>
              <h2>{ticketNumber}</h2>
              <div className="hsu-ticket-details">
                <p><strong>MANAGEMENT INFORMATION SYSTEMS UNIT</strong></p>
                <p>{selectedService.title}</p>
                {requestTypeLabel && <p>Request type: {requestTypeLabel}</p>}
                <p>{localStorage.getItem("profileName")}</p>
                <p>{localStorage.getItem("studentNumber")}</p>
                <p>{formatDate(selectedDate)} · {selectedTime}</p>
              </div>
              <div className="hsu-ticket-note">Please bring supporting documents when claiming your request.</div>
              <div className="hsu-ticket-actions">
                <button type="button" className="hsu-primary-button" onClick={() => window.print()}>Save / Print Ticket</button>
                <button type="button" className="hsu-secondary-button" onClick={startOver}>Back to MISU</button>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
  
}
